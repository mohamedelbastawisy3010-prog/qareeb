/* قريب — الأصوات (كلها مولّدة بالكود، بدون ملفات صوت) */
'use strict';
const Sfx = (() => {
  let ctx = null, out = null, loop = null;
  let enabled = true;

  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      out = ctx.createGain(); out.gain.value = 0.55;
      const comp = ctx.createDynamicsCompressor();
      out.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** نغمة وحدة بغلاف صوتي (هجوم سريع وخفوت طبيعي) */
  function tone(freq, at, dur, o = {}) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + at;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const peak = o.gain ?? 0.25;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (o.attack ?? 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(out);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  /** نغمة تشبه الماريمبا: أساسية + هارمونيك خفيف */
  function mallet(freq, at, dur = 0.35, gain = 0.22) {
    tone(freq, at, dur, { type: 'sine', gain });
    tone(freq * 4, at, dur * 0.25, { type: 'sine', gain: gain * 0.18 });
    tone(freq * 2, at, dur * 0.5, { type: 'triangle', gain: gain * 0.2 });
  }

  const sounds = {
    // شاشة البداية: دائرتين يقربون من بعض وبعدين لمعة
    intro() { mallet(523.25, 0.15, 0.5, 0.16); mallet(659.25, 0.45, 0.5, 0.16); mallet(1046.5, 0.8, 0.9, 0.2); tone(2093, 0.82, 0.6, { gain: 0.04 }); },
    tap() { tone(1700, 0, 0.035, { type: 'triangle', gain: 0.05 }); },
    send() { tone(420, 0, 0.16, { to: 1150, gain: 0.12 }); tone(1500, 0.08, 0.08, { gain: 0.04 }); },
    receive() { mallet(987.77, 0, 0.18, 0.2); mallet(1318.5, 0.09, 0.3, 0.2); },
    connected() { mallet(523.25, 0, 0.3); mallet(659.25, 0.09, 0.3); mallet(783.99, 0.18, 0.45); },
    end() { mallet(659.25, 0, 0.25, 0.18); mallet(440, 0.14, 0.45, 0.18); },
    error() { tone(196, 0, 0.18, { type: 'square', gain: 0.05 }); tone(185, 0.2, 0.22, { type: 'square', gain: 0.05 }); },
    pop() { tone(600, 0, 0.09, { to: 300, gain: 0.12 }); },
    swoosh() { tone(900, 0, 0.18, { to: 260, gain: 0.07, type: 'triangle' }); },
    toggle() { tone(1200, 0, 0.05, { type: 'triangle', gain: 0.07 }); },
  };

  // نغمة الرنين (مكالمة واردة) — لحن قصير يتكرر
  function ringOnce() {
    const n = [783.99, 987.77, 1174.66, 987.77, 783.99, 987.77, 1174.66, 1567.98];
    n.forEach((f, i) => mallet(f, i * 0.15, 0.32, 0.26));
  }
  // نغمة الانتظار (المتصل يسمعها)
  function backOnce() { tone(440, 0, 1.1, { gain: 0.07, attack: 0.05 }); tone(480, 0, 1.1, { gain: 0.07, attack: 0.05 }); }

  return {
    get enabled() { return enabled; },
    set enabled(v) { enabled = !!v; if (!enabled) this.stopLoop(); },
    unlock() { ac(); },
    play(name) { if (enabled && sounds[name]) try { sounds[name](); } catch (e) { } },
    startLoop(kind) {
      this.stopLoop(); if (!enabled) return;
      const f = kind === 'ring' ? ringOnce : backOnce;
      try { f(); } catch (e) { }
      loop = setInterval(() => { try { f(); } catch (e) { } }, kind === 'ring' ? 2600 : 3200);
    },
    stopLoop() { clearInterval(loop); loop = null; },
    context: () => ac(),
  };
})();
