/* قريب — يقرّب البعيد
 * مكالمات صوت وفيديو ورسايل عبر WebRTC + PeerJS (مجاني بالكامل).
 * كل جهاز يتسجل في سيرفر PeerJS المجاني باسم "qareeb-<رقمه الدولي>"،
 * واسم المستخدم باسم "qareeb-u-<الاسم>"، وبعدها كل شي يروح مباشرة بين الجهازين.
 */
'use strict';

// ================= الإعدادات =================
const ID_PREFIX = 'qareeb-';
const UID_PREFIX = 'qareeb-u-';
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  // سيرفر TURN مجاني (للشبكات المقفولة): سجّل في metered.ca/openrelay وحط بياناتك هنا
  // { urls: 'turn:YOUR.relay.metered.ca:80', username: 'XXX', credential: 'YYY' },
];
const RING_TIMEOUT = 45000;
// نسخة هذا الكود — لازم تطابق qareeb/version.json (build.ps1 يتأكد)
const APP_CODE = 6, VERSION = '2.3';
// موقع التطبيق: منه نعرف إذا فيه نسخة جديدة، ومنه ينزل ملف الأندرويد
const SITE = 'https://mohamedelbastawisy3010-prog.github.io/qareeb/';
const QS = new URLSearchParams(location.search);
const UPDATE_URL = QS.get('upd') || SITE + 'version.json';

