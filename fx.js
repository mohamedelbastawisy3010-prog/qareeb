/* قريب — حركات الفرح: قلوب تطير على التفاعل، وقصاصات ملونة على التهاني */
'use strict';
const Fx = (() => {
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = () => {
    let l = document.getElementById('fxLayer');
    if (!l) { l = document.createElement('div'); l.id = 'fxLayer'; document.body.appendChild(l); }
    return l;
  };

  /** دفعة إيموجي تطلع من نقطة (x,y) وتطير لفوق */
  function burst(x, y, chars, n = 12) {
    if (calm()) return;
    const L = layer();
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'fx-p'; s.textContent = chars[i % chars.length];
      s.style.left = x + 'px'; s.style.top = y + 'px';
      s.style.fontSize = (16 + Math.random() * 14) + 'px';
      L.appendChild(s);
      const dx = (Math.random() - 0.5) * 160, dy = -80 - Math.random() * 180, r = (Math.random() - 0.5) * 90;
      const a = s.animate([
        { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 },
        { transform: `translate(calc(-50% + ${dx * 0.3}px), calc(-50% + ${dy * 0.3}px)) scale(1.1)`, opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.8) rotate(${r}deg)`, opacity: 0 },
      ], { duration: 900 + Math.random() * 600, easing: 'cubic-bezier(.2,.7,.3,1)', delay: i * 25 });
      a.onfinish = () => s.remove();
    }
  }
  /** قلوب على رسالة */
  function on(el, emoji) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const set = emoji === '❤️' ? ['❤️', '💖', '💕', '💗'] : [emoji];
    burst(r.left + r.width / 2, r.top + r.height / 2, set, emoji === '❤️' ? 14 : 8);
  }
  /** قصاصات ملونة تنزل من فوق */
  function confetti() {
    if (calm()) return;
    const L = layer(), colors = ['#ff8a5c', '#ff5f8a', '#35d8d0', '#ffd86b', '#7a5cff', '#2fe0a4'];
    for (let i = 0; i < 90; i++) {
      const c = document.createElement('i');
      c.className = 'fx-c';
      c.style.background = colors[i % colors.length];
      c.style.left = Math.random() * 100 + 'vw';
      c.style.width = (6 + Math.random() * 6) + 'px'; c.style.height = (8 + Math.random() * 10) + 'px';
      if (i % 3 === 0) c.style.borderRadius = '50%';
      L.appendChild(c);
      const drift = (Math.random() - 0.5) * 220, spin = (Math.random() - 0.5) * 1080;
      const a = c.animate([
        { transform: 'translate(0,-20px) rotate(0)', opacity: 1 },
        { transform: `translate(${drift * 0.5}px, 50vh) rotate(${spin * 0.5}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${drift}px, 105vh) rotate(${spin}deg)`, opacity: 0.3 },
      ], { duration: 2200 + Math.random() * 1600, easing: 'cubic-bezier(.25,.4,.5,1)', delay: Math.random() * 500 });
      a.onfinish = () => c.remove();
    }
  }
  // كلمات التهنئة اللي تطلّع القصاصات
  const PARTY = /(مبروك|مبارك|كل عام وانت|كل عام وأنت|كل عام وانتم|عساكم من عواده|عيد سعيد|عيد ميلاد سعيد|happy birthday|congrat)/i;
  return { burst, on, confetti, PARTY };
})();
