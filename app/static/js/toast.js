/* Basecoat toast/toaster behavior (stack, hover expand, timers, swipe, close). */
(function () {
  const STACK_GAP = 12;
  const STACK_VISIBLE = 3;
  const ICONS = {
    success: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>',
    error: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>',
    info: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m12 16 0-4"/><path d="m12 8 0 .01"/></svg>',
    warning: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
    loading: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>'
  };
  const CLOSE_ICON = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function createToastEl(config) {
    const category = config.category || 'info';
    const duration = config.duration;
    const iconHtml = config.icon || ICONS[category] || '';
    const titleHtml = config.title ? '<h2>' + escapeHtml(config.title) + '</h2>' : '';
    const descHtml = config.description ? '<p>' + escapeHtml(config.description) + '</p>' : '';
    const action = config.action;
    const cancel = config.cancel;
    const actionHtml = action
      ? (action.href
        ? '<a href="' + escapeHtml(action.href) + '" class="btn" data-variant="outline" data-size="sm" data-toast-action>' + escapeHtml(action.label) + '</a>'
        : '<button type="button" class="btn" data-variant="outline" data-size="sm" data-toast-action' + (action.onclick ? ' onclick="' + escapeHtml(action.onclick) + '"' : '') + '>' + escapeHtml(action.label) + '</button>')
      : '';
    const cancelHtml = cancel
      ? (cancel.href
        ? '<a href="' + escapeHtml(cancel.href) + '" class="btn" data-variant="outline" data-size="sm" data-toast-cancel>' + escapeHtml(cancel.label) + '</a>'
        : '<button type="button" class="btn" data-variant="outline" data-size="sm" data-toast-cancel' + (cancel.onclick ? ' onclick="' + escapeHtml(cancel.onclick) + '"' : '') + '>' + escapeHtml(cancel.label) + '</button>')
      : '';
    const closeButton = config.closeButton !== false;
    const closeHtml = closeButton
      ? '<button type="button" class="btn" data-variant="ghost" data-size="icon-sm" aria-label="Закрыть">' + CLOSE_ICON + '</button>'
      : '';
    const footerHtml = actionHtml || cancelHtml || closeHtml
      ? '<footer>' + actionHtml + cancelHtml + closeHtml + '</footer>' : '';
    const li = document.createElement('li');
    li.className = 'toast';
    if (category) li.setAttribute('data-category', category);
    if (duration !== undefined) li.setAttribute('data-duration', String(duration));
    li.innerHTML =
      '<div class="toast-content" role="' + (category === 'error' ? 'alert' : 'status') + '" aria-atomic="true">' +
        iconHtml +
        '<section>' + titleHtml + descHtml + '</section>' +
        footerHtml +
      '</div>';
    return li;
  }

  function initToaster(toaster) {
    if (!toaster || toaster.__toastInit) return;
    toaster.__toastInit = true;

    const state = new WeakMap();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateStack) : null;
    let isPaused = false;
    let focusBeforeToasts = null;
    let swipe = null;

    function showPopover() {
      if (typeof toaster.showPopover === 'function') {
        try { if (!toaster.matches(':popover-open')) toaster.showPopover(); } catch (e) {}
      }
    }
    function hidePopoverIfEmpty() {
      if (toaster.querySelector('.toast')) return;
      if (typeof toaster.hidePopover === 'function') {
        try { if (toaster.matches(':popover-open')) toaster.hidePopover(); } catch (e) {}
      }
    }

    function updateStack() {
      const elements = Array.from(toaster.querySelectorAll('.toast:not([aria-hidden="true"])')).reverse();
      const isTop = toaster.getAttribute('data-position') === 'top';
      const expanded = toaster.matches(':hover, :focus-within, :has([data-toast-swiping])');
      if (isTop) {
        elements.forEach(function (element) {
          const content = element.querySelector('.toast-content') || element;
          content.inert = false;
          element.removeAttribute('data-toast-stack-overflow');
        });
        return;
      }
      let offset = 0;
      const entries = elements.map(function (element) {
        const content = element.querySelector('.toast-content') || element;
        const styles = getComputedStyle(element);
        const height = content.offsetHeight + parseFloat(styles.borderTopWidth || 0) + parseFloat(styles.borderBottomWidth || 0);
        return { element: element, content: content, height: height };
      });
      entries.forEach(function (entry, index) {
        const element = entry.element;
        const content = entry.content;
        element.style.setProperty('--toast-offset', offset + 'px');
        element.style.setProperty('--toast-index', String(index));
        element.style.setProperty('--toast-height', entry.height + 'px');
        element.style.setProperty('--toast-front-height', entries[0].height + 'px');
        element.toggleAttribute('data-toast-stack-overflow', index >= STACK_VISIBLE);
        const hidden = index >= STACK_VISIBLE || (!expanded && index > 0);
        if (hidden && content.contains(document.activeElement)) {
          const target = entries[0].content.querySelector('button:not(:disabled), a[href]') ||
            (focusBeforeToasts && focusBeforeToasts.isConnected ? focusBeforeToasts : toaster);
          if (target === toaster && !toaster.hasAttribute('tabindex')) toaster.tabIndex = -1;
          target.focus({ preventScroll: true });
        }
        content.inert = hidden;
        offset += entry.height + STACK_GAP;
      });
    }

    function resetTimeout(element) {
      const st = state.get(element);
      if (!st) return;
      clearTimeout(st.timeoutId);
      const duration = parseInt(element.dataset.duration, 10);
      st.remainingTime = Number.isNaN(duration) || duration === 0
        ? (element.dataset.category === 'loading' ? -1 : element.dataset.category === 'error' ? 5000 : 3000)
        : duration;
      st.timeoutId = null;
      if (st.remainingTime !== -1 && (!isPaused || !toaster.contains(element))) {
        st.startTime = Date.now();
        st.timeoutId = setTimeout(function () { closeToast(element); }, st.remainingTime);
      }
    }

    function pauseAll() {
      if (isPaused) return;
      isPaused = true;
      updateStack();
      toaster.querySelectorAll('.toast:not([aria-hidden="true"])').forEach(function (element) {
        const st = state.get(element);
        if (!st) return;
        if (st.timeoutId) {
          clearTimeout(st.timeoutId);
          st.timeoutId = null;
          st.remainingTime = Math.max(0, st.remainingTime - (Date.now() - st.startTime));
        }
      });
    }

    function resumeAll() {
      if (!isPaused) return;
      isPaused = false;
      updateStack();
      toaster.querySelectorAll('.toast:not([aria-hidden="true"])').forEach(function (element) {
        const st = state.get(element);
        if (!st) return;
        if (st.remainingTime !== -1 && !st.timeoutId) {
          if (st.remainingTime > 0) {
            st.startTime = Date.now();
            st.timeoutId = setTimeout(function () { closeToast(element); }, st.remainingTime);
          } else {
            closeToast(element);
          }
        }
      });
    }

    function syncPause() {
      if (swipe || toaster.matches(':hover, :focus-within')) pauseAll();
      else resumeAll();
    }

    function closeToast(element) {
      if (!element || !state.has(element)) return;
      const st = state.get(element);
      clearTimeout(st.timeoutId);
      state.delete(element);
      if (observer) observer.unobserve(element.querySelector('.toast-content') || element);
      if (element.contains(document.activeElement)) {
        const remaining = Array.from(toaster.querySelectorAll('.toast:not([aria-hidden="true"])')).filter(function (t) { return t !== element; });
        const nextControl = remaining.length ? remaining[remaining.length - 1].querySelector('button:not(:disabled), a[href]') : null;
        const keyboard = document.activeElement.matches(':focus-visible');
        const focusTarget = (keyboard && nextControl) || (focusBeforeToasts && focusBeforeToasts.isConnected ? focusBeforeToasts : null);
        if (!focusTarget) { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
        else {
          focusTarget.focus({ preventScroll: true });
          if (element.contains(document.activeElement)) {
            toaster.tabIndex = -1;
            toaster.focus({ preventScroll: true });
          }
        }
      }
      if (toaster.matches(':hover, :focus-within, :has([data-toast-swiping])')) element.setAttribute('data-toast-expanded', '');
      element.setAttribute('aria-hidden', 'true');
      element.inert = true;
      updateStack();
      const remove = function () {
        if (!element.isConnected) return;
        element.remove();
        updateStack();
        hidePopoverIfEmpty();
      };
      requestAnimationFrame(function () {
        const animations = element.getAnimations ? element.getAnimations() : [];
        if (!animations.length) { remove(); return; }
        Promise.allSettled(animations.map(function (a) { return a.finished; })).then(remove);
      });
    }

    function initToast(element) {
      if (element.dataset.toastInitialized) return;
      state.set(element, { remainingTime: -1, timeoutId: null, startTime: null });
      resetTimeout(element);
      if (observer) observer.observe(element.querySelector('.toast-content') || element);
      element.close = function () { closeToast(element); };
      element.dataset.toastInitialized = 'true';
      element.dataset.basecoatComponent = 'toast';
      updateStack();
    }

    const listeners = new AbortController();
    const signal = listeners.signal;

    toaster.addEventListener('mouseenter', syncPause, { signal: signal });
    toaster.addEventListener('mouseleave', syncPause, { signal: signal });
    toaster.addEventListener('focusin', function (event) {
      if (event.relatedTarget instanceof HTMLElement && event.relatedTarget !== document.body && !toaster.contains(event.relatedTarget)) {
        focusBeforeToasts = event.relatedTarget;
      }
      syncPause();
    }, { signal: signal });
    toaster.addEventListener('focusout', function (event) {
      if (!toaster.contains(event.relatedTarget)) syncPause();
    }, { signal: signal });
    toaster.addEventListener('click', function (event) {
      const control = event.target.closest('.toast footer a, .toast footer button');
      if (control) closeToast(control.closest('.toast'));
    }, { signal: signal });

    toaster.addEventListener('pointerdown', function (event) {
      if (!event.isPrimary || event.button !== 0 || event.target.closest('a, button, input, textarea, select, [contenteditable]')) return;
      const element = event.target.closest('.toast:not([aria-hidden="true"])');
      if (!element) return;
      const rtl = getComputedStyle(toaster).direction === 'rtl';
      const sign = (rtl ? -1 : 1) * (toaster.dataset.align === 'start' ? -1 : 1);
      swipe = { element: element, id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, distance: 0, sign: sign };
      try { element.setPointerCapture(event.pointerId); } catch (e) {}
      syncPause();
    }, { signal: signal });
    toaster.addEventListener('pointermove', function (event) {
      if (!swipe || event.pointerId !== swipe.id) return;
      const x = (event.clientX - swipe.x) * swipe.sign;
      const y = event.clientY - swipe.y;
      if (!swipe.axis) {
        if (Math.max(x, y) < 8) return;
        swipe.axis = x > y ? 'x' : 'y';
        swipe.element.dataset.toastSwiping = '';
        updateStack();
      }
      swipe.distance = Math.max(0, swipe.axis === 'x' ? x : y);
      swipe.element.style.setProperty('--toast-swipe-' + swipe.axis, swipe.distance * (swipe.axis === 'x' ? swipe.sign : 1) + 'px');
    }, { signal: signal });
    function handlePointerEnd(event) {
      if (!swipe || event.pointerId !== swipe.id) return;
      const s = swipe;
      const dismiss = event.type !== 'pointercancel' && (s.distance > 40 || (s.distance > 10 && s.distance / Math.max(1, event.timeStamp - s.time) > 0.5));
      delete s.element.dataset.toastSwiping;
      if (dismiss) {
        s.element.dataset.toastSwipe = s.axis || 'y';
        s.element.style.setProperty('--toast-swipe-end', s.sign * 150 + '%');
        closeToast(s.element);
      } else {
        s.element.style.removeProperty('--toast-swipe-x');
        s.element.style.removeProperty('--toast-swipe-y');
      }
      try { if (s.element.hasPointerCapture(event.pointerId)) s.element.releasePointerCapture(event.pointerId); } catch (e) {}
      swipe = null;
      syncPause();
      updateStack();
    }
    toaster.addEventListener('pointerup', handlePointerEnd, { signal: signal });
    toaster.addEventListener('pointercancel', handlePointerEnd, { signal: signal });
    window.addEventListener('pointerup', handlePointerEnd, { signal: signal });
    window.addEventListener('pointercancel', handlePointerEnd, { signal: signal });

    toaster.toast = function (config) {
      const el = createToastEl(config || {});
      toaster.appendChild(el);
      initToast(el);
      showPopover();
      return el;
    };
    toaster.closeAll = function () {
      toaster.querySelectorAll('.toast:not([aria-hidden="true"])').forEach(closeToast);
    };

    toaster.querySelectorAll('.toast').forEach(initToast);
    updateStack();
  }

  function initAll() {
    document.querySelectorAll('ol.toaster, #toaster').forEach(initToaster);
    document.querySelectorAll('.toast').forEach(function (el) {
      const host = el.closest('.toaster');
      if (host) initToaster(host);
    });
    document.querySelectorAll('ol.toaster, #toaster').forEach(updatePopover);
  }

  function updatePopover(toaster) {
    if (toaster.querySelector('.toast')) {
      if (typeof toaster.showPopover === 'function') {
        try { if (!toaster.matches(':popover-open')) toaster.showPopover(); } catch (e) {}
      }
    }
  }

  window.uiToast = function (opts) {
    opts = opts || {};
    const toaster = document.getElementById(opts.toasterId || 'toaster');
    if (!toaster) return null;
    if (!toaster.__toastInit) initToaster(toaster);
    const config = {
      category: opts.category || 'info',
      title: opts.title || '',
      description: opts.description || '',
      duration: opts.duration,
      action: opts.action,
      cancel: opts.cancel,
      icon: opts.icon,
      closeButton: opts.closeButton !== undefined ? opts.closeButton : toaster.getAttribute('data-position') !== 'top'
    };
    if (typeof toaster.toast === 'function') return toaster.toast(config);
    return null;
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
})();
