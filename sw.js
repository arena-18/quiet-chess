// Saves the whole game on the device, so it opens and plays without internet.
const V = 'qc-4a0ba9a405', EXT = 'qc-ext-1';
const FILES = ["./","style.css","chess.js","worker.js","pieces.js","lessons.js","puzzles.js","bots.js","coach.js","board.js","guide.js","app.js","web.css","web.js","manifest.webmanifest","icon-180.png","icon-192.png","icon-512.png"];
const SF = 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js', FONT = 'https://fonts.googleapis.com/css2?family=Figtree:wght@400..700&display=swap';
const outside = u => u.startsWith('https://cdnjs.cloudflare.com/') || u.startsWith('https://fonts.googleapis.com/') || u.startsWith('https://fonts.gstatic.com/');
async function ext(url) {
  const c = await caches.open(EXT), hit = await c.match(url); if (hit) return hit;
  const r = await fetch(url, { mode: 'cors', credentials: 'omit' }); if (r.ok) await c.put(url, r.clone()); return r;
}
async function extras() { // the font and Stockfish: nice to have, so a failure here never blocks the game
  await Promise.allSettled([ext(SF), ext(FONT).then(async r => { const css = await r.clone().text(); await Promise.all([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => ext(m[1]))); })]);
}
addEventListener('install', e => { skipWaiting(); e.waitUntil((async () => { const c = await caches.open(V); await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))); await extras(); })()); });
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('qc-') && k !== V && k !== EXT) await caches.delete(k); await clients.claim(); })()));
addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return; const u = new URL(q.url);
  if (u.origin === location.origin) e.respondWith((async () => { const c = await caches.open(V); return (await c.match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true })) || fetch(q); })());
  else if (outside(q.url)) e.respondWith(ext(q.url));
});
