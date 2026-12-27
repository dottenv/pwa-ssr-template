window.ScreenCache = new Map();
window.PanelCache = new Map();
window.__currentScreenPath = window.location.pathname;

async function prefetchPath(path) {
  if (window.ScreenCache.has(path) || window.PanelCache.has(path)) return;
  try {
    const res = await fetch(path, { headers: { 'HX-Request': 'true' } });
    if (!res.ok || res.redirected) return;
    const html = await res.text();
    if (path.includes('/panels/')) {
      window.PanelCache.set(path, html);
    } else {
      window.ScreenCache.set(path, html);
    }
  } catch (e) {
    console.warn('Prefetch failed', path, e);
  }
}

window.prefetchAll = async function (paths) {
  await Promise.all((paths || []).map(p => prefetchPath(p)));
};

window.showScreen = function (path, options) {
  const opts = options || {};
  window.__currentScreenPath = path;
  const html = window.ScreenCache.get(path);
  const container = document.getElementById('main-content');
  if (!container) return;

  if (!html) {
    // Состояние загрузки: скелетоны (без спиннера).
    container.innerHTML = '<div class="space-y-3 p-6" role="status" aria-label="Загрузка">' +
      '<div class="animate-pulse bg-muted rounded-xl h-4 w-3/4"></div>' +
      '<div class="animate-pulse bg-muted rounded-xl h-4 w-1/2"></div>' +
      '<div class="animate-pulse bg-muted rounded-xl h-24 w-full"></div>' +
      '</div>';
    fetch(path, { headers: { 'HX-Request': 'true' } })
      .then(res => {
        if (res.redirected) { window.location.href = res.url; return null; }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(fresh => {
        if (!fresh) return;
        window.ScreenCache.set(path, fresh);
        if (window.__currentScreenPath !== path) return;
        applyHtml(container, fresh, path, opts);
      })
      .catch(() => {
        if (window.__currentScreenPath !== path) return;
        container.innerHTML = '<div class="p-6 text-sm text-muted-foreground">Не удалось загрузить экран. <button class="btn btn-outline" onclick="window.showScreen(\'' + path.replace(/'/g, "\\'") + '\')">Повторить</button></div>';
      });
    return;
  }
  applyHtml(container, html, path, opts);
};

function motionEnabled() {
  return document.body && document.body.dataset.motion !== 'off';
}

function pageTransitionEnabled() {
  if (!motionEnabled()) return false;
  const t = document.body.dataset.pageTransition || 'fade';
  return t !== 'none';
}

function applyHtml(container, html, path, options) {
  const opts = options || {};
  if (window.__currentScreenPath !== path) return;
  container.innerHTML = html;
  if (window.htmx) window.htmx.process(container);
  if (!opts.skipPush) history.pushState(null, '', path);
  if (window.Alpine) Alpine.initTree(container);

  if (document.body.dataset.loaded === 'true' && pageTransitionEnabled()) {
    container.classList.remove('page-enter');
    void container.offsetWidth;
    container.classList.add('page-enter');
  }

  setTimeout(() => {
    if (window.__currentScreenPath !== path) return;
    if (container.querySelector(':focus')) return;
    fetch(path, { headers: { 'HX-Request': 'true', 'X-Refresh': 'true' } })
      .then(res => res.ok ? res.text() : null)
      .then(fresh => {
        if (!fresh) return;
        if (window.__currentScreenPath !== path) return;
        if (fresh.trim() !== container.innerHTML.trim()) {
          window.ScreenCache.set(path, fresh);
          container.innerHTML = fresh;
          if (window.htmx) window.htmx.process(container);
          if (window.Alpine) Alpine.initTree(container);
        }
      })
      .catch(() => {});
  }, 400);
}

window.showPanel = function (path, targetId) {
  const container = document.getElementById(targetId);
  if (!container) return;
  container.dataset.panelPath = path;

  const cached = window.PanelCache.get(path);
  if (cached) {
    container.innerHTML = cached;
    if (window.htmx) window.htmx.process(container);
    if (window.Alpine) Alpine.initTree(container);
    refreshPanel(path, container, cached);
    return;
  }

  container.innerHTML = `
    <div class="space-y-3">
      <div class="animate-pulse bg-muted rounded-xl h-4 w-3/4"></div>
      <div class="animate-pulse bg-muted rounded-xl h-4 w-1/2"></div>
      <div class="animate-pulse bg-muted rounded-xl h-24 w-full"></div>
    </div>
  `;

  fetch(path, { headers: { 'HX-Request': 'true' } })
    .then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    })
    .then(html => {
      if (!html) { showPanelError(container, path); return; }
      if (container.dataset.panelPath !== path) return;
      window.PanelCache.set(path, html);
      container.innerHTML = html;
      if (window.htmx) window.htmx.process(container);
      if (window.Alpine) Alpine.initTree(container);
    })
    .catch(() => {
      if (container.dataset.panelPath !== path) return;
      showPanelError(container, path);
    });
};

function showPanelError(container, path) {
  container.innerHTML = '<div class="p-4 text-sm text-muted-foreground">' +
    '<p class="mb-3">Не удалось загрузить панель.</p>' +
    '<button class="btn btn-outline" id="panel-retry-btn">Повторить</button>' +
    '</div>';
  const btn = container.querySelector('#panel-retry-btn');
  if (btn) btn.addEventListener('click', function () { window.showPanel(path, container.id); });
}

function refreshPanel(path, container, cached) {
  fetch(path, { headers: { 'HX-Request': 'true', 'X-Refresh': 'true' } })
    .then(res => res.ok ? res.text() : null)
    .then(fresh => {
      if (!fresh) return;
      if (container.dataset.panelPath !== path) return;
      if (fresh.trim() !== cached.trim()) {
        window.PanelCache.set(path, fresh);
        container.innerHTML = fresh;
        if (window.htmx) window.htmx.process(container);
        if (window.Alpine) Alpine.initTree(container);
      }
    })
    .catch(() => {});
}

function reloadStylesheets() {
  const v = Date.now();
  document.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
    const href = link.getAttribute('href');
    if (!href) return;
    const url = new URL(href, window.location.origin);
    url.searchParams.set('v', String(v));
    link.setAttribute('href', url.pathname + url.search);
  });
}

