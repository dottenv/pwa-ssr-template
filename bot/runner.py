"""Start the bot: long polling by default, webhook for production."""

import asyncio
import logging

from aiogram import Bot, Dispatcher
from aiogram.types import MenuButtonWebApp, WebAppInfo
from aiogram.webhook.aiohttp_server import SimpleRequestHandler, setup_application
from aiohttp import web

from .config import BotSettings
from .factory import create_bot, create_dispatcher, setup_bot
from .services.miniapp import miniapp_url

logger = logging.getLogger(__name__)


async def _set_menu_button(bot: Bot, settings: BotSettings) -> None:
    """The menu button opens the Mini App, like the keyboard button."""
    url = miniapp_url(settings)
    if not url:
        return
    try:
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(text="Приложение", web_app=WebAppInfo(url=url))
        )
    except Exception:
        logger.warning("Не удалось установить кнопку меню", exc_info=True)


async def _run_webhook(bot: Bot, dp: Dispatcher, settings: BotSettings) -> None:
    url = settings.webhook_url.strip()
    if not url.startswith("https://"):
        raise RuntimeError("TELEGRAM_WEBHOOK_URL должен начинаться с https://")
    secret = settings.webhook_secret.get_secret_value() or None

    app = web.Application()
    SimpleRequestHandler(dispatcher=dp, bot=bot, secret_token=secret).register(
        app, path=settings.webhook_path
    )
    # Wires startup/shutdown hooks of aiogram into the aiohttp app.
    setup_application(app, dp, bot=bot)

    runner = web.AppRunner(app)
    await runner.setup()
    await web.TCPSite(runner, settings.host, settings.port).start()
    await bot.set_webhook(
        url=url,
        secret_token=secret,
        allowed_updates=dp.resolve_used_update_types(),
        drop_pending_updates=True,
    )
    logger.info("Webhook http://%s:%s%s -> %s", settings.host, settings.port, settings.webhook_path, url)
    try:
        await asyncio.Event().wait()
    finally:
        await runner.cleanup()


async def run(settings: BotSettings) -> None:
    bot = create_bot(settings)
    dp = create_dispatcher(settings)
    try:
        await setup_bot(bot)
        await _set_menu_button(bot, settings)
        if settings.use_webhook:
            await _run_webhook(bot, dp, settings)
        else:
            await bot.delete_webhook(drop_pending_updates=True)
            logger.info("Polling started")
            await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types())
    finally:
        await bot.session.close()
