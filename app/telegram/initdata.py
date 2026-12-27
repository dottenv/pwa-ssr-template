"""Validation of Telegram Mini App ``initData``.

The algorithm follows the Telegram docs:
https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app

The data-check-string uses all fields except ``hash`` and ``signature``.
Bot API 8.0 added ``signature``; it must not go into the hash.
"""

import hashlib
import hmac
import json
import time
from urllib.parse import parse_qsl

USER_FIELDS = (
    "id",
    "is_bot",
    "first_name",
    "last_name",
    "username",
    "language_code",
    "is_premium",
    "allows_write_to_pm",
    "photo_url",
)


class InitDataError(ValueError):
    """Raised when initData is malformed, forged or expired."""


def _data_check_string(parsed: dict[str, str]) -> str:
    return "\n".join(f"{key}={value}" for key, value in sorted(parsed.items()))


def _expected_hash(init_data_check_string: str, bot_token: str) -> str:
    secret_key = hmac.new(
        key=b"WebAppData",
        msg=bot_token.encode(),
        digestmod=hashlib.sha256,
    ).digest()
    return hmac.new(
        key=secret_key,
        msg=init_data_check_string.encode(),
        digestmod=hashlib.sha256,
    ).hexdigest()


def validate_init_data(
    init_data: str,
    bot_token: str,
    *,
    max_age: int = 86400,
    now: int | None = None,
) -> dict:
    """Check the hash and freshness of initData.

    Returns a dict with ``user`` (or None), ``auth_date``, ``query_id``,
    ``start_param`` and the full parsed fields.
    """
    if not init_data:
        raise InitDataError("initData пуст")
    if not bot_token:
        raise InitDataError("TELEGRAM_BOT_TOKEN не задан")

    try:
        parsed = dict(parse_qsl(init_data, keep_blank_values=True, strict_parsing=True))
    except ValueError as exc:
        raise InitDataError("initData не является query string") from exc

    received_hash = parsed.pop("hash", "")
    # Bot API 8.0: signature is checked by Telegram, not by the bot hash.
    parsed.pop("signature", None)
    if not received_hash:
        raise InitDataError("В initData нет hash")
    if not hmac.compare_digest(_expected_hash(_data_check_string(parsed), bot_token), received_hash):
        raise InitDataError("Подпись initData неверна")

    try:
        auth_date = int(parsed.get("auth_date") or 0)
    except ValueError as exc:
        raise InitDataError("auth_date неверен") from exc
    if not auth_date:
        raise InitDataError("В initData нет auth_date")
    if max_age > 0 and (now or int(time.time())) - auth_date > max_age:
        raise InitDataError("initData устарел")

    user = None
    if parsed.get("user"):
        try:
            raw_user = json.loads(parsed["user"])
        except ValueError as exc:
            raise InitDataError("user в initData неверен") from exc
        if isinstance(raw_user, dict):
            user = {field: raw_user.get(field) for field in USER_FIELDS if field in raw_user}

    return {
        "user": user,
        "auth_date": auth_date,
        "query_id": parsed.get("query_id"),
        "start_param": parsed.get("start_param"),
        "fields": parsed,
    }
