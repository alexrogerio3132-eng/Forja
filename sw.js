/* Forja 1.10.0: guarda o app no aparelho para abrir na hora e funcionar sem internet.
   Ao publicar uma versão nova, mude o número em V e nos ?v= do index.html: o navegador baixa tudo de novo e apaga a cópia velha. */
const V = '1.10.0', CACHE = 'forja-' + V;
const ARQS = ['./', 'index.html'].concat(['app.js', 'alimentos.js', 'alimentos-lista.js', 'alimentos-camadas.js', 'exercicios.js'].map(f => f + '?v=' + V), ['manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'], ['topo', 'logo-f', 'cafe', 'almoco', 'lanche', 'jantar', 'ceia', 't-peito', 't-costas', 't-pernas', 't-bracos', 't-geral', 't-leve'].map(f => 'img/' + f + '.webp'));
self.addEventListener('install', e => {
  /* 1.8: cache 'reload' busca no servidor: sem isso o index.html podia vir da memória do navegador, ainda da versão velha */
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  /* o leitor de imagem (pasta ocr/) não muda entre versões do app: a cópia dele fica */
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('forja-') && k !== CACHE && !k.startsWith('forja-ocr-')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return; /* fontes e fotos dos exercícios: direto da internet */
  /* leitor de imagem: baixa só quando a pessoa usa e guarda para as próximas vezes (funciona sem internet depois) */
  if (new URL(r.url).pathname.includes('/ocr/')) {
    e.respondWith(caches.open('forja-ocr-5.1.1').then(c => c.match(r).then(m => m || fetch(r).then(resp => { if (resp.ok) c.put(r, resp.clone()); return resp; }))));
    return;
  }
  /* abrir o app (inclusive pelos atalhos ?acao=...) usa a página guardada */
  if (r.mode === 'navigate') { e.respondWith(caches.match('index.html').then(m => m || fetch(r)).catch(() => caches.match('./'))); return; }
  e.respondWith(caches.match(r).then(m => m || fetch(r)));
});
