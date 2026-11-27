// حالة التطبيق والبيانات
import { store } from './store.js';
import { uid, dayKey } from './ui.js';

export const DEFAULT_SETTINGS = {
  appTheme: 'auto',
  font: 'Amiri', size: 21, lh: 2, ws: 0, width: 760, para: 0.9, indent: false, justify: true, weight: 400,
  rtheme: 'paper', customBg: '#f6f0e4', customInk: '#2a2620',
  mode: 'paged', spread: 'auto', anim: 'flip', dropcap: true, hideTashkeel: false,
  brightness: 1, warm: 0, ruler: false,
  ttsRate: 1, ttsPitch: 1, ttsVoice: '',
  goal: 20, wpm: 180, autoTurn: 30, scrollSpeed: 40,
  sound: false, view: 'grid', sort: 'recent',
};

export const state = {
  books: [],
  collections: [],
  settings: { ...DEFAULT_SETTINGS },
  stats: { days: {}, finished: [], unlocked: {}, sessions: 0, nightOwl: false, earlyBird: false },
  ready: false,
};

const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emit = (what) => listeners.forEach((f) => f(what));

export async function loadAll() {
  const r = await store.getMany(['library', 'settings', 'stats']);
  const lib = r.library || { books: [], collections: [] };
  state.books = lib.books || [];
  state.collections = lib.collections || [];
  state.settings = { ...DEFAULT_SETTINGS, ...(r.settings || {}) };
  state.stats = { ...state.stats, ...(r.stats || {}) };
  state.ready = true;
}

export const saveLibrary = (now = false) => {
  const v = { books: state.books, collections: state.collections };
  now ? store.set('library', v) : store.setLater('library', v, 600);
};
export const saveSettings = () => store.setLater('settings', state.settings, 500);
export const saveStats = () => store.setLater('stats', state.stats, 1500);

export const getBook = (id) => state.books.find((b) => b.id === id);
export async function getContent(id) { return store.get('book/' + id); }
export async function getAnn(id) {
  const a = await store.get('ann/' + id);
  return a || { bookmarks: [], highlights: [] };
}
export const saveAnn = (id, ann) => store.setLater('ann/' + id, ann, 400);

export async function addBook({ meta, content }, ann = null) {
  // تجنّب التكرار: نفس العنوان والمؤلف وعدد الأحرف
  const dup = state.books.find((b) => b.title === meta.title && b.author === meta.author && b.chars === meta.chars);
  if (dup) return { book: dup, duplicate: true };
  await store.set('book/' + meta.id, content);
  if (ann) await store.set('ann/' + meta.id, ann);
  state.books.unshift(meta);
  saveLibrary(true);
  unlock('first_book');
  if (state.books.length >= 5) unlock('five_books');
  emit('books');
  return { book: meta, duplicate: false };
}

export function updateBook(id, patch, silent = false) {
  const b = getBook(id); if (!b) return;
  Object.assign(b, patch);
  saveLibrary();
  if (!silent) emit('books');
  return b;
}

export async function deleteBook(id) {
  state.books = state.books.filter((b) => b.id !== id);
  await Promise.all([store.del('book/' + id), store.del('ann/' + id)]);
  saveLibrary(true);
  emit('books');
}

export function addCollection(name, color) {
  const c = { id: uid(), name, color: color || 'oklch(0.55 0.135 42)' };
  state.collections.push(c); saveLibrary(); emit('books'); return c;
}
export function deleteCollection(id) {
  state.collections = state.collections.filter((c) => c.id !== id);
  state.books.forEach((b) => { b.collections = (b.collections || []).filter((x) => x !== id); });
  saveLibrary(); emit('books');
}
export function renameCollection(id, name) { const c = state.collections.find((x) => x.id === id); if (c) { c.name = name; saveLibrary(); emit('books'); } }

