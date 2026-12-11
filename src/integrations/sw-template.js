/* Service worker de Foco. Lo genera el build: no editar en dist/. */
const VERSION = '__VERSION__';
const CACHE = `foco-${VERSION}`;
const IMAGES = 'foco-imagenes';
const PRECACHE = /* __PRECACHE__ */ [];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE && k !== IMAGES).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

/** Busca la página guardada: /entreno, /entreno/ y /entreno?dia=0 son la misma. */
async function offlinePage(request) {
  const { pathname } = new URL(request.url);
  const clean = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return (
    (await caches.match(request, { ignoreSearch: true, ignoreVary: true })) ??
    (await caches.match(clean)) ??
    (await caches.match('/hoy/')) ??
    Response.error()
  );
}

/** Una pantalla de la app: /hoy, /rutina/dia… (sin extensión de archivo). */
function isPage(url) {
  const last = url.pathname.split('/').pop() ?? '';
  return !last.includes('.');
}

/** La copia guardada de una pantalla, sin importar la barra final ni los parámetros. */
async function savedPage(url) {
  const clean = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  return (
    (await caches.match(url.pathname, { ignoreSearch: true, ignoreVary: true })) ??
    (await caches.match(clean, { ignoreVary: true }))
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Imágenes de wger: se guardan la primera vez que se ven, para verlas sin internet.
  if (url.hostname === 'wger.de' && url.pathname.startsWith('/media/')) {
    event.respondWith(
      caches.open(IMAGES).then(async (c) => {
        const hit = await c.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok || res.type === 'opaque') void c.put(request, res.clone());
        return res;
      }),
    );
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Páginas: primero la red (para tener la última versión), si no hay, la copia guardada.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
          return res;
        })
        .catch(() => offlinePage(request)),
    );
    return;
  }

  // Páginas pedidas por la navegación sin recarga (o el prefetch): son de esta misma versión
  // de la app, así que la copia guardada sirve y sale al instante, aunque la red ande lenta.
  if (isPage(url)) {
    event.respondWith(
      savedPage(url).then(
        (hit) =>
          hit ??
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(request, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Archivos (js, css, fuentes, íconos): primero la copia guardada.
  // ignoreSearch: Astro reintenta las islas con ?astro-retry=…; ignoreVary: los módulos JS
  // se piden con cabecera Origin y la copia guardada no, pero es el mismo archivo.
  event.respondWith(
    caches.match(request, { ignoreSearch: true, ignoreVary: true }).then(
      (hit) =>
        hit ??
        fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(request, copy));
          }
          return res;
        }),
    ),
  );
});
