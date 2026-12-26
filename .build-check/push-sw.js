self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }

  const title = payload.title || 'كنز اليمن';
  const options = {
    body: payload.body || 'لديك تحديث جديد في منصة كنز اليمن.',
    icon: payload.icon || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'ar',
    vibrate: [200, 100, 200],
    tag: payload.tag || 'kanz-notification',
    renotify: true,
    data: {
      url: payload.url || '/',
      section: payload.section || '',
      storeId: payload.storeId || '',
      productId: payload.productId || '',
      orderId: payload.orderId || '',
    },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = new URL(data.url || '/', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => client.url.startsWith(self.location.origin));
      if (existing) {
        try {
          existing.postMessage({
            type: 'KANZ_NOTIFICATION_CLICK',
            payload: data,
          });
        } catch {
          // Fallback to client navigation below if postMessage fails
          if ('navigate' in existing) existing.navigate(target);
        }
        return existing.focus();
      }
      return self.clients.openWindow(target);
    })
  );
});
