/**
 * Service worker de Cartago Viva 360 IA.
 *  ESTRATEGIAS
 *  · html, js, css (y lo demás del mismo origen): RED PRIMERO (abajo).
 *  · vendor/, tiles/, assets/: CACHÉ PRIMERO (archivos pesados que no cambian).
 *  · data/ y figuras/ (solo datos e imágenes; el código de figuras/ va red primero):
 *    CACHÉ PRIMERO con actualización en segundo plano
 *    (responde al instante y deja lista la versión nueva para la próxima vez).
 *  · El paquete «Descargar para usar sin internet» (js/movil.js, lee
 *    offline-manifest.json) se guarda en la caché 'cv360-offline', que NO se
 *    borra al cambiar VERSION.
 *  RED PRIMERO:
 *  · Con conexión: SIEMPRE se pide a la red (cache: 'no-cache' revalida con el
 *    servidor), así nunca se sirven archivos viejos; la respuesta se guarda.
 *  · Sin conexión (o si la red tarda más de 6 s): se responde con la copia guardada.
 *  · Solo GET del mismo origen y de los CDN de librerías estáticas. NUNCA las APIs
 *    (USGS, Open-Meteo, IA…): sus datos no se suplantan con copias viejas y las
 *    llamadas a la IA llevan la clave del usuario.
 *  · Para desactivarlo: menú ⋯ › Recursos del celular › «Borrar caché».
 *  Cambie VERSION para invalidar la caché anterior.
 */
const VERSION = 'cv360-v2';
const OFFLINE = 'cv360-offline';
const CACHE_PRIMERO = /\/(vendor|tiles|assets)\//;
const CACHE_Y_ACTUALIZA = /\/(data|figuras)\/.+\.(json|geojson|csv|png|jpe?g|webp|svg|gif)$/i;
const CDN = ['unpkg.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const BASE = ['./', 'index.html', 'manifest.webmanifest', 'img/icono-192.png', 'img/icono-512.png'];

const cacheable = (url) => {
  const u = new URL(url);
  if (u.origin === self.location.origin) return !u.pathname.endsWith('sw.js');
  return CDN.includes(u.hostname) && !/pyodide/i.test(u.pathname);   // Pyodide pesa decenas de MB: no se guarda
};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.allSettled(BASE.map((u) => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('cv360-') && k !== VERSION && k !== OFFLINE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/** Precaché tolerante: la página envía la lista de recursos que ya cargó (incluye data/). */
self.addEventListener('message', (e) => {
  if (e.data?.tipo !== 'precache' || !Array.isArray(e.data.urls)) return;
  const urls = [...new Set(e.data.urls)].filter((u) => { try { return cacheable(u); } catch { return false; } });
  // De a dos descargas a la vez y desde la caché HTTP del navegador (lo ya cargado no vuelve a la red).
  e.waitUntil(caches.open(VERSION).then(async (c) => {
    let i = 0;
    const trabajador = async () => {
      while (i < urls.length) {
        const u = urls[i++];
        try {
          if (await c.match(u)) continue;
          const r = await fetch(u, { cache: 'force-cache', mode: new URL(u).origin === self.location.origin ? 'same-origin' : 'cors', credentials: 'omit' });
          if (r.ok && r.status === 200) await c.put(u, r);
        } catch { /* se intentará en otra visita */ }
      }
    };
    await Promise.all([trabajador(), trabajador()]);
  }));
});

async function redPrimero(req) {
  const cache = await caches.open(VERSION);
  const mismo = new URL(req.url).origin === self.location.origin;
  // (Una navegación no admite RequestInit: se rehace con la URL.)
  const fresca = mismo ? (req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' })) : req;
  const red = fetch(fresca).then((r) => {
    if (r && (r.status === 200 || r.type === 'opaque')) cache.put(req, r.clone()).catch(() => {});
    return r;
  });
  try {
    // Señal débil: si la red tarda más de 6 s y hay copia, se usa la copia (la red sigue y actualiza).
    const copia = cache.match(req, { ignoreVary: true });
    return await Promise.race([red, new Promise((ok, mal) => setTimeout(async () => { const c = await copia; c ? ok(c) : red.then(ok, mal); }, 6000))]);
  } catch (err) {
    const c = await buscar(req) || (req.mode === 'navigate' ? await cache.match('index.html') || await cache.match('./') : null);
    if (c) return c;
    throw err;
  }
}

/** Busca primero en la caché de esta VERSION y luego en el paquete sin conexión. */
async function buscar(req) {
  return (await (await caches.open(VERSION)).match(req, { ignoreVary: true })) || (await (await caches.open(OFFLINE)).match(req, { ignoreVary: true }));
}
/** Caché primero; si falta, red y se guarda SIN esperar a que termine de guardarse. */
async function cachePrimero(req, actualizar) {
  const copia = await buscar(req);
  const red = () => fetch(req).then((r) => {
    if (r && r.ok && r.status === 200) {
      const copia = r.clone();   // se clona ANTES de entregar la respuesta (luego el cuerpo ya estaría en uso)
      caches.open(VERSION).then((c) => c.put(req, copia)).catch(() => {});
    }
    return r;
  });
  if (copia) {
    if (actualizar) red().catch(() => {});   // la próxima vez ya está la versión nueva
    return copia;
  }
  return red();
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let ok = false;
  try { ok = cacheable(req.url); } catch { ok = false; }
  if (!ok) return;                       // el navegador lo resuelve como siempre
  // Descarga del paquete sin conexión (js/movil.js la guarda ella misma) y rangos de video/audio: directo a la red.
  if (req.headers.get('X-CV360-Descarga') || req.headers.has('range')) return;
  const ruta = new URL(req.url).pathname;
  const mismo = new URL(req.url).origin === self.location.origin;
  // Recarga forzada (fetch(url, {cache:'reload'}), Ctrl+F5): siempre red primero, como pide docs/CONTINUAR.md.
  if (req.cache === 'reload' || req.cache === 'no-store') e.respondWith(redPrimero(req).catch(() => fetch(req)));
  else if (mismo && CACHE_PRIMERO.test(ruta)) e.respondWith(cachePrimero(req, false).catch(() => fetch(req)));
  else if (mismo && CACHE_Y_ACTUALIZA.test(ruta)) e.respondWith(cachePrimero(req, true).catch(() => fetch(req)));
  else e.respondWith(redPrimero(req).catch(() => fetch(req)));
});