function reloadCurrentView() {
  window.ScreenCache.clear();
  window.PanelCache.clear();
  reloadStylesheets();

  const path = window.location.pathname;
  window.__currentScreenPath = path;
  const container = document.getElementById('main-content');
  if (container) {
    fetch(path, { headers: { 'HX-Request': 'true' }, cache: 'no-store' })
      .then(r => r.ok ? r.text() : null)
      .then(html => {
        if (!html) return;
        if (window.__currentScreenPath !== path) return;
        container.innerHTML = html;
        if (window.htmx) window.htmx.process(container);
        if (window.Alpine) Alpine.initTree(container);
      })
      .catch(() => {});
  }

  document.querySelectorAll('[data-panel-path]').forEach(panel => {
    const panelPath = panel.dataset.panelPath;
    if (!panelPath) return;
    const dialog = panel.closest('dialog.sheet');
    if (dialog && !dialog.open) return;
    fetch(panelPath, { headers: { 'HX-Request': 'true' }, cache: 'no-store' })
      .then(r => r.ok ? r.text() : null)
      .then(html => {
        if (!html) return;
        if (panel.dataset.panelPath !== panelPath) return;
        panel.innerHTML = html;
        if (window.htmx) window.htmx.process(panel);
        if (window.Alpine) Alpine.initTree(panel);
      })
      .catch(() => {});
  });
}

window.__devReload = function (versionUrl, interval) {
  let last = null;
  async function poll() {
    try {
      const res = await fetch(versionUrl, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (last === null) { last = data.version; return; }
      if (data.version !== last) {
        last = data.version;
        window.location.reload();
      }
    } catch (e) {
      // ignore
    }
  }
  setInterval(poll, interval || 1000);
  poll();
};