// للتجربة على نفس المتصفح: ?u=2 يفصل البيانات
const NS = 'qareeb' + (QS.get('u') || '') + ':';
const store = {
  get(k, d) { try { const v = localStorage.getItem(NS + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch { UI.toast('الذاكرة ممتلية، امسح دردشات قديمة'); } },
};

// ================= الحالة =================
let me = store.get('me', null);              // {name, num, cc, user, bio, photo}
let contacts = store.get('contacts', {});    // num -> {name, num, user, bio, photo, unread, last, lastTs, lastMine, lastSeen, blocked, muted}
let calls = store.get('calls', []);
let groups = store.get('groups', {});        // gid -> {id, name, members[], admin, names{}, unread, last, lastTs, lastMine, lastSt, left, muted}
let settings = Object.assign({ sound: true, vibe: true, notify: false, theme: 'dark', fs: 1, nr: true, chatBg: 'naqsh' }, store.get('settings', {}));
// ---------- خلفيات الدردشة بنقوش عُمانية (مرسومة بالكود) ----------
const CHAT_BGS = {
  none: null,
  naqsh: c => `<svg xmlns='http://www.w3.org/2000/svg' width='72' height='72'><g fill='none' stroke='${c}' stroke-width='1.3'><path d='M36 12l7 17 17 7-17 7-7 17-7-17-17-7 17-7z'/><path d='M36 22l10 4 4 10-4 10-10 4-10-4-4-10 4-10z'/></g><g fill='${c}'><circle cx='0' cy='0' r='2.5'/><circle cx='72' cy='0' r='2.5'/><circle cx='0' cy='72' r='2.5'/><circle cx='72' cy='72' r='2.5'/></g></svg>`,
  palm: c => `<svg xmlns='http://www.w3.org/2000/svg' width='110' height='110'><g fill='${c}'><path d='M54 100c2-18 2-36-2-56l4-1c3 20 3 39 1 57z'/><path d='M53 46c-9-11-24-13-35-7 12-2 24 2 33 11zM56 45c4-13 17-20 30-18-11 4-20 11-26 20zM53 43c-13-4-26 2-31 13 8-7 20-10 30-8zM57 44c11-6 25-4 32 5-10-4-21-4-30 0zM55 42c-2-11 4-22 13-27-6 8-8 17-10 27z'/></g></svg>`,
  fort: c => `<svg xmlns='http://www.w3.org/2000/svg' width='100' height='70'><path fill='${c}' fill-rule='evenodd' d='M0 70V42h8v-8h9v8h8v-8h9v8h8v-8h9v8h8v-8h9v8h8v-8h9v8h7v28zM43 70V57a7 7 0 0 1 14 0v13z'/></svg>`,
  sea: c => `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='48'><g fill='none' stroke='${c}' stroke-width='1.8' stroke-linecap='round'><path d='M0 16q15-11 30 0t30 0 30 0 30 0'/><path d='M0 38q15-11 30 0t30 0 30 0 30 0'/></g></svg>`,
};
const BG_NAMES = { none: 'بدون', naqsh: 'نقوش', palm: 'نخل', fort: 'قلعة', sea: 'بحر' };
const bgUrl = (k, c) => CHAT_BGS[k] ? `url("data:image/svg+xml,${encodeURIComponent(CHAT_BGS[k](c))}")` : 'none';
function applyChatBg() {
  const el = document.getElementById('msgs'); if (!el) return;
  const light = document.documentElement.dataset.theme === 'light';
  const k = settings.chatBg in CHAT_BGS ? settings.chatBg : 'none';
  el.style.backgroundImage = CHAT_BGS[k]
    ? `${bgUrl(k, light ? 'rgba(122,92,255,0.11)' : 'rgba(255,255,255,0.06)')}, radial-gradient(circle at 80% 10%,#ff7a5c12,transparent 40%), radial-gradient(circle at 10% 90%,#35d8d012,transparent 40%)`
    : '';
}
// ---------- المظهر: داكن / فاتح / تلقائي (فاتح بالنهار وداكن بالليل) وحجم الخط ----------
function applyTheme() {
  const h = new Date().getHours();
  const t = settings.theme === 'auto' ? (h >= 6 && h < 18 ? 'light' : 'dark') : settings.theme;
  document.documentElement.dataset.theme = t;
  document.documentElement.style.setProperty('--fs', settings.fs || 1);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = t === 'light' ? '#f7f5fc' : '#0f0b26';
  if (window.QareebNative && window.QareebNative.setTheme) window.QareebNative.setTheme(t === 'light');
  applyChatBg();
}
applyTheme(); setInterval(applyTheme, 10 * 60000);
let seenCalls = store.get('seenCalls', 0);
Sfx.enabled = settings.sound; UI.vibe = settings.vibe;
if (me && !me.cc) { const c = Countries.of(me.num); me.cc = c ? c.iso : 'OM'; store.set('me', me); }   // حسابات النسخة القديمة

let peer = null, alias = null, online = false, retry = 0;
const conns = {};                  // num -> DataConnection
const typingFrom = {};             // num -> وقت آخر "يكتب"
const typingG = {};                // gid -> {num, t} مين يكتب في المجموعة
const sending = new Set();         // رسايل قيد الإرسال (عشان ما تنرسل مرتين)
let openChat = null, rendered = 0; // الدردشة المفتوحة وعدد الرسايل المعروضة
let cur = null;                    // المكالمة الحالية
let tab = 0, animList = true, replyTo = null;

const $ = id => document.getElementById(id);
const native = window.QareebNative || null;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const saveContacts = () => store.set('contacts', contacts);
const msgsOf = n => store.get('msgs:' + n, []);
const saveMsgs = (n, l) => store.set('msgs:' + n, l);
const nameOf = n => (contacts[n] && contacts[n].name) || Countries.pretty(n);
const photoOf = n => contacts[n] && contacts[n].photo;
const isOnline = n => !!(conns[n] && conns[n].open);
const isTyping = n => isGroup(n) ? !!(typingG[n] && Date.now() - typingG[n].t < 4500) : !!(typingFrom[n] && Date.now() - typingFrom[n] < 4500);
// المجموعات تشارك الدردشات نفس الكود: المعرّف يبدأ بـ g_
const saveGroups = () => store.set('groups', groups);
const isGroup = id => typeof id === 'string' && id.startsWith('g_');
const chatObj = id => isGroup(id) ? groups[id] : contacts[id];
const saveChat = id => isGroup(id) ? saveGroups() : saveContacts();
const chatName = id => isGroup(id) ? (groups[id] ? groups[id].name : 'مجموعة') : nameOf(id);
function memberName(g, n) { return n === me.num ? 'أنت' : (contacts[n] && contacts[n].name) || (g && g.names && g.names[n]) || Countries.pretty(n); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmtTime = ts => new Date(ts).toLocaleTimeString('ar', { hour: 'numeric', minute: '2-digit' });
const fmtDur = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
const fmtSec = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
function dayLabel(ts) {
  const d = new Date(ts), t = new Date(), y = new Date(Date.now() - 864e5);
  if (d.toDateString() === t.toDateString()) return 'اليوم';
  if (d.toDateString() === y.toDateString()) return 'أمس';
  return d.toLocaleDateString('ar', { day: 'numeric', month: 'long' });
}
const fmtShort = ts => { const l = dayLabel(ts); return l === 'اليوم' ? fmtTime(ts) : l; };
function lastSeenText(n) {
  const c = contacts[n]; if (!c || !c.lastSeen) return Countries.pretty(n);
  const l = dayLabel(c.lastSeen);
  return 'آخر ظهور ' + (l === 'اليوم' ? 'اليوم ' : l === 'أمس' ? 'أمس ' : l + ' ') + fmtTime(c.lastSeen);
}
const preview = m => m.kind === 'sys' ? m.text : m.deleted ? '🚫 رسالة محذوفة' : m.kind === 'voice' ? '🎤 رسالة صوتية' : m.kind === 'image' ? '📷 صورة' + (m.text ? ': ' + m.text : '') : m.kind === 'file' ? '📄 ' + (m.fname || 'ملف') : m.text;
const fmtSize = b => b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
const TTLS = { 0: 'مطفية', 86400000: '24 ساعة', 604800000: '7 أيام' };

const IC = {
  phone: '<svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>',
  video: '<svg viewBox="0 0 24 24"><path d="M17 10.5V7c0-.6-.4-1-1-1H4c-.6 0-1 .4-1 1v10c0 .6.4 1 1 1h12c.6 0 1-.4 1-1v-3.5l4 4v-11z"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12zm3 4H8a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M3 17.2V21h3.8l11-11-3.8-3.8zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M18 16a3 3 0 0 0-2 .8l-7.1-4.2a3 3 0 0 0 0-1.2L16 7.2A3 3 0 1 0 15 5l-7 4.2a3 3 0 1 0 0 4.6l7.1 4.2A3 3 0 1 0 18 16z"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/><path class="ic2" d="M7 9h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2z"/></svg>',
  // أيقونات قريب بلونين (فيروزي + برتقالي الشعار)
  image: '<svg viewBox="0 0 24 24"><path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 2v9l4-4 4 4 2-2 4 4V6z"/><circle class="ic2" cx="15.5" cy="9" r="1.8"/></svg>',
  file: '<svg viewBox="0 0 24 24"><path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V9h5.5z"/><path class="ic2" d="M8 13h8v1.6H8zm0 3.4h5v1.6H8z"/></svg>',
  timer: '<svg viewBox="0 0 24 24"><path d="M12 4a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 2a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM9 1h6v2H9z"/><path class="ic2" d="M11 8h2v5.2l3 1.8-1 1.7-4-2.4z"/></svg>',
  fwd: '<svg viewBox="0 0 24 24"><path d="M14 5l7 7-7 7v-4.1C9 14.9 5.5 16.5 3 20c1-5 4-10 11-11z"/><circle class="ic2" cx="5" cy="6" r="2"/></svg>',
  dl: '<svg viewBox="0 0 24 24"><path d="M5 18h14v2H5z"/><path class="ic2" d="M11 4h2v8.2l3.3-3.3 1.4 1.4L12 16l-5.7-5.7 1.4-1.4 3.3 3.3z"/></svg>',
  vibe: '<svg viewBox="0 0 24 24"><path d="M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 3v14h8V5z"/><path class="ic2" d="M2 8h2v8H2zm18 0h2v8h-2z"/></svg>',
  theme: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18z"/><path class="ic2" d="M12 3a9 9 0 0 1 0 18z"/></svg>',
  font: '<svg viewBox="0 0 24 24"><path d="M3 19l5.5-14h2L16 19h-2.2l-1.3-3.6H6.5L5.2 19zm4.2-5.5h4.6L9.5 7.2z"/><path class="ic2" d="M17 11h2V9h1.5v2h2v1.5h-2v2H19v-2h-2z"/></svg>',
  finger: '<svg viewBox="0 0 24 24"><path d="M12 3a8 8 0 0 0-8 8v2h2v-2a6 6 0 0 1 12 0v4h2v-4a8 8 0 0 0-8-8z"/><path class="ic2" d="M12 7a4 4 0 0 0-4 4v5c0 2.2 1 3.8 2.5 5l1.2-1.4A4.6 4.6 0 0 1 10 16v-5a2 2 0 0 1 4 0v3h2v-3a4 4 0 0 0-4-4z"/></svg>',
  noise: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0-9 9v6a3 3 0 0 0 3 3h2v-8H5v-1a7 7 0 0 1 14 0v1h-3v8h2a3 3 0 0 0 3-3v-6a9 9 0 0 0-9-9z"/><path class="ic2" d="M10.2 11h1.2v6h-1.2zm2.4-1.5h1.2v9h-1.2z"/></svg>',
  wall: '<svg viewBox="0 0 24 24"><path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm1 2v14h14V5z"/><path class="ic2" d="M12 6.5l1.6 3.9 3.9 1.6-3.9 1.6-1.6 3.9-1.6-3.9-3.9-1.6 3.9-1.6z"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M14 2l8 8-2 2-1-1-4 4 .5 4.5-2 2-4.2-4.2L4 22.6 2.6 21.2l4.3-5.3L2.7 11.7l2-2L9.2 10l4-4-1-1z"/></svg>',
  archive: '<svg viewBox="0 0 24 24"><path d="M3 3h18v5H3zm1 6h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path class="ic2" d="M9 12h6v2H9z"/></svg>',
  reply: '<svg viewBox="0 0 24 24"><path d="M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z"/></svg>',
  block: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM4 12a8 8 0 0 1 12.9-6.3L5.7 16.9A8 8 0 0 1 4 12zm8 8a8 8 0 0 1-4.9-1.7L18.3 7.1A8 8 0 0 1 12 20z"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6V11a6 6 0 0 0-5-5.9V4a1 1 0 0 0-2 0v1.1A6 6 0 0 0 6 11v5l-2 2v1h16v-1z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M17.7 6.3A8 8 0 1 0 19.7 14h-2.1a6 6 0 1 1-1.4-6.2L13 11h7V4z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6zm8-14v14h4V5z"/></svg>',
  group: '<svg viewBox="0 0 24 24"><path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13z"/><path class="ic2" d="M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2h-1c1.2.9 2 2 2 3.5V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z"/></svg>',
  story: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 10 10h-2a8 8 0 1 1-8-8zm1 5h-2v4H7v2h4v4h2v-4h4v-2h-4z"/></svg>',
  exit: '<svg viewBox="0 0 24 24"><path d="M10 17l1.4-1.4L8.8 13H20v-2H8.8l2.6-2.6L10 7l-5 5zM4 5h8V3H4a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h8v-2H4z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M18 8h-1V6A5 5 0 0 0 7 6v2H6a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zm-6 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM9 8V6a3 3 0 0 1 6 0v2z"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M17 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V7zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm3-10H5V5h10z"/></svg>',
  restore: '<svg viewBox="0 0 24 24"><path d="M13 3a9 9 0 0 0-9 9H1l4 4 4-4H6a7 7 0 1 1 2.1 5l-1.4 1.4A9 9 0 1 0 13 3zm-1 5v5l4.3 2.5.7-1.2-3.5-2.1V8z"/></svg>',
  inArrow: '↙', outArrow: '↗',
};
const MARK = '<div class="mark"><i class="c1"></i><i class="c2"></i><i class="lens"></i></div>';

function paintAvatar(el, name, photo) {
  if (photo) { el.textContent = ''; el.classList.add('photo'); el.style.background = `url("${photo}") center/cover`; return; }
  el.classList.remove('photo');
  const n = (name || '?').trim(); let h = 0;
  for (const c of n) h = (h * 31 + c.charCodeAt(0)) % 360;
  el.textContent = n[0] || '?';
  el.style.background = `linear-gradient(135deg,hsl(${h} 75% 64%),hsl(${(h + 45) % 360} 70% 46%))`;
}
const paintAll = root => root.querySelectorAll('[data-av]').forEach(el => paintAvatar(el, el.dataset.av, photoOf(el.dataset.avn)));
const validUser = u => /^[a-z0-9_]{3,20}$/.test(u);
const cleanUser = u => String(u || '').trim().toLowerCase().replace(/^@/, '');

// ================= البداية =================
function boot() {
  Sfx.play('intro');
  setTimeout(() => { if (me) start(); else showSetup(); }, 1700);
  setTimeout(() => { $('splash').classList.add('out'); setTimeout(() => $('splash').classList.add('hidden'), 550); }, 1900);
}

// ---------- التسجيل: الرقم + الدولة + الاسم + اسم المستخدم + الصورة ----------
let setupCc = Countries.guess(), setupPhoto = null, userCheck = { u: '', state: '' };
function paintCc(btn, iso) { const c = Countries.byIso[iso]; btn.innerHTML = `<span class="fl">${c.flag}</span><span dir="ltr">+${c.code}</span>`; }
function showSetup() {
  $('setup').classList.remove('hidden');
  paintCc($('setupCc'), setupCc);
}
$('setupCc').onclick = () => pickCountry(setupCc, iso => { setupCc = iso; paintCc($('setupCc'), iso); $('setupNum').focus(); });
$('setupPhoto').onclick = async () => {
  const f = await Media.pickFile('image/*'); if (!f) return;
  try { setupPhoto = await Media.avatar(f); const b = $('setupPhoto'); b.style.backgroundImage = `url("${setupPhoto}")`; b.classList.add('has'); Sfx.play('pop'); }
  catch { UI.toast('ما قدرنا نفتح الصورة'); }
};
let userT;
$('setupUser').addEventListener('input', () => {
  const el = $('setupUser'), u = cleanUser(el.value);
  if (el.value !== u) el.value = u;
  clearTimeout(userT); setUserState('', '');
  if (!u) return;
  if (!validUser(u)) return setUserState('bad', 'حروف إنجليزية وأرقام و _ (3-20)');
  setUserState('', 'نتأكد…');
  userT = setTimeout(async () => { const s = await checkUsername(u); if (cleanUser($('setupUser').value) === u) setUserState(s === 'taken' ? 'bad' : 'ok', s === 'taken' ? '✗ محجوز' : s === 'ok' ? '✓ متاح' : ''); userCheck = { u, state: s }; }, 700);
});
function setUserState(cls, text) { const e = $('userState'); e.className = cls; e.textContent = text; }

$('setupGo').onclick = async () => {
  const nat = $('setupNum').value, name = $('setupName').value.trim(), user = cleanUser($('setupUser').value);
  if (!Countries.valid(setupCc, nat)) { UI.toast('اكتب رقم تلفون صحيح'); return UI.shake($('setupNum')); }
  if (!name) return UI.shake($('setupName'));
  if (user && !validUser(user)) { UI.toast('اسم المستخدم: حروف إنجليزية وأرقام و _ (3-20)'); return UI.shake($('setupUser')); }
  const btn = $('setupGo'); btn.disabled = true; btn.textContent = 'لحظة…';
  if (user) {
    const s = userCheck.u === user && userCheck.state ? userCheck.state : await checkUsername(user);
    if (s === 'taken') { btn.disabled = false; btn.textContent = 'إنشاء حسابي'; UI.toast('اسم المستخدم محجوز، اختار غيره'); return UI.shake($('setupUser')); }
  }
  me = { name, num: Countries.full(setupCc, nat), cc: setupCc, user: user || '', bio: '', photo: setupPhoto || '' };
  store.set('me', me);
  Sfx.play('connected'); UI.haptic(20);
  $('setup').style.transition = 'opacity .4s'; $('setup').style.opacity = '0';
  setTimeout(() => { $('setup').classList.add('hidden'); $('setup').style.opacity = ''; }, 400);
  start();
};

/** قائمة الدول مع البحث */
function pickCountry(sel, done) {
  const b = UI.openSheet(`<h3>اختار دولتك</h3>
    <div class="search"><svg viewBox="0 0 24 24"><path d="M10 4a6 6 0 1 0 3.6 10.8l4.8 4.8 1.4-1.4-4.8-4.8A6 6 0 0 0 10 4zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/></svg><input id="ccSearch" placeholder="دوّر بالاسم أو المفتاح…"></div>
    <div class="country-list" id="ccList"></div>`);
  const draw = q => {
    q = (q || '').trim().replace(/^\+/, '');
    const list = Countries.list.filter(c => !q || c.name.includes(q) || c.code.startsWith(q) || c.iso.toLowerCase() === q.toLowerCase());
    $('ccList').innerHTML = list.map(c => `<button data-iso="${c.iso}" class="${c.iso === sel ? 'sel' : ''}"><span class="fl">${c.flag}</span><span>${c.name}</span><code>+${c.code}</code></button>`).join('')
      || '<p class="hint" style="text-align:center">ما لقينا دولة بهذا الاسم</p>';
  };
  draw('');
  $('ccSearch').addEventListener('input', e => draw(e.target.value));
  $('ccList').onclick = e => { const x = e.target.closest('[data-iso]'); if (!x) return; UI.closeSheet(); Sfx.play('tap'); done(x.dataset.iso); };
}

function start() {
  $('home').classList.remove('hidden');
  setStatus('wait'); animList = true; renderLists(); connectPeer();
  setTimeout(iosInstallHint, 1500);
  setTimeout(showWhatsNew, 2200);
  setTimeout(() => checkUpdate(false), 3500);
  setTimeout(handleInviteLink, 1200);
  setTimeout(sweepExpired, 2500);
}

// ================= التحديثات =================
let newVer = null, lastCheck = 0;
async function checkUpdate(manual) {
  lastCheck = Date.now();
  try {
    const r = await fetch(UPDATE_URL + (UPDATE_URL.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    const v = await r.json();
    if (v && v.code > APP_CODE) {
      const isNew = !newVer || newVer.code !== v.code;
      newVer = v; showUpdateBar();
      if (manual) updateSheet();
      else if (isNew && !cur) { Sfx.play('receive'); UI.haptic(20); }
    } else if (manual) { Sfx.play('toggle'); UI.toast('عندك آخر نسخة ✓  (' + VERSION + ')'); }
  } catch { if (manual) { Sfx.play('error'); UI.toast('ما قدرنا نتحقق من التحديثات. تأكد من الإنترنت'); } }
}
setInterval(() => checkUpdate(false), 30 * 60000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (me && Date.now() - lastCheck > 5 * 60000) checkUpdate(false);
  if (openChat) sendReads();
});
function showUpdateBar() {
  if (!newVer) return;
  $('updText').textContent = `تحديث جديد متوفر · الإصدار ${newVer.name}`;
  $('updBar').classList.remove('hidden');
  $('btnSettings').classList.add('badge');
}
function updateSheet() {
  if (!newVer) return;
  const notes = (newVer.notes || []).map(n => `<li>${esc(n)}</li>`).join('');
  const b = UI.openSheet(`<div class="upd-head">${MARK}<div><h3>تحديث جديد ✨</h3><small>الإصدار ${esc(newVer.name)} · عندك ${VERSION}</small></div></div>
    ${notes ? `<p class="hint">شو الجديد:</p><ul class="notes">${notes}</ul>` : ''}
    <div class="row"><button class="btn" id="updLater">بعدين</button><button class="btn primary" id="updNow">حدّث الحين</button></div>`);
  b.querySelector('#updLater').onclick = () => UI.closeSheet();
  b.querySelector('#updNow').onclick = applyUpdate;
}
async function applyUpdate() {
  UI.closeSheet(); UI.haptic(20);
  if (native && native.openUrl) {
    // الأندرويد: ننزل ملف التطبيق الجديد، وينثبت فوق القديم بدون ما تضيع بياناتك
    native.openUrl(SITE + (newVer.apk || 'Qareeb.apk'));
    UI.toast('بيتحمّل التحديث… لما يخلص افتحه واضغط "تثبيت"', 6000);
    return;
  }
  $('updating').classList.remove('hidden');
  Sfx.play('connected');
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) await reg.update();
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
  } catch { }
  setTimeout(() => location.reload(), 900);
}
async function showWhatsNew() {
  const seen = store.get('seenVer', 0);
  store.set('seenVer', APP_CODE);
  if (!seen || seen >= APP_CODE || cur) return;
  let notes = [];
  try { notes = (await (await fetch('version.json', { cache: 'no-store' })).json()).notes || []; } catch { }
  const b = UI.openSheet(`<div class="upd-head">${MARK}<div><h3>تم التحديث ✓</h3><small>قريب ${VERSION}</small></div></div>
    ${notes.length ? `<p class="hint">شو الجديد:</p><ul class="notes">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <div class="row"><button class="btn primary" id="wnOk">حلو 👌</button></div>`);
  b.querySelector('#wnOk').onclick = () => UI.closeSheet();
}
$('updBar').onclick = () => { Sfx.play('tap'); updateSheet(); };

// ================= الآيفون: التثبيت على الشاشة الرئيسية =================
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function iosInstallHint() {
  if (!isIOS || standalone || store.get('iosHint', false) || cur) return;
  store.set('iosHint', true);
  const b = UI.openSheet(`<h3>ثبّت قريب على شاشتك 📲</h3>
    <p class="hint">عشان يصير مثل التطبيق بالضبط:</p>
    <ol class="steps">
      <li>اضغط زر <b>المشاركة</b> <span class="ios-share">⬆︎</span> تحت في Safari</li>
      <li>انزل واختار <b>"إضافة إلى الشاشة الرئيسية"</b></li>
      <li>اضغط <b>"إضافة"</b>، وافتح قريب من أيقونته</li>
    </ol>
    <div class="row"><button class="btn primary" id="hintOk">تمام</button></div>`);
  b.querySelector('#hintOk').onclick = () => UI.closeSheet();
}
if ('serviceWorker' in navigator && !native && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}

// ================= رابط الدعوة =================
function inviteLink() { return SITE + '?add=' + me.num + '&n=' + encodeURIComponent(me.name); }
function handleInviteLink() {
  const num = (QS.get('add') || '').replace(/\D/g, ''), n = QS.get('n') || '';
  if (!num || num === me.num || num.length < 8) return;
  const isNew = !contacts[num];
  ensureContact(num, n || null);
  history.replaceState(null, '', location.pathname + (QS.get('u') ? '?u=' + QS.get('u') : ''));
  animList = true; renderLists();
  if (isNew) UI.toast('انضاف ' + nameOf(num) + ' لأصدقائك 🎉');
  openChatWith(num);
}

// ================= الاتصال بالسيرفر =================
function connectPeer() {
  if (typeof Peer === 'undefined') { setStatus('err'); UI.toast('ما قدرنا نحمّل مكتبة الاتصال. تأكد من الإنترنت'); return; }
  setStatus('wait');
  peer = new Peer(ID_PREFIX + me.num, { config: { iceServers: ICE_SERVERS }, debug: 1 });
  peer.on('open', () => { online = true; retry = 0; setStatus('on'); pingAll(); connectAlias(); });
  peer.on('disconnected', () => { online = false; setStatus('wait'); setTimeout(() => { if (peer && !peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch { } }, 2000); });
  peer.on('close', () => { online = false; setStatus('err'); });
  peer.on('error', err => {
    if (err.type === 'peer-unavailable') return;
    if (err.type === 'unavailable-id') {
      peer.destroy(); setStatus('wait');
      if (++retry <= 6) setTimeout(connectPeer, 4000);
      else UI.toast('رقمك مفتوح في جهاز ثاني الحين');
      return;
    }
    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
      online = false; setStatus('wait');
      setTimeout(() => { if (!online) { peer.destroy(); connectPeer(); } }, 5000);
    }
    console.warn('peer error', err.type, err);
  });
  peer.on('connection', setupConn);
  peer.on('call', onIncomingCall);
}
function setStatus(s) {
  $('statusDot').className = 'dot' + (s === 'on' ? ' on' : s === 'wait' ? ' wait' : '');
  $('meLine').textContent = (s === 'on' ? 'متصل' : s === 'wait' ? 'جاري الاتصال…' : 'غير متصل') + ' · ' + (me.user ? '@' + me.user : Countries.pretty(me.num));
}
function pingAll() { Object.keys(contacts).filter(n => !contacts[n].blocked).slice(0, 40).forEach(n => getConn(n).catch(() => { })); }
// كل دقيقة نشوف مين صار متصل، وكل 20 ثانية للي عندنا لهم رسايل بالانتظار
setInterval(() => { if (online && !cur) Object.keys(contacts).filter(n => !isOnline(n) && !contacts[n].blocked).slice(0, 15).forEach(n => getConn(n).catch(() => { })); }, 60000);
setInterval(() => { if (online && !cur) Object.keys(contacts).filter(n => !isOnline(n) && hasPending(n)).forEach(n => getConn(n).catch(() => { })); }, 20000);

// ---------- اسم المستخدم (هوية ثانية: qareeb-u-<الاسم>) ----------
let aliasRetry = 0;
function connectAlias() {
  if (!me.user || (alias && !alias.destroyed)) return;
  alias = new Peer(UID_PREFIX + me.user, { config: { iceServers: ICE_SERVERS }, debug: 0 });
  alias.on('open', () => { aliasRetry = 0; });
  alias.on('connection', c => {
    c.on('data', d => { if (d && d.t === 'whois') c.send({ t: 'iam', num: me.num, name: me.name }); setTimeout(() => c.close(), 2000); });
  });
  alias.on('disconnected', () => setTimeout(() => { if (alias && !alias.destroyed && alias.disconnected) try { alias.reconnect(); } catch { } }, 3000));
  alias.on('error', e => {
    if (e.type === 'unavailable-id') {
      alias.destroy(); alias = null;
      if (++aliasRetry <= 5) setTimeout(connectAlias, 8000);
      else UI.toast('اسم المستخدم @' + me.user + ' مستخدم في جهاز ثاني');
    } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
      alias.destroy(); alias = null; setTimeout(connectAlias, 10000);
    }
  });
}
/** هل اسم المستخدم متاح؟ 'ok' | 'taken' | 'err' */
function checkUsername(u) {
  if (me && me.user === u) return Promise.resolve('ok');
  return new Promise(res => {
    if (typeof Peer === 'undefined') return res('err');
    const p = new Peer(UID_PREFIX + u, { debug: 0 }); let done = false;
    const fin = s => { if (done) return; done = true; try { p.destroy(); } catch { } res(s); };
    p.on('open', () => fin('ok'));
    p.on('error', e => fin(e.type === 'unavailable-id' ? 'taken' : 'err'));
    setTimeout(() => fin('err'), 9000);
  });
}
/** نجيب رقم صاحب اسم المستخدم */
function resolveUser(u) {
  return new Promise((res, rej) => {
    if (!online) return rej(new Error('offline-me'));
    const c = peer.connect(UID_PREFIX + u, { reliable: true }); let done = false;
    const onErr = e => { if (e.type === 'peer-unavailable' && String(e.message).includes(UID_PREFIX + u)) fin(null, 'notfound'); };
    const fin = (v, err) => { if (done) return; done = true; peer.off('error', onErr); try { c.close(); } catch { } err ? rej(new Error(err)) : res(v); };
    peer.on('error', onErr);
    c.on('open', () => c.send({ t: 'whois' }));
    c.on('data', d => { if (d && d.t === 'iam' && /^\d{8,15}$/.test(d.num)) fin({ num: d.num, name: String(d.name || '').slice(0, 30) }); });
    setTimeout(() => fin(null, 'notfound'), 9000);
  });
}

// ================= قنوات البيانات =================
function helloPayload() { return { t: 'hello', name: me.name, user: me.user || '', bio: me.bio || '', photo: me.photo || '' }; }
function setupConn(c) {
  const num = c.peer.replace(ID_PREFIX, '');
  c.on('open', () => {
    conns[num] = c;
    c.send(helloPayload());
    presence(num);
    flushQueue(num);
    if (typeof Stories !== 'undefined' && contacts[num] && !contacts[num].blocked) Stories.onConn(num);
  });
  c.on('data', d => onData(num, d));
  const gone = () => {
    if (conns[num] === c) {
      delete conns[num]; delete typingFrom[num];
      if (contacts[num]) { contacts[num].lastSeen = Date.now(); saveContacts(); }
      presence(num);
    }
  };
  c.on('close', gone); c.on('error', gone);
}
function getConn(num) {
  const ex = conns[num];
  if (ex && ex.open) return Promise.resolve(ex);
  return new Promise((res, rej) => {
    if (!online) return rej(new Error('offline-me'));
    const c = peer.connect(ID_PREFIX + num, { reliable: true, metadata: { name: me.name } });
    let done = false;
    const onErr = e => { if (e.type === 'peer-unavailable' && String(e.message).includes(ID_PREFIX + num) && !done) { done = true; fin(); rej(new Error('offline')); } };
    const fin = () => peer.off('error', onErr);
    peer.on('error', onErr);
    setupConn(c);
    c.on('open', () => { if (!done) { done = true; fin(); res(c); } });
    setTimeout(() => { if (!done) { done = true; fin(); try { c.close(); } catch { } rej(new Error('offline')); } }, 9000);
  });
}
async function sendCtl(num, data) { try { (await getConn(num)).send(data); } catch { } }
function sendIfOpen(num, data) { const c = conns[num]; if (c && c.open) try { c.send(data); } catch { } }

function presence(num) {
  const on = isOnline(num);
  document.querySelectorAll(`.item[data-num="${num}"] .online`).forEach(el => el.classList.toggle('on', on));
  if (openChat === num) chatHeaderStatus();
}
function ensureContact(num, name) {
  if (!contacts[num]) contacts[num] = { num, name: name || Countries.pretty(num), unread: 0, last: '', lastTs: 0, auto: !name };
  else if (name && contacts[num].auto) { contacts[num].name = name; contacts[num].auto = false; }
  saveContacts();
}

function onData(num, d) {
  if (!d || typeof d !== 'object') return;
  const c = contacts[num];
  if (d.t === 'hello') {
    const isNew = !c; ensureContact(num, String(d.name || '').slice(0, 30));
    const k = contacts[num];
    if (k.auto || isNew) { k.name = String(d.name || k.name).slice(0, 30); }
    k.user = cleanUser(d.user).slice(0, 20); k.bio = String(d.bio || '').slice(0, 120);
    k.photo = /^data:image\/(jpeg|png|webp);base64,/.test(d.photo || '') && d.photo.length < 60000 ? d.photo : '';
    k.lastSeen = Date.now(); saveContacts();
    renderLists(); if (openChat === num) chatHeaderStatus();
    return;
  }
  if (c && c.blocked) return;                                   // المحظور: نتجاهل كل شي
  if (d.t === 'msg') { receiveMsg(num, d); return; }
  if (d.t === 'stories' || d.t === 'storySeen') { if (typeof Stories !== 'undefined') Stories.onData(num, d); return; }
  // المجموعات
  if (d.t === 'ginfo') { groupInfo(num, d.g, d.names); return; }
  if (d.t === 'gmsg') { if (groupInfo(num, d.g, d.names, true)) receiveMsg(num, d, d.g.id); return; }
  if (d.t === 'gack') { if (typeof d.g === 'string') setMsg(d.g, d.id, m => { m.pend = (m.pend || []).filter(x => x !== num); m.st = m.pend.length ? (rank(m.st) < 1 ? 'sent' : m.st) : 'delivered'; }); return; }
  if (d.t === 'gleave') { groupLeave(num, d.g); return; }
  const gid = typeof d.g === 'string' && groups[d.g] && groups[d.g].members.includes(num) ? d.g : null;
  if (typeof d.g === 'string' && !gid) return;
  const cid = gid || num;
  if (d.t === 'ack' || d.t === 'read') {
    const ids = d.t === 'ack' ? [d.id] : (Array.isArray(d.ids) ? d.ids : []);
    const st = d.t === 'ack' ? 'delivered' : 'read';
    const list = msgsOf(num); let ch = false;
    for (const m of list) if (ids.includes(m.id) && m.from === me.num && rank(m.st) < rank(st)) { m.st = st; ch = true; }
    if (ch) { saveMsgs(num, list); if (openChat === num) renderMsgs(); renderLists(); }
    return;
  }
  if (d.t === 'typing') {
    if (gid) { if (d.on) typingG[gid] = { num, t: Date.now() }; else delete typingG[gid]; }
    else if (d.on) typingFrom[num] = Date.now(); else delete typingFrom[num];
    showTyping(cid);
    return;
  }
  if (d.t === 'react') {
    const list = msgsOf(cid), m = list.find(x => x.id === d.id); if (!m) return;
    m.react = Object.assign({}, m.react); delete m.react.them;
    const e = String(d.e || '').slice(0, 4);
    if (e) m.react[num] = e; else delete m.react[num];
    saveMsgs(cid, list); if (openChat === cid) renderMsgs();
    if (e && openChat !== cid && c && !c.muted) UI.toast(nameOf(num) + ' تفاعل ' + e);
    if (e && openChat === cid) Fx.on(msgEl(d.id), e);
    return;
  }
  // المكالمات الجماعية
  if (d.t === 'gcall') { if (gid && !groups[gid].left) onGroupRing(num, d); return; }
  if (d.t === 'gjoin' || d.t === 'gin') { if (gid && cur && cur.group && cur.cid === d.cid) gcMeet(num, d.t === 'gjoin'); return; }
  if (d.t === 'gbye') {
    if (gid && cur && cur.group && cur.cid === d.cid) {
      if (cur.state === 'ringing' && num === cur.inviter && !Object.keys(cur.peers).length) { logCall('missed'); cleanupCall(); }
      else gcLeft(num);
    }
    return;
  }
  if (d.t === 'edit') {
    const list = msgsOf(cid), m = list.find(x => x.id === d.id && x.from === num && !x.deleted); if (!m || typeof d.text !== 'string') return;
    m.text = d.text.slice(0, 4000); m.edited = true;
    saveMsgs(cid, list); if (list[list.length - 1] === m) refreshLast(cid); if (openChat === cid) renderMsgs(); renderLists();
    return;
  }
  if (d.t === 'ttl') {
    if (!(d.v in TTLS)) return;
    const o = chatObj(cid); if (!o || (o.ttl || 0) === +d.v) return;
    o.ttl = +d.v; saveChat(cid);
    const who = gid ? memberName(groups[gid], num) : nameOf(num);
    sysMsg(cid, o.ttl ? `⏱ ${who} فعّل الرسايل اللي تختفي (${TTLS[o.ttl]})` : `⏱ ${who} طفّى الرسايل اللي تختفي`);
    renderLists();
    return;
  }
  if (d.t === 'del') {
    const list = msgsOf(cid), m = list.find(x => x.id === d.id && x.from === num); if (!m) return;
    Object.assign(m, { deleted: true, text: '', kind: 'text', reply: null }); if (m.media) Media.del(m.id).catch(() => { }); m.media = false;
    saveMsgs(cid, list); refreshLast(cid); if (openChat === cid) renderMsgs(); renderLists();
    return;
  }
  // تحكم بالمكالمة
  if (!cur || cur.num !== num) return;
  if (d.t === 'cam' && !cur.group) {                    // صاحبك شغّل/طفّى الكاميرا
    $('call').classList.toggle('rv', !!d.on);
    if (d.on) { pokeControls(); if (!cur.camOn && !cur.video) { UI.toast(nameOf(num) + ' شغّل الكاميرا 🎥 · اضغط 🎥 عشان تشغّل كاميرتك', 3000); $('cUp').classList.add('pulse-btn'); } }
    return;
  }
  if (d.t === 'end' || d.t === 'decline' || d.t === 'busy') {
    const why = d.t === 'decline' ? 'رفض المكالمة' : d.t === 'busy' ? 'مشغول في مكالمة ثانية' : '';
    endCall(false, d.t === 'end' ? null : (d.t === 'decline' ? 'declined' : 'busy'));
    if (why) UI.toast(why);
  }
}
const rank = st => ({ pending: 0, failed: 0, sent: 1, delivered: 2, read: 3 }[st] ?? 1);

// ================= الرسايل =================
async function receiveMsg(num, d, gid) {
  const kind = ['text', 'voice', 'image', 'file'].includes(d.kind) ? d.kind : 'text';
  const cid = gid || num;
  const ack = id => sendIfOpen(num, gid ? { t: 'gack', g: gid, id } : { t: 'ack', id });
  if (!gid) ensureContact(num, String(d.name || '').slice(0, 30) || null);
  else if (d.name) { groups[gid].names[num] = String(d.name).slice(0, 30); saveGroups(); }
  const list = msgsOf(cid);
  if (list.some(x => x.id === d.id)) { ack(d.id); return; }
  const m = { id: String(d.id).slice(0, 40), from: num, ts: Date.now(), kind, text: String(d.text || '').slice(0, 4000) };
  if (kind === 'voice') {
    m.dur = Math.min(600, +d.dur || 0);
    if (Array.isArray(d.wave) && d.wave.length <= 40 && d.wave.every(v => typeof v === 'number' && v >= 0 && v <= 100)) m.wave = d.wave.map(Math.round);
  }
  if (d.reply && d.reply.id) m.reply = { id: String(d.reply.id).slice(0, 40), from: String(d.reply.from || ''), p: String(d.reply.p || '').slice(0, 100) };
  if (kind === 'file') { m.fname = String(d.fname || 'ملف').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80); m.fsize = Math.max(0, +d.fsize || 0); m.mime = String(d.mime || 'application/octet-stream').slice(0, 80); }
  if (d.fwd) m.fwd = true;
  if (+d.exp > Date.now() && +d.exp < Date.now() + 8 * 864e5) m.exp = +d.exp;
  const okMedia = kind === 'file' ? /^data:[\w.+-]+\/[\w.+-]+(;[\w=.-]+)*;base64,/.test(d.media || '') || /^data:;base64,/.test(d.media || '') : /^data:(audio|image)\//.test(d.media || '');
  if (kind !== 'text' && typeof d.media === 'string' && okMedia && d.media.length < 9e6) {
    try { await Media.put(m.id, d.media); m.media = true; } catch { m.text = '(ما قدرنا نحفظ الملف)'; }
  }
  addMsg(cid, m);
  ack(m.id);
  if (gid) delete typingG[gid]; else delete typingFrom[num];
  showTyping(cid);
  const c = chatObj(cid), who = gid ? memberName(groups[gid], num) : nameOf(num);
  const title = gid ? `${who} · ${groups[gid].name}` : who;
  if (openChat === cid && !document.hidden) { Sfx.play('pop'); sendReads(); if (m.kind === 'text' && Fx.PARTY.test(m.text)) Fx.confetti(); }
  else {
    c.unread = (c.unread || 0) + 1; saveChat(cid);
    if (!cur && !c.muted && !(contacts[num] && contacts[num].muted)) {
      if (openChat !== cid) UI.toast('💬 ' + title + ': ' + preview(m).slice(0, 60));
      Sfx.play('receive'); UI.haptic(30);
      notify('msg', title, preview(m).slice(0, 120));
    }
  }
  renderLists();
}

function addMsg(num, m) {
  const list = msgsOf(num);
  if (m.id && list.some(x => x.id === m.id)) return;
  list.push(m);
  if (list.length > 500) { list.splice(0, list.length - 500).forEach(x => x.media && Media.del(x.id).catch(() => { })); }
  saveMsgs(num, list);
  const o = chatObj(num); if (!o) return;
  const who = isGroup(num) && m.from !== me.num && m.from !== 'sys' ? memberName(o, m.from) + ': ' : '';
  Object.assign(o, { last: who + preview(m), lastTs: m.ts, lastMine: m.from === me.num, lastSt: m.st }); saveChat(num);
  if (openChat === num) renderMsgs();
}
function refreshLast(num) {
  const list = msgsOf(num), l = list[list.length - 1], o = chatObj(num); if (!o) return;
  Object.assign(o, { last: l ? preview(l) : '', lastTs: l ? l.ts : o.lastTs, lastMine: l ? l.from === me.num : false, lastSt: l && l.st });
  saveChat(num);
}
const hasPending = num => msgsOf(num).some(m => m.from === me.num && m.st === 'pending')
  || Object.values(groups).some(g => !g.left && g.members.includes(num) && msgsOf(g.id).some(m => m.from === me.num && (m.pend || []).includes(num)));

/** ترسل رسالة (نص / صوت / صورة). إذا صاحبك مب متصل تنحفظ وتنرسل بعدين */
async function sendMsg(kind, text, media, extra = {}, target = openChat) {
  const num = target; if (!num || !chatObj(num)) return;
  const grp = isGroup(num) ? groups[num] : null;
  if (grp && grp.left) return UI.toast('طلعت من هالمجموعة');
  if (!grp && contacts[num].blocked) return UI.toast('ألغِ الحظر أول');
  const m = Object.assign({ id: uid(), from: me.num, ts: Date.now(), kind, text: (text || '').trim(), st: 'pending' }, extra);
  const ttl = chatObj(num).ttl; if (ttl) m.exp = m.ts + ttl;
  if (replyTo && num === openChat && !extra.fwd) { m.reply = { id: replyTo.id, from: replyTo.from, p: preview(replyTo).slice(0, 100) }; clearReply(); }
  if (media) { await Media.put(m.id, media); m.media = true; }
  if (grp) m.pend = grp.members.filter(n => n !== me.num);
  addMsg(num, m); renderLists();
  Sfx.play('send'); UI.haptic(10);
  if (kind === 'text' && num === openChat && Fx.PARTY.test(m.text)) setTimeout(Fx.confetti, 150);
  stopTypingSignal();
  if (grp) deliverGroup(num, m); else deliver(num, m);
}
async function msgPayload(m) {
  const p = { t: 'msg', id: m.id, kind: m.kind, text: m.text, name: me.name, reply: m.reply || null };
  if (m.kind === 'voice') { p.dur = m.dur; if (m.wave) p.wave = m.wave; }
  if (m.kind === 'file') Object.assign(p, { fname: m.fname, fsize: m.fsize, mime: m.mime });
  if (m.exp) p.exp = m.exp;
  if (m.fwd) p.fwd = true;
  if (m.media) p.media = await Media.get(m.id);
  return p;
}
/** رسالة مجموعة: تنرسل لكل عضو لحاله، واللي مب متصل تنتظره */
async function deliverGroup(gid, m, only) {
  const g = groups[gid]; if (!g) return;
  const p = await msgPayload(m);
  Object.assign(p, { t: 'gmsg', g: gMeta(g), names: gNames(g) });
  for (const n of (only ? [only] : (m.pend || []))) {
    const key = m.id + '|' + n; if (sending.has(key)) continue; sending.add(key);
    getConn(n).then(c => { c.send(p); setMsg(gid, m.id, x => { if (rank(x.st) < 1) x.st = 'sent'; }); })
      .catch(() => { }).finally(() => sending.delete(key));
  }
}
async function deliver(num, m) {
  if (sending.has(m.id)) return; sending.add(m.id);
  try {
    const c = await getConn(num);
    c.send(await msgPayload(m));
    setMsg(num, m.id, x => { if (rank(x.st) < 1) x.st = 'sent'; });
  } catch (e) {
    if (e.message === 'offline-me') UI.toast('أنت غير متصل، الرسالة بتنرسل لما يرجع النت');
    // تبقى "بالانتظار" وتنرسل لما صاحبك يتصل
  } finally { sending.delete(m.id); }
}
function flushQueue(num) {
  msgsOf(num).filter(m => m.from === me.num && m.st === 'pending' && !m.deleted).forEach(m => deliver(num, m));
  for (const g of Object.values(groups)) if (!g.left && g.members.includes(num))
    msgsOf(g.id).filter(m => m.from === me.num && !m.deleted && (m.pend || []).includes(num)).forEach(m => deliverGroup(g.id, m, num));
}
function setMsg(num, id, fn) {
  const list = msgsOf(num), m = list.find(x => x.id === id);
  if (m) { fn(m); saveMsgs(num, list); if (list[list.length - 1] === m) refreshLast(num); if (openChat === num) renderMsgs(); renderLists(); }
}
function deleteMsg(num, id, forAll) {
  const list = msgsOf(num), m = list.find(x => x.id === id); if (!m) return;
  if (forAll) {
    Object.assign(m, { deleted: true, text: '', kind: 'text', reply: null, react: null });
    if (isGroup(num)) broadcastGroup(num, { t: 'del', g: num, id }); else sendCtl(num, { t: 'del', id });
    saveMsgs(num, list);
  } else saveMsgs(num, list.filter(x => x.id !== id));
  if (m.media) Media.del(id).catch(() => { }); m.media = false;
  refreshLast(num); renderMsgs(); renderLists();
}
const msgEl = id => $('msgs').querySelector(`.msg[data-id="${CSS.escape(id)}"]`);
function react(num, id, e) {
  setMsg(num, id, m => { m.react = Object.assign({}, m.react); if (e && m.react.me !== e) m.react.me = e; else delete m.react.me; e = m.react.me || ''; });
  if (e && openChat === num) Fx.on(msgEl(id), e);
  if (isGroup(num)) broadcastGroup(num, { t: 'react', g: num, id, e }); else sendCtl(num, { t: 'react', id, e });
  Sfx.play('pop'); UI.haptic(15);
}
const toChat = (id, data) => isGroup(id) ? broadcastGroup(id, Object.assign({ g: id }, data)) : sendCtl(id, data);

// ---------- تعديل رسالة ----------
function editMsg(num, id, text) {
  text = text.trim().slice(0, 4000); if (!text) return;
  setMsg(num, id, m => { m.text = text; m.edited = true; });
  toChat(num, { t: 'edit', id, text });
  Sfx.play('send'); UI.toast('انعدلت ✓', 1200);
}

// ---------- الرسايل اللي تختفي ----------
function setTtl(id, v, quiet) {
  const o = chatObj(id); if (!o || !(v in TTLS)) return;
  o.ttl = +v || 0; saveChat(id);
  sysMsg(id, o.ttl ? `⏱ فعّلت الرسايل اللي تختفي (${TTLS[o.ttl]})` : '⏱ طفيت الرسايل اللي تختفي');
  if (!quiet) toChat(id, { t: 'ttl', v: o.ttl });
}
function ttlSheet(id) {
  const cur0 = (chatObj(id) || {}).ttl || 0;
  const b = UI.openSheet(`<h3>⏱ الرسايل اللي تختفي</h3><p class="hint">الرسايل الجديدة تنمسح بروحها عند الكل بعد المدة اللي تختارها.</p>
    <div class="menu">${Object.entries(TTLS).map(([v, l]) => `<button data-v="${v}">${+v === cur0 ? '✅' : '⚪'} ${l}</button>`).join('')}</div>`);
  b.onclick = e => { const x = e.target.closest('[data-v]'); if (!x) return; UI.closeSheet(); if (+x.dataset.v !== cur0) setTtl(id, +x.dataset.v); };
}
function sweepExpired() {
  const now = Date.now();
  for (const id of [...Object.keys(contacts), ...Object.keys(groups)]) {
    const list = msgsOf(id); if (!list.some(m => m.exp && m.exp < now)) continue;
    const keep = list.filter(m => { if (m.exp && m.exp < now) { if (m.media) Media.del(m.id).catch(() => { }); return false; } return true; });
    saveMsgs(id, keep); refreshLast(id); if (openChat === id) { rendered = keep.length; renderMsgs(); }
  }
  renderLists();
}
setInterval(sweepExpired, 60000);

// ---------- تحويل رسالة ----------
function forwardSheet(m) {
  const targets = [...Object.values(groups).filter(g => !g.left).map(g => ({ id: g.id, name: '👥 ' + g.name })),
    ...Object.values(contacts).filter(c => !c.blocked).map(c => ({ id: c.num, name: c.name, n: c.num }))].sort((a, b) => a.name.localeCompare(b.name));
  const b = UI.openSheet(`<h3>↪️ تحويل الرسالة</h3><p class="hint">${esc(preview(m).slice(0, 80))}</p>
    <div class="pick-list" id="fwdList">${targets.map(t => `<label class="pick"><input type="checkbox" value="${esc(t.id)}"><div class="avatar sm ${isGroup(t.id) ? 'grp' : ''}" data-av="${esc(t.name.replace('👥 ', ''))}" ${t.n ? `data-avn="${esc(t.n)}"` : ''}></div><span>${esc(t.name)}</span><i></i></label>`).join('')}</div>
    <div class="row"><button class="btn primary" id="fwdGo">تحويل</button></div>`);
  paintAll(b);
  b.querySelector('#fwdGo').onclick = async () => {
    const ids = [...b.querySelectorAll('#fwdList input:checked')].map(i => i.value);
    if (!ids.length) return UI.toast('اختار وين تحوّلها');
    UI.closeSheet();
    const data = m.media ? await Media.get(m.id) : null;
    for (const id of ids) await sendMsg(m.kind, m.text, data, { fwd: true, dur: m.dur, wave: m.wave, fname: m.fname, fsize: m.fsize, mime: m.mime }, id);
    UI.toast(`انحوّلت لـ ${ids.length} ✓`);
  };
}

// ---------- الملفات ----------
async function pickAndSendFile() {
  const f = await Media.pickFile('*/*'); if (!f) return;
  if (f.size > 5 * 1048576) return UI.toast('الملف أكبر من 5 ميجا، اختار ملف أصغر');
  const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
  await sendMsg('file', '', data, { fname: f.name.slice(0, 80), fsize: f.size, mime: f.type || 'application/octet-stream' });
}
async function saveReceivedFile(m) {
  const data = await Media.get(m.id); if (!data) return UI.toast('الملف مب موجود');
  if (native && native.saveData) { native.saveData(m.fname || 'file', m.mime || 'application/octet-stream', data); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(await (await fetch(data)).blob()); a.download = m.fname || 'file';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}

// ---------- القراءة و"يكتب الحين" ----------
function sendReads() {
  if (!openChat || document.hidden || isGroup(openChat)) return;
  const num = openChat, list = msgsOf(num);
  const ids = list.filter(m => m.from === num && !m.readSent).map(m => m.id);
  if (!ids.length) return;
  list.forEach(m => { if (ids.includes(m.id)) m.readSent = true; });
  saveMsgs(num, list);
  sendCtl(num, { t: 'read', ids });
}
let typingSentAt = 0, typingIdle;
function sendTyping(on) {
  if (!openChat) return;
  if (isGroup(openChat)) { const g = groups[openChat]; if (g && !g.left) g.members.forEach(n => n !== me.num && sendIfOpen(n, { t: 'typing', g: g.id, on })); }
  else sendIfOpen(openChat, { t: 'typing', on });
}
function typingSignal() {
  if (!openChat) return;
  const now = Date.now();
  if (now - typingSentAt > 2500) { typingSentAt = now; sendTyping(true); }
  clearTimeout(typingIdle); typingIdle = setTimeout(stopTypingSignal, 3000);
}
function stopTypingSignal() {
  clearTimeout(typingIdle);
  if (typingSentAt && openChat) sendTyping(false);
  typingSentAt = 0;
}
function showTyping(num) {
  if (openChat === num) {
    chatHeaderStatus();
    const box = $('msgs'); let el = $('typingEl');
    if (isTyping(num) && !el) {
      el = document.createElement('div'); el.id = 'typingEl'; el.className = 'typing-dots'; el.innerHTML = '<i></i><i></i><i></i>';
      box.appendChild(el); box.scrollTop = box.scrollHeight;
    } else if (!isTyping(num) && el) el.remove();
  }
  document.querySelectorAll(`#chatsList .item[data-num="${num}"] small`).forEach(s => {
    if (isTyping(num)) { s.dataset.prev = s.dataset.prev || s.innerHTML; s.innerHTML = isGroup(num) ? esc(memberName(groups[num], typingG[num].num)) + ' يكتب…' : 'يكتب الحين…'; s.classList.add('typing'); }
    else if (s.dataset.prev) { s.innerHTML = s.dataset.prev; delete s.dataset.prev; s.classList.remove('typing'); }
  });
  if (isTyping(num)) setTimeout(() => { if (!isTyping(num)) showTyping(num); }, 4700);
}

// ================= القوائم =================
const tickOf = st => st === 'pending' ? '🕓 ' : st === 'read' ? '<span class="tick read">✓✓</span> ' : st === 'delivered' ? '✓✓ ' : '✓ ';
function renderLists() {
  const q = $('search').value.trim().toLowerCase();
  const match = c => !q || c.name.toLowerCase().includes(q) || c.num.includes(q) || (c.user || '').includes(q.replace('@', ''));
  const anim = animList; animList = false;

  const all = [...Object.values(contacts).filter(match),
    ...Object.values(groups).filter(g => !q || g.name.toLowerCase().includes(q)).map(g => Object.assign({ grp: true }, g))];
  const archived = all.filter(c => c.archived);
  if (showArch && !archived.length) showArch = false;
  const arr = all.filter(c => !q ? (showArch ? c.archived : !c.archived) : true)
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.lastTs || 0) - (a.lastTs || 0) || a.name.localeCompare(b.name));
  const archUnread = archived.reduce((s, c) => s + (c.unread || 0), 0);
  const archRow = q ? '' : showArch
    ? `<div class="item arch-row" data-arch="0"><div class="av-wrap"><div class="avatar arch">${IC.archive}</div></div><div class="info"><b>المؤرشفة</b><small>اضغط ترجع للدردشات</small></div><div class="side">→</div></div>`
    : archived.length ? `<div class="item arch-row" data-arch="1"><div class="av-wrap"><div class="avatar arch">${IC.archive}</div></div><div class="info"><b>المؤرشفة</b><small>${archived.length} دردشات</small></div><div class="side">${archUnread ? `<span class="pill">${archUnread}</span>` : ''}</div></div>` : '';
  const pinMark = c => c.pinned ? `<span class="pinned">${IC.pin}</span>` : '';
  $('chatsList').innerHTML = archRow + (arr.length ? arr.map((c, i) => c.grp ? `
    <div class="item ${anim ? 'enter' : ''}" style="--i:${i}" data-num="${esc(c.id)}">
      <div class="av-wrap"><div class="avatar grp" data-av="${esc(c.name)}"></div></div>
      <div class="info"><b>${esc(c.name)}${c.muted ? ' 🔕' : ''}</b><small>${c.lastMine && c.last ? tickOf(c.lastSt) : ''}${esc(c.last || c.members.length + ' أعضاء')}</small></div>
      <div class="side">${c.lastTs ? fmtShort(c.lastTs) : ''}${c.unread ? `<span class="pill">${c.unread}</span>` : pinMark(c)}</div>
    </div>` : `
    <div class="item ${anim ? 'enter' : ''}" style="--i:${i}" data-num="${esc(c.num)}">
      <div class="av-wrap"><div class="avatar" data-av="${esc(c.name)}" data-avn="${esc(c.num)}"></div><i class="online ${isOnline(c.num) ? 'on' : ''}"></i></div>
      <div class="info"><b>${esc(c.name)}${c.muted ? ' 🔕' : ''}${c.blocked ? ' 🚫' : ''}</b><small>${c.lastMine && c.last ? tickOf(c.lastSt) : ''}${esc(c.last || (c.user ? '@' + c.user : 'اضغط عشان تدردش أو تتصل'))}</small></div>
      <div class="side">${c.lastTs ? fmtShort(c.lastTs) : ''}${c.unread ? `<span class="pill">${c.unread}</span>` : pinMark(c)}</div>
    </div>`).join('')
    : archRow ? '' : q ?`<div class="empty">ما لقينا أحد باسم "${esc(q)}"</div>`
      : `<div class="empty">${MARK}ما عندك أصدقاء للحين.<br>اضغط <b>＋</b> وأضف صاحبك برقمه أو باسم المستخدم.<br><br>رقمك: <b dir="ltr">${esc(Countries.pretty(me.num))}</b>${me.user ? `<br>اسم المستخدم: <b dir="ltr">@${esc(me.user)}</b>` : ''}</div>`);

  const lbl = { answered: '', missed: 'فائتة', declined: 'مرفوضة', noanswer: 'ما رد', busy: 'مشغول' };
  const cl = calls.filter(c => chatObj(c.num) && match({ name: chatName(c.num), num: c.num, user: contacts[c.num] && contacts[c.num].user }));
  $('callsList').innerHTML = cl.length ? cl.map((c, i) => `
    <div class="item ${anim ? 'enter' : ''}" style="--i:${i}" data-num="${esc(c.num)}">
      <div class="av-wrap"><div class="avatar ${isGroup(c.num) ? 'grp' : ''}" data-av="${esc(chatName(c.num))}" data-avn="${esc(c.num)}"></div><i class="online ${isOnline(c.num) ? 'on' : ''}"></i></div>
      <div class="info"><b class="${c.status === 'missed' ? 'miss' : ''}">${esc(chatName(c.num))}</b>
        <small class="${c.status === 'missed' ? 'miss' : ''}">${c.dir === 'in' ? IC.inArrow : IC.outArrow} ${fmtShort(c.ts)}${lbl[c.status] ? ' · ' + lbl[c.status] : ''}${c.dur ? ' · ' + fmtDur(c.dur) : ''}</small></div>
      <div class="side"><button class="cb rp" data-call="${c.video ? 'video' : 'voice'}" aria-label="اتصال">${c.video ? IC.video : IC.phone}</button></div>
    </div>`).join('')
    : `<div class="empty">${MARK}ما فيه مكالمات للحين.</div>`;

  paintAll($('chatsList')); paintAll($('callsList'));
  Object.keys(typingFrom).forEach(n => isTyping(n) && showTyping(n));
  if (typeof Stories !== 'undefined') Stories.renderRow();
  const unread = [...Object.values(contacts), ...Object.values(groups)].reduce((s, c) => s + (c.unread || 0), 0);
  $('unreadAll').textContent = unread; $('unreadAll').classList.toggle('hidden', !unread);
  const missed = calls.filter(c => c.status === 'missed' && c.ts > seenCalls).length;
  $('missedAll').textContent = missed; $('missedAll').classList.toggle('hidden', !missed || tab === 1);
  if (native && native.badge) native.badge(unread + missed);
}

