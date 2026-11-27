// تحويل الملفات إلى كتب مِداد: EPUB · PDF · TXT · MD · HTML · JSON
import { esc, uid } from './ui.js';

const RTL_LANGS = ['ar', 'fa', 'ur', 'he', 'ps', 'ku', 'sd', 'yi'];
const BAD_TAGS = 'script,style,link,meta,iframe,object,embed,form,input,button,select,textarea,noscript,base';

export function detectDir(text, lang = '') {
  const l = (lang || '').toLowerCase().slice(0, 2);
  if (RTL_LANGS.includes(l)) return 'rtl';
  const sample = text.slice(0, 4000);
  const ar = (sample.match(/[\u0590-\u08FF]/g) || []).length;
  const lat = (sample.match(/[A-Za-z]/g) || []).length;
  return ar >= lat ? 'rtl' : 'ltr';
}

// تنظيف HTML وإبقاء البنية الآمنة فقط
export function sanitizeNode(root) {
  root.querySelectorAll(BAD_TAGS).forEach((n) => n.remove());
  const all = root.querySelectorAll('*');
  for (const el of all) {
    for (const a of [...el.attributes]) {
      const nm = a.name.toLowerCase();
      if (nm.startsWith('on') || nm === 'style' || nm === 'class' && !/^(pdf-page|chapter-end)$/.test(a.value)) el.removeAttribute(a.name);
      else if ((nm === 'href' || nm === 'src' || nm === 'xlink:href') && /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
    }
  }
  return root;
}

export function htmlToText(html) {
  const d = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  return d.body.textContent || '';
}

function finalize(book) {
  const chapters = book.chapters.filter((c) => c.html && (htmlToText(c.html).trim().length > 1 || /<img/i.test(c.html)));
  const texts = chapters.map((c) => htmlToText(c.html));
  const chapterChars = texts.map((t) => t.length);
  const all = texts.join(' ');
  const words = (all.match(/\S+/g) || []).length;
  const dir = book.dir || detectDir(all, book.language);
  const toc = (book.toc && book.toc.length ? book.toc : chapters.map((c, i) => ({ title: c.title, chapter: i, depth: 0 })))
    .filter((t) => t.chapter >= 0 && t.chapter < chapters.length);
  return {
    meta: {
      id: uid(), title: (book.title || 'بلا عنوان').trim(), author: (book.author || '').trim(), category: book.category || '',
      description: book.description || '', language: book.language || (dir === 'rtl' ? 'ar' : 'en'), dir, format: book.format,
      cover: book.cover || null, coverStyle: null, added: Date.now(), opened: 0, chapter: 0, ratio: 0, offset: 0, percent: 0,
      status: 'new', rating: 0, fav: false, collections: [], time: 0, chars: chapterChars.reduce((a, b) => a + b, 0), chapterChars, words,
      source: book.source || '',
    },
    content: { chapters: chapters.map((c) => ({ title: c.title, html: c.html })), toc },
  };
}

// ---------- صور ----------
async function blobToDataURL(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
}
export async function shrinkImage(blob, max = 1400, quality = 0.82, force = false) {
  if (!force && blob.size < 180 * 1024 && !/svg/.test(blob.type)) return blobToDataURL(blob);
  if (/svg/.test(blob.type)) return blobToDataURL(blob);
  try {
    const url = URL.createObjectURL(blob);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return c.toDataURL('image/jpeg', quality);
  } catch { return blobToDataURL(blob); }
}

// ---------- EPUB ----------
const parseXML = (t) => new DOMParser().parseFromString(t, 'application/xml');
const resolvePath = (base, rel) => {
  try { return decodeURIComponent(new URL(rel, 'http://x/' + base).pathname.slice(1)); } catch { return rel; }
};
const byTag = (doc, tag) => [...doc.getElementsByTagNameNS('*', tag)];

export async function parseEpub(file, onProgress) {
  if (!window.JSZip) throw new Error('مكتبة فك الضغط لم تُحمّل بعد');
  const zip = await window.JSZip.loadAsync(file);
  const cont = zip.file('META-INF/container.xml');
  if (!cont) throw new Error('ملف EPUB غير صالح');
  const opfPath = parseXML(await cont.async('text')).querySelector('rootfile')?.getAttribute('full-path');
  const opf = parseXML(await zip.file(opfPath).async('text'));
  const txt = (tag) => (byTag(opf, tag)[0]?.textContent || '').trim();
  const title = txt('title'), author = byTag(opf, 'creator').map((e) => e.textContent.trim()).join('، ');
  const language = txt('language'), description = htmlToText(txt('description')).trim().slice(0, 800), subject = txt('subject');

  const items = {};
  byTag(opf, 'item').forEach((it) => {
    items[it.getAttribute('id')] = { href: resolvePath(opfPath, it.getAttribute('href')), type: it.getAttribute('media-type') || '', props: it.getAttribute('properties') || '' };
  });
  const spineEl = byTag(opf, 'spine')[0];
  const spine = byTag(opf, 'itemref').filter((r) => r.getAttribute('linear') !== 'no').map((r) => items[r.getAttribute('idref')]).filter(Boolean)
    .filter((it) => /x?html|xml/.test(it.type));

  // الغلاف
  let cover = null;
  try {
    let cItem = Object.values(items).find((i) => i.props.includes('cover-image'));
    if (!cItem) { const m = byTag(opf, 'meta').find((m) => m.getAttribute('name') === 'cover'); if (m) cItem = items[m.getAttribute('content')]; }
    if (!cItem) cItem = Object.values(items).find((i) => /image/.test(i.type) && /cover/i.test(i.href));
    if (cItem && zip.file(cItem.href)) cover = await shrinkImage(await zip.file(cItem.href).async('blob'), 600, 0.82, true);
  } catch {}

  // جدول المحتويات
  const fileIndex = new Map(spine.map((s, i) => [s.href, i]));
  let toc = [];
  try {
    const nav = Object.values(items).find((i) => i.props.includes('nav'));
    if (nav && zip.file(nav.href)) {
      const doc = new DOMParser().parseFromString(await zip.file(nav.href).async('text'), 'application/xhtml+xml');
      const navEl = [...doc.getElementsByTagName('nav')].find((n) => (n.getAttribute('epub:type') || n.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || '').includes('toc')) || doc.getElementsByTagName('nav')[0];
      const walk = (ol, depth) => {
        if (!ol) return;
        for (const li of [...ol.children].filter((c) => c.localName === 'li')) {
          const a = [...li.children].find((c) => c.localName === 'a' || c.localName === 'span');
          if (a && a.getAttribute('href')) {
            const [f, anchor] = resolvePath(nav.href, a.getAttribute('href')).split('#');
            toc.push({ title: a.textContent.trim().replace(/\s+/g, ' '), file: f, anchor: anchor || '', depth });
          }
          walk([...li.children].find((c) => c.localName === 'ol'), depth + 1);
        }
      };
      walk(navEl && [...navEl.getElementsByTagName('ol')][0], 0);
    }
    if (!toc.length) {
      const ncxId = spineEl?.getAttribute('toc');
      const ncx = (ncxId && items[ncxId]) || Object.values(items).find((i) => /ncx/.test(i.type));
      if (ncx && zip.file(ncx.href)) {
        const doc = parseXML(await zip.file(ncx.href).async('text'));
        const walk = (parent, depth) => {
          for (const np of [...parent.children].filter((c) => c.localName === 'navPoint')) {
            const label = byTag(np, 'text')[0]?.textContent.trim() || '';
            const src = [...np.children].find((c) => c.localName === 'content')?.getAttribute('src') || '';
            const [f, anchor] = resolvePath(ncx.href, src).split('#');
            toc.push({ title: label, file: f, anchor: anchor || '', depth });
            walk(np, depth + 1);
          }
        };
        const navMap = byTag(doc, 'navMap')[0]; if (navMap) walk(navMap, 0);
      }
    }
  } catch {}

  // الفصول
  const imgCache = new Map();
  const chapters = [];
  for (let i = 0; i < spine.length; i++) {
    onProgress && onProgress((i + 1) / spine.length);
    const it = spine[i];
    const f = zip.file(it.href); if (!f) { chapters.push({ title: '', html: '' }); continue; }
    const raw = await f.async('text');
    let doc = new DOMParser().parseFromString(raw, 'application/xhtml+xml');
    if (doc.getElementsByTagName('parsererror').length) doc = new DOMParser().parseFromString(raw, 'text/html');
    const body = doc.body || doc.getElementsByTagName('body')[0];
    if (!body) { chapters.push({ title: '', html: '' }); continue; }
    const host = document.createElement('div');
    host.innerHTML = new XMLSerializer().serializeToString(body).replace(/^<body[^>]*>|<\/body>$/g, '');
    sanitizeNode(host);
    // الصور
    for (const img of host.querySelectorAll('img, image')) {
      const attr = img.getAttribute('src') ? 'src' : (img.getAttribute('xlink:href') ? 'xlink:href' : 'href');
      const src = img.getAttribute(attr); if (!src || /^data:/.test(src)) continue;
      const p = resolvePath(it.href, src);
      if (!imgCache.has(p)) { const zf = zip.file(p); imgCache.set(p, zf ? await shrinkImage(await zf.async('blob')) : ''); }
      const data = imgCache.get(p);
      if (img.localName === 'image') {
        const im = document.createElement('img'); im.src = data; im.alt = '';
        (img.closest('svg') || img).replaceWith(im);
      } else { img.setAttribute('src', data); img.setAttribute('alt', img.getAttribute('alt') || ''); }
    }
    // الروابط الداخلية
    for (const a of host.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href');
      if (/^(https?:|mailto:)/i.test(href)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); continue; }
      const [fp, anchor] = (href.startsWith('#') ? it.href + href : resolvePath(it.href, href)).split('#');
      const idx = fileIndex.get(fp);
      a.removeAttribute('href');
      if (idx !== undefined) a.setAttribute('data-goto', idx + (anchor ? '#' + anchor : ''));
    }
    const heading = host.querySelector('h1,h2,h3');
    const tocEntry = toc.find((t) => t.file === it.href);
    const titleC = (tocEntry?.title || heading?.textContent || '').trim().replace(/\s+/g, ' ');
    chapters.push({ title: titleC || `القسم ${i + 1}`, html: host.innerHTML });
  }
  // ربط الفهرس بأرقام الفصول
  toc = toc.map((t) => ({ title: t.title || '—', chapter: fileIndex.get(t.file) ?? -1, anchor: t.anchor, depth: Math.min(t.depth, 2) })).filter((t) => t.chapter >= 0);

  // إزالة الفصول الفارغة مع تعديل الفهرس
  const keep = chapters.map((c) => !!c.html && (htmlToText(c.html).trim().length > 1 || /<img/i.test(c.html)));
  const remap = []; let k = 0; keep.forEach((v, i) => { remap[i] = v ? k++ : -1; });
  const fixGoto = (html) => html.replace(/data-goto="(\d+)(#[^"]*)?"/g, (m, a, b) => { let t = +a; while (t < remap.length && remap[t] < 0) t++; return `data-goto="${remap[t] ?? 0}${b || ''}"`; });
  const kept = chapters.filter((_, i) => keep[i]).map((c) => ({ ...c, html: fixGoto(c.html) }));
  toc = toc.map((t) => { let c = t.chapter; while (c < remap.length && remap[c] < 0) c++; return { ...t, chapter: remap[c] ?? -1 }; }).filter((t) => t.chapter >= 0);
  // دمج الفهرس مع عناوين الفصول
  kept.forEach((c, i) => { const t = toc.find((x) => x.chapter === i); if (t) c.title = t.title; });

  return finalize({ title: title || file.name.replace(/\.epub$/i, ''), author, language, description, category: subject, cover, chapters: kept, toc, format: 'EPUB' });
}

