// التصدير: كتاب كامل بعدة صيغ + التمييزات + بطاقات الاقتباس
import { download, safeName, esc, toast, modal, icons, ic, copyText } from './ui.js';
import { htmlToText } from './parsers.js';
import { getContent, getAnn, unlock } from './data.js';

const COLORS = { yellow: 'أصفر', green: 'أخضر', blue: 'أزرق', pink: 'وردي', underline: 'خط' };

function htmlToMd(html) {
  const host = document.createElement('div'); host.innerHTML = html;
  const out = [];
  const walk = (node) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { if (n.textContent.trim()) out.push(n.textContent.trim()); continue; }
      if (n.nodeType !== 1) continue;
      const t = n.tagName;
      if (/^H[1-6]$/.test(t)) out.push('\n' + '#'.repeat(Math.min(6, +t[1])) + ' ' + n.textContent.trim() + '\n');
      else if (t === 'P') out.push(n.textContent.trim() + '\n');
      else if (t === 'LI') out.push('- ' + n.textContent.trim());
      else if (t === 'BLOCKQUOTE') out.push('> ' + n.textContent.trim() + '\n');
      else if (t === 'HR') out.push('\n---\n');
      else if (t === 'IMG') out.push('');
      else walk(n);
    }
  };
  walk(host);
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

export function annotationsMd(meta, ann, content) {
  let md = `# ${meta.title}\n${meta.author ? `**${meta.author}**\n` : ''}\nتمييزات وملاحظات — صُدِّرت من مِداد في ${new Date().toLocaleDateString('ar-EG')}\n\n`;
  const hs = [...(ann.highlights || [])].sort((a, b) => a.chapter - b.chapter || a.start - b.start);
  let cur = -1;
  for (const h of hs) {
    if (h.chapter !== cur) { cur = h.chapter; md += `\n## ${content?.chapters[cur]?.title || 'الفصل ' + (cur + 1)}\n\n`; }
    md += `> ${h.text.replace(/\n+/g, ' ')}\n\n`;
    if (h.note) md += `**ملاحظة:** ${h.note}\n\n`;
    md += `<sub>${COLORS[h.color] || ''} · ${new Date(h.created).toLocaleDateString('ar-EG')}</sub>\n\n`;
  }
  if ((ann.bookmarks || []).length) {
    md += `\n## العلامات المرجعية\n\n`;
    for (const b of ann.bookmarks) md += `- ${content?.chapters[b.chapter]?.title || ''}: «${b.text || ''}…»\n`;
  }
  return md;
}

export async function exportBook(meta, fmt, extra = {}) {
  const content = extra.content || await getContent(meta.id);
  const ann = extra.ann || await getAnn(meta.id);
  const name = safeName(meta.title);
  if (!content) { toast('تعذّر تحميل محتوى الكتاب', 'alert-triangle'); return; }
  switch (fmt) {
    case 'midad': {
      download(name + '.midad.json', JSON.stringify({ type: 'midad-book', version: 1, meta, content, annotations: ann }), 'application/json');
      break;
    }
    case 'txt': {
      const t = content.chapters.map((c) => htmlToText(c.html).replace(/[ \t]+/g, ' ').trim()).join('\n\n* * *\n\n');
      download(name + '.txt', `${meta.title}\n${meta.author || ''}\n\n${t}`);
      break;
    }
    case 'md': {
      download(name + '.md', `# ${meta.title}\n\n${meta.author ? '_' + meta.author + '_\n\n' : ''}` + content.chapters.map((c) => htmlToMd(c.html)).join('\n\n---\n\n'), 'text/markdown;charset=utf-8');
      break;
    }
    case 'html': {
      download(name + '.html', bookHtml(meta, content), 'text/html;charset=utf-8');
      break;
    }
    case 'annotations': {
      download(name + ' — تمييزات.md', annotationsMd(meta, ann, content), 'text/markdown;charset=utf-8');
      break;
    }
    case 'annotations-json': {
      download(name + ' — تمييزات.json', JSON.stringify(ann, null, 2), 'application/json');
      break;
    }
    case 'chapter-txt': {
      const c = content.chapters[extra.chapter ?? 0];
      download(name + ' — ' + safeName(c.title) + '.txt', htmlToText(c.html).trim());
      break;
    }
  }
  toast('تم التصدير', 'download');
}

