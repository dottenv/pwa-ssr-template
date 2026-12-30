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
npm run build                  # Tailwind CSS + vendor + fwae styles compile
python -m app.cli db upgrade   # применить миграции БД (папка migrations/)
python -m unittest tests.test_app -v
PORT=5000 python run.py
```

## CLI (FWAE)

Команда `fwae` (Flask-Web-App-Active-Engine). После `pip install -e .` доступна напрямую, без установки — `python -m app.cli`.

```bash
fwae new screen favorites --label "Избранное" --icon star   # экран + метаданные dock
fwae new screen hidden --no-dock                            # экран без пункта в dock
fwae new panel filters/list --label "Фильтры"               # панель + заголовок
fwae new component rating                                   # макрос ui.rating в теме basecoatui
fwae routes                                                 # экраны/панели с метаданными
fwae styles compile                                         # статика тем -> app/static/themes/<theme>/
fwae styles watch                                           # пересобирать статику тем при изменении
fwae db migrate -m "add field"                              # миграция по моделям
fwae db upgrade                                             # применить миграции
fwae db current                                             # текущая версия БД
```

Для разработки: `npm run dev` (Tailwind и темы в режиме наблюдения). Сервер запускается отдельно.

Страница-галерея всех `ui.*` макросов: `/__dev__/components` (только при `debug_mode=true`).

`new screen` и `new panel` пишут метаданные (`label`, `icon`, `dock`) в первую строку шаблона — контроллер читает их сам.

## Темы

В шаблоне одна тема: `basecoatui` (компоненты на классах Basecoat UI). Тема — папка `app/lib/themes/basecoatui/`: `theme.json`, `components/*.html`, `css/theme.css`, `static/**`. После правки файлов темы выполните `fwae styles compile` (или `npm run build`). Не меняйте скопию в `app/static/themes/*` напрямую.

## Модель

- Тема: единственная — `basecoatui`, лежит в `app/lib/themes/basecoatui/` (компоненты + `css/theme.css` + `static/`). `fwae styles compile` раскладывает статику в `app/static/themes/basecoatui/`. `body` получает `data-theme="light"`.
- Пользовательские кастомы: только `app/static/css/custom.css`.
- Секреты/деплой: `.env` (`.env.example`). Динамика движка: `instance/engine_settings.json`.
