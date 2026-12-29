'use strict';
function positiveFinite(value) {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}
function median(values) {
  const valid = values.map(positiveFinite).filter(value => value !== null).sort((a, b) => a - b);
  if (!valid.length) return null;
  const middle = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[middle] : (valid[middle - 1] + valid[middle]) / 2;
}
function normalizeRates(rates) {
  if (!rates || typeof rates !== 'object' || Array.isArray(rates)) return null;
  const normalized = {};
  for (const [code, value] of Object.entries(rates)) {
    if (!/^[A-Z]{3}$/.test(code)) continue;
    const number = positiveFinite(value);
    if (number !== null) normalized[code] = number;
  }
  return normalized.USD ? normalized : null;
}
module.exports = { positiveFinite, median, normalizeRates };
