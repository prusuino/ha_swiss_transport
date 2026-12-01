"""Entity names, icons and error messages come from the translation files,
and the entities keep the ids they always had."""
from __future__ import annotations

import json
from pathlib import Path

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.translation import async_get_exception_message
from homeassistant.helpers.update_coordinator import UpdateFailed

from custom_components.swiss_transport.const import (
    CONTROL_MODE_UNIQUE,
    CONTROL_TIME_UNIQUE,
    DOMAIN,
    MODE_ENTITY_ID,
    TIME_ENTITY_ID,
)

from .common import BOARD_ENTITY, ROUTE_ENTITY, FakeApi, add_board, add_connection, poll, setup

COMPONENT = Path(__file__).parent.parent / "custom_components" / DOMAIN
LANGUAGES = ("de", "en", "fr", "it")

# device name + entity name, per language of Home Assistant
NAMES = {
    "en": ("Bern Departures", "Bern → Thun Connections", "Departures dashboard controls Timetable moment", "Departures dashboard controls Timetable mode"),
    "de": ("Bern Abfahrten", "Bern → Thun Verbindungen", "ÖV Dashboard-Steuerung ÖV Zeitpunkt", "ÖV Dashboard-Steuerung ÖV Modus"),
    "fr": ("Bern Départs", "Bern → Thun Liaisons", "Commandes du tableau de bord Moment horaire", "Commandes du tableau de bord Mode horaire"),
    "it": ("Bern Partenze", "Bern → Thun Collegamenti", "Controlli del cruscotto Momento orario", "Controlli del cruscotto Modalità orario"),
}


def _texts(name: str) -> dict:
    return json.loads((COMPONENT / name).read_text(encoding="utf-8"))


async def test_entity_ids_and_unique_ids_are_what_they_always_were(hass: HomeAssistant, api: FakeApi) -> None:
    await setup(hass, add_board(hass))
    await setup(hass, add_connection(hass))
    registry = er.async_get(hass)
    found = {
        entity.entity_id: (entity.unique_id, entity.translation_key, entity.disabled_by)
        for entity in registry.entities.values()
        if entity.platform == DOMAIN
    }
    assert found == {
        "sensor.swiss_transport_bern_0001": ("board0001_departures", "departures", None),
        "sensor.swiss_transport_bern_thun_0001": ("route0001_connections", "connections", None),
        "datetime.swiss_transport_time": (CONTROL_TIME_UNIQUE, "time", None),
        "select.swiss_transport_mode": (CONTROL_MODE_UNIQUE, "mode", None),
    }
    assert (BOARD_ENTITY, ROUTE_ENTITY) == ("sensor.swiss_transport_bern_0001", "sensor.swiss_transport_bern_thun_0001")
    assert (TIME_ENTITY_ID, MODE_ENTITY_ID) == ("datetime.swiss_transport_time", "select.swiss_transport_mode")
    assert (CONTROL_TIME_UNIQUE, CONTROL_MODE_UNIQUE) == ("swiss_transport_time", "swiss_transport_mode")
    for entity_id in found:
        assert hass.states.get(entity_id) is not None


@pytest.mark.parametrize("language", LANGUAGES)
async def test_entity_names_come_from_the_translations(hass: HomeAssistant, api: FakeApi, language: str) -> None:
    hass.config.language = language
    await setup(hass, add_board(hass))
    await setup(hass, add_connection(hass))
    names = tuple(
        hass.states.get(entity_id).attributes["friendly_name"]
        for entity_id in (BOARD_ENTITY, ROUTE_ENTITY, TIME_ENTITY_ID, MODE_ENTITY_ID)
    )
    assert names == NAMES[language]
    entity = _texts(f"translations/{language}.json")["entity"]
    assert names[0] == f"Bern {entity['sensor']['departures']['name']}"
    assert names[1] == f"Bern → Thun {entity['sensor']['connections']['name']}"
    assert names[2].endswith(entity["datetime"]["time"]["name"])
    assert names[3].endswith(entity["select"]["mode"]["name"])


async def test_a_language_without_texts_falls_back_to_english(hass: HomeAssistant, api: FakeApi) -> None:
    hass.config.language = "nl"
    await setup(hass, add_board(hass))
    assert hass.states.get(BOARD_ENTITY).attributes["friendly_name"] == "Bern Departures"
    assert hass.states.get(TIME_ENTITY_ID).attributes["friendly_name"] == "Departures dashboard controls Timetable moment"


async def test_every_entity_has_its_icon_in_the_icon_file(hass: HomeAssistant, api: FakeApi) -> None:
    await setup(hass, add_board(hass))
    await setup(hass, add_connection(hass))
    icons = _texts("icons.json")["entity"]
    assert icons == {
        "datetime": {"time": {"default": "mdi:clock-edit-outline"}},
        "select": {"mode": {"default": "mdi:clock-time-four-outline"}},
        "sensor": {
            "connections": {"default": "mdi:transit-connection-variant"},
            "departures": {"default": "mdi:train"},
        },
    }
    for entity in er.async_get(hass).entities.values():
        if entity.platform == DOMAIN:
            assert entity.translation_key in icons[entity.domain]
            assert entity.original_icon is None


@pytest.mark.parametrize(
    ("add", "route", "seconds"),
    [(add_board, "board", 91), (add_connection, "connections", 301)],
)
async def test_failed_refresh_carries_a_translated_message(hass: HomeAssistant, api: FakeApi, freezer, add, route: str, seconds: int) -> None:
    entry = await setup(hass, add(hass))
    api.fail[route] = 502
    await poll(hass, freezer, seconds)
    error = entry.runtime_data.last_exception
    assert isinstance(error, UpdateFailed)
    assert error.translation_domain == DOMAIN
    assert error.translation_key == "update_failed"
    assert set(error.translation_placeholders) == {"host", "error"}
    assert error.translation_placeholders["host"] == "transport.opendata.ch"
    assert "502" in error.translation_placeholders["error"]
    # the log keeps the plain English message
    assert str(error) == f"transport.opendata.ch unreachable: {error.translation_placeholders['error']}"
    translated = async_get_exception_message(DOMAIN, "update_failed", {"host": "transport.opendata.ch", "error": "boom"})
    assert translated == "The timetable service at transport.opendata.ch could not be read: boom"


@pytest.mark.parametrize("language", LANGUAGES)
def test_every_language_has_the_names_and_messages(language: str) -> None:
    texts = _texts(f"translations/{language}.json")
    assert texts["entity"]["sensor"]["departures"]["name"]
    assert texts["entity"]["sensor"]["connections"]["name"]
    assert texts["entity"]["datetime"]["time"]["name"]
    assert texts["entity"]["select"]["mode"]["name"]
    assert set(texts["entity"]["select"]["mode"]["state"]) == {"live", "depart", "arrive"}
    for key in ("station_not_found", "api_unreachable", "rate_limited", "update_failed"):
        assert texts["exceptions"][key]["message"]
    assert "{host}" in texts["exceptions"]["update_failed"]["message"]
    assert "{error}" in texts["exceptions"]["update_failed"]["message"]


def test_strings_and_english_are_the_same() -> None:
    assert _texts("strings.json") == _texts("translations/en.json")
