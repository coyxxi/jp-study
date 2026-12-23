/* 일본어 공부방 · 서비스 워커
   - 이 사이트의 파일(html·js·json·그림)만 다뤄요. Supabase·AI·글꼴 등 다른 주소는 건드리지 않아요.
   - 항상 인터넷의 최신 파일을 먼저 확인해요(바뀌지 않았으면 서버가 "그대로"라고만 답해서 빨라요).
     그래서 GitHub에 새 파일을 올리면 다음에 열 때 바로 새 화면이 나와요.
   - 인터넷이 끊겼을 때만 마지막으로 받아 둔 파일로 열어요. */
const CACHE = 'jp-study-v1';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 다른 주소는 브라우저에 맡겨요
  if (/\/config\.js$/.test(url.pathname)) return; // 연결 설정은 늘 그대로 받아요
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // no-cache: 브라우저에 남은 옛 파일을 쓰지 말고 서버에 바뀌었는지 먼저 물어봐요
      const res = await fetch(req, { cache: 'no-cache' });
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') { const home = await cache.match('./') || await cache.match('index.html'); if (home) return home; }
      throw err;
    }
  })());
});
