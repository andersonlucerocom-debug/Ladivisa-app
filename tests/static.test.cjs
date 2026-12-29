'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the page has no inline style attributes or executable inline scripts', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /\\sstyle\\s*=\\s*["']/i);
  const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)];
  assert.ok(scripts.length >= 2);
  for (const match of scripts) {
    const attrs = match[1];
    assert.ok(/\\bsrc\\s*=/.test(attrs) || /\\btype=["']application\\/ld\\+json["']/.test(attrs),
      'inline executable script must not be present');
  }
});

test('frontend uses safe DOM rendering and does not set inline CSS properties', () => {
  const app = read('app.js');
  assert.doesNotMatch(app, /\\.innerHTML\\s*=/);
  assert.doesNotMatch(app, /\\.style\\.[A-Za-z_$]+\\s*=/);
  assert.match(app, /cleanCachedRaw/);
  assert.match(app, /BCV \\(Oficial\\)/);
});

test('security headers disallow inline script and inline style attributes', () => {
  const config = JSON.parse(read('vercel.json'));
  const headers = config.headers.flatMap(item => item.headers || []);
  const csp = headers.find(item => item.key.toLowerCase() === 'content-security-policy')?.value || '';
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /style-src-attr 'none'/);
  assert.doesNotMatch(csp, /'unsafe-inline'/);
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
  assert.match(sw, /url\\.pathname\\.startsWith\\('\\/api\\/'\\)/);
  assert.match(sw, /data\\?\\.source !== 'BCV \\(Oficial\\)'/);
});

test('robots and sitemap point to the canonical public page', () => {
  const robots = read('robots.txt');
  const sitemap = read('sitemap.xml');
  assert.match(robots, /Disallow: \\/api\\//);
  assert.match(robots, /https:\\/\\/ladivisa-app\\.vercel\\.app\\/sitemap\\.xml/);
  assert.match(sitemap, /<loc>https:\\/\\/ladivisa-app\\.vercel\\.app\\/<\\/loc>/);
});
