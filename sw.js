/* قريب — يخلي التطبيق يفتح بسرعة ويتثبت على الشاشة الرئيسية.
 * الشبكة أولاً (عشان أي تحديث يوصل على طول)، والنسخة المحفوظة إذا ما فيه نت. */
const CACHE = 'qareeb-v5';
const SHELL = ['./', './index.html', './style.css', './sounds.js', './ui.js', './fx.js', './app.js', './countries.js', './media.js', './stories.js', './lock.js', './icon.svg', './icon-180.png', './icon-192.png', './manifest.json', './version.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // الاتصال والمكتبات من برا: بدون تدخل
  e.respondWith(
    // no-cache: نسأل السيرفر كل مرة إذا الملف تغيّر، عشان التحديثات توصل على طول
    fetch(e.request.mode === 'navigate' ? new Request(e.request.url, { cache: 'no-cache' }) : new Request(e.request, { cache: 'no-cache' }))
      .then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
