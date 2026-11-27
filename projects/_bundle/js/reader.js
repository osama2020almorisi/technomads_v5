// محرّك القراءة: ترقيم الصفحات، التقليب ثلاثي الأبعاد، التمييز، البحث، القراءة الصوتية
import { $, $$, esc, ic, icons, toast, modal, menu, closeMenu, clamp, n, pct, dur, uid, copyText, normalizeMap, isTashkeel, promptDialog, hasModal, closeTopModal, book3d } from './ui.js';
import { state, getBook, getContent, getAnn, saveAnn, updateBook, saveSettings, addReading, addPageTurn, markFinished, unlock, emit, DEFAULT_SETTINGS } from './data.js';
import { htmlToText } from './parsers.js';
import { exportModal, quoteCard } from './exports.js';

export const FONTS = [
  { id: 'Amiri', name: 'أميري', g: 'Amiri:ital,wght@0,400;0,700;1,400' },
  { id: 'Noto Naskh Arabic', name: 'نسخ', g: 'Noto+Naskh+Arabic:wght@400..700' },
  { id: 'Scheherazade New', name: 'شهرزاد', g: 'Scheherazade+New:wght@400;700' },
  { id: 'Lateef', name: 'لطيف', g: 'Lateef:wght@400;700' },
  { id: 'Markazi Text', name: 'مركزي', g: 'Markazi+Text:wght@400..700' },
  { id: 'Reem Kufi', name: 'ريم كوفي', g: 'Reem+Kufi:wght@400..700' },
  { id: 'Noto Kufi Arabic', name: 'كوفي', g: 'Noto+Kufi+Arabic:wght@300..700' },
  { id: 'Aref Ruqaa', name: 'رقعة', g: 'Aref+Ruqaa:wght@400;700' },
  { id: 'El Messiri', name: 'المسيري', g: 'El+Messiri:wght@400..700' },
  { id: 'Cairo', name: 'القاهرة', g: 'Cairo:wght@300..800' },
  { id: 'Tajawal', name: 'تجوال', g: 'Tajawal:wght@300;400;700' },
  { id: 'Almarai', name: 'المراعي', g: 'Almarai:wght@300;400;700' },
  { id: 'IBM Plex Sans Arabic', name: 'بلكس', g: 'IBM+Plex+Sans+Arabic:wght@300;400;600' },
  { id: 'Readex Pro', name: 'ريدكس', g: 'Readex+Pro:wght@300..700' },
  { id: 'Vazirmatn', name: 'وزير', g: 'Vazirmatn:wght@300..700' },
  { id: 'Harmattan', name: 'هرمتان', g: 'Harmattan:wght@400;700' },
  { id: 'Changa', name: 'تشانغا', g: 'Changa:wght@300..700' },
  { id: 'Mada', name: 'مدى', g: 'Mada:wght@300..700' },
  { id: 'Noto Sans Arabic', name: 'نوتو', g: 'Noto+Sans+Arabic:wght@300..700' },
  { id: 'Lalezar', name: 'لاله‌زار', g: 'Lalezar' },
  { id: 'Rakkas', name: 'ركّاس', g: 'Rakkas' },
  { id: 'Gulzar', name: 'نستعليق', g: 'Gulzar' },
  { id: 'Literata', name: 'Literata', g: 'Literata:opsz,wght@7..72,300..700' },
  { id: 'Source Serif 4', name: 'Source Serif', g: 'Source+Serif+4:opsz,wght@8..60,300..700' },
];
const loadedFonts = new Set(['Amiri', 'Readex Pro']);
export function ensureFont(id, previewOnly = false) {
  const f = FONTS.find((x) => x.id === id); if (!f) return Promise.resolve();
  const key = previewOnly ? id + ':p' : id;
  if (loadedFonts.has(id) || loadedFonts.has(key)) return document.fonts.load(`20px "${id}"`).catch(() => {});
  loadedFonts.add(key);
  const l = document.createElement('link'); l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?family=${f.g}&display=swap` + (previewOnly ? '&text=' + encodeURIComponent('أبجد هوز حطي كلمن' + f.name + 'Aa') : '');
  document.head.append(l);
  return new Promise((res) => { l.onload = () => document.fonts.load(`20px "${id}"`).then(res, res); l.onerror = res; });
}

const THEMES = [
  { id: 'paper', name: 'ورقي', bg: '#f8f4ec', ink: '#2e2a24' },
  { id: 'sepia', name: 'عاجي', bg: '#efe2c8', ink: '#4a3a28' },
  { id: 'sage', name: 'مريح', bg: '#dfe9dc', ink: '#24321f' },
  { id: 'dusk', name: 'غسق', bg: '#2a2f3a', ink: '#e4ddd0' },
  { id: 'ink', name: 'حبر', bg: '#111111', ink: '#c9c2b6' },
];
const HL = [
  { id: 'yellow', c: 'oklch(0.88 0.14 95)', name: 'أصفر' },
  { id: 'green', c: 'oklch(0.85 0.12 150)', name: 'أخضر' },
  { id: 'blue', c: 'oklch(0.82 0.08 230)', name: 'أزرق' },
  { id: 'pink', c: 'oklch(0.82 0.1 10)', name: 'وردي' },
  { id: 'underline', c: 'transparent', name: 'خط متموّج' },
];
export const HL_COLORS = HL;

let R = null; // حالة القارئ الحالية
const S = () => state.settings;

// ============================================================
export async function openReader(id, target = {}) {
  const meta = getBook(id); if (!meta) return;
  if (R) await closeReader(true);
  const el = $('#reader');
  el.hidden = false;
  el.innerHTML = `<div class="reader-loading"><div class="book-open-anim"><i></i><i></i><i></i></div></div>`;
  window.dispatchEvent(new CustomEvent('reader:open'));
  const [content, ann] = await Promise.all([getContent(id), getAnn(id)]);
  if (!content) { el.hidden = true; toast('تعذّر فتح الكتاب', 'alert-triangle'); return; }
  ann.bookmarks = ann.bookmarks || []; ann.highlights = ann.highlights || [];
  R = {
    id, meta, content, ann, el, ch: 0, page: 0, pages: 1, step: 0, dir: meta.dir || 'rtl',
    texts: [], panel: null, tts: { on: false }, auto: null, acc: 0, lastAct: Date.now(), d2o: null, o2d: null,
    busy: false, timers: [],
  };
  buildDOM();
  applySettings(false);
  await ensureFont(S().font);
  if (meta.status === 'new') updateBook(id, { status: 'reading' }, true);
  updateBook(id, { opened: Date.now() }, true);
  state.stats.sessions = (state.stats.sessions || 0) + 1;
  const ch = target.chapter ?? meta.chapter ?? 0;
  renderChapter(clamp(ch, 0, content.chapters.length - 1));
  if (target.start !== undefined) goToOffset(target.start, target.end, true);
  else if (target.anchor) goToAnchor(target.anchor);
  else if (ch === meta.chapter && meta.offset) goToOffset(meta.offset, null, false);
  else if (ch === meta.chapter && meta.ratio) goToRatio(meta.ratio);
  updateUI();
  startTracking();
  R.el.focus({ preventScroll: true });
}

export async function closeReader(silent = false) {
  if (!R) return;
  stopTTS(); stopAuto(); savePosition(true); flushTime();
  R.timers.forEach(clearInterval);
  window.removeEventListener('keydown', onKey);
  document.removeEventListener('selectionchange', onSelChange);
  R.ro && R.ro.disconnect();
  hideSelPop();
  const el = R.el;
  R = null;
  el.hidden = true; el.innerHTML = '';
  emit('books');
  if (!silent) window.dispatchEvent(new CustomEvent('reader:close'));
}
export const readerOpen = () => !!R;

// ============================================================
function buildDOM() {
  const m = R.meta;
  R.el.tabIndex = -1;
  R.el.innerHTML = `
  <header class="r-top">
    <button class="icon-btn" data-a="close" aria-label="العودة إلى المكتبة" title="رجوع (Esc)" data-testid="button-reader-close">${ic('arrow-right')}</button>
    <button class="icon-btn" data-a="toc" aria-label="الفهرس والتمييزات" title="الفهرس (C)" data-testid="button-reader-toc">${ic('list-tree')}</button>
    <div class="r-title"><strong>${esc(m.title)}</strong><span id="r-chtitle"></span></div>
    <div class="r-actions">
      <button class="icon-btn hide-sm" data-a="search" aria-label="البحث في الكتاب" title="بحث (S)" data-testid="button-reader-search">${ic('search')}</button>
      <button class="icon-btn hide-sm" data-a="tts" aria-label="القراءة الصوتية" title="استماع (V)" data-testid="button-reader-tts">${ic('headphones')}</button>
      <button class="icon-btn" data-a="appearance" aria-label="مظهر القراءة" title="المظهر (A)" data-testid="button-reader-appearance">${ic('type')}</button>
      <button class="icon-btn" data-a="bookmark" aria-label="علامة مرجعية" title="علامة (B)" aria-pressed="false" data-testid="button-reader-bookmark">${ic('bookmark')}</button>
      <button class="icon-btn" data-a="more" aria-label="المزيد" data-testid="button-reader-more">${ic('ellipsis-vertical')}</button>
    </div>
  </header>
  <div class="r-stage" id="r-stage">
    <div class="r-bm-ribbon" id="r-ribbon"></div>
    <div class="r-viewport" id="r-vp"><article class="r-flow" id="r-flow" dir="${R.dir}" lang="${esc(m.language || 'ar')}"></article></div>
    <div class="leaf-layer" id="r-leaf"></div>
    <button class="r-edge right" data-a="${R.dir === 'rtl' ? 'prev' : 'next'}" aria-label="${R.dir === 'rtl' ? 'الصفحة السابقة' : 'الصفحة التالية'}" tabindex="-1">${ic('chevron-right')}</button>
    <button class="r-edge left" data-a="${R.dir === 'rtl' ? 'next' : 'prev'}" aria-label="${R.dir === 'rtl' ? 'الصفحة التالية' : 'الصفحة السابقة'}" tabindex="-1" data-testid="button-next-page">${ic('chevron-left')}</button>
    <div class="r-pageinfo num" id="r-pageinfo"></div>
    <div class="r-ruler" id="r-ruler" hidden></div>
  </div>
  <footer class="r-bottom">
    <span class="side num" id="r-left"></span>
    <div>
      <div class="lbl-row num"><span id="r-left-sm"></span><span id="r-right-sm"></span></div>
      <div class="r-progress"><input type="range" min="0" max="1000" step="1" id="r-slider" aria-label="التقدم في الكتاب" data-testid="input-progress" /><div class="ticks" id="r-ticks"></div></div>
    </div>
    <span class="side num" id="r-right"></span>
  </footer>
  <div class="r-dim" id="r-dim"></div><div class="r-warm" id="r-warm"></div>`;
  icons(R.el);
  R.stage = $('#r-stage', R.el); R.vp = $('#r-vp', R.el); R.flow = $('#r-flow', R.el); R.leaf = $('#r-leaf', R.el);

  if (!R.el._bound) {
    R.el._bound = true;
    R.el.addEventListener('click', onClick);
    ['pointermove', 'keydown', 'touchstart'].forEach((ev) => R.el.addEventListener(ev, () => { if (R) R.lastAct = Date.now(); }, { passive: true }));
  }
  R.stage.addEventListener('pointerdown', onDown);
  R.stage.addEventListener('pointerup', onUp);
  R.stage.addEventListener('pointermove', onMoveRuler);
  R.vp.addEventListener('scroll', onScroll, { passive: true });
  R.stage.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('keydown', onKey);
  document.addEventListener('selectionchange', onSelChange);
  const slider = $('#r-slider', R.el);
  slider.addEventListener('input', () => {
    const v = slider.value / 1000; const { ch } = percentToPos(v);
    $('#r-right', R.el).textContent = pct(v); $('#r-right-sm', R.el).textContent = pct(v);
    $('#r-chtitle', R.el).textContent = R.content.chapters[ch].title;
  });
  slider.addEventListener('change', () => { const { ch, ratio } = percentToPos(slider.value / 1000); if (ch !== R.ch) renderChapter(ch); goToRatio(ratio); savePosition(); updateUI(); });
  // علامات الفصول على شريط التقدم
  const cc = R.meta.chapterChars || [], tot = cc.reduce((a, b) => a + b, 0) || 1;
  if (cc.length > 1 && cc.length <= 80) {
    let acc = 0; const ticks = [];
    for (let i = 0; i < cc.length - 1; i++) { acc += cc[i]; ticks.push(`<i style="${R.dir === 'rtl' ? 'right' : 'left'}:${(acc / tot) * 100}%"></i>`); }
    $('#r-ticks', R.el).innerHTML = ticks.join('');
  }
  let rt;
  R.ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => relayout(), 120); });
  R.ro.observe(R.stage);
}

// ============================================================
// الإعدادات
function applySettings(relay = true) {
  if (!R) return;
  const s = S(), el = R.el;
  const custom = s.rtheme === 'custom';
  el.dataset.rtheme = s.rtheme;
  el.style.setProperty('--r-font', `'${s.font}'`);
  el.style.setProperty('--r-size', s.size + 'px');
  el.style.setProperty('--r-lh', s.lh);
  el.style.setProperty('--r-ws', s.ws + 'px');
  el.style.setProperty('--r-ls', R.dir === 'ltr' ? (s.ws / 10) + 'px' : '0px');
  el.style.setProperty('--r-width', s.width + 'px');
  el.style.setProperty('--r-para', s.para + 'em');
  el.style.setProperty('--r-indent', s.indent ? '1.6em' : '0');
  el.style.setProperty('--r-weight', s.weight);
  el.style.setProperty('--r-align', s.justify ? 'justify' : 'start');
  if (custom) { el.style.setProperty('--r-bg', s.customBg); el.style.setProperty('--r-ink', s.customInk); }
  else { el.style.removeProperty('--r-bg'); el.style.removeProperty('--r-ink'); }
  el.classList.toggle('mode-paged', s.mode === 'paged');
  el.classList.toggle('mode-scroll', s.mode === 'scroll');
  el.classList.toggle('anim-slide', s.anim === 'slide');
  el.classList.toggle('dropcap', !!s.dropcap);
  $('#r-dim', el).style.opacity = (1 - s.brightness) * 0.85;
  $('#r-warm', el).style.opacity = s.warm * 0.4;
  $('#r-ruler', el).hidden = !s.ruler;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = getComputedStyle(el).getPropertyValue('--r-bg').trim() || '#f8f4ec';
  if (relay) relayout(true);
}

let tashkeelState = null;
function relayout(rerender = false) {
  if (!R) return;
  const off = currentOffset();
  if (rerender && tashkeelState !== S().hideTashkeel) { renderChapter(R.ch, true); }
  else layout();
  if (off != null) goToOffset(off, null, false, true);
  updateUI();
}

// ============================================================
// العرض
function renderChapter(i, keepAnim) {
  R.ch = i;
  const c = R.content.chapters[i];
  const last = i === R.content.chapters.length - 1;
  R.flow.innerHTML = c.html + `<div class="chapter-end">${last ? 'تمّ الكتاب' : 'نهاية الفصل'}${last ? `<br><button class="btn btn-soft btn-sm" data-a="finish" style="margin-top:10px">${ic('book-check')} إنهاء الكتاب</button>` : `<br><button class="btn btn-soft btn-sm" data-a="nextch" style="margin-top:10px">الفصل التالي ${ic('arrow-left')}</button>`}</div><span id="r-sentinel" style="display:inline-block;width:1px;height:1px"></span>`;
  icons(R.flow);
  const fp = [...R.flow.querySelectorAll('p')].find((p) => p.textContent.trim().length > 60);
  if (fp && i === 0 || fp && R.content.chapters.length < 40) fp.classList.add('first-p');
  // إخفاء التشكيل مع الحفاظ على خريطة المواضع
  tashkeelState = S().hideTashkeel;
  if (S().hideTashkeel) buildTashkeelMap(); else { R.d2o = null; R.o2d = null; }
  applyHighlights();
  hideSelPop();
  layout();
}

function textNodes(root, stopAtEnd = true) {
  const out = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (nd) => (stopAtEnd && nd.parentElement.closest('.chapter-end')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  let nd; while ((nd = w.nextNode())) out.push(nd);
  return out;
}
function buildTashkeelMap() {
  const d2o = [], o2d = [];
  let o = 0, d = 0;
  for (const t of textNodes(R.flow)) {
    const src = t.data; let outS = '';
    for (const c of src) {
      o2d[o] = d;
      if (!isTashkeel(c)) { d2o[d] = o; outS += c; d++; }
      o++;
    }
    t.data = outS;
  }
  o2d[o] = d; d2o[d] = o;
  R.d2o = d2o; R.o2d = o2d;
}
const toOrig = (d) => (R.d2o ? (R.d2o[d] ?? d) : d);
const toDisp = (o) => (R.o2d ? (R.o2d[Math.min(o, R.o2d.length - 1)] ?? o) : o);

function rangeFromOffsets(start, end) {
  const nodes = textNodes(R.flow);
  const r = document.createRange(); let pos = 0, setS = false;
  for (const t of nodes) {
    const len = t.data.length;
    if (!setS && start <= pos + len) { r.setStart(t, Math.max(0, start - pos)); setS = true; }
    if (setS && end <= pos + len) { r.setEnd(t, Math.max(0, end - pos)); return r; }
    pos += len;
  }
  if (setS && nodes.length) { const l = nodes[nodes.length - 1]; r.setEnd(l, l.data.length); return r; }
  return null;
}
function offsetOf(node, off) {
  const r = document.createRange(); r.setStart(R.flow, 0);
  try { r.setEnd(node, off); } catch { return 0; }
  // استثناء نص نهاية الفصل
  return r.toString().length;
}

function wrapRange(start, end, cls, id) {
  const nodes = textNodes(R.flow); let pos = 0; const marks = [];
  for (const t of nodes) {
    const len = t.data.length, s = pos, e = pos + len; pos = e;
    if (e <= start || s >= end) continue;
    const a = Math.max(0, start - s), b = Math.min(len, end - s);
    if (b <= a) continue;
    let node = t;
    if (a > 0) node = node.splitText(a);
    if (b - a < node.data.length) node.splitText(b - a);
    if (!node.data.trim() && node.parentElement && /^(TR|TBODY|TABLE|UL|OL)$/.test(node.parentElement.tagName)) continue;
    const m = document.createElement('mark'); m.className = cls; if (id) m.dataset.id = id;
    node.parentNode.insertBefore(m, node); m.append(node); marks.push(m);
  }
  return marks;
}
function unwrapMarks(sel) {
  R.flow.querySelectorAll(sel).forEach((m) => { const p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); m.remove(); p.normalize(); });
}
function applyHighlights() {
  for (const h of R.ann.highlights.filter((x) => x.chapter === R.ch)) {
    wrapRange(toDisp(h.start), toDisp(h.end), `hl hl-${h.color}${h.note ? ' has-note' : ''}`, h.id);
  }
}

// ============================================================
// التخطيط وترقيم الصفحات
function layout() {
  const s = S(), st = R.stage;
  if (s.mode === 'scroll') { R.flow.style.transform = ''; R.pages = 1; R.page = 0; return; }
  const sw = st.clientWidth, sh = st.clientHeight;
  const small = sw < 640;
  const padX = small ? 22 : 56, padY = small ? 22 : 36;
  const spread = s.spread === 'two' || (s.spread === 'auto' && sw >= 1180);
  const gap = spread ? 96 : padX * 2;
  let vpW = spread ? Math.min(sw - padX * 2, s.width * 2 + gap) : Math.min(sw - padX * 2, s.width);
  vpW = Math.floor(vpW);
  const vpH = Math.floor(sh - padY * 2 - 14);
  R.spread = spread;
  R.el.style.setProperty('--vp-w', vpW + 'px');
  R.el.style.setProperty('--vp-h', vpH + 'px');
  R.el.style.setProperty('--col-gap', gap + 'px');
  R.flow.style.columnCount = spread ? 2 : 1;
  R.flow.style.columnWidth = 'auto';
  R.flow.style.columnGap = gap + 'px';
  R.vp.style.marginTop = '-14px';
  R.step = vpW + gap;
  R.vpW = vpW; R.vpH = vpH;
  const prev = R.flow.style.transform; R.flow.style.transform = 'none';
  const fr = R.flow.getBoundingClientRect();
  const sen = $('#r-sentinel', R.flow).getBoundingClientRect();
  const dist = R.dir === 'rtl' ? fr.right - sen.right : sen.left - fr.left;
  R.pages = Math.max(1, Math.floor((dist + 2) / R.step) + 1);
  R.flow.style.transform = prev;
  R.page = clamp(R.page, 0, R.pages - 1);
  setTransform();
}
function setTransform() {
  if (S().mode === 'scroll') return;
  const x = R.page * R.step * (R.dir === 'rtl' ? 1 : -1);
  R.flow.style.transform = `translate3d(${x}px,0,0)`;
}
function pageOfRect(rect) {
  const prev = R.flow.style.transform; R.flow.style.transform = 'none';
  const fr = R.flow.getBoundingClientRect();
  R.flow.style.transform = prev;
  // rect محسوب مع التحويل الحالي؛ نعيده إلى إحداثيات بلا تحويل
  const shift = R.page * R.step * (R.dir === 'rtl' ? 1 : -1);
  const left = rect.left - shift, right = rect.right - shift;
  const d = R.dir === 'rtl' ? fr.right - right : left - fr.left;
  return clamp(Math.floor((d + 4) / R.step), 0, R.pages - 1);
}
function rectOfOffset(dOff) {
  const r = rangeFromOffsets(dOff, dOff + 1); if (!r) return null;
  const rects = r.getClientRects(); return rects[0] || r.getBoundingClientRect();
}

function goToPage(p) { R.page = clamp(p, 0, R.pages - 1); setTransform(); }
function goToRatio(ratio) {
  if (S().mode === 'scroll') { R.vp.scrollTop = ratio * (R.vp.scrollHeight - R.vp.clientHeight); return; }
  goToPage(Math.floor(ratio * R.pages + 0.0001));
}
function goToOffset(origStart, origEnd, flash, quiet) {
  const ds = toDisp(origStart);
  if (flash && origEnd != null) {
    unwrapMarks('mark.search-hit');
    const marks = wrapRange(ds, toDisp(origEnd), 'search-hit');
    if (S().mode === 'paged') layoutKeep();
    setTimeout(() => R && unwrapMarks('mark.search-hit'), 3200);
    if (marks[0]) { scrollToEl(marks[0]); return; }
  }
  const rect = rectOfOffset(ds); if (!rect) return;
  if (S().mode === 'scroll') {
    const vr = R.vp.getBoundingClientRect();
    R.vp.style.scrollBehavior = 'auto';
    R.vp.scrollTop += rect.top - vr.top - 30;
    R.vp.style.scrollBehavior = '';
  } else goToPage(pageOfRect(rect));
  if (!quiet) updateUI();
}
function layoutKeep() { const p = R.page; layout(); R.page = p; setTransform(); }
function scrollToEl(el) {
  if (S().mode === 'scroll') { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  else { goToPage(pageOfRect(el.getClientRects()[0] || el.getBoundingClientRect())); }
  updateUI();
}
function goToAnchor(anchor) {
  const t = anchor && R.flow.querySelector(`[id="${CSS.escape(anchor)}"],[name="${CSS.escape(anchor)}"]`);
  if (t) scrollToEl(t);
}

// الموضع الحالي (أول حرف ظاهر)
function currentOffset() {
  if (!R || !R.flow.firstChild) return null;
  const vr = R.vp.getBoundingClientRect();
  const pts = R.dir === 'rtl' ? [[vr.right - 6, vr.top + 8], [vr.right - 40, vr.top + 30], [vr.left + vr.width / 2, vr.top + 20]] : [[vr.left + 6, vr.top + 8], [vr.left + 40, vr.top + 30], [vr.left + vr.width / 2, vr.top + 20]];
  for (const [x, y] of pts) {
    let node = null, off = 0;
    if (document.caretPositionFromPoint) { const c = document.caretPositionFromPoint(x, y); if (c) { node = c.offsetNode; off = c.offset; } }
    else if (document.caretRangeFromPoint) { const c = document.caretRangeFromPoint(x, y); if (c) { node = c.startContainer; off = c.startOffset; } }
    if (node && R.flow.contains(node) && node.nodeType === 3) return toOrig(offsetOf(node, off));
  }
  // بديل: أول عنصر ضمن الصفحة
  if (S().mode === 'paged') {
    const nodes = textNodes(R.flow); let pos = 0;
    for (const t of nodes) {
      const r = document.createRange(); r.selectNodeContents(t);
      const rc = r.getClientRects()[0];
      if (rc && rc.right > vr.left && rc.left < vr.right && rc.bottom > vr.top && rc.top < vr.bottom) return toOrig(pos);
      pos += t.data.length;
    }
  }
  return R.page === 0 ? 0 : null;
}
function chapterRatio() {
  if (S().mode === 'scroll') { const m = R.vp.scrollHeight - R.vp.clientHeight; return m > 0 ? R.vp.scrollTop / m : 0; }
  return R.pages > 1 ? R.page / (R.pages - 1) : 0;
}
function bookPercent() {
  const cc = R.meta.chapterChars || [], tot = cc.reduce((a, b) => a + b, 0);
  if (!tot) return (R.ch + chapterRatio()) / R.content.chapters.length;
  let before = 0; for (let i = 0; i < R.ch; i++) before += cc[i];
  return Math.min(1, (before + chapterRatio() * (cc[R.ch] || 0)) / tot);
}
function percentToPos(v) {
  const cc = R.meta.chapterChars || [], tot = cc.reduce((a, b) => a + b, 0);
  if (!tot) { const x = v * R.content.chapters.length; const ch = Math.min(R.content.chapters.length - 1, Math.floor(x)); return { ch, ratio: x - ch }; }
  let target = v * tot, acc = 0;
  for (let i = 0; i < cc.length; i++) { if (target <= acc + cc[i] || i === cc.length - 1) return { ch: i, ratio: cc[i] ? clamp((target - acc) / cc[i], 0, 1) : 0 }; acc += cc[i]; }
  return { ch: 0, ratio: 0 };
}
function savePosition(now = false) {
  if (!R) return;
  const off = currentOffset();
  const percent = bookPercent();
  const patch = { chapter: R.ch, ratio: chapterRatio(), offset: off ?? 0, percent: Math.max(percent, R.meta.status === 'done' ? 1 : 0) };
  if (R.meta.status !== 'done') patch.percent = percent;
  updateBook(R.id, patch, true);
}

// ============================================================
function updateUI() {
  if (!R) return;
  const c = R.content.chapters[R.ch];
  const p = bookPercent();
  $('#r-chtitle', R.el).textContent = c.title;
  $('#r-slider', R.el).value = Math.round(p * 1000);
  const totalP = R.spread ? R.pages * 2 : R.pages, curP = R.spread ? R.page * 2 + 1 : R.page + 1;
  const pageTxt = S().mode === 'paged' ? `صفحة ${n(curP)}${R.spread && curP + 1 <= totalP ? '–' + n(curP + 1) : ''} من ${n(totalP)}` : `الفصل ${n(R.ch + 1)} من ${n(R.content.chapters.length)}`;
  const chChars = R.meta.chapterChars?.[R.ch] || 0;
  const leftSec = (chChars * (1 - chapterRatio())) / 5.2 / (S().wpm || 180) * 60;
  const remain = leftSec > 30 ? ` · ≈ ${dur(leftSec, true)} متبقية للفصل` : '';
  $('#r-left', R.el).textContent = pageTxt + remain;
  $('#r-right', R.el).textContent = pct(p);
  $('#r-left-sm', R.el).textContent = pageTxt;
  $('#r-right-sm', R.el).textContent = pct(p) + remain.replace(' · ', ' · ');
  $('#r-pageinfo', R.el).textContent = S().mode === 'paged' ? `${n(curP)} / ${n(totalP)}` : '';
  const bm = currentBookmark();
  const b = $('[data-a=bookmark]', R.el);
  b.setAttribute('aria-pressed', !!bm);
  $('#r-ribbon', R.el).classList.toggle('on', !!bm);
}

function currentBookmark() {
  if (!R) return null;
  const list = R.ann.bookmarks.filter((b) => b.chapter === R.ch);
  if (!list.length) return null;
  if (S().mode === 'scroll') {
    const vr = R.vp.getBoundingClientRect();
    return list.find((b) => { const r = rectOfOffset(toDisp(b.offset)); return r && r.top >= vr.top - 4 && r.top < vr.bottom; }) || null;
  }
  return list.find((b) => { const r = rectOfOffset(toDisp(b.offset)); return r && pageOfRect(r) === R.page; }) || null;
}

// ============================================================
// التقليب
function sound() {
  if (!S().sound) return;
  try {
    const ac = sound.ac || (sound.ac = new (window.AudioContext || window.webkitAudioContext)());
    const len = ac.sampleRate * 0.28, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.2) * Math.min(1, t * 18) * 0.5; }
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.6;
    const g = ac.createGain(); g.gain.value = 0.35;
    src.connect(f).connect(g).connect(ac.destination); src.start();
  } catch {}
}

function turn(delta) {
  if (!R || R.busy) return;
  hideSelPop();
  R.lastAct = Date.now();
  if (S().mode === 'scroll') {
    const h = R.vp.clientHeight * 0.88;
    const atEnd = R.vp.scrollTop + R.vp.clientHeight >= R.vp.scrollHeight - 4;
    if (delta > 0 && atEnd) { if (R.ch < R.content.chapters.length - 1) { renderChapter(R.ch + 1); R.vp.scrollTop = 0; savePosition(); updateUI(); } return; }
    if (delta < 0 && R.vp.scrollTop <= 0) { if (R.ch > 0) { renderChapter(R.ch - 1); R.vp.style.scrollBehavior = 'auto'; R.vp.scrollTop = R.vp.scrollHeight; R.vp.style.scrollBehavior = ''; savePosition(); updateUI(); } return; }
    R.vp.scrollBy({ top: delta * h, behavior: 'smooth' });
    return;
  }
  const np = R.page + delta;
  let apply;
  if (np >= R.pages) {
    if (R.ch >= R.content.chapters.length - 1) { finishPrompt(); return; }
    apply = () => { renderChapter(R.ch + 1); goToPage(0); };
  } else if (np < 0) {
    if (R.ch <= 0) { toast('أنت في بداية الكتاب', 'info'); return; }
    apply = () => { renderChapter(R.ch - 1); goToPage(R.pages - 1); };
  } else apply = () => goToPage(np);
  flipThen(apply, delta);
  addPageTurn();
}

function flipThen(apply, delta) {
  const anim = S().anim;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (anim === 'flip' && !reduce) {
    const vr = R.vp.getBoundingClientRect(), sr = R.stage.getBoundingClientRect();
    const mk = (src, clip) => {
      const d = document.createElement('div'); d.className = 'leaf';
      Object.assign(d.style, { width: R.vpW + 'px', height: R.vpH + 'px', left: (vr.left - sr.left) + 'px', top: (vr.top - sr.top) + 'px' });
      const cl = src.cloneNode(true); cl.removeAttribute('id'); cl.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
      d.append(cl);
      if (clip) d.style.clipPath = clip;
      const sh = document.createElement('div'); sh.className = 'leaf-shade'; d.append(sh);
      R.leaf.append(d); return d;
    };
    const fwd = delta > 0, rtl = R.dir === 'rtl';
    const side = rtl === fwd ? 'left' : 'right';
    const clipOf = (sd) => (sd === 'left' ? 'inset(0 50% 0 0)' : 'inset(0 0 0 50%)');
    const other = side === 'left' ? 'right' : 'left';
    const to = side === 'left' ? 180 : -180;
    const D = R.spread ? 820 : 680;
    R.leaf.style.display = 'block';
    sound();
    let front, still = null, back = null;
    if (R.spread) {
      front = mk(R.flow, clipOf(side));
      still = mk(R.flow, clipOf(other));
      front.style.transformOrigin = 'center center';
      apply(); updateUI();
      back = mk(R.flow, clipOf(other));
      back.style.transformOrigin = 'center center';
      back.classList.add('leaf-back');
      R.leaf.append(front); // الورقة المتحركة فوق الجميع
    } else {
      front = mk(R.flow, null);
      front.style.transformOrigin = side === 'left' ? 'right center' : 'left center';
      apply(); updateUI();
    }
    const P = R.spread ? 4200 : 2600;
    const ease = 'cubic-bezier(.42,.0,.22,1)';
    const anims = [front.animate([
      { transform: `perspective(${P}px) rotateY(0deg)` },
      { transform: `perspective(${P}px) rotateY(${to}deg)` },
    ], { duration: D, easing: ease, fill: 'forwards' })];
    front.querySelector('.leaf-shade').animate([
      { background: `linear-gradient(${side === 'left' ? 90 : 270}deg, rgba(0,0,0,.0), rgba(0,0,0,0))` },
      { background: `linear-gradient(${side === 'left' ? 90 : 270}deg, rgba(0,0,0,.32), rgba(255,255,255,.06) 60%, rgba(0,0,0,.04))` },
    ], { duration: D / 2, easing: ease, fill: 'forwards' });
    if (back) {
      anims.push(back.animate([
        { transform: `perspective(${P}px) rotateY(${-to}deg)` },
        { transform: `perspective(${P}px) rotateY(0deg)` },
      ], { duration: D, easing: ease, fill: 'forwards' }));
      back.querySelector('.leaf-shade').animate([
        { background: `linear-gradient(${side === 'left' ? 270 : 90}deg, rgba(0,0,0,.3), rgba(0,0,0,.05))` },
        { background: 'linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0))' },
      ], { duration: D, easing: ease, fill: 'forwards' });
      // تبقى الصفحة القديمة حتى تغطيها الورقة
      setTimeout(() => still && still.remove(), D * 0.5);
    }
    R.busy = true;
    let fin = false;
    const done = () => { if (fin) return; fin = true; R.leaf.replaceChildren(); R.leaf.style.display = ''; if (R) R.busy = false; };
    anims[0].onfinish = done; setTimeout(done, D + 250);
  } else if (anim === 'fade' && !reduce) {
    R.vp.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140 }).onfinish = () => { apply(); updateUI(); R.vp.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); };
  } else { apply(); updateUI(); }
  clearTimeout(R.saveT); R.saveT = setTimeout(() => savePosition(), 400);
}

function finishPrompt() {
  if (R.meta.status === 'done') { toast('وصلت إلى نهاية الكتاب', 'book-check'); return; }
  finishBook();
}
async function finishBook() {
  markFinished(R.id); R.meta.status = 'done';
  const hl = R.ann.highlights.length;
  const { el, close } = modal({
    title: 'أتممت الكتاب',
    body: `<div style="text-align:center;position:relative">
      <canvas id="confetti" style="position:absolute;inset:-20px;width:calc(100% + 40px);height:300px;pointer-events:none"></canvas>
      <div class="detail-stage" style="padding:8px 0 0"><div class="book3d-wrap" style="width:120px">${book3d(R.meta)}</div></div>
      <h3 style="font-family:var(--font-display);font-size:var(--text-xl);margin:18px 0 6px">«${esc(R.meta.title)}»</h3>
      <p class="muted" style="margin:0 0 18px">قرأته في ${dur(R.meta.time || 0)} وميّزت ${n(hl)} مقطعاً.</p>
      <p style="margin:0 0 8px;font-size:var(--text-sm)">كيف تقيّم الكتاب؟</p>
      <div class="stars" style="justify-content:center" id="fin-stars">${[1, 2, 3, 4, 5].map((i) => `<button data-r="${i}" aria-label="${i} من 5" class="${i <= (R.meta.rating || 0) ? 'on' : ''}">${ic('star')}</button>`).join('')}</div>
    </div>`,
    foot: `<button class="btn btn-ghost" data-close>متابعة</button><button class="btn btn-primary" data-x="lib">العودة إلى المكتبة</button>`,
  });
  icons(el);
  confetti(el.querySelector('#confetti'));
  el.querySelector('#fin-stars').addEventListener('click', (e) => {
    const b = e.target.closest('[data-r]'); if (!b) return; const r = +b.dataset.r;
    updateBook(R.meta.id, { rating: r }); el.querySelectorAll('#fin-stars button').forEach((x) => x.classList.toggle('on', +x.dataset.r <= r));
  });
  el.querySelector('[data-x=lib]').addEventListener('click', () => { close(); closeReader(); });
}
function confetti(cv) {
  if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const g = cv.getContext('2d'); const W = cv.width = cv.offsetWidth * 2, H = cv.height = cv.offsetHeight * 2;
  const cols = ['#c8693f', '#e3a868', '#5a8a7a', '#f2d7a8', '#2e3446'];
  const ps = Array.from({ length: 120 }, () => ({ x: W / 2, y: H * 0.45, vx: (Math.random() - 0.5) * 22, vy: -Math.random() * 22 - 6, r: Math.random() * 6 + 4, c: cols[(Math.random() * cols.length) | 0], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4 }));
  let f = 0; (function step() {
    g.clearRect(0, 0, W, H);
    ps.forEach((p) => { p.vy += 0.6; p.x += p.vx; p.y += p.vy; p.a += p.va; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); g.restore(); });
    if (++f < 160) requestAnimationFrame(step); else g.clearRect(0, 0, W, H);
  })();
}

// ============================================================
// الأحداث
let down = null;
function onDown(e) { down = { x: e.clientX, y: e.clientY, t: Date.now(), type: e.pointerType }; R.lastAct = Date.now(); }
function onUp(e) {
  if (!down || !R) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y, dt = Date.now() - down.t;
  const d0 = down; down = null;
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed && sel.toString().trim()) return;
  if (S().mode === 'paged' && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 800) {
    R.swiped = true; setTimeout(() => R && (R.swiped = false), 50);
    const fwd = R.dir === 'rtl' ? dx > 0 : dx < 0;
    turn(fwd ? 1 : -1);
  }
}
function onClick(e) {
  if (!R) return;
  const a = e.target.closest('[data-a]');
  if (a) { e.preventDefault(); action(a.dataset.a, a); return; }
  if (e.target.closest('.r-panel, .sel-pop, .tts-bar, .foot-pop, header, footer')) return;
  const mark = e.target.closest('mark.hl');
  if (mark) { showHlPop(mark); return; }
  const link = e.target.closest('[data-goto]');
  if (link) { followLink(link); return; }
  if (e.target.closest('a[href]')) return;
  if (!e.target.closest('#r-stage')) return;
  if (R.swiped) return;
  const sel = window.getSelection(); if (sel && !sel.isCollapsed && sel.toString().trim()) return;
  if (closePanel()) return;
  if ($('.foot-pop')) { $('.foot-pop').remove(); return; }
  const sr = R.stage.getBoundingClientRect();
  const x = (e.clientX - sr.left) / sr.width;
  if (S().mode === 'paged' && (x < 0.28 || x > 0.72)) {
    const leftSide = x < 0.28;
    turn((R.dir === 'rtl' ? leftSide : !leftSide) ? 1 : -1);
  } else R.el.classList.toggle('chrome-hidden');
}
function onWheel(e) {
  if (!R || S().mode !== 'paged' || R.panel) return;
  const now = Date.now(); if (now - (R.wheelT || 0) < 450) return;
  const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : -e.deltaX;
  if (Math.abs(d) < 18) return;
  R.wheelT = now; turn(d > 0 ? 1 : -1);
}
let scrollT;
function onScroll() {
  if (!R || S().mode !== 'scroll') return;
  R.lastAct = Date.now();
  clearTimeout(scrollT); scrollT = setTimeout(() => { if (R) { savePosition(); updateUI(); } }, 250);
}
function onMoveRuler(e) {
  if (!R || !S().ruler) return;
  const r = $('#r-ruler', R.el); const sr = R.stage.getBoundingClientRect();
  r.style.top = (e.clientY - sr.top) + 'px';
}
function onKey(e) {
  if (!R) return;
  if (e.target.matches('input, textarea, select')) { if (e.key === 'Escape' && !hasModal()) { e.target.blur(); closePanel(); } return; }
  if (hasModal()) { if (e.key === 'Escape') closeTopModal(); return; }
  R.lastAct = Date.now();
  const k = e.key, rtl = R.dir === 'rtl';
  if (k === 'ArrowLeft') { e.preventDefault(); turn(rtl ? 1 : -1); }
  else if (k === 'ArrowRight') { e.preventDefault(); turn(rtl ? -1 : 1); }
  else if (k === ' ' || k === 'PageDown') { e.preventDefault(); turn(e.shiftKey ? -1 : 1); }
  else if (k === 'PageUp') { e.preventDefault(); turn(-1); }
  else if (k === 'ArrowDown' && S().mode === 'paged') { e.preventDefault(); turn(1); }
  else if (k === 'ArrowUp' && S().mode === 'paged') { e.preventDefault(); turn(-1); }
  else if (k === 'Escape') { if (closeMenu()) return; if (hideSelPop()) return; if (closePanel()) return; if (R.tts.on) { stopTTS(); return; } closeReader(); }
  else if (e.ctrlKey || e.metaKey || e.altKey) return;
  else if (/^[bBلا]$/.test(k)) action('bookmark');
  else if (/^[fFب]$/.test(k)) action('fullscreen');
  else if (/^[tTف]$/.test(k)) cycleTheme();
  else if (k === '+' || k === '=') setS({ size: clamp(S().size + 1, 14, 40) });
  else if (k === '-' || k === '_') setS({ size: clamp(S().size - 1, 14, 40) });
  else if (/^[sSس]$/.test(k)) { e.preventDefault(); action('search'); }
  else if (/^[vVر]$/.test(k)) action('tts');
  else if (/^[cCؤ]$/.test(k)) action('toc');
  else if (/^[aAش]$/.test(k)) action('appearance');
  else if (/^[hHا]$/.test(k)) R.el.classList.toggle('chrome-hidden');
}
function cycleTheme() {
  const ids = THEMES.map((t) => t.id); const i = ids.indexOf(S().rtheme);
  setS({ rtheme: ids[(i + 1) % ids.length] }, false);
  toast('سمة القراءة: ' + THEMES.find((t) => t.id === S().rtheme).name, 'palette', 1400);
}
function setS(patch, relay = true) {
  Object.assign(state.settings, patch); saveSettings();
  applySettings(relay);
  if (R && R.panel === 'appearance') syncAppearance();
}

function followLink(link) {
  const [chS, anchor] = link.dataset.goto.split('#'); const ch = +chS;
  // الحواشي: عرضها في نافذة صغيرة
  const findTarget = () => anchor && R.flow.querySelector(`[id="${CSS.escape(anchor)}"]`);
  if (ch === R.ch) {
    const t = findTarget();
    if (t && (t.closest('aside') || /note/i.test(t.getAttribute('epub:type') || '') || (t.textContent.length < 500 && t.tagName !== 'H1' && t.tagName !== 'H2' && !/^h\d/i.test(t.tagName)))) {
      return footPop(link, (t.closest('aside, li, p') || t).textContent.trim());
    }
    if (t) { scrollToEl(t); savePosition(); return; }
  }
  const html = R.content.chapters[ch]?.html || '';
  if (anchor && ch !== R.ch) {
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const t = tmp.querySelector(`[id="${CSS.escape(anchor)}"]`);
    if (t && (t.closest('aside') || /note/i.test(t.getAttribute('epub:type') || '')) && t.textContent.length < 800) return footPop(link, (t.closest('aside, li, p') || t).textContent.trim());
  }
  flipThen(() => { renderChapter(ch); goToPage(0); if (anchor) goToAnchor(anchor); }, ch > R.ch ? 1 : -1);
}
function footPop(link, text) {
  $('.foot-pop')?.remove();
  const p = document.createElement('div'); p.className = 'foot-pop'; p.textContent = text;
  document.body.append(p);
  const r = link.getBoundingClientRect();
  const top = r.bottom + 10 + p.offsetHeight > innerHeight ? r.top - p.offsetHeight - 10 : r.bottom + 10;
  p.style.top = Math.max(8, top) + 'px'; p.style.left = clamp(r.left + r.width / 2 - p.offsetWidth / 2, 8, innerWidth - p.offsetWidth - 8) + 'px';
  setTimeout(() => document.addEventListener('pointerdown', function h(e) { if (!p.contains(e.target)) { p.remove(); document.removeEventListener('pointerdown', h, true); } }, true), 0);
}

// ============================================================
// الإجراءات
async function action(a, btn) {
  switch (a) {
    case 'close': return closeReader();
    case 'next': return turn(1);
    case 'prev': return turn(-1);
    case 'nextch': if (R.ch < R.content.chapters.length - 1) { flipThen(() => { renderChapter(R.ch + 1); goToPage(0); if (S().mode === 'scroll') R.vp.scrollTop = 0; }, 1); } return;
    case 'finish': return finishBook();
    case 'toc': return togglePanel('toc');
    case 'search': return togglePanel('search');
    case 'appearance': return togglePanel('appearance');
    case 'tts': return R.tts.on ? stopTTS() : startTTS();
    case 'bookmark': return toggleBookmark();
    case 'fullscreen': {
      const on = !R.el.classList.contains('immersive');
      R.el.classList.toggle('immersive', on); R.el.classList.toggle('chrome-hidden', on);
      toast(on ? 'وضع القراءة الغامرة — انقر وسط الصفحة لإظهار الأشرطة' : 'خرجت من الوضع الغامر', on ? 'maximize' : 'minimize', 2200);
      return;
    }
    case 'more': {
      const items = [
        { id: 'search', icon: 'search', label: 'البحث في الكتاب', run: () => action('search') },
        { id: 'tts', icon: 'headphones', label: R.tts.on ? 'إيقاف القراءة الصوتية' : 'القراءة الصوتية', run: () => action('tts') },
        { id: 'auto', icon: S().mode === 'scroll' ? 'chevrons-down' : 'timer', label: R.auto ? 'إيقاف القراءة التلقائية' : (S().mode === 'scroll' ? 'تمرير تلقائي' : 'تقليب تلقائي'), run: () => (R.auto ? stopAuto() : startAuto()) },
        { id: 'focus', icon: 'eye-off', label: 'وضع التركيز (H)', run: () => R.el.classList.add('chrome-hidden') },
        { id: 'ruler', icon: 'ruler', label: S().ruler ? 'إخفاء مسطرة القراءة' : 'مسطرة القراءة', run: () => setS({ ruler: !S().ruler }, false) },
        { id: 'fullscreen', icon: 'maximize', label: 'القراءة الغامرة (F)', run: () => action('fullscreen') },
        '-',
        { id: 'info', icon: 'info', label: 'بيانات الكتاب', run: () => window.dispatchEvent(new CustomEvent('book:details', { detail: R.id })) },
        { id: 'export', icon: 'download', label: 'تصدير ومشاركة', run: () => exportModal(R.meta, { content: R.content, ann: R.ann, chapter: R.ch }) },
        { id: 'copy', icon: 'copy', label: 'نسخ نص الصفحة', run: copyPage },
        { id: 'print', icon: 'printer', label: 'طباعة الفصل', run: () => { try { window.print(); } catch { toast('الطباعة غير متاحة هنا — صدّر HTML ثم اطبعه', 'printer'); } } },
        { id: 'keys', icon: 'keyboard', label: 'اختصارات لوحة المفاتيح', run: () => window.dispatchEvent(new CustomEvent('show:shortcuts')) },
      ];
      return menu(btn, items);
    }
  }
}
function copyPage() {
  const vr = R.vp.getBoundingClientRect(); let txt = '';
  for (const el of R.flow.querySelectorAll('p, h1, h2, h3, h4, li, blockquote')) {
    const r = el.getClientRects(); if (!r.length) continue;
    if ([...r].some((x) => x.right > vr.left + 2 && x.left < vr.right - 2 && x.bottom > vr.top && x.top < vr.bottom)) txt += el.textContent.trim() + '\n\n';
  }
  copyText(txt.trim()).then((ok) => toast(ok ? 'نُسخ نص الصفحة' : 'تعذّر النسخ', ok ? 'copy' : 'alert-triangle'));
}

function toggleBookmark() {
  const bm = currentBookmark();
  if (bm) { R.ann.bookmarks = R.ann.bookmarks.filter((b) => b !== bm); toast('أُزيلت العلامة', 'bookmark-minus', 1500); }
  else {
    const off = currentOffset() ?? 0;
    const text = htmlTextAt(off, 90);
    R.ann.bookmarks.push({ id: uid(), chapter: R.ch, offset: off, percent: bookPercent(), text, created: Date.now() });
    toast('أُضيفت علامة مرجعية', 'bookmark-check', 1500);
  }
  saveAnn(R.id, R.ann); updateUI();
  if (R.panel === 'toc') renderPanel('toc');
}
function chapterText(i) {
  if (!R.texts[i]) R.texts[i] = htmlToText(R.content.chapters[i].html);
  return R.texts[i];
}
function htmlTextAt(origOff, len) { return chapterText(R.ch).slice(origOff, origOff + len).replace(/\s+/g, ' ').trim(); }

// ============================================================
// التحديد والتمييز
let selT;
function onSelChange() {
  clearTimeout(selT);
  selT = setTimeout(() => {
    if (!R) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { if (!$('.sel-pop[data-hl]')) hideSelPop(); return; }
    const r = sel.getRangeAt(0);
    if (!R.flow.contains(r.commonAncestorContainer) || !sel.toString().trim()) return;
    showSelPop(r);
  }, 280);
}
function popPosition(p, rect) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const ph = p.offsetHeight, pw = p.offsetWidth;
  let top = coarse ? rect.bottom + 14 : rect.top - ph - 12;
  if (top < 60) top = rect.bottom + 14;
  if (top + ph > innerHeight - 8) top = Math.max(60, rect.top - ph - 12);
  p.style.top = top + 'px';
  p.style.left = clamp(rect.left + rect.width / 2 - pw / 2, 8, innerWidth - pw - 8) + 'px';
}
function hideSelPop() { const p = $('.sel-pop'); if (p) { p.remove(); return true; } return false; }

function showSelPop(range) {
  hideSelPop();
  const text = range.toString().trim();
  const p = document.createElement('div'); p.className = 'sel-pop'; p.setAttribute('role', 'toolbar'); p.setAttribute('aria-label', 'أدوات التحديد');
  p.innerHTML = `<div class="row">${HL.map((h) => `<button class="hc" data-c="${h.id}" aria-label="تمييز ${h.name}" title="${h.name}" data-testid="button-hl-${h.id}"><i style="background:${h.id === 'underline' ? 'none' : h.c};${h.id === 'underline' ? 'border-style:dashed' : ''}"></i></button>`).join('')}</div>
    <div class="row">
      <button class="act" data-s="note" data-testid="button-sel-note">${ic('notebook-pen')}ملاحظة</button>
      <button class="act" data-s="copy">${ic('copy')}نسخ</button>
      <button class="act" data-s="quote">${ic('image')}بطاقة</button>
      <button class="act" data-s="speak">${ic('volume-2')}استمع</button>
      <button class="act" data-s="search">${ic('search')}بحث</button>
      <button class="act" data-s="define">${ic('book-a')}معنى</button>
      <button class="act" data-s="translate">${ic('languages')}ترجمة</button>
    </div>`;
  document.body.append(p); icons(p);
  popPosition(p, range.getBoundingClientRect());
  const ds = offsetOf(range.startContainer, range.startOffset), de = offsetOf(range.endContainer, range.endOffset);
  p.addEventListener('pointerdown', (e) => e.preventDefault());
  p.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-c]'), s = e.target.closest('[data-s]');
    if (c) { addHighlight(ds, de, text, c.dataset.c); clearSel(); hideSelPop(); return; }
    if (!s) return;
    const act = s.dataset.s; hideSelPop();
    if (act === 'note') {
      const note = await promptDialog('ملاحظة على المقطع', '«' + text.slice(0, 120) + (text.length > 120 ? '…' : '') + '»', '', true);
      if (note !== null) addHighlight(ds, de, text, 'yellow', note.trim());
    } else if (act === 'copy') { const ok = await copyText(`«${text}»\n— ${R.meta.title}`); toast(ok ? 'نُسخ النص' : 'تعذّر النسخ'); }
    else if (act === 'quote') quoteCard({ text, title: R.meta.title, author: R.meta.author, font: S().font });
    else if (act === 'speak') { const block = range.startContainer.parentElement?.closest('p,h1,h2,h3,h4,li,blockquote'); startTTS(block); }
    else if (act === 'search') { togglePanel('search', text); }
    else if (act === 'define') window.open(R.dir === 'rtl' ? `https://www.almaany.com/ar/dict/ar-ar/${encodeURIComponent(text.split(/\s+/)[0])}/` : `https://www.google.com/search?q=define+${encodeURIComponent(text)}`, '_blank', 'noopener');
    else if (act === 'translate') window.open(`https://translate.google.com/?sl=auto&tl=${R.dir === 'rtl' ? 'en' : 'ar'}&text=${encodeURIComponent(text)}&op=translate`, '_blank', 'noopener');
    clearSel();
  });
}
const clearSel = () => window.getSelection()?.removeAllRanges();

