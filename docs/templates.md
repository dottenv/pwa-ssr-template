# Шаблоны

## Структура

- `app/templates/base.html` — App Shell: `<head>`, `ui.body_open(...)`, `ui.topbar`, `ui.pull_to_refresh`, `<main id="main-content">`, `ui.dock`, панели `ui.panel`, FAB, скрипты, `ui.toaster`.
- `app/templates/screens/*.html` — фрагменты экранов (auto-discovery).
- `app/templates/panels/**/*.html` — фрагменты панелей (auto-discovery).
- `app/templates/partials/head.html` — meta, manifest, иконки.

## Как экран отдаётся

- Полная страница (GET без `HX-Request`) — `base.html` + экран через `{% include screen_template %}`.
- Фрагмент (GET с `HX-Request: true`) — только HTML фрагмента.
- `HX-History-Restore-Request` всегда получает полную страницу.
- HTML не кешируется (`Cache-Control: no-store`).
- Маршруты: `/`, `/screens/<name>`, `/panels/<path:name>`.

## Правила

- Экраны — чистые фрагменты: без `{% extends %}`, без `<html>`.
- Добавление экрана/панели = новый файл в папке (без правок роутов).
- Тема/цвета: одна тема `basecoatui` (в `app/lib/themes/basecoatui/`); стили подключаются в `base.html`. `body` получает `data-theme="light"`.
- Компоненты вызываются только через `ui.*`; параметры — см. [components.md](components.md).
