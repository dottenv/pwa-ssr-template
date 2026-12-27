import hashlib
import hmac
import json
import tempfile
import time
import unittest
from urllib.parse import urlencode

from app import create_app
from app.telegram import InitDataError, validate_init_data
from bot.config import BotSettings
from bot.factory import create_dispatcher

TOKEN = "42:TEST"


def make_init_data(token=TOKEN, user=None, auth_date=None, signature=None, **extra):
    payload = {
        "auth_date": str(int(time.time()) if auth_date is None else int(auth_date)),
        "query_id": "AAH",
        "user": json.dumps(
            user or {"id": 7, "first_name": "Test", "username": "tester"},
            separators=(",", ":"),
        ),
    }
    payload.update(extra)
    check_string = "\n".join(f"{key}={payload[key]}" for key in sorted(payload))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    payload["hash"] = hmac.new(secret, check_string.encode(), hashlib.sha256).hexdigest()
    if signature:
        payload["signature"] = signature
    return urlencode(payload)


class ValidateInitDataTest(unittest.TestCase):
    def test_valid(self):
        data = validate_init_data(make_init_data(), TOKEN)
        self.assertEqual(data["user"]["id"], 7)
        self.assertEqual(data["query_id"], "AAH")

    def test_signature_field_is_not_hashed(self):
        # Bot API 8.0 adds "signature" to initData; the hash check must skip it.
        data = validate_init_data(make_init_data(signature="b64-signature"), TOKEN)
        self.assertEqual(data["user"]["username"], "tester")

    def test_tampered(self):
        with self.assertRaises(InitDataError):
            validate_init_data(make_init_data().replace("Test", "Hacked"), TOKEN)

    def test_wrong_token(self):
        with self.assertRaises(InitDataError):
            validate_init_data(make_init_data(), "1:OTHER")

    def test_expired(self):
        with self.assertRaises(InitDataError):
            validate_init_data(make_init_data(auth_date=time.time() - 90000), TOKEN)

    def test_empty(self):
        with self.assertRaises(InitDataError):
            validate_init_data("", TOKEN)


class TelegramSessionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "test-secret",
                "ENGINE_CONFIG_DIR": self.tmp.name,
                "TELEGRAM_BOT_TOKEN": TOKEN,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.tmp.cleanup()

    def _csrf(self):
        with self.client.session_transaction() as sess:
            sess["_csrf"] = "tg-token"
        return "tg-token"

    def test_session_saved_to_flask_session(self):
        response = self.client.post(
            "/api/telegram/session",
            json={"initData": make_init_data()},
            headers={"X-CSRF-Token": self._csrf()},
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()["ok"])

        with self.client.session_transaction() as sess:
            self.assertEqual(sess["telegram"]["user"]["id"], 7)
            self.assertEqual(sess["telegram"]["auth_date"], int(time.time()))

        read = self.client.get("/api/telegram/session")
        self.assertEqual(read.get_json()["user"]["username"], "tester")

    def test_csrf_required(self):
        response = self.client.post("/api/telegram/session", json={"initData": make_init_data()})
        self.assertEqual(response.status_code, 403)

    def test_bad_signature(self):
        response = self.client.post(
            "/api/telegram/session",
            json={"initData": make_init_data().replace("Test", "Hacked")},
            headers={"X-CSRF-Token": self._csrf()},
        )
        self.assertEqual(response.status_code, 403)

    def test_no_bot_token_on_server(self):
        app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "test-secret",
                "ENGINE_CONFIG_DIR": self.tmp.name,
                "TELEGRAM_BOT_TOKEN": "",
            }
        )
        client = app.test_client()
        with client.session_transaction() as sess:
            sess["_csrf"] = "tg-token"
        response = client.post(
            "/api/telegram/session",
            json={"initData": make_init_data()},
            headers={"X-CSRF-Token": "tg-token"},
        )
        self.assertEqual(response.status_code, 503)

    def test_page_loads_telegram_assets(self):
        response = self.client.get("/screens/home")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"js/telegram.js", response.data)
        self.assertIn(b"css/telegram.css", response.data)


class BotFactoryTest(unittest.TestCase):
    def test_admin_ids_from_string(self):
        settings = BotSettings(_env_file=None, admin_ids="1, 2")
        self.assertEqual(sorted(settings.admins), [1, 2])

    def test_dispatcher_builds_without_network(self):
        settings = BotSettings(_env_file=None, bot_token=TOKEN, mini_app_url="https://example.com/app")
        dispatcher = create_dispatcher(settings)
        self.assertEqual(dispatcher.resolve_used_update_types(), ["message"])


if __name__ == "__main__":
    unittest.main()
