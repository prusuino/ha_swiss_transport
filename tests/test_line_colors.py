"""The operators' line colours in the `departures` attribute."""
from __future__ import annotations

from unittest.mock import patch

import pytest
from homeassistant.core import HomeAssistant

from custom_components.swiss_transport.line_colors import _read_tables, line_color

from .common import FakeApi, add_board, board, departure, setup

TABLES = _read_tables()


def _dep(operator: str | None, line: str, category: str = "B", number: str | None = None) -> dict:
    return {"operator": operator, "line": line, "category": category, "number": line if number is None else number}


@pytest.mark.parametrize(
    ("operator", "table"),
    [
        ("BVB", "BVB"),
        ("VBZ    Zürich", "VBZ"),
        ("VBZ-x", "VBZ"),
        ("TRN-tn", "TRN"),
        ("VBSH", "VBSH"),
        ("AB-x", "AB"),
        ("blt", "BLT"),
    ],
)
def test_the_operator_is_recognised(operator: str, table: str) -> None:
    line, colors = next(iter(TABLES["LINE_COLORS"][table].items()))
    assert line_color(TABLES, _dep(operator, line), "Basel") == (colors["bg"], colors["fg"])


@pytest.mark.parametrize(
    "dep",
    [_dep("SBB", "8", "IC"), _dep("ABC", "841"), _dep(None, "8"), _dep("  ", "8"), _dep("BVB", ""), _dep("BVB", "9999")],
)
def test_an_unknown_line_has_no_colour(dep: dict) -> None:
    assert line_color(TABLES, dep, "Basel") is None


def test_trains_are_found_by_category_and_number_whatever_the_label() -> None:
    s9 = TABLES["LINE_COLORS"]["RBS"]["S9"]
    for label in ("S", "S9", "9"):
        assert line_color(TABLES, _dep("RBS", label, "S", "9"), "Bern")[0] == s9["bg"]
    assert line_color(TABLES, _dep("RBS", "9", "S", ""), "Bern")[0] == s9["bg"]


def test_white_text_on_a_light_train_colour_becomes_black() -> None:
    assert TABLES["LINE_COLORS"]["BLS"]["S52"]["fg"] == "#ffffff"
    assert line_color(TABLES, _dep("BLS-bls", "S52", "S", "52"), "Bern")[1] == "#000000"


def test_postauto_depends_on_the_region() -> None:
    line = next(k for k in TABLES["LINE_COLORS_PAG_MOBIJU"] if k not in TABLES["LINE_COLORS_PAG_TNW"])
    assert line_color(TABLES, _dep("PAG", line), "Delémont, gare")[0] == TABLES["LINE_COLORS_PAG_MOBIJU"][line]["bg"]
    assert line_color(TABLES, _dep("PAG", line), "Laufen") is None
    assert line_color(TABLES, _dep("PAG", line), None) is None


def test_a_value_that_is_no_colour_is_left_out() -> None:
    tables = {"LINE_COLORS": {"BVB": {"1": {"bg": "red;x", "fg": "#ffffff"}}}}
    assert line_color(tables, _dep("BVB", "1"), "Basel") is None
    assert line_color({}, _dep("BVB", "1"), "Basel") is None


def _tram_and_train() -> list[dict]:
    tram = departure(5, category="T", number="15")
    tram["operator"] = "BVB"
    return [tram, departure(10)]


async def test_the_sensor_carries_the_colours(hass: HomeAssistant, api: FakeApi) -> None:
    api.board = board(_tram_and_train())
    entry = await setup(hass, add_board(hass))
    tram, train = entry.runtime_data.data["departures"]
    assert (tram["color"], tram["text_color"]) == ("#009640", "#ffffff")
    assert "color" not in train and "text_color" not in train


async def test_an_unreadable_table_leaves_the_board_alone(hass: HomeAssistant, api: FakeApi) -> None:
    api.board = board(_tram_and_train())
    with patch("custom_components.swiss_transport.line_colors._read_tables", side_effect=OSError):
        entry = await setup(hass, add_board(hass))
    assert len(entry.runtime_data.data["departures"]) == 2
    assert "color" not in entry.runtime_data.data["departures"][0]
