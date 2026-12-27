"""Config flow for the Swiss Transport integration.

Add a station in two steps: type part of its name, then pick the exact stop
from the search results. Repeatable — add the integration again for another
station. Options let you adjust the number of departures and the transport
types shown.
"""
from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.selector import (
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)

try:  # Home Assistant 2026.10 and newer validate with probatio
    import probatio as vol
except ImportError:  # pragma: no cover - older Home Assistant
    import voluptuous as vol  # type: ignore[no-redef]

# Whether the entry's update listener reloads the entry on a change (then a
# reconfigure must not reload again, see _finish).
_LISTENER_RELOADS = False

from .const import (
    CONF_ENTRY_TYPE,
    CONF_FROM_ID,
    CONF_FROM_NAME,
    CONF_LIMIT,
    CONF_LINE_LABEL,
    CONF_DIRECTIONS,
    CONF_OJP_TOKEN,
    CONF_STATION_ID,
    CONF_STATION_NAME,
    CONF_TO_ID,
    CONF_TO_NAME,
    CONF_TRANSPORTATIONS,
    DEFAULT_CONNECTION_LIMIT,
    DEFAULT_LIMIT,
    DEFAULT_LINE_LABEL,
    DOMAIN,
    ENTRY_TYPE_CONNECTION,
    ENTRY_TYPE_STATION,
    MAX_CONNECTION_LIMIT,
    LINE_LABELS,
    MAX_LIMIT,
    TRANSPORT_TYPES,
)
from .coordinator import (
    OjpAuthError,
    async_fetch_directions,
    async_search_stations,
    async_validate_ojp_token,
    direction_order,
    directions_store,
)
from .localization import t, transport_type_label

CONF_QUERY = "query"
CONF_MODE = "mode"
CONF_FROM_QUERY = "from_query"
CONF_TO_QUERY = "to_query"
MODE_STATION = "station"
MODE_CONNECTION = "connection"


def _limit_selector() -> NumberSelector:
    return NumberSelector(
        NumberSelectorConfig(min=1, max=MAX_LIMIT, step=1, mode=NumberSelectorMode.BOX)
    )


def _line_label_selector() -> SelectSelector:
    # Labels come from strings.json (selector.line_label).
    return SelectSelector(
        SelectSelectorConfig(
            options=list(LINE_LABELS),
            mode=SelectSelectorMode.DROPDOWN,
            translation_key=CONF_LINE_LABEL,
        )
    )


def _directions_selector(choices: dict[str, str]) -> SelectSelector:
    return SelectSelector(
        SelectSelectorConfig(
            options=[SelectOptionDict(value=key, label=label) for key, label in choices.items()],
            multiple=True,
            mode=SelectSelectorMode.LIST,
            sort=False,
        )
    )


async def _async_direction_choices(hass: HomeAssistant, token: str, station_id: str, chosen: list[str], coordinator: Any) -> dict[str, str]:
    """The lines and directions to choose from at a stop: what leaves there
    now and at a few later times according to the real-time source (the
    peaks, a weekend night), what the board has seen there before, and
    whatever is chosen already. Empty without a token, and when nothing is
    known or chosen. What the look ahead finds is remembered by the board."""
    choices: dict[str, str] = {}
    if token:
        try:
            choices = await async_fetch_directions(hass, token, station_id)
        except Exception:  # noqa: BLE001 - the dialog opens without the choice rather than not at all
            choices = {}
        if hasattr(coordinator, "remember_directions"):
            coordinator.remember_directions(choices)
        choices = {**(getattr(coordinator, "seen_directions", None) or {}), **choices}
    for key in chosen:
        if key not in choices:
            line, _, direction = key.partition("|")
            choices[key] = f"{line} ({direction})"
    return {key: choices[key] for key in sorted(choices, key=direction_order)}


def _token_selector() -> TextSelector:
    return TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD))


def _effective_token(hass: HomeAssistant) -> str:
    """The OJP token currently configured anywhere in the integration. The
    token is integration-wide: set once, it applies to every station board."""
    for entry in hass.config_entries.async_entries(DOMAIN):
        tok = (entry.options.get(CONF_OJP_TOKEN) or entry.data.get(CONF_OJP_TOKEN) or "").strip()
        if tok:
            return tok
    return ""


