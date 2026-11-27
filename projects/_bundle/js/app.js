// مِداد — نقطة الانطلاق والواجهات الرئيسية
import { $, $$, esc, ic, icons, toast, modal, confirmDialog, promptDialog, menu, closeMenu, n, pct, dur, ago, dayKey, bytes, normalize, download, book3d, coverInner, attachTilt, countUp, emptyIll, COVER_PALETTES, closeTopModal, hasModal, safeName, copyText } from './ui.js';
import { store, storeState } from './store.js';
import { state, loadAll, onChange, saveSettings, getBook, updateBook, deleteBook, addBook, addCollection, deleteCollection, renameCollection, getAnn, todaySec, totalTime, totalPages, streak, bestStreak, ACHIEVEMENTS, onUnlock, fullBackup, restoreBackup, libraryCSV, saveLibrary, emit, markFinished } from './data.js';
import { parseFile, parseBookJson, textToBook, shrinkImage } from './parsers.js';
import { openReader, readerOpen, closeReader, HL_COLORS, FONTS } from './reader.js';
import { exportModal, exportBook, quoteCard, annotationsMd } from './exports.js';

const VIEWS = [
  { id: 'home', icon: 'house', label: 'الرئيسية' },
  { id: 'library', icon: 'library-big', label: 'المكتبة' },
  { id: 'notes', icon: 'notebook-tabs', label: 'الدفتر' },
  { id: 'stats', icon: 'chart-no-axes-column', label: 'الإحصاءات' },
  { id: 'settings', icon: 'settings', label: 'الإعدادات' },
];
let current = 'home';
let hero = null;
const ui = { filter: 'all', coll: null, q: '', notesFilter: 'all', notesQ: '', notesBook: 'all', statsRange: 7 };

// ============================================================
// الإقلاع
async function boot() {
  applyTheme();
  await waitFor(() => window.lucide, 3000);
  renderNav();
  $('#view-home').innerHTML = `<div class="skeleton" style="height:min(560px,72dvh);border-radius:24px"></div>`;
  await store.ping();
  await loadAll();
  applyTheme();
  renderNav();
  show(current, true);
  bindGlobal();
  updateStorage();
  onChange(() => { if (!readerOpen()) rerender(); renderNav(); updateStorage(); });
  onUnlock((a) => setTimeout(() => toast('إنجاز جديد: ' + a.name, 'trophy', 3600), 400));
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.pathname.includes('/computer/')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}
const waitFor = (fn, ms) => new Promise((res) => { const t0 = Date.now(); (function p() { if (fn() || Date.now() - t0 > ms) res(); else setTimeout(p, 40); })(); });

