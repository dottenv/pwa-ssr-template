"""Put a plain user profile into the handler context."""

from typing import Any, Awaitable, Callable

from aiogram import BaseMiddleware
from aiogram.types import TelegramObject, User


class UserContextMiddleware(BaseMiddleware):
    async def __call__(
        self,
        handler: Callable[[TelegramObject, dict[str, Any]], Awaitable[Any]],
        event: TelegramObject,
        data: dict[str, Any],
    ) -> Any:
        user: User | None = data.get("event_from_user")
        if user is not None:
            data["user_profile"] = {
                "id": user.id,
                "username": user.username,
                "first_name": user.first_name,
                "language_code": user.language_code,
                "is_premium": user.is_premium,
            }
        return await handler(event, data)
