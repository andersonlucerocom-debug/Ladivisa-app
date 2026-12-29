/* =====================================================================
   CONFIGURACIÓN — edita estos valores antes de publicar
   ===================================================================== */
const CONFIG = {
  siteUrl: 'https://ladivisa-app.vercel.app',
  contactEmail: 'andersonlucero.com+ladivisa@gmail.com',           // ← tu correo para alianzas / publicidad
  whatsappNumber: '',                               // ← opcional: formato internacional sin "+", ej. 584121234567
  binanceUrl: 'https://www.binance.com/es/p2p' // ← enlace externo a Binance P2P
};

/* Prefijo de las rutas /api: en local (file://) se usa el sitio publicado para poder probar */
const API_BASE = window.location.protocol === 'file:' ? 'https://ladivisa-app.vercel.app' : '';

/* =====================================================================
   DATOS BASE
   ===================================================================== */
const $ = (id) => document.getElementById(id);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const CURRENCIES = [
  {code:'VES', name:'Bolívares (Bs)', flag:'🇻🇪'},
  {code:'USD', name:'Dólar Oficial', flag:'🇺🇸'},
  {code:'USD_PAR', name:'Dólar Paralelo', flag:'💱'},
  {code:'USD_PROM', name:'Dólar Promedio', flag:'⚖️'},
  {code:'EUR', name:'Euro Oficial', flag:'🇪🇺'},
  {code:'CNY', name:'Yuan Chino', flag:'🇨🇳'},
  {code:'TRY', name:'Lira Turca', flag:'🇹🇷'},
  {code:'RUB', name:'Rublo Ruso', flag:'🇷🇺'},
  {code:'USDT', name:'USDT · Tether', flag:'₮'},
  {code:'USDC', name:'USDC · USD Coin', flag:'Ⓤ'},
  {code:'BRL', name:'Real Brasileño', flag:'🇧🇷'},
  {code:'CLP', name:'Peso Chileno', flag:'🇨🇱'},
  {code:'MXN', name:'Peso Mexicano', flag:'🇲🇽'},
  {code:'PEN', name:'Sol Peruano', flag:'🇵🇪'},
  {code:'COP', name:'Peso Colombiano', flag:'🇨🇴'},
  {code:'DOP', name:'Peso Dominicano', flag:'🇩🇴'},
  {code:'ARS', name:'Peso Argentino', flag:'🇦🇷'},
  {code:'UYU', name:'Peso Uruguayo', flag:'🇺🇾'}
];
const byCode = (code) => CURRENCIES.find(c => c.code === code);

/* Etiquetas cortas para la tasa unitaria */
const SHORT_LABEL = { VES:'Bs', USD:'USD', USD_PAR:'USD Paralelo', USD_PROM:'USD Promedio', USDT:'USDT', USDC:'USDC' };
const shortLabel = (code) => SHORT_LABEL[code] || code;

/* Símbolos que se muestran en los botones rápidos */
const SYMBOLS = { VES:'Bs', USD:'$', USD_PAR:'$', USD_PROM:'$', EUR:'€', CNY:'¥', TRY:'₺', RUB:'₽', USDT:'₮', USDC:'$', BRL:'R$', CLP:'$', MXN:'$', PEN:'S/', COP:'$', DOP:'RD$', ARS:'$', UYU:'$U' };
const symbolFor = (code) => SYMBOLS[code] || '';

/* Montos rápidos según el tamaño típico de cada moneda */
const BIG = [1000, 5000, 10000, 20000, 50000, 100000];
const PRESETS = { VES:[100, 500, 1000, 5000, 10000, 50000], COP:BIG, CLP:BIG, ARS:BIG, default:[1, 5, 10, 20, 50, 100] };

/* Tarjetas de tasas */
const MAIN_CARDS = [
  {key:'bcv',      code:'USD',      flag:'🇺🇸', name:'Dólar Oficial'},
  {key:'paralelo', code:'USD_PAR',  flag:'💱', name:'Dólar Paralelo'},
  {key:'prom',     code:'USD_PROM', flag:'⚖️', name:'Dólar Promedio'},
  {key:'eur',      code:'EUR',      flag:'🇪🇺', name:'Euro Oficial'},
  {key:'usdt',     code:'USDT',     flag:'₮',  name:'USDT · Tether'},
  {key:'usdc',     code:'USDC',     flag:'Ⓤ',  name:'USDC · USD Coin'}
];
const EXTRA_CARDS = [
  {key:'cny', code:'CNY', flag:'🇨🇳', name:'Yuan Chino'},
  {key:'try', code:'TRY', flag:'🇹🇷', name:'Lira Turca'},
  {key:'rub', code:'RUB', flag:'🇷🇺', name:'Rublo Ruso'},
  {key:'brl', code:'BRL', flag:'🇧🇷', name:'Real Brasileño'},
  {key:'clp', code:'CLP', flag:'🇨🇱', name:'Peso Chileno'},
  {key:'mxn', code:'MXN', flag:'🇲🇽', name:'Peso Mexicano'},
  {key:'pen', code:'PEN', flag:'🇵🇪', name:'Sol Peruano'},
  {key:'cop', code:'COP', flag:'🇨🇴', name:'Peso Colombiano'},
  {key:'dop', code:'DOP', flag:'🇩🇴', name:'Peso Dominicano'},
  {key:'ars', code:'ARS', flag:'🇦🇷', name:'Peso Argentino'},
  {key:'uyu', code:'UYU', flag:'🇺🇾', name:'Peso Uruguayo'}
];
const FIAT_FROM_USD = ['CNY','TRY','RUB','MXN','PEN','COP','ARS','UYU','BRL','CLP','DOP'];
const DOLLAR_LIKE = ['USD','USD_PAR','USD_PROM','USDT','USDC'];

/* Estado */
let activeFromCode = 'USD';
let activeToCode = 'VES';
let rates = { VES: 1 };
let raw = { bcv:null, paralelo:null, eur:null, usdt:null, usdc:null };
let globalFiatRates = {};
let globalFiatMeta = { source: '', last_update: null };
let sourceStale = { market: false, crypto: false, global: false };
let errors = [];
let lastEdited = 'from';
let settled = false;       // true cuando ya terminó al menos un intento de carga
let isRefreshing = false;
let lastRefreshAt = 0;

/* Almacenamiento seguro */
const store = {
  get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
  set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
};

/* =====================================================================
   FORMATO Y LECTURA DE NÚMEROS
   ===================================================================== */
function fmt(n, min = 2, max = 2){
  if(n === null || n === undefined || isNaN(n)) return '—';
  return Number(n).toLocaleString('de-DE', {minimumFractionDigits:min, maximumFractionDigits:max});
}
/* Más decimales cuando el valor es pequeño (ej. pesos colombianos en Bs) */
function fmtSmart(n){
  if(n === null || n === undefined || isNaN(n)) return '—';
  const a = Math.abs(n);
  if(a === 0) return fmt(0);
  if(a >= 1) return fmt(n, 2, 2);
  if(a >= 0.01) return fmt(n, 2, 4);
  return fmt(n, 2, 6);
}
function fmtInt(n){ return Number(n).toLocaleString('de-DE', {maximumFractionDigits:0}); }

function fmtDate(iso){
  if(!iso) return '';
  try{ return new Date(iso).toLocaleString('es-VE', {day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}); }
  catch(e){ return iso; }
}

/* Lectura de un campo ya formateado en es-VE: "1.234.567,89" → 1234567.89 */
function parseVE(str){
  const s = String(str || '').replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}