function applyTheme() {
  const t = state.settings.appTheme;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const m = document.querySelector('meta[name=theme-color]'); if (m && !readerOpen()) m.content = dark ? '#1c1f26' : '#f6f1e7';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

function renderNav() {
  const counts = { library: state.books.length };
  $('#rail-nav').innerHTML = VIEWS.map((v) => `<button class="nav-btn" data-nav="${v.id}" ${v.id === current ? 'aria-current="page"' : ''} data-testid="nav-${v.id}">${ic(v.icon)}<span>${v.label}</span>${counts[v.id] ? `<span class="count num">${n(counts[v.id])}</span>` : ''}</button>`).join('');
  $('#tabbar').innerHTML = VIEWS.map((v) => `<button class="tab" data-nav="${v.id}" ${v.id === current ? 'aria-current="page"' : ''} data-testid="tab-${v.id}">${ic(v.icon)}<span>${v.label}</span></button>`).join('');
  icons($('#rail-nav')); icons($('#tabbar'));
}

function show(id, force = false) {
  if (id === current && !force) { $('#main').scrollTo({ top: 0, behavior: 'smooth' }); return; }
  current = id;
  $$('.view').forEach((v) => { v.hidden = v.dataset.view !== id; });
  $$('[data-nav]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.nav === id) || b.dataset.nav === id && b.setAttribute('aria-current', 'page'));
  $$('[data-nav]').forEach((b) => { if (b.dataset.nav === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#main').scrollTop = 0;
  if (id !== 'home' && hero) hero.pause();
  render(id);
  const v = $('#view-' + id); v.style.animation = 'none'; v.offsetHeight; v.style.animation = '';
}
function rerender() { render(current); }
function render(id) {
  ({ home: renderHome, library: renderLibrary, notes: renderNotes, stats: renderStats, settings: renderSettings })[id]();
}

// ============================================================
// الرئيسية
function continueBook() {
  const reading = state.books.filter((b) => b.opened && b.status !== 'done').sort((a, b) => b.opened - a.opened);
  return reading[0] || state.books.find((b) => b.status !== 'done') || null;
}
async function renderHome() {
  const el = $('#view-home');
  const hasBooks = state.books.length > 0;
  const cont = continueBook();
  const hasSample = state.books.some((b) => b.title === 'كليلة ودمنة');
  const goal = state.settings.goal * 60, today = todaySec(), prog = Math.min(1, today / goal);
  const st = streak();
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d; });
  const dayNames = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
  el.innerHTML = `
    ${!storeState.online ? `<div class="banner">${ic('cloud-off')}<span>تعذّر الاتصال بخادم التخزين — ستعمل مكتبتك في هذه الجلسة فقط. صدّر نسخة احتياطية من الإعدادات قبل الإغلاق.</span></div>` : ''}
    <section class="hero" aria-label="مِداد">
      <div class="hero-canvas" id="hero-canvas" title="انقر لتسريع التقليب"></div>
      <div class="hero-copy">
        <span class="eyebrow">${ic('feather', 'style="width:16px;height:16px"')} مكتبتك الخاصة، بحبرٍ لا يجف</span>
        <h1>اقرأ كأنّ الكتاب <em>بين يديك</em>.</h1>
        <p>صفحات تتقلّب بعمق ثلاثي الأبعاد، و٢٤ خطاً للقراءة، وتمييز وملاحظات، وقراءة صوتية، وبحث يتجاهل التشكيل. افتح ملفات EPUB وPDF وTXT وMarkdown من جهازك.</p>
        <div class="hero-actions">
          ${cont ? `<button class="btn btn-primary" data-open="${cont.id}" data-testid="button-hero-continue">${ic('book-open')}تابع «${esc(cont.title.length > 22 ? cont.title.slice(0, 22) + '…' : cont.title)}»</button>
                    <button class="btn btn-ghost" data-action="import" data-testid="button-hero-import">${ic('upload')}استيراد كتاب</button>`
                 : `<button class="btn btn-primary" data-action="import" data-testid="button-hero-import">${ic('upload')}استيراد كتاب</button>
                    ${!hasSample ? `<button class="btn btn-ghost" data-action="sample" data-testid="button-hero-sample">${ic('sparkles')}جرّب «كليلة ودمنة»</button>` : ''}`}
        </div>
        <div class="hero-badges"><span>${ic('shield-check')}بلا إعلانات ولا تتبّع</span><span>${ic('smartphone')}يعمل على الهاتف والحاسوب</span><span>${ic('languages')}عربي أولاً</span></div>
      </div>
    </section>

    ${hasBooks ? `
    <div class="home-grid">
      ${cont ? `<article class="card continue-card">
        <div class="book3d-wrap" style="width:120px" data-open="${cont.id}" tabindex="0" role="button" aria-label="متابعة ${esc(cont.title)}">${book3d(cont)}</div>
        <div style="min-width:0">
          <span class="eyebrow">${cont.opened ? 'تابع من حيث توقفت' : 'جاهز للقراءة'}</span>
          <h3>${esc(cont.title)}</h3>
          <div class="meta">${esc(cont.author || 'مؤلف غير معروف')}${cont.opened ? ' · ' + ago(cont.opened) : ''}</div>
          <div class="progress-line"><div class="bar"><i style="width:${(cont.percent || 0) * 100}%"></i></div><span class="num">${pct(cont.percent)}</span></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" data-open="${cont.id}" data-testid="button-continue">${ic('book-open')}متابعة القراءة</button><button class="btn btn-ghost btn-sm" data-details="${cont.id}">${ic('info')}التفاصيل</button></div>
        </div>
      </article>` : ''}
      <article class="card goal-card">
        <div class="ring" aria-label="هدف اليوم ${pct(prog)}">
          <svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="52" fill="none" stroke-width="10"/><circle class="val" cx="60" cy="60" r="52" fill="none" stroke-width="10" stroke-dasharray="${2 * Math.PI * 52}" stroke-dashoffset="${2 * Math.PI * 52}" data-ring="${prog}"/></svg>
          <div class="ring-label"><strong class="num">${n(Math.floor(today / 60))}</strong><span>من ${n(state.settings.goal)} د</span></div>
        </div>
        <div style="min-width:0">
          <h3>هدف اليوم</h3>
          <div class="muted" style="font-size:var(--text-sm)">${prog >= 1 ? 'أحسنت! حققت هدفك اليوم.' : `بقي ${dur(Math.max(0, goal - today))} لتحقيق هدفك.`}</div>
          <div class="streak">${ic('flame', 'style="width:18px;height:18px"')}<span class="num">${st ? `${n(st)} ${st === 1 ? 'يوم' : 'أيام'} متتالية` : 'ابدأ سلسلتك اليوم'}</span></div>
          <div class="week-dots">${days.map((d) => `<span class="${(state.stats.days[dayKey(d)]?.s || 0) >= 60 ? 'on' : ''} ${dayKey(d) === dayKey() ? 'today' : ''}" title="${d.toLocaleDateString('ar-EG', { weekday: 'long' })}">${dayNames[d.getDay()]}</span>`).join('')}</div>
        </div>
      </article>
      <div id="home-quote" style="grid-column:1/-1"></div>
    </div>
    <div class="kpis">
      <div class="card kpi"><div class="k">${ic('library')}الكتب</div><div class="v num" data-count="${state.books.length}">0</div></div>
      <div class="card kpi"><div class="k">${ic('book-open-check')}قيد القراءة</div><div class="v num" data-count="${state.books.filter((b) => b.status === 'reading').length}">0</div></div>
      <div class="card kpi"><div class="k">${ic('badge-check')}مكتملة</div><div class="v num" data-count="${state.books.filter((b) => b.status === 'done').length}">0</div></div>
      <div class="card kpi"><div class="k">${ic('clock')}وقت القراءة</div><div class="v num" data-count="${totalTime()}" data-fmt="dur">0</div></div>
    </div>
    <div class="section-title"><h2>أُضيفت مؤخراً</h2><button class="link-btn" data-nav="library">عرض المكتبة ${ic('arrow-left', 'style="width:16px;height:16px"')}</button></div>
    <div class="shelf" id="home-shelf">${[...state.books].sort((a, b) => b.added - a.added).slice(0, 6).map(bookItem).join('')}</div>
    ` : `
    <div class="empty" style="margin-top:24px">
      ${emptyIll()}
      <h3>ابدأ ببناء مكتبتك</h3>
      <p>اسحب ملفات الكتب وأفلتها في أي مكان، أو استورد أول كتاب. يمكنك أيضاً لصق نص وتحويله إلى كتاب.</p>
      <div class="row"><button class="btn btn-primary" data-action="import">${ic('upload')}استيراد كتاب</button><button class="btn btn-ghost" data-action="sample" data-testid="button-empty-sample">${ic('sparkles')}أضف «كليلة ودمنة»</button><button class="btn btn-ghost" data-action="paste">${ic('clipboard-paste')}كتاب من نص</button></div>
    </div>`}`;
  icons(el);
  attachTilt(el);
  countUp(el);
  requestAnimationFrame(() => el.querySelectorAll('[data-ring]').forEach((c) => { c.style.strokeDashoffset = (2 * Math.PI * 52) * (1 - +c.dataset.ring); }));
  mountHero();
  if (hasBooks) homeQuote();
}
async function homeQuote() {
  const anns = await store.getMany(state.books.map((b) => 'ann/' + b.id));
  const all = [];
  for (const b of state.books) for (const h of anns['ann/' + b.id]?.highlights || []) if (h.text.length > 20 && h.text.length < 420) all.push({ h, b });
  const box = $('#home-quote'); if (!box || !all.length) return;
  const pick = all[Math.floor((Date.now() / 864e5) % all.length)];
  box.innerHTML = `<article class="card quote-card"><span class="quote-mark" aria-hidden="true">”</span>
    <div><span class="eyebrow">${ic('quote', 'style="width:16px;height:16px"')} من تمييزاتك</span><blockquote style="margin-top:10px">${esc(pick.h.text)}</blockquote><cite>— ${esc(pick.b.title)}${pick.b.author ? '، ' + esc(pick.b.author) : ''}</cite></div>
    <div style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" data-qc>${ic('image')}بطاقة اقتباس</button><button class="btn btn-soft btn-sm" data-open="${pick.b.id}" data-ch="${pick.h.chapter}" data-s="${pick.h.start}" data-e="${pick.h.end}">${ic('book-open')}اذهب إليه</button></div></article>`;
  icons(box);
  box.querySelector('[data-qc]').onclick = () => quoteCard({ text: pick.h.text, title: pick.b.title, author: pick.b.author, font: state.settings.font });
}
async function mountHero() {
  const c = $('#hero-canvas'); if (!c) return;
  if (hero) { hero.destroy(); hero = null; }
  try {
    const { initHero } = await import('./hero3d.js');
    if (!document.body.contains(c)) return;
    hero = initHero(c, {});
    if (!hero) throw new Error('no webgl');
    if (readerOpen()) hero.pause();
  } catch {
    c.innerHTML = `<div class="hero-fallback"><div class="book3d-wrap" style="width:170px">${book3d({ title: 'مِداد', author: 'مكتبتك', coverStyle: 3 }, { depth: 34 })}</div></div>`;
  }
}

// ============================================================
// المكتبة
function bookItem(b) {
  const badge = b.status === 'done' ? `<span class="book-badge">${ic('check', 'style="width:12px;height:12px"')}مكتمل</span>` : b.status === 'reading' ? `<span class="book-badge num">${pct(b.percent)}</span>` : (Date.now() - b.added < 864e5 * 2 ? `<span class="book-badge">جديد</span>` : '');
  return `<div class="book-item" data-testid="card-book-${b.id}">
    <div class="book3d-wrap" data-open="${b.id}" tabindex="0" role="button" aria-label="افتح ${esc(b.title)}">
      ${book3d(b)}${badge}${b.fav ? `<span class="book-fav">${ic('heart')}</span>` : ''}
      <button class="book-menu" data-bmenu="${b.id}" aria-label="خيارات ${esc(b.title)}" data-testid="button-book-menu-${b.id}">${ic('ellipsis')}</button>
    </div>
    <div class="book-info"><span class="title">${esc(b.title)}</span><span class="author">${esc(b.author || '—')}</span>${b.status === 'reading' ? `<div class="bar"><i style="width:${(b.percent || 0) * 100}%"></i></div>` : ''}</div>
  </div>`;
}
function filteredBooks() {
  const q = normalize(ui.q.trim());
  let list = state.books.filter((b) => {
    if (ui.filter === 'reading' && b.status !== 'reading') return false;
    if (ui.filter === 'new' && b.status !== 'new') return false;
    if (ui.filter === 'done' && b.status !== 'done') return false;
    if (ui.filter === 'fav' && !b.fav) return false;
    if (ui.coll && !(b.collections || []).includes(ui.coll)) return false;
    if (q && !normalize(`${b.title} ${b.author} ${b.category}`).includes(q)) return false;
    return true;
  });
  const s = state.settings.sort;
  const cmp = {
    recent: (a, b) => (b.opened || b.added) - (a.opened || a.added),
    added: (a, b) => b.added - a.added,
    title: (a, b) => a.title.localeCompare(b.title, 'ar'),
    author: (a, b) => (a.author || '').localeCompare(b.author || '', 'ar'),
    progress: (a, b) => (b.percent || 0) - (a.percent || 0),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0),
  }[s] || (() => 0);
  return list.sort(cmp);
}
function renderLibrary() {
  const el = $('#view-library');
  const c = (f) => state.books.filter(f).length;
  const filters = [['all', 'الكل', state.books.length], ['reading', 'قيد القراءة', c((b) => b.status === 'reading')], ['new', 'لم تبدأ', c((b) => b.status === 'new')], ['done', 'مكتملة', c((b) => b.status === 'done')], ['fav', 'المفضلة', c((b) => b.fav)]];
  const list = filteredBooks();
  const view = state.settings.view;
  el.innerHTML = `
    <div class="page-head"><div><h1>مكتبتك</h1><p class="num">${n(state.books.length)} كتاب${state.books.length ? ' · ' + n(state.books.reduce((a, b) => a + (b.words || 0), 0)) + ' كلمة' : ''}</p></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost" data-action="paste" data-testid="button-paste-book">${ic('clipboard-paste')}<span>كتاب من نص</span></button><button class="btn btn-primary" data-action="import" data-testid="button-import">${ic('upload')}<span>استيراد</span></button></div></div>
    <div class="toolbar">
      <div class="search-box">${ic('search')}<input class="input" type="search" id="lib-q" placeholder="ابحث بالعنوان أو المؤلف أو التصنيف…" value="${esc(ui.q)}" data-testid="input-library-search" aria-label="بحث في المكتبة"></div>
      <select class="select" id="lib-sort" aria-label="الترتيب" data-testid="select-sort">
        ${[['recent', 'آخر قراءة'], ['added', 'تاريخ الإضافة'], ['title', 'العنوان'], ['author', 'المؤلف'], ['progress', 'التقدم'], ['rating', 'التقييم']].map(([v, l]) => `<option value="${v}" ${state.settings.sort === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
      <div class="seg" style="width:auto"><button data-view-mode="grid" aria-pressed="${view === 'grid'}" aria-label="عرض شبكي">${ic('layout-grid', 'style="width:18px;height:18px"')}</button><button data-view-mode="list" aria-pressed="${view === 'list'}" aria-label="عرض قائمة">${ic('list', 'style="width:18px;height:18px"')}</button></div>
    </div>
    <div class="chips" role="group" aria-label="تصفية">
      ${filters.map(([id, l, k]) => `<button class="chip" data-filter="${id}" aria-pressed="${ui.filter === id && !ui.coll}">${l}<span class="n num">${n(k)}</span></button>`).join('')}
      <span style="width:1px;background:var(--line-2);margin:4px 4px;flex:none"></span>
      ${state.collections.map((cl) => `<button class="chip" data-coll="${cl.id}" aria-pressed="${ui.coll === cl.id}"><span class="dot" style="background:${cl.color}"></span>${esc(cl.name)}<span class="n num">${n(c((b) => (b.collections || []).includes(cl.id)))}</span></button>`).join('')}
      <button class="chip" data-action="new-coll" data-testid="button-new-collection">${ic('folder-plus', 'style="width:16px;height:16px"')}مجموعة</button>
      ${ui.coll ? `<button class="chip" data-action="coll-menu" aria-label="خيارات المجموعة">${ic('ellipsis', 'style="width:16px;height:16px"')}</button>` : ''}
    </div>
    <div id="lib-list">${libList(list, view)}</div>`;
  icons(el);
  attachTilt(el);
  const q = $('#lib-q', el);
  q.addEventListener('input', () => { ui.q = q.value; $('#lib-list').innerHTML = libList(filteredBooks(), state.settings.view); icons($('#lib-list')); });
  $('#lib-sort', el).addEventListener('change', (e) => { state.settings.sort = e.target.value; saveSettings(); renderLibrary(); });
}
function libList(list, view) {
  if (!state.books.length) return `<div class="empty">${emptyIll()}<h3>مكتبتك فارغة</h3><p>استورد كتب EPUB أو PDF أو TXT، أو ابدأ بكتاب «كليلة ودمنة» من التراث العربي.</p><div class="row"><button class="btn btn-primary" data-action="import">${ic('upload')}استيراد كتاب</button><button class="btn btn-ghost" data-action="sample">${ic('sparkles')}أضف «كليلة ودمنة»</button></div></div>`;
  if (!list.length) return `<div class="empty"><h3>لا نتائج</h3><p>لا توجد كتب تطابق البحث أو التصفية الحالية.</p><div class="row"><button class="btn btn-ghost" data-action="clear-filters">مسح التصفية</button></div></div>`;
  if (view === 'list') return `<div class="list-view">${list.map((b) => `<div class="list-row" data-open="${b.id}" role="button" tabindex="0" data-testid="row-book-${b.id}">
      <div class="mini-cover">${coverInner(b)}</div>
      <div style="min-width:0"><div class="t">${esc(b.title)} ${b.fav ? ic('heart', 'style="width:14px;height:14px;display:inline;color:oklch(0.7 0.15 30);fill:currentColor;vertical-align:-2px"') : ''}</div><div class="s">${esc(b.author || '—')} · ${esc(b.format || '')}${b.category ? ' · ' + esc(b.category) : ''}</div><div class="bar" style="height:3px;margin-top:6px;max-width:240px"><i style="width:${(b.percent || 0) * 100}%"></i></div></div>
      <span class="pct num hide-sm">${b.status === 'done' ? 'مكتمل' : pct(b.percent)}</span>
      <button class="icon-btn" data-bmenu="${b.id}" aria-label="خيارات">${ic('ellipsis-vertical')}</button></div>`).join('')}</div>`;
  return `<div class="shelf">${list.map(bookItem).join('')}</div>`;
}

function bookMenu(btn, id) {
  const b = getBook(id); if (!b) return;
  menu(btn, [
    { id: 'open', icon: 'book-open', label: 'قراءة', run: () => openReader(id) },
    { id: 'details', icon: 'info', label: 'التفاصيل والتعديل', run: () => bookDetails(id) },
    { id: 'fav', icon: 'heart', label: b.fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة', run: () => { updateBook(id, { fav: !b.fav }); toast(b.fav ? 'أُضيف إلى المفضلة' : 'أُزيل من المفضلة', 'heart', 1400); } },
    { id: 'status', icon: b.status === 'done' ? 'rotate-ccw' : 'book-check', label: b.status === 'done' ? 'إعادة إلى قيد القراءة' : 'تعليم كمكتمل', run: () => { if (b.status === 'done') updateBook(id, { status: 'reading' }); else markFinished(id); } },
    { id: 'export', icon: 'download', label: 'تصدير', run: () => exportModal(b) },
    '-',
    { id: 'delete', icon: 'trash-2', label: 'حذف الكتاب', danger: true, run: () => askDelete(id) },
  ]);
}
async function askDelete(id) {
  const b = getBook(id);
  if (await confirmDialog('حذف الكتاب؟', `سيُحذف «${b.title}» مع كل تمييزاته وعلاماته نهائياً.`, 'حذف', true)) { await deleteBook(id); toast('حُذف الكتاب', 'trash-2'); }
}

function bookDetails(id) {
  const b = getBook(id); if (!b) return;
  getAnn(id).then((ann) => {
    const statusL = { new: 'لم يبدأ', reading: 'قيد القراءة', done: 'مكتمل' };
    const { el, close } = modal({
      title: 'بيانات الكتاب', wide: true, testid: 'modal-details',
      body: `<div class="detail">
        <div><div class="detail-stage"><div class="book3d-wrap" id="dt-book">${book3d(b, { big: true })}</div></div>
          <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" data-x="cover">${ic('image-up')}غلاف مخصص</button>${b.cover ? `<button class="btn btn-ghost btn-sm" data-x="rmcover">${ic('image-off')}إزالة</button>` : ''}</div>
          ${!b.cover ? `<div class="swatches" style="justify-content:center;margin-top:12px">${COVER_PALETTES.map((p, i) => `<button class="swatch" style="background:${p[0]}" data-pal="${i}" aria-pressed="${(b.coverStyle ?? -1) === i}" aria-label="لون الغلاف ${i + 1}"></button>`).join('')}</div>` : ''}
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px"><span class="eyebrow">${esc(b.format || '')} · ${statusL[b.status]}</span>
            <div class="stars" id="dt-stars" aria-label="التقييم">${[5, 4, 3, 2, 1].map((i) => `<button data-r="${i}" class="${i <= (b.rating || 0) ? 'on' : ''}" aria-label="${i} من 5">${ic('star')}</button>`).join('')}</div></div>
          <div class="mini-stats"><div><strong class="num">${pct(b.percent)}</strong><span>التقدم</span></div><div><strong class="num">${dur(b.time || 0, true)}</strong><span>وقت القراءة</span></div><div><strong class="num">${n(ann.highlights.length)}</strong><span>تمييز</span></div></div>
          <div class="form-grid">
            <div class="field full"><label for="dt-title">العنوان</label><input class="input" id="dt-title" value="${esc(b.title)}" data-testid="input-book-title"></div>
            <div class="field"><label for="dt-author">المؤلف</label><input class="input" id="dt-author" value="${esc(b.author || '')}"></div>
            <div class="field"><label for="dt-cat">التصنيف</label><input class="input" id="dt-cat" value="${esc(b.category || '')}" list="dt-cats"><datalist id="dt-cats">${[...new Set(state.books.map((x) => x.category).filter(Boolean))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
            <div class="field full"><label for="dt-desc">نبذة</label><textarea class="textarea" id="dt-desc" style="min-height:80px">${esc(b.description || '')}</textarea></div>
            <div class="field"><label for="dt-status">الحالة</label><select class="select" id="dt-status">${Object.entries(statusL).map(([k, v]) => `<option value="${k}" ${b.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
            <div class="field"><label for="dt-dir">اتجاه النص</label><select class="select" id="dt-dir"><option value="rtl" ${b.dir === 'rtl' ? 'selected' : ''}>من اليمين لليسار</option><option value="ltr" ${b.dir === 'ltr' ? 'selected' : ''}>من اليسار لليمين</option></select></div>
            <div class="field full"><span class="field-label">المجموعات</span><div class="chips" style="flex-wrap:wrap;margin:0" id="dt-colls">${state.collections.map((c) => `<button class="chip" data-c="${c.id}" aria-pressed="${(b.collections || []).includes(c.id)}"><span class="dot" style="background:${c.color}"></span>${esc(c.name)}</button>`).join('')}<button class="chip" data-x="newcoll">${ic('plus', 'style="width:14px;height:14px"')}جديدة</button></div></div>
          </div>
          <p class="muted" style="font-size:12px;margin:14px 0 0">أُضيف ${ago(b.added)} · ${n(b.words || 0)} كلمة · ${n((b.chapterChars || []).length)} فصل${b.source ? ` · <a href="${esc(b.source)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">المصدر</a>` : ''}</p>
        </div></div>`,
      foot: `<button class="btn btn-danger" data-x="del">${ic('trash-2')}حذف</button><span style="flex:1"></span><button class="btn btn-ghost" data-x="fav">${ic('heart')}${b.fav ? 'في المفضلة' : 'للمفضلة'}</button><button class="btn btn-ghost" data-x="export">${ic('download')}تصدير</button><button class="btn btn-primary" data-x="read" data-testid="button-details-read">${ic('book-open')}قراءة</button>`,
      onClose: save,
    });
    function save() {
      const patch = { title: $('#dt-title', el).value.trim() || b.title, author: $('#dt-author', el).value.trim(), category: $('#dt-cat', el).value.trim(), description: $('#dt-desc', el).value.trim(), status: $('#dt-status', el).value, dir: $('#dt-dir', el).value };
      updateBook(id, patch);
    }
    el.addEventListener('click', async (e) => {
      const t = e.target;
      const r = t.closest('[data-r]'); if (r) { const v = +r.dataset.r === b.rating ? 0 : +r.dataset.r; updateBook(id, { rating: v }, true); el.querySelectorAll('#dt-stars button').forEach((x) => x.classList.toggle('on', +x.dataset.r <= v)); return; }
      const c = t.closest('[data-c]'); if (c) { const set = new Set(b.collections || []); set.has(c.dataset.c) ? set.delete(c.dataset.c) : set.add(c.dataset.c); updateBook(id, { collections: [...set] }, true); c.setAttribute('aria-pressed', set.has(c.dataset.c)); return; }
      const pal = t.closest('[data-pal]'); if (pal) { updateBook(id, { coverStyle: +pal.dataset.pal }, true); $('#dt-book', el).innerHTML = book3d(b, { big: true }); el.querySelectorAll('[data-pal]').forEach((x) => x.setAttribute('aria-pressed', x === pal)); return; }
      const x = t.closest('[data-x]')?.dataset.x; if (!x) return;
      if (x === 'read') { save(); close(); openReader(id); }
      if (x === 'del') { close(); askDelete(id); }
      if (x === 'export') exportModal(b);
      if (x === 'fav') { updateBook(id, { fav: !b.fav }, true); t.closest('button').innerHTML = ic('heart') + (b.fav ? 'في المفضلة' : 'للمفضلة'); icons(el); }
      if (x === 'newcoll') { const nm = await promptDialog('مجموعة جديدة', 'اسم المجموعة'); if (nm?.trim()) { const cl = addCollection(nm.trim(), collColor()); updateBook(id, { collections: [...(b.collections || []), cl.id] }, true); close(); bookDetails(id); } }
      if (x === 'cover') pickCover(async (data) => { updateBook(id, { cover: data }, true); close(); bookDetails(id); });
      if (x === 'rmcover') { updateBook(id, { cover: null }, true); close(); bookDetails(id); }
    });
  });
}
function pickCover(cb) {
  const inp = $('#cover-input');
  inp.onchange = async () => { const f = inp.files[0]; inp.value = ''; if (!f) return; cb(await shrinkImage(f, 700, 0.85, true)); };
  inp.click();
}
const COLL_COLORS = ['oklch(0.55 0.135 42)', 'oklch(0.5 0.08 175)', 'oklch(0.55 0.1 250)', 'oklch(0.6 0.12 85)', 'oklch(0.5 0.12 10)', 'oklch(0.5 0.06 140)'];
const collColor = () => COLL_COLORS[state.collections.length % COLL_COLORS.length];

// ============================================================
// الاستيراد
async function handleFiles(files) {
  files = [...files]; if (!files.length) return;
  const box = document.createElement('div'); box.className = 'card import-progress'; document.body.append(box);
  let ok = 0, lastId = null;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const set = (p) => { box.innerHTML = `<div class="row"><span class="spinner"></span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</span><span class="num muted">${files.length > 1 ? n(i + 1) + '/' + n(files.length) : ''}</span></div><div class="bar" style="margin-top:10px;height:4px"><i style="width:${Math.round((p || 0) * 100)}%"></i></div>`; };
    set(0.02);
    try {
      if (f.size > 60 * 1024 * 1024) throw new Error('الملف أكبر من ٦٠ م.ب');
      if (/\.json$/i.test(f.name)) {
        const obj = JSON.parse(await f.text());
        if (obj.type === 'midad-backup') {
          const added = await restoreBackup(obj, true);
          toast(`استُعيدت النسخة الاحتياطية: ${n(added)} كتاب`, 'archive-restore'); ok += added; continue;
        }
        const parsed = parseBookJson(obj);
        const r = await addBook(parsed, obj.annotations || null);
        if (obj.meta) updateBook(r.book.id, { rating: obj.meta.rating || 0, fav: !!obj.meta.fav, chapter: obj.meta.chapter || 0, percent: obj.meta.percent || 0, offset: obj.meta.offset || 0, status: obj.meta.status || 'new', time: obj.meta.time || 0 }, true);
        r.duplicate ? toast('الكتاب موجود مسبقاً: ' + r.book.title, 'copy-check') : ok++;
        lastId = r.book.id; continue;
      }
      const parsed = await parseFile(f, set);
      set(1);
      const r = await addBook(parsed);
      if (r.duplicate) toast('الكتاب موجود مسبقاً: ' + r.book.title, 'copy-check'); else ok++;
      lastId = r.book.id;
    } catch (e) {
      console.error(e);
      toast(`تعذّر استيراد ${f.name}: ${e.message || e}`, 'alert-triangle', 5000);
    }
  }
  box.remove();
  if (ok) {
    toast(ok === 1 ? 'أُضيف الكتاب إلى مكتبتك' : `أُضيف ${n(ok)} كتب إلى مكتبتك`, 'book-plus');
    if (current === 'home' && ok === 1 && lastId) setTimeout(() => bookDetails(lastId), 300);
  }
}
function pickFiles() { const inp = $('#file-input'); inp.value = ''; inp.click(); }

async function addSample() {
  const box = document.createElement('div'); box.className = 'card import-progress'; box.innerHTML = `<div class="row"><span class="spinner"></span>جارٍ تجهيز «كليلة ودمنة»…</div>`; document.body.append(box);
  try {
    const res = await fetch('./assets/sample-kalila.json');
    const obj = await res.json();
    const parsed = parseBookJson(obj);
    parsed.meta.coverStyle = 1;
    const r = await addBook(parsed);
    box.remove();
    if (r.duplicate) { toast('الكتاب موجود في مكتبتك', 'copy-check'); return; }
    toast('أُضيف «كليلة ودمنة» — قراءة ممتعة', 'sparkles');
    setTimeout(() => openReader(r.book.id), 350);
  } catch (e) { box.remove(); toast('تعذّر تحميل الكتاب التجريبي', 'alert-triangle'); }
}

function pasteBook() {
  const { el, close } = modal({
    title: 'كتاب من نص', wide: true,
    body: `<div class="form-grid"><div class="field"><label for="pb-t">العنوان</label><input class="input" id="pb-t" placeholder="عنوان الكتاب" data-testid="input-paste-title"></div><div class="field"><label for="pb-a">المؤلف</label><input class="input" id="pb-a" placeholder="اختياري"></div>
      <div class="field full"><label for="pb-x">النص</label><textarea class="textarea" id="pb-x" style="min-height:260px" placeholder="الصق النص هنا. اترك سطراً فارغاً بين الفقرات، واكتب «الفصل الأول» أو «الباب الثاني» في سطر مستقل لتقسيم الفصول تلقائياً." data-testid="input-paste-text"></textarea></div></div>`,
    foot: `<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" data-ok data-testid="button-paste-create">${ic('book-plus')}إنشاء الكتاب</button>`,
  });
  el.querySelector('[data-ok]').onclick = async () => {
    const t = $('#pb-x', el).value.trim(); if (t.length < 20) { toast('النص قصير جداً', 'alert-triangle'); return; }
    const parsed = textToBook(t, $('#pb-t', el).value.trim() || t.split('\n')[0].slice(0, 60), 'نص', $('#pb-a', el).value.trim());
    const r = await addBook(parsed); close(); toast('أُنشئ الكتاب', 'book-plus'); openReader(r.book.id);
  };
}

// ============================================================
// الدفتر
async function renderNotes() {
  const el = $('#view-notes');
  el.innerHTML = `<div class="page-head"><div><h1>دفتر الملاحظات</h1><p>كل ما ميّزته وكتبته في مكان واحد.</p></div></div><div class="notes-grid">${[1, 2, 3, 4, 5, 6].map(() => `<div class="skeleton" style="height:${120 + Math.random() * 80}px;margin-bottom:20px;break-inside:avoid"></div>`).join('')}</div>`;
  const anns = await store.getMany(state.books.map((b) => 'ann/' + b.id));
  if (current !== 'notes') return;
  let all = [];
  for (const b of state.books) for (const h of anns['ann/' + b.id]?.highlights || []) all.push({ ...h, book: b });
  const total = all.length;
  const q = normalize(ui.notesQ.trim());
  all = all.filter((h) => (ui.notesFilter === 'all' || (ui.notesFilter === 'notes' ? h.note : h.color === ui.notesFilter)) && (ui.notesBook === 'all' || h.book.id === ui.notesBook) && (!q || normalize(h.text + ' ' + (h.note || '')).includes(q)))
    .sort((a, b) => b.created - a.created);
  const booksWith = state.books.filter((b) => (anns['ann/' + b.id]?.highlights || []).length);
  el.innerHTML = `<div class="page-head"><div><h1>دفتر الملاحظات</h1><p class="num">${n(total)} تمييز في ${n(booksWith.length)} كتاب</p></div>
      ${total ? `<button class="btn btn-ghost" data-action="export-notes">${ic('download')}تصدير الكل</button>` : ''}</div>
    ${total ? `<div class="toolbar"><div class="search-box">${ic('search')}<input class="input" type="search" id="nt-q" placeholder="ابحث في تمييزاتك وملاحظاتك…" value="${esc(ui.notesQ)}" aria-label="بحث في الملاحظات" data-testid="input-notes-search"></div>
      <select class="select" id="nt-book" aria-label="الكتاب"><option value="all">كل الكتب</option>${booksWith.map((b) => `<option value="${b.id}" ${ui.notesBook === b.id ? 'selected' : ''}>${esc(b.title)}</option>`).join('')}</select></div>
    <div class="chips">${[['all', 'الكل'], ['notes', 'بملاحظات'], ...HL_COLORS.map((h) => [h.id, h.name])].map(([id, l]) => `<button class="chip" data-nf="${id}" aria-pressed="${ui.notesFilter === id}">${HL_COLORS.find((h) => h.id === id && id !== 'underline') ? `<span class="dot" style="background:${HL_COLORS.find((h) => h.id === id).c}"></span>` : ''}${l}</button>`).join('')}</div>` : ''}
    ${!total ? `<div class="empty"><svg class="ill" viewBox="0 0 160 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="30" y="16" width="100" height="88" rx="8" opacity=".9"/><path d="M48 40h64M48 56h64M48 72h40" opacity=".35"/><path d="M44 52h50" stroke-width="12" opacity=".25"/><path d="M120 70l14-14 8 8-14 14-10 2z" fill="currentColor" stroke="none"/></svg><h3>لا تمييزات بعد</h3><p>حدّد أي نص أثناء القراءة لتمييزه بلون أو إضافة ملاحظة، وسيظهر هنا تلقائياً.</p></div>`
      : all.length ? `<div class="notes-grid">${all.map((h) => `<article class="card note-card" style="--hl:${HL_COLORS.find((x) => x.id === h.color)?.c || 'var(--accent)'}" data-testid="card-note-${h.id}">
        <p class="hl-text">${esc(h.text)}</p>${h.note ? `<div class="note">${esc(h.note)}</div>` : ''}
        <footer><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(h.book.title)} · ${ago(h.created)}</span><span class="acts">
          <button class="icon-btn" data-ngo="${h.book.id}|${h.chapter}|${h.start}|${h.end}" aria-label="اذهب إلى المقطع" title="اذهب إلى المقطع">${ic('book-open')}</button>
          <button class="icon-btn" data-ncopy="${h.id}" aria-label="نسخ" title="نسخ">${ic('copy')}</button>
          <button class="icon-btn" data-nquote="${h.id}" aria-label="بطاقة اقتباس" title="بطاقة اقتباس">${ic('image')}</button>
        </span></footer></article>`).join('')}</div>` : `<div class="empty"><h3>لا نتائج</h3><p>جرّب تصفية أخرى.</p></div>`}`;
  icons(el);
  el._all = all;
  const qi = $('#nt-q', el); if (qi) qi.addEventListener('input', () => { ui.notesQ = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => renderNotes().then(() => { const x = $('#nt-q'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }), 300); });
  const sb = $('#nt-book', el); if (sb) sb.addEventListener('change', () => { ui.notesBook = sb.value; renderNotes(); });
}

// ============================================================
// الإحصاءات
function renderStats() {
  const el = $('#view-stats');
  const days = state.stats.days;
  const R = ui.statsRange;
  const series = [...Array(R)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (R - 1 - i)); return { d, s: days[dayKey(d)]?.s || 0 }; });
  const max = Math.max(state.settings.goal * 60, ...series.map((x) => x.s), 60);
  const W = 720, H = 220, pad = 28, bw = (W - pad) / R;
  const goalY = H - 24 - (state.settings.goal * 60 / max) * (H - 50);
  const bars = series.map((x, i) => {
    const h = Math.max(3, (x.s / max) * (H - 50));
    const xx = W - (i + 1) * bw + bw * 0.18;
    const label = R <= 7 ? x.d.toLocaleDateString('ar-EG', { weekday: 'short' }) : (i % 5 === 0 ? x.d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'numeric' }) : '');
    return `<g><rect class="b ${x.s ? '' : 'zero'}" x="${xx}" y="${H - 24 - h}" width="${bw * 0.64}" height="${h}" rx="${Math.min(6, bw * 0.2)}"><title>${x.d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })}: ${dur(x.s)}</title></rect>${label ? `<text x="${xx + bw * 0.32}" y="${H - 6}" text-anchor="middle">${label}</text>` : ''}</g>`;
  }).join('');
  // الخريطة الحرارية: ٢٠ أسبوعاً
  const weeks = 20, cells = [];
  const end = new Date(); const start = new Date(); start.setDate(end.getDate() - (weeks * 7 - 1) - end.getDay());
  for (let i = 0; i < weeks * 7 + end.getDay() + 1; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    if (d > end) break;
    const s = days[dayKey(d)]?.s || 0; const g = state.settings.goal * 60;
    const l = s === 0 ? 0 : s < g * 0.25 ? 1 : s < g * 0.6 ? 2 : s < g ? 3 : 4;
    cells.push(`<i data-l="${l}" title="${d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })}: ${dur(s)}"></i>`);
  }
  const top = [...state.books].filter((b) => b.time > 0).sort((a, b) => b.time - a.time).slice(0, 5);
  const topMax = top[0]?.time || 1;
  const unlocked = state.stats.unlocked || {};
  const readDays = Object.values(days).filter((d) => d.s >= 60).length;
  const avg = readDays ? totalTime() / readDays : 0;
  el.innerHTML = `<div class="page-head"><div><h1>إحصاءات القراءة</h1><p>عادتك اليومية في لمحة.</p></div></div>
    <div class="kpis" style="margin-top:0;margin-bottom:20px">
      <div class="card kpi"><div class="k">${ic('clock')}إجمالي الوقت</div><div class="v num" data-count="${totalTime()}" data-fmt="dur">0</div></div>
      <div class="card kpi"><div class="k">${ic('flame')}السلسلة الحالية</div><div class="v num"><span data-count="${streak()}">0</span><small>أفضلها ${n(bestStreak())}</small></div></div>
      <div class="card kpi"><div class="k">${ic('files')}صفحات مقلّبة</div><div class="v num" data-count="${totalPages()}">0</div></div>
      <div class="card kpi"><div class="k">${ic('badge-check')}كتب مكتملة</div><div class="v num" data-count="${state.books.filter((b) => b.status === 'done').length}">0</div></div>
    </div>
    <div class="stats-grid">
      <section class="card span-8"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap"><div><h3>دقائق القراءة</h3><p class="sub">متوسط يوم القراءة ${dur(avg, true)} · الخط المتقطع هدفك اليومي</p></div>
        <div class="seg" style="width:auto"><button data-range="7" aria-pressed="${R === 7}">٧ أيام</button><button data-range="30" aria-pressed="${R === 30}">٣٠ يوماً</button></div></div>
        <svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="مخطط دقائق القراءة">${bars}<line class="goal-line" x1="0" x2="${W}" y1="${goalY}" y2="${goalY}"/></svg></section>
      <section class="card span-4"><h3>الهدف اليومي</h3><p class="sub">عدد الدقائق التي تريد قراءتها كل يوم</p>
        <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:8px"><strong style="font-size:2.4rem;font-weight:600" class="num" id="goal-v">${n(state.settings.goal)}</strong><span class="muted">دقيقة / يوم</span></div>
        <input type="range" class="range" min="5" max="180" step="5" value="${state.settings.goal}" id="goal-r" aria-label="الهدف اليومي" data-testid="input-goal">
        <div class="field" style="margin-top:16px"><label for="wpm-r">سرعة قراءتك التقريبية: <b id="wpm-v" class="num">${n(state.settings.wpm)}</b> كلمة/دقيقة</label><input type="range" class="range" min="80" max="450" step="10" value="${state.settings.wpm}" id="wpm-r"></div>
        <p class="muted" style="font-size:12px;margin:8px 0 0">تُستخدم لتقدير الوقت المتبقي في كل فصل.</p></section>
      <section class="card span-8"><h3>خريطة النشاط</h3><p class="sub">آخر ٢٠ أسبوعاً — كل مربع يوم</p><div class="heat">${cells.join('')}</div>
        <div class="legend"><span>أقل</span><i style="background:var(--line)"></i><i class="l1" style="background:oklch(0.55 0.135 42 / .3)"></i><i style="background:oklch(0.55 0.135 42 / .55)"></i><i style="background:oklch(0.55 0.135 42 / .8)"></i><i style="background:var(--accent)"></i><span>أكثر</span></div></section>
      <section class="card span-4"><h3>الأكثر قراءة</h3><p class="sub">حسب الوقت</p>${top.length ? `<div class="top-books">${top.map((b) => `<div class="row"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(b.title)}</span><span class="num muted">${dur(b.time, true)}</span><div class="bar"><i style="width:${(b.time / topMax) * 100}%"></i></div></div>`).join('')}</div>` : `<p class="muted" style="font-size:var(--text-sm)">ابدأ القراءة لتظهر كتبك هنا.</p>`}</section>
      <section class="card span-12"><h3>الإنجازات</h3><p class="sub num">${n(Object.keys(unlocked).length)} من ${n(ACHIEVEMENTS.length)}</p>
        <div class="achievements">${ACHIEVEMENTS.map((a) => `<div class="ach ${unlocked[a.id] ? 'on' : ''}"><span class="medal">${ic(unlocked[a.id] ? a.icon : 'lock')}</span><span><span class="n" style="display:block">${a.name}</span><span class="d">${a.desc}</span></span></div>`).join('')}</div></section>
    </div>`;
  icons(el); countUp(el);
  const gr = $('#goal-r', el); gr.oninput = () => { state.settings.goal = +gr.value; $('#goal-v').textContent = n(gr.value); saveSettings(); };
  gr.onchange = () => renderStats();
  const wr = $('#wpm-r', el); wr.oninput = () => { state.settings.wpm = +wr.value; $('#wpm-v').textContent = n(wr.value); saveSettings(); };
}

// ============================================================
// الإعدادات
async function renderSettings() {
  const el = $('#view-settings');
  const s = state.settings;
  const usage = await store.usage();
  if (current !== 'settings') return;
  el.innerHTML = `<div class="page-head"><div><h1>الإعدادات</h1><p>خصّص مِداد كما تحب.</p></div></div>
  <div class="settings">
    <section class="card set-group"><h2>${ic('palette')}المظهر</h2>
      <div class="set-row"><div class="lbl"><strong>سمة التطبيق</strong><span>فاتح أو داكن أو حسب نظام جهازك</span></div><div class="ctl"><div class="seg" style="max-width:300px"><button data-theme-app="light" aria-pressed="${s.appTheme === 'light'}">${ic('sun', 'style="width:16px;height:16px;display:inline;vertical-align:-3px"')} فاتح</button><button data-theme-app="dark" aria-pressed="${s.appTheme === 'dark'}" data-testid="button-theme-dark">${ic('moon', 'style="width:16px;height:16px;display:inline;vertical-align:-3px"')} داكن</button><button data-theme-app="auto" aria-pressed="${s.appTheme === 'auto'}">تلقائي</button></div></div></div>
      <div class="set-row"><div class="lbl"><strong>إعدادات القراءة</strong><span>الخط والحجم والسمة والتقليب — تُضبط من زر المظهر داخل القارئ وتُحفظ لكل الكتب</span></div><div class="ctl"><span class="muted" style="font-size:var(--text-sm)">${esc((FONTS.find((f) => f.id === s.font) || {}).name || s.font)} · <span class="num">${n(s.size)}</span> بكسل</span></div></div>
      <div class="set-row"><div class="lbl"><strong>صوت تقليب الورق</strong><span>صوت خفيف عند تقليب الصفحات</span></div><div class="ctl"><label class="switch"><input type="checkbox" id="set-sound" ${s.sound ? 'checked' : ''} aria-label="صوت التقليب"></label></div></div>
    </section>
    <section class="card set-group"><h2>${ic('database')}البيانات والنسخ الاحتياطي</h2>
      <div class="set-row"><div class="lbl"><strong>المساحة المستخدمة</strong><span class="num">${bytes(usage.bytes || 0)} · ${n(state.books.length)} كتاب</span></div><div class="ctl" style="flex-basis:200px"><div class="meter" style="width:100%"><i style="width:${Math.min(100, ((usage.bytes || 0) / (500 * 1024 * 1024)) * 100)}%"></i></div></div></div>
      <div class="set-row"><div class="lbl"><strong>نسخة احتياطية كاملة</strong><span>كل الكتب والفصول والتمييزات والإحصاءات في ملف JSON واحد</span></div><div class="ctl"><button class="btn btn-primary btn-sm" data-action="backup" data-testid="button-backup">${ic('archive')}تنزيل</button></div></div>
      <div class="set-row"><div class="lbl"><strong>بيانات وصفية فقط</strong><span>ملف خفيف: العناوين والتقدم والتمييزات دون نص الكتب</span></div><div class="ctl"><button class="btn btn-ghost btn-sm" data-action="backup-meta">${ic('file-json')}تنزيل</button></div></div>
      <div class="set-row"><div class="lbl"><strong>جدول CSV</strong><span>للجداول والإحصاءات (Excel وGoogle Sheets)</span></div><div class="ctl"><button class="btn btn-ghost btn-sm" data-action="csv">${ic('sheet')}تنزيل</button></div></div>
      <div class="set-row"><div class="lbl"><strong>استعادة نسخة احتياطية</strong><span>دمج نسخة مِداد مع مكتبتك الحالية دون حذف شيء</span></div><div class="ctl"><button class="btn btn-ghost btn-sm" data-action="import">${ic('archive-restore')}اختيار ملف</button></div></div>
      <div class="set-row"><div class="lbl"><strong>حذف كل البيانات</strong><span>إزالة كل الكتب والتمييزات والإحصاءات نهائياً</span></div><div class="ctl"><button class="btn btn-danger btn-sm" data-action="wipe">${ic('trash-2')}حذف الكل</button></div></div>
    </section>
    <section class="card set-group"><h2>${ic('keyboard')}اختصارات لوحة المفاتيح</h2>${shortcutsHtml()}</section>
    <section class="card set-group"><h2>${ic('feather')}عن مِداد</h2>
      <div class="set-row"><div class="lbl"><strong>مِداد — الإصدار ١٫٠</strong><span>قارئ كتب عربي: EPUB وPDF وTXT وMarkdown وHTML، تقليب ثلاثي الأبعاد، ٢٤ خطاً، ٦ سمات قراءة، تمييز بخمسة أنماط وملاحظات، قراءة صوتية بمؤقّت نوم، بحث يتجاهل التشكيل، إخفاء التشكيل، بطاقات اقتباس، مسطرة قراءة، ضوء دافئ، أهداف وسلاسل وإنجازات.</span></div></div>
      <div class="set-row"><div class="lbl"><strong>الخصوصية</strong><span>لا إعلانات ولا تتبّع ولا حسابات. تُحفظ مكتبتك في مساحة تخزين خاصة بمتصفحك على هذا التطبيق.</span></div></div>
      <div class="set-row"><div class="lbl"><strong>الكتاب التجريبي</strong><span>«كليلة ودمنة» لابن المقفع — نص في الملك العام من ويكي مصدر</span></div><div class="ctl"><button class="btn btn-ghost btn-sm" data-action="sample">${ic('sparkles')}إضافة</button></div></div>
    </section>
  </div>`;
  icons(el);
  $('#set-sound', el).onchange = (e) => { state.settings.sound = e.target.checked; saveSettings(); };
}
function shortcutsHtml() {
  const k = [['→ ←', 'تقليب الصفحات'], ['Space', 'الصفحة التالية'], ['B', 'علامة مرجعية'], ['C', 'الفهرس'], ['S', 'البحث في الكتاب'], ['A', 'مظهر القراءة'], ['V', 'القراءة الصوتية'], ['T', 'تبديل سمة القراءة'], ['F', 'القراءة الغامرة'], ['H', 'إخفاء الأشرطة'], ['+ / −', 'تكبير وتصغير الخط'], ['Esc', 'إغلاق / رجوع'], ['/', 'البحث في المكتبة']];
  return `<div class="kbd-list">${k.map(([a, b]) => `<div><span>${b}</span><kbd>${a}</kbd></div>`).join('')}</div>`;
}

// ============================================================
// الأحداث العامة
function bindGlobal() {
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const nav = t.closest('[data-nav]'); if (nav) { show(nav.dataset.nav); return; }
    const bm = t.closest('[data-bmenu]'); if (bm) { e.stopPropagation(); bookMenu(bm, bm.dataset.bmenu); return; }
    const op = t.closest('[data-open]');
    if (op && !t.closest('.reader')) {
      const target = op.dataset.ch !== undefined ? { chapter: +op.dataset.ch, start: +op.dataset.s, end: +op.dataset.e } : {};
      closeTopModal(); openReader(op.dataset.open, target); return;
    }
    const dt = t.closest('[data-details]'); if (dt) { bookDetails(dt.dataset.details); return; }
    const f = t.closest('[data-filter]'); if (f) { ui.filter = f.dataset.filter; ui.coll = null; renderLibrary(); return; }
    const cl = t.closest('[data-coll]'); if (cl) { ui.coll = ui.coll === cl.dataset.coll ? null : cl.dataset.coll; ui.filter = 'all'; renderLibrary(); return; }
    const vm = t.closest('[data-view-mode]'); if (vm) { state.settings.view = vm.dataset.viewMode; saveSettings(); renderLibrary(); return; }
    const nf = t.closest('[data-nf]'); if (nf) { ui.notesFilter = nf.dataset.nf; renderNotes(); return; }
    const rg = t.closest('[data-range]'); if (rg) { ui.statsRange = +rg.dataset.range; renderStats(); return; }
    const th = t.closest('[data-theme-app]'); if (th) { state.settings.appTheme = th.dataset.themeApp; saveSettings(); applyTheme(); renderSettings(); if (hero) mountHero(); return; }
    const ng = t.closest('[data-ngo]'); if (ng) { const [id, ch, s, en] = ng.dataset.ngo.split('|'); openReader(id, { chapter: +ch, start: +s, end: +en }); return; }
    const nc = t.closest('[data-ncopy]'); if (nc) { const h = $('#view-notes')._all.find((x) => x.id === nc.dataset.ncopy); await copyText(`«${h.text}»\n— ${h.book.title}`); toast('نُسخ'); return; }
    const nq = t.closest('[data-nquote]'); if (nq) { const h = $('#view-notes')._all.find((x) => x.id === nq.dataset.nquote); quoteCard({ text: h.text, title: h.book.title, author: h.book.author, font: state.settings.font }); return; }
    const a = t.closest('[data-action]'); if (!a || t.closest('.reader')) return;
    switch (a.dataset.action) {
      case 'import': pickFiles(); break;
      case 'sample': addSample(); break;
      case 'paste': pasteBook(); break;
      case 'clear-filters': ui.filter = 'all'; ui.coll = null; ui.q = ''; renderLibrary(); break;
      case 'new-coll': { const nm = await promptDialog('مجموعة جديدة', 'اسم المجموعة (مثلاً: روايات، فلسفة، تراث)'); if (nm?.trim()) { const c = addCollection(nm.trim(), collColor()); ui.coll = c.id; renderLibrary(); toast('أُنشئت المجموعة — أضف إليها كتباً من «التفاصيل»', 'folder-plus'); } break; }
      case 'coll-menu': {
        const c = state.collections.find((x) => x.id === ui.coll); if (!c) break;
        menu(a, [
          { icon: 'pencil', label: 'إعادة التسمية', run: async () => { const nm = await promptDialog('إعادة تسمية المجموعة', 'الاسم', c.name); if (nm?.trim()) renameCollection(c.id, nm.trim()); } },
          { icon: 'trash-2', label: 'حذف المجموعة', danger: true, run: async () => { if (await confirmDialog('حذف المجموعة؟', 'ستبقى الكتب في مكتبتك.', 'حذف', true)) { deleteCollection(c.id); ui.coll = null; renderLibrary(); } } },
        ]);
        break;
      }
      case 'backup': { const b = await fullBackup(true); download(`مِداد — نسخة احتياطية ${dayKey()}.json`, JSON.stringify(b), 'application/json'); break; }
      case 'backup-meta': { const b = await fullBackup(false); download(`مِداد — بيانات ${dayKey()}.json`, JSON.stringify(b, null, 1), 'application/json'); break; }
      case 'csv': download(`مِداد — المكتبة ${dayKey()}.csv`, libraryCSV(), 'text/csv;charset=utf-8'); break;
      case 'export-notes': {
        const anns = await store.getMany(state.books.map((b) => 'ann/' + b.id)); let md = '';
        for (const b of state.books) { const an = anns['ann/' + b.id]; if (an?.highlights?.length) { const c = await store.get('book/' + b.id); md += annotationsMd(b, an, c) + '\n\n---\n\n'; } }
        download(`مِداد — دفتر الملاحظات ${dayKey()}.md`, md, 'text/markdown;charset=utf-8'); break;
      }
      case 'wipe': {
        if (await confirmDialog('حذف كل البيانات؟', 'ستُحذف كل الكتب والتمييزات والإحصاءات نهائياً. ننصح بتنزيل نسخة احتياطية أولاً.', 'حذف الكل', true)) {
          for (const b of [...state.books]) await deleteBook(b.id);
          state.collections = []; state.stats = { days: {}, finished: [], unlocked: {}, sessions: 0 }; await store.set('stats', state.stats); saveLibrary(true); emit('books'); toast('حُذفت كل البيانات', 'trash-2');
        }
        break;
      }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (readerOpen()) return;
    if (e.key === 'Escape') { if (closeMenu()) return; closeTopModal(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open][role=button]')) { e.preventDefault(); e.target.click(); }
    if (e.key === '/' && !e.target.matches('input,textarea') && !hasModal()) { e.preventDefault(); if (current !== 'library') show('library'); setTimeout(() => $('#lib-q')?.focus(), 50); }
  });
  $('#file-input').addEventListener('change', (e) => handleFiles(e.target.files));
  // السحب والإفلات
  let dragN = 0; const dz = $('#dropzone');
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragN++; dz.classList.add('on'); });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', () => { dragN = Math.max(0, dragN - 1); if (!dragN) dz.classList.remove('on'); });
  window.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragN = 0; dz.classList.remove('on'); handleFiles(e.dataTransfer.files); });
  window.addEventListener('reader:open', () => { hero && hero.pause(); });
  window.addEventListener('reader:close', () => { applyTheme(); render(current); });
  window.addEventListener('book:details', (e) => bookDetails(e.detail));
  window.addEventListener('show:shortcuts', () => modal({ title: 'اختصارات لوحة المفاتيح', body: shortcutsHtml() }));
}

async function updateStorage() {
  const u = await store.usage();
  $('#rail-storage').innerHTML = `<div style="display:flex;justify-content:space-between"><span>${storeState.online ? 'التخزين' : 'غير متصل'}</span><span class="num">${bytes(u.bytes || 0)}</span></div><div class="meter"><i style="width:${Math.min(100, ((u.bytes || 0) / (500 * 1024 * 1024)) * 100)}%"></i></div><span class="num">${n(state.books.length)} كتاب · ${n(Math.round(totalTime() / 60))} دقيقة قراءة</span>`;
}

boot();
