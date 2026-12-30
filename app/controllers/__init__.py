import secrets
from pathlib import Path

from flask import Blueprint, abort, current_app, jsonify, redirect, render_template, request, session, url_for

from ..csrf import validate_csrf
from ..engine import default_screen, discover_screens, discover_panels, prefetch_paths, read_template_meta
from ..lib.loader import (
    DEFAULT_THEME,
    discover_themes,
)

bp = Blueprint("main", __name__)

def _template_meta(folder: str, rel: str) -> dict:
    base = Path(current_app.root_path) / "templates" / folder
    return read_template_meta(base / f"{rel}.html")


def _fallback_label(rel: str) -> str:
    return rel.rsplit("/", 1)[-1].replace("-", " ").replace("_", " ").capitalize()


def panel_items() -> list[dict]:
    """Панели из авто-discovery (templates/panels/**/*.html) + метаданные шаблона."""
    items = []
    for rel in discover_panels(current_app):
        meta = _template_meta("panels", rel)
        items.append({"name": rel, "title": meta.get("label") or _fallback_label(rel)})
    return items


def is_htmx():
    return request.headers.get("HX-Request") == "true"


def _is_authenticated() -> bool:
    return bool(session.get("user") or (session.get("telegram") or {}).get("user"))


def _template_exists(folder: str, rel: str) -> bool:
    base = (Path(current_app.root_path) / "templates" / folder).resolve()
    target = (base / f"{rel}.html").resolve()
    return target.is_file() and base in target.parents


def _dock_items(active_name: str) -> list[dict]:
    items = []
    for name in discover_screens(current_app):
        meta = _template_meta("screens", name)
        if meta.get("dock") is False:
            continue
        items.append({
            "name": name,
            "label": meta.get("label") or _fallback_label(name),
            "icon": meta.get("icon") or "home",
            "url": url_for("main.screen", name=name),
            "badge_count": 0,
            "badge_dot": False,
        })
    return items


def render_screen(template, **ctx):
    """Если HTMX (и не восстановление истории) — отдаём только фрагмент экрана,
    иначе — полную оболочку base.html с префетч-списком."""
    cfg = current_app.engine_config.load()

    # login_required: без сессии отправляем на отдельную страницу входа.
    screen_name = ctx.get("screen_name") or ""
    if cfg.get("login_required") and not _is_authenticated():
        if is_htmx() and not request.headers.get("HX-History-Restore-Request"):
            resp = current_app.make_response(("Unauthorized", 401))
            resp.headers["HX-Redirect"] = url_for("auth.login")
            return resp
        return redirect(url_for("auth.login", next=request.full_path.rstrip("?")))

    prefetch = prefetch_paths(current_app) if cfg.get("prefetch_enabled", True) else []
    active_theme = DEFAULT_THEME
    ctx.setdefault("prefetch_paths", prefetch)
    ctx.setdefault("debug_mode", cfg.get("debug_mode", False))
    ctx.setdefault("active_theme", active_theme)
    ctx.setdefault("screen_name", screen_name)
    ctx.setdefault("dock_items", _dock_items(screen_name))
    ctx.setdefault("panel_items", panel_items())
    ctx.setdefault("motion_enabled", cfg.get("motion_enabled", True))
    ctx.setdefault("page_transition", cfg.get("page_transition", "fade"))
    ctx.setdefault("reveal_enabled", cfg.get("reveal_enabled", True))
    ptr_custom = cfg.get("ptr_custom_enabled", False)
    ctx.setdefault("ptr_custom_enabled", ptr_custom)
    ctx.setdefault("ptr_disabled", bool(ptr_custom))
    ctx.setdefault("engine_settings", cfg)
    ctx.setdefault("available_themes", discover_themes())

    if is_htmx() and not request.headers.get("HX-History-Restore-Request"):
        return render_template(template, **ctx)
    ctx["screen_template"] = template
    return render_template("base.html", **ctx)


@bp.get("/")
def index():
    name = default_screen(current_app)
    return render_screen(f"screens/{name}.html", screen_name=name)


@bp.get("/screens/<path:name>")
def screen(name):
    # Разрешаем только реально существующие экраны (включая подпапки).
    if not _template_exists("screens", name):
        abort(404)
    return render_screen(f"screens/{name}.html", screen_name=name)


