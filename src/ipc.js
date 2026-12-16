// Precios en pesos ajustados solos por IPC (INDEC, vía datos.gob.ar), trimestral, base diciembre 2026.
// En el HTML, cada precio ajustable lleva la marca <!--ipc--> justo antes del "$" (o <!--ipcn--> antes de un número sin formato,
// como el "price" del JSON-LD). El worker reemplaza las marcas al servir la página.
// Precios en USD (planillas en inglés): marca <!--cpi--> antes de "USD 7.99", ajustados por el IPC de EE. UU. (BLS, CPI-U),
// mismo criterio trimestral y misma base.
const SERIE = 'https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26&start_date=2026-12-01&limit=1000&format=json';
const BASE = '2026-12-01';
const SERIE_US = 'https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0';
const VIGENCIA = 12 * 36e5;  // se vuelve a consultar cada 12 h; el valor guardado sirve si la API falla

// Inflación acumulada entre diciembre de 2026 y el último cierre de trimestre publicado (marzo, junio, septiembre, diciembre).
export function factorDeSerie(data) {
  const m = new Map(data);
  const base = m.get(BASE);
  if (!base) return 1;
  const cierres = data.filter(([f]) => f > BASE && ['03', '06', '09', '12'].includes(f.slice(5, 7))).sort();
  if (!cierres.length) return 1;
  return Math.max(1, cierres[cierres.length - 1][1] / base);
}

// Redondeo aproximado: los terminados en 900 (planillas) siguen en 900; el resto, a $5.000 desde $50.000 y a $1.000 debajo.
export function ajustar(n, f) {
  const v = n * f;
  if (n % 1000 === 900) return Math.round((v + 100) / 1000) * 1000 - 100;
  const paso = n >= 50000 ? 5000 : 1000;
  return Math.round(v / paso) * paso;
}

// USD: al ,99 más cercano (7.99 × 1,03 = 8,23 → 7.99; × 1,10 = 8,79 → 8.99).
export function ajustarUSD(n, f) {
  return (Math.max(1, Math.round(n * f + 0.01)) - 0.01).toFixed(2);
}

// 200000 → 200.000 sin depender del locale del runtime
const miles = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function ajustarTexto(t, f, fu = 1) {
  return t
    .replace(/<!--cpi-->USD (\d+\.\d\d)/g, (_, d) => 'USD ' + ajustarUSD(Number(d), fu))
    .replace(/<!--ipc-->\$(\d{1,3}(?:\.\d{3})+|\d+)/g, (_, d) => '$' + miles(ajustar(Number(d.replace(/\./g, '')), f)))
    .replace(/<!--ipcn-->(\d+)/g, (_, d) => String(ajustar(Number(d), f)));
}

// BLS: {Results:{series:[{data:[{year,period:'M01'..'M12',value}]}]}} → [['2027-03-01', 340.1], ...] como la serie del INDEC.
export function serieBLS(d) {
  const datos = d && d.Results && d.Results.series && d.Results.series[0] && d.Results.series[0].data;
  if (!Array.isArray(datos)) return null;
  return datos.filter(x => /^M(0[1-9]|1[0-2])$/.test(x.period))
    .map(x => [`${x.year}-${x.period.slice(1)}-01`, Number(x.value)]);
}

async function factorCacheado(env, ctx, ahora, clave, url, aSerie, init = {}) {
  let guardado = null;
  try { guardado = await env.PLANILLAS.get(clave, 'json'); } catch { /* sin KV: precios base */ }
  if (guardado && ahora - guardado.t < VIGENCIA) return guardado.f;
  const actualizar = (async () => {
    try {
      const r = await fetch(url, { ...init, headers: { 'user-agent': 'mortups.com.ar', ...init.headers } });
      const serie = r.ok ? aSerie(await r.json()) : null;
      if (!Array.isArray(serie)) return guardado ? guardado.f : 1;
      const f = factorDeSerie(serie);
      await env.PLANILLAS.put(clave, JSON.stringify({ f, t: ahora }));
      return f;
    } catch { return guardado ? guardado.f : 1; }
  })();
  // Con un valor guardado (aunque viejo) no se hace esperar al visitante: se actualiza en segundo plano.
  if (guardado) { if (ctx) ctx.waitUntil(actualizar); return guardado.f; }
  return actualizar;
}

export const factorIPC = (env, ctx, ahora = Date.now()) => factorCacheado(env, ctx, ahora, 'ipc', SERIE, d => d && d.data);
// shortcut: endyear tope 2035 (límite de 10 años de la v1); antes de 2036 pasar a la v2 con clave. Pedido con rango de años: sin él, el BLS devuelve solo los últimos 3 y se perdería la base de 2026 (v1 admite hasta 10 años).
export const factorCPI = (env, ctx, ahora = Date.now()) => factorCacheado(env, ctx, ahora, 'cpi', SERIE_US, serieBLS, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ seriesid: ['CUUR0000SA0'], startyear: '2026', endyear: String(Math.min(2035, new Date(ahora).getUTCFullYear())) }),
});

// Aplica el ajuste a una respuesta de texto (HTML o llms.txt) que tenga marcas.
export async function conIPC(res, f, fu = 1) {
  const tipo = res.headers.get('content-type') || '';
  if (!res.ok || !/text\/(html|plain|markdown)/.test(tipo)) return res;
  const t = await res.text();
  if (!t.includes('<!--ipc') && !t.includes('<!--cpi')) return new Response(t, res);
  const h = new Headers(res.headers); h.delete('content-length'); h.delete('etag');
  return new Response(ajustarTexto(t, f, fu), { status: res.status, headers: h });
}