function addHighlight(ds, de, text, color, note = '') {
  if (de <= ds) return;
  const h = { id: uid(), chapter: R.ch, start: toOrig(ds), end: toOrig(de), text, color, note, created: Date.now() };
  R.ann.highlights.push(h); saveAnn(R.id, R.ann);
  wrapRange(ds, de, `hl hl-${color}${note ? ' has-note' : ''}`, h.id);
  unlock('first_highlight'); if (R.ann.highlights.length >= 10) unlock('ten_highlights'); if (note) unlock('first_note');
  toast(note ? 'حُفظت الملاحظة' : 'تم التمييز', 'highlighter', 1300);
  if (R.panel === 'toc') renderPanel('toc');
}
function showHlPop(mark) {
  hideSelPop();
  const h = R.ann.highlights.find((x) => x.id === mark.dataset.id); if (!h) return;
  const p = document.createElement('div'); p.className = 'sel-pop'; p.dataset.hl = h.id;
  p.innerHTML = `${h.note ? `<div style="font-size:13px;line-height:1.7;max-width:300px;padding:4px 6px 6px;border-bottom:1px solid oklch(1 0 0 / .12)">${esc(h.note)}</div>` : ''}
    <div class="row">${HL.map((c) => `<button class="hc" data-c="${c.id}" aria-label="${c.name}" aria-pressed="${c.id === h.color}"><i style="background:${c.id === 'underline' ? 'none' : c.c};${c.id === 'underline' ? 'border-style:dashed' : ''}"></i></button>`).join('')}</div>
    <div class="row">
      <button class="act" data-s="note">${ic('notebook-pen')}${h.note ? 'تعديل' : 'ملاحظة'}</button>
      <button class="act" data-s="copy">${ic('copy')}نسخ</button>
      <button class="act" data-s="quote">${ic('image')}بطاقة</button>
      <button class="act" data-s="del" data-testid="button-hl-delete">${ic('trash-2')}حذف</button>
    </div>`;
  document.body.append(p); icons(p);
  popPosition(p, mark.getBoundingClientRect());
  setTimeout(() => document.addEventListener('pointerdown', function out(e) { if (!p.contains(e.target)) { p.remove(); document.removeEventListener('pointerdown', out, true); } }, true), 0);
  p.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-c]'), s = e.target.closest('[data-s]');
    if (c) { h.color = c.dataset.c; R.flow.querySelectorAll(`mark[data-id="${h.id}"]`).forEach((m) => { m.className = `hl hl-${h.color}${h.note ? ' has-note' : ''}`; }); saveAnn(R.id, R.ann); p.remove(); return; }
    if (!s) return; p.remove();
    if (s.dataset.s === 'del') { R.ann.highlights = R.ann.highlights.filter((x) => x !== h); unwrapMarks(`mark[data-id="${h.id}"]`); saveAnn(R.id, R.ann); toast('حُذف التمييز', 'trash-2', 1300); }
    if (s.dataset.s === 'copy') { await copyText(`«${h.text}»\n— ${R.meta.title}`); toast('نُسخ النص'); }
    if (s.dataset.s === 'quote') quoteCard({ text: h.text, title: R.meta.title, author: R.meta.author, font: S().font });
    if (s.dataset.s === 'note') {
      const v = await promptDialog('ملاحظة', '«' + h.text.slice(0, 120) + '»', h.note || '', true);
      if (v !== null) { h.note = v.trim(); if (h.note) unlock('first_note'); R.flow.querySelectorAll(`mark[data-id="${h.id}"]`).forEach((m) => m.classList.toggle('has-note', !!h.note)); saveAnn(R.id, R.ann); }
    }
    if (R.panel === 'toc') renderPanel('toc');
  });
}

