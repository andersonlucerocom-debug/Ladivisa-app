'use strict';
const https = require('node:https');
const zlib = require('node:zlib');
import marketUtils from './_lib/market.cjs';
const { positiveFinite } = marketUtils;

const ALLOWED_HOSTS = new Set(['www.bcv.org.ve', 'bcv.org.ve']);
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

function setApiHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function validateBcvUrl(input) {
  const url = new URL(input);
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname.toLowerCase()) ||
      (url.port && url.port !== '443') || url.username || url.password) {
    throw new Error('Destino BCV no autorizado');
  }
  return url;
}

function fetchHtml(inputUrl, redirects = 0) {
  let url;
  try { url = validateBcvUrl(inputUrl); }
  catch (error) { return Promise.reject(error); }
  if (redirects > MAX_REDIRECTS) return Promise.reject(new Error('Se excedió el máximo de redirecciones'));

  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = error => { if (!settled) { settled = true; reject(error); } };

    const request = https.get(url, {
      timeout: REQUEST_TIMEOUT_MS,
      headers: {
        'User-Agent': 'LaDivisaRateFetcher/1.0 (+https://ladivisa-app.vercel.app)',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'es-VE,es;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Cache-Control': 'no-cache'
      }
    }, response => {
      const status = response.statusCode || 0;
      if (status >= 300 && status < 400 && response.headers.location) {
        let nextUrl;
        try { nextUrl = validateBcvUrl(new URL(response.headers.location, url).href); }
        catch (error) { response.resume(); fail(error); return; }
        response.resume();
        settled = true;
        fetchHtml(nextUrl.href, redirects + 1).then(resolve, reject);
        return;
      }

      if (status < 200 || status >= 300) {
        response.resume();
        fail(new Error('Respuesta HTTP BCV: ' + status));
        return;
      }

      const contentType = String(response.headers['content-type'] || '').toLowerCase();
      if (!contentType.includes('text/html')) {
        response.resume();
        fail(new Error('Tipo de contenido BCV inesperado'));
        return;
      }

      let stream = response;
      const encoding = String(response.headers['content-encoding'] || '').toLowerCase();
      try {
        if (encoding === 'gzip') stream = response.pipe(zlib.createGunzip());
        else if (encoding === 'deflate') stream = response.pipe(zlib.createInflate());
        else if (encoding === 'br') stream = response.pipe(zlib.createBrotliDecompress());
        else if (encoding && encoding !== 'identity') {
          response.resume();
          fail(new Error('Compresión BCV no soportada'));
          return;
        }
      } catch (error) { response.destroy(); fail(error); return; }

      const chunks = [];
      let totalBytes = 0;
      stream.on('data', chunk => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_RESPONSE_BYTES) {
          fail(new Error('La respuesta BCV excede el tamaño permitido'));
          response.destroy();
          stream.destroy();
          return;
        }
        chunks.push(Buffer.from(chunk));
      });
      stream.on('end', () => {
        if (settled) return;
        settled = true;
        resolve(Buffer.concat(chunks).toString('utf8'));
      });
      stream.on('error', fail);
    });

    request.on('timeout', () => request.destroy(new Error('Tiempo de espera agotado al consultar el BCV')));
    request.on('error', fail);
  });
}

async function fetchJson(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Proveedor de respaldo respondió HTTP ' + response.status);
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) throw new Error('El respaldo no devolvió JSON');
    return await response.json();
  } finally { clearTimeout(timer); }
}

function htmlToPlainText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCodeRate(plainText, code) {
  const expression = new RegExp('\\b' + code + '\\s+([0-9]{1,3}(?:\\.[0-9]{3})*,[0-9]{4,8}|[0-9]+,[0-9]{4,8})\\b', 'i');
  const match = plainText.match(expression);
  if (!match) return null;
  return positiveFinite(Number(match[1].replace(/\./g, '').replace(',', '.')));
}

function parseFechaValor(plainText) {
  const match = plainText.match(/Fecha\s+Valor:\s*([A-Za-zÁÉÍÓÚáéíóúñÑ]+,\s*\d{1,2}\s+(?:de\s+)?[A-Za-zÁÉÍÓÚáéíóúñÑ]+\s+(?:de\s+)?\d{4})/i);
  return match ? match[1].trim() : '';
}

export default async function handler(req, res) {
  setApiHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ error: 'Método no permitido' });
  }

  try {
    const html = await fetchHtml('https://www.bcv.org.ve/');
    const plainText = htmlToPlainText(html);
    const rates = {
      usd: parseCodeRate(plainText, 'USD'),
      eur: parseCodeRate(plainText, 'EUR'),
      cny: parseCodeRate(plainText, 'CNY'),
      try: parseCodeRate(plainText, 'TRY'),
      rub: parseCodeRate(plainText, 'RUB')
    };
    if (!rates.usd) throw new Error('No se pudo validar la tasa USD publicada por el BCV');

    return res.status(200).json({
      source: 'BCV (Oficial)',
      fechaValor: parseFechaValor(plainText),
      last_update: new Date().toISOString(),
      ...rates
    });
  } catch (primaryError) {
    try {
      const [usdData, eurData] = await Promise.all([
        fetchJson('https://ve.dolarapi.com/v1/dolares/oficial'),
        fetchJson('https://ve.dolarapi.com/v1/euros/oficial')
      ]);
      const usd = positiveFinite(usdData && usdData.promedio);
      const eur = positiveFinite(eurData && eurData.promedio);
      if (!usd || !eur) throw new Error('El proveedor de respaldo devolvió tasas inválidas');

      return res.status(200).json({
        source: 'DolarAPI (Respaldo)',
        fechaValor: usdData.fechaActualizacion || '',
        last_update: new Date().toISOString(),
        usd, eur, cny: null, try: null, rub: null
      });
    } catch (fallbackError) {
      console.error('BCV y respaldo no disponibles:', fallbackError.message);
      return res.status(502).json({ error: 'No se pudieron obtener tasas oficiales verificables' });
    }
  }
}
