"""The message of a failed request says what went wrong and never holds the
address of the request, which carries what the entry is set up for."""
from __future__ import annotations

from unittest.mock import Mock

import aiohttp
import pytest
from yarl import URL

from custom_components.swiss_transport.coordinator import describe_error

ADDRESS = URL("https://example.org/search").with_query({"place": "8.5403,47.3779"})


@pytest.mark.parametrize(
    ("error", "text"),
    [
        (aiohttp.ClientResponseError(Mock(real_url=ADDRESS), (), status=503, message="Service Unavailable"), "HTTP 503 Service Unavailable"),
        (aiohttp.ClientResponseError(Mock(real_url=ADDRESS), (), status=500), "HTTP 500"),
        (aiohttp.ConnectionTimeoutError(f"Connection timeout to host {ADDRESS}"), "timeout"),
        (TimeoutError(), "timeout"),
        (aiohttp.ServerDisconnectedError(), "Server disconnected"),
        (aiohttp.ClientError(), "ClientError"),  # without a text of its own
    ],
)
def test_the_address_stays_out(error: Exception, text: str) -> None:
    assert describe_error(error) == text
