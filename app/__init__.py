import os
import secrets
import threading
from pathlib import Path

from flask import Flask, jsonify, render_template, request
from jinja2 import FileSystemLoader

from .config import Config
from .csrf import csrf_token, validate_csrf
from .engine_config import EngineConfig
from .extensions import db, migrate
from .lib.loader import DEFAULT_THEME, activate_theme, compile_theme, resolve_theme, theme_path
from . import models  # noqa: F401 — регистрирует модели перед db.create_all()


def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    if not app.config["SQLALCHEMY_DATABASE_URI"]:
        database = (Path(app.instance_path) / "app.sqlite").as_posix()
        app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{database}"
    db.init_app(app)
    migrate.init_app(
        app,
        db,
        directory=str(Path(app.root_path).parent / "migrations"),
        render_as_batch=True,
    )
    # Схема в обычном режиме обновляется миграциями (fwae db upgrade).
    # create_all нужен только для тестов и временной БД в памяти.
    if app.config.get("TESTING") or ":memory:" in (app.config.get("SQLALCHEMY_DATABASE_URI") or ""):
        with app.app_context():
            db.create_all()

    # --- Движок настроек (хранится в instance/engine_settings.json) ---
    app.engine_config = EngineConfig(app.config.get("ENGINE_CONFIG_DIR") or app.instance_path)
    # В шаблонах доступен живой объект настроек: engine_config.get(...).
    app.jinja_env.globals["engine_config"] = app.engine_config
    app.jinja_env.globals["csrf_token"] = csrf_token
    app.template_version = 0
    app.boot_id = secrets.token_hex(4)

    def static_version() -> int:
        # Учитываем любые изменения JS/CSS в static (включая собранные темы).
        static_dir = Path(app.static_folder)
        newest = 0
        if static_dir.is_dir():
            for f in static_dir.rglob("*"):
                if f.is_file() and f.suffix in {".js", ".css", ".webmanifest"}:
                    try:
                        newest = max(newest, f.stat().st_mtime_ns)
                    except OSError:
                        pass
        return newest

    def app_version() -> str:
        return (
            f"{os.environ.get('APP_VERSION') or app.boot_id}:"
            f"{getattr(app, 'template_version', 0)}:{static_version()}"
        )

    app.app_version = app_version
    app.jinja_env.globals["app_version"] = app_version

    # Watcher шаблонов/тем активен, пока debug_mode включён в EngineConfig.
    from .template_watcher import maybe_start_template_watcher
    maybe_start_template_watcher(app)

    # --- Jinja: шаблоны приложения + активная тема (из engine_settings или UI_THEME) ---
    active_theme = resolve_theme(app.engine_config.get("ui_theme") or app.config.get("UI_THEME") or DEFAULT_THEME)
    templates_dir = Path(__file__).parent / "templates"

    app.jinja_loader = FileSystemLoader(str(templates_dir))
    app.active_theme = None
    theme_lock = threading.Lock()

    def apply_theme(name: str | None) -> bool:
        """Включает тему в этом процессе: CSS темы, Jinja loader и макросы ui.*.
        Возвращает True, если тема изменилась."""
        target = resolve_theme(name)
        if target == app.active_theme:
            return False
        with theme_lock:
            if target == app.active_theme:
                return False
            try:
                compile_theme(target)
            except Exception:
                pass
            app.jinja_env.cache.clear()
            activate_theme(app.jinja_env, target)
            app.active_theme = target
        return True

    app.apply_theme = apply_theme
    apply_theme(active_theme)

    from .controllers import bp
    from .controllers.auth import auth_bp
    from .controllers.telegram import telegram_bp

    app.register_blueprint(bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(telegram_bp)

    @app.before_request
    def sync_active_theme():
        # Тему меняют в настройках или в другом воркере: включаем её здесь
        # до отрисовки страницы, без перезапуска сервера.
        if request.endpoint == "static":
            return None
        cfg = app.engine_config.load()
        app.apply_theme(cfg.get("ui_theme") or app.config.get("UI_THEME"))
        return None

    @app.after_request
    def html_cache_headers(response):
        if response.mimetype == "text/html":
            response.vary.add("HX-Request")
            response.vary.add("HX-History-Restore-Request")
            response.headers["Cache-Control"] = "no-store"
        # В debug-режиме движка не даём браузеру залипать на старых static (js/css).
        if app.engine_config.load().get("debug_mode", False):
            if request.path.startswith("/static/"):
                response.headers["Cache-Control"] = "no-store"
        return response

    def _error_context():
        cfg = app.engine_config.load()
        return {
            "engine_settings": cfg,
            "active_theme": cfg.get("ui_theme") or app.config.get("UI_THEME") or DEFAULT_THEME,
            "active_theme_mode": app.config.get("UI_THEME_MODE", "light"),
        }

    @app.errorhandler(404)
    def not_found(error):
        return render_template("errors/404.html", **_error_context()), 404

    @app.errorhandler(500)
    def internal_error(error):
        try:
            db.session.rollback()
        except Exception:
            pass
        return render_template("errors/500.html", **_error_context()), 500

    @app.get("/__dev__/version")
    def dev_version():
        if not app.engine_config.load().get("debug_mode", False):
            return ("Not Found", 404)
        return jsonify({"version": getattr(app, "template_version", 0)})

    @app.get("/api/app/version")
    def version():
        resp = jsonify({"version": app_version()})
        resp.headers["Cache-Control"] = "no-store"
        return resp

    return app
