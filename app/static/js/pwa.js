(function () {
  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    window.pwaInstallAvailable = true;
    document.dispatchEvent(new CustomEvent('pwa:install-available'));
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    window.pwaInstallAvailable = false;
    document.dispatchEvent(new CustomEvent('pwa:installed'));
  });

  window.pwaInstall = async function () {
    if (!deferredPrompt) return false;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    window.pwaInstallAvailable = false;
    return choice && choice.outcome === 'accepted';
  };

  function showUpdate(message) {
    const el = document.getElementById('app-update-prompt');
    if (!el) return;
    if (message) {
      const text = el.querySelector('.ui-update-prompt-text');
      if (text) text.textContent = message;
    }
    el.hidden = false;
  }
  window.__showAppUpdate = showUpdate;

  // Полное обновление: снимаем Service Worker, чистим все кеши, перезагружаем без кеша.
  window.__applyAppUpdate = async function (btn) {
    if (btn) {
      if (window.uiButtonSetProcessing) {
        // "r-add": спиннер + текст, как и было у кнопки «Обновить».
        window.uiButtonSetProcessing(btn, 'r-add');
      } else {
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        const label = btn.querySelector('.ui-btn-label');
        const sp = document.createElement('span');
        sp.className = 'ui-btn-spinner';
        sp.setAttribute('aria-hidden', 'true');
        btn.insertBefore(sp, label || null);
      }
    }
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.unregister().catch(() => {})));
      }
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch (e) {
      // ignore
    }
    const url = new URL(window.location.href);
    url.searchParams.set('_update', String(Date.now()));
    window.location.replace(url.toString());
  };

  async function checkVersion() {
    try {
      const res = await fetch('/api/app/version', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (window.__APP_VERSION__ && data.version && data.version !== window.__APP_VERSION__) {
        showUpdate('Доступно обновление приложения');
      }
    } catch (e) {
      // ignore network errors
    }
  }

  // Убираем служебный параметр после полного обновления.
  try {
    const current = new URL(window.location.href);
    if (current.searchParams.has('_update')) {
      current.searchParams.delete('_update');
      history.replaceState(null, '', current.pathname + current.search + current.hash);
    }
  } catch (e) {}

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      const strategy = (document.body && document.body.dataset.pwaCacheStrategy) || 'network_first';
      try {
        const reg = await navigator.serviceWorker.register('/sw.js?strategy=' + encodeURIComponent(strategy), { updateViaCache: 'none' });
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdate('Доступно обновление приложения');
            }
          });
        });
        if (reg.waiting && navigator.serviceWorker.controller) {
          showUpdate('Доступно обновление приложения');
        }
        reg.update().catch(() => {});
      } catch (e) {
        // ignore
      }
      checkVersion();
      setInterval(checkVersion, 30000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkVersion();
      });
    });
  }
})();
