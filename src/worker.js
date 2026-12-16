// Eventos server-side (Meta Conversions API + TikTok Events API). Solo atiende /api/track.
// Variables: META_PIXEL_ID, TIKTOK_PIXEL_ID (vars) · META_TOKEN, TIKTOK_TOKEN (secretos) · META_TEST_CODE, TIKTOK_TEST_CODE (opcionales, para pruebas)
const GRAPH = 'v23.0';
const J = { 'content-type': 'application/json' };
const s = (v, n) => String(v || '').slice(0, n);
import PLANILLAS from './planillas.json' with { type: 'json' };
import { factorIPC, factorCPI, ajustar, conIPC } from './ipc.js';

// Compra con entrega automática: /api/comprar/<slug> arma el pago en Mercado Pago (secreto MP_TOKEN) y, al volver
// aprobado, /api/descarga?payment_id=… entrega el .xlsx guardado en el KV PLANILLAS. Sin token o si la API falla,
// cae al link mpago.la de esa planilla (entrega a mano), así la compra nunca se corta.
const MP = 'https://api.mercadopago.com';
const DIAS_DESCARGA = 30;
const WA_AYUDA = 'https://wa.me/5492634279451?text=' + encodeURIComponent('Hola, pagué una planilla y no pude descargarla');

export async function comprar(slug, origin, env, ctx) {
  const p = Object.hasOwn(PLANILLAS, slug) ? PLANILLAS[slug] : null;
  if (!p) return new Response('Not found', { status: 404 });
  if (env.MP_TOKEN) {
    const precio = ajustar(p.precio, await factorIPC(env, ctx));
    try {
      const r = await fetch(`${MP}/checkout/preferences`, {
        method: 'POST', headers: { ...J, Authorization: `Bearer ${env.MP_TOKEN}` },
        body: JSON.stringify({
          items: [{ id: slug, title: p.nombre, quantity: 1, unit_price: precio, currency_id: 'ARS' }],
          external_reference: slug, statement_descriptor: 'MORTUPS',
          // Sin efectivo: queda pendiente días y el comprador pierde el link de descarga al volver.
          payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }] },
          back_urls: { success: `${origin}/api/descarga`, pending: `${origin}/api/descarga`, failure: `${origin}/productos-digitales/${slug}/` },
          auto_return: 'approved'
        })
      });
      const d = r.ok ? await r.json() : null;
      if (d && d.init_point) return Response.redirect(d.init_point, 303);
    } catch { /* cae al link fijo */ }
  }
  // shortcut: el link fijo mpago.la cobra el precio base sin IPC; solo se usa si la API de Mercado Pago falla.
  return Response.redirect(p.mp, 302);
}

