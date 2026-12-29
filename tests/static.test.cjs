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
  assert.ok(manifest.icons.some(icon => icon.src === '/favicon.png' && icon.sizes === '1254x1254'));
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
  assert.match(sw, /CACHE_NAME = 'ladivisa-static-v6'/);
  const staticAssets = sw.match(/const STATIC_ASSETS = new Set\(\[([^\]]+)\]\)/)?.[1] || '';
  assert.ok(staticAssets.includes("'/favicon.svg'"));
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
