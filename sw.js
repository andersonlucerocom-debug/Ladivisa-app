const CACHE_NAME = 'ladivisa-static-v7';
const META_CACHE = 'ladivisa-meta';
const APP_CACHE_PREFIX = 'ladivisa-';
const OFFLINE_URL = '/offline.html';
const CORE_ASSETS = [
  '/',
  '/index.html',
  OFFLINE_URL,
  '/manifest.json',
  '/favicon.svg',
  '/styles.css',
  '/app.js'
];
const OPTIONAL_ASSETS = [
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png'
];
const STATIC_ASSETS = new Set([...CORE_ASSETS, ...OPTIONAL_ASSETS]);
const ALLOWED_NOTIFICATION_HASHES = new Set(['', '#convertidor', '#adsTitle']);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // A broken optional icon must not prevent the application shell from installing.
    await cache.addAll(CORE_ASSETS);
    await Promise.all(OPTIONAL_ASSETS.map(asset =>
      cache.add(asset).catch(() => null)
    ));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(APP_CACHE_PREFIX) && key !== CACHE_NAME && key !== META_CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

function shouldCache(request, url) {
  if (request.method !== 'GET' || url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/api/') || request.headers.has('Authorization')) return false;
  return request.mode === 'navigate' || STATIC_ASSETS.has(url.pathname);
}

async function offlineNavigationFallback(cache, request) {
  return (await cache.match(request, { ignoreSearch: true })) ||
    (await cache.match('/')) ||
    (await cache.match('/index.html')) ||
    (await cache.match(OFFLINE_URL)) ||
    Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (!shouldCache(request, url)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
        }
        return response;
      } catch {
        return offlineNavigationFallback(cache, request);
      }
    }

    const cached = await cache.match(request);
    if (cached) {
      event.waitUntil(fetch(request).then(response => {
        if (response && response.ok && response.type === 'basic') {
          return cache.put(request, response.clone());
        }
      }).catch(() => {}));
      return cached;
    }

    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === 'basic') {
        event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
      }
      return response;
    } catch {
      return Response.error();
    }
  })());
});

function safeNotificationUrl(path) {
  try {
    const url = new URL(typeof path === 'string' ? path : '/', self.location.origin);
    if (url.origin !== self.location.origin) return new URL('/', self.location.origin);
    if (!['/', '/index.html'].includes(url.pathname)) return new URL('/', self.location.origin);
    if (!ALLOWED_NOTIFICATION_HASHES.has(url.hash)) return new URL('/', self.location.origin);
    return url;
  } catch {
    return new URL('/', self.location.origin);
  }
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = safeNotificationUrl(event.notification.data && event.notification.data.url).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      try {
        const clientUrl = new URL(client.url);
        if (clientUrl.origin === self.location.origin && 'focus' in client) {
          const navigated = await client.navigate(targetUrl);
          return (navigated || client).focus();
        }
      } catch {}
    }
    if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
  })());
});

self.addEventListener('periodicsync', event => {
  if (event.tag !== 'check-bcv-rate') return;
  event.waitUntil((async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch('/api/bcv', { signal: controller.signal });
      if (!response.ok) return;
      const data = await response.json();
      const current = Number(data && data.usd);
      const valueDate = typeof data?.fechaValor === 'string' ? data.fechaValor : '';
      // El aviso se reserva para publicaciones leídas directamente del BCV.
      if (data?.source !== 'BCV (Oficial)' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(valueDate)) return;
      if (!Number.isFinite(current) || current <= 0) return;

      const meta = await caches.open(META_CACHE);
      const previousResponse = await meta.match('/__meta/bcv');
      let previous = null;
      try {
        const saved = previousResponse ? await previousResponse.json() : null;
        if (saved?.source === 'BCV (Oficial)' && Number.isFinite(Number(saved.price))) {
          previous = Number(saved.price);
        }
      } catch {}
      await meta.put('/__meta/bcv', new Response(JSON.stringify({
        price: current, source: 'BCV (Oficial)', fechaValor: valueDate, fetchedAt: new Date().toISOString()
      }), { headers: { 'Content-Type': 'application/json' } }));
      if (!Number.isFinite(previous) || previous <= 0 || Math.abs(current - previous) < 0.01) return;

      const difference = Math.abs(current - previous).toFixed(2).replace('.', ',');
      const previousText = previous.toFixed(2).replace('.', ',');
      const currentText = current.toFixed(2).replace('.', ',');
      const increased = current > previous;

      await self.registration.showNotification(
        increased ? 'Subió el Dólar BCV' : 'Bajó el Dólar BCV',
        {
          body: 'Pasó de Bs ' + previousText + ' a Bs ' + currentText + ' (' + (increased ? '+' : '-') + difference + ' Bs).',
          icon: '/favicon.svg',
          badge: '/favicon.svg',
          tag: 'bcv-rate-change',
          renotify: true,
          data: { url: '/#convertidor' }
        }
      );
    } catch {
      // Las sincronizaciones pueden ser suspendidas por el navegador; el próximo ciclo reintentará.
    } finally { clearTimeout(timer); }
  })());
});