const aviso = (titulo, texto, status) => new Response(
  `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titulo} | mortups</title>` +
  `<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;line-height:1.5"><h1>${titulo}</h1><p>${texto}</p>` +
  `<p><a href="${WA_AYUDA}">Escribinos por WhatsApp</a> y te la mandamos.</p></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

export async function descarga(u, env, ahora = Date.now()) {
  const id = [u.searchParams.get('payment_id'), u.searchParams.get('collection_id')].find(v => /^\d{6,20}$/.test(v || '')) || '';
  if (!id || !env.MP_TOKEN) return aviso('No encontramos tu pago', 'Falta el número de pago.', 400);
  let pago;
  try {
    const r = await fetch(`${MP}/v1/payments/${id}`, { headers: { Authorization: `Bearer ${env.MP_TOKEN}` } });
    pago = r.ok ? await r.json() : null;
  } catch { pago = null; }
  const slug = pago && pago.external_reference;
  const p = pago && Object.hasOwn(PLANILLAS, slug) ? PLANILLAS[slug] : null;
  if (!p) return aviso('No encontramos tu pago', 'No pudimos confirmar el pago con Mercado Pago.', 404);
  if (pago.status !== 'approved') return aviso('Tu pago está en proceso', 'Cuando Mercado Pago lo apruebe, volvé a este mismo link para descargar la planilla.', 202);
  // Pago completo y en pesos: otro cobro de la cuenta con la misma referencia pero más barato no destraba la planilla.
  if (pago.currency_id !== 'ARS' || !(Number(pago.transaction_amount) >= p.precio) || pago.live_mode === false)
    return aviso('No encontramos tu pago', 'El pago no corresponde a esta planilla.', 404);
  const aprobado = Date.parse(pago.date_approved);
  if (!Number.isFinite(aprobado) || ahora - aprobado > DIAS_DESCARGA * 864e5) return aviso('El link venció', `La descarga dura ${DIAS_DESCARGA} días.`, 410);
  const archivo = await env.PLANILLAS.get(slug, 'arrayBuffer');
  if (!archivo) return aviso('Estamos preparando tu planilla', 'Tu pago está aprobado.', 503);
  return new Response(archivo, { headers: {
    'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'content-disposition': `attachment; filename="${slug}.xlsx"`, 'cache-control': 'private, no-store' } });
}

// Productos con link de Mercado Pago y de Hotmart: Argentina ve Mercado Pago (sin recargo de compra al exterior), el resto Hotmart.
export async function pagoPorPais(req, env, ctx) {
  const res = await conIPC(await env.ASSETS.fetch(req), await factorIPC(env, ctx), await factorCPI(env, ctx));
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  const quitar = (req.cf && req.cf.country) === 'AR' ? 'ext' : 'ar';
  return new HTMLRewriter().on(`[data-pago="${quitar}"]`, { element: el => el.remove() }).transform(res);
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.pathname.startsWith('/productos-digitales/')) return pagoPorPais(req, env, ctx);
    if (u.pathname.startsWith('/api/comprar/')) return comprar(u.pathname.slice(13).replace(/\/$/, ''), u.origin, env, ctx);
    if (!u.pathname.startsWith('/api/')) return conIPC(await env.ASSETS.fetch(req), await factorIPC(env, ctx), await factorCPI(env, ctx));
    if (u.pathname === '/api/descarga') return descarga(u, env);
    if (u.pathname !== '/api/track') return new Response('Not found', { status: 404 });
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    const o = req.headers.get('origin');
    if (o && o !== u.origin) return new Response(null, { status: 403 });
    let b;
    try { b = await req.json(); } catch { return new Response(null, { status: 400 }); }
    if (!b || typeof b.event_id !== 'string' || b.event_id.length > 64) return new Response(null, { status: 400 });

    const ip = req.headers.get('cf-connecting-ip') || '';
    const ua = req.headers.get('user-agent') || '';
    const t = Math.floor(Date.now() / 1000);
    const url = s(b.url, 300);
    const jobs = [];

    if (env.META_PIXEL_ID && env.META_TOKEN) {
      jobs.push(fetch(`https://graph.facebook.com/${GRAPH}/${env.META_PIXEL_ID}/events`, {
        method: 'POST', headers: J,
        body: JSON.stringify({
          access_token: env.META_TOKEN,
          ...(env.META_TEST_CODE ? { test_event_code: env.META_TEST_CODE } : {}),
          data: [{
            event_name: 'Lead', event_time: t, event_id: b.event_id, action_source: 'website', event_source_url: url,
            user_data: { client_ip_address: ip, client_user_agent: ua, fbp: s(b.fbp, 100) || undefined, fbc: s(b.fbc, 200) || undefined },
            custom_data: { content_name: s(b.name, 60), ref: s(b.ref, 12) }
          }]
        })
      }));
    }
    if (env.TIKTOK_PIXEL_ID && env.TIKTOK_TOKEN) {
      jobs.push(fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
        method: 'POST', headers: { ...J, 'Access-Token': env.TIKTOK_TOKEN },
        body: JSON.stringify({
          event_source: 'web', event_source_id: env.TIKTOK_PIXEL_ID,
          ...(env.TIKTOK_TEST_CODE ? { test_event_code: env.TIKTOK_TEST_CODE } : {}),
          data: [{
            event: 'Contact', event_time: t, event_id: b.event_id,
            user: { ip, user_agent: ua, ttp: s(b.ttp, 100) || undefined, ttclid: s(b.ttclid, 200) || undefined },
            page: { url }, properties: { content_name: s(b.name, 60) }
          }]
        })
      }));
    }
    ctx.waitUntil(Promise.allSettled(jobs));
    return new Response(null, { status: 204 });
  }
};
