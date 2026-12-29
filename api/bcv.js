import https from 'node:https';
import tls from 'node:tls';
import { X509Certificate } from 'node:crypto';
import bcvIntermediateCa from './_lib/bcv-sectigo-ov-r36.cjs';
import zlib from 'node:zlib';
import marketUtils from './_lib/market.cjs';
import bcvParser from './_lib/bcv-parser.cjs';
const { positiveFinite } = marketUtils;
const { parseRateFromHtml, parseFechaValor } = bcvParser;

const ALLOWED_HOSTS = new Set(['www.bcv.org.ve', 'bcv.org.ve']);
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
const BCV_INTERMEDIATE_SHA256 = '65:42:D1:76:BE:D5:0F:19:3C:0C:E2:97:AE:44:EC:D8:A0:A8:6B:EC:2E:DE:68:27:69:34:40:59:B4:E7:85:30';
let bcvAgent = null;

function getBcvAgent() {
  if (bcvAgent) return bcvAgent;
  const certificate = new X509Certificate(bcvIntermediateCa);
  if (certificate.fingerprint256.toUpperCase() !== BCV_INTERMEDIATE_SHA256 ||
      certificate.ca !== true ||
      !certificate.subject.includes('Sectigo Public Server Authentication CA OV R36')) {
    throw new Error('El certificado intermedio fijado para el BCV no coincide con su huella esperada');
  }
  // Trust only the pinned issuing CA in addition to Node's normal public roots.
  // This agent is used exclusively for the allow-listed BCV hosts below.
  bcvAgent = new https.Agent({
    ca: [...tls.rootCertificates, bcvIntermediateCa],
    rejectUnauthorized: true,
    minVersion: 'TLSv1.2',
    keepAlive: true
  });
  return bcvAgent;
}

function setApiHeaders(res) {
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

    let agent;
    try { agent = getBcvAgent(); }
    catch (error) { fail(error); return; }

    const request = https.get(url, {
      agent,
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


export default async function handler(req, res) {
  setApiHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ error: 'Método no permitido' });
  }

  try {
    let officialData = null;
    const officialHosts = ['https://www.bcv.org.ve/', 'https://bcv.org.ve/'];
    const primaryErrors = [];

    for (const officialUrl of officialHosts) {
      try {
        const html = await fetchHtml(officialUrl);
        const rates = {
          usd: parseRateFromHtml(html, 'USD'),
          eur: parseRateFromHtml(html, 'EUR'),
          cny: parseRateFromHtml(html, 'CNY'),
          try: parseRateFromHtml(html, 'TRY'),
          rub: parseRateFromHtml(html, 'RUB')
        };
        if (!rates.usd) throw new Error('No se pudo extraer la tasa USD del bloque oficial del BCV');
        officialData = {
          source: 'BCV (Oficial)',
          fechaValor: parseFechaValor(html),
          fetched_at: new Date().toISOString(),
          ...rates
        };
        break;
      } catch (hostError) {
        primaryErrors.push(hostError.message);
        console.warn('No se pudo consultar el host oficial del BCV:', hostError.message);
      }
    }

    if (!officialData) {
      throw new Error(primaryErrors.join(' | ') || 'No se pudo consultar el BCV');
    }

    officialData.last_update = officialData.fetched_at;
    return res.status(200).json(officialData);
  } catch (primaryError) {
    console.warn('Fuente oficial BCV no disponible; se intenta respaldo:', primaryError.message);
    try {
      const [usdData, eurData] = await Promise.all([
        fetchJson('https://ve.dolarapi.com/v1/dolares/oficial'),
        fetchJson('https://ve.dolarapi.com/v1/euros/oficial')
      ]);
      const usd = positiveFinite(usdData && usdData.promedio);
      const eur = positiveFinite(eurData && eurData.promedio);
      if (!usd || !eur) throw new Error('El proveedor de respaldo devolvió tasas inválidas');

      const fetchedAt = new Date().toISOString();
      return res.status(200).json({
        source: 'DolarAPI (Respaldo)',
        fechaValor: null,
        provider_updated_at: usdData.fechaActualizacion || null,
        fetched_at: fetchedAt,
        last_update: fetchedAt,
        usd, eur, cny: null, try: null, rub: null
      });
    } catch (fallbackError) {
      console.error('BCV y respaldo no disponibles:', fallbackError.message);
      return res.status(502).json({ error: 'No se pudieron obtener tasas oficiales verificables' });
    }
  }
}
