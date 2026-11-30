"""Serving of the files the integration ships for the browser.

The bundled card and dashboard code changes with every update of the
integration. It is therefore served with "Cache-Control: no-cache": the
browser keeps its copy but asks on every page load whether it is still
current, and gets a short "not modified" until an update brings a new file.
A new version so reaches the browser on its own, and the resource URL needs
no version at its end.

Only the files found in the directory when it is registered are served;
any other path is not found. Like the rest of Home Assistant's frontend
files they are served without a login: the browser loads dashboard
resources before the user is known.
"""
from __future__ import annotations

from collections.abc import Iterable
from pathlib import Path

from aiohttp import web
from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant

REVALIDATE = "no-cache"
# Files with code or data of the integration: always checked for a new version.
CODE_SUFFIXES = frozenset({".js", ".json", ".css"})


def list_files(directory: Path) -> frozenset[str]:
    """The files below a directory, as paths relative to it."""
    return frozenset(p.relative_to(directory).as_posix() for p in directory.rglob("*") if p.is_file())


class StaticFilesView(HomeAssistantView):
    """Serves the known files of one directory below a URL."""

    requires_auth = False

    def __init__(
        self, url_base: str, directory: Path, files: frozenset[str], other_cache_control: str | None = None
    ) -> None:
        self.url = url_base + "/{path:.+}"
        self.name = url_base.strip("/").replace("/", ":") + ":files"
        self._directory = directory
        self._files = files
        self._other_cache_control = other_cache_control

    async def get(self, request: web.Request, path: str) -> web.StreamResponse:
        if path not in self._files:
            raise web.HTTPNotFound()
        headers: dict[str, str] = {}
        if Path(path).suffix in CODE_SUFFIXES:
            headers["Cache-Control"] = REVALIDATE
        elif self._other_cache_control:
            headers["Cache-Control"] = self._other_cache_control
        return web.FileResponse(self._directory / path, headers=headers)


async def async_serve_files(
    hass: HomeAssistant,
    url_base: str,
    directory: Path,
    *,
    files: Iterable[str] | None = None,
    other_cache_control: str | None = None,
) -> None:
    """Serve a directory below url_base: all of its files, or only `files`.

    Code files are served with "no-cache"; `other_cache_control` is the
    Cache-Control of everything else (images), none if left out.
    """
    known = await hass.async_add_executor_job(list_files, directory)
    if files is not None:
        known = known & frozenset(files)
    hass.http.register_view(StaticFilesView(url_base, directory, known, other_cache_control))
