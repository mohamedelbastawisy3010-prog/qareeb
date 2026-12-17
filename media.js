/* قريب — الصور والرسايل الصوتية
 * الملفات الكبيرة تنحفظ في IndexedDB (localStorage صغير ما يكفي للصور والصوت).
 */
'use strict';
const Media = (() => {
  const NSDB = 'qareeb-media' + (new URLSearchParams(location.search).get('u') || '');
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(NSDB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('m');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('m', mode), s = t.objectStore('m');
      const r = fn(s);
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
    });
  }
  const put = (id, dataUrl) => tx('readwrite', s => s.put(dataUrl, id));
  const get = id => tx('readonly', s => s.get(id));
  const del = id => tx('readwrite', s => s.delete(id));
  const clear = () => tx('readwrite', s => s.clear());
  /** كل الملفات [[المعرّف, البيانات]] (للنسخة الاحتياطية) */
  async function entries() {
    const keys = await tx('readonly', s => s.getAllKeys());
    const vals = await tx('readonly', s => s.getAll());
    return keys.map((k, i) => [k, vals[i]]);
  }

  // روابط جاهزة للعرض (نحوّل dataURL إلى blob مرة وحدة)
  const urls = new Map();
  async function url(id) {
    if (urls.has(id)) return urls.get(id);
    const d = await get(id); if (!d) return null;
    const u = URL.createObjectURL(await (await fetch(d)).blob());
    urls.set(id, u); return u;
  }

  function readFile(file) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  }
  async function loadImage(src) { const img = new Image(); img.src = src; await img.decode(); return img; }

  /** يصغّر الصورة (أطول ضلع max) ويحوّلها JPEG */
  async function compress(file, max = 1280, q = 0.75) {
    const img = await loadImage(await readFile(file));
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/jpeg', q), w: c.width, h: c.height };
  }
  /** صورة شخصية مربعة صغيرة (تنرسل لأصحابك مع اسمك) */
  async function avatar(file, size = 160) {
    const img = await loadImage(await readFile(file));
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
    return c.toDataURL('image/jpeg', 0.8);
  }
  function pickFile(accept, capture) {
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
      if (capture) i.capture = capture;
      i.onchange = () => res(i.files && i.files[0] || null);
      i.click();
    });
  }

  // ---------- تسجيل الصوت ----------
  // mp4/AAC يشتغل على الآيفون والأندرويد، فنفضّله إذا الجهاز يدعمه
  const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  const recType = () => (window.MediaRecorder && TYPES.find(t => MediaRecorder.isTypeSupported(t))) || '';
  let rec = null;
  async function startRec() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const type = recType();
    const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    const chunks = [];
    mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    mr.start(250);
    rec = { mr, stream, chunks, t0: Date.now(), type: mr.mimeType || type || 'audio/webm' };
    return rec;
  }
  /** يوقف التسجيل. cancel = يرمي التسجيل */
  function stopRec(cancel) {
    return new Promise(res => {
      if (!rec) return res(null);
      const r = rec; rec = null;
      r.mr.onstop = async () => {
        r.stream.getTracks().forEach(t => t.stop());
        if (cancel) return res(null);
        const blob = new Blob(r.chunks, { type: r.type });
        const data = await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); });
        res({ data, dur: Math.round((Date.now() - r.t0) / 1000), wave: await waveOf(blob) });
      };
      try { r.mr.stop(); } catch { res(null); }
    });
  }
  /** موجة الصوت الحقيقية: 28 عمود من قوة الصوت في كل جزء من التسجيل */
  async function waveOf(blob, n = 28) {
    try {
      const c = Sfx.context(); if (!c) return null;
      const buf = await c.decodeAudioData(await blob.arrayBuffer());
      const d = buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / n)), out = [];
      for (let i = 0; i < n; i++) {
        let s = 0; for (let j = i * step; j < (i + 1) * step && j < d.length; j++) s += d[j] * d[j];
        out.push(Math.sqrt(s / step));
      }
      const max = Math.max(...out) || 1;
      return out.map(v => Math.round(12 + 88 * Math.pow(v / max, 0.7)));
    } catch { return null; }
  }
  const recording = () => !!rec;
  const supportsRec = () => !!(window.MediaRecorder && navigator.mediaDevices);

  return { waveOf, put, get, del, clear, entries, url, compress, avatar, pickFile, startRec, stopRec, recording, supportsRec };
})();