@bp.get("/panels/<path:name>")
def panel(name):
    cfg = current_app.engine_config.load()
    if cfg.get("login_required") and not _is_authenticated():
        # Как и для экранов: HTMX-фрагмент получает 401 + HX-Redirect.
        if is_htmx() and not request.headers.get("HX-History-Restore-Request"):
            resp = current_app.make_response(("Unauthorized", 401))
            resp.headers["HX-Redirect"] = url_for("auth.login")
            return resp
        return ("Unauthorized", 401)
    if not _template_exists("panels", name):
        abort(404)
    return render_template(
        f"panels/{name}.html",
        engine_settings=cfg,
        available_themes=discover_themes(),
        active_theme=DEFAULT_THEME,
    )

@bp.get("/sw.js")
def service_worker():
    resp = current_app.send_static_file("sw.js")
    resp.headers["Content-Type"] = "application/javascript"
    resp.headers["Cache-Control"] = "no-store"
    resp.headers["Service-Worker-Allowed"] = "/"
    return resp


@bp.get("/manifest.webmanifest")
def manifest():
    cfg = current_app.engine_config.load()
    app_name = (cfg.get("pwa_app_name") or "Приложение").strip() or "Приложение"
    data = {
        "id": url_for("main.index"),
        "name": app_name,
        "short_name": app_name[:12],
        "start_url": url_for("main.index"),
        "scope": url_for("main.index"),
        "display": "standalone",
        "background_color": "#f7f7f7",
        "theme_color": "#f7f7f7",
        "icons": [
            {"src": url_for("static", filename="icons/icon-192.png"), "sizes": "192x192", "type": "image/png", "purpose": "any"},
            {"src": url_for("static", filename="icons/icon-512.png"), "sizes": "512x512", "type": "image/png", "purpose": "any"},
        ],
    }
    resp = jsonify(data)
    resp.headers["Content-Type"] = "application/manifest+json"
    resp.headers["Cache-Control"] = "no-store"
    return resp


SPLASH_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
SPLASH_MAX_BYTES = 5 * 1024 * 1024


@bp.post("/api/engine/pwa/splash")
def upload_pwa_splash():
    if not validate_csrf():
        return jsonify({"ok": False, "error": "Сессия устарела. Обновите страницу."}), 403
    file = request.files.get("file")
    if not file or not file.filename:
        return jsonify({"ok": False, "error": "Файл не выбран"}), 400
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in SPLASH_EXTENSIONS:
        return jsonify({"ok": False, "error": "Поддерживаются PNG, JPG, WebP и GIF"}), 400
    data = file.read(SPLASH_MAX_BYTES + 1)
    if len(data) > SPLASH_MAX_BYTES:
        return jsonify({"ok": False, "error": "Файл больше 5 МБ"}), 413
    folder = Path(current_app.static_folder) / "uploads" / "pwa"
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("splash-*"):
        old.unlink(missing_ok=True)
    name = f"splash-{secrets.token_hex(4)}.{ext}"
    (folder / name).write_bytes(data)
    return jsonify({"ok": True, "url": url_for("static", filename=f"uploads/pwa/{name}")})


@bp.get("/__dev__/components")
def dev_components():
    """Галерея всех ui.* макросов активной темы (только при debug_mode)."""
    cfg = current_app.engine_config.load()
    if not cfg.get("debug_mode", False):
        abort(404)
    return render_template(
        "dev/components.html",
        engine_settings=cfg,
        active_theme=DEFAULT_THEME,
    )


@bp.get("/favicon.ico")
def favicon():
    return current_app.send_static_file("icons/icon-192.png")


@bp.post("/api/engine/settings")
def save_engine_settings():
    if not validate_csrf():
        return jsonify({"ok": False, "error": "Сессия устарела. Обновите страницу."}), 403
    ec = current_app.engine_config
    cfg = ec.load()
    payload = request.get_json(silent=True) or request.form.to_dict()
    for key, default in ec.DEFAULTS.items():
        if key not in payload:
            continue
        val = payload[key]
        if isinstance(default, bool):
            val = val in (True, "true", "1", "on", "yes")
        elif isinstance(default, int):
            try:
                val = int(val)
            except Exception:
                continue
        elif isinstance(default, str):
            val = str(val)
        cfg[key] = val
    ec.save(cfg)
    return jsonify({"ok": True, "settings": cfg})