/* Lectura inteligente de textos pegados o ya formateados: entiende 1.234,56 / 1,234.56 / Bs 1500 / $1.500 */
function parseSmart(str){
  if(str === null || str === undefined) return 0;
  let s = String(str).replace(/[^\d.,]/g, '');
  if(!s) return 0;
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  if(lastDot > -1 && lastComma > -1){
    // Gana como decimal el separador que aparece al final
    if(lastComma > lastDot){ s = s.replace(/\./g, '').replace(',', '.'); }
    else { s = s.replace(/,/g, ''); }
  } else if(lastComma > -1){
    const parts = s.split(',');
    if(parts.length > 2){ s = parts.join(''); }                                   // 1,234,567
    else if(parts[1].length === 3 && parts[0].length >= 1 && parts[0].length <= 3 && parts[0] !== '0'){ s = parts.join(''); } // 1,500 pegado desde EE.UU.
    else { s = parts[0] + '.' + parts[1]; }                                      // 12,50
  } else if(lastDot > -1){
    const parts = s.split('.');
    if(parts.length > 2){ s = parts.join(''); }                                   // 1.234.567
    else if(parts[1].length === 3 && parts[0].length >= 1 && parts[0].length <= 3 && parts[0] !== '0'){ s = parts.join(''); } // 1.500 (formato VE)
    // si no, es decimal: 12.5
  }
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}
/* Número → texto editable en es-VE sin ceros finales (1500.5 → "1500,5") */
function rawString(n){
  if(!n || !isFinite(n)) return '';
  return n.toFixed(6).replace(/\.?0+$/, '').replace('.', ',');
}

/* Campos de monto: siempre en formato es-VE (puntos de miles, coma decimal) */
const MAX_INT_DIGITS = 15, MAX_DEC_DIGITS = 6;
function readField(el){ return parseVE(el.value); }

/* Ajusta el tamaño de letra para que el monto completo (con decimales) quepa sin cortarse */
let fitCtx = null;
try{ fitCtx = document.createElement('canvas').getContext('2d'); }catch(e){}
function fitAmount(el){
  if(!el || !fitCtx) return;
  const cs = getComputedStyle(el);
  const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
  if(!(avail > 0)) return;
  const MAX = 26, MIN = 12;
  const text = el.value || '0';
  let size = MIN;
  for(let candidate = MAX; candidate >= MIN; candidate -= 2){
    fitCtx.font = cs.fontWeight + ' ' + candidate + 'px ' + cs.fontFamily;
    if(fitCtx.measureText(text).width <= avail){ size = candidate; break; }
  }
  el.classList.remove('amount-size-26','amount-size-24','amount-size-22','amount-size-20','amount-size-18','amount-size-16','amount-size-14','amount-size-12');
  el.classList.add('amount-size-' + size);
}
function fitAllAmounts(){ fitAmount($('fromAmount')); fitAmount($('toAmount')); }

function setFormatted(el, n){
  el.value = (n === null || n === undefined || isNaN(n)) ? '—' : fmtSmart(n);
  el._prevValue = el.value;
  fitAmount(el);
}

/* Formato en vivo mientras se escribe: agrega puntos de miles, admite una sola coma decimal
   y calcula dónde debe quedar el cursor para que no salte.
   value: texto del input · caret: posición del cursor (null = al final) · typedDot: la última tecla fue "." */
function liveFormat(value, caret, typedDot){
  let v = String(value);
  const c = Math.max(0, Math.min(caret == null ? v.length : caret, v.length));
  // Un punto escrito a mano se interpreta como coma decimal
  if(typedDot && c > 0 && v[c - 1] === '.') v = v.slice(0, c - 1) + ',' + v.slice(c);

  let int = '', dec = '', hasComma = false, sig = 0;   // sig = caracteres significativos (dígitos y coma) antes del cursor
  for(let i = 0; i < v.length; i++){
    const ch = v[i];
    let keep = false;
    if(ch >= '0' && ch <= '9'){
      if(!hasComma){ if(int.length < MAX_INT_DIGITS){ int += ch; keep = true; } }
      else if(dec.length < MAX_DEC_DIGITS){ dec += ch; keep = true; }
    } else if(ch === ',' && !hasComma){ hasComma = true; keep = true; }
    if(keep && i < c) sig++;
  }
  // Quita ceros a la izquierda ("05" → "5")
  let zeros = 0;
  while(int.length > 1 && int[0] === '0'){ int = int.slice(1); zeros++; }
  sig -= Math.min(zeros, sig);
  // Coma sin entero → "0,"
  if(int === '' && hasComma){ int = '0'; if(sig > 0) sig++; }
  if(int === '') return { text: '', caret: 0 };

  const text = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (hasComma ? ',' + dec : '');
  // El cursor queda justo después del sig-ésimo carácter significativo (los puntos no cuentan)
  let pos = 0, seen = 0;
  while(pos < text.length && seen < sig){ if(text[pos] !== '.') seen++; pos++; }
  return { text: text, caret: pos };
}

/* =====================================================================
   AVISOS (TOAST) Y PORTAPAPELES
   ===================================================================== */
let toastTimer;
function toast(msg){
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
async function copyToClipboard(text){
  try{
    if(navigator.clipboard && window.isSecureContext){ await navigator.clipboard.writeText(text); return true; }
  }catch(e){}
  try{
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.className = 'clipboard-fallback';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  }catch(e){ return false; }
}

/* =====================================================================
   SELECCIÓN DE MONEDAS
   ===================================================================== */
function saveSelection(){ store.set('ladivisa_sel', JSON.stringify({from:activeFromCode, to:activeToCode})); }
function loadSelection(){
  try{
    const s = JSON.parse(store.get('ladivisa_sel') || 'null');
    if(s && byCode(s.from) && byCode(s.to)){ activeFromCode = s.from; activeToCode = s.to; }
  }catch(e){}
}

function applySelectionUI(){
  const f = byCode(activeFromCode), t = byCode(activeToCode);
  $('flagFrom').textContent = f.flag; $('selectedNameFrom').textContent = f.name;
  $('flagTo').textContent = t.flag;   $('selectedNameTo').textContent = t.name;
  document.querySelectorAll('#selectOptionsFrom .select-item').forEach(el => el.setAttribute('aria-selected', el.dataset.code === activeFromCode ? 'true' : 'false'));
  document.querySelectorAll('#selectOptionsTo .select-item').forEach(el => el.setAttribute('aria-selected', el.dataset.code === activeToCode ? 'true' : 'false'));
  renderFastBills();
  updateUnitRate();
  saveSelection();
}

function renderFastBills(){
  const box = $('fastBills');
  const sym = symbolFor(activeFromCode);
  const list = PRESETS[activeFromCode] || PRESETS.default;
  box.replaceChildren();
  list.forEach(n => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bill-btn';
    b.textContent = sym + (sym.length > 1 ? ' ' : '') + fmtInt(n);
    b.setAttribute('aria-label', 'Poner ' + fmtInt(n) + ' ' + byCode(activeFromCode).name);
    b.addEventListener('click', () => setFastBill(n));
    box.appendChild(b);
  });
}
function setFastBill(amount){
  setFormatted($('fromAmount'), amount);
  lastEdited = 'from';
  updateConverter();
}

function closeDropdowns(){
  ['From','To'].forEach(s => {
    $('selectOptions' + s).classList.add('select-hide');
    $('selectedBox' + s).classList.remove('active');
    $('selectedBox' + s).setAttribute('aria-expanded', 'false');
  });
}

