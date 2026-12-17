/* قريب — قفل التطبيق برمز من 4 أرقام (وبالبصمة في الأندرويد).
 * الرمز ما ينحفظ نفسه: ينحفظ "بصمته" (SHA-256 مع ملح عشوائي).
 */
'use strict';
const Lock = (() => {
  let cfg = store.get('lock', null);           // {salt, hash, bio}
  let locked = false, hiddenAt = 0, mode = '', buf = '', first = '', forgotAt = 0;
  const AWAY = 30000;                           // يقفل إذا غبت أكثر من 30 ثانية

  const el = document.createElement('div');
  el.id = 'lock'; el.className = 'lock hidden';
  el.innerHTML = `<div class="aurora"><b></b><b></b></div>
    <div class="lock-in">
      <div class="mark mid"><i class="c1"></i><i class="c2"></i><i class="lens"></i></div>
      <h2 id="lkTitle"></h2><p id="lkSub" class="muted"></p>
      <div class="dots" id="lkDots"><i></i><i></i><i></i><i></i></div>
      <div class="pad" id="lkPad" dir="ltr">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="bio" id="lkBio" aria-label="البصمة">👆</button><button data-k="0">0</button><button data-k="del" aria-label="مسح">⌫</button></div>
      <button class="lk-link" id="lkForgot">نسيت الرمز؟</button><button class="lk-link hidden" id="lkCancel">إلغاء</button>
    </div>`;
  document.body.appendChild(el);
  const $l = id => el.querySelector('#' + id);

  async function hash(pin, salt) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
    return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const bioAvailable = () => !!(native && native.canBiometric && native.canBiometric());

  const TEXT = {
    unlock: ['قريب مقفول 🔒', 'اكتب رمزك'],
    set1: ['رمز جديد', 'اختار 4 أرقام تتذكرها'],
    set2: ['أكّد الرمز', 'اكتبه مرة ثانية'],
    off: ['إيقاف القفل', 'اكتب رمزك الحالي'],
  };
  function open(m, sub) {
    mode = m; buf = ''; dots();
    $l('lkTitle').textContent = TEXT[m][0];
    $l('lkSub').textContent = sub || TEXT[m][1];
    $l('lkForgot').classList.toggle('hidden', m !== 'unlock');
    $l('lkCancel').classList.toggle('hidden', m === 'unlock');
    $l('lkBio').style.visibility = m === 'unlock' && cfg && cfg.bio && bioAvailable() ? 'visible' : 'hidden';
    el.classList.remove('hidden', 'out');
  }
  function hide() { el.classList.add('out'); setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); }, 300); mode = ''; }
  function dots() { $l('lkDots').querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < buf.length)); }
  function fail(sub) {
    const d = $l('lkDots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake');
    UI.haptic(60); Sfx.play('error'); buf = ''; setTimeout(dots, 250);
    if (sub) $l('lkSub').textContent = sub;
  }

  async function submit() {
    const pin = buf;
    if (mode === 'unlock' || mode === 'off') {
      if (await hash(pin, cfg.salt) !== cfg.hash) return fail('رمز غلط، جرّب مرة ثانية');
      if (mode === 'unlock') return unlock();
      cfg = null; localStorage.removeItem(NS + 'lock'); hide(); UI.toast('انلغى قفل التطبيق 🔓'); return;
    }
    if (mode === 'set1') { first = pin; open('set2'); return; }
    if (mode === 'set2') {
      if (pin !== first) { open('set1'); fail('الرمزين مب نفس الشي، ابدأ من جديد'); return; }
      const salt = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
      cfg = { salt, hash: await hash(pin, salt), bio: bioAvailable() };
      store.set('lock', cfg); hide(); Sfx.play('connected');
      UI.toast(cfg.bio ? 'انقفل التطبيق 🔒 وتقدر تفتحه بالبصمة' : 'انقفل التطبيق 🔒', 3500);
    }
  }
  function unlock() {
    locked = false; hide(); Sfx.play('pop'); UI.haptic(15);
    if (typeof openChat !== 'undefined' && openChat) sendReads();
  }
  function lockNow() {
    if (!cfg || locked) return;
    locked = true; UI.closeSheet(); open('unlock');
    if (cfg.bio && bioAvailable()) setTimeout(tryBio, 450);
  }
  function tryBio() {
    if (!locked || !native || !native.biometric) return;
    window.qareebBio = ok => { if (ok && locked) unlock(); };
    native.biometric();
  }

  $l('lkPad').addEventListener('click', e => {
    const k = e.target.closest('[data-k]'); if (!k || !mode) return;
    const v = k.dataset.k;
    if (v === 'bio') return tryBio();
    if (v === 'del') { buf = buf.slice(0, -1); dots(); Sfx.play('tap'); return; }
    if (buf.length >= 4) return;
    buf += v; dots(); Sfx.play('tap'); UI.haptic(8);
    if (buf.length === 4) setTimeout(submit, 120);
  });
  $l('lkCancel').onclick = () => { hide(); };
  $l('lkForgot').onclick = async () => {
    if (Date.now() - forgotAt > 5000) { forgotAt = Date.now(); $l('lkSub').textContent = 'إذا نسيته: اضغط مرة ثانية ونمسح كل البيانات من هذا الجهاز'; return; }
    Object.keys(localStorage).filter(k => k.startsWith(NS)).forEach(k => localStorage.removeItem(k));
    try { await Media.clear(); } catch { }
    location.reload();
  };

  // يقفل لما ترجع للتطبيق بعد غياب
  const away = () => { hiddenAt = Date.now(); };
  const back = () => { if (cfg && hiddenAt && Date.now() - hiddenAt > AWAY && !(typeof cur !== 'undefined' && cur)) lockNow(); hiddenAt = 0; };
  document.addEventListener('visibilitychange', () => document.hidden ? away() : back());
  window.qareebPaused = away;      // من الأندرويد
  window.qareebResumed = back;

  return {
    init() { if (cfg) lockNow(); },
    enabled: () => !!cfg,
    bioOn: () => !!(cfg && cfg.bio),
    bioAvailable,
    isLocked: () => locked,
    toggle() { if (cfg) open('off'); else open('set1'); },
    toggleBio() { if (!cfg) return false; cfg.bio = !cfg.bio; store.set('lock', cfg); return cfg.bio; },
  };
})();
