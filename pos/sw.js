// Yupana POS sin internet y al instante (service worker a mano, sin Workbox): guarda "la cáscara" de la app (la página, el
// código, los estilos, la letra de íconos y el inca de la entrada) y la abre aunque no haya internet.
// Patrones publicados: la PÁGINA va "primero la red, y si falla la caché" (web.dev, Offline Cookbook, "Network falling back
// to cache": https://web.dev/articles/offline-cookbook ; Workbox NetworkFirst con `networkTimeoutSeconds`:
// https://developer.chrome.com/docs/workbox/modules/workbox-strategies). Así la página siempre es la última publicada y se
// arregla sola si una versión mala quedó guardada. Lo que lleva su versión en el nombre (app.js?v=, c-HASH.js) no cambia nunca
// bajo la misma dirección: va de la caché primero (cache-first) y, si falta, de la red. `armar.mjs` pone la versión y la lista.
//
// Autoreparación (nadie tiene que hacer nada): (1) la página siempre se pide a la red (revalida; si responde bien se usa esa);
// (2) al instalar se anota la huella (SHA-256) de cada archivo con versión; cada archivo se comprueba al usarlo (el dañado o a
// medias se baja de nuevo en ese momento) y, por detrás en cada apertura, se revisa toda la caché; (3) la versión nueva toma el mando al terminar de instalar completa
// (`skipWaiting` + `clients.claim`), y las cachés viejas se borran solo cuando la nueva está completa.
//
// Solo mira la carpeta del POS (su alcance es donde está este archivo). NUNCA toca: la nube (Supabase), los `pos_*`, el inicio
// de sesión, Mercado Pago ni nada de otro dominio salvo la letra de Google; tampoco POST.
//
// Seguro de emergencia (solo para quien programa): publicar `sw.js` en su versión "quitar" (`ARMAR_SW=quitar node pos/armar.mjs`,
// ver `sw-quitar.js`) o abrir el POS con `?nosw` en la dirección: se borra todo y la página sigue por internet.
'use strict';

const VERSION = 'f43c0e8ea0';
// [dirección, ¿lleva su versión en el nombre?]
const PRECACHE = [["index.html",false],["app.js?v=4ef334e716",true],["estilos.css?v=4ef334e716",true],["c-23AAQL3Z.js",true],["c-2KMLPJCD.js",true],["c-4IF35IS4.js",true],["c-525D2UPA.js",true],["c-5VO2O42U.js",true],["c-6KVG6JDQ.js",true],["c-6SL43ENR.js",true],["c-6YWPTYQZ.js",true],["c-75UGET5B.js",true],["c-77WRAT7P.js",true],["c-7PCFRJ7I.js",true],["c-A2K2OTVO.js",true],["c-AMWWYSUC.js",true],["c-APP735XR.js",true],["c-AZXT7WKJ.js",true],["c-BA4EE5D5.js",true],["c-BSSJMRPD.js",true],["c-C363DBNT.js",true],["c-C77BY2U7.js",true],["c-DA3QEOW6.js",true],["c-DJNUVXEB.js",true],["c-DKWW4JBF.js",true],["c-DYKHPK3H.js",true],["c-E2ZRQASN.js",true],["c-E4G3K4MS.js",true],["c-EZ7FVSVQ.js",true],["c-FPQ64T5Y.js",true],["c-GXLDOU27.js",true],["c-HM5C4VBG.js",true],["c-HYDE5ALI.js",true],["c-ID6O5K35.js",true],["c-IDJ35AJX.js",true],["c-IYCBNQUR.js",true],["c-IYV5KY7L.js",true],["c-JBIY4QJ4.js",true],["c-JDI73NLJ.js",true],["c-JOSQQNEO.js",true],["c-KIEQ4HMM.js",true],["c-KYLWDEBS.js",true],["c-MING7NBR.js",true],["c-MTEQJMHJ.js",true],["c-NDCKUVOP.js",true],["c-NLGTDO26.js",true],["c-OFROVEXN.js",true],["c-OHLYDMCT.js",true],["c-OSPWJ62I.js",true],["c-Q7TXJTDZ.js",true],["c-RRY4XJAD.js",true],["c-RWNIL5NO.js",true],["c-RXFXGEEZ.js",true],["c-TVXWQ3ZV.js",true],["c-UMXXE4KX.js",true],["c-UYGWG5R4.js",true],["c-VWRROHXL.js",true],["c-WJG3MTIX.js",true],["c-WNGWVY6U.js",true],["c-Y7WMRD75.js",true],["c-YBQTDL75.js",true],["c-YV3GFBTK.js",true],["c-ZFD2SUPV.js",true],["c-ZYYBBTS3.js",true],["mdi.ttf",false],["icono.svg",false],["inca-abiertos.webp",false],["inca-celular.webp",false],["inca-senala-busto.webp",false]];
const PREFIX = 'yupana-pos-';
const CACHE = PREFIX + VERSION;
const FONTS = 'yupana-fonts';
const ALCANCE = self.registration.scope;
const BASE = new URL(ALCANCE).pathname;
const INDEX = new URL('index.html', ALCANCE).href;
// Dirección inventada (nunca se pide a la red) donde se guarda la huella de cada archivo con versión.
const HUELLAS = new URL('__huellas.json', ALCANCE).href;
// Cuánto se espera a la red para la página antes de abrir la guardada (conexión muy lenta).
const ESPERA_RED = 3000;
// Lo versionado en el nombre (app.js?v=, c-HASH.js) o precargado se sirve de la caché; lo demás de esta carpeta (los inca,
// el logo) se guarda al usarlo y se refresca por detrás.
const NO_GUARDAR = /\/(ia\/|fondo\.js$|sw\.js$)/;
const ESTATICO = /\.(?:js|css|webp|png|svg|ttf|woff2?|ico|json)$/;