// ============================================================
// اللوحات الجانبية
function closePanel() {
  if (!R || !R.panel) return false;
  R.el.querySelector('.r-panel')?.remove(); R.el.querySelector('.r-scrim')?.remove(); R.panel = null;
  $$('[data-a=toc],[data-a=search],[data-a=appearance]', R.el).forEach((b) => b.removeAttribute('aria-pressed'));
  return true;
}
function togglePanel(name, arg) {
  if (R.panel === name && arg === undefined) { closePanel(); return; }
  closePanel();
  R.panel = name;
  const scrim = document.createElement('div'); scrim.className = 'r-scrim'; scrim.addEventListener('click', closePanel);
  const p = document.createElement('aside'); p.className = 'r-panel' + (name === 'appearance' ? ' end' : '');
  p.setAttribute('aria-label', name);
  R.el.append(scrim, p);
  $(`[data-a=${name}]`, R.el)?.setAttribute('aria-pressed', 'true');
  renderPanel(name, arg);
}
let tocTab = 'toc', hlFilter = 'all';
function renderPanel(name, arg) {
  const p = R.el.querySelector('.r-panel'); if (!p) return;
  if (name === 'toc') {
    const bms = [...R.ann.bookmarks].sort((a, b) => a.chapter - b.chapter || a.offset - b.offset);
    const hls = [...R.ann.highlights].sort((a, b) => a.chapter - b.chapter || a.start - b.start).filter((h) => hlFilter === 'all' || (hlFilter === 'notes' ? h.note : h.color === hlFilter));
    const toc = R.content.toc?.length ? R.content.toc : R.content.chapters.map((c, i) => ({ title: c.title, chapter: i, depth: 0 }));
    const cc = R.meta.chapterChars || [], tot = cc.reduce((a, b) => a + b, 0) || 1;
    const startPct = (i) => cc.slice(0, i).reduce((a, b) => a + b, 0) / tot;
    p.innerHTML = `<div class="r-panel-head"><h2>${esc(R.meta.title)}</h2><button class="icon-btn" data-p="close" aria-label="إغلاق">${ic('x')}</button></div>
      <div style="padding:0 16px 10px"><div class="seg" role="tablist">
        <button aria-pressed="${tocTab === 'toc'}" data-tab="toc">الفهرس</button>
        <button aria-pressed="${tocTab === 'bm'}" data-tab="bm">العلامات ${bms.length ? '(' + n(bms.length) + ')' : ''}</button>
        <button aria-pressed="${tocTab === 'hl'}" data-tab="hl" data-testid="tab-highlights">التمييزات ${R.ann.highlights.length ? '(' + n(R.ann.highlights.length) + ')' : ''}</button>
      </div></div>
      <div class="r-panel-body">
      ${tocTab === 'toc' ? `<ul class="toc-list">${toc.map((t, i) => `<li class="d${t.depth || 0}"><button data-ch="${t.chapter}" data-anchor="${esc(t.anchor || '')}" class="${t.chapter === R.ch && (toc.findIndex((x) => x.chapter === R.ch) === i) ? 'cur' : ''}"><span>${esc(t.title)}</span><span class="pg num">${pct(startPct(t.chapter))}</span></button></li>`).join('')}</ul>` : ''}
      ${tocTab === 'bm' ? (bms.length ? bms.map((b) => `<div class="ann-item" data-goto-ch="${b.chapter}" data-off="${b.offset}"><div class="q" style="--hl:var(--accent)">${esc(b.text || '…')}</div><div class="m"><span>${esc(R.content.chapters[b.chapter]?.title || '')} · ${pct(b.percent || 0)}</span><button class="icon-btn" data-del-bm="${b.id}" aria-label="حذف العلامة">${ic('trash-2')}</button></div></div>`).join('') : emptyPanel('bookmark', 'لا علامات بعد', 'اضغط على أيقونة العلامة أو حرف B لحفظ الصفحة الحالية.')) : ''}
      ${tocTab === 'hl' ? `<div class="chips" style="margin-bottom:12px">${[['all', 'الكل'], ['notes', 'بملاحظات'], ...HL.map((h) => [h.id, h.name])].map(([id, nm]) => `<button class="chip" data-hf="${id}" aria-pressed="${hlFilter === id}">${HL.find((h) => h.id === id && id !== 'underline') ? `<span class="dot" style="background:${HL.find((h) => h.id === id).c}"></span>` : ''}${nm}</button>`).join('')}</div>
        ${hls.length ? hls.map((h) => `<div class="ann-item" data-goto-ch="${h.chapter}" data-off="${h.start}" data-end="${h.end}"><div class="q" style="--hl:${HL.find((x) => x.id === h.color)?.c || 'var(--accent)'}">${esc(h.text.length > 260 ? h.text.slice(0, 260) + '…' : h.text)}</div>${h.note ? `<div class="nt">${ic('notebook-pen', 'style="width:14px;height:14px;display:inline;vertical-align:-2px"')} ${esc(h.note)}</div>` : ''}<div class="m"><span>${esc(R.content.chapters[h.chapter]?.title || '')}</span><span><button class="icon-btn" data-quote="${h.id}" aria-label="بطاقة اقتباس">${ic('image')}</button><button class="icon-btn" data-del-hl="${h.id}" aria-label="حذف">${ic('trash-2')}</button></span></div></div>`).join('') : emptyPanel('highlighter', 'لا تمييزات', 'حدّد أي نص لتمييزه بلون أو إضافة ملاحظة عليه.')}` : ''}
      </div>`;
    icons(p);
    p.onclick = (e) => {
      const t = e.target;
      if (t.closest('[data-p=close]')) return closePanel();
      const tab = t.closest('[data-tab]'); if (tab) { tocTab = tab.dataset.tab; return renderPanel('toc'); }
      const hf = t.closest('[data-hf]'); if (hf) { hlFilter = hf.dataset.hf; return renderPanel('toc'); }
      const dbm = t.closest('[data-del-bm]'); if (dbm) { R.ann.bookmarks = R.ann.bookmarks.filter((b) => b.id !== dbm.dataset.delBm); saveAnn(R.id, R.ann); updateUI(); return renderPanel('toc'); }
      const dhl = t.closest('[data-del-hl]'); if (dhl) { R.ann.highlights = R.ann.highlights.filter((b) => b.id !== dhl.dataset.delHl); unwrapMarks(`mark[data-id="${dhl.dataset.delHl}"]`); saveAnn(R.id, R.ann); return renderPanel('toc'); }
      const q = t.closest('[data-quote]'); if (q) { const h = R.ann.highlights.find((x) => x.id === q.dataset.quote); return quoteCard({ text: h.text, title: R.meta.title, author: R.meta.author, font: S().font }); }
      const chb = t.closest('[data-ch]');
      if (chb) { const ch = +chb.dataset.ch, anc = chb.dataset.anchor; closePanel(); flipThen(() => { if (ch !== R.ch || true) renderChapter(ch); goToPage(0); if (S().mode === 'scroll') R.vp.scrollTop = 0; if (anc) goToAnchor(anc); }, ch >= R.ch ? 1 : -1); return; }
      const it = t.closest('[data-goto-ch]');
      if (it) { const ch = +it.dataset.gotoCh; closePanel(); if (ch !== R.ch) renderChapter(ch); goToOffset(+it.dataset.off, it.dataset.end ? +it.dataset.end : null, !!it.dataset.end); savePosition(); updateUI(); }
    };
  }
  if (name === 'search') {
    p.innerHTML = `<div class="r-panel-head"><h2>البحث في الكتاب</h2><button class="icon-btn" data-p="close" aria-label="إغلاق">${ic('x')}</button></div>
      <div class="r-panel-body">
        <form id="r-sform" class="search-box" role="search">${ic('search')}<input class="input" id="r-sq" type="search" placeholder="ابحث عن كلمة أو عبارة…" autocomplete="off" data-testid="input-book-search" value="${esc(arg || '')}" /></form>
        <p class="muted" style="font-size:12px;margin:8px 2px 0">البحث يتجاهل التشكيل والهمزات ويوحّد التاء المربوطة والياء.</p>
        <div class="search-res" id="r-sres"></div>
      </div>`;
    icons(p);
    const inp = $('#r-sq', p);
    let t; const run = () => doSearch(inp.value);
    inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 280); });
    $('#r-sform', p).addEventListener('submit', (e) => { e.preventDefault(); run(); });
    setTimeout(() => inp.focus(), 50);
    if (arg) run();
    p.onclick = (e) => {
      if (e.target.closest('[data-p=close]')) return closePanel();
      const b = e.target.closest('[data-sch]'); if (!b) return;
      const ch = +b.dataset.sch; if (window.innerWidth < 860) closePanel();
      if (ch !== R.ch) renderChapter(ch);
      goToOffset(+b.dataset.s, +b.dataset.e, true); savePosition(); updateUI();
    };
  }
  if (name === 'appearance') { renderAppearance(p); }
}
const emptyPanel = (icon, t, d) => `<div style="text-align:center;padding:40px 10px;color:var(--r-ink-2)">${ic(icon, 'style="width:32px;height:32px;margin:0 auto 10px;opacity:.6"')}<strong style="display:block;color:var(--r-ink);margin-bottom:4px">${t}</strong><span style="font-size:13px">${d}</span></div>`;

