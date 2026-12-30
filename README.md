# pwa-ssr-template

Шаблон приложения: PWA + SSR (Flask) + Telegram Mini App + Telegram-бот (aiogram).
Серверный рендер страниц через Jinja, экраны/панели — автодискаверируемые фрагменты (HTMX), установка как PWA (Service Worker, manifest), движок движений (prefetch/preloader, pull-to-refresh, reveal/transitions), движок движений настроек (runtime-переключатели в `instance/engine_settings.json`).

## Возможности

- **App Shell** (`base.html`): head, topbar, sidebar/dock, pull-to-refresh, preloader, панели (sheet), FAB, toast, update prompt.
- **Экраны/панели** — HTML-фрагменты в `app/templates/screens/` и `app/templates/panels/`; авто-discovery, мета в первой строке (`{# ui: {...} #}`). Маршруты `/`, `/screens/<name>`, `/panels/<path:name>`.
- **HTMX**: полная страница без заголовка `HX-Request`; фрагмент с `HX-Request: true`; `HX-History-Restore-Request` всегда получает полную страницу. HTML отдаётся с `Cache-Control: no-store`.
- **UI-компоненты** — макросы `ui.*` из `app/lib/themes/basecoatui/components/*.html` (Basecoat UI). Новый макрос: `fwae new component <name>`.
- **Тема одна**: `basecoatui` (единственная). Никакого переключения тем.
- **Настройки движка** (runtime, без перезапуска): `instance/engine_settings.json` — `prefetch_enabled`, `debug_mode`, `login_required`, `motion_enabled`, `page_transition`, `reveal_enabled`, PWA-параметры, haptics, PTR, панели/сайдбар.
- **Авторизация**: `/auth/login`, `/auth/register`, `/auth/logout` (CSRF обязателен), сессия Flask; `login_required=true` — редирект на вход (для HTMX — `401` + `HX-Redirect`).
- **Telegram Mini App**: валидация `initData` (`app/telegram/initdata.py`), сессия через `POST /api/telegram/session`; клиентские ассеты `js/telegram.js`, `css/telegram.css`.
- **Бот (aiogram)**: long polling или webhook; команды `/start`, `/help`, `/id`; кнопка меню/клавиатура «Открыть приложение» (Mini App).
- **PWA**: `sw.js` (стратегия из `strategy` query-параметра), `/manifest.webmanifest`, splash-загрузка (PNG/JPG/WebP/GIF ≤ 5 МБ), версия приложения (`/api/app/version`, `/__dev__/version` в debug).

## Стек

- Python 3.10+ / Flask 3, Flask-SQLAlchemy, Flask-Migrate (Alembic), Jinja2, Click, python-dotenv, pydantic-settings (бот), aiogram 3.
- Node.js: Tailwind CSS v4, `alpinejs`, `basecoat-css`, `htmx.org` (vendor).

## Установка

```bash
pip install -r requirements.txt
pip install -e .          # для CLI `fwae`
npm install               # зависимости JS (Tailwind, vendor)
npm run build             # Tailwind + vendor + fwae styles compile
python -m app.cli db upgrade   # миграции БД
```

## Конфигурация

Скопируй `.env.example` в `.env` и заполни. Все секреты/деплой — только из окружения; runtime-динамика — `instance/engine_settings.json`.

| Переменная | Назначение |
|---|---|
| `SECRET_KEY` | Секрет сессий (обязательно в продакшене) |
| `DATABASE_URL` | База (пусто — SQLite в `instance/app.sqlite`) |
| `HOST`, `PORT`, `FLASK_DEBUG` | Параметры запуска |
| `TELEGRAM_BOT_TOKEN` | Токен бота (Mini App + бот) |
| `TELEGRAM_MINI_APP_URL` | Публичный https-адрес Mini App |
| `TELEGRAM_AUTH_MAX_AGE` | max_age для initData (сек) |
| `TELEGRAM_ADMIN_IDS` | ID администраторов через запятую |
| `TELEGRAM_USE_WEBHOOK`, `TELEGRAM_WEBHOOK_URL`, `TELEGRAM_WEBHOOK_SECRET` | Webhook-режим бота |

## Запуск

```bash
python run.py          # Flask dev-сервер (HOST/PORT из .env или env)
python bot.py          # бот: long polling (или `python -m bot`)
```

Веб-приложение и бот работают независимо, но связаны общим `.env`.

## CLI (FWAE)

```bash
fwae new screen <name> [--label] [--icon] [--dock/--no-dock]
fwae new panel <name> [--label]
fwae new component <name>
fwae routes
fwae styles compile [--force] [--theme <name>]
fwae styles watch
fwae db init|migrate|upgrade|downgrade|stamp|current|history|check
```

## Тесты

```bash
python -m unittest discover -s tests -v
```

## Структура проекта

Подробная документация: [docs/README.md](docs/README.md).

## Правила дизайна

- Basecoat-first: компоненты сверяются с https://basecoatui.com/components.
- Темы/компоненты: `app/lib/themes/basecoatui/` (источник); скопия в `app/static/themes/basecoatui/` — результат `fwae styles compile`, не редактировать напрямую.
- Пользовательские кастомы: только `app/static/css/custom.css`.
- Не хардкодить имена экранов/панелей — авто-discovery.
- 8pt-сетка, touch-target ≥ 44px, доступность, reduced motion.

## Документация

- [docs/README.md](docs/README.md) — оглавление
- [engine](docs/engine.md) — движок (discovery, prefetch, preloader, login_required)
- [templates](docs/templates.md) — шаблоны и фрагменты
- [components](docs/components.md) — макросы `ui.*`
- [design-rules](docs/design-rules.md) — правила дизайна
- [prefetch-engine](docs/prefetch-engine.md)
- [engine-config](docs/engine-config.md) — конфиг
- [telegram](docs/telegram.md) — Telegram Mini App и бот
