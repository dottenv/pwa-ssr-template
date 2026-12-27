(function () {
  function sheet(name) { return document.getElementById('sheet-' + name); }
  function surfaceOf(dialog) { return dialog ? dialog.querySelector(':scope > div') : null; }

  function offscreen(dialog) {
    var side = dialog.getAttribute('data-side') || 'bottom';
    if (side === 'right') return 'translateX(100%)';
    if (side === 'left') return 'translateX(-100%)';
    return 'translateY(100%)';
  }

  function syncSheetLock() {
    var open = !!document.querySelector('dialog.sheet[open]');
    document.documentElement.classList.toggle('sheet-open', open);
    if (document.body) document.body.classList.toggle('sheet-open', open);
    document.dispatchEvent(new CustomEvent('ui:sheet-change', { detail: { open: open } }));
  }

  function openSheet(dialog) {
    if (!dialog) return;
    var surface = surfaceOf(dialog);
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    syncSheetLock();
    if (!surface) return;
    surface.style.transition = 'none';
    surface.style.transform = offscreen(dialog);
    surface.offsetHeight; // reflow
    surface.style.transition = 'transform 280ms cubic-bezier(0.2, 0, 0, 1)';
    surface.style.transform = 'translateY(0)';
    // for side sheets
    var side = dialog.getAttribute('data-side') || 'bottom';
    if (side === 'right' || side === 'left') surface.style.transform = 'translateX(0)';
  }

  function closeSheet(dialog) {
    if (!dialog || !dialog.open || dialog.__closing) return;
    var surface = surfaceOf(dialog);
    if (!surface) {
      if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
      syncSheetLock();
      return;
    }
    dialog.__closing = true;
    var finished = false;
    var done = function () {
      if (finished) return;
      finished = true;
      surface.removeEventListener('transitionend', onEnd);
      clearTimeout(timer);
      // фиксируем в закрытом положении без анимации, затем закрываем dialog
      surface.style.transition = 'none';
      surface.style.transform = offscreen(dialog);
      if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
      syncSheetLock();
      // очистка после закрытия
      requestAnimationFrame(function () {
        surface.style.transition = '';
        surface.style.transform = '';
        dialog.__closing = false;
      });
    };
    var onEnd = function (e) { if (e.target === surface && e.propertyName === 'transform') done(); };
    surface.addEventListener('transitionend', onEnd);
    var timer = setTimeout(done, 320);
    // старт закрытия
    surface.style.transition = 'transform 280ms cubic-bezier(0.2, 0, 0, 1)';
    surface.style.transform = offscreen(dialog);
  }

  window.uiOpenPanel = function (name, url) {
    var el = sheet(name);
    if (!el) return;
    var body = el.querySelector('[data-panel-path]') || el.querySelector('.sheet-body');
    var panelUrl = url || (body && body.dataset.panelPath);
    openSheet(el);
    if (panelUrl && body && window.showPanel) window.showPanel(panelUrl, body.id);
  };

  window.uiClosePanel = function (name) {
    closeSheet(sheet(name));
  };

  window.uiToggleNotifications = function () {
    var isMobile = window.innerWidth < 768;
    if (isMobile) {
      window.uiOpenPanel('notifications');
      return;
    }
    var dropdown = document.querySelector('.ui-notification-dropdown');
    if (!dropdown) return;
    dropdown.classList.toggle('is-open');
  };

  document.addEventListener('click', function (e) {
    var dropdown = document.querySelector('.ui-notification-dropdown');
    if (!dropdown || !dropdown.classList.contains('is-open')) return;
    if (e.target.closest('.ui-notification')) return;
    dropdown.classList.remove('is-open');
  });

  function attachSheetGestures(dialog) {
    if (!dialog || dialog.__sheetGestures) return;
    dialog.__sheetGestures = true;
    var surface = surfaceOf(dialog);
    if (!surface) return;
    var startY = 0, currentY = 0, dragging = false, fromHeader = false;

    function canDrag() {
      var side = dialog.getAttribute('data-side') || 'bottom';
      var closeMode = dialog.getAttribute('data-close') || 'gesture';
      if (closeMode !== 'gesture' && closeMode !== 'both') return false;
      if (side !== 'bottom') return false;
      var section = dialog.querySelector('section');
      if (section && section.scrollTop > 0 && !fromHeader) return false;
      return true;
    }

    dialog.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      fromHeader = !!e.target.closest('header');
      if (!canDrag()) return;
      startY = e.touches[0].clientY;
      currentY = startY;
      dragging = true;
      surface.style.transition = 'none';
    }, { passive: true });

    dialog.addEventListener('touchmove', function (e) {
      if (!dragging) return;
      currentY = e.touches[0].clientY;
      var dy = Math.max(0, currentY - startY);
      if (dy > 0) surface.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });

    dialog.addEventListener('touchend', function () {
      if (!dragging) return;
      dragging = false;
      var dy = currentY - startY;
      if (dy > 90) {
        window.uiClosePanel((dialog.id || '').replace(/^sheet-/, ''));
      } else {
        surface.style.transition = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)';
        surface.style.transform = 'translateY(0)';
      }
    }, { passive: true });

    dialog.addEventListener('click', function (e) {
      if (e.target !== dialog) return;
      e.preventDefault();
      window.uiClosePanel((dialog.id || '').replace(/^sheet-/, ''));
    });

    dialog.addEventListener('cancel', function (e) {
      if (dialog.__closing) return;
      e.preventDefault();
      window.uiClosePanel((dialog.id || '').replace(/^sheet-/, ''));
    });
  }

  function initScrollHide() {
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-scroll="hide-auto"]'));
    if (!els.length) return;
    var lastY = window.scrollY || 0;
    var ticking = false;
    function update() {
      ticking = false;
      if (document.querySelector('dialog.sheet[open]')) return;
      var y = window.scrollY || 0;
      var dy = y - lastY;
      if (Math.abs(dy) < 8) return;
      var hide = dy > 0 && y > 48;
      els.forEach(function (el) { el.classList.toggle('is-auto-hidden', hide); });
      lastY = y;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
  }

  function setVisible(selector, visible) {
    document.querySelectorAll(selector).forEach(function (el) {
      el.dataset.visible = visible ? 'true' : 'false';
    });
  }
  window.uiSetDockVisible = function (visible) { setVisible('.ui-dock', visible); };
  window.uiSetTopbarVisible = function (visible) { setVisible('.ui-topbar', visible); };
  window.uiSetDockMode = function (mode) {
    document.querySelectorAll('.ui-dock').forEach(function (el) {
      el.dataset.mode = mode || 'dock';
    });
  };

  function screenNameForPath(path) {
    var items = document.querySelectorAll('.ui-dock-item[data-screen-url]');
    for (var i = 0; i < items.length; i++) {
      if (items[i].getAttribute('data-screen-url') === path) return items[i].getAttribute('data-screen-name');
    }
    return null;
  }

  function syncDock(path) {
    var items = document.querySelectorAll('.ui-dock-item[data-screen-url]');
    if (!items.length) return;
    var name = screenNameForPath(path);
    if (!name && path === '/') {
      name = window.__ACTIVE_SCREEN__ || items[0].getAttribute('data-screen-name');
    }
    if (!name) name = window.__ACTIVE_SCREEN__;
    items.forEach(function (btn) {
      var active = !!name && btn.getAttribute('data-screen-name') === name;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }

  window.__syncDock = syncDock;

  function wrapShowScreen() {
    if (!window.showScreen || window.showScreen.__wrapped) return;
    var original = window.showScreen;
    window.showScreen = function (path, options) {
      var opts = options || {};
      var targetName = screenNameForPath(path);
      if (!opts.fromHistory) {
        var samePath = path === window.__currentScreenPath;
        var sameScreen = !!targetName && targetName === window.__ACTIVE_SCREEN__;
        if (samePath || sameScreen) {
          syncDock(window.location.pathname);
          return;
        }
      }
      if (targetName) window.__ACTIVE_SCREEN__ = targetName;
      var r = original.call(this, path, opts);
      syncDock(opts.skipPush ? window.location.pathname : path);
      return r;
    };
    window.showScreen.__wrapped = true;
  }

  window.uiButtonSetProcessing = function (btn, mode) {
    if (!btn) return;
    var m = mode || btn.dataset.processing || 'r-full';
    if (m === 'ring_add' || m === 'r-add') m = 'r-add';
    else if (m === 'replace' || m === 'r-full' || m === 'none') m = 'r-full';
    btn.dataset.processingState = m;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    var label = btn.querySelector('.ui-btn-label');
    if (!btn.dataset.label && label) btn.dataset.label = label.textContent || '';
    // remove existing spinner
    var old = btn.querySelector('.ui-btn-spinner');
    if (old) old.remove();
    var sp = document.createElement('span');
    sp.className = 'ui-btn-spinner';
    sp.setAttribute('aria-hidden', 'true');
    if (m === 'r-add') {
      if (label) label.classList.remove('ui-btn-label-hidden');
      btn.insertBefore(sp, label || null);
    } else {
      // replace: спиннер по центру, текст скрыт (но остаётся для скринридера)
      if (label) label.classList.add('ui-btn-label-hidden');
      btn.insertBefore(sp, label || null);
    }
  };

  window.uiButtonClearProcessing = function (btn) {
    if (!btn) return;
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.dataset.processingState = '';
    var sp = btn.querySelector('.ui-btn-spinner');
    if (sp) sp.remove();
    var label = btn.querySelector('.ui-btn-label');
    if (label) {
      label.classList.remove('ui-btn-label-hidden');
      if (btn.dataset.label) label.textContent = btn.dataset.label;
    }
  };

  function applyPtrDisabled() {
    var s = window.__ENGINE_SETTINGS__ || {};
    var custom = !!s.ptr_custom_enabled;
    // When custom PTR is enabled, block native browser pull-to-refresh.
    // When custom is disabled, allow native pull-to-refresh.
    var blockNative = custom;
    var on = blockNative;
    if (document.body) document.body.dataset.ptrDisabled = on ? 'on' : 'off';
    document.documentElement.style.overscrollBehaviorY = on ? 'contain' : '';
    if (document.body) document.body.style.overscrollBehaviorY = on ? 'contain' : '';
  }

  function triggerHaptic(el, fallback) {
    if (!el || !el.getAttribute) return;
    var h = el.getAttribute('data-haptic');
    if (h === 'off' || h === 'none' || h === 'false') return;
    window.uiHaptic(h || fallback);
  }

  window.uiHaptic = function (type) {
    try {
      var s = window.__ENGINE_SETTINGS__ || {};
      if (!s.haptics_enabled) return;
      var key = 'haptics_' + type;
      if (Object.prototype.hasOwnProperty.call(s, key) && !s[key]) return;
      // Inside Telegram the Haptic Feedback API is the engine; in a browser
      // the Vibration API (navigator.vibrate) is used.
      var tg = (window.Telegram && window.Telegram.HapticFeedback) || null;
      if (tg) {
        var map = { nav: 'selectionChanged', btn: 'impactOccurred', success: 'notificationOccurred', error: 'impactOccurred' };
        var method = map[type] || 'impactOccurred';
        if (typeof tg[method] === 'function') {
          tg[method]();
          return;
        }
      }
      if (!navigator.vibrate) return;
      var patterns = { nav: 8, btn: 10, success: [10, 30, 10], error: [20, 40, 20] };
      navigator.vibrate(patterns[type] || 10);
    } catch (e) {}
  };

  window.__saveEngineSettings = async function (btn) {
    var root = document.getElementById('settings-panel');
    if (!root) return;
    var payload = {};
    root.querySelectorAll('select[name], textarea[name], input[name]:not([type="checkbox"]):not([type="radio"]):not([type="file"])').forEach(function (el) {
      payload[el.name] = el.value;
    });
    root.querySelectorAll('input[type="checkbox"][name]').forEach(function (el) {
      payload[el.name] = !!el.checked;
    });

    if (btn) window.uiButtonSetProcessing(btn, 'r-full');
    try {
      var res = await fetch('/api/engine/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.__CSRF_TOKEN__ || '' },
        body: JSON.stringify(payload)
      });
      var data = await res.json().catch(function () { return null; });
      if (!res.ok) throw new Error((data && data.error) || 'Не удалось сохранить настройки.');
      data = data || {};
      var s = (data && data.settings) || payload;
      window.__ENGINE_SETTINGS__ = Object.assign({}, window.__ENGINE_SETTINGS__ || {}, s);
      if (window.PanelCache) {
        window.PanelCache.delete('/panels/settings');
      }
      applyPtrDisabled();
      window.uiHaptic('success');
      if (data.theme_changed) {
        // Новая тема меняет и CSS, и Jinja-макросы: перерисовываем страницу целиком.
        window.location.reload();
        return;
      }
      window.uiToast({ category: 'success', title: 'Сохранено', description: 'Настройки движка обновлены.', toasterId: 'toaster' });
      var form = document.getElementById('settings-form');
      if (form && form.__resetMainButtonSnapshot) form.__resetMainButtonSnapshot();
    } catch (e) {
      window.uiHaptic('error');
      window.uiToast({ category: 'error', title: 'Ошибка', description: (e && e.message) || 'Не удалось сохранить настройки.', toasterId: 'toaster' });
    } finally {
      if (btn) window.uiButtonClearProcessing(btn);
    }
  };

  function snapshotForm(form) {
    var data = {};
    if (!form) return data;
    form.querySelectorAll('select[name], textarea[name], input[name]:not([type="checkbox"]):not([type="radio"]):not([type="file"])').forEach(function (el) { data[el.name] = el.value; });
    form.querySelectorAll('input[type="checkbox"][name]').forEach(function (el) { data[el.name] = !!el.checked; });
    form.querySelectorAll('input[type="radio"][name]:checked').forEach(function (el) { data[el.name] = el.value; });
    return data;
  }

  function formsEqual(a, b) {
    var keys = Object.keys(Object.assign({}, a, b));
    for (var i = 0; i < keys.length; i++) {
      if (a[keys[i]] !== b[keys[i]]) return false;
    }
    return true;
  }

  window.uiInitMainButtons = function (root) {
    var scope = root || document;
    scope.querySelectorAll('[data-main-button-wrap]').forEach(function (wrap) {
      if (wrap.__bound) return;
      wrap.__bound = true;
      var isStatic = wrap.dataset.static === 'true';
      var formId = wrap.dataset.formId;
      if (isStatic) { wrap.classList.add('is-visible'); return; }
      if (!formId) return;
      var form = document.getElementById(formId);
      if (!form) return;
      var initial = snapshotForm(form);
      function check() {
        var changed = !formsEqual(initial, snapshotForm(form));
        wrap.classList.toggle('is-visible', changed);
      }
      form.addEventListener('input', check);
      form.addEventListener('change', check);
      // allow external reset/update
      form.__resetMainButtonSnapshot = function () { initial = snapshotForm(form); check(); };
      check();
    });
  };

  function initSplashPreview(root) {
    var scope = root || document;
    var panel = scope.querySelector ? scope.querySelector('#settings-panel') : null;
    if (!panel && scope.id === 'settings-panel') panel = scope;
    if (!panel || panel.__splashBound) return;
    panel.__splashBound = true;
    var nameInput = panel.querySelector('[name="pwa_app_name"]');
    var modeSelect = panel.querySelector('[name="pwa_splash_mode"]');
    var fileHidden = panel.querySelector('#pwa-splash-file-value');
    var fileInput = panel.querySelector('#pwa-splash-file-input');
    var clearBtn = panel.querySelector('#pwa-splash-clear');
    var previewName = panel.querySelector('#pwa-splash-preview-name');
    var previewImg = panel.querySelector('#pwa-splash-preview-img');
    var previewIcon = panel.querySelector('#pwa-splash-preview-icon');
    var previewStage = panel.querySelector('#pwa-splash-stage');
    var previewOff = panel.querySelector('#pwa-splash-preview-off');
    var enabledSwitch = panel.querySelector('[name="pwa_show_launch_icon"]');

    function update() {
      var name = (nameInput && nameInput.value.trim()) || 'Приложение';
      var mode = modeSelect ? modeSelect.value : 'icon';
      var file = fileHidden ? fileHidden.value : '';
      var enabled = !enabledSwitch || enabledSwitch.checked;
      if (previewName) { previewName.hidden = !enabled; previewName.textContent = name; }
      if (previewOff) previewOff.hidden = enabled;
      if (previewStage) previewStage.hidden = !enabled;
      var useImage = mode === 'image' && !!file;
      if (previewImg) {
        previewImg.hidden = !useImage || !enabled;
        if (useImage) previewImg.src = file;
      }
      if (previewIcon) previewIcon.hidden = useImage || !enabled;
      if (clearBtn) clearBtn.hidden = !file;
    }

    panel.addEventListener('input', update);
    panel.addEventListener('change', function (e) {
      if (e.target === fileInput) return;
      update();
    });

    if (fileInput) fileInput.addEventListener('change', async function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      fileInput.disabled = true;
      try {
        var fd = new FormData();
        fd.append('file', f);
        var res = await fetch(panel.dataset.uploadUrl || '/api/engine/pwa/splash', { method: 'POST', body: fd, headers: { 'X-CSRF-Token': window.__CSRF_TOKEN__ || '' } });
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok || !data.ok) throw new Error(data.error || 'Не удалось загрузить файл');
        if (fileHidden) fileHidden.value = data.url;
        if (modeSelect) { modeSelect.value = 'image'; modeSelect.dispatchEvent(new Event('change', { bubbles: true })); }
        update();
        if (window.uiToast) window.uiToast({ category: 'success', title: 'Файл загружен', description: 'Нажмите «Сохранить», чтобы применить заставку.' });
      } catch (err) {
        if (window.uiToast) window.uiToast({ category: 'error', title: 'Ошибка', description: String(err.message || err) });
      } finally {
        fileInput.disabled = false;
      }
    });

    if (clearBtn) clearBtn.addEventListener('click', function () {
      if (fileHidden) fileHidden.value = '';
      if (fileInput) fileInput.value = '';
      update();
    });

    update();
  }
  window.uiInitSplashPreview = initSplashPreview;

  function initCustomPTR() {
    var startY = 0;
    var pulling = false;
    var triggered = false;
    var threshold = 72;

    function enabled() {
      var s = window.__ENGINE_SETTINGS__ || {};
      return !!s.ptr_custom_enabled;
    }
    function ptrEl() { return document.getElementById('app-ptr'); }
    function setVisible(v, loading) {
      var el = ptrEl();
      if (!el) return;
      el.classList.toggle('is-visible', !!v);
      var inner = el.querySelector('.ui-ptr');
      if (inner) inner.classList.toggle('is-loading', !!loading);
      var label = el.querySelector('.ui-ptr-label');
      if (label) label.textContent = loading ? (label.dataset.loadingLabel || label.textContent) : (label.dataset.label || label.textContent);
    }

    function panelOpen() { return !!document.querySelector('dialog.sheet[open]'); }

    window.addEventListener('touchstart', function (e) {
      if (!enabled() || panelOpen()) return;
      if (window.scrollY > 0) return;
      if (!e.touches || e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      pulling = true;
      triggered = false;
    }, { passive: true });

    window.addEventListener('touchmove', function (e) {
      if (!pulling || !enabled() || panelOpen()) { pulling = false; return; }
      var dy = e.touches[0].clientY - startY;
      if (dy > 10 && window.scrollY <= 0) {
        setVisible(true, false);
        if (dy > threshold) triggered = true;
      }
    }, { passive: true });

    window.addEventListener('touchend', function () {
      if (!pulling) return;
      if (panelOpen()) { pulling = false; triggered = false; return; }
      pulling = false;
      if (triggered && enabled()) {
        setVisible(true, true);
        // refresh current screen
        var path = window.__currentScreenPath || window.location.pathname;
        if (window.ScreenCache) window.ScreenCache.delete(path);
        if (window.showScreen) window.showScreen(path);
        setTimeout(function () { setVisible(false, false); }, 500);
      } else {
        setVisible(false, false);
      }
      triggered = false;
    }, { passive: true });
  }

  function readViewport() {
    var w = window.innerWidth || document.documentElement.clientWidth || 0;
    var h = window.innerHeight || document.documentElement.clientHeight || 0;
    var bp = 1024;
    try { bp = (window.__ENGINE_SETTINGS__ && window.__ENGINE_SETTINGS__.desktop_breakpoint) || bp; } catch (e) {}
    var mode = w >= bp ? 'desktop' : (w >= 768 ? 'tablet' : 'mobile');
    document.documentElement.dataset.viewport = mode;
    document.documentElement.dataset.viewportWidth = String(w);
    document.documentElement.dataset.viewportHeight = String(h);
    document.documentElement.classList.toggle('is-desktop', mode === 'desktop');
    document.documentElement.classList.toggle('is-mobile', mode !== 'desktop');
    // transform header: toggle desktop mode class
    document.querySelectorAll('.ui-topbar').forEach(function (el) {
      el.classList.toggle('ui-topbar--desktop', mode === 'desktop');
    });
    // transform dock/sidebar visibility is handled by CSS; here we sync state
    if (window.dispatchEvent) {
      try { window.dispatchEvent(new CustomEvent('ui:viewport-change', { detail: { mode: mode, width: w, height: h } })); } catch (e) {}
    }
    return mode;
  }
  window.uiViewport = readViewport;
  window.uiIsDesktop = function () { return document.documentElement.dataset.viewport === 'desktop'; };
  var viewportTimer = null;
  window.addEventListener('resize', function () {
    if (viewportTimer) clearTimeout(viewportTimer);
    viewportTimer = setTimeout(readViewport, 120);
  });

  document.addEventListener('DOMContentLoaded', function () {
    readViewport();
    wrapShowScreen();
    syncDock(window.location.pathname);
    initScrollHide();
    document.querySelectorAll('dialog.sheet').forEach(attachSheetGestures);
    applyPtrDisabled();
    initCustomPTR();
    initSplashPreview(document);
    window.uiInitMainButtons(document);

    // Tabs: клик по вкладке показывает её панель и обновляет aria/tabindex.
    document.addEventListener('click', function (e) {
      var tab = e.target.closest('[role="tab"]');
      if (!tab) return;
      var panelId = tab.getAttribute('aria-controls');
      document.querySelectorAll('[role="tab"]').forEach(function (t) {
        t.setAttribute('aria-selected', 'false');
        t.setAttribute('aria-pressed', 'false');
        t.setAttribute('tabindex', '-1');
      });
      tab.setAttribute('aria-selected', 'true');
      tab.setAttribute('aria-pressed', 'true');
      tab.setAttribute('tabindex', '0');
      document.querySelectorAll('[role="tabpanel"]').forEach(function (p) {
        p.hidden = (p.id !== panelId);
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var tab = document.activeElement;
      if (!tab || !tab.closest || !tab.closest('[role="tab"]')) return;
      var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
      var idx = tabs.indexOf(tab);
      if (idx === -1) return;
      var next = e.key === 'ArrowRight' ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
      tabs[next].click();
    });

    document.addEventListener('click', function (e) {
      var nav = e.target.closest('.ui-dock-item');
      if (nav) { triggerHaptic(nav, 'nav'); return; }
      var btn = e.target.closest('button, [role="button"]');
      if (btn) triggerHaptic(btn, 'btn');
    }, { passive: true });

    document.addEventListener('change', function (e) {
      var el = e.target;
      if (!el || !el.matches) return;
      if (el.matches('select, input[role="switch"], input[type="checkbox"], input[type="radio"]')) triggerHaptic(el, 'btn');
    }, { passive: true });

    // observe dynamic panel/screen content
    var obs = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes.forEach(function (node) {
          if (node && node.nodeType === 1) {
            window.uiInitMainButtons(node);
            initSplashPreview(node);
          }
        });
      });
    });
    obs.observe(document.body, { childList: true, subtree: true });
  });
  window.addEventListener('popstate', function () {
    var path = window.location.pathname;
    var target = path;
    if (path === '/') {
      var first = document.querySelector('.ui-dock-item[data-screen-url]');
      if (first) {
        target = first.getAttribute('data-screen-url');
        window.__ACTIVE_SCREEN__ = first.getAttribute('data-screen-name');
      }
    }
    if (window.showScreen && target !== window.__currentScreenPath) {
      window.showScreen(target, { skipPush: true, fromHistory: true });
    }
    syncDock(path);
  });
})();
