document.addEventListener('alpine:init', () => {
  Alpine.store('app', {
    user: { name: '', email: '' },
    settings: {},
    set(key, value) {
      this[key] = value;
    },
    // Межкомпонентная связь: обновить данные и оповестить подписчиков
    broadcast(key, value) {
      this[key] = value;
      document.dispatchEvent(new CustomEvent('app:update', { detail: { key, value } }));
    }
  });
});
