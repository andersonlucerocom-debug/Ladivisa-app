'use strict';

const SECTION_IDS = Object.freeze({
  USD: 'dolar',
  EUR: 'euro',
  CNY: 'yuan',
  TRY: 'lira',
  RUB: 'rublo'
});

function parseVenezuelanRate(value) {
  const text = String(value || '').trim().replace(/\s+/g, '');
  if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2,10}$/.test(text)) return null;
  const number = Number(text.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(number) && number > 0 && number <= 1e12 ? number : null;
}

function findSection(html, id) {
  if (typeof html !== 'string' || !html) return '';
  const ids = Object.values(SECTION_IDS);
  if (!ids.includes(id)) return '';
  const opening = new RegExp('<div\\b(?=[^>]*\\bid=["\\']' + id + '["\\'])[^>]*>', 'i');
  const start = html.search(opening);
  if (start < 0) return '';

  const nextPositions = ids
    .filter(other => other !== id)
    .map(other => html.search(new RegExp('<div\\b(?=[^>]*\\bid=["\\']' + other + '["\\'])[^>]*>', 'i')))
    .filter(position => position > start);

  const end = nextPositions.length ? Math.min(...nextPositions) : Math.min(html.length, start + 12000);
  return html.slice(start, end);
}

function parseRateFromHtml(html, code) {
  const id = SECTION_IDS[String(code || '').toUpperCase()];
  if (!id) return null;
  const section = findSection(html, id);
  if (!section) return null;

  const valueMatch = section.match(
    /<strong\b[^>]*class=["'][^"']*\bstrong-tb\b[^"']*["'][^>]*>\s*([\d.,]+)\s*<\/strong>/i
  );
  return valueMatch ? parseVenezuelanRate(valueMatch[1]) : null;
}

function parseFechaValor(html) {
  if (typeof html !== 'string') return null;
  const tag = html.match(/<span\b[^>]*\bproperty=["']dc:date["'][^>]*>/i)?.[0];
  const content = tag?.match(/\bcontent=["']([^"']+)["']/i)?.[1];
  if (content && /^\d{4}-\d{2}-\d{2}/.test(content)) return content.slice(0, 10);

  const visible = html.match(/Fecha\s+Valor:\s*<span\b[^>]*>([^<]+)<\/span>/i)?.[1];
  return visible ? visible.trim() : null;
}

module.exports = { parseVenezuelanRate, parseRateFromHtml, parseFechaValor };
