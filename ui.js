/* قريب — الإيماءات والحركات */
'use strict';
const UI = (() => {
  const $ = id => document.getElementById(id);
  const native = window.QareebNative || null;
  let vibeOn = true;

  // ---------- اهتزاز خفيف ----------
  function haptic(ms = 12) {
    if (!vibeOn) return;
    if (native && native.haptic) { native.haptic(ms); return; }
    const ua = navigator.userActivation;
    if (navigator.vibrate && (!ua || ua.hasBeenActive)) navigator.vibrate(ms);
  }

  // ---------- تموّج عند اللمس ----------
  document.addEventListener('pointerdown', e => {
    Sfx.unlock();
    const el = e.target.closest('.rp'); if (!el) return;
    const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
    const s = document.createElement('span');
    s.className = 'ripple';
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    el.appendChild(s); setTimeout(() => s.remove(), 600);
  }, { passive: true });

  // ---------- أداة سحب عامة ----------
  /** opts: start(e)->bool, move(dx,dy,e), end(dx,dy,velocity,e) ; axis lock 'x' | 'y' | null */
  function drag(el, opts) {
    el.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      if (opts.start && opts.start(e) === false) return;
      const x0 = e.clientX, y0 = e.clientY, t0 = performance.now();
      let locked = !opts.axis, active = false, last = { x: x0, y: y0, t: t0 }, vel = 0;
      const mv = ev => {
        const dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!active && Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (!locked) {
          const horiz = Math.abs(dx) > Math.abs(dy) * 1.2;
          if ((opts.axis === 'x') !== horiz) return cleanup();   // حركة في الاتجاه الثاني: نتركها للتمرير
          locked = true;
        }
        if (!active) { active = true; opts.begin && opts.begin(e); }
        const now = performance.now();
        vel = ((opts.axis === 'y' ? ev.clientY - last.y : ev.clientX - last.x) / Math.max(1, now - last.t));
        last = { x: ev.clientX, y: ev.clientY, t: now };
        opts.move && opts.move(dx, dy, ev);
      };
      const up = ev => {
        cleanup();
        if (active) opts.end && opts.end(ev.clientX - x0, ev.clientY - y0, vel, ev);
        else opts.tap && opts.tap(ev, performance.now() - t0);
      };
      const cleanup = () => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
  }

  // ---------- ضغطة طويلة ----------
  function longPress(container, selector, cb) {
    let timer = null, target = null, x0 = 0, y0 = 0, fired = false;
    container.addEventListener('pointerdown', e => {
      target = e.target.closest(selector); if (!target) return;
      fired = false; x0 = e.clientX; y0 = e.clientY;
      target.classList.add('pressed');
      timer = setTimeout(() => { fired = true; target.classList.remove('pressed'); haptic(25); cb(target); }, 480);
    });
    const cancel = () => { clearTimeout(timer); target && target.classList.remove('pressed'); };
    container.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
    container.addEventListener('pointerup', cancel);
    container.addEventListener('pointercancel', cancel);
    container.addEventListener('contextmenu', e => e.preventDefault());
    // نمنع الضغطة العادية بعد الضغطة الطويلة
    container.addEventListener('click', e => { if (fired) { e.stopPropagation(); e.preventDefault(); fired = false; } }, true);
  }

  // ---------- النافذة السفلية (تنسحب لتحت عشان تنقفل) ----------
  let sheetClose = null;
  function openSheet(html, onClose) {
    const sh = $('sheet'), bd = $('backdrop');
    $('sheetBody').innerHTML = html;
    sh.classList.remove('hidden', 'out'); bd.classList.remove('hidden', 'out');
    sh.style.transform = ''; sh.style.animation = '';
    sheetClose = onClose || null;
    haptic(8); Sfx.play('pop');
    return $('sheetBody');
  }
  function closeSheet(y = 0) {
    const sh = $('sheet'), bd = $('backdrop');
    if (sh.classList.contains('hidden') || sh.classList.contains('out')) return;
    sh.style.setProperty('--y', y + 'px'); sh.style.transform = '';
    sh.classList.remove('dragging');
    sh.classList.add('out'); bd.classList.add('out');
    Sfx.play('swoosh');
    setTimeout(() => { sh.classList.add('hidden'); bd.classList.add('hidden'); }, 280);
    const f = sheetClose; sheetClose = null; f && f();
  }
  const sheetOpen = () => !$('sheet').classList.contains('hidden') && !$('sheet').classList.contains('out');
  $('backdrop').addEventListener('click', () => closeSheet());
  drag($('sheet'), {
    axis: 'y',
    start: e => !e.target.closest('input,button,.switch') && $('sheetBody').scrollTop === 0,
    begin: () => $('sheet').classList.add('dragging'),
    move: (dx, dy) => { $('sheet').style.transform = `translateY(${Math.max(0, dy)}px)`; },
    end: (dx, dy, v) => {
      const sh = $('sheet');
      if (dy > 110 || v > 0.6) closeSheet(Math.max(0, dy));
      else { sh.classList.remove('dragging'); sh.style.transition = 'transform .3s var(--spring)'; sh.style.transform = ''; setTimeout(() => sh.style.transition = '', 300); }
    },
  });

  // ---------- تنبيه صغير ----------
  let toastT;
  function toast(text, ms = 2600) {
    const t = $('toast');
    t.classList.add('hidden'); void t.offsetWidth;    // نعيد الحركة
    t.textContent = text; t.classList.remove('hidden');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), ms);
  }

  // ---------- هزة الحقل عند الخطأ ----------
  function shake(input) {
    const f = input.closest('.field') || input;
    f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
    haptic(40); Sfx.play('error'); input.focus();
  }

  return {
    haptic, drag, longPress, openSheet, closeSheet, sheetOpen, toast, shake,
    set vibe(v) { vibeOn = !!v; }, get vibe() { return vibeOn; },
  };
})();
