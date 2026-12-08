<div align="center">

# mortups

**Diseño web y marketing online para negocios de Argentina: catálogos, menús con QR y pedidos por WhatsApp.**
<br>Sitio comercial propio: estático, liviano y medible, con un Worker que envía conversiones al servidor y un banner de consentimiento que respeta la decisión del visitante.

[![Ver en vivo](https://img.shields.io/badge/ver%20en%20vivo-8B2CFF?style=for-the-badge)](https://mortups.com.ar)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)
![Sin framework](https://img.shields.io/badge/HTML%20%C2%B7%20CSS%20%C2%B7%20JS-sin%20framework-111111?style=for-the-badge)
![Sin dependencias](https://img.shields.io/badge/dependencias-0-2ea44f?style=for-the-badge)

<img src="public/img/og.jpg" alt="Vista previa de mortups" width="720">

</div>

## ¿Qué es?

mortups es mi emprendimiento: diseño web y marketing online para negocios de Argentina (catálogos, menús con QR, sistemas de registro y pedidos por WhatsApp). Este repo es **el sitio con el que lo vendo**, y también un caso real de producto: oferta, precios, textos legales para Argentina y medición, todo en producción.

## Qué tiene

- **Rápido y simple.** Menos de 0,5 MB en total, sin framework, sin paso de build y con dos archivos JavaScript propios (`track.js` y `demo.js`).
- **Medición con consentimiento.** Google Analytics, Google Ads, Meta Pixel y TikTok Pixel no se cargan hasta que el visitante acepta. Si rechaza, no se activa nada.
- **Conversiones del lado del servidor.** Un Worker de Cloudflare envía el evento a la Conversions API de Meta y a la Events API de TikTok, con el mismo `event_id` que el navegador para que no se cuente dos veces.
- **Atribución de ventas por WhatsApp.** Cada clic agrega un código `Ref` al mensaje; cuando se cierra la venta, ese código permite subirla como conversión offline.
- **Seguridad.** Política CSP estricta, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` y `nosniff`; el Worker valida el origen y limita los campos que acepta.
- **SEO y compartir.** Datos estructurados (JSON-LD), sitemap, robots, Open Graph y Twitter Cards.
- **Legales para Argentina.** Privacidad, términos, cookies y trámites de arrepentimiento y baja.

## Cómo funciona la medición

```mermaid
sequenceDiagram
  participant V as Visitante
  participant S as Sitio (Assets)
  participant W as Worker /api/track
  participant M as Meta CAPI
  participant T as TikTok Events API
  V->>S: Abre la página
  V->>V: Acepta o rechaza cookies
  V->>V: Toca un botón de WhatsApp (se agrega "Ref")
  V->>M: Píxel del navegador (event_id)
  V->>W: sendBeacon con el mismo event_id
  W->>M: Evento Lead (servidor)
  W->>T: Evento Contact (servidor)
```

Si el visitante rechaza las cookies, no se envía ningún evento, ni del navegador ni del servidor.

## Stack

| Capa | Tecnología |
|---|---|
| Hosting y edge | Cloudflare Workers + Static Assets |
| Frontend | HTML y CSS a mano (`site.css` compartido), `track.js` y `demo.js` |
| Servidor | Worker en JavaScript (`src/worker.js`) |
| Medición | Google tag, Meta Pixel y CAPI, TikTok Pixel y Events API |

## Estructura

```
public/
  index.html        página principal
  site.css          sistema visual compartido por todas las páginas
  fonts/hanken-grotesk.woff2 tipografía autoalojada (Hanken Grotesk, OFL)
  track.js          consentimiento + eventos
  tienda.js         filtro por rubro de la tienda de planillas
  demo.js           ejemplos interactivos de la portada
  catalogo-web/ menu-digital-qr/   guías por servicio
  sitemap.xml robots.txt
  _headers          CSP y cabeceras de seguridad
  cookies/ privacidad/ terminos/
  img/
src/worker.js       POST /api/track → Meta y TikTok
tools/productos.*   datos y generador de la tienda de planillas
wrangler.jsonc      assets + run_worker_first en /api/*
```

## Correrlo en local

```bash
npx wrangler dev
```

Abre `http://localhost:8787`. Necesita Node.js.

## Productos digitales (planillas, software y guías)

La tienda de `/productos-digitales/` se genera desde `tools/productos.json`. Cada producto tiene un `tipo`: `planilla` (Excel / Google Sheets), `software` o `guia` (PDF). Para sumar o publicar uno:

1. Agregá o editá su bloque en `tools/productos.json` (nombre, tipo, rubro, qué incluye; vista de ejemplo para planillas y software, o subtítulo, páginas e índice para guías). Para venderla, poné `"estado": "disponible"`, el `precio` y, si tenés, el link de pago de Mercado Pago en `mp`.
2. Corré `python3 tools/productos.py`. Regenera la tienda, la página de cada producto, la sección de la portada, el enlace en la página del rubro y el sitemap.

## Configuración

1. En `public/track.js` completá `C` con los IDs públicos (GA4, Ads, Meta, TikTok). Sin IDs no se carga nada ni aparece el banner. `public/demo.js` maneja los ejemplos interactivos de la portada.
2. En `wrangler.jsonc` cargá `META_PIXEL_ID` y `TIKTOK_PIXEL_ID` (variables).
3. Los tokens son secretos y no se suben al repo:
   ```bash
   npx wrangler secret put META_TOKEN
   npx wrangler secret put TIKTOK_TOKEN

### Venta de planillas con entrega automática (Mercado Pago)
- `npx wrangler secret put MP_TOKEN` → Access Token de producción de la app mortups.
- Planillas en el KV `PLANILLAS` (clave = slug): `npx wrangler kv key put --binding PLANILLAS <slug> --path <archivo.xlsx> --remote`. Nunca en el repo.
- `/api/comprar/<slug>` arma el pago; al volver aprobado, `/api/descarga` entrega el .xlsx (30 días). Sin token cae al link `mp` de `tools/productos.json`. Test: `node tools/test_pago.mjs`.
   ```
   Para pruebas locales usá un archivo `.dev.vars` (ya está en `.gitignore`). Los códigos `META_TEST_CODE` y `TIKTOK_TEST_CODE` permiten ver los eventos en las herramientas de prueba de cada plataforma.
4. Deploy: automático. El repo está conectado a Cloudflare y cada push a `main` se publica solo.

## Decisiones de diseño

- **Estático y sin framework**: carga rápida y cero build. A cambio, no hay componentes reutilizables.
- **El Worker corre solo en `/api/*`** (`run_worker_first`), así que el resto se sirve directo como archivos estáticos.
- **Navegador y servidor con el mismo `event_id`**, que es la forma que usan Meta y TikTok para deduplicar.
- **GA4 no se envía por servidor** para no duplicar eventos; se mide desde el navegador.
- **La venta se cierra en WhatsApp, no en el sitio**: un clic no es una venta. Por eso el código `Ref`.
- **Consentimiento primero**: nada se carga ni se envía antes de aceptar.

## Límites y próximos pasos

- Mide clics a WhatsApp, no ventas; la importación de conversiones offline es manual.
- No hay tests automatizados todavía.
- Los IDs de medición no están cargados en este repo público.
- Próximo: testimonios de clientes y cargar los IDs de medición.

## English summary

A production sales site for my web and WhatsApp-ordering service in Argentina. Static, dependency-free, deployed on Cloudflare Workers, with a consent banner, a Worker that sends deduplicated server-side events to Meta Conversions API and TikTok Events API, strict CSP headers and Argentina-specific legal pages.

## Licencia y autor

© 2026 Lautaro Mortarotti. Código publicado para mostrar mi trabajo; todos los derechos reservados.

Hecho en Mendoza, Argentina · [@themortamc](https://github.com/themortamc) · [mortups.com.ar](https://mortups.com.ar)
