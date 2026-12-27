import tempfile
import unittest

from app import create_app
from app.lib.loader import THEMES_STATIC_DIR


class ThemeSwitchTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = create_app({
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
            "ENGINE_CONFIG_DIR": tmp.name,
        })
        self.client = self.app.test_client()

    def _post_theme(self, theme):
        self.client.get("/")
        with self.client.session_transaction() as sess:
            sess["_csrf"] = "theme-token"
        return self.client.post(
            "/api/engine/settings",
            json={"ui_theme": theme},
            headers={"X-CSRF-Token": "theme-token"},
        )

    def test_switch_changes_macros_css_and_static(self):
        page = self.client.get("/screens/home")
        self.assertIn(b"/static/themes/basecoatui/css/theme.css?v=", page.data)
        self.assertNotIn(b'data-theme-widget="slate-metrics"', page.data)

        res = self._post_theme("slate")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.get_json()["theme_changed"])

        page = self.client.get("/screens/home")
        self.assertIn(b"/static/themes/slate/css/theme.css?v=", page.data)
        # Макрос из components/ темы slate.
        self.assertIn(b'data-theme-widget="slate-metrics"', page.data)
        # Компонент, которого нет в slate, взят из базовой темы.
        self.assertIn(b'class="ui-topbar', page.data)

        css_file = THEMES_STATIC_DIR / "slate" / "css" / "theme.css"
        self.assertTrue(css_file.is_file())
        css = css_file.read_text(encoding="utf-8")
        self.assertIn(".ui-topbar", css)
        self.assertIn("--primary: oklch(0.42 0.09 255)", css)

        # Возврат к базовой теме.
        res = self._post_theme("basecoatui")
        self.assertEqual(res.status_code, 200)
        page = self.client.get("/screens/home")
        self.assertIn(b"/static/themes/basecoatui/css/theme.css?v=", page.data)
        self.assertNotIn(b'data-theme-widget="slate-metrics"', page.data)

    def test_unknown_theme_rejected(self):
        res = self._post_theme("no-such-theme")
        self.assertEqual(res.status_code, 400)
        self.assertFalse(res.get_json()["ok"])

    def test_theme_sync_in_every_worker(self):
        # Другой воркер видит новую тему в настройках и включает её сам.
        self._post_theme("slate")
        self.app.active_theme = "basecoatui"
        page = self.client.get("/")
        self.assertIn(b"/static/themes/slate/css/theme.css", page.data)
        self.assertEqual(self.app.active_theme, "slate")


if __name__ == "__main__":
    unittest.main()