function setupDropdown(side){
  const isFrom = side === 'From';
  const trigger = $('dropdownTrigger' + side);
  const box = $('selectedBox' + side);
  const list = $('selectOptions' + side);

  list.replaceChildren();
  CURRENCIES.forEach(c => {
    const item = document.createElement('div');
    item.className = 'select-item';
    item.setAttribute('role', 'option');
    item.setAttribute('tabindex', '-1');
    item.dataset.code = c.code;
    const flag = document.createElement('span');
    flag.className = 'flag-mini';
    flag.textContent = c.flag;
    const label = document.createTextNode(' ' + c.name);
    item.append(flag, label);
    const choose = (e) => {
      e.stopPropagation();
      if(isFrom){ activeFromCode = c.code; } else { activeToCode = c.code; }
      closeDropdowns();
      lastEdited = 'from';
      applySelectionUI();
      updateConverter();
      box.focus();
    };
    item.addEventListener('click', choose);
    item.addEventListener('keydown', (e) => {
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); choose(e); }
      else if(e.key === 'ArrowDown'){ e.preventDefault(); (item.nextElementSibling || item).focus(); }
      else if(e.key === 'ArrowUp'){ e.preventDefault(); (item.previousElementSibling || item).focus(); }
      else if(e.key === 'Escape'){ closeDropdowns(); box.focus(); }
    });
    list.appendChild(item);
  });

  const toggle = () => {
    const wasHidden = list.classList.contains('select-hide');
    closeDropdowns();
    if(wasHidden){
      list.classList.remove('select-hide');
      box.classList.add('active');
      box.setAttribute('aria-expanded', 'true');
      const sel = list.querySelector('[aria-selected="true"]');
      if(sel){ list.scrollTop = Math.max(0, sel.offsetTop - 60); }
    }
  };
  trigger.addEventListener('click', toggle);
  box.addEventListener('keydown', (e) => {
    if(e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown'){
      e.preventDefault();
      if(list.classList.contains('select-hide')) toggle();
      const sel = list.querySelector('[aria-selected="true"]') || list.firstElementChild;
      if(sel) sel.focus();
    } else if(e.key === 'Escape'){ closeDropdowns(); }
  });
}

document.addEventListener('click', (e) => {
  if(!$('dropdownTriggerFrom').contains(e.target) && !$('dropdownTriggerTo').contains(e.target)) closeDropdowns();
});

/* =====================================================================
   CONVERSIÓN
   ===================================================================== */
function convert(amount, fromCode, toCode){
  const rf = rates[fromCode], rt = rates[toCode];
  if(!rf || !rt || isNaN(amount)) return null;
  return (amount * rf) / rt;
}

/* Tasa unitaria de la conversión actual (ej. "1 USD = 485,20 Bs") */
function updateUnitRate(){
  const el = $('unitRate');
  if(!el) return;
  const r = convert(1, activeFromCode, activeToCode);
  if(r === null || !isFinite(r)){
    el.textContent = settled ? 'Tasa no disponible para este par' : 'Cargando tasa…';
    return;
  }
  el.replaceChildren();
  el.append(document.createTextNode('1 ' + shortLabel(activeFromCode) + ' = '));
  const value = document.createElement('strong');
  value.textContent = fmtSmart(r);
  el.append(value, document.createTextNode(' ' + shortLabel(activeToCode)));
}

function updateConverter(){
  const fromEl = $('fromAmount'), toEl = $('toAmount');
  if(lastEdited === 'from'){
    const result = convert(readField(fromEl), activeFromCode, activeToCode);
    setFormatted(toEl, result);
  } else {
    const result = convert(readField(toEl), activeToCode, activeFromCode);
    setFormatted(fromEl, result);
  }
  updateUnitRate();
}

function wireAmountInput(el, which){
  el._dirty = false;
  el._prevValue = el.value;

  el.addEventListener('focus', () => {
    el._dirty = false;
    el._prevValue = el.value;
    const n = readField(el);
    // Versión editable: ya con puntos de miles, sin ceros decimales sobrantes
    el.value = n ? liveFormat(rawString(n), null, false).text : '';
    fitAmount(el);
    setTimeout(() => { try{ el.select(); }catch(e){} }, 0);
  });

  // Guarda cómo estaba el campo justo antes de cada cambio (para borrar sobre los puntos de miles)
  el.addEventListener('beforeinput', () => {
    el._pre = { value: el.value, start: el.selectionStart, end: el.selectionEnd };
  });

  el.addEventListener('input', (e) => {
    let v = el.value, c = el.selectionStart;
    const pre = el._pre; el._pre = null;
    if(pre && pre.start === pre.end){
      // Borrar un punto de miles borra el dígito que lo acompaña, en vez de "no hacer nada"
      if(e.inputType === 'deleteContentBackward' && pre.start > 1 && pre.value[pre.start - 1] === '.'){
        v = pre.value.slice(0, pre.start - 2) + pre.value.slice(pre.start);
        c = pre.start - 2;
      } else if(e.inputType === 'deleteContentForward' && pre.value[pre.start] === '.'){
        v = pre.value.slice(0, pre.start) + pre.value.slice(pre.start + 2);
        c = pre.start;
      }
    }
    const f = liveFormat(v, c, e.data === '.');
    el.value = f.text;
    try{ el.setSelectionRange(f.caret, f.caret); }catch(err){}
    el._dirty = true;
    lastEdited = which;
    updateConverter();
    fitAmount(el);
  });

  el.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text');
    const f = liveFormat(rawString(parseSmart(text)), null, false);
    el.value = f.text;
    try{ el.setSelectionRange(f.caret, f.caret); }catch(err){}
    el._dirty = true;
    lastEdited = which;
    updateConverter();
    fitAmount(el);
  });

  el.addEventListener('blur', () => {
    if(!el._dirty){            // solo tocó el campo: se restaura tal cual estaba
      el.value = el._prevValue;
      fitAmount(el);
      return;
    }
    setFormatted(el, readField(el));
    if(lastEdited === which) updateConverter();
  });

  el.addEventListener('keydown', (e) => { if(e.key === 'Enter') el.blur(); });
}

$('swapBtn').addEventListener('click', () => {
  const v2 = readField($('toAmount'));
  const tmp = activeFromCode; activeFromCode = activeToCode; activeToCode = tmp;
  applySelectionUI();
  setFormatted($('fromAmount'), v2);
  lastEdited = 'from';
  updateConverter();
});

$('resetBtn').addEventListener('click', () => {
  setFormatted($('fromAmount'), 1);
  lastEdited = 'from';
  updateConverter();
});

/* =====================================================================
   COMPARTIR / COTIZACIÓN MÚLTIPLE
   ===================================================================== */
function currentShareText(){
  const f = byCode(activeFromCode), t = byCode(activeToCode);
  const sourceFor = code => {
    if(code === 'USD') return raw.bcv?.source;
    if(code === 'EUR') return raw.eur?.source;
    if(code === 'USD_PAR') return raw.paralelo?.source;
    if(code === 'USDT' || code === 'USDC'){
      const item = code === 'USDT' ? raw.usdt : raw.usdc;
      const conversionSource = raw.paralelo?.source || raw.bcv?.source;
      return [item?.source, conversionSource ? 'conversión VES/USD: ' + conversionSource : ''].filter(Boolean).join(' · ');
    }
    if(FIAT_FROM_USD.includes(code)) return globalFiatMeta.source;
    return '';
  };
  const details = [sourceFor(activeFromCode), sourceFor(activeToCode)].filter(Boolean);
  const uniqueDetails = [...new Set(details)];
  const sourceLine = uniqueDetails.length ? '\nFuentes: ' + uniqueDetails.join(' · ') : '';
  return `💱 La Divisa\n${symbolFor(activeFromCode)} ${$('fromAmount').value} ${f.name} = ${symbolFor(activeToCode)} ${$('toAmount').value} ${t.name}${sourceLine}\nTasas referenciales · ${CONFIG.siteUrl}`;
}

