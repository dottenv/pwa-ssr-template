# Telegram Mini App и бот

В шаблоне есть две части:

- веб-утилита `app/static/js/telegram.js` + серверная проверка `app/telegram/`;
- отдельный бот на aiogram 3 в `bot/` с точкой входа `bot.py`.

## Что делает веб-часть

`telegram.js` подключается в `base.html` и работает, только если страницу открыли внутри Telegram (`Telegram.WebApp.initData` не пуст). Вне Telegram он ничего не меняет.

1. **Тема.** Берёт `colorScheme` (`light`/`dark`) и ставит `data-theme` на `body`. Палитра Telegram (`themeParams`) переводится в CSS-переменные движка: `--background`, `--foreground`, `--card`, `--border`, `--primary` и другие. Поэтому кнопки и поля выглядят как в Telegram.
2. **Акцент.** `accent_text_color` (или `button_color`) попадает в `--primary`, `--accent`, `--ring` и `--tg-accent`.
3. **Смена темы без перезагрузки.** Слушаются `themeChanged`, `activated`, `fullscreenChanged`, `viewportChanged`. При событии стили обновляются сразу.
4. **Safe area.** `safeAreaInset` и `contentSafeAreaInset` (Bot API 8.0+) читаются из API и из CSS-переменных Telegram. Свои значения скрипт пишет в `--tgx-*` и не трогает переменные `--tg-*` самого Telegram. Файл `app/static/css/telegram.css` сдвигает `.ui-topbar`, `.app-main`, `.ui-dock` и `.app-preloader` на `max(content, safe)`, поэтому нативные шапка и низ Telegram не перекрывают интерфейс. В Mini App из шапки убираются логотип, уведомления и профиль, остаётся только название экрана. В полноэкранном режиме своя шапка скрывается: Telegram рисует свои кнопки «Закрыть» и «⋯». Тёмная тема Telegram включает класс `dark` на `<html>` и `<body>`, поэтому палитра движка переключается сразу, в том числе по событию `themeChanged`. Если клиент ничего не сообщил, берётся `env(safe-area-inset-*)`; в полноэкранном режиме без данных резервируется 56 px под шапку.
5. **Сессия.** После загрузки страницы `initData` уходит на `POST /api/telegram/session`. Сервер проверяет подпись и кладёт пользователя в Flask-сессию. Если `initData` появится позже (после загрузки `WebApp`), отправка повторяется автоматически.
6. **Вибро-отклик.** В браузере используется Vibration API (`navigator.vibrate`); в Telegram — API Haptic Feedback (`Telegram.HapticFeedback`: `selectionChanged`, `impactOccurred`, `notificationOccurred`). Выбор происходит автоматически по окружению и уважает переключатели движка (`haptics_enabled`, `haptics_nav`, `haptics_btn`, `haptics_success`, `haptics_error`).
7. **Кнопка «Назад».** Внутри Telegram кастомный `ui.backbutton` скрывается, а управление передаётся нативной кнопке `Telegram.WebApp.BackButton`. На экране (screen) она закрывает приложение; при открытой панели — закрывает панель (возврат назад).

`telegram.js` опрашивает `window.Telegram.WebApp` без ограничения по времени, поэтому панель в настройках корректно показывает «Telegram API: да», даже если API подтянулся позже.

Проверить данные на клиенте: `window.TelegramKit` (`isMiniApp`, `webApp`, `applyTheme()`, `applyInsets()`).
Пользователь из сессии доступен в шаблоне как `window.__TG_SESSION__` и в Python как `session["telegram"]`.

## Серверная часть

`app/telegram/initdata.py` проверяет `hash` по алгоритму Telegram: HMAC-SHA256 с ключом из токена бота, строка из всех полей кроме `hash` и `signature`. Поле `signature` появилось в Bot API 8.0, его нельзя включать в проверку. Дополнительно проверяется `auth_date` (по умолчанию не старше суток).

Эндпоинты (`app/controllers/telegram.py`):

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/api/telegram/session` | проверить `initData` и записать пользователя в сессию |
| GET | `/api/telegram/session` | вернуть текущего пользователя из сессии |

POST требует CSRF-токен (`X-CSRF-Token`), как и другие изменяющие запросы. Без `TELEGRAM_BOT_TOKEN` сервер отвечает 503.

Когда `login_required` включён, пользователь с проверенной сессией Telegram считается вошедшим.

## Переменные окружения

```env
TELEGRAM_BOT_TOKEN=123456:AA...      # нужен и серверу, и боту
TELEGRAM_MINI_APP_URL=https://example.com/app
TELEGRAM_AUTH_MAX_AGE=86400
```

## Бот

```
bot.py                 # python bot.py (long polling)
bot/
  config.py            # pydantic-settings, TELEGRAM_* из .env
  factory.py           # Bot + Dispatcher, роутеры, middlewares
  runner.py            # polling или webhook (aiohttp)
  handlers/common.py   # /start, /help, /id
  keyboards/main.py    # кнопка Mini App (reply и inline)
  middlewares/         # профиль пользователя, throttling
  services/miniapp.py  # проверка https-адреса приложения
tests/test_telegram.py # проверка initData и сессии
```

- Длинные команды: `python bot.py`.
- Webhook: `TELEGRAM_USE_WEBHOOK=1`, `TELEGRAM_WEBHOOK_URL=https://example.com/bot/webhook/<secret>`, `TELEGRAM_WEBHOOK_SECRET=<secret>`. Бот поднимет aiohttp на `TELEGRAM_HOST:TELEGRAM_PORT`.
- Команды в меню Telegram задаются в `bot/factory.py` (`COMMANDS`).
- Кнопка меню и клавиатура открывают Mini App, если `TELEGRAM_MINI_APP_URL` начинается с `https://`.

## Ограничения

- Координаты нативных кнопок Telegram не отдаёт. Отступы строятся только на safe area.
- `contentSafeAreaInset` есть с Bot API 8.0. На старых клиентах работают `safeAreaInset` и `env()`.
- Палитра Telegram перекрывает цвета темы. Это ожидаемо: Mini App должен выглядеть как Telegram.

## Проверка режима окна

В панели настроек есть вкладка **Telegram**. Кнопки «Обычное окно» и «Полный экран» вызывают `requestFullscreen()` и `exitFullscreen()` из Telegram API, а в браузере имитируют режим для проверки вёрстки. Выбор хранится в `localStorage`. Рядом показано, что сообщает Telegram: платформа, режим окна, тема и отступ контента.

Service Worker не кеширует переходы между страницами: HTML всегда берётся из сети, иначе после обновления приложение показывает старую вёрстку.