async function doSearch(q) {
  const box = $('#r-sres', R.el); if (!box) return;
  q = q.trim(); if (q.length < 2) { box.innerHTML = ''; return; }
  const nq = normalizeMap(q).text;
  box.innerHTML = `<div class="row" style="display:flex;gap:10px;align-items:center;font-size:13px;color:var(--r-ink-2)"><span class="spinner"></span> جارٍ البحث…</div>`;
  const res = []; const LIMIT = 300;
  for (let i = 0; i < R.content.chapters.length && res.length < LIMIT; i++) {
    const text = chapterText(i); const nm = R.nmaps?.[i] || ((R.nmaps = R.nmaps || [])[i] = normalizeMap(text));
    let from = 0, idx;
    while ((idx = nm.text.indexOf(nq, from)) !== -1 && res.length < LIMIT) {
      const s = nm.map[idx], e = nm.map[idx + nq.length - 1] + 1;
      res.push({ ch: i, s, e, text });
      from = idx + nq.length;
    }
    if (i % 8 === 7) await new Promise((r) => setTimeout(r));
  }
  if (!res.length) { box.innerHTML = emptyPanel('search-x', 'لا نتائج', 'جرّب كلمة أخرى أو جزءاً من الكلمة.'); icons(box); return; }
  box.innerHTML = `<div style="font-size:12px;color:var(--r-ink-2)">${n(res.length)}${res.length >= LIMIT ? '+' : ''} نتيجة</div>` + res.slice(0, 200).map((r) => {
    const a = Math.max(0, r.s - 50), b = Math.min(r.text.length, r.e + 60);
    return `<button data-sch="${r.ch}" data-s="${r.s}" data-e="${r.e}"><span class="ch">${esc(R.content.chapters[r.ch].title)}</span>${a > 0 ? '…' : ''}${esc(r.text.slice(a, r.s))}<mark>${esc(r.text.slice(r.s, r.e))}</mark>${esc(r.text.slice(r.e, b))}${b < r.text.length ? '…' : ''}</button>`;
  }).join('');
}

