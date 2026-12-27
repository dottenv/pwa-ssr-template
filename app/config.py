import os
from pathlib import Path

from .lib.loader import DEFAULT_THEME

try:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except Exception:
    # python-dotenv не установлен — используем только переменные окружения процесса
    pass


class Config:
    # Секреты/настройки деплоя — только из окружения (.env), не храним в json.
    SECRET_KEY = os.environ.get("SECRET_KEY") or "dev-insecure-secret-change-me"
    SQLALCHEMY_DATABASE_URI = os.environ.get("DATABASE_URL")
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"

    # Тема по умолчанию, если ui_theme не задана в instance/engine_settings.json.
    UI_THEME = os.environ.get("UI_THEME", DEFAULT_THEME)
    UI_THEME_MODE = os.environ.get("UI_THEME_MODE", "light")

    # Telegram Mini App: этим токеном сервер проверяет initData из webview.
    TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")
    TELEGRAM_AUTH_MAX_AGE = int(os.environ.get("TELEGRAM_AUTH_MAX_AGE", "86400"))

    # Параметры запуска сервера (используются run.py). Не секреты, но и не runtime-json.
    HOST = os.environ.get("HOST", "0.0.0.0")
    PORT = int(os.environ.get("PORT", "5000"))
    FLASK_DEBUG = os.environ.get("FLASK_DEBUG", "1") == "1"
