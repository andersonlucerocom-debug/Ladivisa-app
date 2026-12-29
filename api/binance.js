import marketUtils from './_lib/market.cjs';
const { median, positiveFinite } = marketUtils;
const BINANCE_URL = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search';
const REQUEST_TIMEOUT_MS = 8000;

function setApiHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=10');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

async function askBinance(tradeType) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(BINANCE_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        asset: 'USDT', fiat: 'VES', tradeType, page: 1, rows: 10,
        payTypes: [], publisherType: null, merchantCheck: true
      })
    });
    if (!response.ok) throw new Error('Binance respondió HTTP ' + response.status);
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) throw new Error('Binance devolvió un contenido inesperado');

    const payload = await response.json();
    if (!payload || !Array.isArray(payload.data)) throw new Error('Estructura de anuncios inválida');
    const prices = payload.data
      .map(item => positiveFinite(item && item.adv && item.adv.price))
      .filter(price => price !== null);
    if (prices.length < 3) throw new Error('Binance devolvió menos de tres anuncios válidos');
    const value = median(prices);
    if (value === null) throw new Error('Binance no devolvió anuncios con precios válidos');
    return { price: value, sampleCount: prices.length };
  } finally { clearTimeout(timer); }
}

export default async function handler(req, res) {
  setApiHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ error: 'Método no permitido' });
  }
  try {
    const [sell, buy] = await Promise.all([askBinance('SELL'), askBinance('BUY')]);
    const price = positiveFinite((sell.price + buy.price) / 2);
    if (!price) throw new Error('No se pudo calcular un precio P2P válido');
    const fetchedAt = new Date().toISOString();
    return res.status(200).json({
      price,
      source: 'Binance P2P',
      fetched_at: fetchedAt,
      last_update: fetchedAt,
      side_quotes: {
        offers_to_sell_usdt: sell.price,
        offers_to_buy_usdt: buy.price
      },
      sample_counts: { sell: sell.sampleCount, buy: buy.sampleCount },
      methodology: 'Media de las medianas de ofertas de compra y venta de USDT; referencia informativa, no precio garantizado'
    });
  } catch (error) {
    console.error('Binance P2P no disponible:', error.message);
    return res.status(502).json({ error: 'Cotización P2P temporalmente no disponible' });
  }
}
