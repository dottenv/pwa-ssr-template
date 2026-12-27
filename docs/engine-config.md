# Конфигурация

## Разделение

- **`.env` (секреты/деплой, не коммитить)** — `SECRET_KEY`, `DATABASE_URL`, `UI_THEME`, `UI_THEME_MODE`, `HOST`, `PORT`, `FLASK_DEBUG`. Загружается через `python-dotenv` (`app/config.py`). См. `.env.example`.
- **`instance/engine_settings.json` (динамика, меняется в рантайме)** — хранится через `EngineConfig`. Ключи `DEFAULTS` в `app/engine_config.py`:
  - `ui_editor_enabled`, `prefetch_enabled`, `debug_mode`, `login_required`
  - `motion_enabled`, `page_transition` (`slide`/`fade`), `reveal_enabled`, `ui_theme`
  - `pwa_cache_strategy`, `pwa_show_launch_icon`, `pwa_app_name`, `pwa_splash_mode` (`icon`/`image`), `pwa_splash_file`
  - `haptics_enabled`, `haptics_success`, `haptics_error`, `haptics_nav`, `haptics_btn`
  - `ptr_custom_enabled`, `ptr_disabled`

Принцип: секреты и то, что требует перезапуска/пересборки — в `.env`; то, что безопасно менять на лету — в json.

## Поведение

- `login_required=true` — экраны/панели требуют авторизованную сессию (`session["user"]`). При отсутствии — редирект на отдельную страницу `/auth/login` (HTMX получает 401 + `HX-Redirect`, панели — 401).
- `prefetch_enabled=false` — префетч на старте отключён, загрузка по факту запроса.
- `debug_mode=true` — watcher шаблонов/тем и опрос `/__dev__/version` на клиенте; static отдаётся с `no-store`.
- `ptr_custom_enabled=true` — включён кастомный pull-to-refresh, нативный отключается.
- Значения `pwa_cache_strategy` передаются в Service Worker (`sw.js?strategy=...`).

## API сохранения

`POST /api/engine/settings` (JSON или form) — обновляет только известные ключи `DEFAULTS`. Возвращает `{ok: true, settings: {...}}`.

## CSRF и версия

- Все изменяющие запросы (`/api/engine/settings`, `/api/engine/pwa/splash`, `/auth/*`) требуют CSRF-токен: скрытое поле `csrf_token` или заголовок `X-CSRF-Token`. Токен доступен в шаблонах как `csrf_token()` и в `window.__CSRF_TOKEN__`.
- `GET /api/app/version` — токен версии приложения для системы обновлений PWA.

## Загрузка файла заставки

`POST /api/engine/pwa/splash` (multipart, поле `file`) — PNG/JPG/WebP/GIF до 5 МБ. Файл сохраняется в `app/static/uploads/pwa/splash-<id>.<ext>`, старые файлы заставки удаляются. Возвращает `{ok: true, url: "/static/uploads/pwa/..."}`.

Манифест `/manifest.webmanifest` собирается на лету: `name`/`short_name` берутся из `pwa_app_name`.
