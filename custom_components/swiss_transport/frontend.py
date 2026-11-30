"""Serving of the bundled Lovelace card (swiss-transport-card.js).

Makes the card file bundled in this integration's frontend/ directory
reachable under /swiss_transport_files/. Adding it as a
Lovelace resource is left to the user: writing into another component's
storage is not an integration's job, and the resource list belongs to the
dashboard configuration the user controls. The README documents the one-time
registration.
"""
from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.core import HomeAssistant

from .const import DOMAIN
from .static_files import async_serve_files

_LOGGER = logging.getLogger(__name__)

CARD_FILENAME = "swiss-transport-card.js"
FILES_URL_BASE = f"/{DOMAIN}_files"
CARD_URL_BASE = f"{FILES_URL_BASE}/{CARD_FILENAME}"
_REGISTERED_FLAG = f"{DOMAIN}_card_served"

# The mode icons are served alongside the card so the card can reference
# them by URL instead of embedding (large) SVG data URIs.
ICON_FILES = [
    "mode-train.svg",
    "mode-tram.svg",
    "mode-bus.svg",
    "mode-ship.svg",
    "mode-cableway.svg",
]
# Per-line color mapping, kept in a separate file so it can be regenerated
# independently (see scripts/generate_line_colors.py).
LINE_COLORS_FILENAME = "line-colors.json"


async def async_serve_card(hass: HomeAssistant, version: str) -> None:
    """Make the bundled card file reachable over HTTP.

    Idempotent per HA run; safe to call from every config entry setup. The
    card and the line colors are served with "Cache-Control: no-cache": the
    browser asks on every page load whether they changed, so an updated card
    takes effect on its own even though the user's resource URL never changes.
    Only the files named here are served, and of those only the ones that
    exist.
    """
    if hass.data.get(_REGISTERED_FLAG):
        return
    # Claimed before the await so concurrent entry setups do not register
    # twice; released again below if the registration does not go through,
    # so the next entry setup retries instead of remembering a failure as done.
    hass.data[_REGISTERED_FLAG] = True

    registered = False
    try:
        await async_serve_files(
            hass,
            FILES_URL_BASE,
            Path(__file__).parent / "frontend",
            files=[CARD_FILENAME, *ICON_FILES, LINE_COLORS_FILENAME],
        )
        registered = True
    finally:
        if not registered:
            hass.data.pop(_REGISTERED_FLAG, None)
    _LOGGER.debug("Serving the bundled card at %s (version %s)", CARD_URL_BASE, version)