function buildQuote(){
  const code = activeFromCode;
  const amount = readField($('fromAmount'));
  const officialSource = raw.bcv?.source || 'Fuente oficial no disponible';
  const officialLabel = officialSource === 'BCV (Oficial)' ? 'BCV oficial' : officialSource;
  const parallelLabel = raw.paralelo?.source || 'Referencia paralela';
  const tiers = [
    [officialLabel, rates.USD],
    [parallelLabel, rates.USD_PAR],
    ['Promedio de referencias', rates.USD_PROM]
  ].filter(t => t[1]);
  if(!amount || !tiers.length || !rates[code]) return null;

  const when = new Date().toLocaleString('es-VE', {day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit'});
  const sym = symbolFor(code);
  const lines = ['💱 *Cotización La Divisa*', '🕒 ' + when, ''];

  if(DOLLAR_LIKE.includes(code)){
    lines.push(`*${sym}${fmt(amount)}* equivalen a:`);
    tiers.forEach(([label, rate]) => lines.push(`${label} (${fmt(rate)}): *Bs ${fmt(amount * rate)}*`));
  } else {
    const bs = amount * rates[code];
    const origin = code === 'VES' ? `*Bs ${fmt(amount)}*` : `*${sym} ${fmt(amount)}* (${byCode(code).name})`;
    if(code !== 'VES') lines.push(`${origin} = *Bs ${fmt(bs)}*`, '');
    else lines.push(`${origin} equivalen a:`);
    tiers.forEach(([label, rate]) => lines.push(`${label} (${fmt(rate)}): *$${fmt(bs / rate)}*`));
  }
  lines.push('', '_Tasas referenciales · fuentes visibles en La Divisa_', CONFIG.siteUrl);
  return lines.join('\n');
}

$('quoteBtn').addEventListener('click', async () => {
  const q = buildQuote();
  if(!q){ toast('Escribe un monto y espera a que carguen las tasas'); return; }
  const ok = await copyToClipboard(q);
  toast(ok ? '✔ Cotización copiada. Pégala en WhatsApp' : 'No se pudo copiar');
});

$('waBtn').addEventListener('click', () => {
  const q = buildQuote();
  if(!q){ toast('Escribe un monto y espera a que carguen las tasas'); return; }
  window.open('https://wa.me/?text=' + encodeURIComponent(q), '_blank', 'noopener');
});

$('copyNumberBtn').addEventListener('click', async () => {
  const el = $('toAmount');
  if(el.value === '—'){ toast('Aún no hay resultado'); return; }
  const n = readField(el);
  const clean = String(+n.toFixed(6));
  const ok = await copyToClipboard(clean);
  toast(ok ? '✔ Número copiado: ' + clean : 'No se pudo copiar');
});

$('copyTextBtn').addEventListener('click', async () => {
  const text = currentShareText();
  if(navigator.share){
    try{ await navigator.share({title:'La Divisa', text}); return; }
    catch(e){ if(e && e.name === 'AbortError') return; }
  }
  const ok = await copyToClipboard(text);
  toast(ok ? '✔ Conversión copiada' : 'No se pudo copiar');
});

/* =====================================================================
   TARJETAS DE TASAS (interactivas)
   ===================================================================== */
function buildCards(){
  const make = (d, container) => {
    const card = document.createElement('div');
    card.className = 'rate-card is-loading';
    card.id = 'card-' + d.code;
    card.dataset.code = d.code;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', 'Convertir ' + d.name);

    const left = document.createElement('div');
    left.className = 'rate-left';
    const flag = document.createElement('div');
    flag.className = 'flag';
    flag.setAttribute('aria-hidden', 'true');
    flag.textContent = d.flag;

    const info = document.createElement('div');
    info.className = 'rate-info';
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = d.name;
    const sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = ' ';
    info.append(name, sub);
    left.append(flag, info);

    const right = document.createElement('div');
    right.className = 'rate-right';
    const value = document.createElement('div');
    value.className = 'rate-value';
    value.textContent = ' ';
    const delta = document.createElement('div');
    delta.className = 'rate-delta';
    delta.textContent = ' ';
    right.append(value, delta);
    card.append(left, right);
    const go = () => selectFromCard(d.code);
    card.addEventListener('click', go);
    card.addEventListener('keydown', (e) => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); go(); } });
    container.appendChild(card);
  };
  MAIN_CARDS.forEach(d => make(d, $('mainGrid')));
  EXTRA_CARDS.forEach(d => make(d, $('extraGrid')));
}

function selectFromCard(code){
  activeFromCode = code;
  if(activeToCode === code) activeToCode = code === 'VES' ? 'USD' : 'VES';
  lastEdited = 'from';
  applySelectionUI();
  updateConverter();
  const target = $('convertidor');
  target.scrollIntoView({behavior: reduceMotion ? 'auto' : 'smooth', block:'start'});
  target.classList.add('pulse');
  setTimeout(() => target.classList.remove('pulse'), 1100);
}

/* Seguimiento de variación (compara contra la lectura anterior guardada) */
function updateDeltaTracker(key, newValue){
  if(newValue === null || newValue === undefined || isNaN(newValue)) return null;
  const curS = store.get(key + '_current');
  if(curS === null){
    store.set(key + '_current', newValue); store.set(key + '_prev', newValue);
    return {prev:null, current:newValue};
  }
  const cur = parseFloat(curS);
  if(cur !== newValue){
    store.set(key + '_prev', cur); store.set(key + '_current', newValue);
    return {prev:cur, current:newValue};
  }
  const prevS = store.get(key + '_prev');
  return {prev: prevS !== null ? parseFloat(prevS) : cur, current:newValue};
}

function setDeltaUI(card, deltaEl, t){
  if(!t || t.prev === null || t.prev === undefined){ deltaEl.className = 'rate-delta'; deltaEl.textContent = ''; card.dataset.trend = 'flat'; return; }
  const diff = t.current - t.prev;
  if(Math.abs(diff) < 1e-9){
    deltaEl.className = 'rate-delta flat'; deltaEl.textContent = 'Sin cambios'; card.dataset.trend = 'flat'; return;
  }
  const up = diff > 0;
  const pct = (diff / t.prev) * 100;
  deltaEl.className = 'rate-delta ' + (up ? 'up' : 'down');
  deltaEl.textContent = (up ? '▲ ' : '▼ ') + fmtSmart(Math.abs(diff)) + ' Bs · ' + fmt(Math.abs(pct)) + '%';
  card.dataset.trend = up ? 'up' : 'down';
}

