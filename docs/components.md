# Компоненты темы

Компоненты — Jinja-макросы из `app/lib/themes/<theme>/components/<name>.html`.
Подключение темы: `activate_theme(...)` в `app/lib/loader.py`.

## Темы

Встроенная тема — `basecoatui` (Basecoat UI: `btn`, `card`, `input`, `tabs`, `sheet` и т.д.). Компоненты темы должны сохранять контракт для JS (id, data-атрибуты, классы вроде `ui-dock-item`, `ui-btn-label`). Стили темы: `app/lib/themes/<theme>/css/theme.css`; статика — `app/lib/themes/<theme>/static/**` (собирается в `app/static/themes/<theme>/` командой `fwae styles compile`).

## Базовые правила

- Один UI-элемент = один макрос.
- Параметры задаются в макросе (без хардкода в шаблонах экранов).
- Для динамики использовать `hx_attrs={...}` (см. `ui.button`).
- Для skeleton-состояния использовать `loading=True` и/или `ui.skeleton*`.
- Атрибуты `data-*`/`aria-*` генерируются хелпером `ui.attrs({...})` (пропускает `None` и пустые значения, экранирует значения).
- Новые параметры добавлять с дефолтом (обратная совместимость) и обновлять этот документ.
- Перед UI-работой сверяться с Basecoat docs: https://basecoatui.com/components

## Стандартные параметры

- `class_=""` — дополнительный CSS-класс (у всех компонентов).
- `variant` — вариант оформления (`data-variant`), если компонент его поддерживает.
- `size` — размер (`data-size`), если компонент его поддерживает.
- `haptic` — для элементов управления: `True`/`False`/`"off"` или тип (`"btn"`, `"nav"`, `"success"`, `"error"`). Пишется в `data-haptic`.

## Активные компоненты

| Макрос | Основные параметры | Назначение |
|---|---|---|
| `ui.icon` | `name, size=20, class_="", loading=False` | SVG-иконка; при loading — skeleton-круг. |
| `ui.icon_button` | `icon_name, label="", badge_count=None, badge_dot=False, onclick="", class_="", variant="ghost", loading=False, size="icon", haptic=True` | Кнопка-иконка (Basecoat button) + badge-оверлей. |
| `ui.topbar` | `title="", class_="", loading=False, scroll="none", visible=True, size=None, variant=None, haptic=True, items=None, active=None` | Верхняя панель (логотип + действия). На ПК (`>=1024px`) показывает горизонтальную навигацию из `items` (вариант header). `scroll="hide-auto"` скрывает при скролле вниз и возвращает при скролле вверх. `visible=False` — скрыта извне. |
| `ui.sidebar` | `items=None, active=None, class_="", loading=False, variant="expanded", behavior="pinned", scroll="none", visible=True, size=None, haptic=True` | Боковая навигация для ПК (вариант dock): `variant` — `expanded`/`collapsed`/`icons`; `behavior` — `pinned`/`overlay`/`auto-hide`. Показывается только на широких экранах. |
| `ui.dock` | `items, active=None, class_="", loading=False, mode="dock", scroll="none", visible=True, size=None, variant=None, haptic=True` | Нижняя навигация. `mode`: `dock` (плавающая) / `panel` (у нижнего края). `scroll="hide-auto"` — автоскрытие при скролле. |
| `ui.sheet` | `name, title="Панель", url="", side="bottom", class_="", close="gesture", size="full", variant=None` | Basecoat dialog sheet. `close`: `gesture`/`button`/`both`. `size`: `full`/`md`/`sm`/`auto`. |
| `ui.panel` | `name, title="Панель", url="", side="bottom", class_="", close="gesture", size="full", variant=None` | Переиспользуемая панель (обёртка над `ui.sheet`). |
| `ui.backbutton` | `label="Назад", onclick="", class_="", loading=False, variant="ghost", size="icon", haptic=True` | Кнопка назад (ghost icon button). |
| `ui.floating_button` | `icon_name="settings", label="Настройки", onclick="", class_="", loading=False, variant="outline", size="icon", haptic=True` | Плавающая кнопка действия (FAB). |
| `ui.metric_carousel` | `items=None, label="Показатель", class_="", loading=False, skeleton_count=4, variant=None, size=None` | Карусель метрик (Basecoat carousel + scroll-fade-x). |
| `ui.card` | `title=None, body=None, footer=None, class_="", padded=True, loading=False, image=False, variant=None, size=None` | Карточка; при loading — skeleton. Контент можно передать через `{% call ui.card(title=...) %}...{% endcall %}` (caller) или аргументами `body`/`footer`. |
| `ui.badge` | `text="", variant="primary", class_="", loading=False, size=None` | Basecoat badge (`data-variant`). |
| `ui.button` | `text, type="button", variant="primary", size="md", disabled=False, hx_attrs={}, class_="", onclick="", loading=False, processing="none", id="", haptic=True` | Кнопка. `processing` — режим спиннера при обработке: `none` / `r-add` (спиннер + текст) / `r-full` (спиннер вместо текста); сам по себе кнопку не блокирует. Старые `ring_add`/`replace` — алиасы. |
| `ui.input` | `name, type="text", label="", value="", placeholder="", errors=None, class_="", loading=False, variant=None, size=None, haptic=True` | Поле ввода (label + error + skeleton). |
| `ui.form` | `action="", method="post", hx_attrs={}, csrf=True, class_="", id="", enctype=None, autocomplete=None, novalidate=False` | Обёртка `<form>` с CSRF-полем (для `method="post"` и `csrf=True`) и htmx-атрибутами. Контент передаётся через `{% call ui.form() %}...{% endcall %}`. |
| `ui.select` | `name, options=[], value="", id="", label="", placeholder="Выберите...", class_="", disabled=False, variant=None, size=None, haptic=True` | Нативный select со стилем Basecoat `input`. `options`: `[{value,label}]`. |
| `ui.switch` | `name, label="", checked=False, id="", description="", disabled=False, class_="", variant=None, size=None, haptic=True` | Basecoat switch (`role="switch"`, class `input` + `field`). |
| `ui.pull_to_refresh` | `label="Потяните для обновления", loading_label="Обновление...", class_="", variant=None, size=None` | UI-компонент-индикатор для замены браузерного pull-to-refresh. |
| `ui.note` | `title="", text="", items=None, class_="", variant=None, size=None` | Информационный блок/описание (нейтральный callout). |
| `ui.tabs` | `items, active=None, class_="", orientation="horizontal", variant=None, size=None` | Вкладки (Basecoat tablist/tabpanel). |
| `ui.update_prompt` | `message="Доступно обновление приложения", action="Обновить", class_="", variant=None, size=None` | Плашка обновления PWA с кнопкой «Обновить»; показывается `pwa.js` при изменении версии/кеша. |
| `ui.toaster` | `id="toaster", align="end", position="bottom", class_="", variant=None, size=None` | Контейнер Basecoat toast-уведомлений. `bottom` — стандартный стек Basecoat (до 3 карточек, раскрытие по hover/focus, свайп, таймер). `top` — колонка по центру сверху. |
| `ui.main_button` | `text, id="main-button", onclick="", type="button", visible=False, static=False, form_id="", processing="none", mode="fixed", size="lg", variant="primary", class_="", haptic=True, loading=False` | Главная нижняя кнопка (Telegram-like). Появляется статично или при изменении формы. `mode`: `fixed` / `sticky`. `processing`: `none`/`r-add`/`r-full`. |
| `ui.alert` | `message, variant="info", class_="", loading=False, size=None` | Алерт. |
| `ui.skeleton` | `class_="", width="w-full", height="h-4", rounded="rounded-md", circle=False` | Базовый skeleton. |
| `ui.skeleton_text` | `lines=3, widths=None, class_=""` | Skeleton для текста. |
| `ui.skeleton_image` | `height="h-32", class_=""` | Skeleton для картинки. |
| `ui.skeleton_icon` | `size="h-5 w-5", class_=""` | Skeleton для иконки. |
| `ui.preloader` | `class_=""` | Лоадер (стилизуется темой). |
| `ui.body_open/body_close` | `data_theme="light", data_motion, data_page_transition, data_reveal, data_ptr_disabled, data_pwa_cache_strategy` | Обёртка `<body>`. |