// ---------- التبويبات ----------
function setTab(i) {
  if (i !== tab) { Sfx.play('tap'); UI.haptic(8); }
  tab = i;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', +t.dataset.tab === i));
  $('tabInk').style.transform = `translateX(${-100 * i}%)`;
  $('pager').style.transform = `translateX(${50 * i}%)`;
  if (i === 1) { seenCalls = Date.now(); store.set('seenCalls', seenCalls); $('missedAll').classList.add('hidden'); }
}
document.querySelectorAll('.tab').forEach(t => t.onclick = () => setTab(+t.dataset.tab));
UI.drag($('pager'), {
  axis: 'x',
  start: e => !e.target.closest('button') && !e.target.closest('#chatsList .item[data-num]'),
  begin: () => $('pager').classList.add('dragging'),
  move: dx => {
    const w = $('pager').offsetWidth / 2;
    const off = Math.max(-w * 0.15, Math.min(w * 1.15, tab * w + dx));
    $('pager').style.transform = `translateX(${off}px)`;
    $('tabInk').style.transform = `translateX(${-100 * off / w}%)`;
  },
  end: (dx, dy, v) => {
    $('pager').classList.remove('dragging');
    let i = tab;
    if (dx > 60 || v > 0.45) i = 1; else if (dx < -60 || v < -0.45) i = 0;
    setTab(i);
  },
});
$('search').addEventListener('input', () => { animList = true; renderLists(); });
$('chatsList').addEventListener('click', e => {
  if (Date.now() - swipedAt < 450) return;                      // كان سحب مب ضغطة
  const it = e.target.closest('.item'); if (!it) return;
  if (it.dataset.arch) { showArch = it.dataset.arch === '1'; animList = true; Sfx.play('swoosh'); renderLists(); return; }
  openChatWith(it.dataset.num);
});
// ---------- اسحب الدردشة: يمين = تثبيت فوق، يسار = أرشفة ----------
let swipeItem = null, swipedAt = 0, showArch = false;
UI.drag($('chatsList'), {
  axis: 'x',
  start: e => !!e.target.closest('.item[data-num]'),
  begin: e => { swipeItem = e.target.closest('.item[data-num]'); swipeItem.classList.add('swiping'); swipeItem.classList.remove('pressed'); },
  move: dx => {
    if (!swipeItem) return;
    const x = Math.max(-120, Math.min(120, dx)), o = chatObj(swipeItem.dataset.num);
    swipeItem.style.setProperty('--sx', x + 'px');
    swipeItem.dataset.act = x > 0 ? 'pin' : 'arch';
    swipeItem.dataset.lbl = x > 0 ? (o && o.pinned ? 'إلغاء التثبيت' : '📌 تثبيت') : (o && o.archived ? 'إرجاع' : '📦 أرشفة');
    if (Math.abs(dx) > 80 && !swipeItem.dataset.armed) { swipeItem.dataset.armed = 1; UI.haptic(12); }
    if (Math.abs(dx) <= 80) delete swipeItem.dataset.armed;
  },
  end: dx => {
    const it = swipeItem; swipeItem = null; swipedAt = Date.now(); if (!it) return;
    it.classList.remove('swiping'); it.style.setProperty('--sx', '0px'); delete it.dataset.armed;
    if (Math.abs(dx) <= 80) return;
    const id = it.dataset.num, o = chatObj(id); if (!o) return;
    if (dx > 0) { o.pinned = !o.pinned; UI.toast(o.pinned ? '📌 انثبتت فوق' : 'انلغى التثبيت', 1300); }
    else { o.archived = !o.archived; UI.toast(o.archived ? '📦 انأرشفت' : 'رجعت للدردشات', 1300); }
    saveChat(id); Sfx.play('swoosh'); setTimeout(renderLists, 220);
  },
});
$('callsList').addEventListener('click', e => {
  const it = e.target.closest('.item'); if (!it) return;
  const cb = e.target.closest('.cb');
  if (cb) startCall(it.dataset.num, cb.dataset.call === 'video'); else openChatWith(it.dataset.num);
});
UI.longPress($('chatsList'), '.item', it => {
  if (swipeItem || Date.now() - swipedAt < 700 || !it.dataset.num) return;   // كان يسحب، مب ضغطة مطوّلة
  isGroup(it.dataset.num) ? openGroupInfo(it.dataset.num) : contactMenu(it.dataset.num);
});
UI.longPress($('callsList'), '.item', it => contactMenu(it.dataset.num));

