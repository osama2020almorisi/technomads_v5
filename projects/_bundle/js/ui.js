// أدوات الواجهة المشتركة
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function icons(root) {
  if (window.lucide) {
    try { window.lucide.createIcons({ attrs: { 'aria-hidden': 'true' }, nameAttr: 'data-lucide', ...(root ? { root } : {}) }); } catch { window.lucide.createIcons(); }
  }
}
export const ic = (name, extra = '') => `<i data-lucide="${name}" ${extra}></i>`;

// الأرقام والتواريخ
const nf = new Intl.NumberFormat('ar-EG');
export const n = (v) => nf.format(Math.round(v || 0));
export const pct = (v) => nf.format(Math.round((v || 0) * 100)) + '٪';
export function dur(sec, short = false) {
  sec = Math.round(sec || 0);
  if (sec < 60) return n(sec) + (short ? ' ث' : ' ثانية');
  const m = Math.floor(sec / 60), h = Math.floor(m / 60);
  if (h < 1) return n(m) + (short ? ' د' : ' دقيقة');
  const mm = m % 60;
  return n(h) + (short ? ' س' : ' ساعة') + (mm ? ' ' + n(mm) + (short ? ' د' : ' دقيقة') : '');
}
export function ago(ts) {
  if (!ts) return '—';
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'الآن';
  if (s < 3600) return 'قبل ' + n(s / 60) + ' دقيقة';
  if (s < 86400) return 'قبل ' + n(s / 3600) + ' ساعة';
  if (s < 86400 * 30) return 'قبل ' + n(s / 86400) + ' يوم';
  return new Date(ts).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
}
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const bytes = (b) => b < 1024 * 1024 ? n(b / 1024) + ' ك.ب' : (b / 1024 / 1024).toLocaleString('ar-EG', { maximumFractionDigits: 1 }) + ' م.ب';

// تطبيع النص العربي للبحث: إزالة التشكيل وتوحيد الهمزات
const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
export function normalizeMap(text) {
  let out = '';
  const map = [];
  for (let i = 0; i < text.length; i++) {
    let c = text[i];
    if (TASHKEEL.test(c)) continue;
    if ('أإآٱ'.includes(c)) c = 'ا';
    else if (c === 'ى') c = 'ي';
    else if (c === 'ة') c = 'ه';
    else if (c === 'ؤ') c = 'و';
    else if (c === 'ئ') c = 'ي';
    out += c.toLowerCase();
    map.push(i);
  }
  map.push(text.length);
  return { text: out, map };
}
export const normalize = (t) => normalizeMap(t).text;
export const stripTashkeel = (t) => t.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
export const isTashkeel = (c) => /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/.test(c);

// الإشعارات
export function toast(msg, icon = 'check', ms = 2600) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = ic(icon) + `<span>${esc(msg)}</span>`;
  $('#toasts').append(el);
  icons(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, ms);
}

// النوافذ
let modalStack = [];
export function modal({ title, body, foot = '', wide = false, onClose, testid = 'modal' }) {
  const root = $('#layer-root');
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  const m = document.createElement('div');
  m.className = 'modal' + (wide ? ' wide' : '');
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.dataset.testid = testid;
  m.innerHTML = `<div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="إغلاق">${ic('x')}</button></div>
    <div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}`;
  root.append(scrim, m);
  icons(m);
  const prevFocus = document.activeElement;
  const close = () => {
    scrim.remove(); m.remove();
    modalStack = modalStack.filter((x) => x !== close);
    onClose && onClose();
    prevFocus && prevFocus.focus && prevFocus.focus({ preventScroll: true });
  };
  scrim.addEventListener('click', close);
  m.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  modalStack.push(close);
  setTimeout(() => { const f = m.querySelector('input,textarea,select,button:not([data-close])'); f && f.focus({ preventScroll: true }); }, 60);
  return { el: m, close };
}
export function closeTopModal() { const c = modalStack[modalStack.length - 1]; if (c) { c(); return true; } return false; }
export const hasModal = () => modalStack.length > 0;

export function confirmDialog(title, text, okLabel = 'تأكيد', danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const { el, close } = modal({
      title,
      body: `<p style="margin:0;color:var(--ink-2);line-height:1.8">${esc(text)}</p>`,
      foot: `<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok data-testid="button-confirm-ok">${esc(okLabel)}</button>`,
      onClose: () => { if (!done) resolve(false); },
    });
    el.querySelector('[data-ok]').addEventListener('click', () => { done = true; resolve(true); close(); });
  });
}

export function promptDialog(title, label, value = '', multiline = false, okLabel = 'حفظ') {
  return new Promise((resolve) => {
    let done = false;
    const field = multiline
      ? `<textarea class="textarea" id="pd-in" data-testid="input-prompt">${esc(value)}</textarea>`
      : `<input class="input" id="pd-in" value="${esc(value)}" data-testid="input-prompt" />`;
    const { el, close } = modal({
      title,
      body: `<div class="field"><label for="pd-in">${esc(label)}</label>${field}</div>`,
      foot: `<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" data-ok data-testid="button-prompt-ok">${esc(okLabel)}</button>`,
      onClose: () => { if (!done) resolve(null); },
    });
    const inp = el.querySelector('#pd-in');
    const ok = () => { done = true; resolve(inp.value); close(); };
    el.querySelector('[data-ok]').addEventListener('click', ok);
    if (!multiline) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
  });
}

