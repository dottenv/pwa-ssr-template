# Движок префетча

Экраны и панели авто-обнаруживаются из `templates/screens` и `templates/panels` (имена файлов не хардкодятся).

## Лимиты префетча

- Экраны: первые 5 (по имени) префетчатся на старте.
- Панели: первые 10 (по имени) префетчатся на старте.
- Остальные экраны/панели создаются так же (просто файл в папке) и загружаются по факту запроса (on-demand).

Константы: `SCREENS_LIMIT`, `PANELS_LIMIT` в `app/engine.py`.

## Кто что делает

- `app/static/js/prefetch.js`:
  - `prefetchAll(paths)` — prefetch с заголовком `HX-Request: true`, кэш в `ScreenCache` / `PanelCache`.
  - `showScreen(path)` — мгновенный показ из кэша; при промахе — preloader + fetch + ошибка/повтор.
  - `showPanel(path, targetId)` — показ панели; при промахе — скелетон + fetch + ошибка/повтор.
- Для закэшированных экранов/панелей выполняется stale-while-revalidate.
- В debug-режиме клиент опрашивает `/__dev__/version` и обновляет текущий экран/открытую панель.
- Глобальный индикатор загрузки: `#app-preloader` + `window.setAppLoading()`.