function subFor(d){
  const sourceLabel = (item, fallback) => {
    if(!item) return 'Sin datos';
    const source = item.source || fallback;
    const when = fmtDate(item.fetched_at || item.last_update);
    const providerWhen = item.provider_updated_at && Number.isFinite(Date.parse(item.provider_updated_at))
      ? fmtDate(item.provider_updated_at) : '';
    return [source, when ? 'consultado ' + when : 'hora no disponible',
      providerWhen ? 'proveedor ' + providerWhen : ''].filter(Boolean).join(' · ');
  };
  const stalePrefix = (section) => sourceStale[section] ? 'Último dato disponible · ' : '';
  switch(d.key){
    case 'bcv':
      return stalePrefix('market') + sourceLabel(raw.bcv, 'Fuente oficial') +
        (raw.fechaValor ? ' · fecha valor ' + raw.fechaValor : '');
    case 'eur':
      return stalePrefix('market') + sourceLabel(raw.eur, 'Fuente oficial') +
        (raw.fechaValor ? ' · fecha valor ' + raw.fechaValor : '');
    case 'paralelo':
      return stalePrefix('market') + sourceLabel(raw.paralelo, 'Mercado P2P') +
        (raw.paralelo?.methodology ? ' · referencia calculada' : '');
    case 'prom':
      return 'Media aritmética entre referencia oficial y referencia paralela disponible';
    case 'usdt':
      return stalePrefix('crypto') + sourceLabel(raw.usdt, 'Fuente cripto') + ' · convertido con ' + (raw.paralelo?.source || raw.bcv?.source || 'referencia VES/USD');
    case 'usdc':
      return stalePrefix('crypto') + sourceLabel(raw.usdc, 'Fuente cripto') + ' · convertido con ' + (raw.paralelo?.source || raw.bcv?.source || 'referencia VES/USD');
    case 'cny': case 'try': case 'rub':
      if(raw[d.key]) return stalePrefix('market') + (raw.bcv?.source || 'BCV') + (raw.fechaValor ? ' · fecha valor ' + raw.fechaValor : '');
      return stalePrefix('global') + sourceLabel(globalFiatMeta, 'Fuente internacional');
    default:
      return stalePrefix('global') + sourceLabel(globalFiatMeta, 'Fuente internacional');
  }
}

function renderCards(){
  [...MAIN_CARDS, ...EXTRA_CARDS].forEach(d => {
    const card = $('card-' + d.code);
    if(!card) return;
    const valEl = card.querySelector('.rate-value');
    const subEl = card.querySelector('.sub');
    const dEl = card.querySelector('.rate-delta');
    const price = rates[d.code];

    if(price === undefined || price === null || isNaN(price)){
      if(!settled) return; // sigue cargando: se mantiene el skeleton
      card.classList.remove('is-loading');
      card.classList.add('is-empty');
      valEl.textContent = '—';
      subEl.textContent = (d.key === 'bcv' || d.key === 'paralelo' || d.key === 'eur') ? subFor(d) : 'No disponible ahora';
      dEl.className = 'rate-delta'; dEl.textContent = '';
      card.dataset.trend = 'flat';
      return;
    }
    card.classList.remove('is-loading', 'is-empty');
    valEl.textContent = fmtSmart(price);
    subEl.textContent = subFor(d);
    setDeltaUI(card, dEl, updateDeltaTracker(d.key, price));
  });
}

function renderGapAndSummary(){
  const b = raw.bcv?.price, p = raw.paralelo?.price;
  if(b && p){
    const gap = ((p - b) / b) * 100;
    $('gapValue').textContent = (gap >= 0 ? '↑ ' : '↓ ') + fmt(Math.abs(gap)) + '%';
  } else {
    $('gapValue').textContent = '—';
  }

  const parts = [];
  if(b){
    const today = new Date().toLocaleDateString('es-VE', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
    parts.push(`Hoy, ${today}, la referencia oficial del dólar se muestra en Bs ${fmt(b)}.`);
  }
  if(p){
    const source = raw.paralelo?.source || 'fuente no identificada';
    parts.push(`La referencia paralela publicada por ${source} se muestra en Bs ${fmt(p)}.`);
  }
  if(rates.USD_PROM) parts.push(`La media aritmética entre ambas referencias es Bs ${fmt(rates.USD_PROM)}.`);
  if(b && p) parts.push(`La diferencia porcentual entre ambas referencias es ${fmt(Math.abs(((p - b) / b) * 100))}%.`);
  if(raw.eur?.price) parts.push(`El Euro se muestra en Bs ${fmt(raw.eur.price)}.`);
  if(rates.USDT) parts.push(`El USDT, convertido con la referencia VES/USD disponible, se estima en Bs ${fmt(rates.USDT)}.`);
  $('todaySummary').textContent = parts.join(' ');
}

/* =====================================================================
   CÁLCULO DE TASAS
   ===================================================================== */
function calculateRates(){
  rates = { VES: 1 };
  if(raw.bcv) rates.USD = raw.bcv.price;
  if(raw.eur) rates.EUR = raw.eur.price;
  if(raw.paralelo) rates.USD_PAR = raw.paralelo.price;
  if(raw.bcv && raw.paralelo) rates.USD_PROM = (raw.bcv.price + raw.paralelo.price) / 2;

  const refRate = raw.paralelo?.price || raw.bcv?.price;
  if(raw.usdt && refRate) rates.USDT = raw.usdt.usd * refRate;
  if(raw.usdc && refRate) rates.USDC = raw.usdc.usd * refRate;

  /* Tasas BCV directas (CNY, TRY, RUB) cuando la API propia las entrega */
  if(raw.cny) rates.CNY = raw.cny;
  if(raw.try) rates.TRY = raw.try;
  if(raw.rub) rates.RUB = raw.rub;

  /* Resto de divisas (o las tres anteriores si faltan): cálculo por tasa internacional */
  const officialUSD = raw.bcv?.price;
  if(officialUSD){
    FIAT_FROM_USD.forEach(code => {
      if(rates[code]) return;
      if(globalFiatRates[code]) rates[code] = officialUSD / globalFiatRates[code];
    });
  }
}

/* =====================================================================
   CONEXIONES A LAS APIS (endpoints /api/binance y /api/crypto sin cambios)
   ===================================================================== */
async function fetchJSON(url, ms = 9000){
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try{
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
      credentials: 'same-origin'
    });
    if(!res.ok) throw new Error('HTTP ' + res.status);
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    if(!contentType.includes('application/json')) throw new Error('La fuente no devolvió JSON');
    return await res.json();
  } finally { clearTimeout(timer); }
}

async function fetchBinanceP2P(){
  const data = await fetchJSON(`${API_BASE}/api/binance`);
  const price = Number(data && data.price);
  if(!Number.isFinite(price) || price <= 0) throw new Error('Cotización P2P inválida');
  return {
    price,
    last_update: data.fetched_at || data.last_update || new Date().toISOString(),
    fetched_at: data.fetched_at || data.last_update || new Date().toISOString(),
    source: data.source || 'Binance P2P',
    sample_counts: data.sample_counts || null,
    methodology: data.methodology || 'Referencia calculada a partir de anuncios P2P'
  };
}

