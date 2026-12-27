"""Mini App endpoints: store the Telegram user in the session."""

import time

from flask import Blueprint, current_app, jsonify, request, session

from ..csrf import validate_csrf
from ..telegram import InitDataError, validate_init_data

telegram_bp = Blueprint("telegram", __name__, url_prefix="/api/telegram")


def _session_payload() -> dict | None:
    data = session.get("telegram")
    return data if isinstance(data, dict) else None


@telegram_bp.get("/session")
def read_session():
    data = _session_payload()
    return jsonify({"ok": True, "user": (data or {}).get("user")})


@telegram_bp.post("/session")
def sync_session():
    bot_token = (current_app.config.get("TELEGRAM_BOT_TOKEN") or "").strip()
    if not bot_token:
        return jsonify({"ok": False, "error": "TELEGRAM_BOT_TOKEN не задан на сервере"}), 503
    if not validate_csrf():
        return jsonify({"ok": False, "error": "Сессия устарела. Обновите страницу."}), 403

    payload = request.get_json(silent=True) or request.form
    init_data = (payload.get("initData") or "").strip()
    try:
        data = validate_init_data(
            init_data,
            bot_token,
            max_age=int(current_app.config.get("TELEGRAM_AUTH_MAX_AGE", 86400)),
        )
    except InitDataError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 403

    session["telegram"] = {
        "user": data["user"],
        "auth_date": data["auth_date"],
        "query_id": data["query_id"],
        "start_param": data["start_param"],
        "validated_at": int(time.time()),
    }
    session.modified = True
    return jsonify({"ok": True, "user": data["user"]})