function contactMenu(num) {
  const c = contacts[num]; if (!c) return;
  const b = UI.openSheet(`
    <h3>${esc(nameOf(num))}</h3><p class="hint" dir="ltr" style="text-align:right">${esc(Countries.pretty(num))}${c.user ? ' · @' + esc(c.user) : ''}</p>
    <div class="menu">
      <button data-a="voice">${IC.phone} مكالمة صوتية</button>
      <button data-a="video">${IC.video} مكالمة فيديو</button>
      <button data-a="profile">${IC.chat} الملف الشخصي</button>
      <button data-a="rename">${IC.edit} تغيير الاسم</button>
      <button data-a="mute">${IC.bell} ${c.muted ? 'إلغاء الكتم' : 'كتم الإشعارات'}</button>
      <button data-a="clear" class="danger">${IC.trash} مسح الدردشة</button>
      <button data-a="del" class="danger">${IC.trash} حذف الصديق</button>
    </div>`);
  b.querySelector('.menu').onclick = e => {
    const a = e.target.closest('button'); if (!a) return;
    UI.closeSheet(); setTimeout(() => contactAction(num, a.dataset.a), 220);
  };
}
function contactAction(num, act) {
  const c = contacts[num]; if (!c) return;
  if (act === 'voice') startCall(num, false);
  else if (act === 'video') startCall(num, true);
  else if (act === 'chat') openChatWith(num);
  else if (act === 'profile') openProfile(num);
  else if (act === 'rename') renameSheet(num);
  else if (act === 'mute') { c.muted = !c.muted; saveContacts(); renderLists(); UI.toast(c.muted ? 'انكتمت إشعاراته 🔕' : 'رجعت إشعاراته 🔔'); }
  else if (act === 'ttl') ttlSheet(num);
  else if (act === 'block') confirmSheet(c.blocked ? 'تلغي حظر ' + nameOf(num) + '؟' : 'تحظر ' + nameOf(num) + '؟ ما بتوصلك رسايله ولا مكالماته', c.blocked ? 'إلغاء الحظر' : 'حظر', () => {
    c.blocked = !c.blocked; saveContacts(); renderLists(); if (openChat === num) chatHeaderStatus();
    UI.toast(c.blocked ? 'انحظر 🚫' : 'انلغى الحظر');
    if (!c.blocked) getConn(num).catch(() => { });
  });
  else if (act === 'clear') confirmSheet('تمسح كل الرسايل مع ' + nameOf(num) + '؟', 'مسح', () => {
    msgsOf(num).forEach(m => m.media && Media.del(m.id).catch(() => { }));
    localStorage.removeItem(NS + 'msgs:' + num);
    Object.assign(c, { last: '', unread: 0 }); saveContacts(); renderLists(); if (openChat === num) { rendered = 0; renderMsgs(); }
  });
  else if (act === 'del') confirmSheet('تحذف ' + nameOf(num) + ' من أصدقائك؟', 'حذف', () => {
    msgsOf(num).forEach(m => m.media && Media.del(m.id).catch(() => { }));
    delete contacts[num]; saveContacts(); localStorage.removeItem(NS + 'msgs:' + num);
    if (openChat === num) closeChat(); renderLists(); UI.toast('انحذف');
  });
}
function confirmSheet(text, okLabel, ok) {
  const b = UI.openSheet(`<h3>${esc(text)}</h3><div class="row"><button class="btn" data-x>إلغاء</button><button class="btn primary" data-ok>${esc(okLabel)}</button></div>`);
  b.querySelector('[data-x]').onclick = () => UI.closeSheet();
  b.querySelector('[data-ok]').onclick = () => { UI.closeSheet(); ok(); };
}
function renameSheet(num) {
  const b = UI.openSheet(`<h3>تغيير الاسم</h3>
    <div class="field"><input id="rnName" maxlength="30" placeholder=" " value="${esc(nameOf(num))}"><label>الاسم</label></div>
    <div class="row"><button class="btn primary" id="rnSave">حفظ</button></div>`);
  b.querySelector('#rnSave').onclick = () => {
    const v = $('rnName').value.trim(); if (!v) return UI.shake($('rnName'));
    contacts[num].name = v; contacts[num].auto = false; saveContacts(); UI.closeSheet(); renderLists();
    if (openChat === num) { $('chatName').textContent = v; paintAvatar($('chatAvatar'), v, photoOf(num)); }
  };
}

// ---------- الملف الشخصي لصديق ----------
function openProfile(num) {
  const c = contacts[num]; if (!c) return;
  const cc = Countries.of(num);
  const b = UI.openSheet(`<div class="profile">
    <div class="avatar" id="pfAv"></div>
    <h3>${esc(c.name)}</h3>
    ${c.user ? `<div class="uname">@${esc(c.user)}</div>` : ''}
    <div class="meta" dir="ltr">${cc ? cc.flag + ' ' : ''}${esc(Countries.pretty(num))}</div>
    <div class="meta">${isOnline(num) ? '🟢 متصل الحين' : esc(lastSeenText(num))}</div>
    ${c.bio ? `<div class="bio">${esc(c.bio)}</div>` : ''}
    <div class="quick">
      <button data-a="chat">${IC.chat}دردشة</button><button data-a="voice">${IC.phone}صوت</button><button data-a="video">${IC.video}فيديو</button>
    </div>
    <div class="menu">
      <button data-a="rename">${IC.edit} تغيير الاسم</button>
      <button data-a="mute">${IC.bell} ${c.muted ? 'إلغاء كتم الإشعارات' : 'كتم الإشعارات'}</button>
      <button data-a="ttl">${IC.timer} الرسايل اللي تختفي: ${TTLS[c.ttl || 0]}</button>
      <button data-a="block" class="danger">${IC.block} ${c.blocked ? 'إلغاء الحظر' : 'حظر'}</button>
      <button data-a="clear" class="danger">${IC.trash} مسح الدردشة</button>
    </div></div>`);
  paintAvatar($('pfAv'), c.name, c.photo);
  if (c.photo) $('pfAv').onclick = () => openViewer(c.photo);
  b.onclick = e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    UI.closeSheet(); setTimeout(() => contactAction(num, a.dataset.a), 220);
  };
}

// ---------- إضافة صديق (بالرقم أو باسم المستخدم) ----------
let addCc = null;
$('fabAdd').onclick = () => {
  const b = UI.openSheet(`<div class="menu">
    <button data-a="friend">${IC.chat} إضافة صديق</button>
    <button data-a="group">${IC.group} مجموعة جديدة</button>
    <button data-a="story">${IC.story} حالة جديدة</button>
    <button data-a="invite">${IC.share} ادعُ صاحبك لقريب</button></div>`);
  b.onclick = e => {
    const a = e.target.closest('[data-a]'); if (!a) return; UI.closeSheet();
    setTimeout(() => ({ friend: addFriendSheet, group: () => newGroupSheet(), story: () => Stories.compose(), invite: shareMyNumber })[a.dataset.a](), 230);
  };
};
function addFriendSheet() {
  addCc = addCc || me.cc || 'OM';
  const b = UI.openSheet(`<h3>إضافة صديق</h3>
    <nav class="tabs" style="margin:6px 0 4px"><button class="tab active" data-m="num">برقم التلفون</button><button class="tab" data-m="user">باسم المستخدم</button></nav>
    <div id="addByNum"><label class="lbl">رقمه</label>
      <div class="phone-row" dir="ltr"><button id="addCc" class="cc-btn rp" type="button"></button><input id="addNum" inputmode="tel" maxlength="16" placeholder="9123 4567"></div></div>
    <div id="addByUser" class="hidden"><div class="field user-field"><input id="addUser" maxlength="20" placeholder=" " dir="ltr" autocapitalize="off"><label>اسم المستخدم</label><i>@</i></div></div>
    <div class="field"><input id="addName" maxlength="30" placeholder=" "><label>الاسم (اختياري)</label></div>
    <div class="row"><button class="btn" id="shareMe">${IC.share} ادعُ صاحبك</button><button class="btn primary" id="addSave">إضافة</button></div>`);
  let mode = 'num';
  paintCc($('addCc'), addCc);
  $('addCc').onclick = () => { const keep = { n: $('addNum').value, name: $('addName').value }; pickCountry(addCc, iso => { addCc = iso; addFriendSheet(); setTimeout(() => { $('addNum').value = keep.n; $('addName').value = keep.name; }, 50); }); };
  b.querySelectorAll('.tab').forEach(t => t.onclick = () => {
    mode = t.dataset.m; b.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
    $('addByNum').classList.toggle('hidden', mode !== 'num'); $('addByUser').classList.toggle('hidden', mode !== 'user'); Sfx.play('tap');
  });
  setTimeout(() => $('addNum').focus(), 350);
  b.querySelector('#shareMe').onclick = shareMyNumber;
  b.querySelector('#addSave').onclick = async () => {
    const name = $('addName').value.trim();
    let num;
    if (mode === 'num') {
      if (!Countries.valid(addCc, $('addNum').value)) return UI.shake($('addNum'));
      num = Countries.full(addCc, $('addNum').value);
    } else {
      const u = cleanUser($('addUser').value);
      if (!validUser(u)) return UI.shake($('addUser'));
      if (u === me.user) { UI.toast('هذا أنت 😄'); return; }
      const btn = $('addSave'); btn.disabled = true; btn.textContent = 'ندوّر…';
      try { const r = await resolveUser(u); num = r.num; if (!name) $('addName').value = r.name; }
      catch (e) { btn.disabled = false; btn.textContent = 'إضافة'; Sfx.play('error'); UI.toast(e.message === 'offline-me' ? 'أنت غير متصل' : 'ما لقينا @' + u + ' (لازم يكون فاتح التطبيق الحين)'); return; }
      ensureContact(num, name || $('addName').value || u); contacts[num].user = u; saveContacts();
    }
    if (num === me.num) { UI.toast('هذا رقمك أنت 😄'); return UI.shake($('addNum')); }
    ensureContact(num, name || null);
    if (name) { contacts[num].name = name; contacts[num].auto = false; saveContacts(); }
    UI.closeSheet(); Sfx.play('connected'); animList = true; renderLists();
    setTimeout(() => openChatWith(num), 250);
  };
}
async function shareMyNumber() {
  const text = `كلّمني على قريب 💬 يقرّب البعيد\nرقمي: ${Countries.pretty(me.num)}${me.user ? '\nاسم المستخدم: @' + me.user : ''}\n${inviteLink()}`;
  try { if (navigator.share) { await navigator.share({ title: 'قريب', text }); return; } } catch { return; }
  try { await navigator.clipboard.writeText(text); UI.toast('انسخت الدعوة، الصقها لأصحابك'); } catch { UI.toast('رقمك: ' + Countries.pretty(me.num)); }
}

// ================= المجموعات =================
// ما فيه سيرفر: كل عضو يحفظ نسخة من المجموعة، والرسالة تنرسل لكل عضو مباشرة.
// المشرف بس يقدر يغيّر الاسم أو يضيف أعضاء.
const gMeta = g => ({ id: g.id, name: g.name, members: g.members, admin: g.admin });
function gNames(g) { const o = {}; g.members.forEach(n => { o[n] = n === me.num ? me.name : memberName(g, n); }); return o; }
function broadcastGroup(gid, data) { const g = groups[gid]; if (g) g.members.forEach(n => n !== me.num && sendCtl(n, data)); }
function sysMsg(gid, text) { addMsg(gid, { id: uid(), from: 'sys', ts: Date.now(), kind: 'sys', text }); }
const goodNum = n => typeof n === 'string' && /^\d{8,15}$/.test(n);