async function sha(buf) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  let s = '';
  for (const b of h) s += b.toString(16).padStart(2, '0');
  return s;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // Si quedó una caché a medias con este mismo nombre, se empieza limpia.
      await caches.delete(CACHE);
      const cache = await caches.open(CACHE);
      const huellas = {};
      await Promise.all(
        PRECACHE.map(async ([url, versionado]) => {
          // Lo que no lleva versión en el nombre (la página, la letra de íconos) se baja saltando la caché del navegador.
          const href = new URL(url, ALCANCE).href;
          const res = await fetch(new Request(href, versionado ? {} : { cache: 'reload' }));
          if (!res.ok) throw new Error(`${url}: ${res.status}`);
          if (versionado) huellas[href] = await sha(await res.clone().arrayBuffer());
          await cache.put(href, res);
        }),
      );
      // La huella va al final: si falta, la caché no está completa. Si algo falló antes, la instalación falla y sigue la anterior.
      await cache.put(HUELLAS, new Response(JSON.stringify(huellas), { headers: { 'content-type': 'application/json' } }));
      // Completa: ya puede tomar el mando (es seguro: la página va primero a la red y lo versionado no cambia).
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Las cachés viejas se borran solo si la nueva está completa (tiene su huella).
      if (await (await caches.open(CACHE)).match(HUELLAS)) {
        for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
      }
      await self.clients.claim();
    })(),
  );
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

let huellasMem;
/** Las huellas de la instalación, leídas una vez mientras vive este service worker (se vuelven a leer si faltan). */
async function leerHuellas(cache) {
  if (huellasMem) return huellasMem;
  try {
    const m = await cache.match(HUELLAS);
    if (m) huellasMem = await m.json();
  } catch {
    // sin huellas legibles
  }
  return huellasMem;
}

/**
 * Comprueba la caché contra las huellas de la instalación: lo que falte o no coincida (dañado, a medias) se baja de nuevo de la
 * red; si no se puede arreglar, se quita para que se pida a la red. Nunca falla.
 */
async function verificar(cache) {
  try {
    const m = await cache.match(HUELLAS);
    if (!m) return;
    const huellas = await m.json();
    await Promise.all(
      Object.entries(huellas).map(async ([href, h]) => {
        try {
          const hit = await cache.match(href);
          if (hit && (await sha(await hit.clone().arrayBuffer())) === h) return;
          try {
            const res = await fetch(new Request(href, { cache: 'reload' }));
            if (res.ok && (await sha(await res.clone().arrayBuffer())) === h) {
              await cache.put(href, res);
              return;
            }
          } catch {
            // sin internet: no se puede arreglar ahora
          }
          if (hit) await cache.delete(href);
        } catch {
          // un archivo que no se pudo revisar no frena a los demás
        }
      }),
    );
  } catch {
    // sin huellas legibles: se sigue
  }
}

/**
 * Abrir la app: primero la red (revalida con el servidor; si responde bien en 3 s, esa página se usa y se guarda); si falla o
 * tarda más, la guardada (sin internet o conexión muy lenta). Nunca se sirve la guardada si la red respondió bien.
 */
async function navegar(event) {
  const cache = await caches.open(CACHE);
  const red = fetch(new Request(INDEX, { cache: 'no-cache' })).then((res) => {
    if (res.ok) event.waitUntil(cache.put(INDEX, res.clone()).catch(() => undefined));
    return res;
  });
  const sinRed = red.catch(() => undefined);
  const tarde = new Promise((r) => setTimeout(r, ESPERA_RED, undefined));
  // Abrir nunca espera la revisión de la caché: corre por detrás (lo que se use se repara al usarlo, ver `estatico`).
  event.waitUntil(verificar(cache));
  const res = await Promise.race([sinRed, tarde]);
  if (res && res.ok) return res;
  const hit = await cache.match(INDEX);
  if (hit) {
    // Si la red solo tardó, termina por detrás y deja la página nueva guardada.
    event.waitUntil(sinRed);
    return hit;
  }
  const ultima = res ?? (await sinRed);
  return ultima ?? new Response('Sin internet. Abre Yupana POS con internet una vez para guardarlo.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

/** Lo de esta carpeta: lo que se baja con versión en el nombre sale de la caché (comprobado contra su huella); lo demás, de la caché y se refresca por detrás. */
async function estatico(event, url) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  const versionado = url.searchParams.has('v') || /\/c-[A-Z0-9]+\.js$/.test(url.pathname);
  if (versionado) {
    const h = (await leerHuellas(cache))?.[req.url];
    if (!h) return hit ?? fetch(req).then((res) => res, () => Response.error());
    // Se comprueba antes de servirlo; si está dañado o falta, se baja de nuevo (reparar al usar).
    try {
      if (hit && (await sha(await hit.clone().arrayBuffer())) === h) return hit;
    } catch {
      // se trata como dañado
    }
    try {
      const res = await fetch(new Request(req.url, { cache: 'reload' }));
      if (res.ok && (await sha(await res.clone().arrayBuffer())) === h) {
        await cache.put(req.url, res.clone());
        return res;
      }
    } catch {
      // sin internet
    }
    if (hit) await cache.delete(req.url).catch(() => undefined);
    return Response.error();
  }
  const red = fetch(req)
    .then(async (res) => {
      if (res.ok && res.type === 'basic') await cache.put(req, res.clone());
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
