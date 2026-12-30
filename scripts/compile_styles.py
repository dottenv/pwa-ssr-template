import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOADER_PATH = ROOT / "app" / "lib" / "loader.py"


def _load():
    spec = importlib.util.spec_from_file_location("theme_loader", LOADER_PATH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


if __name__ == "__main__":
    mod = _load()
    report = mod.compile_styles()
    copied = sum(len(r["copied"]) for r in report["themes"].values())
    skipped = sum(len(r["skipped"]) for r in report["themes"].values())
    removed = sum(len(r["removed"]) for r in report["themes"].values()) + len(report["removed_themes"])
    print(f"Themes: {len(report['themes'])} | copied: {copied} | unchanged: {skipped} | removed: {removed}")