// ---------- PDF ----------
let pdfjsPromise = null;
async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.7.76/build/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.7.76/build/pdf.worker.min.mjs';
      return m;
    });
  }
  return pdfjsPromise;
}
export async function parsePdf(file, onProgress) {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  let meta = {}; try { meta = (await pdf.getMetadata()).info || {}; } catch {}
  let cover = null;
  try {
    const p1 = await pdf.getPage(1);
    const vp = p1.getViewport({ scale: 1 });
    const s = 600 / vp.height;
    const v2 = p1.getViewport({ scale: s });
    const c = document.createElement('canvas'); c.width = v2.width; c.height = v2.height;
    await p1.render({ canvasContext: c.getContext('2d'), viewport: v2 }).promise;
    cover = c.toDataURL('image/jpeg', 0.8);
  } catch {}
  // المخطط (إن وجد) لاستخدامه كفصول
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress && onProgress(i / pdf.numPages);
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    let lines = [], cur = '', lastY = null;
    for (const item of tc.items) {
      const y = item.transform ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && cur) { lines.push(cur); cur = ''; }
      cur += item.str; if (item.hasEOL) { lines.push(cur); cur = ''; }
      lastY = y;
    }
    if (cur) lines.push(cur);
    lines = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    // دمج الأسطر في فقرات
    const paras = []; let buf = '';
    for (const l of lines) {
      buf += (buf ? ' ' : '') + l;
      if (/[.!?؟:»"]$/.test(l) || l.length < 40) { paras.push(buf); buf = ''; }
    }
    if (buf) paras.push(buf);
    pages.push(paras);
  }
  const per = pdf.numPages > 60 ? 15 : 10;
  const chapters = [];
  for (let i = 0; i < pages.length; i += per) {
    const end = Math.min(pages.length, i + per);
    let html = '';
    for (let j = i; j < end; j++) {
      html += `<span class="pdf-page">— صفحة ${j + 1} —</span>` + pages[j].map((p) => `<p>${esc(p)}</p>`).join('');
    }
    chapters.push({ title: `الصفحات ${i + 1}–${end}`, html });
  }
  if (!pages.some((p) => p.length)) throw new Error('لم يُعثر على نص قابل للاستخراج في ملف PDF (قد يكون صوراً ممسوحة).');
  const bad = (v) => !v || /^(untitled|anonymous|unknown|microsoft word\b.*|\s*)$/i.test(String(v).trim());
  return finalize({ title: bad(meta.Title) ? file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ') : meta.Title, author: bad(meta.Author) ? '' : meta.Author, cover, chapters, format: 'PDF' });
}

// ---------- TXT ----------
const HEAD_RE = /^\s*((الفصل|الباب|الجزء|المقدمة|مقدمة|الخاتمة|خاتمة|القسم|المبحث|chapter|part|prologue|epilogue)(?=\s|$|[:.\-–—])[^\n]{0,80})$/i;
export function textToBook(text, title, format = 'TXT', author = '') {
  text = text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').trim();
  const lines = text.split('\n');
  const chapters = [];
  let cur = { title: '', paras: [] }, para = '';
  const pushPara = () => { if (para.trim()) cur.paras.push(para.trim()); para = ''; };
  const heads = lines.filter((l) => HEAD_RE.test(l) && l.trim().length < 90).length;
  for (const line of lines) {
    if (heads >= 2 && HEAD_RE.test(line) && line.trim().length < 90) {
      pushPara(); if (cur.paras.length || cur.title) chapters.push(cur);
      cur = { title: line.trim(), paras: [] }; continue;
    }
    if (!line.trim()) { pushPara(); continue; }
    para += (para ? ' ' : '') + line.trim();
    if (para.length > 1200) pushPara();
  }
  pushPara(); if (cur.paras.length || cur.title) chapters.push(cur);
  let out = [];
  if (chapters.length <= 1) {
    // تقسيم آلي حسب الحجم
    const paras = chapters[0]?.paras || [];
    let chunk = [], size = 0, k = 1;
    for (const p of paras) { chunk.push(p); size += p.length; if (size > 14000) { out.push({ title: `الجزء ${k++}`, paras: chunk }); chunk = []; size = 0; } }
    if (chunk.length) out.push({ title: out.length ? `الجزء ${k}` : title, paras: chunk });
  } else out = chapters.map((c, i) => ({ title: c.title || (i === 0 ? 'تمهيد' : `القسم ${i + 1}`), paras: c.paras }));
  return finalize({
    title, author, format,
    chapters: out.map((c) => ({ title: c.title, html: `<h2>${esc(c.title)}</h2>` + c.paras.map((p) => `<p>${esc(p)}</p>`).join('') })),
  });
}
export async function parseTxt(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if ((text.match(/\uFFFD/g) || []).length > 20) { try { text = new TextDecoder('windows-1256').decode(buf); } catch {} }
  return textToBook(text, file.name.replace(/\.[^.]+$/, ''));
}

// ---------- Markdown ----------
function mdInline(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}
export function mdToHtml(md) {
  const lines = md.replace(/\r/g, '').split('\n'); let html = '', inList = null, para = [];
  const flush = () => { if (para.length) { html += `<p>${mdInline(para.join(' '))}</p>`; para = []; } };
  const closeList = () => { if (inList) { html += `</${inList}>`; inList = null; } };
  for (const l of lines) {
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)/))) { flush(); closeList(); const lv = Math.min(4, m[1].length + 1); html += `<h${lv}>${mdInline(m[2])}</h${lv}>`; }
    else if ((m = l.match(/^\s*[-*+]\s+(.*)/))) { flush(); if (inList !== 'ul') { closeList(); html += '<ul>'; inList = 'ul'; } html += `<li>${mdInline(m[1])}</li>`; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { flush(); if (inList !== 'ol') { closeList(); html += '<ol>'; inList = 'ol'; } html += `<li>${mdInline(m[1])}</li>`; }
    else if ((m = l.match(/^>\s?(.*)/))) { flush(); closeList(); html += `<blockquote>${mdInline(m[1])}</blockquote>`; }
    else if (/^\s*(---|\*\*\*)\s*$/.test(l)) { flush(); closeList(); html += '<hr>'; }
    else if (!l.trim()) { flush(); closeList(); }
    else para.push(l.trim());
  }
  flush(); closeList();
  return html;
}
function splitHtmlByHeadings(html, fallbackTitle) {
  const host = document.createElement('div'); host.innerHTML = html; sanitizeNode(host);
  const chapters = []; let cur = null;
  const lvl = host.querySelector('h1') && host.querySelectorAll('h1').length > 1 ? 'H1' : 'H2';
  for (const node of [...host.childNodes]) {
    if (node.nodeType === 1 && (node.tagName === lvl || (lvl === 'H2' && node.tagName === 'H1' && !cur))) {
      if (cur) chapters.push(cur);
      cur = { title: node.textContent.trim(), html: node.outerHTML };
    } else {
      if (!cur) cur = { title: fallbackTitle, html: '' };
      cur.html += node.nodeType === 1 ? node.outerHTML : (node.textContent.trim() ? `<p>${esc(node.textContent)}</p>` : '');
    }
  }
  if (cur) chapters.push(cur);
  return chapters;
}
export async function parseMd(file) {
  const md = await file.text();
  const title = (md.match(/^#\s+(.+)/m) || [])[1] || file.name.replace(/\.[^.]+$/, '');
  return finalize({ title, format: 'MD', chapters: splitHtmlByHeadings(mdToHtml(md), title) });
}
export async function parseHtml(file) {
  const doc = new DOMParser().parseFromString(await file.text(), 'text/html');
  const title = doc.title || doc.querySelector('h1')?.textContent || file.name.replace(/\.[^.]+$/, '');
  return finalize({ title, format: 'HTML', language: doc.documentElement.lang, chapters: splitHtmlByHeadings(doc.body.innerHTML, title) });
}

// كتاب مِداد بصيغة JSON (نسخة كتاب منفرد أو كتاب عام بفصول)
export function parseBookJson(obj) {
  const b = obj.book || obj;
  const chapters = (b.chapters || b.content?.chapters || []).map((c, i) => ({ title: c.title || `الفصل ${i + 1}`, html: c.html || (c.content ? mdToHtml(c.content) : (c.text ? c.text.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('') : '')) }));
  if (!chapters.length) throw new Error('لا يحتوي الملف على فصول');
  chapters.forEach((c) => { const h = document.createElement('div'); h.innerHTML = c.html; sanitizeNode(h); c.html = h.innerHTML; });
  const meta = b.meta || b;
  return finalize({ title: meta.title, author: meta.author, category: meta.category, description: meta.description, language: meta.language, cover: meta.cover, chapters, toc: b.toc || b.content?.toc, format: meta.format || 'JSON', source: meta.source });
}

export async function parseFile(file, onProgress) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.epub') || file.type === 'application/epub+zip') return parseEpub(file, onProgress);
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return parsePdf(file, onProgress);
  if (/\.(md|markdown)$/.test(name)) return parseMd(file);
  if (/\.html?$/.test(name)) return parseHtml(file);
  if (name.endsWith('.txt') || file.type.startsWith('text/')) return parseTxt(file);
  throw new Error('صيغة غير مدعومة: ' + file.name);
}