def _probe_station_id(hass: HomeAssistant, entry: ConfigEntry) -> str:
    """A station to test the token against: the entry's own, or that of any
    station board when the entry is a saved connection."""
    for candidate in (entry, *hass.config_entries.async_entries(DOMAIN)):
        station_id = candidate.data.get(CONF_STATION_ID)
        if station_id:
            return str(station_id)
    return "8507000"  # Bern


async def _async_check_ojp_token(hass: HomeAssistant, token: str, station_id: str) -> dict[str, str]:
    """Probe opentransportdata.swiss with the token before it is stored, so a
    bad token is reported in the form instead of failing silently later.
    Returns the form errors to show — empty when the token is accepted."""
    try:
        await async_validate_ojp_token(hass, token, station_id)
    except OjpAuthError:
        return {"base": "invalid_auth"}
    except Exception:  # noqa: BLE001 - map to form error
        return {"base": "cannot_connect"}
    return {}


def _apply_token_everywhere(hass: HomeAssistant, token: str, current_entry_id: str | None = None) -> None:
    """Keep the OJP token consistent across all entries so it can be managed
    from any one of them. Options are the single source of truth; the token is
    stripped from entry .data. The current entry's options are set by the
    caller's returned result, so only its .data is cleaned here."""
    token = (token or "").strip()
    for entry in hass.config_entries.async_entries(DOMAIN):
        new_options = dict(entry.options)
        new_data = dict(entry.data)
        changed = False
        if entry.entry_id != current_entry_id:
            if token:
                if new_options.get(CONF_OJP_TOKEN) != token:
                    new_options[CONF_OJP_TOKEN] = token
                    changed = True
            elif CONF_OJP_TOKEN in new_options:
                new_options.pop(CONF_OJP_TOKEN)
                changed = True
        if CONF_OJP_TOKEN in new_data:
            new_data.pop(CONF_OJP_TOKEN)
            changed = True
        if changed:
            hass.config_entries.async_update_entry(entry, data=new_data, options=new_options)


def _transport_selector(hass: HomeAssistant) -> SelectSelector:
    return SelectSelector(
        SelectSelectorConfig(
            options=[
                SelectOptionDict(value=v, label=transport_type_label(v, hass))
                for v in TRANSPORT_TYPES
            ],
            multiple=True,
            mode=SelectSelectorMode.LIST,
            sort=False,
        )
    )


