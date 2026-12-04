// Legacy vite-plugin-pwa registerSW replacement: clean up any old Service Worker registrations.
(function () {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .getRegistrations()
    .then(function (regs) {
      return Promise.all(
        regs.map(function (reg) {
          return reg.unregister();
        })
      );
    })
    .catch(function () {});
  if ('caches' in window) {
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (k) {
            return caches.delete(k);
          })
        );
      })
      .catch(function () {});
  }
})();
