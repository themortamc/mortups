# mortups

Sitio comercial de mortups (mortups.com.ar): HTML, CSS y JS sin framework ni dependencias, servido por un Cloudflare Worker (`src/worker.js`, assets en `public/`, KV `PLANILLAS`).

- Diseño y producto: leé `DESIGN.md` y `PRODUCT.md` antes de tocar la UI o los textos.
- Textos en voseo rioplatense, escritos para vender (skills de copywriting/cro).
- Sin build. Verificación: `node --check src/worker.js` (corre sola al terminar, hook Stop).
- Al terminar: commit y push directo a `main`, sin PR (ver memoria mortups-push-directo para las credenciales).
