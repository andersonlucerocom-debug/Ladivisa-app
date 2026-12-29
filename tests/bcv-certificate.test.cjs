'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { X509Certificate } = require('node:crypto');
const pinnedCertificate = require('../api/_lib/bcv-sectigo-ov-r36.cjs');

test('the pinned BCV intermediate is the verified Sectigo OV R36 CA', () => {
  const certificate = new X509Certificate(pinnedCertificate);
  assert.equal(certificate.ca, true);
  assert.equal(
    certificate.fingerprint256,
    '65:42:D1:76:BE:D5:0F:19:3C:0C:E2:97:AE:44:EC:D8:A0:A8:6B:EC:2E:DE:68:27:69:34:40:59:B4:E7:85:30'
  );
  assert.match(certificate.subject, /Sectigo Public Server Authentication CA OV R36/);
  assert.match(certificate.issuer, /Sectigo Public Server Authentication Root R46/);
  assert.ok(Date.parse(certificate.validTo) > Date.now());
});
