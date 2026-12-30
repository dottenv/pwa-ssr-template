import os
from pathlib import Path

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

    # Параметры запуска (используются run.py). Не секреты, но и не runtime-json.
    HOST = os.environ.get("HOST", "0.0.0.0")
    PORT = int(os.environ.get("PORT", "5000"))
    FLASK_DEBUG = os.environ.get("FLASK_DEBUG", "1") == "1"
