'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

function responseRecorder() {
  return {
    headers: {},
    statusCode: null,
    body: null,
    ended: false,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    end() { this.ended = true; return this; }
  };
}

test('read-only API endpoints reject methods other than GET and OPTIONS', async () => {
  const modules = [
    await import('../api/bcv.js'),
    await import('../api/binance.js'),
    await import('../api/crypto.js'),
    await import('../api/global-rates.js')
  ];
  for (const module of modules) {
    const res = responseRecorder();
    await module.default({ method: 'POST' }, res);
    assert.equal(res.statusCode, 405);
    assert.equal(res.body.error, 'Método no permitido');
    assert.match(res.headers.allow, /GET/);
    assert.equal(res.headers['access-control-allow-origin'], undefined);
  }
});

test('read-only API endpoints answer CORS preflight without calling providers', async () => {
  const modules = [
    await import('../api/bcv.js'),
    await import('../api/binance.js'),
    await import('../api/crypto.js'),
    await import('../api/global-rates.js')
  ];
  for (const module of modules) {
    const res = responseRecorder();
    await module.default({ method: 'OPTIONS' }, res);
    assert.equal(res.statusCode, 204);
    assert.equal(res.ended, true);
    assert.equal(res.headers['access-control-allow-origin'], undefined);
  }
});