/** معلومات مجموعة وصلت من عضو. ترجع true إذا أنا عضو فيها */
function groupInfo(num, meta, names, quiet) {
  if (!meta || typeof meta.id !== 'string' || !/^g_[a-z0-9]{6,30}$/.test(meta.id) || !Array.isArray(meta.members)) return false;
  const members = [...new Set(meta.members.filter(goodNum))].slice(0, 50);
  if (!members.includes(num)) return false;
  let g = groups[meta.id];
  if (g && g.left) return false;
  if (!members.includes(me.num)) {                       // المشرف شالني
    if (g && num === g.admin) { g.left = true; g.members = g.members.filter(n => n !== me.num); saveGroups(); sysMsg(g.id, 'المشرف شالك من المجموعة'); renderLists(); if (openChat === g.id) chatHeaderStatus(); }
    return false;
  }
  const isNew = !g; let added = [];
  if (isNew) {
    g = groups[meta.id] = { id: meta.id, name: String(meta.name || 'مجموعة').slice(0, 40), members, admin: members.includes(meta.admin) ? meta.admin : num, names: {}, unread: 0, last: '', lastTs: 0 };
  } else if (num === g.admin) {
    added = members.filter(n => !g.members.includes(n) && n !== me.num);
    if (meta.name && String(meta.name).slice(0, 40) !== g.name) { g.name = String(meta.name).slice(0, 40); if (!quiet) sysMsg(g.id, `${memberName(g, num)} غيّر الاسم لـ "${g.name}"`); }
    g.members = members; if (members.includes(meta.admin)) g.admin = meta.admin;
  }
  if (names && typeof names === 'object') for (const [n, v] of Object.entries(names)) if (g.members.includes(n) && n !== me.num && typeof v === 'string') g.names[n] = v.slice(0, 30);
  saveGroups();
  if (isNew) sysMsg(g.id, `${memberName(g, num)} ضافك للمجموعة 👋`);
  added.forEach(n => sysMsg(g.id, `${memberName(g, num)} ضاف ${memberName(g, n)}`));
  if (isNew || added.length) renderLists();
  if (openChat === g.id) chatHeaderStatus();
  return true;
}
function groupLeave(num, gid) {
  const g = typeof gid === 'string' && groups[gid]; if (!g || !g.members.includes(num)) return;
  g.members = g.members.filter(n => n !== num);
  if (g.admin === num) g.admin = [...g.members].sort()[0];
  saveGroups(); sysMsg(g.id, `${memberName(g, num)} طلع من المجموعة`);
  renderLists(); if (openChat === gid) chatHeaderStatus();
}
function pickContacts(exclude, title, btn, done) {
  const list = Object.values(contacts).filter(c => !c.blocked && !exclude.includes(c.num)).sort((a, b) => a.name.localeCompare(b.name));
  if (!list.length) return UI.toast('ما عندك أصدقاء تضيفهم، أضف أصدقاء أول');
  const b = UI.openSheet(`<h3>${esc(title)}</h3>
    <div class="pick-list" id="pickList">${list.map(c => `<label class="pick"><input type="checkbox" value="${esc(c.num)}"><div class="avatar sm" data-av="${esc(c.name)}" data-avn="${esc(c.num)}"></div><span>${esc(c.name)}</span><i></i></label>`).join('')}</div>
    <div class="row"><button class="btn primary" id="pickGo">${esc(btn)}</button></div>`);
  paintAll(b);
  b.querySelector('#pickList').addEventListener('change', () => { Sfx.play('tap'); UI.haptic(8); });
  b.querySelector('#pickGo').onclick = () => {
    const nums = [...b.querySelectorAll('#pickList input:checked')].map(i => i.value);
    if (!nums.length) return UI.toast('اختار شخص واحد على الأقل');
    done(nums);
  };
}
function newGroupSheet() {
  const b = UI.openSheet(`<h3>مجموعة جديدة 👥</h3>
    <div class="field"><input id="gName" maxlength="40" placeholder=" "><label>اسم المجموعة (مثال: العائلة)</label></div>
    <div class="row"><button class="btn primary" id="gNext">التالي: اختار الأعضاء</button></div>`);
  setTimeout(() => $('gName').focus(), 350);
  b.querySelector('#gNext').onclick = () => {
    const name = $('gName').value.trim(); if (!name) return UI.shake($('gName'));
    UI.closeSheet();
    setTimeout(() => pickContacts([], 'اختار أعضاء "' + name + '"', 'سوّ المجموعة', nums => {
      UI.closeSheet();
      const g = { id: 'g_' + uid(), name, members: [me.num, ...nums], admin: me.num, names: {}, unread: 0, last: '', lastTs: Date.now() };
      nums.forEach(n => { g.names[n] = nameOf(n); });
      groups[g.id] = g; saveGroups();
      sysMsg(g.id, 'سوّيت المجموعة "' + name + '"');
      broadcastGroup(g.id, { t: 'ginfo', g: gMeta(g), names: gNames(g) });
      Sfx.play('connected'); animList = true; renderLists();
      setTimeout(() => openChatWith(g.id), 250);
    }), 250);
  };
}
function openGroupInfo(gid) {
  const g = groups[gid]; if (!g) return;
  const admin = g.admin === me.num && !g.left;
  const mem = [...g.members].sort((a, b) => (a === me.num) - (b === me.num) || (a === g.admin ? -1 : b === g.admin ? 1 : 0));
  const b = UI.openSheet(`<div class="profile">
    <div class="avatar grp" id="gAv"></div>
    <h3>${esc(g.name)}</h3>
    <div class="meta">${g.left ? 'طلعت من هالمجموعة' : g.members.length + ' أعضاء'}</div></div>
    <div class="members">${mem.map(n => `<div class="member" data-n="${esc(n)}"><div class="av-wrap"><div class="avatar sm" data-av="${esc(memberName(g, n))}" data-avn="${esc(n)}"></div><i class="online ${isOnline(n) ? 'on' : ''}"></i></div><span>${esc(memberName(g, n))}</span>${n === g.admin ? '<em>مشرف</em>' : ''}</div>`).join('')}</div>
    <div class="menu">
      ${admin ? `<button data-a="add">${IC.group} إضافة أعضاء</button><button data-a="rename">${IC.edit} تغيير اسم المجموعة</button>` : ''}
      <button data-a="mute">${IC.bell} ${g.muted ? 'إلغاء الكتم' : 'كتم الإشعارات'}</button>
      ${g.left ? '' : `<button data-a="ttl">${IC.timer} الرسايل اللي تختفي: ${TTLS[g.ttl || 0]}</button>`}
      <button data-a="clear" class="danger">${IC.trash} مسح الرسايل</button>
      ${g.left ? `<button data-a="delete" class="danger">${IC.trash} حذف المجموعة</button>` : `<button data-a="leave" class="danger">${IC.exit} الخروج من المجموعة</button>`}
    </div>`);
  paintAvatar($('gAv'), g.name); paintAll(b);
  b.onclick = e => {
    const mm = e.target.closest('.member'); if (mm && mm.dataset.n !== me.num) { UI.closeSheet(); const n = mm.dataset.n; ensureContact(n, memberName(g, n)); setTimeout(() => openProfile(n), 230); return; }
    const a = e.target.closest('[data-a]'); if (!a) return; UI.closeSheet();
    setTimeout(() => groupAction(gid, a.dataset.a), 230);
  };
}
function groupAction(gid, act) {
  const g = groups[gid]; if (!g) return;
  if (act === 'add') pickContacts(g.members, 'إضافة أعضاء لـ "' + g.name + '"', 'إضافة', nums => {
    UI.closeSheet();
    nums.forEach(n => { g.names[n] = nameOf(n); });
    g.members = [...g.members, ...nums]; saveGroups();
    nums.forEach(n => sysMsg(gid, `ضفت ${memberName(g, n)}`));
    broadcastGroup(gid, { t: 'ginfo', g: gMeta(g), names: gNames(g) });
    renderLists(); if (openChat === gid) chatHeaderStatus();
  });
  else if (act === 'rename') {
    const b = UI.openSheet(`<h3>اسم المجموعة</h3><div class="field"><input id="gRen" maxlength="40" placeholder=" " value="${esc(g.name)}"><label>الاسم</label></div><div class="row"><button class="btn primary" id="gRenGo">حفظ</button></div>`);
    b.querySelector('#gRenGo').onclick = () => {
      const v = $('gRen').value.trim(); if (!v) return UI.shake($('gRen'));
      g.name = v; saveGroups(); UI.closeSheet(); sysMsg(gid, `غيّرت الاسم لـ "${v}"`);
      broadcastGroup(gid, { t: 'ginfo', g: gMeta(g), names: gNames(g) });
      renderLists(); if (openChat === gid) chatHeaderStatus();
    };
  }
  else if (act === 'mute') { g.muted = !g.muted; saveGroups(); renderLists(); UI.toast(g.muted ? 'انكتمت المجموعة 🔕' : 'رجعت الإشعارات 🔔'); }
  else if (act === 'ttl') ttlSheet(gid);
  else if (act === 'clear') confirmSheet('تمسح رسايل "' + g.name + '" عندك؟', 'مسح', () => {
    msgsOf(gid).forEach(m => m.media && Media.del(m.id).catch(() => { }));
    localStorage.removeItem(NS + 'msgs:' + gid); Object.assign(g, { last: '', unread: 0 }); saveGroups(); renderLists();
    if (openChat === gid) { rendered = 0; renderMsgs(); }
  });
  else if (act === 'leave') confirmSheet('تطلع من "' + g.name + '"؟', 'اطلع', () => {
    broadcastGroup(gid, { t: 'gleave', g: gid });
    g.members = g.members.filter(n => n !== me.num); g.left = true;
    if (g.admin === me.num) g.admin = [...g.members].sort()[0];
    saveGroups(); sysMsg(gid, 'طلعت من المجموعة'); renderLists(); if (openChat === gid) chatHeaderStatus();
  });
  else if (act === 'delete') confirmSheet('تحذف "' + g.name + '" ورسايلها من جهازك؟', 'حذف', () => {
    msgsOf(gid).forEach(m => m.media && Media.del(m.id).catch(() => { }));
    localStorage.removeItem(NS + 'msgs:' + gid); delete groups[gid]; saveGroups();
    if (openChat === gid) closeChat(); renderLists();
  });
}

