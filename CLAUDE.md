# mortups

Sitio comercial de mortups (mortups.com.ar): HTML, CSS y JS sin framework ni dependencias, servido por un Cloudflare Worker (`src/worker.js`, assets en `public/`, KV `PLANILLAS`).

- Diseño y producto: leé `DESIGN.md` y `PRODUCT.md` antes de tocar la UI o los textos.
- Textos en voseo rioplatense, escritos para vender (skills de copywriting/cro).
- Sin build. Verificación: `node --check src/worker.js` (corre sola al terminar, hook Stop); tests: `node tools/test_pago.mjs` y `node tools/test_ipc.mjs`.
- Precios en pesos: llevan la marca `<!--ipc-->` y el worker los ajusta por IPC (src/ipc.js); los USD de las planillas en inglés llevan `<!--cpi-->USD 7.99` y se ajustan por IPC de EE. UU. (BLS). Páginas con precios tienen que estar en `run_worker_first`.
- Planillas en inglés: precio USD = ARS/1666 al ,99 (tools/productos.py `usd`); link de compra en el campo `en` de productos.json.
- Al terminar: commit y push directo a `main`, sin PR (ver memoria mortups-push-directo para las credenciales).