async function fetchVenezuela(){
  const validRate = value => Number.isFinite(Number(value)) && Number(value) > 0;
  let officialUpdated = false;

  try{
    const data = await fetchJSON(`${API_BASE}/api/bcv`);
    if(!data || !validRate(data.usd)) throw new Error('Respuesta oficial incompleta o inválida');

    const fetchedAt = data.fetched_at || data.last_update || new Date().toISOString();
    raw.bcv = {
      price: Number(data.usd),
      fetched_at: fetchedAt,
      last_update: fetchedAt,
      provider_updated_at: data.provider_updated_at || null,
      source: data.source || 'Fuente oficial'
    };
    raw.eur = validRate(data.eur) ? {
      price: Number(data.eur),
      fetched_at: fetchedAt,
      last_update: fetchedAt,
      provider_updated_at: data.provider_updated_at || null,
      source: data.source || 'Fuente oficial'
    } : null;
    raw.cny = validRate(data.cny) ? Number(data.cny) : null;
    raw.try = validRate(data.try) ? Number(data.try) : null;
    raw.rub = validRate(data.rub) ? Number(data.rub) : null;
    raw.fechaValor = data.fechaValor || null;
    officialUpdated = true;
  }catch(primaryError){
    console.warn('API oficial propia no disponible:', primaryError);
    // Respaldo directo, rotulado correctamente. No se atribuyen sus datos al BCV.
    const [usdData, eurData] = await Promise.all([
      fetchJSON('https://ve.dolarapi.com/v1/dolares/oficial'),
      fetchJSON('https://ve.dolarapi.com/v1/euros/oficial')
    ]);
    if(!validRate(usdData && usdData.promedio) || !validRate(eurData && eurData.promedio)){
      throw new Error('La fuente de respaldo no devolvió tasas oficiales válidas');
    }
    raw.bcv = {
      price: Number(usdData.promedio),
      fetched_at: new Date().toISOString(),
      last_update: new Date().toISOString(),
      provider_updated_at: usdData.fechaActualizacion || null,
      source: 'DolarAPI (Respaldo)'
    };
    raw.eur = {
      price: Number(eurData.promedio),
      fetched_at: new Date().toISOString(),
      last_update: new Date().toISOString(),
      provider_updated_at: eurData.fechaActualizacion || null,
      source: 'DolarAPI (Respaldo)'
    };
    raw.cny = null; raw.try = null; raw.rub = null; raw.fechaValor = null;
  }

  try{
    raw.paralelo = await fetchBinanceP2P();
  }catch(binanceError){
    console.warn('Binance P2P no disponible; se intenta DolarAPI:', binanceError);
    const fallback = await fetchJSON('https://ve.dolarapi.com/v1/dolares/paralelo');
    if(!validRate(fallback && fallback.promedio)){
      throw new Error('La fuente de respaldo P2P no devolvió una tasa válida');
    }
    raw.paralelo = {
      price: Number(fallback.promedio),
      last_update: fallback.fechaActualizacion || null,
      source: 'DolarAPI (Respaldo)',
      methodology: 'Referencia paralela publicada por DolarAPI'
    };
  }

  return officialUpdated;
}

async function fetchCrypto(){
  const data = await fetchJSON(`${API_BASE}/api/crypto`);
  const tether = Number(data && data.tether && data.tether.usd);
  const usdCoin = Number(data && data['usd-coin'] && data['usd-coin'].usd);
  if(!Number.isFinite(tether) || tether <= 0 || !Number.isFinite(usdCoin) || usdCoin <= 0){
    throw new Error('La fuente de criptomonedas devolvió precios inválidos');
  }
  const metadata = {
    source: data.source || 'CoinGecko',
    last_update: data.fetched_at || data.last_update || new Date().toISOString(),
    fetched_at: data.fetched_at || data.last_update || new Date().toISOString()
  };
  raw.usdt = { usd: tether, ...metadata };
  raw.usdc = { usd: usdCoin, ...metadata };
}

async function fetchGlobalRates(){
  const data = await fetchJSON(`${API_BASE}/api/global-rates`);
  if(!data || !data.rates || !Number.isFinite(Number(data.rates.USD)) || Number(data.rates.USD) <= 0){
    throw new Error('Respuesta de tasas internacionales inválida');
  }
  globalFiatRates = data.rates;
  globalFiatMeta = {
    source: data.source || 'Proveedor internacional',
    last_update: data.fetched_at || data.last_update || new Date().toISOString(),
    fetched_at: data.fetched_at || data.last_update || new Date().toISOString(),
    provider_updated_at: data.provider_updated_at || null
  };
}

/* =====================================================================
   ACTUALIZACIÓN GENERAL
   ===================================================================== */
function setStatus(ok, message){
  $('statusDot').className = 'dot' + (ok ? '' : ' offline');
  $('updateText').textContent = message;
}

function renderAll(){
  calculateRates();
  renderCards();
  renderGapAndSummary();
  updateConverter();
}

function hasCachedRateData(){
  return !!(raw.bcv || raw.paralelo || raw.eur || raw.usdt || raw.usdc) ||
    Object.keys(globalFiatRates).length > 0;
}

function showOfflineStatus(){
  const noteEl = $('fallbackNote');
  const hasCached = hasCachedRateData();
  sourceStale = { market: true, crypto: true, global: true };
  settled = true;
  noteEl.classList.remove('is-hidden');
  noteEl.textContent = hasCached
    ? 'Estás sin conexión. La Divisa conserva las últimas tasas guardadas en este dispositivo; son referenciales y pueden estar desactualizadas. Al recuperar Internet se consultarán las fuentes nuevamente.'
    : 'Estás sin conexión y todavía no hay tasas guardadas en este dispositivo. Conéctate a Internet para consultar las fuentes y comenzar a utilizar la calculadora.';
  setStatus(false, hasCached ? 'Sin conexión · últimos datos guardados' : 'Sin conexión');
  renderAll();
}

async function refreshAll(){
  if(isRefreshing) return;
  isRefreshing = true;
  const btn = $('refreshBtn');
  const noteEl = $('fallbackNote');
  if(btn) btn.classList.add('spinning');
  if(!navigator.onLine){
    showOfflineStatus();
    isRefreshing = false;
    if(btn) btn.classList.remove('spinning');
    return;
  }
  setStatus(true, 'Actualizando...');
  noteEl.classList.add('is-hidden');
  errors = [];

  try{
    const results = await Promise.allSettled([fetchVenezuela(), fetchCrypto(), fetchGlobalRates()]);
    if(!navigator.onLine){
      showOfflineStatus();
      return;
    }
    const labels = ['Mercado nacional', 'Criptomonedas', 'Mercado internacional'];
    results.forEach((result, index) => {
      if(result.status === 'rejected'){
        errors.push(labels[index] + ': ' + (result.reason?.message || 'fuente no disponible'));
      }
    });

    sourceStale = {
      market: results[0].status === 'rejected',
      crypto: results[1].status === 'rejected',
      global: results[2].status === 'rejected'
    };

    if(raw.bcv || raw.paralelo || raw.usdt || raw.usdc){
      store.set('ladivisa_raw_data', JSON.stringify(raw));
    }
    if(Object.keys(globalFiatRates).length){
      store.set('ladivisa_fiat_data', JSON.stringify(globalFiatRates));
      store.set('ladivisa_fiat_meta', JSON.stringify(globalFiatMeta));
    }

    if(errors.length){
      noteEl.classList.remove('is-hidden');
      noteEl.textContent = 'Algunas fuentes no pudieron actualizarse. Se conserva el último dato disponible cuando existe; revisa la fuente y la hora mostradas en cada indicador. ' + errors.join(' · ');
    }

    settled = true;
    renderAll();

    const timeStr = new Date().toLocaleTimeString('es-VE', {hour:'2-digit', minute:'2-digit'});
    setStatus(errors.length === 0, (errors.length ? 'Actualización parcial' : 'Última consulta') + ' · ' + timeStr);
    lastRefreshAt = Date.now();
    if(isMobileDevice && raw.bcv?.price) checkMobileNotifications().catch(() => {});
  }catch(error){
    settled = true;
    sourceStale = { market: true, crypto: true, global: true };
    noteEl.classList.remove('is-hidden');
    noteEl.textContent = 'No se pudo completar la actualización. Se muestran únicamente datos locales disponibles; comprueba sus fechas antes de utilizarlos.';
    setStatus(false, 'Actualización fallida');
    renderAll();
  }finally{
    if(btn) btn.classList.remove('spinning');
    isRefreshing = false;
  }
}

/* =====================================================================
   INSTALACIÓN PWA (Android / iOS)
   ===================================================================== */
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let deferredPrompt = null;

function showInstallButtons(show, label){
  ['installAppBtn', 'installAppBtnFooter'].forEach(id => {
    const b = $(id);
    if(!b) return;
    b.classList.toggle('is-visible', show);
    if(label) b.textContent = label;
  });
}

