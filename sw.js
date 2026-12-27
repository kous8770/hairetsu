// オフライン対応(サーバーに置いた版だけで動く)
// ・アプリ本体(index.html など)：ネットにつながれば最新を取り、つながらない・4秒待っても返事がないときは前に保存した版を出す
// ・カード画像(公式サイト)：一度表示した画像は保存しておき、次からは保存した画像を出す
const APP = 'hairetsu-app-v1';
const IMG = 'hairetsu-img-v1';
const WAIT = 4000;   // ネットの返事をこの時間(ミリ秒)まで待つ
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(CORE)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== APP && k !== IMG).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'dcd.aikatsu.com') {
    e.respondWith(caches.open(IMG).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') c.put(req, res.clone());
        return res;
      } catch (err) {
        return Response.error();
      }
    }));
    return;
  }
  if (url.origin === self.location.origin) {
    const net = fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(APP).then(c => c.put(req, copy)).catch(() => {})); }
      return res;
    });
    e.waitUntil(net.catch(() => {}));   // 保存した版を先に出しても、最新の取得は続けて次に備える
    const saved = () => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
    e.respondWith(new Promise((resolve, reject) => {
      // 返事が来ないまま待ち続けると画面が真っ黒のままになるので、保存した版があれば出す(なければ待つ)
      const timer = setTimeout(() => saved().then(r => { if (r) resolve(r); }).catch(() => {}), WAIT);
      net.then(res => { clearTimeout(timer); resolve(res); }, err => {
        clearTimeout(timer);
        saved().then(r => (r ? resolve(r) : reject(err)), () => reject(err));
      });
    }));
  }
});