## Примечания

- `class_=""` — дополнительный CSS-класс.
- `loading=False` — состояние загрузки: вместо контента skeleton.
- `hx_attrs={}` — словарь htmx-атрибутов (`target` -> `hx-target`).
- `ui.form` сам добавляет скрытое поле `csrf_token` для POST-форм; `csrf=False` отключает его.
- `processing` у `button`/`main_button` задаёт режим спиннера на время обработки (кнопку блокирует и показывает спиннер только вызов `window.uiButtonSetProcessing(btn, mode)`; `window.uiButtonClearProcessing(btn)` возвращает текст).
- `data-haptic` у элементов управления: `"off"` — без вибрации, иначе тип (`btn`, `nav`, `success`, `error`). Пусто — обычный `btn`.
- Стили: Basecoat (`@import "basecoat-css"`) + Tailwind. Тема: `app/lib/themes/<theme>/css/theme.css`. Пользовательские кастомы: `app/static/css/custom.css`.

## Галерея компонентов

При `debug_mode=true` страница `/__dev__/components` показывает все `ui.*` макросы активной темы с примерами. Список макросов собирается автоматически (`ui_component_names` в Jinja). Новый пример добавляется в `app/templates/dev/previews.html`.

## JS-API движка

- Панели: `window.uiOpenPanel(name, url?)`, `window.uiClosePanel(name)`, `window.showPanel(path, targetId)`.
- Кнопки: `window.uiButtonSetProcessing(btn, mode)` (`r-add`/`r-full`), `window.uiButtonClearProcessing(btn)`.
- Chrome: `window.uiSetDockVisible(bool)`, `window.uiSetTopbarVisible(bool)`, `window.uiSetDockMode("dock"|"panel")`.
- Уведомления и вибрация: `window.uiToast({category, title, description, toasterId, duration, action, cancel})` (обёртка над Basecoat `toaster.toast(...)`; доступны `toaster.toast(config)`, `toaster.closeAll()`, `toast.close()`), `window.uiHaptic(type)`.
- Формы: `window.uiInitMainButtons(root)` — привязка `ui.main_button` к форме (`form_id`).
- Загрузка: `window.setAppLoading(bool)` — глобальный preloader.

## Состояния dock/topbar

- `data-mode="dock"|"panel"` — вид нижней навигации.
- `data-scroll="hide-auto"` — скрытие при скролле вниз, возврат при скролле вверх (класс `is-auto-hidden`).
- `data-visible="true"|"false"` — внешнее состояние (скрыто/показано).
