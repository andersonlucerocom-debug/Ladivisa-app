'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the page has no inline style attributes or executable inline scripts', () => {
  const html = read('index.html');
  assert.equal(/\sstyle\s*=\s*["']/i.test(html), false);
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length >= 2);
  for (const match of scripts) {
    const attrs = match[1];
    assert.ok(/\bsrc\s*=/.test(attrs) || /\btype=["']application\/ld\+json["']/.test(attrs),
      'inline executable script must not be present');
  }
});

test('frontend uses safe DOM rendering and does not set inline CSS properties', () => {
  const app = read('app.js');
  assert.equal(/\.innerHTML\s*=/.test(app), false);
  assert.equal(/\.style\.[A-Za-z_$]+\s*=/.test(app), false);
  assert.ok(app.includes('cleanCachedRaw'));
  assert.ok(app.includes("BCV (Oficial)"));
});

test('security headers disallow inline script and inline style attributes', () => {
  const config = JSON.parse(read('vercel.json'));
  const headers = config.headers.flatMap(item => item.headers || []);
  const csp = headers.find(item => item.key.toLowerCase() === 'content-security-policy')?.value || '';
  assert.ok(csp.includes("script-src 'self'"));
  assert.ok(csp.includes("style-src-attr 'none'"));
  assert.equal(csp.includes("'unsafe-inline'"), false);
  assert.ok(headers.some(item => item.key.toLowerCase() === 'strict-transport-security'));
  assert.ok(headers.some(item => item.key.toLowerCase() === 'x-content-type-options'));
});

test('PWA manifest references the current vector icon and correct scope', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.ok(manifest.icons.some(icon => icon.src === '/favicon.svg' && icon.sizes === 'any'));
  assert.ok(manifest.icons.some(icon => icon.src === '/icon-192.png' && icon.sizes === '192x192'));
  assert.ok(manifest.icons.some(icon => icon.src === '/icon-512.png' && icon.sizes === '512x512' && icon.purpose.includes('maskable')));
  assert.equal(manifest.icons.some(icon => icon.src === '/favicon.png'), false);
});

test('service worker caches the extracted frontend assets and keeps API responses out of static cache', () => {
  const sw = read('sw.js');
  for (const asset of ['/app.js', '/styles.css', '/favicon.svg', '/manifest.json']) assert.ok(sw.includes(asset));
  assert.ok(sw.includes("url.pathname.startsWith('/api/')"));
  assert.ok(sw.includes("data?.source !== 'BCV (Oficial)'"));
});

test('robots and sitemap point to the canonical public page', () => {
  const robots = read('robots.txt');
  const sitemap = read('sitemap.xml');
  assert.ok(robots.includes('Disallow: /api/'));
  assert.ok(robots.includes('https://ladivisa-app.vercel.app/sitemap.xml'));
  assert.ok(sitemap.includes('<loc>https://ladivisa-app.vercel.app/</loc>'));
});




