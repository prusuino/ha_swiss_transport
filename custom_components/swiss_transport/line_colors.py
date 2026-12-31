"""Line colours of the operators for the departures of a board.

The same rules as `lineColor()` of the bundled card, on the same table
(frontend/line-colors.json), so a card that reads the `departures` attribute
shows a line in the colour the bundled card gives it. A change here belongs
in the card too, and the other way round.
"""
from __future__ import annotations

import json
import logging
import re
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant

from .const import DOMAIN
from .frontend import LINE_COLORS_FILENAME

_LOGGER = logging.getLogger(__name__)

_TABLES_KEY = f"{DOMAIN}_line_colors"
_HEX_COLOR = re.compile(r"#[0-9a-fA-F]{6}")
# Operators the API names by their code alone.
_PLAIN_OPERATORS = frozenset({"VLM", "AB", "AAGL", "BLT", "BVB", "PAG", "RBS", "BLS"})
# PostAuto: the Jura network has a colour per line, the Basel region is yellow.
_JURA = re.compile(
    r"del[eé]mont|porrentruy|saignel[eé]gier|moutier|bassecourt|glovelier|tavannes|sonceboz"
)


def _read_tables() -> dict[str, Any]:
    path = Path(__file__).parent / "frontend" / LINE_COLORS_FILENAME
    tables = json.loads(path.read_text(encoding="utf-8"))
    return tables if isinstance(tables, dict) else {}


async def async_load_line_colors(hass: HomeAssistant) -> dict[str, Any]:
    """The colour tables, read once per run. Without them the departures
    simply carry no colours."""
    tables: dict[str, Any] | None = hass.data.get(_TABLES_KEY)
    if tables is None:
        try:
            tables = await hass.async_add_executor_job(_read_tables)
        except (OSError, ValueError):
            _LOGGER.debug("Reading the line colours failed", exc_info=True)
            tables = {}
        hass.data[_TABLES_KEY] = tables
    return tables


def _canonical_operator(operator: str | None) -> str | None:
    """The key of the operator in the colour tables."""
    words = (operator or "").split()
    if not words:
        return None
    code = words[0].upper()
    if code in _PLAIN_OPERATORS:
        return code
    for prefix in ("TRN", "VBZ", "VBSH"):
        if code.startswith(prefix):
            return prefix
    # The API names BLS "BLS-bls" (and its subsidiaries alike).
    for prefix in ("AB", "BLS"):
        if code.startswith(f"{prefix}-"):
            return prefix
    return None


def _readable(color: str, text_color: str) -> str:
    """Black instead of white text on a light background (BLS S52 yellow)."""
    red, green, blue = (int(color[i : i + 2], 16) for i in (1, 3, 5))
    luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255
    return "#000000" if text_color.lower() == "#ffffff" and luminance > 0.6 else text_color


def line_color(
    tables: dict[str, Any], departure: dict[str, Any], station_name: str | None
) -> tuple[str, str] | None:
    """Background and text colour of a departure's line, None when unknown."""
    operator = _canonical_operator(departure.get("operator"))
    line = (departure.get("line") or "").strip()
    if not operator or not line:
        return None
    if operator == "PAG":
        jura = _JURA.search((station_name or "").lower())
        table = tables.get("LINE_COLORS_PAG_MOBIJU" if jura else "LINE_COLORS_PAG_TNW") or {}
        hit = table.get(line)
    else:
        table = (tables.get("LINE_COLORS") or {}).get(operator) or {}
        category = (departure.get("category") or "").strip()
        number = (departure.get("number") or "").strip()
        # Category + number first: a train "9" must not take the colour of a
        # bus "9". The label may be only "S" (option line_label).
        hit = (
            (table.get(category + number) if category and number else None)
            or table.get(line)
            or (table.get(category + line) if category else None)
        )
    if not hit:
        return None
    color, text_color = str(hit.get("bg")), str(hit.get("fg"))
    if not _HEX_COLOR.fullmatch(color) or not _HEX_COLOR.fullmatch(text_color):
        return None
    if operator in ("RBS", "BLS"):
        text_color = _readable(color, text_color)
    return color, text_color


def add_line_colors(tables: dict[str, Any], board: dict[str, Any]) -> None:
    """Add `color` and `text_color` to the departures whose line has a known
    colour, in place; the others stay without the two fields."""
    for departure in board["departures"]:
        colors = line_color(tables, departure, board.get("station_name"))
        if colors:
            departure["color"], departure["text_color"] = colors