class SwissTransportConfigFlow(ConfigFlow, domain=DOMAIN):
    """Search for a station, then pick it."""

    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return SwissTransportOptionsFlow()

    def __init__(self) -> None:
        self._results: dict[str, dict[str, Any]] = {}
        self._entry: ConfigEntry | None = None
        self._from: dict[str, Any] | None = None  # chosen origin (connection mode)

    # ------------------------------------------------------------ reconfigure

    async def async_step_reconfigure(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Change the entry with the same steps as its setup. The entry
        keeps its id, so its entities keep their ids and history; the
        entities of a station or location that is no longer selected are
        removed and the reload creates the new ones."""
        self._entry = self._get_reconfigure_entry()
        if self._entry.data.get(CONF_ENTRY_TYPE) == ENTRY_TYPE_CONNECTION:
            return await self.async_step_connection()
        return await self.async_step_station()

    # ------------------------------------------------------- reauthentication

    async def async_step_reauth(self, entry_data: Mapping[str, Any]) -> ConfigFlowResult:
        """opentransportdata.swiss rejected the real-time token."""
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Ask for a new token. An empty field removes the token, and the
        boards go on without real-time data."""
        entry = self._get_reauth_entry()
        errors: dict[str, str] = {}
        if user_input is not None:
            token = (user_input.get(CONF_OJP_TOKEN) or "").strip()
            if token:
                errors = await _async_check_ojp_token(self.hass, token, _probe_station_id(self.hass, entry))
            if not errors:
                # The token is integration-wide: every other entry gets it,
                # and their update listeners refresh the boards.
                _apply_token_everywhere(self.hass, token, current_entry_id=entry.entry_id)
                options = dict(entry.options)
                if token:
                    options[CONF_OJP_TOKEN] = token
                else:
                    options.pop(CONF_OJP_TOKEN, None)
                self.hass.config_entries.async_update_entry(entry, options=options)
                return self.async_abort(reason="reauth_successful")

        # Never pre-filled: the stored token is the one that was rejected.
        schema = vol.Schema({vol.Optional(CONF_OJP_TOKEN, default=""): _token_selector()})
        return self.async_show_form(step_id="reauth_confirm", data_schema=schema, errors=errors)

    def _default(self, key: str, fallback: Any) -> Any:
        """A form default: the entry's current value while reconfiguring."""
        if self._entry is None:
            return fallback
        return self._entry.options.get(key, self._entry.data.get(key, fallback))

    def _abort_if_taken(self) -> None:
        """Like _abort_if_unique_id_configured, except that the entry being
        reconfigured may keep its own unique id."""
        if self._entry is None or self.unique_id != self._entry.unique_id:
            self._abort_if_unique_id_configured()

    async def _finish(self, *, title: str, data: dict[str, Any], options: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Create the entry, or update the one being reconfigured in place."""
        if self._entry is None:
            if options is not None:
                return self.async_create_entry(title=title, data=data, options=options)
            return self.async_create_entry(title=title, data=data)
        entry = self._entry
        if self.unique_id != entry.unique_id:
            # Another station, location or operator: the entities of the old
            # one would stay behind as orphans. Drop their registry rows; the
            # reload creates the new entities, and one whose unique id comes
            # back gets its entity id back as well.
            registry = er.async_get(self.hass)
            for reg_entry in list(er.async_entries_for_config_entry(registry, entry.entry_id)):
                registry.async_remove(reg_entry.entity_id)
        if data.get(CONF_STATION_ID) != entry.data.get(CONF_STATION_ID):
            # The lines and directions seen belong to the old stop.
            coordinator: Any = getattr(entry, "runtime_data", None)
            if hasattr(coordinator, "async_forget_directions"):
                await coordinator.async_forget_directions()
            else:
                await directions_store(self.hass, entry.entry_id).async_remove()
        # Update, then let the entry's update listener reload it (Home
        # Assistant asks integrations with a listener to do it that way).
        # Where the listener only refreshes, the reload is scheduled here.
        new_options = self._reconfigured_options(entry, data)
        token: str | None = data.pop(CONF_OJP_TOKEN, None)  # None: the form did not ask for it
        if token:
            new_options[CONF_OJP_TOKEN] = token
        elif token is not None:
            new_options.pop(CONF_OJP_TOKEN, None)
        self.hass.config_entries.async_update_entry(
            entry,
            unique_id=self.unique_id,
            title=title,
            data=data,
            options=new_options,
        )
        if token is not None:
            _apply_token_everywhere(self.hass, token, current_entry_id=entry.entry_id)
        if not _LISTENER_RELOADS:
            self.hass.config_entries.async_schedule_reload(entry.entry_id)
        return self.async_abort(reason="reconfigure_successful")

    def _reconfigured_options(self, entry: ConfigEntry, data: dict[str, Any]) -> dict[str, Any]:
        """The options to keep on a reconfigure: the user's current ones,
        except what the form just asked for (options win over the data, so an
        old limit would hide the new one) and, at another stop, the lines and
        directions of the old one."""
        options = dict(entry.options)
        options.pop(CONF_LIMIT, None)
        options.pop(CONF_TRANSPORTATIONS, None)
        if data.get(CONF_STATION_ID) != entry.data.get(CONF_STATION_ID):
            options.pop(CONF_DIRECTIONS, None)
        return options

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            if user_input[CONF_MODE] == MODE_CONNECTION:
                return await self.async_step_connection()
            return await self.async_step_station()

        schema = vol.Schema(
            {
                vol.Required(CONF_MODE, default=MODE_STATION): SelectSelector(
                    SelectSelectorConfig(
                        options=[
                            SelectOptionDict(value=MODE_STATION, label=t("mode_station", self.hass)),
                            SelectOptionDict(value=MODE_CONNECTION, label=t("mode_connection", self.hass)),
                        ],
                        mode=SelectSelectorMode.LIST,
                    )
                ),
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema)

    async def async_step_station(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            query = (user_input.get(CONF_QUERY) or "").strip()
            try:
                stations = await async_search_stations(self.hass, query)
            except Exception:  # noqa: BLE001 - map to form error
                errors["base"] = "cannot_connect"
            else:
                if not stations:
                    errors["base"] = "no_stations_found"
                else:
                    self._results = {s["id"]: s for s in stations}
                    return await self.async_step_pick()

        schema = vol.Schema({vol.Required(CONF_QUERY, default=""): str})
        return self.async_show_form(step_id="station", data_schema=schema, errors=errors)

    async def async_step_pick(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            station = self._results.get(user_input[CONF_STATION_ID])
            if station is None:
                return await self.async_step_user()

            await self.async_set_unique_id(f"station_{station['id']}")
            self._abort_if_taken()

            token = (user_input.get(CONF_OJP_TOKEN) or "").strip()
            if token:
                errors = await _async_check_ojp_token(self.hass, token, station["id"])
            if not errors:
                transportations = user_input.get(CONF_TRANSPORTATIONS) or []
                data = {
                    CONF_ENTRY_TYPE: ENTRY_TYPE_STATION,
                    CONF_STATION_ID: station["id"],
                    CONF_STATION_NAME: station["name"],
                    CONF_LIMIT: int(user_input.get(CONF_LIMIT, DEFAULT_LIMIT)),
                    CONF_TRANSPORTATIONS: transportations,
                }
                # The token is integration-wide. While reconfiguring, _finish
                # stores it and hands it (or its removal) to every other
                # entry; a new board with another token hands it on here.
                if self._entry is not None:
                    data[CONF_OJP_TOKEN] = token
                elif token:
                    data[CONF_OJP_TOKEN] = token
                    _apply_token_everywhere(self.hass, token)
                return await self._finish(
                    title=t("device_name", self.hass, station=station["name"]),
                    data=data,
                )

        options = [
            SelectOptionDict(value=s["id"], label=s["name"])
            for s in self._results.values()
        ]
        schema = vol.Schema(
            {
                vol.Required(CONF_STATION_ID): SelectSelector(
                    SelectSelectorConfig(options=options, mode=SelectSelectorMode.DROPDOWN, sort=False)
                ),
                vol.Optional(CONF_LIMIT, default=int(self._default(CONF_LIMIT, DEFAULT_LIMIT))): _limit_selector(),
                vol.Optional(CONF_TRANSPORTATIONS, default=list(self._default(CONF_TRANSPORTATIONS, None) or [])): _transport_selector(self.hass),
                # Pre-filled with the token already configured elsewhere so a
                # new station inherits it without re-entering. A suggestion, not
                # a default: Home Assistant leaves an emptied field out of the
                # answer, and a default would bring the old token back.
                vol.Optional(
                    CONF_OJP_TOKEN, description={"suggested_value": _effective_token(self.hass)}
                ): _token_selector(),
            }
        )
        return self.async_show_form(step_id="pick", data_schema=schema, errors=errors)

    # --- Connection mode: search origin, then destination ---

    async def async_step_connection(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Search for the origin and destination stations by name."""
        errors: dict[str, str] = {}
        if user_input is not None:
            try:
                from_hits = await async_search_stations(self.hass, (user_input.get(CONF_FROM_QUERY) or "").strip())
                to_hits = await async_search_stations(self.hass, (user_input.get(CONF_TO_QUERY) or "").strip())
            except Exception:  # noqa: BLE001 - map to form error
                errors["base"] = "cannot_connect"
            else:
                if not from_hits or not to_hits:
                    errors["base"] = "no_stations_found"
                else:
                    self._results = {f"from:{s['id']}": s for s in from_hits}
                    self._results.update({f"to:{s['id']}": s for s in to_hits})
                    return await self.async_step_connection_pick()

        schema = vol.Schema(
            {
                vol.Required(CONF_FROM_QUERY, default=""): str,
                vol.Required(CONF_TO_QUERY, default=""): str,
            }
        )
        return self.async_show_form(step_id="connection", data_schema=schema, errors=errors)

    async def async_step_connection_pick(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Pick the exact origin and destination, plus the number of connections."""
        if user_input is not None:
            frm = self._results.get(user_input[CONF_FROM_ID])
            to = self._results.get(user_input[CONF_TO_ID])
            if frm is None or to is None:
                return await self.async_step_connection()

            await self.async_set_unique_id(f"connection_{frm['id']}_{to['id']}")
            self._abort_if_taken()

            return await self._finish(
                title=t("connection_device_name", self.hass, frm=frm["name"], to=to["name"]),
                data={
                    CONF_ENTRY_TYPE: ENTRY_TYPE_CONNECTION,
                    CONF_FROM_ID: frm["id"],
                    CONF_FROM_NAME: frm["name"],
                    CONF_TO_ID: to["id"],
                    CONF_TO_NAME: to["name"],
                    CONF_LIMIT: int(user_input.get(CONF_LIMIT, DEFAULT_CONNECTION_LIMIT)),
                },
            )

        from_options = [
            SelectOptionDict(value=k, label=s["name"])
            for k, s in self._results.items() if k.startswith("from:")
        ]
        to_options = [
            SelectOptionDict(value=k, label=s["name"])
            for k, s in self._results.items() if k.startswith("to:")
        ]
        schema = vol.Schema(
            {
                vol.Required(CONF_FROM_ID): SelectSelector(
                    SelectSelectorConfig(options=from_options, mode=SelectSelectorMode.DROPDOWN, sort=False)
                ),
                vol.Required(CONF_TO_ID): SelectSelector(
                    SelectSelectorConfig(options=to_options, mode=SelectSelectorMode.DROPDOWN, sort=False)
                ),
                vol.Optional(CONF_LIMIT, default=int(self._default(CONF_LIMIT, DEFAULT_CONNECTION_LIMIT))): NumberSelector(
                    NumberSelectorConfig(min=1, max=MAX_CONNECTION_LIMIT, step=1, mode=NumberSelectorMode.BOX)
                ),
            }
        )
        return self.async_show_form(step_id="connection_pick", data_schema=schema)


class SwissTransportOptionsFlow(OptionsFlow):
    """Adjust the number of results (and, for a station board, the transport
    types shown and the real-time token)."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        is_connection = self.config_entry.data.get(CONF_ENTRY_TYPE) == ENTRY_TYPE_CONNECTION
        data = self.config_entry.data
        options = self.config_entry.options
        errors: dict[str, str] = {}

        if user_input is not None:
            # Start from the stored options so keys this form does not show —
            # the OJP token synced into a connection entry — survive the save.
            new = dict(options)
            new[CONF_LIMIT] = int(user_input.get(CONF_LIMIT, DEFAULT_LIMIT))
            new[CONF_LINE_LABEL] = user_input.get(CONF_LINE_LABEL, DEFAULT_LINE_LABEL)
            if not is_connection:
                new[CONF_TRANSPORTATIONS] = user_input.get(CONF_TRANSPORTATIONS) or []
                token = (user_input.get(CONF_OJP_TOKEN) or "").strip()
                if token:
                    errors = await _async_check_ojp_token(self.hass, token, data[CONF_STATION_ID])
                    new[CONF_OJP_TOKEN] = token
                else:
                    new.pop(CONF_OJP_TOKEN, None)
                if CONF_DIRECTIONS in user_input:
                    new[CONF_DIRECTIONS] = [str(key) for key in user_input.get(CONF_DIRECTIONS) or []]
                if not errors:
                    # The token is integration-wide: sync it to every other
                    # entry (and clean it out of .data) so it can be managed
                    # from here.
                    _apply_token_everywhere(
                        self.hass, token, current_entry_id=self.config_entry.entry_id
                    )
            if not errors:
                return self.async_create_entry(data=new)

        default_limit = int(
            options.get(CONF_LIMIT, data.get(CONF_LIMIT, DEFAULT_CONNECTION_LIMIT if is_connection else DEFAULT_LIMIT))
        )
        fields: dict[Any, Any] = {}
        if is_connection:
            fields[vol.Optional(CONF_LIMIT, default=default_limit)] = NumberSelector(
                NumberSelectorConfig(min=1, max=MAX_CONNECTION_LIMIT, step=1, mode=NumberSelectorMode.BOX)
            )
        else:
            fields[vol.Optional(CONF_LIMIT, default=default_limit)] = _limit_selector()
            fields[
                vol.Optional(
                    CONF_TRANSPORTATIONS,
                    default=list(options.get(CONF_TRANSPORTATIONS, data.get(CONF_TRANSPORTATIONS) or [])),
                )
            ] = _transport_selector(self.hass)
            # A suggestion as well, so that an emptied field removes the token.
            fields[
                vol.Optional(CONF_OJP_TOKEN, description={"suggested_value": _effective_token(self.hass)})
            ] = _token_selector()
            # Only these lines and directions: offered once a token is there
            # (the direction comes from the real-time source).
            chosen = [str(key) for key in options.get(CONF_DIRECTIONS) or []]
            choices = await _async_direction_choices(
                self.hass,
                _effective_token(self.hass),
                data[CONF_STATION_ID],
                chosen,
                getattr(self.config_entry, "runtime_data", None),
            )
            if choices:
                fields[vol.Optional(CONF_DIRECTIONS, default=chosen)] = _directions_selector(choices)
        fields[
            vol.Optional(CONF_LINE_LABEL, default=options.get(CONF_LINE_LABEL, DEFAULT_LINE_LABEL))
        ] = _line_label_selector()
        return self.async_show_form(step_id="init", data_schema=vol.Schema(fields), errors=errors)
