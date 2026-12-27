"""Basic commands: /start, /help, /id."""

from aiogram import Router, html
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.types import Message

from ..config import BotSettings
from ..keyboards.main import open_app_menu
from ..services.miniapp import miniapp_url

router = Router(name="common")


async def _send_with_app(message: Message, settings: BotSettings, text: str) -> None:
    url = miniapp_url(settings)
    if not url:
        await message.answer(
            f"{text}\n\nПриложение пока недоступно: на сервере не задан "
            f"<code>TELEGRAM_MINI_APP_URL</code> (нужен адрес с https://)."
        )
        return
    await message.answer(text, reply_markup=open_app_menu(url))


@router.message(CommandStart())
async def cmd_start(message: Message, command: CommandObject, settings: BotSettings) -> None:
    name = html.quote(message.from_user.first_name) if message.from_user else ""
    text = f"Привет, <b>{name}</b>!" if name else "Привет!"
    text += "\n\nЗдесь открывается наше приложение."
    if command.args:
        text += f"\n\nВы пришли по ссылке: <code>{html.quote(command.args)}</code>"
    await _send_with_app(message, settings, text)


@router.message(Command("help"))
async def cmd_help(message: Message, settings: BotSettings) -> None:
    text = (
        "<b>Команды</b>\n"
        "/start — открыть приложение\n"
        "/help — эта справка\n"
        "/id — мой Telegram ID"
    )
    await _send_with_app(message, settings, text)


@router.message(Command("id"))
async def cmd_id(message: Message) -> None:
    user = message.from_user
    chat = message.chat
    lines = []
    if user:
        lines.append(f"Ваш ID: <code>{user.id}</code>")
        if user.username:
            lines.append(f"Username: @{html.quote(user.username)}")
    lines.append(f"ID чата: <code>{chat.id}</code>")
    await message.answer("\n".join(lines))
