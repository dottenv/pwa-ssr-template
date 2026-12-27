"""Typed bot settings. Values come from the same .env as the Flask app."""

from pathlib import Path
from typing import Annotated

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class BotSettings(BaseSettings):
    """Settings are read once at startup.

    A missing token stops the bot at launch, not at the first update.
    """

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        env_prefix="TELEGRAM_",
        extra="ignore",
    )

    bot_token: SecretStr = SecretStr("")
    mini_app_url: str = ""
    admin_ids: Annotated[list[int], NoDecode] = []
    use_webhook: bool = False
    webhook_url: str = ""
    webhook_path: str = "/bot/webhook"
    webhook_secret: SecretStr = SecretStr("")
    host: str = "127.0.0.1"
    port: int = 8081
    auth_max_age: int = 86400
    log_level: str = "INFO"

    @field_validator("admin_ids", mode="before")
    @classmethod
    def _parse_admin_ids(cls, value):
        if isinstance(value, str):
            return [int(part) for part in value.replace(" ", "").split(",") if part]
        return value

    def token(self) -> str:
        return self.bot_token.get_secret_value().strip()

    @property
    def admins(self) -> frozenset[int]:
        return frozenset(self.admin_ids)

    def require_token(self) -> str:
        token = self.token()
        if not token:
            raise RuntimeError(
                "TELEGRAM_BOT_TOKEN не задан. Добавьте его в .env (см. .env.example)."
            )
        return token
