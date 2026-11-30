"""Serving of the bundled card: registered once per run, without the
optional files when they are missing, and tried again after a failure."""
from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component

from custom_components.swiss_transport.const import DOMAIN
from custom_components.swiss_transport.frontend import CARD_FILENAME, CARD_URL_BASE, async_serve_card


@pytest.fixture
async def http(hass: HomeAssistant) -> None:
    assert await async_setup_component(hass, "http", {})


async def test_card_is_registered_once_per_run(hass: HomeAssistant, http) -> None:
    with patch("custom_components.swiss_transport.frontend.async_serve_files") as serve:
        await async_serve_card(hass, "1.0.0")
        await async_serve_card(hass, "1.0.0")
    serve.assert_awaited_once()
    assert serve.await_args.args[1] == f"/{DOMAIN}_files"
    directory = serve.await_args.args[2]
    assert (Path(directory) / "swiss-transport-card.js").is_file()
    assert set(serve.await_args.kwargs["files"]) == {
        "swiss-transport-card.js",
        "mode-train.svg",
        "mode-tram.svg",
        "mode-bus.svg",
        "mode-ship.svg",
        "mode-cableway.svg",
        "line-colors.json",
    }
    assert CARD_URL_BASE == f"/{DOMAIN}_files/swiss-transport-card.js"


async def test_card_is_checked_on_every_page_load(hass: HomeAssistant, http, hass_client_no_auth) -> None:
    await async_serve_card(hass, "1.0.0")
    client = await hass_client_no_auth()

    card = await client.get(CARD_URL_BASE)
    assert card.status == 200
    assert card.headers["Cache-Control"] == "no-cache"
    assert "customElements.define" in await card.text()
    # a resource entry with a version at its end keeps working
    assert (await client.get(f"{CARD_URL_BASE}?v=1.0.0")).status == 200

    colours = await client.get(f"/{DOMAIN}_files/line-colors.json")
    assert colours.status == 200
    assert colours.headers["Cache-Control"] == "no-cache"
    assert (await client.get(f"/{DOMAIN}_files/mode-train.svg")).status == 200
    # only the named files are reachable, not everything in the folder
    assert (await client.get(f"/{DOMAIN}_files/LICENSE-pictograms.txt")).status == 404


async def test_missing_icons_and_colours_are_left_out(hass: HomeAssistant, http, hass_client) -> None:
    with patch(
        "custom_components.swiss_transport.static_files.list_files",
        return_value=frozenset({CARD_FILENAME}),
    ):
        await async_serve_card(hass, "1.0.0")
    client = await hass_client()
    assert (await client.get(CARD_URL_BASE)).status == 200
    assert (await client.get(f"/{DOMAIN}_files/mode-train.svg")).status == 404
    assert (await client.get(f"/{DOMAIN}_files/line-colors.json")).status == 404


async def test_failed_registration_is_tried_again_next_time(hass: HomeAssistant, http, hass_client) -> None:
    with (
        patch.object(hass.http, "register_view", side_effect=RuntimeError("server not ready")),
        pytest.raises(RuntimeError),
    ):
        await async_serve_card(hass, "1.0.0")
    await async_serve_card(hass, "1.0.0")
    client = await hass_client()
    assert (await client.get(CARD_URL_BASE)).status == 200
