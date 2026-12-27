"""Bot and dispatcher factories."""

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.client.session.base import BaseSession
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand

from .config import BotSettings
from .handlers import build_router
from .handlers.errors import on_error
from .middlewares import ThrottlingMiddleware, UserContextMiddleware

COMMANDS = [
    BotCommand(command="start", description="Открыть приложение"),
    BotCommand(command="help", description="Помощь"),
    BotCommand(command="id", description="Мой Telegram ID"),
]


def create_bot(settings: BotSettings, session: BaseSession | None = None) -> Bot:
    return Bot(
        token=settings.require_token(),
        session=session,
        default=DefaultBotProperties(
            parse_mode=ParseMode.HTML,
            link_preview_is_disabled=True,
        ),
    )


def create_dispatcher(settings: BotSettings) -> Dispatcher:
    dp = Dispatcher(storage=MemoryStorage())
    # Handlers get the settings object by name.
    dp["settings"] = settings

    dp.message.outer_middleware(ThrottlingMiddleware())
    dp.callback_query.outer_middleware(ThrottlingMiddleware())
    dp.message.middleware(UserContextMiddleware())
    dp.callback_query.middleware(UserContextMiddleware())

    dp.include_router(build_router())
    dp.errors.register(on_error)
    return dp


async def setup_bot(bot: Bot) -> None:
    """Set the command list shown in the Telegram menu."""
    await bot.set_my_commands(COMMANDS)
