(async function () {
  'use strict';
  const app = document.getElementById('view');
  try {
    await E.boot();
    E.config = await E.get('/config'); E.cur = E.config.meta.currency || '₾';
    if (!location.hash) location.hash = E.store.get('seen', false) ? '#/home' : '#/welcome';
    E.store.set('seen', true);
    E.route('/', () => { E.go('#/home'); return ''; });
    E.render();
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="empty"><h3>სერვერთან კავშირი ვერ დამყარდა</h3><p class="muted">${E.esc(e.message)}</p><button class="btn primary" onclick="location.reload()">თავიდან ცდა</button></div>`;
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const off = document.getElementById('offline'); const sync = () => { off.hidden = navigator.onLine; }; addEventListener('online', sync); addEventListener('offline', sync); sync();
})();
