"""The files for the browser: code is checked for a new version on every
page load, only known files are served."""
from __future__ import annotations

from pathlib import Path

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component

from custom_components.swiss_transport.static_files import async_serve_files, list_files


def _directory(tmp_path: Path) -> Path:
    (tmp_path / "icons").mkdir()
    (tmp_path / "card.js").write_text("customElements.define('x-card', class {});", encoding="utf-8")
    (tmp_path / "icons" / "sun.svg").write_text("<svg/>", encoding="utf-8")
    (tmp_path / "notes.txt").write_text("internal", encoding="utf-8")
    return tmp_path


def test_files_are_listed_with_their_folders(tmp_path: Path) -> None:
    assert list_files(_directory(tmp_path)) == {"card.js", "icons/sun.svg", "notes.txt"}


async def test_code_is_checked_on_every_load(hass: HomeAssistant, hass_client_no_auth, tmp_path: Path) -> None:
    assert await async_setup_component(hass, "http", {})
    await async_serve_files(hass, "/x_files", _directory(tmp_path), other_cache_control="public, max-age=600")
    client = await hass_client_no_auth()

    # a version at the end of the URL, as older instructions asked for, is ignored
    card = await client.get("/x_files/card.js?v=1.0.0")
    assert card.status == 200
    assert card.headers["Cache-Control"] == "no-cache"
    assert "x-card" in await card.text()
    # the browser's question "still current?" is answered without the file
    again = await client.get("/x_files/card.js", headers={"If-None-Match": card.headers["ETag"]})
    assert again.status == 304

    icon = await client.get("/x_files/icons/sun.svg")
    assert icon.status == 200
    assert icon.headers["Cache-Control"] == "public, max-age=600"

    assert (await client.get("/x_files/missing.js")).status == 404
    # Home Assistant itself refuses a path that tries to leave the folder
    assert (await client.get("/x_files/..%2Fsecrets.yaml")).status in (400, 404)


async def test_only_the_named_files_are_served(hass: HomeAssistant, hass_client_no_auth, tmp_path: Path) -> None:
    assert await async_setup_component(hass, "http", {})
    await async_serve_files(hass, "/y_files", _directory(tmp_path), files=["card.js", "gone.js"])
    client = await hass_client_no_auth()
    assert (await client.get("/y_files/card.js")).status == 200
    assert (await client.get("/y_files/notes.txt")).status == 404
    # an image without a rule of its own gets no Cache-Control
    await async_serve_files(hass, "/z_files", tmp_path)
    assert "Cache-Control" not in (await client.get("/z_files/icons/sun.svg")).headers
