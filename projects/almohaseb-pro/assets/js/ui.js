/* المحاسب المالي Pro — أدوات الواجهة */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const CURRENCIES = {
    SAR: { name: 'ريال سعودي', symbol: 'ر.س' }, YER: { name: 'ريال يمني', symbol: 'ر.ي' }, AED: { name: 'درهم إماراتي', symbol: 'د.إ' },
    KWD: { name: 'دينار كويتي', symbol: 'د.ك' }, QAR: { name: 'ريال قطري', symbol: 'ر.ق' }, OMR: { name: 'ريال عماني', symbol: 'ر.ع' },
    BHD: { name: 'دينار بحريني', symbol: 'د.ب' }, EGP: { name: 'جنيه مصري', symbol: 'ج.م' }, JOD: { name: 'دينار أردني', symbol: 'د.أ' },
    IQD: { name: 'دينار عراقي', symbol: 'د.ع' }, MAD: { name: 'درهم مغربي', symbol: 'د.م' }, USD: { name: 'دولار أمريكي', symbol: '$' }, EUR: { name: 'يورو', symbol: '€' }
  };

  function locale() { return Store.settings().app.digits === 'arab' ? 'ar-SA' : 'ar-SA-u-nu-latn'; }
  function num(n, d = 2) { return new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(+n || 0); }
  function int(n) { return new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(+n || 0); }
  function money(n, opts = {}) {
    const c = Store.settings().company;
    const sym = (CURRENCIES[c.currency] || {}).symbol || c.currencySymbol || '';
    const v = num(n, opts.decimals ?? 2);
    return opts.plain ? v : `<span class="money">${v} <span class="cur">${esc(sym)}</span></span>`;
  }
  function moneyText(n) { const c = Store.settings().company; return `${num(n)} ${(CURRENCIES[c.currency] || {}).symbol || ''}`; }
  function date(iso, style = 'medium') {
    if (!iso) return '—';
    const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso);
    if (isNaN(d)) return '—';
    const o = style === 'short' ? { day: 'numeric', month: 'short' } : style === 'time' ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' };
    return new Intl.DateTimeFormat(locale(), o).format(d);
  }
  function ago(iso) {
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'الآن';
    if (s < 3600) return `قبل ${int(Math.floor(s / 60))} د`;
    if (s < 86400) return `قبل ${int(Math.floor(s / 3600))} س`;
    if (s < 86400 * 7) return `قبل ${int(Math.floor(s / 86400))} يوم`;
    return date(iso);
  }
  function addDays(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + (+n || 0)); return d.toISOString().slice(0, 10); }

  const icon = (name, cls = '') => `<i data-lucide="${name}" class="ic ${cls}"></i>`;
  function paintIcons(root) { if (window.lucide) try { lucide.createIcons({ attrs: { 'stroke-width': 1.9 }, nameAttr: 'data-lucide' }); } catch (e) {} }

  // ---------- Toast ----------
  function toast(msg, type = 'success', ms = 3200) {
    let wrap = $('#toasts');
    const ic = { success: 'check-circle-2', error: 'alert-octagon', info: 'info', warning: 'alert-triangle' }[type] || 'info';
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `${icon(ic)}<span>${esc(msg)}</span>`;
    wrap.appendChild(el); paintIcons();
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 350); }, ms);
  }

  // ---------- Modal / Bottom-sheet ----------
  const stack = [];
  function modal({ title, body, footer, size = 'md', onOpen, onClose, icon: ic }) {
    const host = $('#overlays');
    const el = document.createElement('div');
    el.className = 'ov';
    el.innerHTML = `<div class="ov-bg"></div>
      <div class="dlg dlg-${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="dlg-grip"></div>
        <header class="dlg-hd">${ic ? `<span class="dlg-ic">${icon(ic)}</span>` : ''}<h3>${esc(title)}</h3>
          <button class="icon-btn" data-close aria-label="إغلاق">${icon('x')}</button></header>
        <div class="dlg-bd">${body || ''}</div>
        ${footer ? `<footer class="dlg-ft">${footer}</footer>` : ''}
      </div>`;
    host.appendChild(el);
    document.body.classList.add('lock');
    const api = {
      el, close() {
        if (api.closed) return; api.closed = true;
        const i = stack.indexOf(api); if (i > -1) stack.splice(i, 1);
        if (!stack.length) document.body.classList.remove('lock');
        el.classList.remove('in'); el.classList.add('out');
        setTimeout(() => { el.remove(); onClose && onClose(); }, 260);
      }
    };
    stack.push(api);
    el.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target.classList.contains('ov-bg')) api.close(); });
    // سحب للأسفل للإغلاق على الهاتف
    const dlg = $('.dlg', el), grip = $('.dlg-grip', el), hd = $('.dlg-hd', el);
    let sy = null, dy = 0;
    [grip, hd].forEach(h => {
      h.addEventListener('touchstart', e => { sy = e.touches[0].clientY; dy = 0; dlg.style.transition = 'none'; }, { passive: true });
      h.addEventListener('touchmove', e => { if (sy == null) return; dy = Math.max(0, e.touches[0].clientY - sy); dlg.style.transform = `translateY(${dy}px)`; }, { passive: true });
      h.addEventListener('touchend', () => { dlg.style.transition = ''; dlg.style.transform = ''; if (dy > 110) api.close(); sy = null; });
    });
    paintIcons();
    requestAnimationFrame(() => el.classList.add('in'));
    onOpen && onOpen(el, api);
    const f = $('input:not([type=hidden]):not([readonly]),select,textarea', $('.dlg-bd', el));
    if (f && window.matchMedia('(min-width: 768px)').matches) setTimeout(() => f.focus(), 200);
    return api;
  }
  function closeTop() { const t = stack[stack.length - 1]; if (t) { t.close(); return true; } return false; }

  function confirm({ title = 'تأكيد', message, ok = 'تأكيد', danger = false, icon: ic = 'help-circle' }) {
    return new Promise(res => {
      let done = false;
      const m = modal({
        title, size: 'sm', icon: danger ? 'alert-triangle' : ic,
        body: `<p class="confirm-msg">${esc(message)}</p>`,
        footer: `<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(ok)}</button>`,
        onClose: () => { if (!done) res(false); }
      });
      $('[data-ok]', m.el).onclick = () => { done = true; res(true); m.close(); };
    });
  }

  // ---------- Form helpers ----------
  function formData(form) {
    const o = {};
    $$('[name]', form).forEach(el => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value.trim ? el.value.trim() : el.value;
    });
    return o;
  }
  function validate(form) {
    let ok = true;
    $$('.field', form).forEach(f => f.classList.remove('err'));
    $$('[required]', form).forEach(el => {
      const bad = !String(el.value || '').trim() || (el.type === 'email' && !/^\S+@\S+\.\S+$/.test(el.value)) || (el.minLength > 0 && el.value.length < el.minLength);
      if (bad) { ok = false; const f = el.closest('.field'); f && f.classList.add('err'); }
    });
    if (!ok) { const first = $('.field.err input, .field.err select, .field.err textarea', form); first && first.focus(); }
    return ok;
  }
  const field = (label, input, hint = '', cls = '') => `<label class="field ${cls}"><span class="lbl">${label}</span>${input}${hint ? `<small class="hint">${hint}</small>` : ''}<small class="err-msg">هذا الحقل مطلوب أو غير صحيح</small></label>`;
  const opt = (v, l, sel) => `<option value="${esc(v)}" ${String(sel) === String(v) ? 'selected' : ''}>${esc(l)}</option>`;

  // ---------- Count-up ----------
  function countUp(root = document) {
    $$('[data-count]', root).forEach(el => {
      const target = +el.dataset.count, dec = el.dataset.dec !== undefined ? +el.dataset.dec : 2;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) { el.textContent = num(target, dec); return; }
      const t0 = performance.now(), dur = 900;
      const step = t => { const p = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - p, 4); el.textContent = num(target * e, dec); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }

  // ---------- Ripple ----------
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn, .bn-item, .fab, .tile, .qa');
    if (!b) return;
    const r = b.getBoundingClientRect();
    const s = document.createElement('span');
    s.className = 'ripple';
    const size = Math.max(r.width, r.height) * 1.4;
    s.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    b.appendChild(s); setTimeout(() => s.remove(), 600);
  });

  // ---------- ZATCA QR (TLV → Base64) ----------
  function zatcaTLV({ seller, vat, time, total, tax }) {
    const enc = new TextEncoder();
    const parts = [seller, vat, time, total, tax].map((v, i) => { const b = enc.encode(String(v ?? '')); return [i + 1, b.length, ...b]; });
    const bytes = new Uint8Array(parts.flat());
    let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b));
    return btoa(bin);
  }
  function qrSVG(text, cell = 4) {
    if (!window.qrcode) return '';
    try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true }); } catch (e) { return ''; }
  }

  // ---------- Downloads ----------
  function download(name, content, type = 'application/json') {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csv(name, rows) {
    const text = '\ufeff' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    download(name, text, 'text/csv;charset=utf-8');
  }

  // ---------- Confetti ----------
  function confetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.createElement('canvas');
    c.className = 'confetti'; document.body.appendChild(c);
    const x = c.getContext('2d'); const W = c.width = innerWidth, H = c.height = innerHeight;
    const cols = ['#10b981', '#f59e0b', '#6366f1', '#ec4899', '#06b6d4'];
    const ps = Array.from({ length: 110 }, () => ({ x: W / 2, y: H * .45, vx: (Math.random() - .5) * 14, vy: Math.random() * -14 - 4, s: Math.random() * 6 + 4, r: Math.random() * 6, c: cols[Math.random() * 5 | 0], vr: (Math.random() - .5) * .4 }));
    let f = 0;
    (function loop() {
      x.clearRect(0, 0, W, H);
      ps.forEach(p => { p.vy += .42; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
      if (++f < 120) requestAnimationFrame(loop); else c.remove();
    })();
  }

  const STATUS = {
    draft: ['مسودة', 'neutral', 'file-pen-line'], unpaid: ['غير مدفوعة', 'warn', 'clock'], partial: ['مدفوعة جزئياً', 'info', 'circle-dashed'],
    paid: ['مدفوعة', 'ok', 'check-circle-2'], overdue: ['متأخرة', 'bad', 'alarm-clock'], cancelled: ['ملغاة', 'neutral', 'ban'],
    sent: ['مرسل', 'info', 'send'], accepted: ['مقبول', 'ok', 'thumbs-up'], rejected: ['مرفوض', 'bad', 'thumbs-down'], expired: ['منتهي', 'neutral', 'hourglass'], converted: ['تم التحويل', 'ok', 'repeat']
  };
  const badge = s => { const [l, t, i] = STATUS[s] || [s, 'neutral', 'dot']; return `<span class="badge b-${t}">${icon(i)}${l}</span>`; };

  window.UI = { $, $$, esc, num, int, money, moneyText, date, ago, addDays, icon, paintIcons, toast, modal, closeTop, confirm, formData, validate, field, opt, countUp, zatcaTLV, qrSVG, download, csv, confetti, badge, STATUS, CURRENCIES, locale };
})();
