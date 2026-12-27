import json
import shutil
from pathlib import Path
from types import SimpleNamespace

from jinja2 import ChoiceLoader, Environment, FileSystemLoader

THEMES_DIR = Path(__file__).parent / "themes"
THEMES_STATIC_DIR = Path(__file__).parent.parent / "static" / "themes"
DEFAULT_THEME = "basecoatui"


def theme_path(name: str) -> Path:
    return THEMES_DIR / name


def theme_css_url(theme_name: str) -> str:
    return f"/static/themes/{theme_name}/css/theme.css"


def theme_meta(name: str) -> dict:
    """Содержимое theme.json темы (или {})."""
    path = theme_path(name) / "theme.json"
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def is_theme(name: str | None) -> bool:
    """Папка темы: есть theme.json, components/ или css/theme.css."""
    if not name or "/" in name or "\\" in name or name.startswith("."):
        return False
    path = theme_path(name)
    return path.is_dir() and (
        (path / "theme.json").is_file()
        or (path / "components").is_dir()
        or (path / "css" / "theme.css").is_file()
    )


def theme_extends(name: str) -> str | None:
    """Тема-родитель из theme.json ("extends"), если она существует."""
    base = theme_meta(name).get("extends")
    if isinstance(base, str) and base and base != name and is_theme(base):
        return base
    return None


def resolve_theme(name: str | None) -> str:
    """Имя существующей темы; неизвестное/пустое значение -> DEFAULT_THEME."""
    return name if is_theme(name) else DEFAULT_THEME


def discover_themes() -> list[dict]:
    """Темы из app/lib/themes/<name>/ для списка в настройках."""
    items = []
    if not THEMES_DIR.is_dir():
        return items
    for d in sorted(THEMES_DIR.iterdir()):
        if not d.is_dir() or not is_theme(d.name):
            continue
        meta = theme_meta(d.name)
        label = meta.get("name") or meta.get("title") or d.name
        items.append({"value": d.name, "label": label})
    return items


def _static_files(theme_name: str) -> dict[str, Path]:
    """Файлы static/ темы: {путь внутри static темы: исходник}."""
    src = theme_path(theme_name) / "static"
    files = {}
    if src.is_dir():
        for f in sorted(src.rglob("*")):
            if f.is_file():
                files[f.relative_to(src).as_posix()] = f
    return files


def theme_static_files(theme_name: str) -> dict[str, Path]:
    """Статика темы: файлы родительской темы (extends), затем свои поверх."""
    files = {}
    base = theme_extends(theme_name)
    if base:
        files.update(_static_files(base))
    files.update(_static_files(theme_name))
    return files


def theme_css_sources(theme_name: str) -> list[Path]:
    """CSS темы: сначала CSS родительской темы (extends), затем свои правки."""
    parts = []
    base = theme_extends(theme_name)
    if base:
        base_css = theme_path(base) / "css" / "theme.css"
        if base_css.is_file():
            parts.append(base_css)
    own_css = theme_path(theme_name) / "css" / "theme.css"
    if own_css.is_file() and own_css not in parts:
        parts.append(own_css)
    return parts


def compile_theme(theme_name: str, out_root: Path | None = None, force: bool = False) -> dict:
    """Собирает CSS и статику темы в static/themes/<theme>/.
    Копирует только изменившиеся файлы, лишние удаляет."""
    out_root = Path(out_root) if out_root else THEMES_STATIC_DIR
    dest_root = out_root / theme_name

    assets: list[tuple[bytes, str]] = []
    css_sources = theme_css_sources(theme_name)
    if css_sources:
        assets.append((b"".join(p.read_bytes() for p in css_sources), "css/theme.css"))
    for rel, src_file in theme_static_files(theme_name).items():
        assets.append((src_file.read_bytes(), rel))

    expected = {rel for _, rel in assets}
    copied, skipped, removed = [], [], []

    for data, rel in assets:
        dst = dest_root / rel
        name = f"{theme_name}/{rel}"
        if not force and dst.is_file() and dst.read_bytes() == data:
            skipped.append(name)
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes(data)
        copied.append(name)

    if dest_root.is_dir():
        for f in sorted(dest_root.rglob("*"), key=lambda p: len(p.parts), reverse=True):
            if f.is_file():
                rel = f.relative_to(dest_root).as_posix()
                if rel not in expected:
                    f.unlink()
                    removed.append(f"{theme_name}/{rel}")
            elif f.is_dir() and not any(f.iterdir()):
                f.rmdir()

    return {"copied": copied, "skipped": skipped, "removed": removed}


