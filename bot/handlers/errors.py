"""One place for unhandled handler errors."""

import logging

from aiogram.types import ErrorEvent

logger = logging.getLogger(__name__)


async def on_error(event: ErrorEvent) -> bool:
    logger.error("Update failed: %s", event.exception, exc_info=event.exception)
    message = event.update.message
    if message is None:
        return True
    try:
        await message.answer("Что-то пошло не так. Попробуйте ещё раз.")
    except Exception:  # the user may have blocked the bot
        pass
    return True