// القوائم المنبثقة
let openMenu = null;
export function menu(anchor, items) {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'menu';
  m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button role="menuitem" data-i="${i}" class="${it.danger ? 'danger' : ''}" data-testid="menu-${it.id || i}">${ic(it.icon)}<span>${esc(it.label)}</span></button>`).join('');
  document.body.append(m);
  icons(m);
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  let left = r.right - mw; if (left < 8) left = Math.min(r.left, innerWidth - mw - 8);
  let top = r.bottom + 6; if (top + mh > innerHeight - 8) top = Math.max(8, r.top - mh - 6);
  m.style.left = Math.max(8, left) + 'px'; m.style.top = top + 'px';
  m.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    const it = items[+b.dataset.i]; closeMenu(); it.run && it.run();
  });
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  openMenu = m;
  function outside(e) { if (!m.contains(e.target)) { closeMenu(); } }
  m._outside = outside;
}
export function closeMenu() {
  if (openMenu) { document.removeEventListener('pointerdown', openMenu._outside, true); openMenu.remove(); openMenu = null; return true; }
  return false;
}

// التنزيل
export function download(filename, content, type = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export const safeName = (s) => (s || 'كتاب').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80);

export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok;
  }
}

// الأغلفة
const PALETTES = [
  ['oklch(0.32 0.06 255)', 'oklch(0.85 0.1 70)'],
  ['oklch(0.42 0.11 35)', 'oklch(0.95 0.03 80)'],
  ['oklch(0.36 0.06 170)', 'oklch(0.92 0.05 90)'],
  ['oklch(0.26 0.02 260)', 'oklch(0.78 0.12 60)'],
  ['oklch(0.5 0.09 70)', 'oklch(0.2 0.03 60)'],
  ['oklch(0.4 0.08 20)', 'oklch(0.9 0.05 80)'],
  ['oklch(0.86 0.04 85)', 'oklch(0.3 0.06 40)'],
  ['oklch(0.33 0.05 140)', 'oklch(0.9 0.06 100)'],
];
export const COVER_PALETTES = PALETTES;
export function hashStr(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
const ORN = `<svg class="orn" viewBox="0 0 120 18" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M2 9h40M78 9h40"/><path d="M60 2l7 7-7 7-7-7z"/><circle cx="48" cy="9" r="2"/><circle cx="72" cy="9" r="2"/></svg>`;
export function coverInner(b, big = false) {
  if (b.cover) return `<img src="${b.cover}" alt="" loading="lazy" decoding="async" />`;
  const p = PALETTES[(b.coverStyle ?? hashStr(b.title)) % PALETTES.length];
  return `<div class="gen-cover${big ? ' big' : ''}" style="--c-bg:${p[0]};--c-ink:${p[1]}">${ORN}<div class="t">${esc(b.title)}</div><div><div class="a">${esc(b.author || '')}</div>${ORN}</div></div>`;
}
export function coverColor(b) { return PALETTES[(b.coverStyle ?? hashStr(b.title)) % PALETTES.length][0]; }

export function book3d(b, opts = {}) {
  const spineBg = b.cover ? `background:url(${b.cover}) right/cover` : `background:${coverColor(b)}`;
  return `<div class="book3d" style="${opts.depth ? `--depth:${opts.depth}px` : ''}">
    <div class="b-back" style="background:${coverColor(b)}"></div>
    <div class="b-top"></div>
    <div class="b-pages"></div>
    <div class="b-spine" style="${spineBg}"><span>${esc(b.title)}</span></div>
    <div class="b-front">${coverInner(b, opts.big)}</div>
  </div>`;
}

// تتبّع الإمالة ثلاثية الأبعاد للكتب
export function attachTilt(root) {
  root.addEventListener('pointermove', (e) => {
    const w = e.target.closest('.book3d-wrap'); if (!w || e.pointerType !== 'mouse') return;
    const r = w.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    const b = w.querySelector('.book3d');
    b.style.setProperty('--ry', (-26 + x * 30).toFixed(1) + 'deg');
    b.style.setProperty('--rx', (-y * 14).toFixed(1) + 'deg');
  });
  root.addEventListener('pointerout', (e) => {
    const w = e.target.closest('.book3d-wrap'); if (!w || w.contains(e.relatedTarget)) return;
    const b = w.querySelector('.book3d'); b.style.removeProperty('--ry'); b.style.removeProperty('--rx');
  });
}

export function countUp(root) {
  $$('[data-count]', root).forEach((el) => {
    const to = +el.dataset.count, fmt = el.dataset.fmt;
    const t0 = performance.now(), D = 900;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt === 'dur' ? dur(to * e, true) : n(to * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

export function emptyIll() {
  return `<svg class="ill" viewBox="0 0 160 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M80 30c-14-10-36-12-56-8v74c20-4 42-2 56 8 14-10 36-12 56-8V22c-20-4-42-2-56 8z" opacity=".9"/>
    <path d="M80 30v74" opacity=".6"/>
    <path d="M36 42c10-1 22 0 32 4M36 56c10-1 22 0 32 4M36 70c10-1 22 0 32 4M92 46c10-4 22-5 32-4M92 60c10-4 22-5 32-4" opacity=".35"/>
    <path d="M118 6c3 4 6 7.5 6 11.5a6 6 0 0 1-12 0c0-4 3-7.5 6-11.5z" fill="currentColor" stroke="none"/>
  </svg>`;
}
