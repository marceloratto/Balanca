// Faz o app abrir na obra mesmo sem internet. Com internet, a página é sempre a mais nova.
// Ao mudar qualquer arquivo, suba VERSAO aqui e o ?v= no index.html: página e código nunca se misturam.
const VERSAO = '5', CAIXA = 'camera-de-obra-' + VERSAO, PESSOAS = 'camera-de-obra-pessoas-1';       // o detector de pessoas é grande: fica guardado entre as versões
const ARQUIVOS = ['./', ...['estilo.css', 'dados.js', 'medir.js', 'carimbo.js', 'tela.js', 'camera.js', 'enquadrar.js', 'voz.js', 'editor.js', 'fotos.js', 'relatorio.js', 'app.js'].map(a => `${a}?v=${VERSAO}`),
  'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CAIXA).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('camera-de-obra-') && k !== CAIXA && k !== PESSOAS).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;     // o endereço pelo mapa vai direto para a internet
  if (e.request.url.includes('/pessoas/')) return e.respondWith(caches.open(PESSOAS).then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  if (e.request.mode !== 'navigate') return e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
  const guardada = () => caches.match('./');
  e.respondWith(Promise.race([
    fetch(new Request(e.request.url, {cache: 'no-cache'})).then(async r => r.ok ? r : await guardada() || r).catch(guardada),
    new Promise(ok => setTimeout(ok, 3000)).then(guardada).then(r => r || new Promise(() => {}))]));
});
