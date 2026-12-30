# Движок (ядро)

## Discovery (без хардкода)

`app/engine.py` — единая точка авто-обнаружения:

- `discover_screens()` — `templates/screens/**/*.html` (подпапки поддерживаются)
- `discover_panels()` — `templates/panels/**/*.html`
- `default_screen()` — первый экран (по имени)
- `prefetch_paths()` — список путей для стартового префетча

Маршруты `/screens/<path:name>` и `/panels/<path:name>` отдают только существующие файлы (включая вложенные папки). Несуществующий путь получает страницу 404. Чтобы добавить страницу/панель — достаточно положить html-файл в нужную папку или выполнить `fwae new screen admin/users` / `fwae new panel filters/list`.

### Метаданные шаблона

Подпись, иконка и показ в dock хранятся в самом шаблоне — первой строкой в Jinja-комментарии:

```jinja
{# ui: {"label": "Избранное", "icon": "star", "dock": true} #}
```

- `label` — подпись экрана в dock и заголовок панели; если не задана, берётся из имени файла.
- `icon` — иконка в dock (по умолчанию `home`).
- `dock` — `false` скрывает экран из dock; экран остаётся доступен по `/screens/<name>`.

Читает метаданные `read_template_meta()` в `app/engine.py`. В контроллере больше нет словарей с именами экранов и панелей.

## Prefetch

- На старте префетчатся первые 5 экранов и 10 панелей (`SCREENS_LIMIT`, `PANELS_LIMIT` в `app/engine.py`).
- Остальное грузится по факту запроса (on-demand).
- `prefetch_enabled` в `engine_settings.json` отключает стартовый префетч.

Подробнее: [prefetch-engine.md](prefetch-engine.md).

## Preloader и заставка PWA

- `#app-preloader` в `base.html` + `window.setAppLoading(bool)` — глобальный индикатор.
- `prefetch.js` показывает индикатор при on-demand загрузке экрана/панели; при ошибке — сообщение + «Повторить».
- Макрос `ui.preloader(class_="")` — лоадер внутри экранов/панелей.
- Заставка при запуске настраивается в панели настроек (вкладка PWA): `pwa_app_name`, `pwa_show_launch_icon`, `pwa_splash_mode` (`icon`/`image`), `pwa_splash_file`. При `pwa_splash_mode="image"` показывается загруженный файл (PNG/JPG/WebP/GIF, анимация поддерживается). В панели есть живой предпросмотр.
- Имя приложения из `pwa_app_name` попадает в `/manifest.webmanifest`, `<title>` и в заставку.

## Chrome: dock и header

- `ui.topbar(...)` и `ui.dock(...)` принимают `mode`, `scroll`, `visible`.
- `scroll="hide-auto"` — скрытие при скролле вниз и возврат при скролле вверх (обрабатывает `ui.js`).
- `mode="dock"|"panel"` — вид нижней навигации (плавающая / у нижнего края).
- `visible=False` — скрытое начальное состояние.
- Внешнее управление: `window.uiSetDockVisible(bool)`, `window.uiSetTopbarVisible(bool)`, `window.uiSetDockMode("dock"|"panel")`.
- В `base.html` для dock и topbar включено `scroll="hide-auto"`.

## Панели (sheet)

- `window.uiOpenPanel(name, url?)` — открыть панель по имени; `window.uiClosePanel(name)` — закрыть.
- Содержимое панели подгружается через `window.showPanel(path, targetId)` и кешируется в `PanelCache`.
- Состояние `dialog.sheet` управляется `ui.js`; стили — в `theme.css`.

## Панели (sheet) и изоляция

- При открытой панели на `<html>` и `<body>` ставится класс `sheet-open`: страница не скроллится, pull-to-refresh и автоскрытие chrome отключаются.
- Фон панели затемнён (`dialog.sheet::backdrop`), вложенный скролл ограничен (`overscroll-behavior: contain`).
- Анимация выезда — одна: `transform` в теме и `ui.js`; `translate` Basecoat подавлен.

## Авторизация

