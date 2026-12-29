'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { positiveFinite, median, normalizeRates } = require('../api/_lib/market.cjs');
const { parseRateFromHtml, parseFechaValor } = require('../api/_lib/bcv-parser.cjs');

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


test('BCV parser reads official currency blocks by their stable section IDs', () => {
  const html = `
    <div id="dolar"><strong class="strong-tb">950,04840000</strong></div>
    <div id="euro"><strong class="strong-tb">1.013,55913554</strong></div>
    <div id="yuan"><strong class="strong-tb">142,18875718</strong></div>
    <div id="lira"><strong class="strong-tb">18,39447992</strong></div>
    <div id="rublo"><strong class="strong-tb">11,54933625</strong></div>
  `;
  assert.equal(parseRateFromHtml(html, 'USD'), 950.0484);
  assert.equal(parseRateFromHtml(html, 'EUR'), 1013.55913554);
  assert.equal(parseRateFromHtml(html, 'CNY'), 142.18875718);
  assert.equal(parseRateFromHtml(html, 'TRY'), 18.39447992);
  assert.equal(parseRateFromHtml(html, 'RUB'), 11.54933625);
});

test('BCV parser rejects missing sections and malformed numeric values', () => {
  assert.equal(parseRateFromHtml('<div id="dolar"><strong>sin tasa</strong></div>', 'USD'), null);
  assert.equal(parseRateFromHtml('<div id="dolar"><strong class="strong-tb">0,0000</strong></div>', 'USD'), null);
  assert.equal(parseRateFromHtml('<div id="dolar"><strong class="strong-tb">950.04</strong></div>', 'USD'), null);
  assert.equal(parseRateFromHtml('', 'USD'), null);
  assert.equal(parseRateFromHtml('<div id="dolar"><strong class="strong-tb">950,04</strong></div>', 'XXX'), null);
});

test('BCV parser extracts the source date without timezone drift', () => {
  const html = '<span property="dc:date" datatype="xsd:dateTime" content="2026-12-29T00:00:00-04:00">Martes, 29 Diciembre 2026</span>';
  assert.equal(parseFechaValor(html), '2026-12-29');
  assert.equal(parseFechaValor('<html></html>'), null);
});
