"""Simple per-chat rate limit. Stops message floods before handlers run."""

from time import monotonic
from typing import Any, Awaitable, Callable

from aiogram import BaseMiddleware
from aiogram.types import TelegramObject


class ThrottlingMiddleware(BaseMiddleware):
    def __init__(self, rate_limit: float = 0.5, max_keys: int = 10000) -> None:
        self.rate_limit = rate_limit
        self.max_keys = max_keys
        self._last: dict[tuple[int, int], float] = {}

    async def __call__(
        self,
        handler: Callable[[TelegramObject, dict[str, Any]], Awaitable[Any]],
        event: TelegramObject,
        data: dict[str, Any],
    ) -> Any:
        user = data.get("event_from_user")
        chat = getattr(event, "chat", None)
        key = (user.id if user else 0, chat.id if chat else 0)
        now = monotonic()
        if now - self._last.get(key, 0.0) < self.rate_limit:
            return None
        self._last[key] = now
        if len(self._last) > self.max_keys:
            # Drop the oldest half so the dict does not grow without limit.
            for old_key in sorted(self._last, key=self._last.get)[: self.max_keys // 2]:
                self._last.pop(old_key, None)
        return await handler(event, data)
