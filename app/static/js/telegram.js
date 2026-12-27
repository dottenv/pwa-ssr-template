/*
 * Telegram Mini App bridge.
 * Syncs theme, accent color and safe areas with Telegram.
 * Sends initData to the server and stores the Telegram user in the session.
 * No dependencies.
 */
(function () {
  'use strict';

  var webApp = (window.Telegram && window.Telegram.WebApp) || null;
  var root = document.documentElement;
  var miniApp = !!(webApp && webApp.initData);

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
    if (document.body) {
      document.body.classList.toggle('dark', dark);
      document.body.dataset.theme = dark ? 'dark' : 'light';
    }

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && (p.header_bg_color || p.bg_color)) meta.setAttribute('content', p.header_bg_color || p.bg_color);

    // Native Telegram chrome follows the theme too.
    try {
      if (webApp.setHeaderColor) webApp.setHeaderColor(p.header_bg_color || bg);
      if (webApp.setBackgroundColor) webApp.setBackgroundColor(bg);
      if (webApp.setBottomBarColor) webApp.setBottomBarColor(p.bottom_bar_bg_color || p.secondary_bg_color || bg);
    } catch (e) {}
  }

  // Telegram sets its own CSS variables. Read them, so a missing API field
  // does not erase a value the client already reported.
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

  function cssPx(name) {
    var value = parseFloat(getComputedStyle(root).getPropertyValue(name));
    return isFinite(value) && value > 0 ? value : 0;
  }

  function inset(apiValue, cssName) {
    return Math.max(num(apiValue), cssPx(cssName));
  }

  // Safe areas: device insets and Telegram UI insets (Bot API 8.0+).
  // Values go to own variables (--tgx-*), so Telegram's variables stay intact.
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

    if (webApp.isFullscreen && !contentTop) {
      // Some clients do not report the native header. Keep room for it.
      contentTop = safeTop + 56;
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

  var previewMode = null;
  try { previewMode = localStorage.getItem('tg_window_mode'); } catch (e) {}

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  // Test switch from the engine settings panel. Telegram API changes the real
  // window; --tg-preview keeps the layout in sync even outside Telegram.
  function applyWindowMode() {
    if (previewMode === 'fullscreen' || previewMode === 'normal') {
      root.setAttribute('data-tg-preview', previewMode);
    } else {
      root.removeAttribute('data-tg-preview');
    }
    renderStatus();
  }

  function renderStatus() {
    var el = document.getElementById('tg-debug-status');
    if (!el) return;
    var mainPadding = document.querySelector('.app-main');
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
    document.querySelectorAll('[data-tg-window]').forEach(function (btn) {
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

  document.addEventListener('click', function (event) {
    var btn = event.target && event.target.closest ? event.target.closest('[data-tg-window]') : null;
    if (!btn) return;
    event.preventDefault();
    setWindowMode(btn.getAttribute('data-tg-window'));
  });
  document.addEventListener('htmx:afterSettle', renderStatus);

  function onReady(callback) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', callback, { once: true });
    } else {
      callback();
    }
  }

  function bind(event, handler) {
    try {
      if (webApp.onEvent) webApp.onEvent(event, handler);
    } catch (e) {}
  }

  // Send initData to the server once per page load. The server validates it
  // and puts the user into the Flask session.
  var sessionPromise = null;
  function syncSession() {
    if (!miniApp) return Promise.resolve(null);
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
          document.dispatchEvent(new CustomEvent('telegram:session', { detail: data.user }));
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
    });
    bind('fullscreenFailed', applyInsets);
    bind('viewportChanged', applyInsets);
    bind('activated', applyTheme);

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

    syncSession();
  }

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

  // Telegram may inject its script after ours. Wait for the API for a moment.
  var started = false;
  function waitForTelegram(attempt) {
    webApp = (window.Telegram && window.Telegram.WebApp) || null;
    if (webApp) {
      miniApp = !!webApp.initData;
      window.TelegramKit.webApp = webApp;
      if (!started) {
        started = true;
        start();
      }
      return;
    }
    if (attempt < 30) setTimeout(function () { waitForTelegram(attempt + 1); }, 100);
  }

  onReady(function () {
    applyWindowMode();
    waitForTelegram(0);
  });
})();