// ---------- الإحصاءات ----------
export function addReading(seconds, bookId) {
  const k = dayKey();
  const d = state.stats.days[k] || (state.stats.days[k] = { s: 0, p: 0, b: {} });
  d.s += seconds;
  if (bookId) { d.b = d.b || {}; d.b[bookId] = (d.b[bookId] || 0) + seconds; }
  const b = getBook(bookId); if (b) { b.time = (b.time || 0) + seconds; saveLibrary(); }
  const h = new Date().getHours();
  if (h >= 0 && h < 4) unlock('night_owl');
  if (h >= 4 && h < 7) unlock('early_bird');
  if (totalTime() >= 36000) unlock('ten_hours');
  if (streak() >= 7) unlock('streak7');
  if (streak() >= 30) unlock('streak30');
  if (d.s >= state.settings.goal * 60) unlock('goal_met');
  saveStats();
}
export function addPageTurn() {
  const k = dayKey();
  const d = state.stats.days[k] || (state.stats.days[k] = { s: 0, p: 0, b: {} });
  d.p = (d.p || 0) + 1;
  if (totalPages() >= 500) unlock('pages500');
  saveStats();
}
export const totalTime = () => Object.values(state.stats.days).reduce((a, d) => a + (d.s || 0), 0);
export const totalPages = () => Object.values(state.stats.days).reduce((a, d) => a + (d.p || 0), 0);
export const todaySec = () => (state.stats.days[dayKey()]?.s || 0);
export function streak() {
  let s = 0; const d = new Date();
  if (!(state.stats.days[dayKey(d)]?.s >= 60)) d.setDate(d.getDate() - 1);
  while (state.stats.days[dayKey(d)]?.s >= 60) { s++; d.setDate(d.getDate() - 1); }
  return s;
}
export function bestStreak() {
  const keys = Object.keys(state.stats.days).filter((k) => state.stats.days[k].s >= 60).sort();
  let best = 0, cur = 0, prev = null;
  for (const k of keys) {
    const t = new Date(k + 'T12:00:00').getTime();
    cur = prev && Math.round((t - prev) / 864e5) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = t;
  }
  return best;
}
export function markFinished(id) {
  const b = getBook(id); if (!b || b.status === 'done') return;
  b.status = 'done'; b.finishedAt = Date.now(); b.percent = 1;
  if (!state.stats.finished.includes(id)) state.stats.finished.push(id);
  unlock('first_finish');
  if (state.stats.finished.length >= 5) unlock('five_finish');
  saveLibrary(); saveStats(); emit('books');
}

export const ACHIEVEMENTS = [
  { id: 'first_book', icon: 'book-plus', name: 'أول الغيث', desc: 'أضفت أول كتاب إلى مكتبتك' },
  { id: 'five_books', icon: 'library', name: 'رفّ صغير', desc: 'خمسة كتب في المكتبة' },
  { id: 'first_highlight', icon: 'highlighter', name: 'قلم ذهبي', desc: 'أول تمييز لنص' },
  { id: 'ten_highlights', icon: 'sparkles', name: 'صائد الحكم', desc: 'عشرة تمييزات' },
  { id: 'first_note', icon: 'notebook-pen', name: 'هامش القارئ', desc: 'كتبت أول ملاحظة' },
  { id: 'goal_met', icon: 'target', name: 'هدف اليوم', desc: 'حققت هدفك اليومي' },
  { id: 'streak7', icon: 'flame', name: 'أسبوع متصل', desc: 'سبعة أيام قراءة متتالية' },
  { id: 'streak30', icon: 'crown', name: 'عادة راسخة', desc: 'ثلاثون يوماً متتالياً' },
  { id: 'first_finish', icon: 'book-check', name: 'تمّت بحمد الله', desc: 'أنهيت أول كتاب' },
  { id: 'five_finish', icon: 'trophy', name: 'قارئ نهِم', desc: 'أنهيت خمسة كتب' },
  { id: 'ten_hours', icon: 'hourglass', name: 'عشر ساعات', desc: 'مجموع قراءتك ١٠ ساعات' },
  { id: 'pages500', icon: 'files', name: 'خمسمئة صفحة', desc: 'قلّبت ٥٠٠ صفحة' },
  { id: 'night_owl', icon: 'moon-star', name: 'سمير الليل', desc: 'قرأت بعد منتصف الليل' },
  { id: 'early_bird', icon: 'sunrise', name: 'بكور', desc: 'قرأت مع الفجر' },
  { id: 'listener', icon: 'headphones', name: 'أذن صاغية', desc: 'استمعت إلى كتاب بالقراءة الصوتية' },
  { id: 'quote_card', icon: 'image', name: 'سفير الكلمة', desc: 'صنعت بطاقة اقتباس' },
];
let unlockCb = null;
export const onUnlock = (f) => { unlockCb = f; };
export function unlock(id) {
  if (state.stats.unlocked[id]) return;
  state.stats.unlocked[id] = Date.now();
  saveStats();
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (a && unlockCb) unlockCb(a);
}

