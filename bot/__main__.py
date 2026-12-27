"""Bot entry point. Run it with ``python bot.py`` or ``python -m bot``."""

import asyncio
import logging
import sys

from .config import BotSettings
from .factory import create_bot, create_dispatcher
from .runner import run


def setup_logging(level: str) -> None:
    logging.basicConfig(
        level=level.upper(),
        format="%(asctime)s %(levelname)-8s %(name)s | %(message)s",
        stream=sys.stdout,
        force=True,
    )
    # Each update is logged at INFO by aiogram; keep the console quiet.
    logging.getLogger("aiogram.event").setLevel(logging.WARNING)


def main() -> int:
    settings = BotSettings()
    setup_logging(settings.log_level)
    try:
        settings.require_token()
    except RuntimeError as exc:
        print(exc, file=sys.stderr)
        return 1
    try:
        asyncio.run(run(settings))
    except (KeyboardInterrupt, SystemExit):
        logging.getLogger(__name__).info("Bot stopped")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
