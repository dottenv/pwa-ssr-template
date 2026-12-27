import re
import tempfile
import unittest

from sqlalchemy import text

from app import create_app
from app.extensions import db


class AppTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = create_app({
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
            "ENGINE_CONFIG_DIR": tmp.name,
        })
        self.client = self.app.test_client()

    def test_full_page_and_fragment(self):
        full = self.client.get("/")
        partial = self.client.get("/", headers={"HX-Request": "true"})
        self.assertIn(b"<!doctype html>", full.data)
        self.assertNotIn(b"<!doctype html>", partial.data)
        self.assertIn("HX-Request", full.headers.get("Vary", ""))
        self.assertEqual(full.headers["Cache-Control"], "no-store")

    def test_screens_are_fragments(self):
        full = self.client.get("/screens/home")
        partial = self.client.get("/screens/home", headers={"HX-Request": "true"})
        self.assertIn(b"<!doctype html>", full.data)
        self.assertNotIn(b"<!doctype html>", partial.data)

    def test_theme_assets_loaded(self):
        response = self.client.get("/")
        self.assertIn(b"/static/themes/basecoatui/css/theme.css", response.data)
        self.assertIn(b"/static/css/custom.css", response.data)
        self.assertIn(b'data-theme="light"', response.data)

    def test_prefetch_paths_in_context(self):
        response = self.client.get("/")
        self.assertIn(b"/screens/home", response.data)

    def test_links_respect_deployment_prefix(self):
        response = self.client.get("/", environ_overrides={"SCRIPT_NAME": "/demo"})
        self.assertIn(b'href="/demo/static/css/app.css?v=', response.data)
        self.assertIn(b'href="/demo/static/themes/basecoatui/css/theme.css?v=', response.data)

    def test_dev_version_endpoint(self):
        response = self.client.get("/__dev__/version")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"version", response.data)

    def test_database_connection(self):
        with self.app.app_context():
            self.assertEqual(db.session.execute(text("SELECT 1")).scalar(), 1)

    def test_manifest_uses_pwa_app_name(self):
        import tempfile
        from app.engine_config import EngineConfig

        old = self.app.engine_config
        with tempfile.TemporaryDirectory() as tmp:
            ec = EngineConfig(tmp)
            cfg = ec.load()
            cfg["pwa_app_name"] = "Мой сервис"
            ec.save(cfg)
            self.app.engine_config = ec
            try:
                res = self.client.get("/manifest.webmanifest")
                self.assertEqual(res.status_code, 200)
                self.assertEqual(res.get_json()["name"], "Мой сервис")
            finally:
                self.app.engine_config = old

    def test_splash_upload_requires_csrf_and_valid_ext(self):
        res = self.client.post("/api/engine/pwa/splash", data={}, content_type="multipart/form-data")
        self.assertEqual(res.status_code, 403)
        with self.client.session_transaction() as sess:
            sess["_csrf"] = "test-token"
        import io
        bad = self.client.post(
            "/api/engine/pwa/splash",
            headers={"X-CSRF-Token": "test-token"},
            data={"file": (io.BytesIO(b"data"), "splash.exe")},
            content_type="multipart/form-data",
        )
        self.assertEqual(bad.status_code, 400)
        self.assertFalse(bad.get_json()["ok"])

    def test_app_version_endpoint(self):
        res = self.client.get("/api/app/version")
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertIn("version", data)
        self.assertEqual(res.headers["Cache-Control"], "no-store")

    def test_auth_register_login_logout(self):
        page = self.client.get("/auth/register")
        self.assertEqual(page.status_code, 200)
        self.assertIn(b"<!doctype html>", page.data)
        token = re.search(rb'name="csrf_token" value="([^"]+)"', page.data).group(1).decode()
        res = self.client.post(
            "/auth/register",
            data={"csrf_token": token, "username": "alice", "password": "secret1", "password2": "secret1"},
        )
        self.assertEqual(res.status_code, 302)
        with self.client.session_transaction() as sess:
            self.assertEqual(sess.get("user"), "alice")
        with self.client.session_transaction() as sess:
            sess["_csrf"] = "logout-token"
        out = self.client.post("/auth/logout", data={"csrf_token": "logout-token"})
        self.assertEqual(out.status_code, 302)
        with self.client.session_transaction() as sess:
            self.assertIsNone(sess.get("user"))
            sess["_csrf"] = "login-token"
        bad = self.client.post(
            "/auth/login",
            data={"csrf_token": "login-token", "username": "alice", "password": "wrong"},
        )
        self.assertEqual(bad.status_code, 400)
        good = self.client.post(
            "/auth/login",
            data={"csrf_token": "login-token", "username": "alice", "password": "secret1"},
        )
        self.assertEqual(good.status_code, 302)
        with self.client.session_transaction() as sess:
            self.assertEqual(sess.get("user"), "alice")

    def test_login_required_redirects_to_auth_page(self):
        old = self.app.engine_config
        with tempfile.TemporaryDirectory() as tmp:
            from app.engine_config import EngineConfig
            ec = EngineConfig(tmp)
            cfg = ec.load()
            cfg["login_required"] = True
            ec.save(cfg)
            self.app.engine_config = ec
            try:
                full = self.client.get("/")
                self.assertEqual(full.status_code, 302)
                self.assertIn("/auth/login", full.headers["Location"])
                partial = self.client.get("/", headers={"HX-Request": "true"})
                self.assertEqual(partial.status_code, 401)
                self.assertEqual(partial.headers.get("HX-Redirect"), "/auth/login")
                panel = self.client.get("/panels/profile")
                self.assertEqual(panel.status_code, 401)
            finally:
                self.app.engine_config = old


if __name__ == "__main__":
    unittest.main()