function setupInstall(){
  if(isStandalone){
    $('instalar').classList.add('is-hidden');
    showInstallButtons(false);
    return;
  }
  if(isIOS){
    $('iosSteps').classList.add('is-visible');
    $('genericInstall').classList.add('is-hidden');
    $('installAppBtn').classList.add('is-visible');
    $('installAppBtn').textContent = '⬇️ Instalar en iPhone';
  }
  $('installAppBtn').addEventListener('click', handleInstallClick);
  $('installAppBtnFooter').addEventListener('click', handleInstallClick);
}

async function handleInstallClick(){
  if(deferredPrompt){
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if(outcome === 'accepted'){ deferredPrompt = null; showInstallButtons(false); }
    return;
  }
  // iOS o navegador sin prompt: llevar a las instrucciones
  const block = $('instalar');
  block.scrollIntoView({behavior: reduceMotion ? 'auto' : 'smooth', block:'center'});
  block.classList.add('pulse');
  setTimeout(() => block.classList.remove('pulse'), 1400);
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  $('genericInstall').classList.add('is-hidden');
  showInstallButtons(true);
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  showInstallButtons(false);
  $('instalar').classList.add('is-hidden');
  toast('✔ La Divisa fue instalada');
});

/* =====================================================================
   FOOTER: enlaces comerciales desde CONFIG
   ===================================================================== */
function setupFooter(){
  $('year').textContent = new Date().getFullYear();
  $('adsEmail').href = 'mailto:' + CONFIG.contactEmail + '?subject=' + encodeURIComponent('Alianza comercial La Divisa');
  $('binanceLink').href = CONFIG.binanceUrl;
  const whatsappDigits = String(CONFIG.whatsappNumber || '').replace(/\D/g, '');
  if(/^\d{8,15}$/.test(whatsappDigits)){
    const w = $('adsWhatsApp');
    w.href = 'https://wa.me/' + whatsappDigits + '?text=' + encodeURIComponent('Hola, me interesa una alianza comercial / publicidad en La Divisa.');
    w.hidden = false;
    w.classList.remove('is-hidden');
    w.classList.add('is-visible');
  }
}

/* =====================================================================
   BOTÓN INTERNACIONAL / LATAM
   ===================================================================== */
const toggleExtraBtn = $('toggleExtraBtn');
const extraRatesContainer = $('extraRatesContainer');
toggleExtraBtn.addEventListener('click', () => {
  const open = extraRatesContainer.classList.toggle('show');
  toggleExtraBtn.textContent = open ? 'Ocultar mercado internacional y LATAM ▲' : 'Mostrar mercado internacional y LATAM ▼';
  toggleExtraBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
});

$('refreshBtn').addEventListener('click', refreshAll);

/* =====================================================================
   ARRANQUE
   ===================================================================== */
/* ===== ALERTAS EN MÓVIL (solo teléfonos; en escritorio no se muestra ni se ejecuta nada) ===== */
const isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && window.innerWidth <= 768);
const HOUR_MS = 60 * 60 * 1000;
const NOTIF_START_H = 8, NOTIF_END_H = 21;   // ventana 8:00 a. m. – 9:00 p. m.

function inNotifWindow(){ const h = new Date().getHours(); return h >= NOTIF_START_H && h < NOTIF_END_H; }
function notifGranted(){ return isMobileDevice && 'Notification' in window && Notification.permission === 'granted'; }
function lastNotif(key){ return parseInt(store.get(key) || '0', 10) || 0; }
function withTimeout(p, ms){ return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]); }

/* Envío vía Service Worker; si no está disponible, usa Notification directa */
async function sendMobileNotification(title, body, tag, url){
  if(!notifGranted()) return;
  try{
    const reg = await withTimeout(navigator.serviceWorker.ready, 3000);
    return await reg.showNotification(title, { body, icon: '/favicon.svg', badge: '/favicon.svg', tag, renotify: true, data: { url } });
  }catch(e){
    try{ return new Notification(title, { body, icon: '/favicon.svg', tag }); }
    catch(err){ console.warn('No se pudo mostrar la notificación', err); }
  }
}

/* Alerta 1: cambio del Dólar BCV (inmediata) */
async function checkBcvChangeAlert(){
  if(raw.bcv?.source !== 'BCV (Oficial)' || !raw.fechaValor) return;

  const cur = Number(raw.bcv.price);
  if(!Number.isFinite(cur) || cur <= 0) return;

  const saved = store.get('ladivisa_notified_bcv');
  let previous = null;
  try{
    const parsed = JSON.parse(saved || 'null');
    if(parsed && parsed.source === 'BCV (Oficial)' && Number.isFinite(Number(parsed.price))){
      previous = Number(parsed.price);
    }
  }catch(e){}

  store.set('ladivisa_notified_bcv', JSON.stringify({
    price: cur,
    source: 'BCV (Oficial)',
    fechaValor: raw.fechaValor,
    at: Date.now()
  }));

  try{
    const cache = await caches.open('ladivisa-meta');
    await cache.put('/__meta/bcv', new Response(JSON.stringify({
      price: cur, source: 'BCV (Oficial)', fechaValor: raw.fechaValor, at: Date.now()
    }), { headers: { 'Content-Type': 'application/json' } }));
  }catch(e){}

  if(previous === null) return;
  const diff = cur - previous;
  if(!Number.isFinite(diff) || Math.abs(diff) < 0.01) return;
  const url = '/#convertidor';
  if(diff > 0){
    await sendMobileNotification('📈 Subió el Dólar BCV', `Pasó de Bs ${fmt(previous)} a Bs ${fmt(cur)} (+${fmt(diff)} Bs). Toca para calcular.`, 'bcv-rate-change', url);
  } else {
    await sendMobileNotification('📉 Bajó el Dólar BCV', `Pasó de Bs ${fmt(previous)} a Bs ${fmt(cur)} (-${fmt(-diff)} Bs). Toca para ver tasas.`, 'bcv-rate-change', url);
  }
}

/* Alerta 2: publicidad, una vez cada 24 h, dentro de la ventana horaria */
const AD_NOTIFS = [
  { title: '📢 ¿Tienes un negocio en Venezuela?', body: 'Anúnciate en La Divisa y llega a miles de personas que consultan el dólar cada día.' },
  { title: '🚀 Haz visible tu marca en La Divisa', body: 'Espacios disponibles para comercios, casas de cambio y plataformas de pago. Toca aquí.' }
];
function maybeAdNotif(){
  if(!inNotifWindow() || !notifGranted()) return;
  const now = Date.now();
  if(now - lastNotif('ladivisa_last_ad_notif') < 24 * HOUR_MS) return;
  if(now - lastNotif('ladivisa_last_market_notif') < 2 * HOUR_MS) return;
  const i = lastNotif('ladivisa_ad_idx') % AD_NOTIFS.length;
  const msg = AD_NOTIFS[i];
  store.set('ladivisa_last_ad_notif', String(now));
  store.set('ladivisa_ad_idx', String(i + 1));
  sendMobileNotification(msg.title, msg.body, 'ladivisa-ads', '/#adsTitle');
}

