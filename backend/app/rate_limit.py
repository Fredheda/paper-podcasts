"""Request limit, so a runaway client cannot keep starting paid work.

One limit per signed-in person: one open page with a running job already asks
about 50 times a minute. The web container does the sign-in, HTTPS and the
security headers.
"""

import time
from collections import defaultdict, deque
from collections.abc import Awaitable, Callable

from fastapi import Request
from fastapi.responses import JSONResponse, Response

from .config import RATE_LIMIT_PER_MINUTE
from .owner import OWNER_HEADER

_recent: defaultdict[str, deque[float]] = defaultdict(deque)


async def rate_limit(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    if request.url.path != "/health":
        now = time.monotonic()
        recent = _recent[request.headers.get(OWNER_HEADER, "")]
        while recent and recent[0] < now - 60:
            recent.popleft()
        if len(recent) >= RATE_LIMIT_PER_MINUTE:
            return JSONResponse(
                status_code=429, content={"detail": "Too Many Requests"}
            )
        recent.append(now)
    return await call_next(request)