// لوحة المظهر
function renderAppearance(p) {
  const s = S();
  p.innerHTML = `<div class="r-panel-head"><h2>مظهر القراءة</h2><span><button class="icon-btn" data-p="reset" aria-label="استعادة الافتراضي" title="استعادة الافتراضي">${ic('rotate-ccw')}</button><button class="icon-btn" data-p="close" aria-label="إغلاق">${ic('x')}</button></span></div>
  <div class="r-panel-body">
    <div class="p-sec"><div class="lbl">السمة</div><div class="theme-row">${THEMES.map((t) => `<button class="theme-opt" data-theme="${t.id}" style="background:${t.bg};color:${t.ink}" aria-pressed="${s.rtheme === t.id}" aria-label="${t.name}" title="${t.name}">أ</button>`).join('')}<button class="theme-opt" data-theme="custom" style="background:conic-gradient(from 90deg,#f6efe1,#c8693f,#2e3446,#5a8a7a,#f6efe1);color:#fff" aria-pressed="${s.rtheme === 'custom'}" aria-label="مخصص" title="مخصص">${ic('pipette')}</button></div>
      ${s.rtheme === 'custom' ? `<div class="color-pick" style="margin-top:12px"><label>الخلفية <input type="color" data-k="customBg" value="${s.customBg}"></label><label>النص <input type="color" data-k="customInk" value="${s.customInk}"></label></div>` : ''}
    </div>
    <div class="p-sec"><div class="lbl">نوع الخط <b>${esc(FONTS.find((f) => f.id === s.font)?.name || s.font)}</b></div><div class="font-grid">${FONTS.map((f) => `<button class="font-opt" data-font="${esc(f.id)}" aria-pressed="${s.font === f.id}" style="font-family:'${f.id}'"><span class="s">${R.dir === 'ltr' && /Literata|Source/.test(f.id) ? 'Aa Bb' : 'أبجد هوز'}</span><span class="n">${esc(f.name)}</span></button>`).join('')}</div></div>
    <div class="p-sec"><div class="lbl">حجم الخط <b class="num">${n(s.size)}</b></div><div class="stepper"><button class="icon-btn" data-step="size:-1" aria-label="تصغير">${ic('a-arrow-down')}</button><input type="range" class="range" min="14" max="40" step="1" data-k="size" value="${s.size}" aria-label="حجم الخط"><button class="icon-btn" data-step="size:1" aria-label="تكبير">${ic('a-arrow-up')}</button></div></div>
    <div class="p-sec"><div class="lbl">تباعد الأسطر <b class="num">${s.lh.toLocaleString('ar-EG')}</b></div><input type="range" class="range" min="1.3" max="2.8" step="0.05" data-k="lh" value="${s.lh}" aria-label="تباعد الأسطر"></div>
    <div class="p-sec"><div class="lbl">تباعد الكلمات <b class="num">${n(s.ws)}</b></div><input type="range" class="range" min="0" max="10" step="1" data-k="ws" value="${s.ws}" aria-label="تباعد الكلمات"></div>
    <div class="p-sec"><div class="lbl">عرض الصفحة <b class="num">${n(s.width)}</b></div><input type="range" class="range" min="480" max="1100" step="20" data-k="width" value="${s.width}" aria-label="عرض الصفحة"></div>
    <div class="p-sec"><div class="lbl">المسافة بين الفقرات <b class="num">${s.para.toLocaleString('ar-EG')}</b></div><input type="range" class="range" min="0" max="2" step="0.1" data-k="para" value="${s.para}" aria-label="المسافة بين الفقرات"></div>
    <div class="p-sec"><div class="lbl">وضع القراءة</div>
      <div class="seg"><button data-set="mode:paged" aria-pressed="${s.mode === 'paged'}">صفحات</button><button data-set="mode:scroll" aria-pressed="${s.mode === 'scroll'}">تمرير متصل</button></div>
      ${s.mode === 'paged' ? `<div class="lbl" style="margin-top:14px">التقليب</div><div class="seg"><button data-set="anim:flip" aria-pressed="${s.anim === 'flip'}">ثلاثي الأبعاد</button><button data-set="anim:slide" aria-pressed="${s.anim === 'slide'}">انزلاق</button><button data-set="anim:fade" aria-pressed="${s.anim === 'fade'}">تلاشٍ</button><button data-set="anim:none" aria-pressed="${s.anim === 'none'}">بدون</button></div>
      <div class="lbl" style="margin-top:14px">عدد الصفحات</div><div class="seg"><button data-set="spread:auto" aria-pressed="${s.spread === 'auto'}">تلقائي</button><button data-set="spread:one" aria-pressed="${s.spread === 'one'}">صفحة</button><button data-set="spread:two" aria-pressed="${s.spread === 'two'}">صفحتان</button></div>` : ''}
    </div>
    <div class="p-sec">
      <div class="toggle-row"><span>ضبط الأسطر (محاذاة الطرفين)</span><label class="switch"><input type="checkbox" data-b="justify" ${s.justify ? 'checked' : ''} aria-label="ضبط الأسطر"></label></div>
      <div class="toggle-row"><span>حرف استهلالي مزخرف</span><label class="switch"><input type="checkbox" data-b="dropcap" ${s.dropcap ? 'checked' : ''} aria-label="حرف استهلالي"></label></div>
      <div class="toggle-row"><span>إزاحة أول السطر</span><label class="switch"><input type="checkbox" data-b="indent" ${s.indent ? 'checked' : ''} aria-label="إزاحة أول السطر"></label></div>
      <div class="toggle-row"><span>إخفاء التشكيل</span><label class="switch"><input type="checkbox" data-b="hideTashkeel" ${s.hideTashkeel ? 'checked' : ''} aria-label="إخفاء التشكيل" data-testid="toggle-tashkeel"></label></div>
      <div class="toggle-row"><span>خط أعرض قليلاً</span><label class="switch"><input type="checkbox" data-b="weight" ${s.weight > 400 ? 'checked' : ''} aria-label="خط أعرض"></label></div>
      <div class="toggle-row"><span>صوت تقليب الورق</span><label class="switch"><input type="checkbox" data-b="sound" ${s.sound ? 'checked' : ''} aria-label="صوت التقليب"></label></div>
      <div class="toggle-row"><span>مسطرة القراءة</span><label class="switch"><input type="checkbox" data-b="ruler" ${s.ruler ? 'checked' : ''} aria-label="مسطرة القراءة"></label></div>
    </div>
    <div class="p-sec"><div class="lbl">السطوع <b class="num">${pct(s.brightness)}</b></div><input type="range" class="range" min="0.35" max="1" step="0.05" data-k="brightness" value="${s.brightness}" aria-label="السطوع">
      <div class="lbl" style="margin-top:10px">ضوء دافئ (مريح ليلاً) <b class="num">${pct(s.warm)}</b></div><input type="range" class="range" min="0" max="1" step="0.05" data-k="warm" value="${s.warm}" aria-label="ضوء دافئ"></div>
    <div class="p-sec"><div class="lbl">القراءة التلقائية</div>
      <div class="lbl" style="margin-top:6px">تقليب كل <b class="num">${n(s.autoTurn)} ث</b></div><input type="range" class="range" min="8" max="120" step="2" data-k="autoTurn" value="${s.autoTurn}" aria-label="مدة التقليب التلقائي">
      <div class="lbl" style="margin-top:6px">سرعة التمرير <b class="num">${n(s.scrollSpeed)}</b></div><input type="range" class="range" min="10" max="160" step="5" data-k="scrollSpeed" value="${s.scrollSpeed}" aria-label="سرعة التمرير">
      <button class="btn btn-soft btn-sm" style="margin-top:10px;width:100%" data-p="auto">${R.auto ? 'إيقاف' : 'تشغيل'} القراءة التلقائية</button>
    </div>
  </div>`;
  icons(p);
  // معاينة الخطوط عند الحاجة
  FONTS.forEach((f) => ensureFont(f.id, true));
  p.onclick = async (e) => {
    const t = e.target;
    if (t.closest('[data-p=close]')) return closePanel();
    if (t.closest('[data-p=reset]')) {
      const keys = ['font', 'size', 'lh', 'ws', 'width', 'para', 'indent', 'justify', 'weight', 'rtheme', 'mode', 'spread', 'anim', 'dropcap', 'hideTashkeel', 'brightness', 'warm', 'ruler'];
      const patch = {}; keys.forEach((k) => (patch[k] = DEFAULT_SETTINGS[k])); setS(patch); renderAppearance(p); return;
    }
    if (t.closest('[data-p=auto]')) { R.auto ? stopAuto() : startAuto(); renderAppearance(p); return; }
    const th = t.closest('[data-theme]'); if (th) { setS({ rtheme: th.dataset.theme }, false); renderAppearance(p); return; }
    const fo = t.closest('[data-font]'); if (fo) { await ensureFont(fo.dataset.font); setS({ font: fo.dataset.font }); renderAppearance(p); return; }
    const st = t.closest('[data-step]'); if (st) { const [k, d] = st.dataset.step.split(':'); setS({ [k]: clamp(S()[k] + +d, 14, 40) }); renderAppearance(p); return; }
    const se = t.closest('[data-set]'); if (se) { const [k, v] = se.dataset.set.split(':'); stopAuto(); setS({ [k]: v }); renderAppearance(p); return; }
  };
  p.oninput = (e) => {
    const k = e.target.dataset.k; if (!k) return;
    const v = e.target.type === 'color' ? e.target.value : +e.target.value;
    const visual = ['brightness', 'warm', 'customBg', 'customInk', 'autoTurn', 'scrollSpeed'].includes(k);
    Object.assign(state.settings, { [k]: v }); saveSettings();
    const lbl = e.target.closest('.p-sec')?.querySelector('.lbl b');
    if (lbl && !['autoTurn', 'scrollSpeed', 'warm'].includes(k)) lbl.textContent = k === 'brightness' ? pct(v) : (Number.isInteger(v) ? n(v) : v.toLocaleString('ar-EG'));
    applySettings(false);
    if (!visual) { clearTimeout(p._t); p._t = setTimeout(() => relayout(), 160); }
  };
  p.onchange = (e) => {
    const b = e.target.dataset.b; if (!b) return;
    const v = b === 'weight' ? (e.target.checked ? 500 : 400) : e.target.checked;
    setS({ [b]: v }, !['sound', 'ruler'].includes(b));
  };
}
function syncAppearance() { const p = R.el.querySelector('.r-panel'); if (p && R.panel === 'appearance') renderAppearance(p); }