function bookHtml(meta, content) {
  return `<!doctype html><html lang="${esc(meta.language || 'ar')}" dir="${meta.dir || 'rtl'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(meta.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&display=swap" rel="stylesheet">
<style>body{font-family:Amiri,serif;max-width:720px;margin:0 auto;padding:48px 22px;line-height:2;font-size:20px;background:#f7f1e6;color:#2b261f}h1,h2,h3{text-align:center;line-height:1.5}header{text-align:center;margin-bottom:64px}nav a{color:#9a5a35}section{margin:64px 0;page-break-before:always}img{max-width:100%}p{text-align:justify;margin:0 0 .9em}@media print{body{background:#fff}}</style></head><body>
<header><h1>${esc(meta.title)}</h1>${meta.author ? `<p>${esc(meta.author)}</p>` : ''}</header>
<nav><ol>${content.chapters.map((c, i) => `<li><a href="#c${i}">${esc(c.title)}</a></li>`).join('')}</ol></nav>
${content.chapters.map((c, i) => `<section id="c${i}">${c.html}</section>`).join('\n')}
<footer style="text-align:center;opacity:.6;font-size:14px;margin-top:80px">صُدِّر من مِداد</footer></body></html>`;
}

export function exportModal(meta, extra = {}) {
  const opts = [
    ['midad', 'file-json', 'نسخة مِداد كاملة', 'الفصول والتمييزات والعلامات — قابلة للاستيراد'],
    ['html', 'file-code', 'صفحة HTML', 'منسّقة بفهرس — للأرشفة أو الطباعة PDF'],
    ['md', 'file-type', 'Markdown', 'نص منسّق بالعناوين'],
    ['txt', 'file-text', 'نص TXT', 'الكتاب كاملاً كنص خام'],
    ['annotations', 'highlighter', 'التمييزات والملاحظات', 'ملف Markdown مرتّب حسب الفصول'],
    ['annotations-json', 'braces', 'التمييزات JSON', 'بيانات خام للتطبيقات الأخرى'],
  ];
  if (extra.chapter !== undefined) opts.push(['chapter-txt', 'scroll-text', 'الفصل الحالي', 'نص الفصل الذي تقرؤه الآن']);
  const { el, close } = modal({
    title: 'تصدير «' + meta.title + '»',
    body: `<div style="display:grid;gap:8px">${opts.map(([id, icon, t, d]) => `<button class="list-row" style="grid-template-columns:40px 1fr auto;text-align:start" data-fmt="${id}" data-testid="button-export-${id}">
      <span style="display:grid;place-items:center;width:40px;height:40px;border-radius:10px;background:var(--accent-soft);color:var(--accent)">${ic(icon)}</span>
      <span><span class="t" style="display:block">${t}</span><span class="s">${d}</span></span>${ic('download')}</button>`).join('')}</div>`,
  });
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-fmt]'); if (!b) return; exportBook(meta, b.dataset.fmt, extra); close(); });
}

// ---------- بطاقة الاقتباس ----------
const QSTYLES = [
  { id: 'paper', name: 'ورقي', bg: ['#f6efe1', '#eadcc2'], ink: '#2c261e', acc: '#9a5a35' },
  { id: 'ink', name: 'حبري', bg: ['#1d2230', '#11141c'], ink: '#efe6d6', acc: '#e3a868' },
  { id: 'copper', name: 'نحاسي', bg: ['#a0512f', '#6e321c'], ink: '#fbf1e4', acc: '#f7d3a3' },
  { id: 'sage', name: 'زيتي', bg: ['#dfe6d3', '#c7d2b8'], ink: '#26301f', acc: '#56703f' },
];
function wrapLines(ctx, text, maxW) {
  const words = text.split(/\s+/); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}
