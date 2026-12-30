import tempfile
import unittest

from app import create_app
from app.lib.loader import discover_themes


class ThemeTests(unittest.TestCase):
    """Тема фиксирована (basecoatui): переключение тем убрано."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = create_app({
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
            "ENGINE_CONFIG_DIR": tmp.name,
        })
        self.client = self.app.test_client()

    def test_only_basecoat_theme_exists(self):
        themes = discover_themes()
        self.assertEqual([t["value"] for t in themes], ["basecoatui"])

    def test_basecoat_theme_assets_loaded(self):
        response = self.client.get("/screens/home")
        self.assertIn(b"/static/themes/basecoatui/css/theme.css", response.data)

    def test_basecoatui_macros_available(self):
        response = self.client.get("/screens/home")
        # Макрос ui.metric_carousel из базовой темы отрендерен в экране.
        self.assertIn(b'class="carousel', response.data)
        self.assertNotIn(b"slate", response.data)


if __name__ == "__main__":
    unittest.main()