// ================= النسخة الاحتياطية =================
async function makeBackup() {
  UI.toast('نجهّز النسخة… 💾', 4000);
  const msgs = {};
  for (const id of [...Object.keys(contacts), ...Object.keys(groups)]) msgs[id] = msgsOf(id);
  let media = {};
  try { media = Object.fromEntries((await Media.entries()).filter(([k]) => !String(k).startsWith('st_'))); } catch { }
  const data = JSON.stringify({ app: 'qareeb', v: 1, ts: Date.now(), version: VERSION, me, contacts, groups, calls, settings: { sound: settings.sound, vibe: settings.vibe }, msgs, media });
  const d = new Date(), name = `qareeb-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  if (native && native.saveFile) { native.saveFile(name, data); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  UI.toast('انحفظت النسخة ✓ (' + Math.round(data.length / 1024) + ' KB)');
}
window.qareebSaved = ok => UI.toast(ok ? 'انحفظ ✓' : 'ما انحفظ الملف');
async function restoreBackup() {
  const f = await Media.pickFile('application/json,.json'); if (!f) return;
  let b;
  try { b = JSON.parse(await f.text()); } catch { return UI.toast('هذا مب ملف نسخة احتياطية'); }
  if (!b || b.app !== 'qareeb' || !b.me || !goodNum(b.me.num)) return UI.toast('هذا مب ملف نسخة احتياطية من قريب');
  confirmSheet(`تسترجع نسخة ${b.me.name} (${new Date(b.ts).toLocaleDateString('ar')})؟ بتستبدل كل البيانات اللي في هذا الجهاز`, 'استرجع', async () => {
    $('updating').querySelector('p').textContent = 'نسترجع النسخة…'; $('updating').classList.remove('hidden');
    Object.keys(localStorage).filter(k => k.startsWith(NS)).forEach(k => localStorage.removeItem(k));
    try { await Media.clear(); } catch { }
    store.set('me', b.me); store.set('contacts', b.contacts || {}); store.set('groups', b.groups || {});
    store.set('calls', b.calls || []); store.set('settings', Object.assign({}, settings, b.settings || {})); store.set('seenVer', APP_CODE);
    for (const [id, list] of Object.entries(b.msgs || {})) if (Array.isArray(list)) store.set('msgs:' + id, list);
    for (const [id, data] of Object.entries(b.media || {})) if (typeof data === 'string' && data.startsWith('data:')) { try { await Media.put(id, data); } catch { } }
    setTimeout(() => location.reload(), 600);
  });
}

// ---------- الإعدادات والملف الشخصي ----------
$('btnSettings').onclick = () => {
  const cc = Countries.byIso[me.cc] || Countries.of(me.num);
  const b = UI.openSheet(`<h3>الإعدادات</h3>
    <div class="me-card"><div class="avatar" id="setAv" title="غيّر صورتك"></div><div><b>${esc(me.name)}</b><small dir="ltr">${cc ? cc.flag + ' ' : ''}${esc(Countries.pretty(me.num))}</small></div></div>
    <div class="field"><input id="setName" maxlength="30" placeholder=" " value="${esc(me.name)}"><label>اسمك</label></div>
    <div class="field user-field"><input id="setUser" maxlength="20" placeholder=" " dir="ltr" autocapitalize="off" value="${esc(me.user || '')}"><label>اسم المستخدم</label><i>@</i></div>
    <div class="field"><input id="setBio" maxlength="120" placeholder=" " value="${esc(me.bio || '')}"><label>نبذة عنك (حالة)</label></div>
    <div class="switch-row"><span>${IC.bell} الأصوات</span><button class="switch ${settings.sound ? 'on' : ''}" data-k="sound" aria-label="الأصوات"></button></div>
    <div class="switch-row"><span>${IC.vibe} الاهتزاز</span><button class="switch ${settings.vibe ? 'on' : ''}" data-k="vibe" aria-label="الاهتزاز"></button></div>
    <div class="switch-row"><span>${IC.noise} عزل الضوضاء في المكالمات</span><button class="switch ${settings.nr ? 'on' : ''}" data-k="nr" aria-label="عزل الضوضاء"></button></div>
    <div class="seg-row"><span>${IC.theme} المظهر</span><div class="seg" data-s="theme">${[['dark', 'داكن'], ['light', 'فاتح'], ['auto', 'تلقائي']].map(([v, l]) => `<button data-v="${v}" class="${settings.theme === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="seg-row"><span>${IC.wall} خلفية الدردشة</span><div class="bgpick">${Object.keys(CHAT_BGS).map(k => `<button data-bg="${k}" class="${settings.chatBg === k ? 'on' : ''}" title="${BG_NAMES[k]}" aria-label="${BG_NAMES[k]}" style="background-image:${bgUrl(k, 'rgba(255,138,92,0.65)').replace(/"/g, '&quot;')}">${k === 'none' ? '∅' : ''}</button>`).join('')}</div></div>
    <div class="seg-row"><span>${IC.font} حجم الخط</span><div class="seg" data-s="fs">${[[0.9, 'صغير'], [1, 'عادي'], [1.15, 'كبير'], [1.3, 'أكبر']].map(([v, l]) => `<button data-v="${v}" class="${+settings.fs === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    ${!native && 'Notification' in window ? `<div class="switch-row"><span>${IC.chat} إشعارات الرسايل</span><button class="switch ${settings.notify && Notification.permission === 'granted' ? 'on' : ''}" data-k="notify" aria-label="الإشعارات"></button></div>` : ''}
    <div class="switch-row"><span>${IC.lock} قفل التطبيق برمز</span><button class="switch ${Lock.enabled() ? 'on' : ''}" id="lockSw" aria-label="قفل التطبيق"></button></div>
    ${Lock.bioAvailable() ? `<div class="switch-row ${Lock.enabled() ? '' : 'hidden'}" id="bioRow"><span>${IC.finger} الفتح بالبصمة</span><button class="switch ${Lock.bioOn() ? 'on' : ''}" id="bioSw" aria-label="البصمة"></button></div>` : ''}
    <div class="menu">
      <button id="setBackup">${IC.save} حفظ نسخة احتياطية</button>
      <button id="setRestore">${IC.restore} استرجاع نسخة احتياطية</button>
      <button id="setUpd">${IC.refresh} ${newVer ? `<b style="color:var(--coral)">حدّث للإصدار ${esc(newVer.name)}</b>` : 'ابحث عن تحديثات'}</button>
      <button id="setShare">${IC.share} ادعُ أصحابك لقريب</button>
      <button id="setReset" class="danger">${IC.trash} تسجيل الخروج ومسح كل البيانات</button>
    </div>
    <div class="row"><button class="btn primary" id="setSave">حفظ</button></div>
    <div class="about">${MARK}<b>قريب</b><span>يقرّب البعيد · الإصدار ${VERSION}</span><span class="free">💚 كل الميزات مجانية</span></div>`);
  b.querySelectorAll('.seg').forEach(sg => sg.onclick = e => {
    const x = e.target.closest('[data-v]'); if (!x) return;
    const k = sg.dataset.s; settings[k] = k === 'fs' ? +x.dataset.v : x.dataset.v; store.set('settings', settings);
    sg.querySelectorAll('button').forEach(y => y.classList.toggle('on', y === x));
    applyTheme(); Sfx.play('toggle'); UI.haptic(10);
  });
  b.querySelector('.bgpick').onclick = e => {
    const x = e.target.closest('[data-bg]'); if (!x) return;
    settings.chatBg = x.dataset.bg; store.set('settings', settings); applyChatBg();
    b.querySelectorAll('.bgpick button').forEach(y => y.classList.toggle('on', y === x));
    Sfx.play('toggle'); UI.haptic(10); UI.toast('خلفية: ' + BG_NAMES[x.dataset.bg], 1200);
  };
  b.querySelector('#setBackup').onclick = () => { UI.closeSheet(); setTimeout(makeBackup, 250); };
  b.querySelector('#setRestore').onclick = () => { UI.closeSheet(); setTimeout(restoreBackup, 250); };
  b.querySelector('#lockSw').onclick = () => { UI.closeSheet(); setTimeout(() => Lock.toggle(), 250); };
  if (b.querySelector('#bioSw')) b.querySelector('#bioSw').onclick = e => { const on = Lock.toggleBio(); e.currentTarget.classList.toggle('on', on); Sfx.play('toggle'); };
  let newPhoto = null;
  paintAvatar($('setAv'), me.name, me.photo);
  $('setAv').onclick = async () => {
    const f = await Media.pickFile('image/*'); if (!f) return;
    try { newPhoto = await Media.avatar(f); paintAvatar($('setAv'), me.name, newPhoto); Sfx.play('pop'); } catch { UI.toast('ما قدرنا نفتح الصورة'); }
  };
  b.querySelectorAll('.switch[data-k]').forEach(sw => sw.onclick = async () => {
    const k = sw.dataset.k;
    if (k === 'notify' && !settings.notify) {
      const p = await Notification.requestPermission();
      if (p !== 'granted') { UI.toast('لازم تسمح بالإشعارات من المتصفح'); return; }
    }
    settings[k] = !settings[k]; store.set('settings', settings);
    sw.classList.toggle('on', settings[k]);
    Sfx.enabled = settings.sound; UI.vibe = settings.vibe;
    Sfx.play('toggle'); UI.haptic(15);
  });
  b.querySelector('#setUpd').onclick = () => { UI.closeSheet(); setTimeout(() => newVer ? updateSheet() : checkUpdate(true), 280); };
  b.querySelector('#setShare').onclick = shareMyNumber;
  b.querySelector('#setSave').onclick = async () => {
    const n = $('setName').value.trim(); if (!n) return UI.shake($('setName'));
    const u = cleanUser($('setUser').value);
    if (u && !validUser(u)) { UI.toast('اسم المستخدم: حروف إنجليزية وأرقام و _ (3-20)'); return UI.shake($('setUser')); }
    if (u && u !== me.user) {
      const btn = $('setSave'); btn.disabled = true; btn.textContent = 'نتأكد…';
      const s = await checkUsername(u);
      btn.disabled = false; btn.textContent = 'حفظ';
      if (s === 'taken') { UI.toast('@' + u + ' محجوز، اختار غيره'); return UI.shake($('setUser')); }
    }
    const userChanged = u !== (me.user || '');
    Object.assign(me, { name: n, user: u, bio: $('setBio').value.trim().slice(0, 120) });
    if (newPhoto) me.photo = newPhoto;
    store.set('me', me);
    if (userChanged) { if (alias) { alias.destroy(); alias = null; } aliasRetry = 0; connectAlias(); }
    Object.values(conns).forEach(c => { if (c.open) try { c.send(helloPayload()); } catch { } });   // أصحابك يشوفون التغيير على طول
    setStatus(online ? 'on' : 'wait');
    UI.closeSheet(); UI.toast('انحفظ ✓');
  };
  b.querySelector('#setReset').onclick = () => {
    UI.closeSheet();
    setTimeout(() => confirmSheet('أكيد تبغى تطلع وتمسح كل الأصدقاء والرسايل والمكالمات من هذا الجهاز؟', 'امسح الكل', async () => {
      Object.keys(localStorage).filter(k => k.startsWith(NS)).forEach(k => localStorage.removeItem(k));
      try { await Media.clear(); } catch { }
      location.reload();
    }), 250);
  };
};

// ================= الدردشة =================
function openChatWith(num) {
  const o = chatObj(num); if (!o) return;
  openChat = num;
  o.unread = 0; saveChat(num); renderLists();
  const grp = isGroup(num);
  const noCall = !!(grp && o.left);
  $('chatVoice').classList.toggle('hidden', noCall); $('chatVideo').classList.toggle('hidden', noCall);
  chatHeaderStatus(); clearReply();
  rendered = msgsOf(num).length; renderMsgs();
  const c = $('chat');
  c.classList.remove('hidden', 'pop'); c.style.transform = '';
  c.classList.remove('push'); void c.offsetWidth; c.classList.add('push');
  $('home').classList.add('behind');
  Sfx.play('swoosh'); UI.haptic(8);
  if (grp) { if (!o.left) o.members.forEach(n => n !== me.num && getConn(n).then(() => flushQueue(n)).catch(() => { })); }
  else getConn(num).then(() => flushQueue(num)).catch(() => { }).finally(chatHeaderStatus);
  sendReads();
  if (native && native.cancelNotify) native.cancelNotify('msg');
}
function chatHeaderStatus() {
  if (!openChat) return;
  const s = $('chatSub');
  if (isGroup(openChat)) {
    const g = groups[openChat]; if (!g) return;
    $('chatOnline').classList.remove('on');
    $('chatName').textContent = g.name;
    paintAvatar($('chatAvatar'), g.name); $('chatAvatar').classList.add('grp');
    s.classList.remove('on', 'typing'); s.dir = 'rtl';
    if (isTyping(openChat)) { s.textContent = memberName(g, typingG[openChat].num) + ' يكتب…'; s.classList.add('typing'); }
    else s.textContent = g.left ? 'طلعت من هالمجموعة' : [...g.members].sort((a, b) => (a === me.num) - (b === me.num)).map(n => memberName(g, n)).join('، ');
    $('blockedText').textContent = 'طلعت من هالمجموعة'; $('unblockBtn').classList.add('hidden');
    $('blockedBar').classList.toggle('hidden', !g.left);
    $('msgForm').classList.toggle('hidden', !!g.left);
    return;
  }
  $('chatAvatar').classList.remove('grp');
  $('blockedText').textContent = 'حظرت هذا الشخص ·'; $('unblockBtn').classList.remove('hidden');
  const num = openChat, c = contacts[num] || {}, on = isOnline(num);
  $('chatOnline').classList.toggle('on', on);
  $('chatName').textContent = nameOf(num);
  paintAvatar($('chatAvatar'), nameOf(num), photoOf(num));
  s.classList.remove('on', 'typing'); s.dir = 'rtl';
  if (c.blocked) s.textContent = 'محظور';
  else if (isTyping(num)) { s.textContent = 'يكتب الحين…'; s.classList.add('typing'); }
  else if (on) { s.textContent = 'متصل الحين'; s.classList.add('on'); }
  else { s.textContent = lastSeenText(num); if (!c.lastSeen) s.dir = 'ltr'; }
  $('blockedBar').classList.toggle('hidden', !c.blocked);
  $('msgForm').classList.toggle('hidden', !!c.blocked);
}
function closeChat(fromPx = 0) {
  if (!openChat) return;
  stopTypingSignal(); if (Media.recording()) cancelRec();
  openChat = null;
  const c = $('chat');
  c.style.setProperty('--from', fromPx + 'px'); c.style.transform = '';
  c.classList.remove('push', 'dragging'); void c.offsetWidth; c.classList.add('pop');
  const h = $('home'); h.classList.remove('dragging'); h.style.transform = ''; h.style.filter = '';
  h.classList.remove('behind');
  Sfx.play('swoosh');
  setTimeout(() => { if (!openChat) c.classList.add('hidden'); c.classList.remove('pop'); }, 300);
  renderLists();
}

// ---------- رسم الرسايل ----------
function nameColor(n) { let h = 0; for (const ch of String(n)) h = (h * 31 + ch.charCodeAt(0)) % 360; return `hsl(${h} 80% 72%)`; }
function hashBars(id) {
  let h = 0; for (const ch of id) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return Array.from({ length: 26 }, (_, i) => { h = (h * 1103515245 + 12345) >>> 0; return 25 + (h % 70) * (0.6 + 0.4 * Math.sin(i / 3)); });
}
function msgBody(m) {
  if (m.deleted) return '🚫 انحذفت هذي الرسالة';
  let q = '';
  if (m.reply) q = `<span class="quote" data-goto="${esc(m.reply.id)}"><b>${m.reply.from === me.num ? 'أنت' : esc(isGroup(openChat) ? memberName(groups[openChat], m.reply.from) : nameOf(m.reply.from))}</b>${esc(m.reply.p)}</span>`;
  if (m.kind === 'image') return q + `<img class="photo" data-media="${esc(m.id)}" alt="صورة">` + (m.text ? esc(m.text) : '');
  if (m.fwd) q = '<span class="fwd">↪️ محوّلة</span>' + q;
  if (m.kind === 'voice') return q + `<div class="voice" data-media="${esc(m.id)}"><button class="play" type="button" aria-label="تشغيل">${IC.play}</button>
      <div class="bars">${(m.wave || hashBars(m.id)).map(h => `<i style="height:${Math.round(h)}%"></i>`).join('')}</div><small>${fmtSec(m.dur || 0)}</small><button class="spd" type="button" aria-label="السرعة">${voiceRate}×</button></div>`;
  if (m.kind === 'file') {
    const ext = ((m.fname || '').split('.').pop() || '').slice(0, 5).toUpperCase();
    return q + `<div class="file" data-file="${esc(m.id)}"><span class="ficon">${FICON[ext] || '📄'}<em>${esc(ext)}</em></span><div><b>${esc(m.fname || 'ملف')}</b><small>${fmtSize(m.fsize || 0)}</small></div><button class="dl" type="button" aria-label="حفظ">⬇</button></div>`;
  }
  return q + linkify(esc(m.text));
}
const FICON = { PDF: '📕', DOC: '📘', DOCX: '📘', XLS: '📗', XLSX: '📗', PPT: '📙', PPTX: '📙', ZIP: '🗜', MP3: '🎵', MP4: '🎬', TXT: '📝' };
// الروابط تصير قابلة للضغط
const linkify = s => s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
function renderMsgs() {
  if (!openChat) return;
  const list = msgsOf(openChat), box = $('msgs');
  const grp = isGroup(openChat) ? groups[openChat] : null;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
  let html = '', lastDay = '', lastFrom = '';
  list.forEach((m, i) => {
    const d = dayLabel(m.ts);
    if (d !== lastDay) { html += `<div class="day">${d}</div>`; lastDay = d; lastFrom = ''; }
    if (m.kind === 'sys') { html += `<div class="msg sys ${i >= rendered ? 'new' : ''}">${esc(m.text)}</div>`; lastFrom = ''; return; }
    const mine = m.from === me.num;
    const sender = grp && !mine && m.from !== lastFrom ? `<b class="sender" style="color:${nameColor(m.from)}">${esc(memberName(grp, m.from))}</b>` : '';
    lastFrom = m.from;
    const tick = mine && !m.deleted ? `<span class="tick ${m.st === 'read' ? 'read' : ''}">${m.st === 'pending' ? '🕓' : m.st === 'read' || m.st === 'delivered' ? '✓✓' : '✓'}</span>` : '';
    const re = m.react ? [...new Set(Object.values(m.react).filter(Boolean))].join('') : '';
    const cls = ['msg', mine ? 'me' : 'them', i >= rendered ? 'new' : '', m.deleted ? 'deleted' : '', re ? 'has-react' : '', m.kind === 'image' && !m.text && !m.reply ? 'img-only' : ''].join(' ');
    const meta = (m.exp ? '⏱ ' : '') + (m.edited && !m.deleted ? 'معدّلة · ' : '');
    html += `<div class="${cls}" data-id="${esc(m.id)}">${sender}${msgBody(m)}<span class="t">${meta}${fmtTime(m.ts)} ${tick}</span>${re ? `<span class="reacts">${re}</span>` : ''}</div>`;
  });
  if (!list.length) html = `<div class="msg sys">👋 قل هلا لـ ${esc(chatName(openChat))}!<br>إذا ما كان متصل، رسالتك تنتظر وتوصله أول ما يفتح التطبيق.</div>`;
  box.innerHTML = html;
  rendered = list.length;
  hydrateMedia(box);
  if (isTyping(openChat)) { $('typingEl') || showTyping(openChat); }
  if (nearBottom || (list.length && list[list.length - 1].from === me.num)) box.scrollTop = box.scrollHeight;
  sendReads();
}
async function hydrateMedia(box) {
  for (const el of box.querySelectorAll('img.photo[data-media]')) {
    const u = await Media.url(el.dataset.media).catch(() => null);
    if (u) { el.src = u; el.onload = () => { if (box.scrollHeight - box.scrollTop - box.clientHeight < 400) box.scrollTop = box.scrollHeight; }; }
  }
}

// ---------- تشغيل الرسايل الصوتية ----------
const player = new Audio(); let playingEl = null, voiceRate = 1;
player.addEventListener('timeupdate', () => {
  if (!playingEl || !player.duration || !isFinite(player.duration)) return;
  const p = player.currentTime / player.duration, bars = playingEl.querySelectorAll('.bars i');
  bars.forEach((b, i) => b.classList.toggle('on', i / bars.length <= p));
  playingEl.querySelector('small').textContent = fmtSec(Math.floor(player.currentTime));
});
player.addEventListener('ended', () => stopVoice());
function stopVoice() {
  if (!playingEl) return;
  playingEl.querySelector('.play').innerHTML = IC.play;
  playingEl.querySelectorAll('.bars i').forEach(b => b.classList.remove('on'));
  playingEl = null;
}
async function toggleVoice(el) {
  if (playingEl === el && !player.paused) { player.pause(); el.querySelector('.play').innerHTML = IC.play; return; }
  if (playingEl === el && player.paused && player.src) { player.play(); el.querySelector('.play').innerHTML = IC.pause; return; }
  stopVoice();
  const u = await Media.url(el.dataset.media); if (!u) return UI.toast('الملف مب موجود');
  playingEl = el; player.src = u; player.playbackRate = voiceRate;
  try { await player.play(); el.querySelector('.play').innerHTML = IC.pause; }
  catch { UI.toast('ما قدرنا نشغّل الرسالة'); stopVoice(); }
}

// ---------- الضغط على الرسايل ----------
let lastTapMsg = { id: null, t: 0 };
$('msgs').addEventListener('click', e => {
  const spd = e.target.closest('.voice .spd');
  if (spd) {                                              // سرعة الرسايل الصوتية: 1× ← 1.5× ← 2×
    voiceRate = voiceRate === 1 ? 1.5 : voiceRate === 1.5 ? 2 : 1; player.playbackRate = voiceRate;
    $('msgs').querySelectorAll('.voice .spd').forEach(b => b.textContent = voiceRate + '×'); Sfx.play('tap'); return;
  }
  const play = e.target.closest('.voice .play'); if (play) { toggleVoice(play.closest('.voice')); return; }
  const link = e.target.closest('.msg a[href]');
  if (link) { if (native && native.openUrl) { e.preventDefault(); native.openUrl(link.href); } return; }
  const file = e.target.closest('.file[data-file]');
  if (file) { const m = msgsOf(openChat).find(x => x.id === file.dataset.file); if (m) saveReceivedFile(m); return; }
  const q = e.target.closest('.quote'); if (q) { gotoMsg(q.dataset.goto); return; }
  const img = e.target.closest('img.photo'); if (img && img.src) { openViewer(img.src); return; }
  const el = e.target.closest('.msg[data-id]'); if (!el || el.classList.contains('deleted')) return;
  const now = Date.now();
  if (lastTapMsg.id === el.dataset.id && now - lastTapMsg.t < 320) { react(openChat, el.dataset.id, '❤️'); lastTapMsg = { id: null, t: 0 }; }
  else lastTapMsg = { id: el.dataset.id, t: now };
});
function gotoMsg(id) {
  const el = $('msgs').querySelector(`.msg[data-id="${CSS.escape(id)}"]`);
  if (!el) return UI.toast('الرسالة الأصلية مب موجودة');
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('hl'); void el.offsetWidth; el.classList.add('hl');
}
UI.longPress($('msgs'), '.msg[data-id]', el => {
  const id = el.dataset.id, num = openChat, m = msgsOf(num).find(x => x.id === id); if (!m) return;
  const mine = m.from === me.num, my = m.react && m.react.me;
  const emojis = ['❤️', '😂', '😮', '😢', '🙏', '👍'];
  const b = UI.openSheet(`${m.deleted ? '' : `<div class="emoji-row">${emojis.map(x => `<button data-e="${x}" class="${my === x ? 'on' : ''}">${x}</button>`).join('')}</div>`}
    <div class="menu">
      ${m.deleted ? '' : `<button data-a="reply">${IC.reply} رد</button><button data-a="fwd">${IC.fwd} تحويل</button>`}
      ${m.kind === 'text' && !m.deleted ? `<button data-a="copy">${IC.copy} نسخ</button>` : ''}
      ${mine && m.kind === 'text' && !m.deleted ? `<button data-a="edit">${IC.edit} تعديل</button>` : ''}
      ${m.kind === 'file' && m.media ? `<button data-a="save">${IC.dl} حفظ الملف</button>` : ''}
      <button data-a="delme" class="danger">${IC.trash} حذف عندي</button>
      ${mine && !m.deleted ? `<button data-a="delall" class="danger">${IC.trash} حذف عند الكل</button>` : ''}
    </div>`);
  b.onclick = async e => {
    const em = e.target.closest('[data-e]'); if (em) { UI.closeSheet(); react(num, id, em.dataset.e); return; }
    const a = e.target.closest('[data-a]'); if (!a) return; UI.closeSheet();
    if (a.dataset.a === 'reply') setReply(m);
    else if (a.dataset.a === 'fwd') setTimeout(() => forwardSheet(m), 230);
    else if (a.dataset.a === 'edit') setEdit(m);
    else if (a.dataset.a === 'save') saveReceivedFile(m);
    else if (a.dataset.a === 'copy') { try { await navigator.clipboard.writeText(m.text); UI.toast('انسخت ✓'); } catch { UI.toast('ما قدرنا ننسخ'); } }
    else if (a.dataset.a === 'delme') deleteMsg(num, id, false);
    else if (a.dataset.a === 'delall') deleteMsg(num, id, true);
  };
});
// اسحب الرسالة = رد عليها
UI.drag($('msgs'), {
  axis: 'x',
  start: e => { const el = e.target.closest('.msg[data-id]'); return !!el && !el.classList.contains('deleted') && !e.target.closest('.voice'); },
  begin: e => { swipeEl = e.target.closest('.msg[data-id]'); swipeEl && swipeEl.classList.add('swiping'); },
  move: dx => { if (!swipeEl) return; const x = Math.max(-80, Math.min(80, dx)); swipeEl.style.transform = `translateX(${x}px)`; if (Math.abs(dx) > 60 && !swipeEl.dataset.armed) { swipeEl.dataset.armed = 1; UI.haptic(12); } },
  end: dx => {
    const el = swipeEl; swipeEl = null; if (!el) return;
    el.classList.remove('swiping'); el.style.transition = 'transform .3s var(--spring)'; el.style.transform = ''; delete el.dataset.armed;
    setTimeout(() => el.style.transition = '', 300);
    if (Math.abs(dx) > 60) { const m = msgsOf(openChat).find(x => x.id === el.dataset.id); if (m) setReply(m); }
  },
});
let swipeEl = null;
function setReply(m) {
  if (editing) clearReply();
  replyTo = m;
  $('replyWho').textContent = m.from === me.num ? 'أنت' : isGroup(openChat) ? memberName(groups[openChat], m.from) : nameOf(m.from);
  $('replyText').textContent = preview(m);
  $('replyBar').classList.remove('hidden');
  $('msgInput').focus(); Sfx.play('tap');
}
let editing = null;
function setEdit(m) {
  clearReply(); editing = m;
  $('replyWho').textContent = '✏️ تعديل الرسالة';
  $('replyText').textContent = m.text;
  $('replyBar').classList.remove('hidden');
  $('msgInput').value = m.text; syncComposer(); $('msgInput').focus(); Sfx.play('tap');
}
function clearReply() { replyTo = null; if (editing) { editing = null; $('msgInput').value = ''; syncComposer(); } $('replyBar').classList.add('hidden'); }
$('replyX').onclick = clearReply;
$('unblockBtn').onclick = () => openChat && contactAction(openChat, 'block');
$('chatInfo').onclick = () => openChat && (isGroup(openChat) ? openGroupInfo(openChat) : openProfile(openChat));

// ---------- عارض الصور ----------
function openViewer(src) { $('viewerImg').src = src; $('viewer').classList.remove('hidden'); Sfx.play('pop'); }
function closeViewer() { $('viewer').classList.add('hidden'); $('viewerImg').style.transform = ''; }
$('viewerX').onclick = closeViewer;
$('viewer').addEventListener('click', e => { if (e.target === $('viewer')) closeViewer(); });
UI.drag($('viewer'), {
  axis: 'y',
  move: (dx, dy) => { $('viewerImg').style.transition = 'none'; $('viewerImg').style.transform = `translateY(${dy}px) scale(${1 - Math.min(0.3, Math.abs(dy) / 800)})`; },
  end: (dx, dy, v) => { $('viewerImg').style.transition = ''; if (Math.abs(dy) > 120 || Math.abs(v) > 0.7) closeViewer(); else $('viewerImg').style.transform = ''; },
});

// ---------- خانة الكتابة ----------
const syncComposer = () => { const has = !!$('msgInput').value.trim(); $('sendBtn').classList.toggle('hidden', !has); $('micBtn').classList.toggle('hidden', has); };
$('msgInput').addEventListener('input', () => { syncComposer(); if ($('msgInput').value) typingSignal(); });
$('msgForm').onsubmit = e => {
  e.preventDefault(); const v = $('msgInput').value; if (!v.trim()) return;
  if (editing) { const m = editing; editing = null; $('replyBar').classList.add('hidden'); $('msgInput').value = ''; syncComposer(); if (v.trim() !== m.text) editMsg(openChat, m.id, v); return; }
  $('msgInput').value = ''; syncComposer(); sendMsg('text', v); $('msgInput').focus();
};
$('attachBtn').onclick = () => {
  if (!openChat) return;
  const b = UI.openSheet(`<div class="menu"><button data-a="img">${IC.image} صورة</button><button data-a="file">${IC.file} ملف (لحد 5 ميجا)</button></div>`);
  b.onclick = e => {
    const a = e.target.closest('[data-a]'); if (!a) return; UI.closeSheet();
    setTimeout(async () => {
      try {
        if (a.dataset.a === 'file') return await pickAndSendFile();
        const f = await Media.pickFile('image/*'); if (!f) return;
        const img = await Media.compress(f); await sendMsg('image', '', img.data);
      } catch { Sfx.play('error'); UI.toast('ما قدرنا نرسله'); }
    }, 230);
  };
};

// ---------- الرسايل الصوتية: اضغط مطوّل وكلّم، اسحب يمين للإلغاء ----------
let recState = null;
$('micBtn').addEventListener('pointerdown', async e => {
  if (!openChat || recState) return;
  if (!Media.supportsRec()) return UI.toast('جهازك ما يدعم الرسايل الصوتية');
  e.preventDefault();
  const btn = $('micBtn'); try { btn.setPointerCapture(e.pointerId); } catch { }
  recState = { x0: e.clientX, t0: Date.now(), cancel: false, up: false, started: false };
  btn.classList.add('rec'); UI.haptic(20); Sfx.play('tap');
  $('recBar').classList.remove('hidden'); $('recBar').classList.remove('cancel'); $('recTime').textContent = '0:00';
  $('msgInput').classList.add('hidden'); $('attachBtn').classList.add('hidden');
  try {
    await Media.startRec();
    if (!recState) { Media.stopRec(true); return; }
    recState.started = true;
    recState.tick = setInterval(() => {
      const s = Math.floor((Date.now() - recState.t0) / 1000);
      $('recTime').textContent = fmtSec(s);
      if (s >= 120) finishRec();
    }, 250);
    if (recState.up) finishRec();
  } catch { UI.toast('ما قدرنا نفتح المايك'); resetRecUI(); recState = null; }
});
$('micBtn').addEventListener('pointermove', e => {
  if (!recState) return;
  const dx = e.clientX - recState.x0;
  recState.cancel = dx > 90;
  $('recBar').classList.toggle('cancel', recState.cancel);
});
const micUp = () => { if (!recState) return; recState.up = true; if (recState.started) finishRec(); };
$('micBtn').addEventListener('pointerup', micUp);
$('micBtn').addEventListener('pointercancel', () => { if (recState) { recState.cancel = true; micUp(); } });
async function finishRec() {
  const st = recState; if (!st) return; recState = null;
  clearInterval(st.tick);
  const short = Date.now() - st.t0 < 800;
  const res = await Media.stopRec(st.cancel || short);
  resetRecUI();
  if (st.cancel) { Sfx.play('swoosh'); UI.haptic(20); return; }
  if (short || !res) { UI.toast('اضغط مطوّل على المايك وكلّم 🎤'); return; }
  await sendMsg('voice', '', res.data, { dur: res.dur, wave: res.wave || undefined });
}
function cancelRec() { if (recState) { recState.cancel = true; finishRec(); } }
function resetRecUI() {
  $('micBtn').classList.remove('rec'); $('recBar').classList.add('hidden');
  $('msgInput').classList.remove('hidden'); $('attachBtn').classList.remove('hidden');
}

$('chatBack').onclick = () => closeChat();
$('chatVoice').onclick = () => startCall(openChat, false);
$('chatVideo').onclick = () => startCall(openChat, true);
// سحب الدردشة لليسار (من أي مكان غير الرسايل) = رجوع
UI.drag($('chat'), {
  axis: 'x',
  start: e => !e.target.closest('input,.composer,.msg[data-id],.reply-bar,.rec-bar'),
  begin: () => { $('chat').classList.add('dragging'); $('home').classList.add('dragging'); },
  move: dx => {
    const w = innerWidth, x = Math.min(0, dx), p = -x / w;
    $('chat').style.transform = `translateX(${x}px)`;
    $('home').style.transform = `translateX(${18 * (1 - p)}%)`;
    $('home').style.filter = `brightness(${0.6 + 0.4 * p})`;
  },
  end: (dx, dy, v) => {
    if (dx < -innerWidth * 0.3 || v < -0.5) { UI.haptic(10); closeChat(Math.min(0, dx)); return; }
    const c = $('chat'), h = $('home');
    c.classList.remove('dragging'); h.classList.remove('dragging');
    c.style.transition = 'transform .3s var(--ease)'; c.style.transform = '';
    h.style.transform = ''; h.style.filter = '';
    setTimeout(() => c.style.transition = '', 300);
  },
});

// ================= الإشعارات =================
function notify(kind, title, body) {
  if (native && native.notify) { native.notify(kind, title, body); return; }
  if (settings.notify && 'Notification' in window && Notification.permission === 'granted' && document.hidden) {
    try { const n = new Notification(title, { body, icon: 'icon-192.png', tag: kind }); n.onclick = () => { window.focus(); n.close(); }; } catch { }
  }
}

// ================= الكاميرا والمايك =================
/** الكاميرا والمايك، مع عزل الضوضاء. oneToOne: نضيف مسار فيديو فاضي عشان نقدر نحوّل لفيديو وسط المكالمة */
async function getMedia(video, oneToOne) {
  let s = await rawMedia(video);
  s = processMic(s);
  if (oneToOne && !s.getVideoTracks().length) { const b = blankVideo(); if (b) { s.addTrack(b); s._blank = b; } }
  return s;
}
/** مسار فيديو أسود صغير (ما يستهلك نت) يحجز مكان الكاميرا */
function blankVideo() {
  try {
    const c = document.createElement('canvas'); c.width = 16; c.height = 12;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 16, 12);
    const t = c.captureStream(1).getVideoTracks()[0];
    return t || null;
  } catch { return null; }
}
/** عزل الضوضاء القوي: فلتر للأصوات الواطية (مكيف، سيارة) + موازن + بوابة تسكّت الخلفية لما ما تتكلم */
function processMic(s) {
  const a = s.getAudioTracks()[0];
  if (!settings.nr || !a) return s;
  try {
    const c = Sfx.context(); if (!c || c.state !== 'running') return s;
    const src = c.createMediaStreamSource(new MediaStream([a]));
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 110;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7800;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -30; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    const gate = c.createGain(), an = c.createAnalyser(); an.fftSize = 512;
    const dst = c.createMediaStreamDestination();
    src.connect(hp); hp.connect(lp); lp.connect(comp); comp.connect(gate); gate.connect(dst); comp.connect(an);
    const buf = new Float32Array(an.fftSize); let open = 0;
    const gt = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length), now = c.currentTime;
      if (rms > 0.014) { open = 8; gate.gain.setTargetAtTime(1, now, 0.01); }
      else if (--open <= 0) gate.gain.setTargetAtTime(0.12, now, 0.12);   // يخفف الخلفية بدل ما يقطعها
    }, 30);
    const out = new MediaStream([dst.stream.getAudioTracks()[0], ...s.getVideoTracks()]);
    out._raw = [a];
    out._stop = () => { clearInterval(gt); try { src.disconnect(); comp.disconnect(); gate.disconnect(); } catch { } };
    return out;
  } catch { return s; }
}
async function rawMedia(video) {
  const md = navigator.mediaDevices;
  if (md && md.getUserMedia) {
    try {
      return await md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: video ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false });
    } catch (e) {
      if (video) { try { const s = await md.getUserMedia({ audio: true }); UI.toast('ما قدرنا نفتح الكاميرا، المكالمة صوت بس'); return s; } catch { } }
    }
  }
  UI.toast('ما قدرنا نفتح المايك. افتح الصلاحية من إعدادات التلفون');
  const c = Sfx.context();
  return c ? c.createMediaStreamDestination().stream : new MediaStream();
}

