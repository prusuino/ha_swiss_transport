"""Timetable questions for a voice assistant that uses a language model.

Home Assistant (2026.10 and newer) asks this platform for its tools when a
conversation agent with access to Assist handles a request. The model can
then answer "when does the next train to Bern leave?" for any stop in
Switzerland, not only for the ones set up as sensors. Both tools only read
the public timetable.

The names of the configured stops and routes are handed to the model only
where their sensor is exposed to the assistant: they say where someone
lives and works, and the model may run in a cloud.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, override

import probatio

from homeassistant.components.homeassistant import async_should_expose
from homeassistant.components.llm import LLMTools
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.llm import (
    LLM_API_ASSIST,
    LLMContext,
    Tool,
    ToolAnnotations,
    ToolInput,
    ToolResult,
)
from homeassistant.util import dt as dt_util

from .const import (
    CONF_ENTRY_TYPE,
    CONF_FROM_ID,
    CONF_FROM_NAME,
    CONF_STATION_ID,
    CONF_STATION_NAME,
    CONF_TO_ID,
    CONF_TO_NAME,
    DOMAIN,
    ENTRY_TYPE_CONNECTION,
    LINE_LABEL_FULL,
    TRANSPORT_TYPES,
)
from .services import async_connections, async_departures

# A spoken answer names a few departures, not a whole board.
DEFAULT_DEPARTURES = 6
MAX_DEPARTURES = 20
DEFAULT_CONNECTIONS = 3
MAX_CONNECTIONS = 6

_ANNOTATIONS = ToolAnnotations(read_only=True, destructive=False, idempotent=True, open_world=True)
_TIME_HINT = "Swiss local time as YYYY-MM-DDTHH:MM. Leave out for now."

_DEPARTURE_KEYS = ("line", "to", "departure", "in_minutes", "delay", "platform", "platform_changed", "cancelled")
_CONNECTION_KEYS = (
    "departure",
    "in_minutes",
    "arrival",
    "duration_min",
    "transfers",
    "delay",
    "dep_platform",
    "arr_platform",
    "products",
    "changes",
)

PROMPT = (
    "For questions about public transport in Switzerland use the swiss_transport tools. "
    "Delays are in minutes; without a delay value the punctuality is not known. Name the line, the time and the platform, and say so when a "
    "departure is cancelled. If no stop is named and none is known, ask for it."
)


def _short(record: dict[str, Any], keys: tuple[str, ...], when: datetime | None) -> dict[str, Any]:
    """Only what an answer needs; nothing that is empty or does not apply. A
    zero stays: on time, leaving now and no change are answers. The countdown
    only helps for what leaves now, not where a time was asked for."""
    return {
        key: record[key]
        for key in keys
        if not (when and key == "in_minutes")
        and record[key] is not None
        and record[key] is not False
        and record[key] not in ("", [])
    }


def _known_ids(hass: HomeAssistant) -> dict[str, str]:
    """The configured stops, {name in lower case: id}: they need no search."""
    known: dict[str, str] = {}
    for entry in hass.config_entries.async_entries(DOMAIN):
        for name, number in (
            (CONF_STATION_NAME, CONF_STATION_ID),
            (CONF_FROM_NAME, CONF_FROM_ID),
            (CONF_TO_NAME, CONF_TO_ID),
        ):
            if entry.data.get(name) and entry.data.get(number):
                known[entry.data[name].strip().lower()] = str(entry.data[number])
    return known


async def _swiss_time(text: str | None) -> datetime | None:
    if not text:
        return None
    zone = await dt_util.async_get_time_zone("Europe/Zurich")
    moment = datetime.fromisoformat(text)
    return moment.replace(tzinfo=zone) if moment.tzinfo is None else moment.astimezone(zone)


def _bad_time(text: str) -> ToolResult:
    return ToolResult(data={"error": f"Not a time in the form YYYY-MM-DDTHH:MM: {text}"}, error=True)


class GetDeparturesTool(Tool):
    """The next departures at any stop."""

    name = f"{DOMAIN}__get_departures"
    title = "Get public transport departures"
    description = (
        "Get the next departures of trains, trams, buses, ships and cableways at a stop in "
        "Switzerland, with delay, platform and cancellations. The answer names the stop that was "
        "found. To travel to a certain place use get_connections instead."
    )
    annotations = _ANNOTATIONS
    integration = DOMAIN
    parameters = probatio.Schema(
        {
            probatio.Required("station", description="Name of the stop, e.g. Bern or Zürich, Bellevue"): str,
            probatio.Optional("time", description=_TIME_HINT): str,
            probatio.Optional("transportations", description="Only these kinds"): [probatio.In(TRANSPORT_TYPES)],
            probatio.Optional("limit", default=DEFAULT_DEPARTURES): probatio.All(
                probatio.Coerce(int), probatio.Range(min=1, max=MAX_DEPARTURES)
            ),
        }
    )

    @override
    async def async_call(self, hass: HomeAssistant, tool_input: ToolInput, llm_context: LLMContext) -> ToolResult:
        """Read the board."""
        args = self.parameters(tool_input.tool_args)
        try:
            when = await _swiss_time(args.get("time"))
        except ValueError:
            return _bad_time(args["time"])
        stop = _known_ids(hass).get(args["station"].strip().lower(), args["station"])
        board = await async_departures(hass, stop, args["limit"], args.get("transportations"), when, LINE_LABEL_FULL)
        return ToolResult(
            data={
                "station": board["station_name"],
                "departures": [_short(row, _DEPARTURE_KEYS, when) for row in board["departures"][: args["limit"]]],
            }
        )


class GetConnectionsTool(Tool):
    """The next connections between any two stops."""

    name = f"{DOMAIN}__get_connections"
    title = "Get public transport connections"
    description = (
        "Get connections by public transport between two stops in Switzerland, with changes, "
        "duration, delay and platforms. The answer names the stops that were found. It does not "
        "say whether a train is cancelled; get_departures of the first stop does."
    )
    annotations = _ANNOTATIONS
    integration = DOMAIN
    parameters = probatio.Schema(
        {
            probatio.Required("from", description="Name of the stop to leave from"): str,
            probatio.Required("to", description="Name of the stop to go to"): str,
            probatio.Optional("time", description=_TIME_HINT): str,
            probatio.Optional(
                "arrive_by", default=False, description="True if time is the latest arrival, not the departure"
            ): bool,
            probatio.Optional("limit", default=DEFAULT_CONNECTIONS): probatio.All(
                probatio.Coerce(int), probatio.Range(min=1, max=MAX_CONNECTIONS)
            ),
        }
    )

    @override
    async def async_call(self, hass: HomeAssistant, tool_input: ToolInput, llm_context: LLMContext) -> ToolResult:
        """Search the timetable."""
        args = self.parameters(tool_input.tool_args)
        try:
            when = await _swiss_time(args.get("time"))
        except ValueError:
            return _bad_time(args["time"])
        known = _known_ids(hass)
        start, destination = (known.get(args[key].strip().lower(), args[key]) for key in ("from", "to"))
        result = await async_connections(hass, start, destination, args["limit"], when, args["arrive_by"])
        return ToolResult(
            data={
                "from": result["from_name"],
                "to": result["to_name"],
                "connections": [_short(row, _CONNECTION_KEYS, when) for row in result["connections"][: args["limit"]]],
            }
        )


@callback
def _exposed_names(hass: HomeAssistant, assistant: str) -> tuple[list[str], list[str]]:
    """The configured stops and routes whose sensor the assistant may see."""
    stops: list[str] = []
    routes: list[str] = []
    registry = er.async_get(hass)
    for entry in hass.config_entries.async_entries(DOMAIN):
        is_route = entry.data.get(CONF_ENTRY_TYPE) == ENTRY_TYPE_CONNECTION
        unique_id = f"{entry.entry_id}_{'connections' if is_route else 'departures'}"
        entity_id = registry.async_get_entity_id("sensor", DOMAIN, unique_id)
        if entity_id is None or not async_should_expose(hass, assistant, entity_id):
            continue
        if is_route:
            routes.append(f"{entry.data[CONF_FROM_NAME]} to {entry.data[CONF_TO_NAME]}")
        else:
            stops.append(entry.data[CONF_STATION_NAME])
    return stops, routes


@callback
def async_get_tools(hass: HomeAssistant, llm_context: LLMContext, api_id: str) -> LLMTools | None:
    """The timetable tools, for Assist."""
    if api_id != LLM_API_ASSIST or not hass.config_entries.async_loaded_entries(DOMAIN):
        return None
    stops, routes = _exposed_names(hass, llm_context.assistant)
    today = dt_util.now()
    prompt = f"{PROMPT} Today is {today:%A}, {today:%Y-%m-%d}."
    if stops:
        prompt += f" The user's own stops: {'; '.join(stops)}."
    if routes:
        prompt += f" The user's own routes: {'; '.join(routes)}."
    return LLMTools(tools=[GetDeparturesTool(), GetConnectionsTool()], prompt=prompt)
