"""The global dashboard controls (time + mode): their device and who owns them.

There is one time and one mode entity however many entries are set up. They
belong to one loaded entry, the owner. When the owner is unloaded (reloaded,
disabled or removed), another loaded entry takes them over at once.
"""
from __future__ import annotations

from collections.abc import Callable

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity import DeviceInfo, Entity
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import CONTROLS_ADDERS, CONTROLS_OWNER, DOMAIN, VERSION
from .localization import t


def controls_device_info(hass: HomeAssistant) -> DeviceInfo:
    return DeviceInfo(
        identifiers={(DOMAIN, "controls")},
        sw_version=VERSION,
        name=t("controls_device_name", hass),
        manufacturer="Swiss Transport",
        model="Dashboard controls",
        entry_type=None,
    )


@callback
def async_setup_control(
    hass: HomeAssistant,
    entry: ConfigEntry,
    platform: str,
    create: Callable[[HomeAssistant, ConfigEntry], Entity],
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Called by the platform of every entry: the owner creates the control,
    the others keep the means to do so should the owner go."""

    @callback
    def add() -> None:
        async_add_entities([create(hass, entry)])

    hass.data.setdefault(CONTROLS_ADDERS, {}).setdefault(entry.entry_id, {})[platform] = add
    # Singleton: the first entry to reach here owns the controls.
    if hass.data.setdefault(CONTROLS_OWNER, entry.entry_id) == entry.entry_id:
        add()


@callback
def async_release_controls(hass: HomeAssistant, entry_id: str) -> None:
    """An entry was unloaded. If it owned the controls, the entry that has
    been loaded the longest creates them anew; the entity registry rows (same
    unique ids) and the last values move with them."""
    adders: dict[str, dict[str, Callable[[], None]]] = hass.data.get(CONTROLS_ADDERS, {})
    adders.pop(entry_id, None)
    if hass.data.get(CONTROLS_OWNER) != entry_id:
        return
    hass.data.pop(CONTROLS_OWNER, None)
    for other_id, platforms in adders.items():
        hass.data[CONTROLS_OWNER] = other_id
        for add in platforms.values():
            add()
        return