// ============================================================
// القراءة التلقائية
function startAuto() {
  stopAuto();
  if (S().mode === 'scroll') {
    let last = performance.now(), acc = 0;
    const step = (t) => {
      if (!R || !R.auto) return;
      const dt = (t - last) / 1000; last = t; acc += S().scrollSpeed * dt;
      if (acc >= 1) { const px = Math.floor(acc); acc -= px; R.vp.style.scrollBehavior = 'auto'; R.vp.scrollTop += px; R.vp.style.scrollBehavior = ''; }
      if (R.vp.scrollTop + R.vp.clientHeight >= R.vp.scrollHeight - 2) { if (R.ch < R.content.chapters.length - 1) { renderChapter(R.ch + 1); R.vp.scrollTop = 0; } else { stopAuto(); return; } }
      R.lastAct = Date.now();
      R.auto.raf = requestAnimationFrame(step);
    };
    R.auto = { raf: requestAnimationFrame(step) };
    toast('بدأ التمرير التلقائي — اضغط Esc أو القائمة للإيقاف', 'chevrons-down');
  } else {
    R.auto = { iv: setInterval(() => { if (!R) return; R.lastAct = Date.now(); turn(1); }, S().autoTurn * 1000) };
    toast(`تقليب تلقائي كل ${n(S().autoTurn)} ثانية`, 'timer');
  }
}
function stopAuto() { if (R && R.auto) { cancelAnimationFrame(R.auto.raf); clearInterval(R.auto.iv); R.auto = null; } }

