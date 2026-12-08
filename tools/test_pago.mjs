// node tools/test_pago.mjs — compra y descarga con la API de Mercado Pago simulada.
import assert from 'node:assert/strict';
import { comprar, descarga } from '../src/worker.js';

const ahora = Date.parse('2026-12-08T12:00:00Z');
const pagos = {
  '1111111': { status: 'approved', external_reference: 'ventas-y-caja-diaria', date_approved: '2026-12-07T10:00:00.000-04:00', transaction_amount: 9900, currency_id: 'ARS', live_mode: true },
  '5555555': { status: 'approved', external_reference: 'ventas-y-caja-diaria', date_approved: '2026-12-07T10:00:00Z', transaction_amount: 100, currency_id: 'ARS' },
  '6666666': { status: 'approved', external_reference: 'ventas-y-caja-diaria', date_approved: null, transaction_amount: 9900, currency_id: 'ARS' },
  '2222222': { status: 'rejected', external_reference: 'ventas-y-caja-diaria', date_approved: null },
  '3333333': { status: 'approved', external_reference: 'otra-cosa', date_approved: '2026-12-07T10:00:00Z' },
  '4444444': { status: 'approved', external_reference: 'ventas-y-caja-diaria', date_approved: '2026-10-01T10:00:00Z', transaction_amount: 9900, currency_id: 'ARS' },
};
let pref;
globalThis.fetch = async (url, op = {}) => {
  if (url.endsWith('/checkout/preferences')) { pref = JSON.parse(op.body); return Response.json({ init_point: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=x' }); }
  const id = url.split('/').pop();
  return pagos[id] ? Response.json(pagos[id]) : new Response('{}', { status: 404 });
};
const env = { MP_TOKEN: 'test', PLANILLAS: { get: async k => (k === 'ventas-y-caja-diaria' ? new TextEncoder().encode('xlsx').buffer : null) } };
const d = id => descarga(new URL(`https://mortups.com.ar/api/descarga?payment_id=${id}`), env, ahora);

let r = await comprar('ventas-y-caja-diaria', 'https://mortups.com.ar', env);
assert.equal(r.status, 303); assert.match(r.headers.get('location'), /mercadopago\.com\.ar/);
assert.equal(pref.items[0].unit_price, 9900); assert.deepEqual(pref.payment_methods.excluded_payment_types.map(x => x.id), ['ticket', 'atm']); assert.equal(pref.external_reference, 'ventas-y-caja-diaria');
assert.equal((await comprar('no-existe', 'https://mortups.com.ar', env)).status, 404);
r = await comprar('ventas-y-caja-diaria', 'https://mortups.com.ar', { ...env, MP_TOKEN: '' });
assert.equal(r.headers.get('location'), 'https://mpago.la/19wKBXZ');  // sin token: link fijo

r = await d('1111111'); assert.equal(r.status, 200); assert.match(r.headers.get('content-disposition'), /ventas-y-caja-diaria\.xlsx/);
assert.equal((await d('2222222')).status, 202);   // rechazado/pendiente: sin archivo
assert.equal((await d('3333333')).status, 404);   // otra referencia: sin archivo
assert.equal((await d('4444444')).status, 410);   // más de 30 días
assert.equal((await d('abc')).status, 400);
assert.equal((await d('9999999')).status, 404);
assert.equal((await d('5555555')).status, 404);   // monto menor: sin archivo
assert.equal((await d('6666666')).status, 410);   // sin fecha de aprobación: no vale para siempre
r = await descarga(new URL('https://mortups.com.ar/api/descarga?payment_id=null&collection_id=1111111'), env, ahora);
assert.equal(r.status, 200);                      // MP a veces manda payment_id=null
assert.equal((await comprar('constructor', 'https://mortups.com.ar', env)).status, 404);
console.log('ok');
