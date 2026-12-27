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
fwae new component rating                                   # макрос ui.rating в активной теме
fwae new component rating --theme basecoatui                # макрос в конкретной теме
fwae routes                                                 # экраны/панели с метаданными
fwae styles compile                                         # статика тем -> app/static/themes/<theme>/
fwae styles compile --theme basecoatui                      # собрать статику одной темы
fwae styles compile --force --theme basecoatui              # пересобрать одну тему заново
fwae styles watch                                           # пересобирать статику тем при изменении
fwae db migrate -m "add field"                              # миграция по моделям
fwae db upgrade                                             # применить миграции
fwae db current                                             # текущая версия БД
```

Для разработки: `npm run dev` (Tailwind и темы в режиме наблюдения). Сервер запускается отдельно.

Страница-галерея всех `ui.*` макросов: `/__dev__/components` (только при `debug_mode=true`).

`new screen` и `new panel` пишут метаданные (`label`, `icon`, `dock`) в первую строку шаблона — контроллер читает их сам.

## Темы и CLI

В шаблоне две темы: `basecoatui` (по умолчанию, компоненты на классах Basecoat UI) и `slate` (наследует `basecoatui` через `extends` и меняет палитру и один компонент). Новую тему можно добавить папкой `app/lib/themes/<theme>/` с `theme.json`, `components/*.html`, `css/theme.css`; она появится в списке тем автоматически. Компоненты, которых нет в теме, берутся из темы по умолчанию.

Выбор темы: `ui_theme` в `instance/engine_settings.json` (вкладка «Настройки» → тема) или `UI_THEME` в `.env`. При смене темы движок сам собирает её статику, переключает Jinja-loader и макросы `ui.*` (`apply_theme` → `activate_theme`) и перезагружает страницу. Тему включает каждый воркер при следующем запросе, рестарт не нужен. Неизвестное имя темы отклоняется. После правки файлов темы выполните `fwae styles compile` (или `npm run build`).

## Модель

- Тема/цвета: `UI_THEME` + `UI_THEME_MODE` из `.env`; тема лежит в `app/lib/themes/<name>/` (компоненты + `css/theme.css` + `static/`). `fwae styles compile` раскладывает статику в `app/static/themes/<name>/` (только изменившееся, лишнее удаляет). `body` получает `data-theme`.
- Пользовательские кастомы: только `app/static/css/custom.css`.
- Секреты/деплой: `.env` (`.env.example`). Динамика движка: `instance/engine_settings.json`.
