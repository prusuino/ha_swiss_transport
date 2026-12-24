"""Departure-board sensor: state = next departure time, attributes = the
full list of upcoming departures for the station."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity
from homeassistant.util import slugify

from .const import (
    CONF_ENTRY_TYPE,
    CONF_LIMIT,
    CONF_LINE_LABEL,
    CONF_FROM_ID,
    CONF_FROM_NAME,
    DEFAULT_LIMIT,
    DEFAULT_LINE_LABEL,
    CONF_STATION_NAME,
    CONF_TO_ID,
    CONF_TO_NAME,
    DOMAIN,
    ENTRY_TYPE_CONNECTION,
)
from .coordinator import SwissConnectionCoordinator, SwissTransportCoordinator
from .device import connection_device_info, device_info

ATTRIBUTION = "Data: transport.opendata.ch (opentransportdata.swiss)"
# The station board additionally resolves the address via OpenStreetMap and,
# when a token is configured, real-time data via opentransportdata.swiss.
ATTRIBUTION_STATION = (
    "Data: transport.opendata.ch (opentransportdata.swiss). Address: © OpenStreetMap contributors"
)
ATTRIBUTION_OJP = "Real-time: opentransportdata.swiss (OJP)"


# The coordinator fetches the data; entities never call the API themselves.
PARALLEL_UPDATES = 0


def _suggested_entity_id(entry: ConfigEntry, *names: str) -> str:
    """Object id suggested for a new entity: the stop name(s) plus a short tag
    from the config entry, so two stops whose names slugify identically (the
    railway station and the tram stop of the same place, say) do not collide
    into a `_2` suffix. Only a suggestion — entities already in the registry
    keep the ids they have."""
    tag = slugify(entry.entry_id[-4:])
    return f"sensor.swiss_transport_{slugify('_'.join(names))}_{tag}"


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    coordinator = entry.runtime_data
    sensor: SwissConnectionSensor | SwissTransportDeparturesSensor
    if entry.data.get(CONF_ENTRY_TYPE) == ENTRY_TYPE_CONNECTION:
        sensor = SwissConnectionSensor(hass, coordinator, entry)
    else:
        sensor = SwissTransportDeparturesSensor(hass, coordinator, entry)
    async_add_entities([sensor])


def _configured_limit(entry: ConfigEntry) -> int:
    """The number of entries the entry is configured to fetch (Configure dialog)."""
    return int(entry.options.get(CONF_LIMIT, entry.data.get(CONF_LIMIT, DEFAULT_LIMIT)))


def _line_label(entry: ConfigEntry) -> str:
    """How train lines are named; the cards name them the same way when they
    read the timetable for another time themselves."""
    return str(entry.options.get(CONF_LINE_LABEL, DEFAULT_LINE_LABEL))


class SwissTransportDeparturesSensor(CoordinatorEntity[SwissTransportCoordinator], SensorEntity):
    """Next departure at a station; the full board is in the attributes."""

    _attr_has_entity_name = True
    _attr_device_class = SensorDeviceClass.TIMESTAMP
    _attr_translation_key = "departures"
    # The board changes with nearly every refresh; recorded, each one would
    # add a full copy of the list to the database. The attributes stay on the
    # live state for cards, templates, triggers and conditions.
    _unrecorded_attributes = frozenset({"departures", "alerts"})

    @property
    def attribution(self) -> str:
        """Credit every source actually used, including the optional OJP
        real-time feed when the board was enriched with it."""
        base = ATTRIBUTION_STATION
        if (self.coordinator.data or {}).get("realtime"):
            return f"{base}. {ATTRIBUTION_OJP}"
        return base

    def __init__(
        self, hass: HomeAssistant, coordinator: SwissTransportCoordinator, entry: ConfigEntry
    ) -> None:
        super().__init__(coordinator)
        self._hass_ref = hass
        self._entry = entry
        name = entry.data.get(CONF_STATION_NAME) or entry.title
        self._attr_unique_id = f"{entry.entry_id}_departures"
        self._attr_device_info = device_info(hass, entry)
        self.entity_id = _suggested_entity_id(entry, name)

    @property
    def native_value(self) -> datetime | None:
        deps = (self.coordinator.data or {}).get("departures") or []
        if not deps:
            return None
        # device_class timestamp expects a timezone-aware datetime.
        return datetime.fromtimestamp(deps[0]["departure_ts"], tz=timezone.utc)

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        data = self.coordinator.data or {}
        deps = data.get("departures") or []
        return {
            "station_id": data.get("station_id"),
            "station_name": data.get("station_name"),
            "address": data.get("address"),
            "latitude": data.get("latitude"),
            "longitude": data.get("longitude"),
            # Delivered vs. configured: the board may hold fewer rows than
            # asked for (late evening, small stop); the bundled cards size
            # themselves by the configured limit.
            "departure_count": len(deps),
            "limit": _configured_limit(self._entry),
            "line_label": _line_label(self._entry),
            # True when the board was enriched with opentransportdata.swiss
            # OJP real-time data (second-accurate delays, platform changes,
            # disruption messages).
            "realtime": bool(data.get("realtime")),
            # Active disruption messages for the station (OJP only).
            "alerts": data.get("alerts") or [],
            # The lines and directions the board is limited to ("6|H"), empty
            # when it shows the whole stop.
            "direction_filter": data.get("direction_filter") or [],
            # The whole board — the bundled card renders this; also handy for
            # templates and automations.
            "departures": deps,
        }


class SwissConnectionSensor(CoordinatorEntity[SwissConnectionCoordinator], SensorEntity):
    """Next connection for a saved from -> to route; the full list is in the
    attributes and rendered by the connection card."""

    _attr_has_entity_name = True
    _attr_attribution = ATTRIBUTION
    _attr_device_class = SensorDeviceClass.TIMESTAMP
    _attr_translation_key = "connections"
    # Not recorded, for the same reason as the departure board.
    _unrecorded_attributes = frozenset({"connections"})

    def __init__(
        self, hass: HomeAssistant, coordinator: SwissConnectionCoordinator, entry: ConfigEntry
    ) -> None:
        super().__init__(coordinator)
        self._hass_ref = hass
        self._entry = entry
        frm = entry.data.get(CONF_FROM_NAME) or ""
        to = entry.data.get(CONF_TO_NAME) or ""
        self._attr_unique_id = f"{entry.entry_id}_connections"
        self._attr_device_info = connection_device_info(hass, entry)
        self.entity_id = _suggested_entity_id(entry, frm, to)

    @property
    def native_value(self) -> datetime | None:
        cons = (self.coordinator.data or {}).get("connections") or []
        if not cons:
            return None
        return datetime.fromtimestamp(cons[0]["departure_ts"], tz=timezone.utc)

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        data = self.coordinator.data or {}
        cons = data.get("connections") or []
        return {
            "from_name": data.get("from_name") or self._entry.data.get(CONF_FROM_NAME),
            "to_name": data.get("to_name") or self._entry.data.get(CONF_TO_NAME),
            # Station IDs let the bundled card query the timetable for a chosen
            # time directly (global date/time selection on the dashboard).
            "from_id": self._entry.data.get(CONF_FROM_ID),
            "to_id": self._entry.data.get(CONF_TO_ID),
            "connection_count": len(cons),
            "limit": _configured_limit(self._entry),
            "line_label": _line_label(self._entry),
            "connections": cons,
        }