// ================= المكالمات =================
async function startCall(num, video) {
  if (num && isGroup(num)) return startGroupCall(num, video);
  if (cur || !num) return;
  if (contacts[num] && contacts[num].blocked) return UI.toast('ألغِ الحظر أول');
  if (!online) { Sfx.play('error'); return UI.toast('أنت غير متصل بالإنترنت'); }
  UI.haptic(15); unlockMedia();
  cur = { num, video, dir: 'out', state: 'calling', id: Date.now() + '' };
  showCallScreen(); $('callState').textContent = 'جاري الاتصال…';
  try { await getConn(num); }
  catch { Sfx.play('error'); UI.toast(nameOf(num) + ' غير متصل الحين'); logCall('noanswer'); cleanupCall(); return; }
  if (!cur) return;
  $('callState').textContent = 'يرن…'; Sfx.startLoop('back');
  const s = await getMedia(video, true);
  if (!cur) { stopStream(s); return; }
  cur.stream = s; attachLocal();
  const call = peer.call(ID_PREFIX + num, cur.stream, { metadata: { name: me.name, video, id: cur.id } });
  if (!call) { UI.toast('تعذر الاتصال'); endCall(false, 'noanswer'); return; }
  cur.call = call; wireCall(call);
  cur.ringT = setTimeout(() => { if (cur && cur.state !== 'connected') { UI.toast('ما رد'); endCall(true, 'noanswer'); } }, RING_TIMEOUT);
}

function onIncomingCall(call) {
  const num = call.peer.replace(ID_PREFIX, ''), md = call.metadata || {};
  if (md.gcid) {                                   // عضو في مكالمة جماعية يربط معي
    if (cur && cur.group && cur.cid === md.gcid && cur.state === 'in' && groups[cur.gid].members.includes(num)) { call.answer(cur.stream); wireGroupPeer(num, call); }
    else setTimeout(() => call.close(), 300);
    return;
  }
  if (contacts[num] && contacts[num].blocked) { setTimeout(() => call.close(), 300); return; }
  if (cur) { sendCtl(num, { t: 'busy' }); setTimeout(() => call.close(), 500); addMissed(num, md); return; }
  ensureContact(num, String(md.name || '').slice(0, 30) || null);
  cur = { num, video: !!md.video, dir: 'in', state: 'ringing', call, id: md.id };
  UI.closeSheet(); closeViewer();
  paintAvatar($('inAvatar'), nameOf(num), photoOf(num)); $('inAvatar').classList.remove('grp');
  $('inName').textContent = nameOf(num);
  $('inType').textContent = md.video ? '🎥 مكالمة فيديو…' : '📞 مكالمة صوتية…';
  $('inMsg').parentElement.classList.remove('hidden');
  resetSwipe(); $('incoming').classList.remove('hidden');
  Sfx.startLoop('ring');
  notify('call', nameOf(num), md.video ? 'مكالمة فيديو واردة' : 'مكالمة صوتية واردة');
  if (native && native.callAlert) native.callAlert(true);
  else if (settings.vibe && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
    const v = () => { try { navigator.vibrate([500, 300, 500]); } catch { } }; v(); cur.vibT = setInterval(v, 2600);
  }
  call.on('close', () => { if (cur && cur.call === call && cur.state === 'ringing') { logCall('missed'); missedNotice(num); cleanupCall(); } });
  cur.ringT = setTimeout(() => { if (cur && cur.state === 'ringing') { logCall('missed'); missedNotice(num); call.close(); cleanupCall(); } }, RING_TIMEOUT + 5000);
}
function missedNotice(num) { notify('missed', 'مكالمة فائتة', 'من ' + nameOf(num)); }
function addMissed(num, md) {
  ensureContact(num, String(md.name || '').slice(0, 30) || null);
  calls.unshift({ num, dir: 'in', video: !!md.video, status: 'missed', ts: Date.now(), dur: 0 });
  store.set('calls', calls.slice(0, 200)); renderLists();
}

async function acceptCall() {
  if (!cur || cur.state !== 'ringing') return;
  if (cur.group) return joinGroupCall();
  unlockMedia(); stopAlerts(); UI.haptic(20);
  $('incoming').classList.add('hidden');
  cur.state = 'connecting';
  showCallScreen(); $('callState').textContent = 'جاري الربط…';
  const s = await getMedia(cur.video, true);
  if (!cur) { stopStream(s); return; }
  cur.stream = s; attachLocal();
  cur.call.answer(cur.stream);
  wireCall(cur.call);
}
function declineCall() {
  if (!cur || cur.state !== 'ringing') return;
  if (cur.group) { logCall('declined'); Sfx.play('end'); cleanupCall(); return; }
  const { num, call } = cur;
  sendCtl(num, { t: 'decline' }); logCall('declined');
  setTimeout(() => { try { call.close(); } catch { } }, 400);
  Sfx.play('end'); cleanupCall();
}

function wireCall(call) {
  call.on('stream', remote => {
    if (!cur || cur.call !== call || cur.state === 'connected') return;
    const v = $('remoteVideo'); v.srcObject = remote; v.play().catch(() => { });
    cur.state = 'connected'; cur.start = Date.now();
    clearTimeout(cur.ringT); Sfx.stopLoop(); Sfx.play('connected'); UI.haptic(30);
    const el = $('call'); el.classList.remove('calling');
    if (cur.video && remote.getVideoTracks().length) { el.classList.add('rv'); pokeControls(); }
    startMeter(remote);
    applySpeaker();
    $('callState').textContent = 'متصل';
    $('callTimer').classList.remove('hidden');
    cur.tick = setInterval(() => { $('callTimer').textContent = fmtDur(Math.floor((Date.now() - cur.start) / 1000)); }, 1000);
    const pc = call.peerConnection;
    if (pc) {
      pc.addEventListener('iceconnectionstatechange', () => watchIce(call, pc));
      $('callQ').classList.remove('hidden');
      cur.statsT = setInterval(() => callQuality(call, pc), 2000);
    }
  });
  call.on('close', () => { if (cur && cur.call === call) endCall(false); });
  call.on('error', () => { if (cur && cur.call === call) { UI.toast('خطأ في المكالمة'); endCall(false); } });
}

// ---------- إعادة الاتصال التلقائية ----------
// إذا انقطع النت ثواني، نحاول نرجع المكالمة (ICE restart) بدل ما نسكّرها
function watchIce(call, pc) {
  if (!cur || cur.call !== call) return;
  const s = pc.iceConnectionState, el = $('call');
  if (s === 'disconnected' || s === 'failed') {
    if (!cur.reconnecting) {
      cur.reconnecting = true; el.classList.add('reconnecting');
      $('callState').textContent = 'نرجّع الاتصال…'; Sfx.play('toggle'); UI.haptic(20);
      clearTimeout(cur.dropT);
      cur.dropT = setTimeout(() => { if (cur && cur.call === call && cur.reconnecting) { UI.toast('ما قدرنا نرجّع الاتصال'); endCall(true); } }, 25000);
    }
    const restart = () => { if (cur && cur.call === call && cur.reconnecting && pc.restartIce) { try { pc.restartIce(); } catch { } } };
    if (s === 'failed') restart(); else setTimeout(() => { if (pc.iceConnectionState !== 'connected' && pc.iceConnectionState !== 'completed') restart(); }, 2500);
  } else if ((s === 'connected' || s === 'completed') && cur.reconnecting) {
    cur.reconnecting = false; el.classList.remove('reconnecting'); clearTimeout(cur.dropT);
    $('callState').textContent = 'متصل'; Sfx.play('connected'); UI.toast('رجع الاتصال ✓', 1500);
  }
}
// ---------- جودة الاتصال (📶) والفيديو يتأقلم مع النت ----------
let qPrev = null;
async function callQuality(call, pc) {
  if (!cur || cur.call !== call) return;
  let rtt = 0, lost = 0, recv = 0;
  try {
    const st = await pc.getStats();
    st.forEach(r => {
      if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime != null) rtt = r.currentRoundTripTime;
      if (r.type === 'inbound-rtp' && r.kind === 'audio') { lost = r.packetsLost || 0; recv = r.packetsReceived || 0; }
    });
  } catch { return; }
  const dl = qPrev ? lost - qPrev.lost : 0, dr = qPrev ? recv - qPrev.recv : 0; qPrev = { lost, recv };
  const loss = dr + dl > 0 ? dl / (dr + dl) : 0;
  const q = cur.reconnecting ? 0 : rtt < 0.3 && loss < 0.03 ? 3 : rtt < 0.7 && loss < 0.1 ? 2 : 1;
  const b = $('callQ'); b.dataset.q = q; b.title = ['يرجّع الاتصال', 'ضعيف', 'متوسط', 'ممتاز'][q];
  if (q === 1 && cur.lastQ !== 1) UI.toast('📶 النت ضعيف… نخفف جودة الفيديو', 2000);
  cur.lastQ = q;
  // نقلل جودة الفيديو اللي نرسله إذا النت ضعيف، عشان الصوت يبقى واضح
  const vs = pc.getSenders().find(x => x.track && x.track.kind === 'video' && x.track !== (cur.stream && cur.stream._blank));
  if (vs && vs.getParameters) {
    try {
      const p = vs.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
      const target = q === 3 ? 900000 : q === 2 ? 380000 : 140000;
      if (p.encodings[0].maxBitrate !== target) { p.encodings[0].maxBitrate = target; p.encodings[0].scaleResolutionDownBy = q === 3 ? 1 : q === 2 ? 1.5 : 2.5; await vs.setParameters(p); }
    } catch { }
  }
}

// ---------- تحويل مكالمة الصوت لفيديو ----------
async function upgradeVideo() {
  if (!cur || cur.group || cur.state !== 'connected' || cur.camOn) return;
  const pc = cur.call && cur.call.peerConnection;
  const sender = pc && pc.getSenders().find(x => x.track && x.track.kind === 'video');
  if (!sender) return UI.toast('صاحبك عنده نسخة قديمة، خلّه يحدّث التطبيق');
  let t;
  try { t = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } })).getVideoTracks()[0]; }
  catch { return UI.toast('ما قدرنا نفتح الكاميرا'); }
  if (!cur) { t.stop(); return; }
  await sender.replaceTrack(t);
  const old = cur.stream.getVideoTracks()[0]; if (old) { cur.stream.removeTrack(old); old.stop(); }
  cur.stream.addTrack(t); cur.video = true; cur.camOn = true;
  $('call').classList.add('video'); $('cCam').classList.remove('hidden'); $('cFlip').classList.remove('hidden'); $('cUp').classList.add('hidden');
  attachLocal(); cur.spk = true; applySpeaker();
  sendIfOpen(cur.num, { t: 'cam', on: true });
  Sfx.play('connected'); UI.haptic(20);
}
$('cUp').onclick = upgradeVideo;

function endCall(notifyPeer = true, status) {
  if (!cur) return;
  if (cur.group) return leaveGroupCall(status);
  const c = cur;
  if (notifyPeer) sendCtl(c.num, { t: 'end' });
  if (!status) status = c.state === 'connected' ? 'answered' : (c.dir === 'out' ? 'noanswer' : 'missed');
  logCall(status);
  try { c.call && c.call.close(); } catch { }
  Sfx.play('end'); UI.haptic(20);
  cleanupCall();
}
function logCall(status) {
  if (!cur || cur.logged) return; cur.logged = true;
  calls.unshift({ num: cur.num, dir: cur.dir, video: cur.video, status, ts: Date.now(),
    dur: cur.start ? Math.floor((Date.now() - cur.start) / 1000) : 0 });
  store.set('calls', calls.slice(0, 200)); renderLists();
}
// الآيفون ما يشغّل صوت إلا إذا بدأ من ضغطة المستخدم: نفتح عنصر الفيديو والصوت وقت الضغطة
function unlockMedia() {
  Sfx.unlock();
  const v = $('remoteVideo'); v.muted = false;
  try { const p = v.play(); p && p.catch(() => { }); } catch { }
}
function stopStream(s) {
  if (!s) return;
  s.getTracks().forEach(t => t.stop());
  (s._raw || []).forEach(t => t.stop());
  if (s._stop) s._stop();
}
function stopAlerts() {
  Sfx.stopLoop();
  if (cur) clearInterval(cur.vibT);
  try { navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive && navigator.vibrate(0); } catch { }
  if (native) { native.callAlert && native.callAlert(false); native.cancelNotify && native.cancelNotify('call'); }
}
function cleanupCall() {
  if (!cur) return;
  stopAlerts(); stopMeter();
  clearTimeout(cur.ringT); clearTimeout(cur.dropT); clearInterval(cur.tick); clearInterval(cur.statsT); clearInterval(cur.spkT);
  qPrev = null; $('callQ').classList.add('hidden'); $('cUp').classList.add('hidden'); $('cUp').classList.remove('pulse-btn');
  stopStream(cur.stream);
  if (cur.peers) Object.values(cur.peers).forEach(p => { try { p.call.close(); } catch { } });
  cur = null;
  $('gcGrid').innerHTML = '';
  if (native) { native.keepAwake && native.keepAwake(false); native.proximity && native.proximity(false); }
  $('remoteVideo').srcObject = null; $('localVideo').srcObject = null;
  $('incoming').classList.add('hidden');
  $('call').className = 'screen call-bg hidden';
  $('localVideo').removeAttribute('style');
  $('callTimer').classList.add('hidden'); $('callTimer').textContent = '00:00';
  for (const b of ['cMute', 'cCam', 'cSpk']) $(b).classList.remove('off');
}
function showCallScreen() {
  $('call').className = 'screen call-bg call' + (cur.video ? ' video' : '') + (cur.group ? ' gcall' : ' calling');
  paintAvatar($('callAvatar'), chatName(cur.num), photoOf(cur.num));
  $('callName').textContent = chatName(cur.num);
  $('cCam').classList.toggle('hidden', !cur.video);
  $('cFlip').classList.toggle('hidden', !cur.video);
  $('cSpk').classList.toggle('hidden', !(native && native.setSpeaker));
  $('cUp').classList.toggle('hidden', !!(cur.video || cur.group));
  cur.spk =!!cur.video || !!cur.group;  // الفيديو والجماعية على المكبّر، والصوت على سماعة الأذن (مثل أي تلفون)
  native && native.keepAwake && native.keepAwake(true);
  applySpeaker();
}
function applySpeaker() {
  if (!cur || !native || !native.setSpeaker) return;
  native.setSpeaker(cur.spk);
  $('cSpk').classList.toggle('off', cur.spk);
  // الشاشة تطفى لما تقرّب التلفون من أذنك (مكالمة صوت على السماعة الداخلية)
  native.proximity && native.proximity(!cur.spk && !cur.video && cur.state === 'connected');
}
function attachLocal() {
  if (!cur || !cur.video) return;
  const v = $('localVideo'); v.srcObject = cur.stream; v.play().catch(() => { });
}