// ---------- النسخ الاحتياطي ----------
export async function fullBackup(includeContent = true) {
  await store.flush();
  const out = { type: 'midad-backup', version: 1, exported: new Date().toISOString(), library: { books: state.books, collections: state.collections }, settings: state.settings, stats: state.stats, contents: {}, annotations: {} };
  const keys = state.books.flatMap((b) => [...(includeContent ? ['book/' + b.id] : []), 'ann/' + b.id]);
  const all = await store.getMany(keys);
  for (const b of state.books) {
    if (includeContent && all['book/' + b.id]) out.contents[b.id] = all['book/' + b.id];
    if (all['ann/' + b.id]) out.annotations[b.id] = all['ann/' + b.id];
  }
  return out;
}
export async function restoreBackup(obj, merge = true) {
  const books = obj.library?.books || [];
  let added = 0;
  if (!merge) { for (const b of state.books) { await store.del('book/' + b.id); await store.del('ann/' + b.id); } state.books = []; state.collections = []; }
  for (const c of obj.library?.collections || []) if (!state.collections.find((x) => x.id === c.id)) state.collections.push(c);
  for (const b of books) {
    if (state.books.find((x) => x.id === b.id)) continue;
    const content = obj.contents?.[b.id];
    if (!content) continue;
    await store.set('book/' + b.id, content);
    if (obj.annotations?.[b.id]) await store.set('ann/' + b.id, obj.annotations[b.id]);
    state.books.push(b); added++;
  }
  if (obj.settings && !merge) state.settings = { ...DEFAULT_SETTINGS, ...obj.settings };
  if (obj.stats) {
    for (const [k, d] of Object.entries(obj.stats.days || {})) {
      const cur = state.stats.days[k];
      if (!cur || (cur.s || 0) < (d.s || 0)) state.stats.days[k] = d;
    }
    Object.assign(state.stats.unlocked, obj.stats.unlocked || {});
    state.stats.finished = [...new Set([...(state.stats.finished || []), ...(obj.stats.finished || [])])];
  }
  saveLibrary(true); saveSettings(); saveStats(); emit('books');
  return added;
}

export function libraryCSV() {
  const head = ['العنوان', 'المؤلف', 'التصنيف', 'الصيغة', 'الحالة', 'التقدم %', 'التقييم', 'المفضلة', 'وقت القراءة (دقيقة)', 'عدد الكلمات', 'تاريخ الإضافة'];
  const st = { new: 'لم يبدأ', reading: 'قيد القراءة', done: 'مكتمل' };
  const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = state.books.map((b) => [b.title, b.author, b.category, b.format, st[b.status] || '', Math.round((b.percent || 0) * 100), b.rating || 0, b.fav ? 'نعم' : 'لا', Math.round((b.time || 0) / 60), b.words || 0, new Date(b.added).toISOString().slice(0, 10)].map(q).join(','));
  return '\ufeff' + [head.map(q).join(','), ...rows].join('\n');
}

