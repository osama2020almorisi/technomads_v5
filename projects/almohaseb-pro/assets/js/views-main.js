/* المحاسب المالي Pro — لوحة التحكم، العملاء، الموردون، المنتجات، المصروفات */
(function () {
  const { $, $$, esc, icon, money, num, int, date, field, opt } = UI;
  const V = App.views;

  // ---------- مساعدات مشتركة ----------
  V.empty = (ic, title, text, btn) => `<div class="empty"><div class="empty-art">${icon(ic)}</div><h4>${title}</h4><p>${text}</p>${btn || ''}</div>`;
  V.monthKey = iso => (iso || '').slice(0, 7);
  V.inRange = (iso, from, to) => (!from || iso >= from) && (!to || iso <= to);
  V.cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  V.searchBox = (id, ph) => `<div class="search inp-wrap">${icon('search')}<input class="inp" id="${id}" placeholder="${ph}" type="search"></div>`;
  V.initials = n => (n || '؟').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('');
  V.avatar = (n, size = 38) => `<div class="avatar" style="width:${size}px;height:${size}px;font-size:${size / 2.6}px">${esc(V.initials(n))}</div>`;
  V.methods = { cash: 'نقداً', bank: 'تحويل بنكي', card: 'بطاقة / مدى', cheque: 'شيك', wallet: 'محفظة إلكترونية' };

  V.revenueByMonth = (n = 6) => {
    const months = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push(d.toISOString().slice(0, 7)); }
    const inv = Store.all('invoices').filter(d => d.status !== 'draft' && d.status !== 'cancelled');
    const exp = Store.all('expenses'), pur = Store.all('purchases').filter(d => d.status !== 'cancelled');
    return months.map(m => {
      const rev = inv.filter(d => V.monthKey(d.date) === m).reduce((a, d) => a + Calc.doc(d).subtotal, 0);
      const coll = inv.reduce((a, d) => a + (d.payments || []).filter(p => V.monthKey(p.date) === m).reduce((x, p) => x + +p.amount, 0), 0);
      const ex = exp.filter(e => V.monthKey(e.date) === m).reduce((a, e) => a + V.expNet(e), 0) + pur.filter(d => V.monthKey(d.date) === m).reduce((a, d) => a + Calc.doc(d).subtotal, 0);
      const label = new Intl.DateTimeFormat(UI.locale(), { month: 'short' }).format(new Date(m + '-01T00:00:00'));
      return { m, label, rev, coll, ex, profit: rev - ex };
    });
  };
  V.expNet = e => { const r = Store.settings().invoice.taxRate; return e.taxIncluded ? +e.amount / (1 + r / 100) : +e.amount; };
  V.expTax = e => +e.amount - V.expNet(e);

  V.chartDefaults = () => {
    if (!window.Chart) return;
    Chart.defaults.font.family = "'IBM Plex Sans Arabic', sans-serif";
    Chart.defaults.color = V.cssVar('--ink-3');
    Chart.defaults.borderColor = V.cssVar('--line');
  };

  // ================= لوحة التحكم =================
  App.route('dashboard', () => {
    const u = App.user();
    const inv = Store.all('invoices').filter(d => d.status !== 'draft' && d.status !== 'cancelled');
    const series = V.revenueByMonth(6);
    const cur = series[5], prev = series[4];
    const delta = (a, b) => b ? ((a - b) / Math.abs(b)) * 100 : (a ? 100 : 0);
    const dl = (v, invert) => { const up = v > 0.5, down = v < -0.5; const good = invert ? down : up; return `<span class="delta ${up || down ? (good ? 'up' : 'down') : 'flat'}">${icon(up ? 'trending-up' : down ? 'trending-down' : 'minus')}${num(Math.abs(v), 1)}%</span>`; };
    const receivable = inv.reduce((a, d) => a + Calc.doc(d).due, 0);
    const overdue = inv.filter(d => Calc.status(d) === 'overdue');
    const overdueAmt = overdue.reduce((a, d) => a + Calc.doc(d).due, 0);
    const h = new Date().getHours();
    const greet = h < 12 ? 'صباح الخير' : h < 18 ? 'مساء الخير' : 'مساء النور';

    const byCust = {};
    inv.forEach(d => { byCust[d.customerId] = (byCust[d.customerId] || 0) + Calc.doc(d).total; });
    const top = Object.entries(byCust).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topMax = top.length ? top[0][1] : 1;
    const low = Store.all('products').filter(p => p.type !== 'service' && +p.minStock > 0 && +p.stock <= +p.minStock);
    const recent = Store.all('invoices').slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 6);
    const exCats = {};
    Store.all('expenses').filter(e => e.date >= UI.addDays(todayISO(), -90)).forEach(e => exCats[e.category || 'أخرى'] = (exCats[e.category || 'أخرى'] || 0) + V.expNet(e));
    const isEmpty = !Store.all('invoices').length && !Store.all('customers').length;

    const html = `
      <div class="ph"><div><h2>${greet}، ${esc((u.name || '').split(' ')[0])}</h2><p>${new Intl.DateTimeFormat(UI.locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())} · ملخص أداء أعمالك</p></div>
        <div class="ph-actions"><button class="btn btn-ghost" onclick="App.go('reports')">${icon('chart-column')}<span class="btn-label">التقارير</span></button><button class="btn btn-primary" onclick="App.go('invoices/new')">${icon('plus')}<span class="btn-label">فاتورة جديدة</span></button></div></div>
      ${isEmpty ? `<div class="card" style="margin-bottom:16px;padding:20px;display:flex;gap:16px;align-items:center;flex-wrap:wrap;background:linear-gradient(120deg,var(--p-3),var(--surface))">
          <div class="empty-art" style="margin:0;width:56px;height:56px;border-radius:18px">${icon('rocket')}</div>
          <div style="flex:1;min-width:220px"><b>لنبدأ إعداد أعمالك</b><p class="muted" style="font-size:var(--text-sm)">أكمل بيانات المنشأة، أضف أول عميل ومنتج، ثم أصدر فاتورتك الأولى.</p></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="App.go('settings')">${icon('building-2')} بيانات المنشأة</button><button class="btn btn-ghost btn-sm" onclick="App.views.customerForm()">${icon('user-plus')} عميل</button><button class="btn btn-soft btn-sm" onclick="App.seed();App.render();UI.toast('تم تحميل بيانات نموذجية')">${icon('sparkles')} بيانات نموذجية</button></div></div>` : ''}
      <div class="kpis">
        <div class="card kpi hero"><div class="kpi-top"><span class="kpi-lbl">مبيعات هذا الشهر</span><span class="kpi-ic">${icon('trending-up')}</span></div>
          <div class="kpi-val"><span data-count="${cur.rev}">0</span> <span class="cur">${esc(UI.CURRENCIES[Store.settings().company.currency]?.symbol || '')}</span></div>
          <div class="kpi-foot">${dl(delta(cur.rev, prev.rev))} مقارنة بالشهر الماضي</div></div>
        <div class="card kpi"><div class="kpi-top"><span class="kpi-lbl">صافي الربح</span><span class="kpi-ic">${icon('piggy-bank')}</span></div>
          <div class="kpi-val" style="color:${cur.profit < 0 ? 'var(--bad)' : 'inherit'}"><span data-count="${cur.profit}">0</span> <span class="cur">${esc(UI.CURRENCIES[Store.settings().company.currency]?.symbol || '')}</span></div>
          <div class="kpi-foot">${dl(delta(cur.profit, prev.profit))} هذا الشهر</div></div>
        <div class="card kpi"><div class="kpi-top"><span class="kpi-lbl">المحصّل هذا الشهر</span><span class="kpi-ic t-info">${icon('wallet')}</span></div>
          <div class="kpi-val"><span data-count="${cur.coll}">0</span> <span class="cur">${esc(UI.CURRENCIES[Store.settings().company.currency]?.symbol || '')}</span></div>
          <div class="kpi-foot">${dl(delta(cur.coll, prev.coll))} تدفق نقدي وارد</div></div>
        <div class="card kpi"><div class="kpi-top"><span class="kpi-lbl">مستحقات العملاء</span><span class="kpi-ic t-warn">${icon('hourglass')}</span></div>
          <div class="kpi-val"><span data-count="${receivable}">0</span> <span class="cur">${esc(UI.CURRENCIES[Store.settings().company.currency]?.symbol || '')}</span></div>
          <div class="kpi-foot">${overdue.length ? `<span class="delta down">${icon('alarm-clock')}${int(overdue.length)}</span> متأخرة بقيمة ${UI.moneyText(overdueAmt)}` : 'لا توجد فواتير متأخرة'}</div></div>
        <div class="card kpi"><div class="kpi-top"><span class="kpi-lbl">مصروفات الشهر</span><span class="kpi-ic t-bad">${icon('credit-card')}</span></div>
          <div class="kpi-val"><span data-count="${cur.ex}">0</span> <span class="cur">${esc(UI.CURRENCIES[Store.settings().company.currency]?.symbol || '')}</span></div>
          <div class="kpi-foot">${dl(delta(cur.ex, prev.ex), true)} شاملة المشتريات</div></div>
      </div>
      <div class="qas">
        ${[['invoices/new', 'receipt-text', 'فاتورة بيع'], ['quotes/new', 'file-signature', 'عرض سعر'], ['@pay', 'hand-coins', 'سند قبض'], ['@exp', 'credit-card', 'مصروف'], ['purchases/new', 'shopping-cart', 'فاتورة شراء'], ['@cust', 'user-plus', 'عميل جديد']].map(([g, ic, l]) => `<button class="qa" data-q="${g}"><span class="qi">${icon(ic)}</span>${l}</button>`).join('')}
      </div>
      <div class="dash-grid">
        <div class="card"><div class="card-hd"><h3>${icon('activity')} الإيرادات مقابل المصروفات</h3>
          <div class="seg" id="rangeSeg"><button class="on" data-n="6">6 أشهر</button><button data-n="12">سنة</button></div></div>
          <div class="card-bd"><div class="legend" style="margin-bottom:10px"><span><i style="background:var(--p)"></i>الإيرادات</span><span><i style="background:var(--gold)"></i>المصروفات</span><span><i style="background:var(--info)"></i>صافي الربح</span></div><div class="chart-box"><canvas id="revChart" aria-label="مخطط الإيرادات والمصروفات"></canvas></div></div></div>
        <div class="card"><div class="card-hd"><h3>${icon('chart-pie')} توزيع المصروفات</h3><span class="muted" style="font-size:12px">آخر 90 يوماً</span></div>
          <div class="card-bd">${Object.keys(exCats).length ? `<div class="chart-box sm"><canvas id="expChart"></canvas></div><div id="expLegend" class="legend" style="margin-top:12px;justify-content:center"></div>` : V.empty('chart-pie', 'لا مصروفات بعد', 'سجّل مصروفاتك لترى توزيعها هنا.')}</div></div>
      </div>
      <div class="dash-grid">
        <div class="card"><div class="card-hd"><h3>${icon('receipt-text')} أحدث الفواتير</h3><a href="#/invoices" style="font-size:var(--text-sm)">عرض الكل</a></div>
          <div class="card-bd" style="padding-top:6px">${recent.length ? `<div class="list">${recent.map(d => { const c = Store.byId('customers', d.customerId); return `<div class="li click" onclick="App.go('invoices/${d.id}')">${V.avatar(c ? c.name : '؟', 36)}<div class="lt"><b>${esc(c ? c.name : 'عميل نقدي')}</b><small>${esc(d.number)} · ${date(d.date)}</small></div><div class="lv">${money(Calc.doc(d).total)}<div style="margin-top:4px">${UI.badge(Calc.status(d))}</div></div></div>`; }).join('')}</div>`
            : V.empty('receipt-text', 'لا فواتير بعد', 'أصدر فاتورتك الأولى خلال ثوانٍ.', `<button class="btn btn-primary" onclick="App.go('invoices/new')">${icon('plus')} فاتورة جديدة</button>`)}</div></div>
        <div style="display:flex;flex-direction:column;gap:16px">
          <div class="card"><div class="card-hd"><h3>${icon('crown')} أفضل العملاء</h3></div><div class="card-bd">${top.length ? top.map(([id, v]) => { const c = Store.byId('customers', id); return `<div class="bar-row"><span>${esc(c ? c.name : 'عميل نقدي')}</span><b class="tnum">${money(v, { decimals: 0 })}</b><div class="track"><div class="fill" style="width:${(v / topMax) * 100}%"></div></div></div>`; }).join('') : `<p class="muted" style="font-size:var(--text-sm)">ستظهر هنا أكثر العملاء شراءً.</p>`}</div></div>
          <div class="card"><div class="card-hd"><h3>${icon('package-x')} تنبيهات المخزون</h3><a href="#/products" style="font-size:var(--text-sm)">المخزون</a></div><div class="card-bd" style="padding-top:6px">${low.length ? `<div class="list">${low.slice(0, 4).map(p => `<div class="li"><span class="li-ic" style="background:var(--warn-bg);color:var(--warn)">${icon('package')}</span><div class="lt"><b>${esc(p.name)}</b><small>الحد الأدنى ${int(p.minStock)}</small></div><span class="badge b-warn">${int(p.stock)} ${esc(p.unit || '')}</span></div>`).join('')}</div>` : `<div class="li"><span class="li-ic" style="background:var(--ok-bg);color:var(--ok)">${icon('check')}</span><div class="lt"><b>المخزون بحالة جيدة</b><small>لا توجد أصناف تحت الحد الأدنى</small></div></div>`}</div></div>
        </div>
      </div>`;

    return {
      title: 'لوحة التحكم', html, after(view) {
        $$('[data-q]', view).forEach(b => b.onclick = () => { const g = b.dataset.q; if (g === '@pay') V.receivePayment(); else if (g === '@exp') V.expenseForm(); else if (g === '@cust') V.customerForm(); else App.go(g); });
        if (!window.Chart) return;
        V.chartDefaults();
        let rc;
        const drawRev = n => {
          rc && rc.destroy();
          const s = V.revenueByMonth(n);
          const ctx = $('#revChart').getContext('2d');
          const g = ctx.createLinearGradient(0, 0, 0, 280); g.addColorStop(0, V.cssVar('--p')); g.addColorStop(1, V.cssVar('--p') + '66');
          rc = App.chart(new Chart(ctx, {
            data: { labels: s.map(x => x.label), datasets: [
              { type: 'bar', label: 'الإيرادات', data: s.map(x => x.rev), backgroundColor: g, borderRadius: 8, maxBarThickness: 26, order: 2 },
              { type: 'bar', label: 'المصروفات', data: s.map(x => x.ex), backgroundColor: V.cssVar('--gold') + 'cc', borderRadius: 8, maxBarThickness: 26, order: 3 },
              { type: 'line', label: 'صافي الربح', data: s.map(x => x.profit), borderColor: V.cssVar('--info'), backgroundColor: V.cssVar('--info'), tension: .4, pointRadius: 3, pointHoverRadius: 6, borderWidth: 2.5, order: 1 }
            ] },
            options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: { rtl: true, padding: 12, cornerRadius: 10, callbacks: { label: c => ` ${c.dataset.label}: ${UI.moneyText(c.raw)}` } } },
              scales: { x: { grid: { display: false } }, y: { grid: { color: V.cssVar('--line') }, border: { display: false }, ticks: { callback: v => new Intl.NumberFormat(UI.locale(), { notation: 'compact' }).format(v) } } }, animation: { duration: 900, easing: 'easeOutQuart' } }
          }));
        };
        drawRev(6);
        $$('#rangeSeg button').forEach(b => b.onclick = () => { $$('#rangeSeg button').forEach(x => x.classList.toggle('on', x === b)); drawRev(+b.dataset.n); });
        const ec = $('#expChart');
        if (ec) {
          const ent = Object.entries(exCats).sort((a, b) => b[1] - a[1]);
          const pal = [V.cssVar('--p'), V.cssVar('--gold'), V.cssVar('--info'), V.cssVar('--bad'), '#8b5cf6', '#14b8a6', '#f97316', '#64748b', '#ec4899', '#84cc16'];
          App.chart(new Chart(ec, { type: 'doughnut', data: { labels: ent.map(e => e[0]), datasets: [{ data: ent.map(e => e[1]), backgroundColor: pal, borderWidth: 3, borderColor: V.cssVar('--surface'), hoverOffset: 8 }] },
            options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { display: false }, tooltip: { rtl: true, callbacks: { label: c => ` ${c.label}: ${UI.moneyText(c.raw)}` } } } } }));
          const tot = ent.reduce((a, e) => a + e[1], 0);
          $('#expLegend').innerHTML = ent.slice(0, 6).map((e, i) => `<span><i style="background:${pal[i]}"></i>${esc(e[0])} ${num(e[1] / tot * 100, 0)}%</span>`).join('');
        }
      }
    };
  });

  // ================= جهات الاتصال (عملاء / موردون) =================
  const CONTACT = {
    customers: { one: 'عميل', title: 'العملاء', icon: 'users', docs: 'invoices', key: 'customerId', newIc: 'user-plus' },
    suppliers: { one: 'مورد', title: 'الموردون', icon: 'truck', docs: 'purchases', key: 'supplierId', newIc: 'truck' }
  };
  const balanceOf = (type, id) => {
    const c = CONTACT[type];
    const docs = Store.all(c.docs).filter(d => d[c.key] === id && d.status !== 'draft' && d.status !== 'cancelled');
    const contact = Store.byId(type, id) || {};
    const total = docs.reduce((a, d) => a + Calc.doc(d).total, 0), paid = docs.reduce((a, d) => a + Calc.doc(d).paid, 0);
    return { total, paid, due: total - paid + (+contact.openingBalance || 0), count: docs.length, docs };
  };
  V.balanceOf = balanceOf;

  V.contactForm = (type, item, onSave) => {
    const c = CONTACT[type]; const x = item || {};
    const m = UI.modal({
      title: item ? `تعديل ${c.one}` : `${c.one} جديد`, icon: c.newIc, size: 'md',
      body: `<form class="grid-2" id="cf" novalidate>
        ${field('الاسم', `<input class="inp" name="name" required value="${esc(x.name)}" placeholder="اسم ${c.one} أو المنشأة">`, '', 'span-2')}
        ${field('رقم الجوال', `<input class="inp" name="phone" type="tel" inputmode="tel" dir="ltr" style="text-align:right" value="${esc(x.phone)}" placeholder="05xxxxxxxx">`)}
        ${field('البريد الإلكتروني', `<input class="inp" name="email" type="email" dir="ltr" style="text-align:right" value="${esc(x.email)}">`)}
        ${field('الرقم الضريبي', `<input class="inp" name="taxNumber" inputmode="numeric" value="${esc(x.taxNumber)}" placeholder="15 رقماً">`)}
        ${field('المدينة', `<input class="inp" name="city" value="${esc(x.city)}">`)}
        ${field('العنوان', `<input class="inp" name="address" value="${esc(x.address)}">`, '', 'span-2')}
        ${type === 'customers' ? field('رصيد افتتاحي', `<input class="inp" name="openingBalance" type="number" step="0.01" value="${esc(x.openingBalance || 0)}">`, 'مبلغ مستحق قبل استخدام النظام') : ''}
        ${field('ملاحظات', `<textarea class="inp" name="notes" rows="2">${esc(x.notes)}</textarea>`, '', 'span-2')}
      </form>`,
      footer: `<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" id="cfSave">${icon('check')} حفظ</button>`
    });
    $('#cfSave', m.el).onclick = () => {
      const f = $('#cf', m.el); if (!UI.validate(f)) return;
      const d = UI.formData(f); if (d.openingBalance !== undefined) d.openingBalance = +d.openingBalance || 0;
      const saved = item ? Store.update(type, item.id, d) : Store.create(type, d);
      m.close(); UI.toast(item ? 'تم حفظ التعديلات' : `تمت إضافة ${c.one}: ${saved.name}`);
      onSave ? onSave(saved) : App.render();
    };
  };
  V.customerForm = (item, cb) => V.contactForm('customers', item, cb);
  V.supplierForm = (item, cb) => V.contactForm('suppliers', item, cb);

  ['customers', 'suppliers'].forEach(type => {
    const c = CONTACT[type];
    App.route(type, () => {
      const list = Store.all(type);
      const rows = list.map(x => ({ x, b: balanceOf(type, x.id) })).sort((a, b) => b.b.due - a.b.due || a.x.name.localeCompare(b.x.name, 'ar'));
      const totalDue = rows.reduce((a, r) => a + Math.max(0, r.b.due), 0);
      const html = `
        <div class="ph"><div><h2>${c.title}</h2><p>${int(list.length)} ${c.one} · ${type === 'customers' ? 'إجمالي المستحق لك' : 'إجمالي المستحق عليك'} ${UI.moneyText(totalDue)}</p></div>
          <div class="ph-actions"><button class="btn btn-ghost" id="exp">${icon('download')}<span class="btn-label">تصدير</span></button><button class="btn btn-primary" id="add">${icon(c.newIc)}<span class="btn-label">${c.one} جديد</span></button></div></div>
        ${list.length ? `<div class="toolbar">${V.searchBox('q', `ابحث بالاسم أو الجوال…`)}</div>
        <div class="card"><div class="tbl-wrap tbl-desk"><table class="tbl"><thead><tr><th>${c.one}</th><th>التواصل</th><th>عدد الفواتير</th><th class="t-end">الإجمالي</th><th class="t-end">الرصيد المستحق</th><th></th></tr></thead><tbody id="tb"></tbody></table></div><div class="mlist" id="ml"></div></div>`
        : `<div class="card">${V.empty(c.icon, `لا يوجد ${c.title} بعد`, `أضف ${c.one} لتتمكن من إصدار الفواتير وتتبع الأرصدة.`, `<button class="btn btn-primary" id="add2">${icon('plus')} إضافة ${c.one}</button>`)}</div>`}`;
      return {
        title: c.title, html, after(view) {
          const add = () => V.contactForm(type); $('#add', view).onclick = add; const a2 = $('#add2', view); if (a2) a2.onclick = add;
          $('#exp', view).onclick = () => UI.csv(`${type}.csv`, [['الاسم', 'الجوال', 'البريد', 'الرقم الضريبي', 'المدينة', 'الإجمالي', 'المدفوع', 'المستحق'], ...rows.map(r => [r.x.name, r.x.phone, r.x.email, r.x.taxNumber, r.x.city, r.b.total.toFixed(2), r.b.paid.toFixed(2), r.b.due.toFixed(2)])]);
          const draw = () => {
            const q = ($('#q', view)?.value || '').toLowerCase();
            const f = rows.filter(r => !q || [r.x.name, r.x.phone, r.x.email, r.x.city].some(v => String(v || '').toLowerCase().includes(q)));
            const tb = $('#tb', view); if (!tb) return;
            tb.innerHTML = f.map(r => `<tr class="click" data-id="${r.x.id}"><td><div style="display:flex;gap:12px;align-items:center">${V.avatar(r.x.name, 36)}<div><span class="strong">${esc(r.x.name)}</span><span class="sub">${esc(r.x.city || r.x.taxNumber || '')}</span></div></div></td>
              <td><span dir="ltr">${esc(r.x.phone || '—')}</span><span class="sub">${esc(r.x.email || '')}</span></td><td>${int(r.b.count)}</td><td class="t-end">${money(r.b.total)}</td>
              <td class="t-end strong" style="color:${r.b.due > 0.01 ? 'var(--warn)' : 'var(--ok)'}">${money(r.b.due)}</td>
              <td><div class="row-acts">${r.x.phone ? `<a class="icon-btn" title="واتساب" href="https://wa.me/${String(r.x.phone).replace(/\D/g, '').replace(/^0/, '966')}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${icon('message-circle')}</a>` : ''}<button class="icon-btn" data-e="${r.x.id}" title="تعديل">${icon('pencil')}</button><button class="icon-btn" data-d="${r.x.id}" title="حذف">${icon('trash-2')}</button></div></td></tr>`).join('') || `<tr><td colspan="6">${V.empty('search-x', 'لا نتائج', 'جرّب كلمة بحث أخرى.')}</td></tr>`;
            $('#ml', view).innerHTML = f.map(r => `<div class="mcard" data-id="${r.x.id}">${V.avatar(r.x.name, 42)}<div class="mt"><b>${esc(r.x.name)}</b><small dir="ltr" style="text-align:right">${esc(r.x.phone || r.x.city || '')}</small></div><div class="mv">${money(r.b.due)}<small class="muted" style="font-weight:500;font-size:11px">${int(r.b.count)} فاتورة</small></div></div>`).join('') || V.empty('search-x', 'لا نتائج', 'جرّب كلمة بحث أخرى.');
            UI.paintIcons();
            $$('[data-id]', view).forEach(el => el.onclick = e => { if (e.target.closest('[data-e],[data-d]')) return; App.go(`${type}/${el.dataset.id}`); });
            $$('[data-e]', view).forEach(b => b.onclick = () => V.contactForm(type, Store.byId(type, b.dataset.e)));
            $$('[data-d]', view).forEach(b => b.onclick = async () => {
              const bal = balanceOf(type, b.dataset.d);
              if (bal.count) return UI.toast(`لا يمكن حذف ${c.one} مرتبط بفواتير`, 'warning');
              if (await UI.confirm({ title: 'حذف', message: `سيتم حذف ${c.one} نهائياً.`, ok: 'حذف', danger: true })) { Store.remove_(type, b.dataset.d); UI.toast('تم الحذف'); App.render(); }
            });
          };
          $('#q', view) && $('#q', view).addEventListener('input', draw);
          draw();
        }
      };
    });

    // كشف حساب
    App.route(`${type}/:id`, ({ id }) => {
      const x = Store.byId(type, id);
      if (!x) return App.notFound();
      const b = balanceOf(type, id);
      const entries = [];
      if (+x.openingBalance) entries.push({ date: x.createdAt.slice(0, 10), desc: 'رصيد افتتاحي', debit: +x.openingBalance, credit: 0 });
      b.docs.forEach(d => {
        entries.push({ date: d.date, desc: `${type === 'customers' ? 'فاتورة بيع' : 'فاتورة شراء'} ${d.number}`, debit: Calc.doc(d).total, credit: 0, go: `${c.docs}/${d.id}` });
        (d.payments || []).forEach(p => entries.push({ date: p.date, desc: `${type === 'customers' ? 'سند قبض' : 'سند صرف'} — ${V.methods[p.method] || ''} (${d.number})`, debit: 0, credit: +p.amount, go: `${c.docs}/${d.id}` }));
      });
      entries.sort((a, b2) => a.date.localeCompare(b2.date));
      let run = 0; entries.forEach(e => { run += e.debit - e.credit; e.bal = run; });
      const html = `
        <div class="detail-grid">
          <div class="card"><div class="card-hd"><h3>${icon('scroll-text')} كشف الحساب</h3><div style="display:flex;gap:6px"><button class="btn btn-ghost btn-sm" id="csv">${icon('download')} CSV</button><button class="btn btn-ghost btn-sm" onclick="window.print()">${icon('printer')} طباعة</button></div></div>
            <div class="card-bd print-area">${entries.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>التاريخ</th><th>البيان</th><th class="t-end">مدين</th><th class="t-end">دائن</th><th class="t-end">الرصيد</th></tr></thead><tbody>
              ${entries.map(e => `<tr ${e.go ? `class="click" onclick="App.go('${e.go}')"` : ''}><td>${date(e.date)}</td><td>${esc(e.desc)}</td><td class="t-end">${e.debit ? money(e.debit) : '—'}</td><td class="t-end" style="color:var(--ok)">${e.credit ? money(e.credit) : '—'}</td><td class="t-end strong">${money(e.bal)}</td></tr>`).join('')}
              </tbody></table></div>` : V.empty('scroll-text', 'لا توجد حركات', `لم تُسجّل أي فواتير لهذا ${c.one} بعد.`)}</div></div>
          <div class="detail-side">
            <div class="card"><div class="card-bd" style="text-align:center;padding-top:24px">${V.avatar(x.name, 64).replace('class="avatar"', 'class="avatar" style="margin:0 auto 12px;width:64px;height:64px;font-size:24px;border-radius:20px"')}
              <h3 style="font-family:var(--font-display)">${esc(x.name)}</h3><p class="muted" style="font-size:var(--text-sm)">${esc([x.city, x.taxNumber && 'ر.ض ' + x.taxNumber].filter(Boolean).join(' · '))}</p>
              <div style="display:flex;gap:8px;justify-content:center;margin-top:14px;flex-wrap:wrap">
                ${x.phone ? `<a class="btn btn-soft btn-sm" href="tel:${esc(x.phone)}">${icon('phone')} اتصال</a><a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href="https://wa.me/${String(x.phone).replace(/\D/g, '').replace(/^0/, '966')}">${icon('message-circle')} واتساب</a>` : ''}
                <button class="btn btn-ghost btn-sm" id="ed">${icon('pencil')} تعديل</button></div></div></div>
            <div class="card"><div class="card-bd">
              <div class="kv"><span>إجمالي الفواتير</span><b>${money(b.total)}</b></div><div class="kv"><span>المدفوع</span><b style="color:var(--ok)">${money(b.paid)}</b></div>
              <div class="kv"><span>الرصيد المستحق</span><b style="color:var(--warn);font-size:var(--text-lg)">${money(b.due)}</b></div>
              <button class="btn btn-primary btn-block" style="margin-top:14px" onclick="App.go('${c.docs}/new?${c.key}=${x.id}')">${icon('plus')} ${type === 'customers' ? 'فاتورة لهذا العميل' : 'فاتورة شراء'}</button></div></div>
          </div>
        </div>`;
      return { title: x.name, crumb: c.title, back: type, html, after(view) {
        $('#ed', view).onclick = () => V.contactForm(type, x);
        const cs = $('#csv', view); if (cs) cs.onclick = () => UI.csv(`statement-${x.name}.csv`, [['التاريخ', 'البيان', 'مدين', 'دائن', 'الرصيد'], ...entries.map(e => [e.date, e.desc, e.debit.toFixed(2), e.credit.toFixed(2), e.bal.toFixed(2)])]);
      } };
    });
  });

  // ================= المنتجات والخدمات =================
  V.productForm = (item, cb) => {
    const x = item || { type: 'product', unit: 'قطعة', category: 'عام', minStock: 0, stock: 0 };
    const s = Store.settings();
    const m = UI.modal({
      title: item ? 'تعديل الصنف' : 'منتج أو خدمة جديدة', icon: 'package-plus', size: 'md',
      body: `<form class="grid-2" id="pf" novalidate>
        <div class="span-2"><div class="seg" id="ptype"><button type="button" data-t="product" class="${x.type !== 'service' ? 'on' : ''}">${icon('package')} منتج (مخزون)</button><button type="button" data-t="service" class="${x.type === 'service' ? 'on' : ''}">${icon('briefcase')} خدمة</button></div><input type="hidden" name="type" value="${x.type || 'product'}"></div>
        ${field('الاسم', `<input class="inp" name="name" required value="${esc(x.name)}">`, '', 'span-2')}
        ${field('سعر البيع', `<input class="inp" name="price" type="number" step="0.01" min="0" inputmode="decimal" required value="${esc(x.price ?? '')}">`)}
        ${field('سعر التكلفة', `<input class="inp" name="cost" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(x.cost ?? '')}">`, 'لحساب هامش الربح')}
        ${field('الوحدة', `<input class="inp" name="unit" value="${esc(x.unit)}" list="units"><datalist id="units"><option>قطعة</option><option>كرتون</option><option>كيلو</option><option>متر</option><option>ساعة</option><option>خدمة</option><option>شهر</option><option>سنة</option></datalist>`)}
        ${field('التصنيف', `<input class="inp" name="category" value="${esc(x.category)}" list="cats"><datalist id="cats">${(s.productCategories || []).map(c => `<option>${esc(c)}</option>`).join('')}</datalist>`)}
        <div class="stockf" style="display:contents">
        ${field('الكمية الحالية', `<input class="inp" name="stock" type="number" step="1" inputmode="numeric" value="${esc(x.stock ?? 0)}">`)}
        ${field('حد التنبيه', `<input class="inp" name="minStock" type="number" step="1" inputmode="numeric" value="${esc(x.minStock ?? 0)}">`, 'تنبيه عند انخفاض المخزون')}</div>
        ${field('رمز الصنف (SKU)', `<input class="inp" name="sku" value="${esc(x.sku)}" dir="ltr" style="text-align:right">`)}
        ${field('نسبة الضريبة %', `<input class="inp" name="taxRate" type="number" step="0.01" placeholder="${s.invoice.taxRate} (افتراضي)" value="${esc(x.taxRate ?? '')}">`)}
        ${field('الوصف', `<textarea class="inp" name="description" rows="2">${esc(x.description)}</textarea>`, '', 'span-2')}
      </form>`,
      footer: `<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" id="pfSave">${icon('check')} حفظ</button>`
    });
    const tgl = t => { $('[name=type]', m.el).value = t; $$('#ptype button', m.el).forEach(b => b.classList.toggle('on', b.dataset.t === t)); $$('.stockf .field', m.el).forEach(f => f.style.display = t === 'service' ? 'none' : ''); };
    $$('#ptype button', m.el).forEach(b => b.onclick = () => tgl(b.dataset.t)); tgl(x.type || 'product');
    $('#pfSave', m.el).onclick = () => {
      const f = $('#pf', m.el); if (!UI.validate(f)) return;
      const d = UI.formData(f);
      ['price', 'cost', 'stock', 'minStock'].forEach(k => d[k] = +d[k] || 0);
      d.taxRate = d.taxRate === '' ? undefined : +d.taxRate;
      if (d.category && !(s.productCategories || []).includes(d.category)) Store.saveSettings({ productCategories: [...(s.productCategories || []), d.category] });
      const saved = item ? Store.update('products', item.id, d) : Store.create('products', d);
      m.close(); UI.toast(item ? 'تم حفظ الصنف' : 'تمت إضافة الصنف');
      cb ? cb(saved) : App.render();
    };
  };
  V.adjustStock = p => {
    const m = UI.modal({ title: `تعديل مخزون: ${p.name}`, icon: 'arrow-up-down', size: 'sm',
      body: `<div class="form-stack"><div class="seg" id="adj"><button class="on" data-k="in">${icon('plus')} إضافة</button><button data-k="out">${icon('minus')} صرف</button><button data-k="set">${icon('equal')} جرد</button></div>
        ${field('الكمية', `<input class="inp" id="aq" type="number" inputmode="numeric" min="0" value="1">`, `المخزون الحالي: ${int(p.stock)} ${esc(p.unit || '')}`)}</div>`,
      footer: `<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" id="aok">${icon('check')} تطبيق</button>` });
    let k = 'in'; $$('#adj button', m.el).forEach(b => b.onclick = () => { k = b.dataset.k; $$('#adj button', m.el).forEach(x => x.classList.toggle('on', x === b)); });
    $('#aok', m.el).onclick = () => { const q = +$('#aq', m.el).value || 0; const st = k === 'in' ? +p.stock + q : k === 'out' ? +p.stock - q : q; Store.update('products', p.id, { stock: st }); m.close(); UI.toast('تم تحديث المخزون'); App.render(); };
  };

  App.route('products', () => {
    const list = Store.all('products');
    const stockVal = list.filter(p => p.type !== 'service').reduce((a, p) => a + (+p.stock || 0) * (+p.cost || 0), 0);
    const low = list.filter(p => p.type !== 'service' && +p.minStock > 0 && +p.stock <= +p.minStock).length;
    const sold = {};
    Store.all('invoices').filter(d => d.status !== 'draft' && d.status !== 'cancelled').forEach(d => (d.items || []).forEach(it => { if (it.productId) sold[it.productId] = (sold[it.productId] || 0) + (+it.qty || 0); }));
    const html = `
      <div class="ph"><div><h2>المنتجات والخدمات</h2><p>${int(list.length)} صنف · قيمة المخزون ${UI.moneyText(stockVal)}${low ? ` · <b style="color:var(--warn)">${int(low)} تحت الحد</b>` : ''}</p></div>
        <div class="ph-actions"><button class="btn btn-ghost" id="exp">${icon('download')}<span class="btn-label">تصدير</span></button><button class="btn btn-primary" id="add">${icon('package-plus')}<span class="btn-label">صنف جديد</span></button></div></div>
      ${list.length ? `<div class="toolbar">${V.searchBox('q', 'ابحث بالاسم أو الرمز…')}<div class="seg" id="ft"><button class="on" data-f="all">الكل</button><button data-f="product">منتجات</button><button data-f="service">خدمات</button><button data-f="low">مخزون منخفض</button></div></div>
      <div class="card"><div class="tbl-wrap tbl-desk"><table class="tbl"><thead><tr><th>الصنف</th><th>التصنيف</th><th class="t-end">السعر</th><th class="t-end">الهامش</th><th>المخزون</th><th>المباع</th><th></th></tr></thead><tbody id="tb"></tbody></table></div><div class="mlist" id="ml"></div></div>`
      : `<div class="card">${V.empty('package', 'لا توجد أصناف بعد', 'أضف منتجاتك وخدماتك لتسريع إنشاء الفواتير وتتبع المخزون.', `<button class="btn btn-primary" id="add2">${icon('plus')} إضافة صنف</button>`)}</div>`}`;
    return { title: 'المنتجات والخدمات', html, after(view) {
      $('#add', view).onclick = () => V.productForm(); const a2 = $('#add2', view); if (a2) a2.onclick = () => V.productForm();
      $('#exp', view).onclick = () => UI.csv('products.csv', [['الاسم', 'النوع', 'الرمز', 'التصنيف', 'السعر', 'التكلفة', 'المخزون', 'الوحدة'], ...list.map(p => [p.name, p.type === 'service' ? 'خدمة' : 'منتج', p.sku, p.category, p.price, p.cost, p.stock, p.unit])]);
      let filt = 'all';
      const draw = () => {
        const q = ($('#q', view)?.value || '').toLowerCase();
        const f = list.filter(p => (!q || [p.name, p.sku, p.category].some(v => String(v || '').toLowerCase().includes(q))) && (filt === 'all' || (filt === 'low' ? p.type !== 'service' && +p.minStock > 0 && +p.stock <= +p.minStock : (p.type || 'product') === filt)));
        const stockCell = p => p.type === 'service' ? '<span class="chip">خدمة</span>' : `<span class="badge ${+p.minStock > 0 && +p.stock <= +p.minStock ? (+p.stock <= 0 ? 'b-bad' : 'b-warn') : 'b-ok'}">${int(p.stock)} ${esc(p.unit || '')}</span>`;
        const margin = p => +p.cost && +p.price ? `${num((p.price - p.cost) / p.price * 100, 0)}%` : '—';
        const tb = $('#tb', view); if (!tb) return;
        tb.innerHTML = f.map(p => `<tr><td><div style="display:flex;gap:12px;align-items:center"><span class="li-ic" style="background:var(--p-3);color:var(--p)">${icon(p.type === 'service' ? 'briefcase' : 'package')}</span><div><span class="strong">${esc(p.name)}</span><span class="sub" dir="ltr" style="text-align:right">${esc(p.sku || '')}</span></div></div></td>
          <td><span class="chip">${esc(p.category || 'عام')}</span></td><td class="t-end strong">${money(p.price)}</td><td class="t-end">${margin(p)}</td><td>${stockCell(p)}</td><td>${int(sold[p.id] || 0)}</td>
          <td><div class="row-acts">${p.type !== 'service' ? `<button class="icon-btn" data-a="${p.id}" title="تعديل المخزون">${icon('arrow-up-down')}</button>` : ''}<button class="icon-btn" data-e="${p.id}" title="تعديل">${icon('pencil')}</button><button class="icon-btn" data-d="${p.id}" title="حذف">${icon('trash-2')}</button></div></td></tr>`).join('') || `<tr><td colspan="7">${V.empty('search-x', 'لا نتائج', 'غيّر البحث أو الفلتر.')}</td></tr>`;
        $('#ml', view).innerHTML = f.map(p => `<div class="mcard" data-e="${p.id}"><span class="li-ic" style="background:var(--p-3);color:var(--p);width:42px;height:42px">${icon(p.type === 'service' ? 'briefcase' : 'package')}</span><div class="mt"><b>${esc(p.name)}</b><small>${esc(p.category || 'عام')} · هامش ${margin(p)}</small></div><div class="mv">${money(p.price)}${stockCell(p)}</div></div>`).join('') || V.empty('search-x', 'لا نتائج', 'غيّر البحث أو الفلتر.');
        UI.paintIcons();
        $$('[data-e]', view).forEach(b => b.onclick = () => V.productForm(Store.byId('products', b.dataset.e)));
        $$('[data-a]', view).forEach(b => b.onclick = () => V.adjustStock(Store.byId('products', b.dataset.a)));
        $$('[data-d]', view).forEach(b => b.onclick = async () => { if (await UI.confirm({ title: 'حذف الصنف', message: 'سيبقى الصنف ظاهراً في الفواتير السابقة.', ok: 'حذف', danger: true })) { Store.remove_('products', b.dataset.d); UI.toast('تم حذف الصنف'); App.render(); } });
      };
      $$('#ft button', view).forEach(b => b.onclick = () => { filt = b.dataset.f; $$('#ft button', view).forEach(x => x.classList.toggle('on', x === b)); draw(); });
      $('#q', view) && $('#q', view).addEventListener('input', draw);
      draw();
    } };
  });

  // ================= المصروفات =================
  V.expenseForm = (item) => {
    const s = Store.settings();
    const x = item || { date: todayISO(), method: 'cash', category: s.expenseCategories[0], taxIncluded: false };
    const m = UI.modal({
      title: item ? 'تعديل مصروف' : 'تسجيل مصروف', icon: 'credit-card', size: 'md',
      body: `<form class="grid-2" id="ef" novalidate>
        ${field('المبلغ', `<input class="inp" name="amount" type="number" step="0.01" min="0.01" inputmode="decimal" required value="${esc(x.amount ?? '')}" style="font-size:20px;font-weight:700;height:52px">`, '', 'span-2')}
        ${field('التصنيف', `<select class="inp" name="category">${s.expenseCategories.map(c => opt(c, c, x.category)).join('')}</select>`)}
        ${field('التاريخ', `<input class="inp" name="date" type="date" required value="${esc(x.date)}">`)}
        ${field('البيان', `<input class="inp" name="description" required value="${esc(x.description)}" placeholder="مثال: إيجار شهر مارس">`, '', 'span-2')}
        ${field('طريقة الدفع', `<select class="inp" name="method">${Object.entries(V.methods).map(([k, v]) => opt(k, v, x.method)).join('')}</select>`)}
        ${field('الجهة المستفيدة', `<input class="inp" name="vendor" value="${esc(x.vendor)}" list="vends"><datalist id="vends">${Store.all('suppliers').map(p => `<option>${esc(p.name)}</option>`).join('')}</datalist>`)}
        ${field('رقم المرجع', `<input class="inp" name="reference" value="${esc(x.reference)}">`)}
        <div class="field" style="justify-content:flex-end"><label class="switch"><input type="checkbox" name="taxIncluded" ${x.taxIncluded ? 'checked' : ''}><span class="tr"></span>المبلغ يشمل ضريبة ${s.invoice.taxRate}%</label></div>
        ${field('ملاحظات', `<textarea class="inp" name="notes" rows="2">${esc(x.notes)}</textarea>`, '', 'span-2')}
      </form>`,
      footer: `<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" id="efSave">${icon('check')} حفظ المصروف</button>`
    });
    $('#efSave', m.el).onclick = () => {
      const f = $('#ef', m.el); if (!UI.validate(f)) return;
      const d = UI.formData(f); d.amount = +d.amount;
      item ? Store.update('expenses', item.id, d) : Store.create('expenses', d);
      m.close(); UI.toast(item ? 'تم حفظ المصروف' : 'تم تسجيل المصروف'); App.render();
    };
  };

  App.route('expenses', () => {
    const all = Store.all('expenses').slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const month = todayISO().slice(0, 7);
    const mTotal = all.filter(e => V.monthKey(e.date) === month).reduce((a, e) => a + +e.amount, 0);
    const html = `
      <div class="ph"><div><h2>المصروفات</h2><p>${int(all.length)} مصروف · هذا الشهر ${UI.moneyText(mTotal)}</p></div>
        <div class="ph-actions"><button class="btn btn-ghost" id="exp">${icon('download')}<span class="btn-label">تصدير</span></button><button class="btn btn-primary" id="add">${icon('plus')}<span class="btn-label">مصروف جديد</span></button></div></div>
      ${all.length ? `<div class="toolbar">${V.searchBox('q', 'ابحث في المصروفات…')}<select class="inp" id="cat" style="width:auto;height:40px;font-size:var(--text-sm)"><option value="">كل التصنيفات</option>${Store.settings().expenseCategories.map(c => opt(c, c)).join('')}</select><select class="inp" id="per" style="width:auto;height:40px;font-size:var(--text-sm)"><option value="">كل الفترات</option><option value="m">هذا الشهر</option><option value="pm">الشهر الماضي</option><option value="y">هذه السنة</option></select><span class="chip" id="sum" style="margin-inline-start:auto"></span></div>
      <div class="card"><div class="tbl-wrap tbl-desk"><table class="tbl"><thead><tr><th>البيان</th><th>التصنيف</th><th>التاريخ</th><th>الدفع</th><th class="t-end">المبلغ</th><th></th></tr></thead><tbody id="tb"></tbody></table></div><div class="mlist" id="ml"></div></div>`
      : `<div class="card">${V.empty('credit-card', 'لا مصروفات بعد', 'سجّل الإيجار والرواتب والفواتير لتعرف صافي ربحك الحقيقي.', `<button class="btn btn-primary" id="add2">${icon('plus')} تسجيل مصروف</button>`)}</div>`}`;
    return { title: 'المصروفات', html, after(view) {
      $('#add', view).onclick = () => V.expenseForm(); const a2 = $('#add2', view); if (a2) a2.onclick = () => V.expenseForm();
      $('#exp', view).onclick = () => UI.csv('expenses.csv', [['التاريخ', 'البيان', 'التصنيف', 'المبلغ', 'الضريبة', 'طريقة الدفع', 'الجهة', 'المرجع'], ...all.map(e => [e.date, e.description, e.category, (+e.amount).toFixed(2), V.expTax(e).toFixed(2), V.methods[e.method] || '', e.vendor, e.reference])]);
      const draw = () => {
        const q = ($('#q', view)?.value || '').toLowerCase(), cat = $('#cat', view)?.value, per = $('#per', view)?.value;
        const d = new Date(), pm = new Date(d.getFullYear(), d.getMonth() - 1, 1).toISOString().slice(0, 7);
        const f = all.filter(e => (!q || [e.description, e.vendor, e.reference, e.category].some(v => String(v || '').toLowerCase().includes(q))) && (!cat || e.category === cat) && (!per || (per === 'm' ? V.monthKey(e.date) === month : per === 'pm' ? V.monthKey(e.date) === pm : (e.date || '').slice(0, 4) === String(d.getFullYear()))));
        const tb = $('#tb', view); if (!tb) return;
        $('#sum', view).innerHTML = `الإجمالي: <b class="tnum">${UI.moneyText(f.reduce((a, e) => a + +e.amount, 0))}</b>`;
        tb.innerHTML = f.map(e => `<tr><td><span class="strong">${esc(e.description || e.category)}</span><span class="sub">${esc(e.vendor || '')}</span></td><td><span class="chip">${esc(e.category)}</span></td><td>${date(e.date)}</td><td>${esc(V.methods[e.method] || '—')}</td><td class="t-end strong">${money(e.amount)}</td>
          <td><div class="row-acts"><button class="icon-btn" data-e="${e.id}" title="تعديل">${icon('pencil')}</button><button class="icon-btn" data-d="${e.id}" title="حذف">${icon('trash-2')}</button></div></td></tr>`).join('') || `<tr><td colspan="6">${V.empty('search-x', 'لا نتائج', 'غيّر البحث أو الفلتر.')}</td></tr>`;
        $('#ml', view).innerHTML = f.map(e => `<div class="mcard" data-e="${e.id}"><span class="li-ic" style="background:var(--bad-bg);color:var(--bad);width:42px;height:42px">${icon('receipt')}</span><div class="mt"><b>${esc(e.description || e.category)}</b><small>${esc(e.category)} · ${date(e.date)}</small></div><div class="mv">${money(e.amount)}</div></div>`).join('') || V.empty('search-x', 'لا نتائج', 'غيّر البحث أو الفلتر.');
        UI.paintIcons();
        $$('[data-e]', view).forEach(b => b.onclick = () => V.expenseForm(Store.byId('expenses', b.dataset.e)));
        $$('[data-d]', view).forEach(b => b.onclick = async () => { if (await UI.confirm({ title: 'حذف المصروف', message: 'لا يمكن التراجع عن الحذف.', ok: 'حذف', danger: true })) { Store.remove_('expenses', b.dataset.d); UI.toast('تم الحذف'); App.render(); } });
      };
      ['q', 'cat', 'per'].forEach(id => { const el = $('#' + id, view); el && el.addEventListener('input', draw); });
      draw();
    } };
  });
})();
// إصلاح خاص بصفحة العميل فقط
