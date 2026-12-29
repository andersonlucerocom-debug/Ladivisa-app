import marketUtils from './_lib/market.cjs';
const { positiveFinite } = marketUtils;
const COINGECKO_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=tether,usd-coin&vs_currencies=usd';
const REQUEST_TIMEOUT_MS = 7000;

function setApiHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export default async function handler(req, res) {
  setApiHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ error: 'Método no permitido' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(COINGECKO_URL, {
      signal: controller.signal, headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error('CoinGecko respondió HTTP ' + response.status);
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) throw new Error('CoinGecko devolvió un contenido inesperado');

    const data = await response.json();
    const tether = positiveFinite(data && data.tether && data.tether.usd);
    const usdCoin = positiveFinite(data && data['usd-coin'] && data['usd-coin'].usd);
    if (!tether || !usdCoin) throw new Error('CoinGecko devolvió precios incompletos o inválidos');

    const fetchedAt = new Date().toISOString();
    return res.status(200).json({
      tether: { usd: tether },
      'usd-coin': { usd: usdCoin },
      source: 'CoinGecko',
      fetched_at: fetchedAt,
      last_update: fetchedAt
    });
  } catch (error) {
    console.error('Precios de cripto no disponibles:', error.message);
    return res.status(502).json({ error: 'Precios de criptomonedas temporalmente no disponibles' });
  } finally { clearTimeout(timer); }
}
