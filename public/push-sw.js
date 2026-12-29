// Notificările lui Kai (Web Push). Importat în service worker-ul generat de Workbox.
self.addEventListener('push', (e) => {
  let d = { title: 'Kai', body: 'E timpul să înveți.', url: '/' };
  try { d = { ...d, ...e.data.json() }; } catch { /* text simplu */ }
  e.waitUntil(self.registration.showNotification(String(d.title).slice(0, 60), { body: String(d.body).slice(0, 200), icon: '/icon-192.png', badge: '/icon-192.png', data: { url: d.url }, tag: 'kai-learn' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  let u;
  try { u = new URL(e.notification.data?.url || '/', self.location.origin); } catch { u = new URL('/', self.location.origin); }
  if (u.origin !== self.location.origin) u = new URL('/', self.location.origin); // fără redirecționări în afara aplicației
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.startsWith(self.location.origin));
    return c ? c.focus().then((w) => w && w.navigate(u.href)) : self.clients.openWindow(u.href);
  }));
});
