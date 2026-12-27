import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

import click

from app.engine import read_template_meta
from app.lib.loader import (
    DEFAULT_THEME,
    THEMES_DIR,
    compile_styles,
    compile_theme,
    theme_path,
)

ROOT = Path(__file__).resolve().parent.parent
SCREENS_DIR = ROOT / "app" / "templates" / "screens"
PANELS_DIR = ROOT / "app" / "templates" / "panels"


def _slug(name: str) -> str:
    slug = re.sub(r"[^a-z0-9-]+", "-", name.strip().lower()).strip("-")
    if not slug:
        raise click.ClickException("Имя должно содержать латинские буквы или цифры.")
    return slug


def _title(name: str) -> str:
    return name.replace("-", " ").replace("_", " ").strip().capitalize()


def _active_theme() -> str:
    try:
        data = json.loads((ROOT / "instance" / "engine_settings.json").read_text(encoding="utf-8"))
        if data.get("ui_theme"):
            return data["ui_theme"]
    except Exception:
        pass
    return os.environ.get("UI_THEME") or DEFAULT_THEME


def _meta_line(meta: dict) -> str:
    # JSON в Jinja-комментарии: движок читает его через read_template_meta().
    return "{# ui: " + json.dumps(meta, ensure_ascii=False) + " #}\n"


def _write(path: Path, content: str):
    if path.exists():
        raise click.ClickException(f"Файл уже существует: {path.relative_to(ROOT)}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")
    click.echo(f"Создан: {path.relative_to(ROOT)}")
    return path


def _split_path(name: str) -> list[str]:
    return [_slug(p) for p in name.replace("\\", "/").split("/") if p.strip()]


@click.group()
def main():
    """FWAE — консоль шаблона pwa-ssr-template."""
    pass


@main.group()
def new():
    """Создать новый файл движка."""
    pass


@new.command("screen")
@click.argument("name")
@click.option("--label", default=None, help="Подпись в dock (по умолчанию из имени).")
@click.option("--icon", default="home", show_default=True, help="Иконка в dock.")
@click.option("--dock/--no-dock", default=True, show_default=True, help="Показывать экран в dock.")
def new_screen(name, label, icon, dock):
    """Новый экран в templates/screens (можно с подпапкой: admin/users)."""
    parts = _split_path(name)
    title = label or _title(parts[-1])
    meta = {"label": title, "icon": icon, "dock": dock}
    content = _meta_line(meta) + (
        '<div>\n'
        f'  <h1 class="text-xl font-semibold text-foreground">{title}</h1>\n'
        '</div>\n'
    )
    _write(SCREENS_DIR.joinpath(*parts).with_suffix(".html"), content)


@new.command("panel")
@click.argument("name")
@click.option("--label", default=None, help="Заголовок панели (по умолчанию из имени).")
def new_panel(name, label):
    """Новая панель в templates/panels (можно с подпапкой: filters/list)."""
    parts = _split_path(name)
    title = label or _title(parts[-1])
    content = _meta_line({"label": title}) + (
        '<div class="space-y-3">\n'
        f'  <p class="text-sm text-muted-foreground">{title}</p>\n'
        '</div>\n'
    )
    _write(PANELS_DIR.joinpath(*parts).with_suffix(".html"), content)


@new.command("component")
@click.argument("name")
@click.option("--theme", "theme_name", default=None, help="Тема (по умолчанию активная).")
def new_component(name, theme_name):
    """Новый макрос ui.<name> в теме (регистрируется автоматически)."""
    theme = theme_name or _active_theme()
    components_dir = theme_path(theme) / "components"
    if not components_dir.is_dir():
        raise click.ClickException(f"Тема не найдена: {theme}")
    slug = _slug(name).replace("-", "_")
    content = (
        f'{{% macro {slug}(class_="") -%}}\n'
        f'  <div class="card {{{{ class_ }}}}">\n'
        '    {{ caller() if caller is defined else "" }}\n'
        '  </div>\n'
        '{%- endmacro %}\n'
    )
    _write(components_dir / f"{slug}.html", content)


def _theme_snapshot() -> dict:
    state = {}
    if THEMES_DIR.is_dir():
        for f in THEMES_DIR.rglob("*"):
            if f.is_file():
                try:
                    state[str(f)] = f.stat().st_mtime_ns
                except OSError:
                    pass
    return state


@main.group()
def styles():
    """Статика тем (app/lib/themes/<theme>/ -> app/static/themes/<theme>/)."""
    pass


