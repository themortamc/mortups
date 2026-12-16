// node tools/test_ipc.mjs — ajuste de precios por IPC (src/ipc.js) con la API del INDEC simulada.
import assert from 'node:assert/strict';
import { factorDeSerie, ajustar, ajustarTexto, factorIPC, conIPC, ajustarUSD, serieBLS, factorCPI } from '../src/ipc.js';
import { comprar } from '../src/worker.js';

// Factor: último cierre de trimestre sobre diciembre de 2026; sin base o sin trimestre cerrado, 1.
assert.equal(factorDeSerie([['2026-10-01', 100]]), 1);
assert.equal(factorDeSerie([['2026-12-01', 100], ['2027-01-01', 103], ['2027-02-01', 105]]), 1);
assert.equal(factorDeSerie([['2026-12-01', 100], ['2027-01-01', 103], ['2027-03-01', 110], ['2027-04-01', 113]]), 1.1);
assert.equal(factorDeSerie([['2026-12-01', 100], ['2027-03-01', 99]]), 1);  // nunca baja

// Redondeo: con factor 1 no cambia nada; los .900 siguen en .900.
for (const n of [200000, 40000, 90000, 120000, 45000, 35000, 10000, 30000, 150000, 7900, 9900, 17900, 24900, 39900]) assert.equal(ajustar(n, 1), n);
assert.equal(ajustar(200000, 1.1), 220000);
assert.equal(ajustar(90000, 1.13), 100000);   // 101.700 → 100.000 (a $5.000)
assert.equal(ajustar(40000, 1.13), 45000);    // 45.200 → 45.000 (a $1.000)
assert.equal(ajustar(9900, 1.1), 10900);      // 10.890 → 10.900
assert.equal(ajustar(13900, 1.1), 14900);     // 15.290 → 14.900 (el .900 más cercano)

// Texto: solo cambian los precios marcados; la marca desaparece.
assert.equal(ajustarTexto('<b><!--ipc-->$200.000</b> y $8.500 de ejemplo', 1.1), '<b>$220.000</b> y $8.500 de ejemplo');
assert.equal(ajustarTexto('"price": <!--ipcn-->9900,', 1.1), '"price": 10900,');
assert.equal(ajustarTexto('<!--ipc-->$1.200.000', 1), '$1.200.000');

// Caché en KV: valor fresco no consulta la API; valor viejo se usa y se actualiza en segundo plano; API caída → último valor.
const kv = (v) => ({ v, get: async () => v, put: async (_k, x) => { kv.puesto = JSON.parse(x); } });
let llamadas = 0;
globalThis.fetch = async () => { llamadas++; return Response.json({ data: [['2026-12-01', 100], ['2027-03-01', 120]] }); };
const ahora = Date.parse('2027-04-20T12:00:00Z');
assert.equal(await factorIPC({ PLANILLAS: kv({ f: 1.05, t: ahora - 36e5 }) }, null, ahora), 1.05);
assert.equal(llamadas, 0);
const pend = [];
assert.equal(await factorIPC({ PLANILLAS: kv({ f: 1.05, t: ahora - 48 * 36e5 }) }, { waitUntil: p => pend.push(p) }, ahora), 1.05);
await Promise.all(pend); assert.equal(llamadas, 1); assert.equal(kv.puesto.f, 1.2);
assert.equal(await factorIPC({ PLANILLAS: kv(null) }, null, ahora), 1.2);
globalThis.fetch = async () => { throw new Error('caída'); };
assert.equal(await factorIPC({ PLANILLAS: kv(null) }, null, ahora), 1);
assert.equal(await factorIPC({ PLANILLAS: kv({ f: 1.3, t: 0 }) }, { waitUntil() {} }, ahora), 1.3);

// Respuesta HTML: se ajusta; lo que no es texto pasa igual.
let r = await conIPC(new Response('<p><!--ipc-->$90.000</p>', { headers: { 'content-type': 'text/html; charset=utf-8', 'content-length': '24' } }), 1.2);
assert.equal(await r.text(), '<p>$110.000</p>'); assert.equal(r.headers.get('content-length'), null);
r = await conIPC(new Response('x', { headers: { 'content-type': 'image/webp' } }), 1.2);
assert.equal(await r.text(), 'x');

// El cobro de una planilla en Mercado Pago sale con el precio ajustado.
let pref;
globalThis.fetch = async (url, op = {}) => {
  if (url.endsWith('/checkout/preferences')) { pref = JSON.parse(op.body); return Response.json({ init_point: 'https://www.mercadopago.com.ar/x' }); }
  return Response.json({ data: [['2026-12-01', 100], ['2027-03-01', 110]] });
};
await comprar('ventas-y-caja-diaria', 'https://mortups.com.ar', { MP_TOKEN: 't', PLANILLAS: kv(null) });
assert.equal(pref.items[0].unit_price, 10900);

// USD (planillas en inglés): IPC de EE. UU. del BLS, al ,99 más cercano; la marca desaparece.
for (const n of [4.99, 5.99, 7.99, 8.99, 10.99, 14.99]) assert.equal(ajustarUSD(n, 1), n.toFixed(2));
assert.equal(ajustarUSD(7.99, 1.03), '7.99');
assert.equal(ajustarUSD(7.99, 1.1), '8.99');
assert.equal(ajustarTexto('<!--ipc-->$11.900 · <!--cpi-->USD 7.99', 1.1, 1.1), '$12.900 · USD 8.99');
const bls = { Results: { series: [{ data: [
  { year: '2027', period: 'M03', value: '345.0' }, { year: '2027', period: 'M13', value: '1' },
  { year: '2026', period: 'M12', value: '300.0' }] }] } };
assert.deepEqual(serieBLS(bls), [['2027-03-01', 345], ['2026-12-01', 300]]);
assert.equal(serieBLS({ status: 'REQUEST_NOT_PROCESSED' }), null);
globalThis.fetch = async () => Response.json(bls);
assert.equal(await factorCPI({ PLANILLAS: kv(null) }, null, ahora), 1.15);
assert.equal(kv.puesto.f, 1.15);
globalThis.fetch = async () => Response.json({ status: 'REQUEST_NOT_PROCESSED' });
assert.equal(await factorCPI({ PLANILLAS: kv({ f: 1.02, t: 0 }) }, { waitUntil() {} }, ahora), 1.02);
r = await conIPC(new Response('<p><!--cpi-->USD 7.99</p>', { headers: { 'content-type': 'text/html' } }), 1, 1.1);
assert.equal(await r.text(), '<p>USD 8.99</p>');
console.log('ok ipc');
