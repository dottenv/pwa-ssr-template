import json
import re
from pathlib import Path

SCREENS_LIMIT = 5
PANELS_LIMIT = 10

META_RE = re.compile(r"\{#\s*ui:\s*(\{.*?\})\s*#\}", re.S)
META_HEAD_BYTES = 2000


def templates_dir(app) -> Path:
    return Path(app.root_path) / "templates"


def discover_screens(app) -> list[str]:
    base = templates_dir(app) / "screens"
    if not base.is_dir():
        return []
    return sorted(p.relative_to(base).with_suffix("").as_posix() for p in base.rglob("*.html") if p.is_file())


def discover_panels(app) -> list[str]:
    base = templates_dir(app) / "panels"
    if not base.is_dir():
        return []
    return sorted(p.relative_to(base).with_suffix("").as_posix() for p in base.rglob("*.html") if p.is_file())


def read_template_meta(path: Path) -> dict:
    """Метаданные шаблона из комментария {# ui: {...} #} в начале файла."""
    try:
        head = Path(path).read_text(encoding="utf-8")[:META_HEAD_BYTES]
    except OSError:
        return {}
    match = META_RE.search(head)
    if not match:
        return {}
    try:
        data = json.loads(match.group(1))
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def prefetch_paths(app) -> list[str]:
    screens = discover_screens(app)[:SCREENS_LIMIT]
    panels = discover_panels(app)[:PANELS_LIMIT]
    return [f"/screens/{name}" for name in screens] + [f"/panels/{name}" for name in panels]


def default_screen(app) -> str:
    screens = discover_screens(app)
    return screens[0] if screens else "dashboard"