def compile_styles(out_root: Path | None = None, force: bool = False) -> dict:
    """Собирает статику всех тем; чистит папки удалённых тем."""
    out_root = Path(out_root) if out_root else THEMES_STATIC_DIR
    names = [t["value"] for t in discover_themes()]
    report = {"themes": {}, "removed_themes": []}
    for name in names:
        report["themes"][name] = compile_theme(name, out_root=out_root, force=force)
    if out_root.is_dir():
        for d in sorted(out_root.iterdir()):
            if d.is_dir() and d.name not in names:
                shutil.rmtree(d)
                report["removed_themes"].append(d.name)
    return report


def activate_theme(env: Environment, theme_name: str | None = None):
    """Подключает тему: Jinja loader, макросы ui.*, список статики темы.

    Компоненты темы перекрывают одноимённые компоненты темы по умолчанию.
    Отсутствующие в теме компоненты берутся из DEFAULT_THEME.
    """
    theme_name = resolve_theme(theme_name)
    theme_dir = theme_path(theme_name)
    base_dir = theme_path(DEFAULT_THEME)
    themes_root = str(THEMES_DIR)

    theme_loaders = [FileSystemLoader(str(theme_dir))]
    if theme_name != DEFAULT_THEME and base_dir.is_dir():
        theme_loaders.append(FileSystemLoader(str(base_dir)))

    app = getattr(env.loader, "app", None)
    if app is not None:
        # Flask: env.loader — DispatchingJinjaLoader; он читает app.jinja_loader
        # при каждом поиске шаблона, поэтому смена темы применяется сразу.
        templates_dir = Path(app.root_path) / "templates"
        app.jinja_loader = ChoiceLoader([FileSystemLoader(str(templates_dir)), *theme_loaders])
    elif hasattr(env.loader, "loaders"):
        kept = []
        for loader in env.loader.loaders:
            paths = getattr(loader, "searchpath", [])
            path = str(paths[0]) if paths else ""
            if path.startswith(themes_root):
                continue
            kept.append(loader)
        env.loader.loaders = theme_loaders + kept

    ui = SimpleNamespace()
    env.globals["ui"] = ui
    macro_names = []
    registered = set()
    component_dirs = [theme_dir / "components"]
    if theme_name != DEFAULT_THEME:
        component_dirs.append(base_dir / "components")
    for components_dir in component_dirs:
        if not components_dir.is_dir():
            continue
        # Авто-обнаружение: каждый *.html в components/ регистрируется как компонент.
        # index.html пропускаем (это только агрегирующий шаблон).
        for path in sorted(components_dir.glob("*.html")):
            if path.name == "index.html":
                continue
            module = env.get_template(f"components/{path.name}").module
            # Экспортируем публичные макросы модуля как ui.<macro_name>.
            # Первое определение (активная тема) выигрывает.
            for attr in dir(module):
                if attr.startswith("_") or attr in registered:
                    continue
                macro = getattr(module, attr)
                if not callable(macro):
                    continue
                setattr(ui, attr, macro)
                registered.add(attr)
                macro_names.append(attr)

    env.globals["ui_component_names"] = sorted(macro_names)
    env.globals["active_theme"] = theme_name
    env.globals["theme_css_url"] = theme_css_url(theme_name)
    env.globals["theme_assets"] = sorted(theme_static_files(theme_name))
