'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { positiveFinite, median, normalizeRates } = require('../api/_lib/market.cjs');

test('positiveFinite accepts positive finite values', () => {
  assert.equal(positiveFinite(12.5), 12.5);
  assert.equal(positiveFinite('12.5'), 12.5);
});
test('positiveFinite rejects zero, negatives and non-finite values', () => {
  assert.equal(positiveFinite(0), null);
  assert.equal(positiveFinite(-1), null);
  assert.equal(positiveFinite('NaN'), null);
  assert.equal(positiveFinite(Infinity), null);
  assert.equal(positiveFinite(true), null);
  assert.equal(positiveFinite([]), null);
  assert.equal(positiveFinite('0x10'), null);
  assert.equal(positiveFinite('1e20'), null);
});
test('median handles odd and even lists', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});
test('median ignores invalid samples', () => {
  assert.equal(median([1, 2, 'bad', 0, -4]), 1.5);
  assert.equal(median([]), null);
  assert.equal(median('not-an-array'), null);
});
test('normalizeRates keeps ISO codes and positive values', () => {
  assert.deepEqual(normalizeRates({ USD: 1, EUR: 0.92, bad: 2, ABC: 0 }), { USD: 1, EUR: 0.92 });
  assert.equal(normalizeRates({ EUR: 0.92 }), null);
  assert.equal(normalizeRates([]), null);
});
