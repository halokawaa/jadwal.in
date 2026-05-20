const CACHE = 'jadwalin-v1';
const FILES = ['./', './index.html', './manifest.json', './icon.svg'];
const timers = new Map();

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});

self.addEventListener('message', e => {
  const { type, alarm, delayMs } = e.data || {};

  if (type === 'SCHEDULE' && alarm && delayMs > 0) {
    if (timers.has(alarm.id)) clearTimeout(timers.get(alarm.id));
    const t = setTimeout(() => {
      timers.delete(alarm.id);
      self.registration.showNotification(`⏰ ${alarm.label || 'Alarm'}`, {
        body: 'Tap untuk membuka • Tunda untuk nanti',
        icon: './icon.svg',
        badge: './icon.svg',
        tag: `alarm-${alarm.id}`,
        renotify: true,
        requireInteraction: true,
        vibrate: [500, 200, 500, 200, 500, 200, 500],
        actions: [
          { action: 'snooze', title: '⏸ Tunda 5 menit' },
          { action: 'dismiss', title: '✓ Matikan' }
        ],
        data: { alarmId: alarm.id, label: alarm.label }
      });
    }, delayMs);
    timers.set(alarm.id, t);
  }

  if (type === 'CANCEL' && alarm) {
    if (timers.has(alarm.id)) {
      clearTimeout(timers.get(alarm.id));
      timers.delete(alarm.id);
    }
  }

  if (type === 'CANCEL_ALL') {
    timers.forEach(clearTimeout);
    timers.clear();
  }
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { alarmId, label } = e.notification.data || {};

  if (e.action === 'snooze') {
    const t = setTimeout(() => {
      timers.delete(`snooze-${alarmId}`);
      self.registration.showNotification(`⏰ ${label} (Tunda)`, {
        body: 'Alarm tunda berbunyi!',
        icon: './icon.svg',
        tag: `snooze-${alarmId}`,
        requireInteraction: true,
        vibrate: [500, 200, 500],
        data: { alarmId, label }
      });
    }, 5 * 60 * 1000);
    timers.set(`snooze-${alarmId}`, t);
    return;
  }

  if (e.action === 'dismiss') return;

  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
      for (const c of cs) {
        if ('focus' in c) {
          c.postMessage({ type: 'ALARM_FIRED', alarmId });
          return c.focus();
        }
      }
      return self.clients.openWindow('./');
    })
  );
});