test('optional WhatsApp contact is not rendered as a dead link when no number is configured', () => {
  const html = read('index.html');
  const app = read('app.js');
  const tag = html.match(/<a\b[^>]*id=["']adsWhatsApp["'][^>]*>/i);
  assert.ok(tag, 'WhatsApp contact anchor should exist for optional configuration');
  assert.match(tag[0], /\bhidden(?:\s|>)/);
  assert.match(tag[0], /class=["'][^"']*\bis-hidden\b/);
  assert.doesNotMatch(tag[0], /\sclass=["'][^"']*["'][^>]*\sclass=/i);
  assert.match(app, /whatsappNumber:\s*''/);
  assert.ok(app.includes('whatsappDigits'));
  assert.ok(app.includes("w.hidden = false"));
  assert.ok(app.includes("w.classList.remove('is-hidden')"));
});

test('finance explanations distinguish stablecoin price references from guaranteed parity', () => {
  const html = read('index.html');
  assert.match(html, /Es un activo digital diseñado para mantener una paridad cercana a 1 dólar estadounidense/);
  assert.match(html, /Es una stablecoin vinculada al dólar estadounidense/);
  assert.doesNotMatch(html, /respaldada y auditada en EE\.UU/);
  assert.doesNotMatch(html, /precio exacto en bolívares/);
  assert.doesNotMatch(html, /media aritmética entre la tasa del Dólar BCV y la del Dólar Paralelo/i);
  assert.doesNotMatch(html, /diferencia porcentual entre el Dólar Paralelo y el Dólar BCV/i);
  assert.match(html, /referencia oficial del dólar y la referencia paralela disponible/i);

});

test('Binance promotion does not claim referral commission for a generic P2P link', () => {
  const html = read('index.html');
  const app = read('app.js');
  assert.match(html, /Publicidad · Enlace externo/);
  assert.match(html, /La Divisa no gestiona operaciones ni garantiza las ofertas o precios/);
  assert.doesNotMatch(html, /enlace de referido|podría recibir una comisión/i);
  assert.ok(app.includes("binanceUrl: 'https://www.binance.com/es/p2p'"));
  assert.doesNotMatch(app, /binanceReferralUrl/);
});

test('the latest PWA static cache does not precache the oversized legacy PNG', () => {
  const sw = read('sw.js');
  assert.match(sw, /CACHE_NAME = 'ladivisa-static-v7'/);
  const staticAssets = sw.match(/const OPTIONAL_ASSETS = \[([\\s\\S]*?)\]/)?.[1] || '';
  assert.ok(staticAssets.includes("'/icon-192.png'"));
  assert.ok(staticAssets.includes("'/icon-512.png'"));
  assert.ok(staticAssets.includes("'/apple-touch-icon.png'"));
  assert.equal(staticAssets.includes("'/favicon.png'"), false);
  assert.ok(sw.includes("icon: '/favicon.svg'"));
  assert.ok(sw.includes("badge: '/favicon.svg'"));
});


test('HTML elements do not contain duplicate class attributes', () => {
  const html = read('index.html');
  for (const tag of html.match(/<[a-z][^>]*>/gi) || []) {
    const count = (tag.match(/\bclass\s*=/gi) || []).length;
    assert.ok(count <= 1, 'duplicate class attribute: ' + tag.slice(0, 180));
  }
});


test('shared quotes identify the actual provider instead of hardcoding the BCV label', () => {
  const app = read('app.js');
  assert.ok(app.includes("officialSource === 'BCV (Oficial)' ? 'BCV oficial' : officialSource"));
  assert.ok(app.includes("parallelLabel = raw.paralelo?.source || 'Referencia paralela'"));
  assert.ok(app.includes("const sourceLine = uniqueDetails.length ? '\\nFuentes: '"));
  assert.ok(app.includes("conversión VES/USD: "));
  assert.ok(app.includes("): *$${fmt(bs / rate)}*"));
  assert.equal(app.includes("tiers = [['🏛️ BCV'"), false);
});

test('mobile notifications use the lightweight SVG icon', () => {
  const app = read('app.js');
  assert.ok(app.includes("icon: '/favicon.svg'"));
  assert.ok(app.includes("badge: '/favicon.svg'"));
  assert.equal(app.includes("icon: '/favicon.png'"), false);
});


test('the iOS home-screen icon is a dedicated 180px PNG', () => {
  const html = read('index.html');
  assert.ok(html.includes('rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"'));
});

test('PWA v7 caches a branded offline page and only essential application assets', () => {
  const sw = read('sw.js');
  assert.match(sw, /CACHE_NAME = 'ladivisa-static-v7'/);
  assert.ok(sw.includes("const OFFLINE_URL = '/offline.html'"));
  assert.ok(sw.includes("'/offline.html'"));
  assert.ok(sw.includes("'/icon-192.png'"));
  assert.ok(sw.includes("'/icon-512.png'"));
  assert.ok(sw.includes("'/apple-touch-icon.png'"));
  assert.ok(sw.includes('offlineNavigationFallback'));
  assert.ok(sw.includes('cache.match(OFFLINE_URL)'));
  assert.ok(sw.includes("url.pathname.startsWith('/api/')"));
});

test('offline fallback keeps the La Divisa identity and no inline styles or scripts', () => {
  const html = read('offline.html');
  assert.match(html, /lang=["']es-VE["']/);
  assert.match(html, /Estás sin conexión/);
  assert.match(html, /\/favicon.svg/);
  assert.match(html, /\/styles.css/);
  assert.match(html, /volver a La Divisa/i);
  assert.equal(html.includes(' style='), false);
  assert.equal(html.includes('<script'), false);
});

test('the calculator clearly marks stored rates when the device is offline', () => {
  const app = read('app.js');
  assert.ok(app.includes('function hasCachedRateData()'));
  assert.ok(app.includes('function showOfflineStatus()'));
  assert.ok(app.includes('window.addEventListener(\'offline\''));
  assert.ok(app.includes('Sin conexión · últimos datos guardados'));
  assert.ok(app.includes('registration.update()'));
});
