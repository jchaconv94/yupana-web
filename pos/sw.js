// Yupana POS sin internet y al instante (service worker a mano, sin Workbox): guarda "la cáscara" de la app (la página, el
// código, los estilos, la letra de íconos y el inca de la entrada) y la abre desde el celular o la computadora sin esperar a la red.
// Patrones de web.dev "Service worker caching strategies" y Workbox: precache con versión, cache-first para lo que lleva su
// versión en el nombre, stale-while-revalidate para la letra de Google y la página (la nueva se usa en la PRÓXIMA apertura:
// nunca se recarga una venta a medias). `armar.mjs` pone la versión y la lista de archivos al armar.
//
// Solo mira la carpeta del POS (su alcance es donde está este archivo). NUNCA toca: la nube (Supabase), los `pos_*`, el inicio
// de sesión, Mercado Pago ni nada de otro dominio salvo la letra de Google; tampoco POST.
//
// Seguro de emergencia (si algo sale mal): publicar `sw.js` en su versión "quitar" (`ARMAR_SW=quitar node pos/armar.mjs`, ver
// `sw-quitar.js`) o abrir el POS con `?nosw` en la dirección: se borra todo y la página sigue por internet.
'use strict';

const VERSION = 'aa0f079cfa';
// [dirección, ¿lleva su versión en el nombre?]
const PRECACHE = [["index.html",false],["app.js?v=b8e385c770",true],["estilos.css?v=b8e385c770",true],["c-2EFZQPMR.js",true],["c-2WBREP72.js",true],["c-3MSNGIVJ.js",true],["c-42PYZTMH.js",true],["c-43F7FU7S.js",true],["c-4CR46JAE.js",true],["c-4HHOPH5Y.js",true],["c-4XO2KBID.js",true],["c-55QR3JB7.js",true],["c-AMSCF3HW.js",true],["c-B2W3GCQE.js",true],["c-BFH6H4A7.js",true],["c-BFQWH6OP.js",true],["c-BNQ346VV.js",true],["c-BQF6V62M.js",true],["c-C2G4WSIV.js",true],["c-DVMRCCE6.js",true],["c-E2LJK27L.js",true],["c-EG7M4TPG.js",true],["c-F6NIH6ES.js",true],["c-GG4AJIQY.js",true],["c-GXAXWPQ2.js",true],["c-HJ3MSCP5.js",true],["c-IEAEDRTD.js",true],["c-IQ4GKJKM.js",true],["c-M3QUYJG3.js",true],["c-MFKVXP6F.js",true],["c-MSOBEJWV.js",true],["c-MYEXX5GD.js",true],["c-N23EEE3S.js",true],["c-N6CKZVGR.js",true],["c-NUPZL2N3.js",true],["c-OJACMSJB.js",true],["c-PHN2OBVK.js",true],["c-PN6UCT3M.js",true],["c-PXODUXT2.js",true],["c-Q32244KX.js",true],["c-Q6XE6UXN.js",true],["c-R3NFZDFP.js",true],["c-SAF27PEZ.js",true],["c-SCS4V7VW.js",true],["c-SGJAPS27.js",true],["c-TKI66EIR.js",true],["c-U57LJ3AX.js",true],["c-U5IZWLDA.js",true],["c-UV37EGG6.js",true],["c-V6MPXNSY.js",true],["c-Y275K5UK.js",true],["c-YBF7OKS6.js",true],["c-YKCW7FK6.js",true],["c-YKFFUTPZ.js",true],["c-Z6H3RNTI.js",true],["mdi.ttf",false],["icono.svg",false],["inca-celular.webp",false],["inca-senala-busto.webp",false],["inca-senala.webp",false]];
const PREFIX = 'yupana-pos-';
const CACHE = PREFIX + VERSION;
const META = PREFIX + 'meta';
const FONTS = 'yupana-fonts';
const ALCANCE = self.registration.scope;
const BASE = new URL(ALCANCE).pathname;
const INDEX = new URL('index.html', ALCANCE).href;
// Lo versionado en el nombre (app.js?v=, c-HASH.js) o precargado se sirve de la caché; lo demás de esta carpeta (los inca,
// el logo) se guarda al usarlo y se refresca por detrás.
const NO_GUARDAR = /\/(ia\/|fondo\.js$|sw\.js$)/;
const ESTATICO = /\.(?:js|css|webp|png|svg|ttf|woff2?|ico|json)$/;

