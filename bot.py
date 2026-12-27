"""Telegram bot entry point (the bot equivalent of run.py).

Usage:
    python bot.py          # long polling
    python -m bot          # same

Webhook mode: set TELEGRAM_USE_WEBHOOK=1 and TELEGRAM_WEBHOOK_URL.
"""

from bot.__main__ import main

if __name__ == "__main__":
    raise SystemExit(main())
