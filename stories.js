/* قريب — الحالات (ستوري) تختفي بعد 24 ساعة.
 * ما فيه سيرفر: لما تتصل بصاحبك، كل واحد يرسل حالاته للثاني مباشرة.
 */
'use strict';
const Stories = (() => {
  const DAY = 864e5, MAX = 10, DUR = 5500;
  const BGS = ['linear-gradient(135deg,#ff8a5c,#ff5f8a)', 'linear-gradient(135deg,#5ff2d6,#1fb5d9)', 'linear-gradient(135deg,#7a5cff,#ff5f8a)',
    'linear-gradient(135deg,#ffb36b,#ffd86b)', 'linear-gradient(135deg,#1d1650,#3a2f8a)', 'linear-gradient(135deg,#2fe0a4,#0f9a72)'];
  let mine = store.get('myStories', []);       // [{id, kind, text, bg, ts, views{num:ts}}]
  let others = store.get('stories', {});        // num -> [{id, kind, text, bg, ts, seen}]
  const save = () => { store.set('myStories', mine); store.set('stories', others); };
  const fresh = s => Date.now() - s.ts < DAY;

  function prune() {
    const dead = [];
    mine = mine.filter(s => fresh(s) || (dead.push(s.id), false));
    for (const n of Object.keys(others)) {
      others[n] = (others[n] || []).filter(s => fresh(s) || (dead.push(s.id), false));
      if (!others[n].length) delete others[n];
    }
    dead.forEach(id => Media.del('st_' + id).catch(() => { }));
    if (dead.length) save();
  }
  prune();
  setInterval(() => { prune(); renderRow(); }, 5 * 60000);

  // ---------- الإرسال ----------
  async function payload() {
    prune();
    const items = [];
    for (const s of mine) items.push({ id: s.id, kind: s.kind, text: s.text || '', bg: s.bg, ts: s.ts, media: s.kind === 'image' ? await Media.get('st_' + s.id) : undefined });
    return { t: 'stories', items };
  }
  async function onConn(num) { try { sendIfOpen(num, await payload()); } catch { } }
  async function broadcast() {
    const p = await payload();
    Object.keys(conns).forEach(n => contacts[n] && !contacts[n].blocked && sendIfOpen(n, p));
  }

  // ---------- الاستقبال ----------
  async function onData(num, d) {
    if (!contacts[num] || contacts[num].blocked) return;
    if (d.t === 'storySeen') {
      const s = mine.find(x => x.id === d.id);
      if (s && !(s.views || {})[num]) { s.views = Object.assign({}, s.views, { [num]: Date.now() }); save(); if (isOpen() && view.who === 'me') renderFoot(); }
      return;
    }
    if (!Array.isArray(d.items)) return;
    const old = others[num] || [], list = [];
    for (const it of d.items.slice(0, MAX)) {
      if (!it || typeof it.id !== 'string' || !/^[a-z0-9]{6,30}$/.test(it.id)) continue;
      const ts = +it.ts; if (!(ts > Date.now() - DAY && ts < Date.now() + 6e4)) continue;
      const kind = it.kind === 'image' ? 'image' : 'text';
      const prev = old.find(x => x.id === it.id);
      if (kind === 'image' && !prev) {
        if (typeof it.media !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(it.media) || it.media.length > 900000) continue;
        try { await Media.put('st_' + it.id, it.media); } catch { continue; }
      }
      list.push({ id: it.id, kind, text: String(it.text || '').slice(0, 300), bg: BGS.includes(it.bg) ? it.bg : BGS[0], ts, seen: prev ? prev.seen : false });
    }
    old.filter(x => !list.some(y => y.id === x.id)).forEach(x => Media.del('st_' + x.id).catch(() => { }));
    if (list.length) others[num] = list; else delete others[num];
    save(); renderRow();
  }

  // ---------- شريط الحالات فوق الدردشات ----------
  const unseen = n => others[n].some(s => !s.seen) ? 1 : 0;
  const latest = n => Math.max(...others[n].map(s => s.ts));
  function renderRow() {
    const row = $('storyRow'); if (!row || !me) return;
    const ppl = Object.keys(others).filter(n => contacts[n] && !contacts[n].blocked && others[n].length)
      .sort((a, b) => unseen(b) - unseen(a) || latest(b) - latest(a));
    row.innerHTML = `<button class="st ${mine.length ? 'ring' : ''}" data-n="me"><span class="st-av"><i class="avatar" id="stMeAv"></i>${mine.length ? '' : '<b class="st-plus">+</b>'}</span><small>حالتي</small></button>`
      + ppl.map(n => `<button class="st ${unseen(n) ? 'ring' : 'seen'}" data-n="${esc(n)}"><span class="st-av"><i class="avatar" data-av="${esc(nameOf(n))}" data-avn="${esc(n)}"></i></span><small>${esc(nameOf(n))}</small></button>`).join('');
    paintAvatar($('stMeAv'), me.name, me.photo); paintAll(row);
  }
  $('storyRow').addEventListener('click', e => {
    const b = e.target.closest('.st'); if (!b) return;
    if (b.dataset.n === 'me') { if (mine.length) open('me'); else compose(); }
    else open(b.dataset.n);
  });
  UI.longPress($('storyRow'), '.st[data-n="me"]', () => compose());

  // ---------- العارض ----------
  const el = document.createElement('div');
  el.id = 'storyView'; el.className = 'story-view hidden';
  el.innerHTML = `<div class="sv-bars" id="svBars"></div>
    <div class="sv-head"><i class="avatar sm" id="svAv"></i><div><b id="svName"></b><small id="svTime"></small></div><button class="icon-btn" id="svX" aria-label="إغلاق">✕</button></div>
    <div class="sv-body" id="svBody"></div>
    <div class="sv-foot" id="svFoot"></div>`;
  document.body.appendChild(el);
  const view = { who: null, list: [], i: 0, t0: 0, used: 0, paused: false, raf: 0 };
  const isOpen = () => !el.classList.contains('hidden');

  function open(who) {
    const list = who === 'me' ? mine : (others[who] || []);
    if (!list.length) return;
    Object.assign(view, { who, list: [...list], i: who === 'me' ? 0 : Math.max(0, list.findIndex(s => !s.seen)) });
    el.classList.remove('hidden', 'out'); el.style.transform = '';
    paintAvatar($('svAv'), who === 'me' ? me.name : nameOf(who), who === 'me' ? me.photo : photoOf(who));
    $('svName').textContent = who === 'me' ? 'حالتي' : nameOf(who);
    Sfx.play('swoosh'); UI.haptic(10);
    show(view.i);
  }
  async function show(i) {
    view.i = i; view.used = 0; view.t0 = performance.now(); view.paused = false;
    const s = view.list[i];
    $('svBars').innerHTML = view.list.map((_, k) => `<i class="${k < i ? 'done' : ''}"><b></b></i>`).join('');
    $('svTime').textContent = fmtTime(s.ts);
    const body = $('svBody');
    if (s.kind === 'image') {
      body.style.background = '#000';
      body.innerHTML = `<img alt="">${s.text ? `<p class="sv-cap">${esc(s.text)}</p>` : ''}`;
      const u = await Media.url('st_' + s.id).catch(() => null);
      if (u && view.list[view.i] === s) body.querySelector('img').src = u;
    } else {
      body.style.background = s.bg;
      body.innerHTML = `<p class="sv-text">${esc(s.text)}</p>`;
    }
    renderFoot();
    if (view.who !== 'me' && !s.seen) {
      s.seen = true; const o = (others[view.who] || []).find(x => x.id === s.id); if (o) o.seen = true; save();
      sendCtl(view.who, { t: 'storySeen', id: s.id });
    }
    cancelAnimationFrame(view.raf); tick();
  }
  function tick() {
    if (!isOpen()) return;
    const bar = $('svBars').children[view.i]; if (!bar) return;
    const t = view.paused ? view.used : view.used + performance.now() - view.t0;
    bar.firstChild.style.width = Math.min(100, t / DUR * 100) + '%';
    if (t >= DUR) return next();
    view.raf = requestAnimationFrame(tick);
  }
  function pause() { if (view.paused) return; view.used += performance.now() - view.t0; view.paused = true; }
  function resume() { if (!view.paused) return; view.t0 = performance.now(); view.paused = false; }
  function next() { if (view.i + 1 < view.list.length) show(view.i + 1); else close(); }
  function prev() { if (view.i > 0) show(view.i - 1); else show(0); }
  function close() {
    if (!isOpen()) return;
    cancelAnimationFrame(view.raf);
    el.classList.add('out');
    setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); $('svBody').innerHTML = ''; }, 250);
    renderRow();
  }
  let delArm = 0;
  function renderFoot() {
    const f = $('svFoot');
    if (view.who !== 'me') { f.innerHTML = ''; return; }
    const s = view.list[view.i], v = Object.entries(s.views || {});
    f.innerHTML = `<button id="svViews" class="sv-btn">👁 ${v.length ? 'شافها ' + v.length : 'محد شافها للحين'}</button><button id="svDel" class="sv-btn">🗑 حذف</button>
      <div id="svList" class="sv-list hidden">${v.sort((a, b) => b[1] - a[1]).map(([n, t]) => `<div><span>${esc(nameOf(n))}</span><small>${fmtTime(t)}</small></div>`).join('') || '<div>—</div>'}</div>`;
  }
  el.addEventListener('click', e => {
    if (e.target.closest('#svX')) { close(); return; }
    if (e.target.closest('#svViews')) { pause(); $('svList').classList.toggle('hidden'); if ($('svList').classList.contains('hidden')) resume(); return; }
    if (e.target.closest('#svDel')) {
      if (Date.now() - delArm > 4000) { delArm = Date.now(); pause(); e.target.closest('#svDel').textContent = 'اضغط مرة ثانية للحذف'; return; }
      const s = view.list[view.i];
      mine = mine.filter(x => x.id !== s.id); Media.del('st_' + s.id).catch(() => { }); save(); broadcast();
      UI.toast('انحذفت الحالة'); close(); return;
    }
  });
  // ضغطة على اليسار = التالي، اليمين = السابق، ضغطة مطوّلة = إيقاف مؤقت، سحب لتحت = إغلاق
  let downT = 0, holdT;
  $('svBody').addEventListener('pointerdown', () => { downT = Date.now(); holdT = setTimeout(pause, 180); });
  $('svBody').addEventListener('pointerup', e => {
    clearTimeout(holdT);
    if (Date.now() - downT < 180) { const r = el.getBoundingClientRect(); (e.clientX - r.left < r.width * 0.4 ? next : prev)(); }
    else resume();
  });
  UI.drag(el, {
    axis: 'y',
    start: e => !e.target.closest('.sv-foot,#svX'),
    begin: () => pause(),
    move: (dx, dy) => { el.style.transition = 'none'; el.style.transform = `translateY(${Math.max(0, dy)}px) scale(${1 - Math.min(0.15, Math.max(0, dy) / 1500)})`; },
    end: (dx, dy, v) => { el.style.transition = ''; if (dy > 120 || v > 0.7) close(); else { el.style.transform = ''; resume(); } },
  });

  // ---------- إضافة حالة ----------
  function compose() {
    const b = UI.openSheet(`<h3>حالة جديدة ✨</h3><p class="hint">تظهر لأصدقائك وتختفي بعد 24 ساعة</p>
      <div class="menu"><button data-a="img">📷 صورة</button><button data-a="text">✍️ كتابة</button></div>`);
    b.onclick = e => {
      const a = e.target.closest('[data-a]'); if (!a) return; UI.closeSheet();
      setTimeout(a.dataset.a === 'img' ? composeImage : composeText, 230);
    };
  }
  async function composeImage() {
    const f = await Media.pickFile('image/*'); if (!f) return;
    let img; try { img = await Media.compress(f, 1080, 0.72); } catch { return UI.toast('ما قدرنا نفتح الصورة'); }
    const b = UI.openSheet(`<div class="st-prev"><img src="${img.data}" alt=""></div>
      <div class="field"><input id="stCap" maxlength="200" placeholder=" "><label>اكتب تعليق (اختياري)</label></div>
      <div class="row"><button class="btn primary" id="stGo">انشر الحالة</button></div>`);
    b.querySelector('#stGo').onclick = () => { UI.closeSheet(); post({ kind: 'image', text: $('stCap').value.trim(), data: img.data }); };
  }
  function composeText() {
    let bg = BGS[0];
    const b = UI.openSheet(`<div class="st-prev text" id="stBox" style="background:${bg}"><textarea id="stText" maxlength="300" placeholder="شو في بالك؟"></textarea></div>
      <div class="swatches">${BGS.map((g, i) => `<button data-i="${i}" style="background:${g}" class="${i ? '' : 'on'}"></button>`).join('')}</div>
      <div class="row"><button class="btn primary" id="stGo">انشر الحالة</button></div>`);
    setTimeout(() => $('stText').focus(), 350);
    b.querySelector('.swatches').onclick = e => {
      const s = e.target.closest('[data-i]'); if (!s) return;
      bg = BGS[+s.dataset.i]; $('stBox').style.background = bg;
      b.querySelectorAll('.swatches button').forEach(x => x.classList.toggle('on', x === s)); Sfx.play('tap');
    };
    b.querySelector('#stGo').onclick = () => {
      const t = $('stText').value.trim(); if (!t) return UI.shake($('stText'));
      UI.closeSheet(); post({ kind: 'text', text: t, bg });
    };
  }
  async function post({ kind, text, bg, data }) {
    const s = { id: uid(), kind, text: text || '', bg: bg || BGS[0], ts: Date.now(), views: {} };
    if (data) { try { await Media.put('st_' + s.id, data); } catch { return UI.toast('ما قدرنا نحفظ الصورة'); } }
    mine.push(s);
    while (mine.length > MAX) { const x = mine.shift(); Media.del('st_' + x.id).catch(() => { }); }
    save(); renderRow(); broadcast();
    Sfx.play('connected'); UI.haptic(20);
    UI.toast('انضافت حالتك ✓ تختفي بعد 24 ساعة');
  }

  return { onConn, onData, renderRow, broadcast, compose, open, close, isOpen };
})();
