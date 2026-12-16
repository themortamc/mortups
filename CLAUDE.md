# mortups

Sitio comercial de mortups (mortups.com.ar): HTML, CSS y JS sin framework ni dependencias, servido por un Cloudflare Worker (`src/worker.js`, assets en `public/`, KV `PLANILLAS`).

- Diseño y producto: leé `DESIGN.md` y `PRODUCT.md` antes de tocar la UI o los textos.
- Textos en voseo rioplatense, escritos para vender (skills de copywriting/cro).
- Sin build. Verificación: `node --check src/worker.js` (corre sola al terminar, hook Stop); tests: `node tools/test_pago.mjs` y `node tools/test_ipc.mjs`.
- Precios en pesos: llevan la marca `<!--ipc-->` y el worker los ajusta por IPC (src/ipc.js); páginas con precios tienen que estar en `run_worker_first`.
- Al terminar: commit y push directo a `main`, sin PR (ver memoria mortups-push-directo para las credenciales).