async function drawQuote(canvas, { text, title, author, style, font = 'Amiri' }) {
  const W = 1080, H = 1350; canvas.width = W; canvas.height = H;
  const s = QSTYLES.find((q) => q.id === style) || QSTYLES[0];
  try { await document.fonts.load(`700 52px "${font}"`); await document.fonts.load(`28px "Readex Pro"`); } catch {}
  const g = canvas.getContext('2d');
  const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, s.bg[0]); grd.addColorStop(1, s.bg[1]);
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // إطار زخرفي
  g.strokeStyle = s.acc; g.globalAlpha = 0.5; g.lineWidth = 2; g.strokeRect(54, 54, W - 108, H - 108);
  g.globalAlpha = 0.25; g.strokeRect(70, 70, W - 140, H - 140); g.globalAlpha = 1;
  g.direction = 'rtl'; g.textAlign = 'center';
  g.fillStyle = s.acc; g.font = `700 220px "Amiri", serif`; g.globalAlpha = 0.18; g.fillText('”', W / 2, 330); g.globalAlpha = 1;
  let size = 60; const maxW = W - 240;
  let lines;
  for (;;) {
    g.font = `700 ${size}px "${font}", "Amiri", serif`;
    lines = wrapLines(g, text, maxW);
    if (lines.length * size * 1.75 < H - 560 || size <= 30) break;
    size -= 4;
  }
  if (lines.length * size * 1.75 > H - 520) { const maxL = Math.floor((H - 520) / (size * 1.75)); lines = lines.slice(0, maxL); lines[maxL - 1] += '…'; }
  const lh = size * 1.75; let y = (H - lines.length * lh) / 2 + size * 0.6;
  g.fillStyle = s.ink;
  for (const l of lines) { g.fillText(l, W / 2, y); y += lh; }
  g.fillStyle = s.acc; g.fillRect(W / 2 - 40, H - 300, 80, 3);
  g.font = `600 38px "Readex Pro", sans-serif`; g.fillStyle = s.ink; g.fillText(title || '', W / 2, H - 230, W - 200);
  g.font = `400 30px "Readex Pro", sans-serif`; g.globalAlpha = 0.7; g.fillText(author || '', W / 2, H - 182, W - 200); g.globalAlpha = 1;
  g.font = `700 30px "Amiri", serif`; g.fillStyle = s.acc; g.fillText('مِداد', W / 2, H - 100);
}

export function quoteCard({ text, title, author, font }) {
  let style = 'paper';
  const { el } = modal({
    title: 'بطاقة اقتباس',
    body: `<canvas class="qc-preview" id="qc-canvas" aria-label="معاينة بطاقة الاقتباس"></canvas>
      <div class="qc-styles" role="group" aria-label="نمط البطاقة">${QSTYLES.map((q) => `<button class="swatch" style="background:linear-gradient(135deg,${q.bg[0]},${q.bg[1]})" data-st="${q.id}" aria-pressed="${q.id === style}" aria-label="${q.name}" title="${q.name}"></button>`).join('')}</div>`,
    foot: `<button class="btn btn-ghost" data-act="copy">${ic('copy')}نسخ النص</button>${navigator.share ? `<button class="btn btn-ghost" data-act="share">${ic('share-2')}مشاركة</button>` : ''}<button class="btn btn-primary" data-act="save" data-testid="button-save-quote">${ic('download')}حفظ الصورة</button>`,
  });
  const cv = el.querySelector('#qc-canvas');
  const redraw = () => drawQuote(cv, { text, title, author, style, font });
  redraw();
  el.addEventListener('click', async (e) => {
    const sw = e.target.closest('[data-st]');
    if (sw) { style = sw.dataset.st; el.querySelectorAll('[data-st]').forEach((b) => b.setAttribute('aria-pressed', b === sw)); redraw(); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'copy') { await copyText(`«${text}»\n— ${title}${author ? '، ' + author : ''}`); toast('نُسخ الاقتباس'); }
    if (a.dataset.act === 'save') { cv.toBlob((b) => { download(safeName(title) + ' — اقتباس.png', b); unlock('quote_card'); }, 'image/png'); }
    if (a.dataset.act === 'share') {
      cv.toBlob(async (b) => {
        const file = new File([b], 'quote.png', { type: 'image/png' });
        try {
          if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text: `«${text}» — ${title}` });
          else await navigator.share({ text: `«${text}» — ${title}` });
          unlock('quote_card');
        } catch {}
      });
    }
  });
  icons(el);
}
