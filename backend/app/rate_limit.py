"""Request limit, so a runaway client cannot keep starting paid work.

One limit for all callers: in production every request comes from the web
container, which also does the sign-in, HTTPS and the security headers.
"""

import time
from collections import deque
from collections.abc import Awaitable, Callable

from fastapi import Request
from fastapi.responses import JSONResponse, Response

from .config import RATE_LIMIT_PER_MINUTE

_recent: deque[float] = deque()


async def rate_limit(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    if request.url.path != "/health":
        now = time.monotonic()
        while _recent and _recent[0] < now - 60:
            _recent.popleft()
        if len(_recent) >= RATE_LIMIT_PER_MINUTE:
            return JSONResponse(
                status_code=429, content={"detail": "Too Many Requests"}
            )
        _recent.append(now)
    return await call_next(request)
