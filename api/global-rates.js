import marketUtils from './_lib/market.cjs';
const { normalizeRates } = marketUtils;
const REQUEST_TIMEOUT_MS = 7000;
const SOURCES = [
  'https://open.er-api.com/v6/latest/USD',
  'https://api.exchangerate-api.com/v4/latest/USD'
];

function setApiHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

async function fetchRates(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal, headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error('Proveedor de divisas respondió HTTP ' + response.status);
    const type = String(response.headers.get('content-type') || '').toLowerCase();
    if (!type.includes('application/json')) throw new Error('Proveedor de divisas devolvió un contenido inesperado');
    const payload = await response.json();
    const rates = normalizeRates(payload && payload.rates);
    if (!rates) throw new Error('Proveedor de divisas devolvió tasas inválidas');
    return {
      rates,
      providerUpdatedAt: payload && (payload.time_last_update_utc || payload.time_last_update || null)
    };
  } finally { clearTimeout(timer); }
}

export default async function handler(req, res) {
  setApiHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ error: 'Método no permitido' });
  }

  for (const source of SOURCES) {
    try {
      const rates = await fetchRates(source);
      const fetchedAt = new Date().toISOString();
      const providerUpdatedAt = payloadTime(source, rates);
      return res.status(200).json({
        base: 'USD', rates,
        source: source.includes('open.er-api.com') ? 'ExchangeRate-API (Open)' : 'ExchangeRate-API',
        provider_updated_at: providerUpdatedAt,
        fetched_at: fetchedAt,
        last_update: fetchedAt
      });
    } catch (error) {
      console.warn('Fuente de tasas internacionales no disponible:', error.message);
    }
  }
  return res.status(502).json({ error: 'Tasas internacionales temporalmente no disponibles' });
}
