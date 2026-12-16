// Precios en pesos ajustados solos por IPC (INDEC, vía datos.gob.ar), trimestral, base diciembre 2026.
// En el HTML, cada precio ajustable lleva la marca <!--ipc--> justo antes del "$" (o <!--ipcn--> antes de un número sin formato,
// como el "price" del JSON-LD). El worker reemplaza las marcas al servir la página; los precios en USD quedan fijos.
const SERIE = 'https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26&start_date=2026-12-01&limit=1000&format=json';
const BASE = '2026-12-01';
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

// 200000 → 200.000 sin depender del locale del runtime
const miles = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function ajustarTexto(t, f) {
  return t
    .replace(/<!--ipc-->\$(\d{1,3}(?:\.\d{3})+|\d+)/g, (_, d) => '$' + miles(ajustar(Number(d.replace(/\./g, '')), f)))
    .replace(/<!--ipcn-->(\d+)/g, (_, d) => String(ajustar(Number(d), f)));
}

export async function factorIPC(env, ctx, ahora = Date.now()) {
  let guardado = null;
  try { guardado = await env.PLANILLAS.get('ipc', 'json'); } catch { /* sin KV: precios base */ }
  if (guardado && ahora - guardado.t < VIGENCIA) return guardado.f;
  const actualizar = (async () => {
    try {
      const r = await fetch(SERIE);
      const d = r.ok ? await r.json() : null;
      if (!d || !Array.isArray(d.data)) return guardado ? guardado.f : 1;
      const f = factorDeSerie(d.data);
      await env.PLANILLAS.put('ipc', JSON.stringify({ f, t: ahora }));
      return f;
    } catch { return guardado ? guardado.f : 1; }
  })();
  // Con un valor guardado (aunque viejo) no se hace esperar al visitante: se actualiza en segundo plano.
  if (guardado) { if (ctx) ctx.waitUntil(actualizar); return guardado.f; }
  return actualizar;
}

// Aplica el ajuste a una respuesta de texto (HTML o llms.txt) que tenga marcas.
export async function conIPC(res, f) {
  const tipo = res.headers.get('content-type') || '';
  if (!res.ok || !/text\/(html|plain|markdown)/.test(tipo)) return res;
  const t = await res.text();
  if (!t.includes('<!--ipc')) return new Response(t, res);
  const h = new Headers(res.headers); h.delete('content-length'); h.delete('etag');
  return new Response(ajustarTexto(t, f), { status: res.status, headers: h });
}