@styles.command("compile")
@click.option("--force", is_flag=True, help="Копировать все файлы заново.")
@click.option("--theme", "theme_name", default=None, help="Собрать только одну тему.")
def styles_compile(force, theme_name):
    """Собрать статику тем: изменённые файлы копируются, устаревшие удаляются."""
    removed_themes = []
    if theme_name:
        if not theme_path(theme_name).is_dir():
            raise click.ClickException(f"Тема не найдена: {theme_name}")
        report = {theme_name: compile_theme(theme_name, force=force)}
    else:
        full = compile_styles(force=force)
        report = full["themes"]
        removed_themes = full["removed_themes"]

    copied = sum(len(r["copied"]) for r in report.values())
    skipped = sum(len(r["skipped"]) for r in report.values())
    removed = sum(len(r["removed"]) for r in report.values()) + len(removed_themes)
    click.echo(
        f"Темы: {len(report)} | скопировано: {copied} | без изменений: {skipped} | удалено: {removed}"
    )
    for r in report.values():
        for name in r["copied"]:
            click.echo(f"  + {name}")
        for name in r["removed"]:
            click.echo(f"  - {name}")
    for name in removed_themes:
        click.echo(f"  - тема {name}")


@styles.command("watch")
@click.option("--interval", default=1.0, show_default=True, help="Интервал проверки, сек.")
def styles_watch(interval):
    """Следить за темами и пересобирать их статику при изменении."""
    click.echo("Наблюдение за темами... Ctrl+C для выхода.")
    compile_styles()
    snapshot = _theme_snapshot()
    try:
        while True:
            time.sleep(interval)
            current = _theme_snapshot()
            if current != snapshot:
                snapshot = current
                report = compile_styles()
                copied = sum(len(r["copied"]) for r in report["themes"].values())
                removed = sum(len(r["removed"]) for r in report["themes"].values()) + len(report["removed_themes"])
                click.echo(f"Темы пересобраны: скопировано {copied}, удалено {removed}")
    except KeyboardInterrupt:
        click.echo("Остановлено.")


def _run_flask_db(*args: str):
    cmd = [sys.executable, "-m", "flask", "--app", "wsgi", "db", *args]
    result = subprocess.run(cmd, cwd=str(ROOT))
    if result.returncode:
        raise SystemExit(result.returncode)


@main.group()
def db():
    """Миграции БД (Alembic через Flask-Migrate)."""
    pass


@db.command("init")
def db_init():
    """Создать папку migrations."""
    _run_flask_db("init")


@db.command("migrate")
@click.option("-m", "--message", default=None, help="Название миграции.")
def db_migrate(message):
    """Создать миграцию по изменениям моделей."""
    _run_flask_db("migrate", *(("-m", message) if message else ()))


@db.command("upgrade")
@click.argument("revision", default="head")
def db_upgrade(revision):
    """Применить миграции."""
    _run_flask_db("upgrade", revision)


@db.command("downgrade")
@click.argument("revision", default="-1")
def db_downgrade(revision):
    """Откатить миграции."""
    _run_flask_db("downgrade", revision)


@db.command("stamp")
@click.argument("revision", default="head")
def db_stamp(revision):
    """Отметить текущую версию БД без выполнения миграций."""
    _run_flask_db("stamp", revision)


@db.command("current")
def db_current():
    """Показать текущую версию БД."""
    _run_flask_db("current")


@db.command("history")
def db_history():
    """История миграций."""
    _run_flask_db("history")


@db.command("check")
def db_check():
    """Проверить, совпадают ли модели и миграции."""
    _run_flask_db("check")


@main.command()
def routes():
    """Показать экраны и панели с метаданными из шаблонов."""
    click.echo("Экраны:")
    for path in sorted(SCREENS_DIR.rglob("*.html")):
        meta = read_template_meta(path)
        parts = [f"label={meta.get('label', '-')}", f"icon={meta.get('icon', '-')}"]
        if meta.get("dock") is False:
            parts.append("dock=off")
        rel = path.relative_to(SCREENS_DIR).with_suffix("").as_posix()
        click.echo(f"  /screens/{rel}  ({', '.join(parts)})")
    click.echo("Панели:")
    for path in sorted(PANELS_DIR.rglob("*.html")):
        meta = read_template_meta(path)
        rel = path.relative_to(PANELS_DIR).with_suffix("").as_posix()
        click.echo(f"  /panels/{rel}  (label={meta.get('label', '-')})")


if __name__ == "__main__":
    main()
