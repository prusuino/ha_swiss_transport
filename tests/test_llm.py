"""The tools for a voice assistant with a language model: any stop, any
time, the names of the user's own stops only where they are exposed, and
the errors the model gets to read. Everything goes through Home Assistant's
Assist API, where a conversation agent finds the tools."""
from __future__ import annotations

import pytest
from homeassistant.components.homeassistant.exposed_entities import async_expose_entity
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import llm
from homeassistant.setup import async_setup_component

from custom_components.swiss_transport.const import DOMAIN

from .common import (
    BERN,
    BOARD_ENTITY,
    BOARD_URL,
    CONNECTIONS_URL,
    LOCATIONS_URL,
    ROUTE_ENTITY,
    THUN,
    FakeApi,
    add_board,
    add_connection,
    board,
    connection,
    connections,
    departure,
    setup,
)

DEPARTURES = "swiss_transport__get_departures"
CONNECTIONS = "swiss_transport__get_connections"


@pytest.fixture
async def assist(hass: HomeAssistant, api: FakeApi) -> FakeApi:
    await hass.config.async_set_time_zone("Europe/Zurich")
    for component in ("homeassistant", "llm"):
        assert await async_setup_component(hass, component, {})
    return api


async def _instance(hass: HomeAssistant) -> llm.APIInstance:
    context = llm.LLMContext(
        platform="test", context=Context(), language="de", assistant="conversation", device_id=None
    )
    return await llm.async_get_api(hass, llm.LLM_API_ASSIST, context)


async def _call(hass: HomeAssistant, tool: str, **args) -> llm.ToolResult:
    instance = await _instance(hass)
    # the instance itself would also write to the trace of the conversation
    # component, whose packages are not part of the test environment
    chosen = next(item for item in instance.tools if item.name == tool)
    result = await chosen.async_call(hass, llm.ToolInput(tool, args), instance.llm_context)
    assert isinstance(result, llm.ToolResult)
    return result


def _ours(instance: llm.APIInstance) -> list[llm.Tool]:
    return [tool for tool in instance.tools if tool.name.startswith(DOMAIN)]


async def test_the_tools_are_offered_once_the_integration_is_set_up(
    hass: HomeAssistant, assist: FakeApi, caplog: pytest.LogCaptureFixture
) -> None:
    assert await async_setup_component(hass, DOMAIN, {})
    assert _ours(await _instance(hass)) == []

    entry = await setup(hass, add_board(hass))
    tools = _ours(await _instance(hass))
    assert {tool.name for tool in tools} == {DEPARTURES, CONNECTIONS}
    assert all(tool.annotations.read_only and tool.integration == DOMAIN for tool in tools)
    assert "swiss_transport" not in caplog.text or "LLM" not in caplog.text

    await hass.config_entries.async_unload(entry.entry_id)
    assert _ours(await _instance(hass)) == []


async def test_own_stops_are_named_only_where_they_are_exposed(hass: HomeAssistant, assist: FakeApi) -> None:
    await setup(hass, add_board(hass))
    await setup(hass, add_connection(hass))
    for entity in (BOARD_ENTITY, ROUTE_ENTITY):
        async_expose_entity(hass, "conversation", entity, False)
    prompt = (await _instance(hass)).api_prompt
    assert "swiss_transport tools" in prompt and "Bern" not in prompt
    assert "Today is Monday, 2026-11-09." in prompt

    for entity in (BOARD_ENTITY, ROUTE_ENTITY):
        async_expose_entity(hass, "conversation", entity, True)
    prompt = (await _instance(hass)).api_prompt
    assert "The user's own stops: Bern." in prompt
    assert "The user's own routes: Bern to Thun." in prompt


async def test_departures_of_any_stop(hass: HomeAssistant, assist: FakeApi) -> None:
    await setup(hass, add_board(hass))
    assist.stations["thun"] = [THUN]
    assist.board = board([departure(4, "S", "9", "Thun", delay=2, platform="3", new_platform="5"), departure(12, cancelled=True)])
    before = len(assist.requests(BOARD_URL))
    result = await _call(hass, DEPARTURES, station="Thun", transportations=["train"], limit=2)

    assert not result.error
    assert len(assist.requests(LOCATIONS_URL)) == 1
    query = assist.requests(BOARD_URL)[before][1].query
    assert (query["id"], query["limit"], query["transportations"]) == (THUN["id"], "2", "train")
    assert "datetime" not in query
    first, second = result.data["departures"]
    # only what an answer needs: nothing empty, nothing that does not apply
    assert {key: first[key] for key in first if key != "departure"} == {
        "line": "S9", "to": "Thun", "in_minutes": 4, "delay": 2, "platform": "5", "platform_changed": True,
    }
    assert second["cancelled"] is True and second["delay"] == 0 and "platform_changed" not in second


async def test_a_configured_stop_needs_no_search_and_a_time_is_swiss(hass: HomeAssistant, assist: FakeApi) -> None:
    await setup(hass, add_board(hass))
    result = await _call(hass, DEPARTURES, station=" bern", time="2026-11-10T17:05")
    assert "departure" in result.data["departures"][0] and "in_minutes" not in result.data["departures"][0]
    assert assist.requests(LOCATIONS_URL) == []
    query = assist.requests(BOARD_URL)[-1][1].query
    assert (query["id"], query["datetime"]) == (BERN["id"], "2026-11-10 17:05")
    # a time that carries a zone is converted
    await _call(hass, DEPARTURES, station="Bern", time="2026-11-10T16:05:00+00:00")
    assert assist.requests(BOARD_URL)[-1][1].query["datetime"] == "2026-11-10 17:05"


async def test_connections_now_and_with_an_arrival_time(hass: HomeAssistant, assist: FakeApi) -> None:
    await setup(hass, add_board(hass))
    assist.connections = connections([connection(6, delay=3), connection(36), connection(66), connection(96)])
    result = await _call(hass, CONNECTIONS, **{"from": "Bern", "to": "Thun"})
    assert (result.data["from"], result.data["to"]) == ("Bern", "Thun")
    assert len(result.data["connections"]) == 3
    first = result.data["connections"][0]
    assert (first["in_minutes"], first["duration_min"], first["delay"], first["dep_platform"]) == (6, 20, 3, "4")
    assert first["transfers"] == 0 and "legs" not in first
    assert "time" not in assist.requests(CONNECTIONS_URL)[-1][1].query

    await _call(hass, CONNECTIONS, **{"from": "Bern", "to": "Thun", "time": "2026-11-10T09:00", "arrive_by": True})
    query = assist.requests(CONNECTIONS_URL)[-1][1].query
    assert (query["date"], query["time"], query["isArrivalTime"]) == ("2026-11-10", "09:00", "1")
    await _call(hass, CONNECTIONS, **{"from": "Bern", "to": "Thun", "time": "2026-11-10T09:00"})
    assert "isArrivalTime" not in assist.requests(CONNECTIONS_URL)[-1][1].query


async def test_what_the_model_reads_when_it_does_not_work(hass: HomeAssistant, assist: FakeApi) -> None:
    await setup(hass, add_board(hass))
    for tool, args in ((DEPARTURES, {"station": "Bern"}), (CONNECTIONS, {"from": "Bern", "to": "Thun"})):
        result = await _call(hass, tool, time="half past nine", **args)
        assert result.error and "half past nine" in result.data["error"]
    with pytest.raises(HomeAssistantError, match="Nowhere"):
        await _call(hass, DEPARTURES, station="Nowhere")
    assist.fail["board"] = 429
    with pytest.raises(HomeAssistantError):
        await _call(hass, DEPARTURES, station="Bern")
