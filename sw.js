// Service worker: abre sem rede e se atualiza sozinho (padrão do Ritmo).
// A cada versão publicada, mude VERSAO: o iPhone baixa o app novo sozinho.
const VERSAO = '2026-12-31.4';
const CASCA = 'bv-casca-' + VERSAO;
const IA = 'bv-ia-mediapipe-1.5.0'; // arquivos grandes da IA: baixados uma vez só
const ARQUIVOS = ['./', 'index.html', 'style.css', 'app.js', 'deteccao.js', 'sons.js', 'pecas.js', 'visao.js', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CASCA)
    .then((c) => c.addAll(ARQUIVOS.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CASCA && k !== IA).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (/\/(vendor|modelo)\//.test(url.pathname)) {
    e.respondWith(caches.open(IA).then((c) => c.match(req).then((r) => r || fetch(req).then((n) => {
      if (n.ok) c.put(req, n.clone());
      return n;
    }))));
    return;
  }
  // Rede primeiro: o app fica sempre na versão mais nova; sem rede, a cópia guardada.
  e.respondWith(fetch(req, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(CASCA).then((c) => c.put(req, copia)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./'))));
});