/* Alerta 3: recordatorios del mercado, cada 6 h, separados 2 h de la publicidad */
function marketNotifs(){
  const bcv = raw.bcv?.price, par = raw.paralelo?.price, usdt = rates.USDT, prom = rates.USD_PROM, eur = raw.eur?.price;
  const officialLabel = raw.bcv?.source === 'BCV (Oficial)' ? 'BCV' : (raw.bcv?.source || 'Referencia oficial');
  return [
    { ok: !!(bcv && par), title: '💱 ¿Ya viste cómo están las referencias?', body: `${officialLabel} en Bs ${fmt(bcv)} · referencia P2P en Bs ${fmt(par)}. Comprueba la fuente antes de operar.` },
    { ok: !!usdt, title: '₮ Así cotiza el USDT hoy en Venezuela', body: `1 USDT = Bs ${fmt(usdt)}. Toca para abrir la calculadora.` },
    { ok: true, title: '⚖️ ¿Vas a cobrar o pagar hoy?', body: 'Revisa la referencia oficial, la paralela y el promedio antes de cerrar tu operación.' },
    { ok: true, title: '📊 Actualización del mercado cambiario', body: 'Consulta las referencias oficiales disponibles y las divisas internacionales en La Divisa.' },
    { ok: !!prom, title: '⚖️ Dólar Promedio de hoy', body: `Media aritmética entre referencia oficial y paralela: Bs ${fmt(prom)}. Revisa las fuentes antes de fijar precios.` },
    { ok: !!eur, title: '🇪🇺 Referencia del euro', body: `1 Euro = Bs ${fmt(eur)}. Comprueba la fuente y la fecha mostradas en La Divisa.` }
  ];
}
function maybeMarketNotif(){
  if(!inNotifWindow() || !notifGranted()) return;
  const now = Date.now();
  if(now - lastNotif('ladivisa_last_market_notif') < 6 * HOUR_MS) return;
  if(now - lastNotif('ladivisa_last_ad_notif') < 2 * HOUR_MS) return;
  const list = marketNotifs().filter(m => m.ok);
  if(!list.length) return;
  const i = lastNotif('ladivisa_market_idx') % list.length;
  const msg = list[i];
  store.set('ladivisa_last_market_notif', String(now));
  store.set('ladivisa_market_idx', String(i + 1));
  sendMobileNotification(msg.title, msg.body, 'market-checkin', '/');
}

/* Punto de entrada: se ejecuta al final de cada refreshAll() en móviles */
async function checkMobileNotifications(){
  if(!notifGranted() || !raw.bcv?.price) return;
  await checkBcvChangeAlert();
  maybeAdNotif();
  maybeMarketNotif();
}

async function handleNotifClick(){
  if(!isMobileDevice) return;
  if(isIOS && !isStandalone){
    toast('Para activar alertas en iPhone, primero agrega La Divisa a tu pantalla de inicio');
    $('instalar').scrollIntoView({behavior: reduceMotion ? 'auto' : 'smooth', block:'center'});
    return;
  }
  if(!('Notification' in window)){ toast('Tu navegador no admite notificaciones'); return; }
  if(Notification.permission === 'granted'){ toast('Las alertas ya están activas'); return; }
  const perm = await Notification.requestPermission();
  if(perm !== 'granted'){ toast('Permiso de notificaciones no concedido'); return; }
  $('notifBtn').textContent = '🔔 Alertas activas';
  try{
    const reg = await withTimeout(navigator.serviceWorker.ready, 3000);
    if('periodicSync' in reg){ await reg.periodicSync.register('check-bcv-rate', { minInterval: HOUR_MS }).catch(() => {}); }
  }catch(e){}
  toast('✔ Alertas activadas');
  checkMobileNotifications();
}

function setupMobileNotifications(){
  const btn = $('notifBtn');
  if(!btn || !isMobileDevice) return;   // en escritorio no se muestra ni se conecta nada
  btn.classList.add('is-visible');
  if(notifGranted()) btn.textContent = '🔔 Alertas activas';
  btn.addEventListener('click', handleNotifClick);
}

loadSelection();
buildCards();
setupDropdown('From');
setupDropdown('To');
wireAmountInput($('fromAmount'), 'from');
wireAmountInput($('toAmount'), 'to');
setFormatted($('fromAmount'), 1);
window.addEventListener('resize', fitAllAmounts);
if(document.fonts && document.fonts.ready) document.fonts.ready.then(fitAllAmounts);
applySelectionUI();
setupInstall();
setupFooter();
setupMobileNotifications();

/* Datos guardados: se validan antes de mostrarlos y siempre se marcan como anteriores. */
function cachedPositive(value){
  if(typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && number <= 1e12 ? number : null;
}
function cachedText(value, max = 100){
  return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;
}
function cachedTimestamp(value){
  const text = cachedText(value, 64);
  return text && Number.isFinite(Date.parse(text)) ? text : null;
}
function cleanCachedPrice(value, field = 'price'){
  if(!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const price = cachedPositive(value[field]);
  if(price === null) return null;
  const fetched = cachedTimestamp(value.fetched_at || value.last_update);
  return {
    ...value,
    [field]: price,
    source: cachedText(value.source, 80) || 'Fuente no identificada',
    fetched_at: fetched,
    last_update: fetched
  };
}
function cleanCachedRaw(value){
  if(!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const next = {
    bcv: cleanCachedPrice(value.bcv),
    paralelo: cleanCachedPrice(value.paralelo),
    eur: cleanCachedPrice(value.eur),
    usdt: cleanCachedPrice(value.usdt, 'usd'),
    usdc: cleanCachedPrice(value.usdc, 'usd'),
    cny: cachedPositive(value.cny),
    try: cachedPositive(value.try),
    rub: cachedPositive(value.rub),
    fechaValor: /^\d{4}-\d{2}-\d{2}$/.test(String(value.fechaValor || '')) ? value.fechaValor : null
  };
  return next;
}
function cleanCachedRates(value){
  if(!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const next = {};
  for(const [code, rate] of Object.entries(value)){
    if(!/^[A-Z]{3}$/.test(code)) continue;
    const valid = cachedPositive(rate);
    if(valid !== null) next[code] = valid;
  }
  return next.USD ? next : {};
}
try{
  const savedRaw = store.get('ladivisa_raw_data');
  const savedFiat = store.get('ladivisa_fiat_data');
  if(savedFiat){
    globalFiatRates = cleanCachedRates(JSON.parse(savedFiat));
    sourceStale.global = Object.keys(globalFiatRates).length > 0;
  }
  const savedFiatMeta = store.get('ladivisa_fiat_meta');
  if(savedFiatMeta){
    const meta = JSON.parse(savedFiatMeta);
    if(meta && typeof meta === 'object'){
      globalFiatMeta = {
        source: cachedText(meta.source, 80) || 'Fuente internacional',
        last_update: cachedTimestamp(meta.fetched_at || meta.last_update),
        fetched_at: cachedTimestamp(meta.fetched_at || meta.last_update),
        provider_updated_at: cachedTimestamp(meta.provider_updated_at)
      };
    }
  }
  if(savedRaw){
    const cleaned = cleanCachedRaw(JSON.parse(savedRaw));
    if(cleaned){
      raw = cleaned;
      sourceStale.market = !!(raw.bcv || raw.paralelo);
      sourceStale.crypto = !!(raw.usdt || raw.usdc);
      renderAll();
    }
  }
}catch(e){
  console.warn('Se descartaron datos locales guardados con formato inválido.');
}

if('serviceWorker' in navigator && window.location.protocol !== 'file:'){
  window.addEventListener('load', async () => {
    try{
      const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
      registration.update().catch(() => {});
    }catch(error){
      console.warn('No se pudo registrar el Service Worker de La Divisa:', error);
    }
  });
}

window.addEventListener('offline', () => showOfflineStatus());
window.addEventListener('online', () => refreshAll());
document.addEventListener('visibilitychange', () => {
  if(document.visibilityState === 'visible' && Date.now() - lastRefreshAt > 5 * 60 * 1000) refreshAll();
});

refreshAll();
setInterval(refreshAll, 5 * 60 * 1000);
