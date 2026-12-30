# Документация

## Содержание

- [README](README.md) — обзор и быстрый старт
- [engine](engine.md) — как устроен движок (discovery, prefetch, preloader, login_required)
- [templates](templates.md) — шаблоны (base, screens, panels, фрагменты)
- [components](components.md) — макросы `ui.*`
- [design-rules](design-rules.md) — правила дизайна
- [prefetch-engine](prefetch-engine.md) — prefetch
- [engine-config](engine-config.md) — конфиг (.env vs engine_settings.json)
- [telegram](telegram.md) — Telegram Mini App (тема, safe area, сессия) и бот aiogram

## Быстрый старт

```bash
npm run build                  # Tailwind CSS + vendor + статика темы
python -m flask --app wsgi db upgrade   # применить миграции БД (папка migrations/)
python -m unittest tests.test_app -v
PORT=5000 python run.py
```

Для разработки: `npm run dev` (Tailwind в режиме наблюдения). Сервер запускается отдельно.

Страница-галерея всех `ui.*` макросов: `/__dev__/components` (только при `debug_mode=true`).

`new screen` и `new panel` пишут метаданные (`label`, `icon`, `dock`) в первую строку шаблона — контроллер читает их сам.

## Темы

В шаблоне одна тема: `basecoatui` (компоненты на классах Basecoat UI). Тема — папка `app/lib/themes/basecoatui/`: `theme.json`, `components/*.html`, `css/theme.css`, `static/**`. Статика темы собирается в `app/static/themes/basecoatui/`; не меняйте скопию напрямую.

## Модель

- Тема: единственная — `basecoatui`, лежит в `app/lib/themes/basecoatui/` (компоненты + `css/theme.css` + `static/`). Копия лежит в `app/static/themes/basecoatui/`. `body` получает `data-theme="light"`.
- Пользовательские кастомы: только `app/static/css/custom.css`.
- Секреты/деплой: `.env` (`.env.example`). Динамика движка: `instance/engine_settings.json`.