// ================= المكالمات الجماعية (لحد 4) =================
// كل اثنين في المكالمة يتصلون ببعض مباشرة (شبكة). عشان ما يتصلون مرتين:
// صاحب الرقم الأصغر هو اللي يبدأ الاتصال.
const GC_MAX = 4;
function gcTile(n, waiting) {
  let t = $('gcGrid').querySelector(`[data-n="${n}"]`);
  if (!t) {
    t = document.createElement('div'); t.className = 'gc-tile'; t.dataset.n = n;
    t.innerHTML = `<div class="avatar"></div><video autoplay playsinline></video><b></b>`;
    $('gcGrid').appendChild(t);
    const g = groups[cur.gid];
    paintAvatar(t.querySelector('.avatar'), memberName(g, n), photoOf(n));
    t.querySelector('b').textContent = memberName(g, n);
  }
  t.classList.toggle('wait', !!waiting);
  $('gcGrid').className = 'gc-grid n' + Math.min(4, $('gcGrid').children.length);
  return t;
}
function gcRemoveTile(n) { const t = $('gcGrid').querySelector(`[data-n="${n}"]`); if (t) t.remove(); $('gcGrid').className = 'gc-grid n' + Math.min(4, $('gcGrid').children.length); }

async function startGroupCall(gid, video) {
  const g = groups[gid]; if (cur || !g || g.left) return;
  if (!online) { Sfx.play('error'); return UI.toast('أنت غير متصل بالإنترنت'); }
  const others = g.members.filter(n => n !== me.num);
  if (others.length + 1 > GC_MAX) UI.toast(`المكالمة الجماعية لحد ${GC_MAX} أشخاص، أول ${GC_MAX - 1} يردون يدخلون`, 3500);
  UI.haptic(15); unlockMedia();
  cur = { group: true, gid, num: gid, cid: uid(), video, dir: 'out', state: 'in', peers: {} };
  showCallScreen(); $('callState').textContent = 'نتصل بالمجموعة…';
  others.forEach(n => gcTile(n, true));
  const s = await getMedia(video); if (!cur) { stopStream(s); return; }
  cur.stream = s; attachLocal();
  Sfx.startLoop('back');
  others.forEach(n => sendCtl(n, { t: 'gcall', g: gid, cid: cur.cid, video }));
  cur.ringT = setTimeout(() => {
    if (!cur || !cur.group) return;
    $('gcGrid').querySelectorAll('.gc-tile.wait').forEach(t => t.remove());
    if (!Object.keys(cur.peers).length) { UI.toast('محد رد'); leaveGroupCall('noanswer'); }
  }, RING_TIMEOUT);
}
function onGroupRing(num, d) {
  const g = groups[d.g];
  if (cur) { if (!(cur.group && cur.cid === d.cid)) { calls.unshift({ num: d.g, dir: 'in', video: !!d.video, status: 'missed', ts: Date.now(), dur: 0 }); store.set('calls', calls.slice(0, 200)); renderLists(); } return; }
  if (g.muted) return;
  cur = { group: true, gid: d.g, num: d.g, cid: String(d.cid).slice(0, 30), video: !!d.video, dir: 'in', state: 'ringing', peers: {}, inviter: num };
  UI.closeSheet(); closeViewer();
  paintAvatar($('inAvatar'), g.name); $('inAvatar').classList.add('grp');
  $('inName').textContent = g.name;
  $('inType').textContent = `${d.video ? '🎥' : '📞'} ${memberName(g, num)} يتصل في المجموعة…`;
  $('inMsg').parentElement.classList.add('hidden');
  resetSwipe(); $('incoming').classList.remove('hidden');
  Sfx.startLoop('ring');
  notify('call', g.name, memberName(g, num) + ' يتصل في المجموعة');
  if (native && native.callAlert) native.callAlert(true);
  cur.ringT = setTimeout(() => { if (cur && cur.state === 'ringing' && cur.cid === d.cid) { logCall('missed'); cleanupCall(); } }, RING_TIMEOUT + 5000);
}
async function joinGroupCall() {
  unlockMedia(); stopAlerts(); UI.haptic(20); clearTimeout(cur.ringT);
  $('incoming').classList.add('hidden');
  cur.state = 'in';
  showCallScreen(); $('callState').textContent = 'ندخل المكالمة…';
  gcTile(cur.inviter, true);
  const s = await getMedia(cur.video); if (!cur) { stopStream(s); return; }
  cur.stream = s; attachLocal();
  groups[cur.gid].members.forEach(n => n !== me.num && sendCtl(n, { t: 'gjoin', g: cur.gid, cid: cur.cid }));
}
/** وصلنا خبر إن فلان في المكالمة (دخل أو كان موجود) */
function gcMeet(n, isJoin) {
  if (!cur || !cur.group || cur.state !== 'in' || cur.peers[n]) return;
  if (Object.keys(cur.peers).length + 1 >= GC_MAX) return;
  if (isJoin) sendIfOpen(n, { t: 'gin', g: cur.gid, cid: cur.cid });
  if (me.num < n && cur.stream) {
    const call = peer.call(ID_PREFIX + n, cur.stream, { metadata: { gcid: cur.cid, name: me.name } });
    if (call) wireGroupPeer(n, call);
  } else gcTile(n, true);
}
function wireGroupPeer(n, call) {
  cur.peers[n] = { call };
  gcTile(n, true);
  call.on('stream', s => {
    if (!cur || !cur.peers[n] || cur.peers[n].call !== call) return;
    const t = gcTile(n, false), v = t.querySelector('video');
    v.srcObject = s;
    if (isIOS) { v.muted = true; try { const c = Sfx.context(); c.createMediaStreamSource(s).connect(c.destination); } catch { } }
    else v.muted = false;
    v.play().catch(() => { });
    v.style.display = s.getVideoTracks().length ? '' : 'none';
    // مين يتكلم الحين: نقيس صوت كل واحد ونلمّع مربعه
    try {
      const c = Sfx.context();
      if (c && c.state === 'running' && s.getAudioTracks().length) {
        const an = c.createAnalyser(); an.fftSize = 256; c.createMediaStreamSource(s).connect(an); cur.peers[n].an = an;
      }
    } catch { }
    if (!cur.spkT) cur.spkT = setInterval(speakerTick, 150);
    if (!cur.start) {
      cur.start = Date.now(); clearTimeout(cur.ringT); Sfx.stopLoop(); Sfx.play('connected'); UI.haptic(30);
      $('callTimer').classList.remove('hidden'); applySpeaker();
      cur.tick = setInterval(() => { $('callTimer').textContent = fmtDur(Math.floor((Date.now() - cur.start) / 1000)); }, 1000);
    } else Sfx.play('pop');
    $('callState').textContent = '';
  });
  const gone = () => gcLeft(n, call);
  call.on('close', gone); call.on('error', gone);
  const pc = call.peerConnection;
  if (pc) pc.addEventListener('iceconnectionstatechange', () => {
    if (pc.iceConnectionState !== 'failed') return;
    const p = cur && cur.peers[n];
    if (p && !p.restarted && pc.restartIce) {                      // نحاول نرجّعه مرة قبل ما نشيله
      p.restarted = true; try { pc.restartIce(); } catch { }
      setTimeout(() => { if (!['connected', 'completed'].includes(pc.iceConnectionState)) gone(); }, 12000);
    } else gone();
  });
}
const spkBuf = new Uint8Array(256);
function speakerTick() {
  if (!cur || !cur.group) return;
  for (const [n, p] of Object.entries(cur.peers)) {
    if (!p.an) continue;
    p.an.getByteTimeDomainData(spkBuf);
    let s = 0; for (const v of spkBuf) { const x = (v - 128) / 128; s += x * x; }
    const lvl = Math.sqrt(s / spkBuf.length);
    p.lvl = (p.lvl || 0) * 0.6 + lvl * 0.4;
    const t = $('gcGrid').querySelector(`[data-n="${n}"]`); if (t) t.classList.toggle('talk', p.lvl > 0.02);
  }
}
function gcLeft(n, call) {
  if (!cur || !cur.group || !cur.peers[n] || (call && cur.peers[n].call !== call)) return;
  // نشيله أول، لأن إغلاق الاتصال ينادي هذي الدالة مرة ثانية
  const p = cur.peers[n]; delete cur.peers[n]; gcRemoveTile(n);
  try { p.call.close(); } catch { }
  if (!cur) return;
  UI.toast(memberName(groups[cur.gid], n) + ' طلع من المكالمة', 1800);
  if (!Object.keys(cur.peers).length && cur.start) { UI.toast('خلصت المكالمة'); leaveGroupCall(); }
}
function leaveGroupCall(status) {
  if (!cur || !cur.group) return;
  const g = groups[cur.gid];
  if (g) g.members.forEach(n => n !== me.num && sendIfOpen(n, { t: 'gbye', g: cur.gid, cid: cur.cid }));
  logCall(status || (cur.start ? 'answered' : cur.dir === 'out' ? 'noanswer' : 'missed'));
  Sfx.play('end'); UI.haptic(20);
  cleanupCall();
}
// ---------- رد سريع برسالة بدل ما ترد على المكالمة ----------
$('inMsg').onclick = () => {
  if (!cur || cur.group || cur.state !== 'ringing') return;
  const num = cur.num;
  const opts = ['مشغول الحين، أكلمك بعدين 🙏', 'في الطريق 🚗', 'بتصل فيك بعد شوي', 'في اجتماع، راسلني'];
  const b = UI.openSheet(`<h3>💬 رد برسالة</h3><div class="quick-replies">${opts.map(o => `<button class="btn" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div>`);
  b.onclick = e => {
    const x = e.target.closest('[data-o]'); if (!x) return; UI.closeSheet();
    declineCall(); sendMsg('text', x.dataset.o, null, {}, num); UI.toast('انرسل الرد ✓');
  };
};

// ---------- مستوى الصوت حول الصورة ----------
function startMeter(stream) {
  try {
    const c = Sfx.context(); if (!c || !stream.getAudioTracks().length) return;
    const src = c.createMediaStreamSource(stream), an = c.createAnalyser();
    an.fftSize = 256; src.connect(an);
    const buf = new Uint8Array(an.fftSize), ring = $('lvlRing'), m = { src, raf: 0 };
    let sm = 0;
    const loop = () => {
      if (!cur || cur.meter !== m) return;
      an.getByteTimeDomainData(buf);
      let s = 0; for (const v of buf) { const x = (v - 128) / 128; s += x * x; }
      sm = sm * 0.7 + Math.min(1, Math.sqrt(s / buf.length) * 5) * 0.3;
      ring.style.setProperty('--lvl', sm.toFixed(3));
      m.raf = requestAnimationFrame(loop);
    };
    cur.meter = m; loop();
  } catch { }
}
function stopMeter() {
  if (cur && cur.meter) { cancelAnimationFrame(cur.meter.raf); try { cur.meter.src.disconnect(); } catch { } cur.meter = null; }
  $('lvlRing').style.setProperty('--lvl', 0);
}

// ---------- أزرار المكالمة ----------
function toggleMute() {
  if (!cur || !cur.stream) return;
  const t = cur.stream.getAudioTracks()[0]; if (!t) return;
  t.enabled = !t.enabled; $('cMute').classList.toggle('off', !t.enabled);
  Sfx.play('toggle'); UI.haptic(12); UI.toast(t.enabled ? 'المايك شغال' : 'المايك مكتوم', 1200);
}
function toggleCam() {
  if (!cur || !cur.stream) return;
  const t = cur.stream.getVideoTracks()[0]; if (!t) return;
  t.enabled = !t.enabled; $('cCam').classList.toggle('off', !t.enabled);
  if (!cur.group) sendIfOpen(cur.num, { t: 'cam', on: t.enabled });   // الطرف الثاني يشوف صورتك بدل شاشة سودا
  Sfx.play('toggle'); UI.haptic(12);
}
function toggleSpeaker() {
  if (!cur) return;
  cur.spk = !cur.spk; applySpeaker();
  Sfx.play('toggle'); UI.haptic(12); UI.toast(cur.spk ? '🔊 مكبّر الصوت' : '📱 سماعة الأذن', 1200);
}
async function flipCam() {
  if (!cur || !cur.stream) return;
  const old = cur.stream.getVideoTracks()[0]; if (!old) return;
  cur.facing = cur.facing === 'environment' ? 'user' : 'environment';
  Sfx.play('toggle'); UI.haptic(12);
  try {
    old.stop();
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: cur.facing } });
    const nt = s.getVideoTracks()[0];
    cur.stream.removeTrack(old); cur.stream.addTrack(nt);
    const pcs = cur.group ? Object.values(cur.peers).map(p => p.call.peerConnection) : [cur.call && cur.call.peerConnection];
    for (const pc of pcs.filter(Boolean)) {
      const sender = pc.getSenders().find(x => (x.track && x.track.kind === 'video') || x.track === old);
      if (sender) await sender.replaceTrack(nt);
    }
    $('localVideo').style.transform = cur.facing === 'user' ? 'scaleX(-1)' : 'none';
    attachLocal();
  } catch { UI.toast('ما قدرنا نبدّل الكاميرا'); }
}
$('cEnd').onclick = () => endCall(true);
$('cMute').onclick = toggleMute;
$('cCam').onclick = toggleCam;
$('cFlip').onclick = flipCam;
$('cSpk').onclick = toggleSpeaker;

// ---------- إيماءات شاشة المكالمة ----------
let ctlT, tapT, lastTap = 0, pipMoved = false;
function pokeControls() {
  const el = $('call'); el.classList.remove('hidectl'); clearTimeout(ctlT);
  if (cur && el.classList.contains('rv')) ctlT = setTimeout(() => el.classList.add('hidectl'), 4000);
}
$('call').addEventListener('click', e => {
  if (pipMoved) { pipMoved = false; return; }
  if (e.target.closest('.controls')) { pokeControls(); return; }
  const el = $('call'); if (!el.classList.contains('rv')) return;
  const now = Date.now();
  if (now - lastTap < 300) { clearTimeout(tapT); lastTap = 0; el.classList.toggle('swap'); Sfx.play('swoosh'); UI.haptic(12); }
  else {
    lastTap = now;
    tapT = setTimeout(() => { if (el.classList.contains('hidectl')) pokeControls(); else { clearTimeout(ctlT); el.classList.add('hidectl'); } }, 300);
  }
});
const smallVideo = () => $('call').classList.contains('swap') && $('call').classList.contains('rv') ? $('remoteVideo') : $('localVideo');
for (const v of [$('localVideo'), $('remoteVideo')]) {
  let ox = 0, oy = 0;
  UI.drag(v, {
    start: () => v === smallVideo() && getComputedStyle(v).display !== 'none',
    begin: () => { const r = v.getBoundingClientRect(); ox = r.left; oy = r.top; v.classList.add('dragging'); },
    move: (dx, dy) => { v.style.left = ox + dx + 'px'; v.style.top = oy + dy + 'px'; v.style.right = 'auto'; v.style.bottom = 'auto'; },
    end: () => {
      pipMoved = true; setTimeout(() => pipMoved = false, 400);
      v.classList.remove('dragging');
      const r = v.getBoundingClientRect(), m = 16;
      const left = r.left + r.width / 2 < innerWidth / 2 ? m : innerWidth - r.width - m;
      const top = r.top + r.height / 2 < innerHeight / 2 ? m + 10 : innerHeight - r.height - 150;
      v.style.left = left + 'px'; v.style.top = top + 'px';
      UI.haptic(10); Sfx.play('tap');
    },
  });
}

// ---------- الرد بالسحب لفوق ----------
function swipeBtn(btn, action) {
  UI.drag(btn, {
    axis: 'y',
    begin: () => { btn.classList.add('dragging'); },
    move: (dx, dy) => {
      const y = Math.min(0, dy);
      btn.style.transform = `translateY(${y}px) scale(${1 + Math.min(0.25, -y / 400)})`;
      if (y < -90 && !btn.dataset.armed) { btn.dataset.armed = '1'; UI.haptic(15); }
      if (y >= -90) delete btn.dataset.armed;
    },
    end: (dx, dy, v) => {
      delete btn.dataset.armed;
      if (dy < -90 || v < -0.7) { btn.style.transition = 'transform .2s'; btn.style.transform = 'translateY(-200px) scale(1.3)'; setTimeout(action, 150); }
      else { btn.classList.remove('dragging'); btn.style.transition = 'transform .35s var(--spring)'; btn.style.transform = ''; }
    },
    tap: () => action(),
  });
}
function resetSwipe() { for (const b of [$('inAccept'), $('inDecline')]) { b.classList.remove('dragging'); b.style.transition = ''; b.style.transform = ''; } }
swipeBtn($('inAccept'), acceptCall);
swipeBtn($('inDecline'), declineCall);

// ================= زر الرجوع في الأندرويد =================
window.qareebBack = () => {
  if (cur) return true;
  if (typeof Lock !== 'undefined' && Lock.isLocked()) return false;
  if (typeof Stories !== 'undefined' && Stories.isOpen()) { Stories.close(); return true; }
  if (!$('viewer').classList.contains('hidden')) { closeViewer(); return true; }
  if (UI.sheetOpen()) { UI.closeSheet(); return true; }
  if (openChat) { closeChat(); return true; }
  if (tab === 1) { setTab(0); return true; }
  return false;
};
// الإشعار انضغط في الأندرويد: نفتح الدردشة أو المكالمة
window.qareebOpen = kind => { if (kind === 'call' && cur && cur.state === 'ringing') $('incoming').classList.remove('hidden'); };
window.addEventListener('beforeunload', () => { if (cur) { if (cur.group) leaveGroupCall(); else sendCtl(cur.num, { t: 'end' }); } peer && peer.destroy(); alias && alias.destroy(); });
// boot() ينادى من index.html بعد ما تتحمل كل الملفات (الستوري والقفل)
