import time
from collections import defaultdict, deque
from typing import Deque, Dict

from fastapi import HTTPException, Request

from app.core.config import settings

_hits: Dict[str, Deque[float]] = defaultdict(deque)


def reset_rate_limits() -> None:
    _hits.clear()


def rate_limit(request: Request) -> None:
    """Sliding one-minute window per client IP. In-process only: use Redis when running several API instances."""
    key = request.client.host if request.client else "unknown"
    now = time.monotonic()
    window = _hits[key]
    while window and now - window[0] > 60:
        window.popleft()
    if len(window) >= settings.auth_rate_limit_per_minute:
        raise HTTPException(429, "Too many attempts. Please wait a minute and try again.", headers={"Retry-After": "60"})
    window.append(now)