self.addEventListener('install', (event) => {
  // Sin skipWaiting: la versión nueva espera a la próxima apertura (ver `navegar`).
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        PRECACHE.map(async ([url, versionado]) => {
          // Lo que no lleva versión en el nombre (la página, la letra de íconos) se baja saltando la caché del navegador.
          const href = new URL(url, ALCANCE).href;
          const res = await fetch(new Request(href, versionado ? {} : { cache: 'reload' }));
          if (!res.ok) throw new Error(`${url}: ${res.status}`);
          await cache.put(href, res);
        }),
      );
      // Ya está completa: si otra pestaña abre la app, la toma de aquí (ver `navegar`).
      const meta = await caches.open(META);
      await meta.put('pendiente', new Response(CACHE));
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE && k !== META) await caches.delete(k);
      try {
        await (await caches.open(META)).delete('pendiente');
      } catch {
        // nada
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'saltar') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (!url.pathname.startsWith(BASE) || NO_GUARDAR.test(url.pathname)) return;
    if (req.mode === 'navigate') {
      // `?nosw`: la página va directo a internet (y se borra todo; ver `sw-registro.ts`).
      if (url.searchParams.has('nosw')) return;
      event.respondWith(navegar(event));
      return;
    }
    if (!ESTATICO.test(url.pathname)) return;
    event.respondWith(estatico(event, url));
    return;
  }
  // De otro dominio, solo la letra de Google (con CORS: nunca una respuesta opaca).
  if (url.hostname === 'fonts.googleapis.com') event.respondWith(letra(event, true));
  else if (url.hostname === 'fonts.gstatic.com') event.respondWith(letra(event, false));
});

/** Las cachés de Yupana POS que hay ahora (la actual y, mientras otra pestaña la usa, la anterior). */
async function nuestras() {
  return (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== META);
}

async function buscar(req, ignoreSearch) {
  const own = await caches.open(CACHE);
  const hit = await own.match(req, { ignoreSearch });
  if (hit) return hit;
  for (const k of await nuestras()) {
    if (k === CACHE) continue;
    const h = await (await caches.open(k)).match(req, { ignoreSearch });
    if (h) return h;
  }
  return undefined;
}

/**
 * Abrir la app: la página sale de la caché al instante (también sin internet). La versión nueva (que ya bajó completa y
 * espera) se usa en la siguiente apertura de la app: hoy se abre la de siempre y, si hay una nueva esperando, se le dice
 * que tome el mando y esta apertura ya sale con ella. Nunca se recarga una pantalla abierta.
 */
async function navegar(event) {
  const req = event.request;
  const espera = self.registration.waiting;
  if (espera) {
    try {
      const pendiente = await (await caches.open(META)).match('pendiente');
      const nombre = pendiente ? await pendiente.text() : '';
      const otra = nombre && nombre !== CACHE && (await caches.has(nombre)) ? await (await caches.open(nombre)).match(INDEX) : undefined;
      if (otra) {
        espera.postMessage('saltar');
        return otra;
      }
    } catch {
      // se sigue con la de siempre
    }
  }
  const hit = await buscar(INDEX, true);
  if (hit) {
    event.waitUntil(revisar());
    return hit;
  }
  try {
    return await fetch(req);
  } catch {
    return new Response('Sin internet. Abre Yupana POS con internet una vez para guardarlo.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
}

/** Por detrás: ¿salió una versión nueva? (la página de internet cambió: se pide al navegador revisar `sw.js`). */
async function revisar() {
  try {
    const res = await fetch(new Request(INDEX, { cache: 'no-cache' }));
    if (!res.ok) return;
    const cached = await (await caches.open(CACHE)).match(INDEX);
    if (cached && (await cached.text()) !== (await res.text())) await self.registration.update();
  } catch {
    // sin internet: nada que revisar
  }
}

/** Lo de esta carpeta: lo que se baja con versión en el nombre sale de la caché; lo demás, de la caché y se refresca por detrás. */
async function estatico(event, url) {
  const req = event.request;
  const hit = await buscar(req, false);
  const versionado = url.searchParams.has('v') || /\/c-[A-Z0-9]+\.js$/.test(url.pathname);
  if (hit && versionado) return hit;
  const red = fetch(req)
    .then(async (res) => {
      if (res.ok && res.type === 'basic') await (await caches.open(CACHE)).put(req, res.clone());
      return res;
    })
    .catch(() => undefined);
  if (hit) {
    event.waitUntil(red);
    return hit;
  }
  return (await red) ?? Response.error();
}

/** La letra de Google: la hoja de estilos se refresca por detrás; los archivos de letra no cambian (de la caché primero). */
async function letra(event, refrescar) {
  const req = event.request;
  const cache = await caches.open(FONTS);
  const hit = await cache.match(req);
  const red = fetch(req)
    .then(async (res) => {
      if (res.ok && res.type !== 'opaque') await cache.put(req, res.clone());
      return res;
    })
    .catch(() => undefined);
  if (hit) {
    if (refrescar) event.waitUntil(red);
    return hit;
  }
  return (await red) ?? Response.error();
}