- Страницы `/auth/login` и `/auth/register` — отдельные шаблоны `templates/auth/*` (без app shell), `/auth/logout` — POST.
- Пользователи хранятся в БД (`app/models.py`, таблица `user`, пароли — хеши Werkzeug).
- Сессия: `session["user"]` (логин) и `session["user_id"]`. CSRF-токен — `csrf_token()` в формах и заголовок `X-CSRF-Token` в API.
- Настройка `login_required`: без сессии полная страница редиректится на `/auth/login?next=...`; HTMX-фрагмент получает `401` + `HX-Redirect`; панели — `401`.

## Страницы ошибок

- `app/templates/errors/404.html` и `errors/500.html` наследуют `errors/layout.html` (отдельная страница в стиле приложения, без app shell).
- Обработчики в `app/__init__.py` отдают их для всех маршрутов.

## Миграции БД

- Схема меняется через Alembic (Flask-Migrate), папка `migrations/`.
- Команды: `fwae db upgrade`, `fwae db migrate -m "..."`, `fwae db downgrade`, `fwae db current`, `fwae db history`, `fwae db stamp head`, `fwae db check`.
- `db.create_all()` вызывается только для тестов и БД в памяти (`TESTING` или `:memory:`). Обычная БД обновляется только миграциями.

## Режим разработки

- `npm run dev` запускает Tailwind в режиме наблюдения и `fwae styles watch` (пересборка статики тем при изменении).
- Сервер запускается отдельно (`FLASK_DEBUG=1 python run.py`); watcher шаблонов/тем в debug-режиме сам обновляет Jinja и версию.

## Галерея компонентов

- `/__dev__/components` доступна только при `debug_mode=true`, иначе — 404.
- Показывает все `ui.*` макросы активной темы; список строится автоматически при регистрации макросов.

## Обновление PWA

- `GET /api/app/version` возвращает токен версии (`APP_VERSION` или id запуска + версия шаблонов), `Cache-Control: no-store`.
- `pwa.js` сравнивает версию со `window.__APP_VERSION__` и ловит установку нового Service Worker; при расхождении показывает `ui.update_prompt` с кнопкой «Обновить».
- Кнопка «Обновить» снимает все Service Worker, очищает все кеши и перезагружает страницу с новым `_update`-параметром (потом он убирается из URL).

## Тема/цвета

Тема одна: `basecoatui`. Тема — папка `app/lib/themes/basecoatui/`: `theme.json`, `components/*.html`, `css/theme.css`, `static/**`. Список тем собирается автоматически (`discover_themes()`), но переключать тему больше нельзя: `ui_theme`/`UI_THEME` убраны из конфигов. Если компонента нет в теме, страница упадёт с `Undefined`; добавляйте компонент в тему.

Активация темы выполняется один раз при создании приложения (`activate_theme()`): подключает папку темы в Jinja-loader и регистрирует `ui.*` макросы.

- CSS подключается с `?v=<app_version>`: после пересборки браузер берёт новый файл, а не копию из кеша.
- `theme_assets` (Jinja) — список файлов `lib/themes/basecoatui/static/**`. `base.html` подключает из них `.css` и `.js`.
- `body` получает `data-theme="light"` (`ui.body_open(data_theme="light", ...)`).

## Сборка статики тем (`fwae styles compile`)

- Источник: `app/lib/themes/basecoatui/` — `css/theme.css`, `static/**` (вложенные папки сохраняются).
- Результат: `app/static/themes/basecoatui/css/theme.css` и `app/static/themes/basecoatui/**`.
- Пишутся только изменившиеся файлы (сравнение содержимого). Устаревшие файлы и папки удаляются.
- Jinja-компоненты не копируются: `activate_theme()` подключает папку темы в loader и регистрирует `ui.*`.
- Список тем — `discover_themes()` в `app/lib/loader.py`; тема по умолчанию — `DEFAULT_THEME`.
- `npm run build` запускает Tailwind, копирование vendor и `fwae styles compile`. В debug-режиме watcher вызывает сборку сам при правке темы.
