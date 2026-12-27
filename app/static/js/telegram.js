/*
 * Telegram Mini App bridge.
 * Syncs theme, accent color and safe areas with Telegram, sends initData
 * to the server (session) and reacts to fullscreen changes.
 *
 * The bridge is loaded from the base template, so every template
 * (including the theme templates from lib/) gets the support.
 * No dependencies.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var doc = document;

  // ---------------------------------------------------------------- helpers

  function num(value) {
    var n = Number(value);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function px(value) {
    return num(value) + 'px';
  }

  function setVar(name, value) {
    if (value) root.style.setProperty(name, value);
  }

  function setVars(vars) {
    Object.keys(vars).forEach(function (name) {
      setVar(name, vars[name]);
    });
  }

  function cssPx(name) {
    var value = parseFloat(getComputedStyle(root).getPropertyValue(name));
    return isFinite(value) && value > 0 ? value : 0;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  // ---------------------------------------------------------------- state

  var webApp = null;
  var miniApp = false;
  var started = false;
  var previewMode = null;
  var sessionPromise = null;
  var sessionTimer = null;

  // Telegram may inject the API at any moment (often after our script).
  // Never give up: the settings panel must report "Telegram API: да".
  function getWebApp() {
    try {
      var tg = window.Telegram;
      if (tg && tg.WebApp) return tg.WebApp;
      // Some builds expose the API directly on window.Telegram.
      if (tg && tg.initData !== undefined) return tg;
    } catch (e) {}
    return null;
  }

  function detectWebApp() {
    webApp = getWebApp();
    if (webApp) miniApp = !!webApp.initData;
    return !!webApp;
  }

  // ---------------------------------------------------------------- theme

  // Telegram palette -> CSS variables of the engine theme.
  function applyTheme() {
    if (!webApp) return;
    var dark = webApp.colorScheme === 'dark';
    var p = webApp.themeParams || {};
    var bg = p.bg_color || (dark ? '#1a1a1a' : '#ffffff');
    var card = p.secondary_bg_color || bg;
    var text = p.text_color || (dark ? '#ffffff' : '#000000');
    var hint = p.hint_color || (dark ? '#8f8f8f' : '#707579');
    var accent = p.accent_text_color || p.button_color || p.link_color || (dark ? '#64b5ef' : '#2481cc');
    var button = p.button_color || accent;
    var buttonText = p.button_text_color || bg;
    var separator = p.section_separator_color || ('color-mix(in oklab, ' + text + ' 16%, transparent)');

    setVars({
      '--tg-bg': bg,
      '--tg-card': card,
      '--tg-text': text,
      '--tg-hint': hint,
      '--tg-accent': accent,
      '--tg-link': p.link_color || accent,
      '--tg-button': button,
      '--tg-button-text': buttonText,
      '--tg-header-bg': p.header_bg_color || bg,
      '--tg-section-bg': p.section_bg_color || card,
      '--tg-destructive': p.destructive_text_color || '',
      // Engine theme variables (basecoat).
      '--background': bg,
      '--foreground': text,
      '--card': card,
      '--card-foreground': text,
      '--popover': card,
      '--popover-foreground': text,
      '--muted': card,
      '--muted-foreground': hint,
      '--secondary': p.section_bg_color || card,
      '--secondary-foreground': text,
      '--accent': accent,
      '--accent-foreground': text,
      '--primary': button,
      '--primary-foreground': buttonText,
      '--ring': accent,
      '--border': separator,
      '--input': separator,
      '--destructive': p.destructive_text_color || '',
      '--accent-text-color': accent
    });

    // Engine dark palette uses the .dark class. Keep it in sync with Telegram.
    root.classList.toggle('dark', dark);
    root.setAttribute('data-tg-theme', dark ? 'dark' : 'light');
    root.style.colorScheme = dark ? 'dark' : 'light';
    root.style.setProperty('--tg-color-scheme', dark ? 'dark' : 'light');
    if (doc.body) {
      doc.body.classList.toggle('dark', dark);
      doc.body.dataset.theme = dark ? 'dark' : 'light';
    }

    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta && (p.header_bg_color || bg)) meta.setAttribute('content', p.header_bg_color || bg);

    // Native Telegram chrome follows the theme too.
    try {
      if (webApp.setHeaderColor) webApp.setHeaderColor(p.header_bg_color || bg);
      if (webApp.setBackgroundColor) webApp.setBackgroundColor(bg);
      if (webApp.setBottomBarColor) webApp.setBottomBarColor(p.bottom_bar_bg_color || card || bg);
    } catch (e) {}
  }

  // ---------------------------------------------------------------- insets

  var TG_VARS = {
    safeTop: '--tg-safe-area-inset-top',
    safeRight: '--tg-safe-area-inset-right',
    safeBottom: '--tg-safe-area-inset-bottom',
    safeLeft: '--tg-safe-area-inset-left',
    contentTop: '--tg-content-safe-area-inset-top',
    contentRight: '--tg-content-safe-area-inset-right',
    contentBottom: '--tg-content-safe-area-inset-bottom',
    contentLeft: '--tg-content-safe-area-inset-left'
  };

  function inset(apiValue, cssName) {
    return Math.max(num(apiValue), cssPx(cssName));
  }

  function applyInsets() {
    if (!webApp) return;
    var safe = webApp.safeAreaInset || {};
    var content = webApp.contentSafeAreaInset || {};
    var safeTop = inset(safe.top, TG_VARS.safeTop);
    var safeRight = inset(safe.right, TG_VARS.safeRight);
    var safeBottom = inset(safe.bottom, TG_VARS.safeBottom);
    var safeLeft = inset(safe.left, TG_VARS.safeLeft);
    var contentTop = inset(content.top, TG_VARS.contentTop);
    var contentRight = inset(content.right, TG_VARS.contentRight);
    var contentBottom = inset(content.bottom, TG_VARS.contentBottom);
    var contentLeft = inset(content.left, TG_VARS.contentLeft);

    if (!contentTop) {
      if (webApp.isFullscreen) {
        // Some clients do not report the native header. Keep room for it.
        contentTop = safeTop + 56;
      } else if (webApp) {
        // Mobile Telegram shows a native header over the mini app even in
        // normal mode. Desktop clients have their own window chrome.
        var platform = (webApp.platform || '').toLowerCase();
        var desktop = platform === 'tdesktop' || platform === 'macos' || platform === 'web' || platform === 'weba' || platform === 'webk';
        if (!desktop) contentTop = Math.max(contentTop, safeTop + 56);
      }
    }

    setVars({
      '--tgx-safe-top': px(safeTop),
      '--tgx-safe-right': px(safeRight),
      '--tgx-safe-bottom': px(safeBottom),
      '--tgx-safe-left': px(safeLeft),
      '--tgx-content-top': px(contentTop),
      '--tgx-content-right': px(contentRight),
      '--tgx-content-bottom': px(contentBottom),
      '--tgx-content-left': px(contentLeft)
    });
    if (webApp.viewportStableHeight) {
      setVar('--tg-viewport-stable-height', px(webApp.viewportStableHeight));
    }
    root.setAttribute('data-tg-fullscreen', webApp.isFullscreen ? 'true' : 'false');
    renderStatus();
  }

  // ---------------------------------------------------------------- window mode

  try { previewMode = localStorage.getItem('tg_window_mode'); } catch (e) {}

  function applyWindowMode() {
    if (previewMode === 'fullscreen' || previewMode === 'normal') {
      root.setAttribute('data-tg-preview', previewMode);
    } else {
      root.removeAttribute('data-tg-preview');
    }
    renderStatus();
  }

  // ---------------------------------------------------------------- status

  function renderStatus() {
    var el = doc.getElementById('tg-debug-status');
    if (!el) return;
    var mainPadding = doc.querySelector('.app-main');
    var insets = mainPadding ? getComputedStyle(mainPadding).paddingTop : '—';
    var rows = [
      ['Telegram API', webApp ? 'да' : 'нет'],
      ['Платформа', webApp && webApp.platform ? webApp.platform : '—'],
      ['Окно', webApp ? (webApp.isFullscreen ? 'полный экран' : 'обычное') : 'браузер'],
      ['Имитация', previewMode || 'выкл'],
      ['Тема', webApp && webApp.colorScheme ? webApp.colorScheme : '—'],
      ['Отступ контента', insets]
    ];
    el.innerHTML = rows.map(function (row) {
      return '<dt class="text-muted-foreground">' + escapeHtml(row[0]) + '</dt>' +
             '<dd class="font-medium">' + escapeHtml(row[1]) + '</dd>';
    }).join('');
    doc.querySelectorAll('[data-tg-window]').forEach(function (btn) {
      var active = (btn.getAttribute('data-tg-window') || 'auto') === (previewMode || 'auto');
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.setAttribute('data-variant', active ? 'primary' : 'outline');
    });
  }

  function setWindowMode(mode) {
    previewMode = (mode === 'fullscreen' || mode === 'normal') ? mode : null;
    try {
      if (previewMode) localStorage.setItem('tg_window_mode', previewMode);
      else localStorage.removeItem('tg_window_mode');
    } catch (e) {}
    if (webApp) {
      try {
        if (previewMode === 'fullscreen' && webApp.requestFullscreen) webApp.requestFullscreen();
        if (previewMode === 'normal' && webApp.exitFullscreen) webApp.exitFullscreen();
      } catch (e) {}
    }
    applyWindowMode();
  }

  doc.addEventListener('click', function (event) {
    var btn = event.target && event.target.closest ? event.target.closest('[data-tg-window]') : null;
    if (!btn) return;
    event.preventDefault();
    setWindowMode(btn.getAttribute('data-tg-window'));
  });
  doc.addEventListener('htmx:afterSettle', renderStatus);

  // ---------------------------------------------------------------- events

  function bind(event, handler) {
    try {
      if (webApp.onEvent) webApp.onEvent(event, handler);
    } catch (e) {}
  }

  // ---------------------------------------------------------------- session

  function hasInitData() {
    return !!(webApp && webApp.initData);
  }

  function syncSession() {
    if (!hasInitData()) return Promise.resolve(null);
    if (sessionPromise) return sessionPromise;
    var token = window.__CSRF_TOKEN__ || '';
    sessionPromise = fetch('/api/telegram/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': token
      },
      body: JSON.stringify({ initData: webApp.initData })
    })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.ok) {
          window.__TG_USER__ = data.user;
          doc.dispatchEvent(new CustomEvent('telegram:session', { detail: data.user }));
        } else {
          sessionPromise = null;
        }
        return data;
      })
      .catch(function () {
        sessionPromise = null;
        return null;
      });
    return sessionPromise;
  }

  // initData may appear after the WebApp object. Send it as soon as it exists.
  function ensureSession() {
    if (hasInitData()) {
      syncSession();
      return;
    }
    if (sessionTimer) return;
    var tries = 0;
    sessionTimer = setInterval(function () {
      if (hasInitData()) {
        clearInterval(sessionTimer);
        sessionTimer = null;
        syncSession();
        return;
      }
      if (++tries >= 100) {
        clearInterval(sessionTimer);
        sessionTimer = null;
      }
    }, 100);
  }

  // ---------------------------------------------------------------- back button

  function syncBackButton() {
    if (!webApp || !webApp.BackButton) return;
    try {
      var hasOpenSheet = !!doc.querySelector('dialog.sheet[open]');
      if (hasOpenSheet) {
        // Panel open: native back closes the panel.
        webApp.BackButton.offClick && webApp.BackButton.offClick(onBackClick);
        webApp.BackButton.onClick(onBackClick);
        webApp.BackButton.show();
      } else {
        // Screen page: native back closes the app.
        webApp.BackButton.offClick && webApp.BackButton.offClick(onBackClick);
        webApp.BackButton.onClick(onBackClick);
        webApp.BackButton.show();
      }
    } catch (e) {}
  }

  function onBackClick() {
    try {
      var openSheets = Array.prototype.slice.call(doc.querySelectorAll('dialog.sheet[open]'));
      if (openSheets.length) {
        var last = openSheets[openSheets.length - 1];
        var name = (last.id || '').replace(/^sheet-/, '');
        if (name && window.uiClosePanel) window.uiClosePanel(name);
        else if (typeof last.close === 'function') last.close();
        return;
      }
      if (webApp && webApp.close) webApp.close();
    } catch (e) {}
  }

  function initBackButton() {
    if (!webApp || !webApp.BackButton) return;
    try {
      webApp.BackButton.onClick(onBackClick);
      root.setAttribute('data-tg-backbutton', 'native');
    } catch (e) {}
    syncBackButton();
    doc.addEventListener('ui:sheet-change', syncBackButton);
  }

  // ---------------------------------------------------------------- start

  function start() {
    if (!webApp) return;
    root.setAttribute('data-tg', miniApp ? 'mini-app' : 'client');
    root.setAttribute('data-tg-platform', webApp.platform || 'unknown');

    applyTheme();
    applyWindowMode();
    applyInsets();

    bind('themeChanged', applyTheme);
    bind('safeAreaChanged', applyInsets);
    bind('contentSafeAreaChanged', applyInsets);
    bind('fullscreenChanged', function () {
      // In Telegram the real window wins over the test simulation.
      if (previewMode && webApp) {
        previewMode = webApp.isFullscreen ? 'fullscreen' : 'normal';
        applyWindowMode();
      }
      applyTheme();
      applyInsets();
      syncBackButton();
    });
    bind('fullscreenFailed', applyInsets);
    bind('viewportChanged', applyInsets);
    bind('activated', applyTheme);

    initBackButton();

    try {
      webApp.ready();
      webApp.expand();
    } catch (e) {}

    // Theme and insets often arrive after ready(), without any event.
    [80, 300, 1000].forEach(function (delay) {
      setTimeout(function () {
        applyTheme();
        applyInsets();
      }, delay);
    });

    ensureSession();
  }

  function onReady(callback) {
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', callback, { once: true });
    } else {
      callback();
    }
  }

  // Telegram may inject its script after ours: poll, do not give up.
  function watchWebApp() {
    if (detectWebApp()) {
      if (!started) {
        started = true;
        window.TelegramKit.webApp = webApp;
        start();
      }
      return;
    }
    setTimeout(watchWebApp, 100);
  }

  function init() {
    applyWindowMode();
    watchWebApp();
  }

  onReady(init);

  // Telegram Kit: the client-side check API (see docs/telegram.md).
  window.TelegramKit = {
    get isMiniApp() { return miniApp; },
    get isFullscreen() { return !!(webApp && webApp.isFullscreen); },
    get platform() { return webApp ? webApp.platform : ''; },
    webApp: webApp,
    applyTheme: applyTheme,
    applyInsets: applyInsets,
    syncSession: syncSession,
    requestFullscreen: function () {
      try {
        if (webApp && webApp.requestFullscreen) webApp.requestFullscreen();
      } catch (e) {}
    },
    exitFullscreen: function () {
      try {
        if (webApp && webApp.exitFullscreen) webApp.exitFullscreen();
      } catch (e) {}
    },
    setWindowMode: setWindowMode,
    get windowMode() { return previewMode || 'auto'; }
  };
})();
