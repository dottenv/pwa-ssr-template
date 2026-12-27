"""Helpers around the Mini App URL."""

import logging

from ..config import BotSettings

logger = logging.getLogger(__name__)


def miniapp_url(settings: BotSettings) -> str:
    """Return the public HTTPS URL of the Mini App, or an empty string."""
    url = (settings.mini_app_url or "").strip()
    if not url:
        return ""
    if not url.startswith("https://"):
        # Telegram opens Mini Apps only over HTTPS.
        logger.warning("TELEGRAM_MINI_APP_URL должен начинаться с https://: %s", url)
        return ""
    return url
