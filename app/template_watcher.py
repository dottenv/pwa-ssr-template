import threading
from pathlib import Path

from .lib.loader import compile_styles, resolve_theme


WATCH_EXTENSIONS = {".html", ".json", ".yml", ".yaml", ".css", ".js"}


def _snapshot(dirs):
    """Собирает {путь: mtime} для отслеживаемых файлов в заданных директориях."""
    state = {}
    for d in dirs:
        p = Path(d)
        if not p.is_dir():
            continue
        for f in p.rglob("*"):
            if not f.is_file():
                continue
            if f.suffix.lower() not in WATCH_EXTENSIONS:
                continue
            try:
                state[str(f)] = f.stat().st_mtime
            except OSError:
                pass
    return state


def start_template_watcher(app, directories, interval=1.0, on_reload=None, should_run=None):
    """Poll mtimes of watched files; on change clear template cache and bump version."""
    dirs = [str(d) for d in directories]
    state = {"mtimes": _snapshot(dirs)}
    stop = threading.Event()

    def poll():
        while not stop.wait(interval):
            current = _snapshot(dirs)
            if current != state["mtimes"]:
                state["mtimes"] = current
                if should_run and not should_run():
                    continue
                try:
                    app.jinja_env.cache.clear()
                    if on_reload:
                        on_reload()
                    app.template_version = getattr(app, "template_version", 0) + 1
                except Exception:
                    # Не валим watcher из-за временной ошибки в редактируемом файле.
                    pass

    thread = threading.Thread(target=poll, daemon=True)
    thread.start()
    return thread


def maybe_start_template_watcher(app):
    """Watcher шаблонов/тем. Активен, когда debug_mode включён в EngineConfig."""
    themes_root = Path(app.root_path) / "lib" / "themes"
    directories = [
        str(themes_root),  # components + css всех тем
        str(Path(app.root_path) / "templates"),
        str(Path(app.root_path) / "static" / "js"),
        str(Path(app.root_path) / "static" / "css"),
    ]

    def on_reload():
        try:
            cfg = app.engine_config.load()
        except Exception:
            cfg = {}
        theme = resolve_theme(cfg.get("ui_theme") or app.config.get("UI_THEME"))
        # Синхронизируем статику тем в static/themes/<theme>/ (только изменившееся).
        try:
            compile_styles()
        except Exception:
            pass
        # Перерегистрируем ui.* макросы, чтобы изменение компонента применялось сразу.
        from .lib.loader import activate_theme
        activate_theme(app.jinja_env, theme)

    def should_run():
        try:
            return bool(app.engine_config.load().get("debug_mode", False))
        except Exception:
            return False

    return start_template_watcher(app, directories, on_reload=on_reload, should_run=should_run)
