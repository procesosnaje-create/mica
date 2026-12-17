// Service worker de la agenda: permite instalarla como app y abrirla sin internet.
// Estrategia: primero la red (para tener siempre la última versión) y, si no hay
// conexión, lo último que se guardó. Las tareas sin conexión las maneja Firestore.
const CACHE = 'agenda-v1';
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'app.js', 'datos.js', 'firebase-config.js',
  'manifest.webmanifest', 'iconos/icono.svg', 'iconos/icono-192.png', 'iconos/icono-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Solo los archivos de la app y la librería de Firebase; el resto (Firestore, login) pasa directo.
  const propio = url.origin === location.origin;
  const libreria = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (!propio && !libreria) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