// ============================================================
// القراءة الصوتية
function voicesFor(lang) {
  const all = speechSynthesis.getVoices();
  const pre = (lang || 'ar').slice(0, 2);
  const list = all.filter((v) => v.lang.toLowerCase().startsWith(pre));
  return list.length ? list : all;
}
function chunkText(t) {
  const parts = t.match(/[^.!؟?،;:\n]+[.!؟?،;:\n]*/g) || [t];
  const out = []; let buf = '';
  for (const p of parts) { if ((buf + p).length > 180 && buf) { out.push(buf); buf = p; } else buf += p; }
  if (buf.trim()) out.push(buf);
  return out.map((x) => x.trim()).filter(Boolean);
}
function ttsBlocks() { return [...R.flow.querySelectorAll('p, h1, h2, h3, h4, li, blockquote')].filter((b) => b.textContent.trim().length > 1 && !b.closest('.chapter-end') && !b.querySelector('p')); }
function firstVisibleBlock(blocks) {
  const vr = R.vp.getBoundingClientRect();
  return Math.max(0, blocks.findIndex((b) => { const r = b.getClientRects(); return [...r].some((x) => x.right > vr.left + 2 && x.left < vr.right - 2 && x.bottom > vr.top + 2 && x.top < vr.bottom); }));
}
function startTTS(fromBlock) {
  if (!('speechSynthesis' in window)) { toast('المتصفح لا يدعم القراءة الصوتية', 'volume-x'); return; }
  stopTTS(true);
  const blocks = ttsBlocks();
  R.tts = { on: true, paused: false, blocks, idx: fromBlock ? Math.max(0, blocks.indexOf(fromBlock)) : firstVisibleBlock(blocks), gen: (R.tts.gen || 0) + 1, sleepAt: R.tts.sleepAt || 0 };
  renderTTSBar();
  $('[data-a=tts]', R.el)?.setAttribute('aria-pressed', 'true');
  unlock('listener');
  speakBlock();
}
function speakBlock() {
  const T = R?.tts; if (!T || !T.on) return;
  if (T.sleepAt && Date.now() >= T.sleepAt) { stopTTS(); toast('انتهى مؤقّت النوم', 'moon'); return; }
  if (T.idx >= T.blocks.length) {
    if (T.sleepAt === -1) { stopTTS(); toast('انتهى الفصل — توقفت القراءة', 'moon'); return; }
    if (R.ch < R.content.chapters.length - 1) { renderChapter(R.ch + 1); goToPage(0); if (S().mode === 'scroll') R.vp.scrollTop = 0; updateUI(); T.blocks = ttsBlocks(); T.idx = 0; }
    else { stopTTS(); return; }
  }
  R.flow.querySelectorAll('.tts-active').forEach((x) => x.classList.remove('tts-active'));
  const el = T.blocks[T.idx]; if (!el) { stopTTS(); return; }
  el.classList.add('tts-active');
  // إبقاء الفقرة ظاهرة
  if (S().mode === 'scroll') el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  else { const p = pageOfRect(el.getClientRects()[0] || el.getBoundingClientRect()); if (p !== R.page) { goToPage(p); updateUI(); savePosition(); } }
  const chunks = chunkText(el.textContent.replace(/\s+/g, ' ').trim());
  const gen = T.gen;
  const lang = (R.meta.language || (R.dir === 'rtl' ? 'ar' : 'en'));
  const voices = voicesFor(lang);
  const voice = voices.find((v) => v.name === S().ttsVoice) || voices.find((v) => /ar|arab/i.test(v.lang) && R.dir === 'rtl') || voices[0];
  chunks.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c);
    u.lang = voice?.lang || (R.dir === 'rtl' ? 'ar-SA' : 'en-US'); if (voice) u.voice = voice;
    u.rate = S().ttsRate; u.pitch = S().ttsPitch;
    if (i === chunks.length - 1) u.onend = () => { if (R && R.tts.on && R.tts.gen === gen && !R.tts.paused) { R.tts.idx++; speakBlock(); } };
    u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled' && R && R.tts.gen === gen) { R.tts.errs = (R.tts.errs || 0) + 1; if (R.tts.errs > 2) { stopTTS(); toast('تعذّر تشغيل القراءة الصوتية — تأكد من وجود صوت عربي في جهازك', 'volume-x', 4200); return; } R.tts.idx++; setTimeout(speakBlock, 100); } };
    u.onstart = () => { if (R) R.tts.errs = 0; };
    speechSynthesis.speak(u);
  });
  R.lastAct = Date.now();
}
function stopTTS(keepBar) {
  if (!R) return;
  if (R.tts?.on || speechSynthesis?.speaking) { try { speechSynthesis.cancel(); } catch {} }
  R.tts = { on: false, gen: (R.tts?.gen || 0) + 1, sleepAt: 0 };
  R.flow?.querySelectorAll('.tts-active').forEach((x) => x.classList.remove('tts-active'));
  if (!keepBar) R.el.querySelector('.tts-bar')?.remove();
  $('[data-a=tts]', R.el)?.setAttribute('aria-pressed', 'false');
}
function renderTTSBar() {
  R.el.querySelector('.tts-bar')?.remove();
  const bar = document.createElement('div'); bar.className = 'tts-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'القراءة الصوتية');
  bar.innerHTML = `<button class="icon-btn" data-t="stop" aria-label="إيقاف" data-testid="button-tts-stop">${ic('square')}</button>
    <button class="icon-btn" data-t="prev" aria-label="الفقرة السابقة">${ic('skip-forward')}</button>
    <button class="icon-btn play" data-t="toggle" aria-label="إيقاف مؤقت" data-testid="button-tts-toggle">${ic('pause')}</button>
    <button class="icon-btn" data-t="next" aria-label="الفقرة التالية">${ic('skip-back')}</button>
    <span class="tts-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <button class="rate num" data-t="rate" aria-label="السرعة">${S().ttsRate.toLocaleString('ar-EG')}×</button>
    <button class="icon-btn" data-t="opts" aria-label="إعدادات الصوت">${ic('settings-2')}</button>`;
  R.el.append(bar); icons(bar);
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]'); if (!b || !R) return; const T = R.tts;
    const t = b.dataset.t;
    if (t === 'stop') return stopTTS();
    if (t === 'toggle') {
      if (T.paused) { T.paused = false; speechSynthesis.cancel(); T.gen++; speakBlock(); b.innerHTML = ic('pause'); bar.classList.remove('paused'); }
      else { T.paused = true; T.gen++; speechSynthesis.cancel(); b.innerHTML = ic('play'); bar.classList.add('paused'); }
      icons(b); return;
    }
    if (t === 'next' || t === 'prev') { T.gen++; speechSynthesis.cancel(); T.idx = clamp(T.idx + (t === 'next' ? 1 : -1), 0, T.blocks.length); T.paused = false; bar.classList.remove('paused'); speakBlock(); return; }
    if (t === 'rate') {
      const rates = [0.75, 1, 1.25, 1.5, 1.75, 2]; const i = rates.indexOf(S().ttsRate);
      state.settings.ttsRate = rates[(i + 1) % rates.length]; saveSettings(); b.textContent = S().ttsRate.toLocaleString('ar-EG') + '×';
      if (!T.paused) { T.gen++; speechSynthesis.cancel(); speakBlock(); }
      return;
    }
    if (t === 'opts') return ttsOptions();
  });
}
function ttsOptions() {
  const lang = (R.meta.language || (R.dir === 'rtl' ? 'ar' : 'en'));
  const vs = voicesFor(lang);
  const { el, close } = modal({
    title: 'إعدادات القراءة الصوتية',
    body: `<div style="display:grid;gap:16px">
      <div class="field"><label for="tv">الصوت</label><select class="select" id="tv">${vs.length ? vs.map((v) => `<option value="${esc(v.name)}" ${v.name === S().ttsVoice ? 'selected' : ''}>${esc(v.name)} — ${esc(v.lang)}</option>`).join('') : '<option>لا توجد أصوات متاحة في هذا المتصفح</option>'}</select></div>
      <div class="field"><label for="tr">السرعة: <span id="trv">${S().ttsRate}</span>×</label><input type="range" class="range" id="tr" min="0.5" max="2.5" step="0.05" value="${S().ttsRate}"></div>
      <div class="field"><label for="tp">طبقة الصوت: <span id="tpv">${S().ttsPitch}</span></label><input type="range" class="range" id="tp" min="0.5" max="1.6" step="0.05" value="${S().ttsPitch}"></div>
      <div class="field"><span class="field-label">مؤقّت النوم</span><div class="seg" id="tsl"><button data-m="0" aria-pressed="${!R.tts.sleepAt}">بدون</button><button data-m="10">١٠ د</button><button data-m="20">٢٠ د</button><button data-m="45">٤٥ د</button><button data-m="-1" aria-pressed="${R.tts.sleepAt === -1}">نهاية الفصل</button></div></div>
      <p class="muted" style="font-size:12px;margin:0">تعتمد جودة الأصوات العربية على نظام جهازك. على أندرويد وiOS تتوفر أصوات عربية عادةً من إعدادات النظام.</p></div>`,
    foot: `<button class="btn btn-primary" data-close>تم</button>`,
  });
  el.querySelector('#tv').onchange = (e) => { state.settings.ttsVoice = e.target.value; saveSettings(); restartTTS(); };
  el.querySelector('#tr').oninput = (e) => { state.settings.ttsRate = +e.target.value; el.querySelector('#trv').textContent = e.target.value; saveSettings(); const rb = R.el.querySelector('.tts-bar .rate'); if (rb) rb.textContent = S().ttsRate.toLocaleString('ar-EG') + '×'; };
  el.querySelector('#tr').onchange = restartTTS;
  el.querySelector('#tp').oninput = (e) => { state.settings.ttsPitch = +e.target.value; el.querySelector('#tpv').textContent = e.target.value; saveSettings(); };
  el.querySelector('#tp').onchange = restartTTS;
  el.querySelector('#tsl').onclick = (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return; const m = +b.dataset.m;
    R.tts.sleepAt = m > 0 ? Date.now() + m * 60000 : m;
    el.querySelectorAll('#tsl button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    toast(m > 0 ? `ستتوقف القراءة بعد ${n(m)} دقيقة` : m === -1 ? 'ستتوقف القراءة بنهاية الفصل' : 'أُلغي المؤقّت', 'moon', 1600);
  };
}
function restartTTS() { if (R?.tts.on && !R.tts.paused) { R.tts.gen++; speechSynthesis.cancel(); speakBlock(); } }

// ============================================================
// تتبع وقت القراءة
function startTracking() {
  R.timers.push(setInterval(() => {
    if (!R || document.hidden) return;
    const active = Date.now() - R.lastAct < 120000 || R.tts.on || R.auto;
    if (active) { R.acc += 5; }
    if (R.acc >= 30) flushTime();
  }, 5000));
}
function flushTime() { if (R && R.acc > 0) { addReading(R.acc, R.id); R.acc = 0; } }
