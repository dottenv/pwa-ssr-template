import json
from pathlib import Path

from .lib.loader import DEFAULT_THEME


class EngineConfig:
    """Dynamic engine settings stored in instance/engine_settings.json.

    Only runtime-toggleable settings belong here.
    Secrets and deployment config stay in .env / app config.
    """

    DEFAULTS = {
        "ui_editor_enabled": True,
        "prefetch_enabled": True,
        "debug_mode": True,
        "login_required": False,
        "motion_enabled": True,
        "page_transition": "slide",
        "reveal_enabled": True,
        "ui_theme": DEFAULT_THEME,
        # PWA / UX
        "pwa_cache_strategy": "network_first",
        "pwa_app_name": "Приложение",
        "pwa_splash_mode": "icon",
        "pwa_splash_file": "",
        "haptics_enabled": True,
        "haptics_success": True,
        "haptics_error": True,
        "haptics_nav": True,
        "haptics_btn": True,
        "pwa_show_launch_icon": True,
        "ptr_disabled": True,
        "ptr_custom_enabled": False,
        # Desktop / PC variants
        "sidebar_variant": "expanded",
        "sidebar_behavior": "pinned",
        "desktop_breakpoint": 1024,
        # Panels / offcanvas
        "panel_side": "bottom",
        "panel_width": "md",
    }

    def __init__(self, instance_path: str):
        self.path = Path(instance_path) / "engine_settings.json"

    def load(self) -> dict:
        data = self.DEFAULTS.copy()
        if self.path.exists():
            try:
                with open(self.path, "r", encoding="utf-8") as f:
                    stored = json.load(f)
                # keep only known engine keys
                for key in self.DEFAULTS:
                    if key in stored:
                        data[key] = stored[key]
            except Exception:
                pass
        return data

    def save(self, data: dict):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

    def get(self, key: str):
        return self.load().get(key, self.DEFAULTS.get(key))

    def set(self, key: str, value):
        data = self.load()
        data[key] = value
        self.save(data)
