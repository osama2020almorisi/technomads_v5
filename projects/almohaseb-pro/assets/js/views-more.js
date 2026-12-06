/* المحاسب المالي Pro — التقارير، الإعدادات، السجل، قائمة المزيد */
(function () {
  const { $, $$, esc, icon, money, num, int, date, field, opt } = UI;
  const V = App.views;

  // ================= التقارير =================
  const periods = () => {
    const d = new Date(), y = d.getFullYear(), m = d.getMonth();
    const iso = x => new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const q = Math.floor(m / 3);
    return {
      month: ['هذا الشهر', iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))],
      last: ['الشهر الماضي', iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))],
      quarter: ['هذا الربع', iso(new Date(y, q * 3, 1)), iso(new Date(y, q * 3 + 3, 0))],
      year: ['هذه السنة', iso(new Date(y, 0, 1)), iso(new Date(y, 11, 31))],
      all: ['كل الفترات', '', '']
    };
  };
  let repState = { p: 'year', from: '', to: '', tab: 'pl' };

  App.route('reports', () => {
    const P = periods();
    if (repState.p !== 'custom') { repState.from = P[repState.p][1]; repState.to = P[repState.p][2]; }
    const { from, to } = repState;
    const inR = x => V.inRange(x || '', from, to);
    const inv = Store.all('invoices').filter(d => d.status !== 'draft' && d.status !== 'cancelled' && inR(d.date));
    const pur = Store.all('purchases').filter(d => d.status !== 'draft' && d.status !== 'cancelled' && inR(d.date));
    const exp = Store.all('expenses').filter(e => inR(e.date));
    const sales = inv.reduce((a, d) => a + Calc.doc(d).subtotal, 0), outTax = inv.reduce((a, d) => a + Calc.doc(d).tax, 0);
    // تكلفة البضاعة المباعة من سعر التكلفة المسجّل للصنف
    const cogs = inv.reduce((a, d) => a + (d.items || []).reduce((x, it) => { const p = it.productId && Store.byId('products', it.productId); return x + (p && p.type !== 'service' ? (+p.cost || 0) * (+it.qty || 0) : 0); }, 0), 0);
    const expNet = exp.reduce((a, e) => a + V.expNet(e), 0), expTax = exp.reduce((a, e) => a + V.expTax(e), 0);
    const purNet = pur.reduce((a, d) => a + Calc.doc(d).subtotal, 0), inTax = pur.reduce((a, d) => a + Calc.doc(d).tax, 0) + expTax;
    const gross = sales - cogs, net = gross - expNet;
    const collected = inv.reduce((a, d) => a + Calc.doc(d).paid, 0);
    const byCat = {}; exp.forEach(e => byCat[e.category || 'أخرى'] = (byCat[e.category || 'أخرى'] || 0) + V.expNet(e));

    const byCust = {}; inv.forEach(d => { const k = d.customerId || '_'; const t = Calc.doc(d); byCust[k] = byCust[k] || { n: 0, total: 0, paid: 0 }; byCust[k].n++; byCust[k].total += t.total; byCust[k].paid += t.paid; });
    const byProd = {}; inv.forEach(d => (d.items || []).forEach(it => { const k = it.productId || it.name; const l = Calc.line(it, d.taxRate ?? Store.settings().invoice.taxRate, d.pricesIncludeTax); byProd[k] = byProd[k] || { name: it.name, qty: 0, total: 0, cost: 0 }; byProd[k].qty += +it.qty || 0; byProd[k].total += l.net; const p = it.productId && Store.byId('products', it.productId); byProd[k].cost += p ? (+p.cost || 0) * (+it.qty || 0) : 0; }));
    const aging = { a: 0, b: 0, c: 0, d: 0, cur: 0 };
    const agingRows = [];
    Store.all('invoices').filter(d => d.status !== 'draft' && d.status !== 'cancelled').forEach(d => {
      const due = Calc.doc(d).due; if (due < 0.005) return;
      const days = d.dueDate ? Math.floor((Date.now() - new Date(d.dueDate + 'T00:00:00')) / 864e5) : 0;
      const b = days <= 0 ? 'cur' : days <= 30 ? 'a' : days <= 60 ? 'b' : days <= 90 ? 'c' : 'd';
      aging[b] += due; agingRows.push({ d, due, days, b });
    });

    const tabs = [['pl', 'الأرباح والخسائر', 'scale'], ['vat', 'الإقرار الضريبي', 'landmark'], ['cust', 'المبيعات حسب العميل', 'users'], ['prod', 'المبيعات حسب الصنف', 'package'], ['aging', 'أعمار الديون', 'hourglass'], ['exp', 'المصروفات', 'credit-card']];
    const pane = {
      pl: `<table class="pl"><tbody>
        <tr class="h"><td>الإيرادات</td><td></td></tr><tr class="ind"><td>صافي المبيعات (قبل الضريبة)</td><td>${money(sales)}</td></tr>
        <tr class="ind"><td>تكلفة البضاعة المباعة</td><td>(${money(cogs)})</td></tr><tr><td><b>مجمل الربح</b></td><td>${money(gross)}</td></tr>
        <tr class="h"><td>المصروفات التشغيلية</td><td></td></tr>${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr class="ind"><td>${esc(k)}</td><td>(${money(v)})</td></tr>`).join('') || '<tr class="ind"><td>لا مصروفات</td><td>—</td></tr>'}
        <tr><td><b>إجمالي المصروفات</b></td><td>(${money(expNet)})</td></tr>
        <tr class="t"><td>صافي ${net >= 0 ? 'الربح' : 'الخسارة'}</td><td style="color:${net >= 0 ? 'var(--ok)' : 'var(--bad)'}">${money(net)}</td></tr>
        <tr><td class="muted">هامش صافي الربح</td><td>${sales ? num(net / sales * 100, 1) : '0.0'}%</td></tr>
        <tr><td class="muted">مشتريات الفترة (للمخزون)</td><td>${money(purNet)}</td></tr></tbody></table>`,
      vat: `<table class="pl"><tbody>
        <tr class="h"><td>ضريبة المخرجات (المبيعات)</td><td></td></tr><tr class="ind"><td>المبيعات الخاضعة للضريبة</td><td>${money(sales)}</td></tr><tr class="ind"><td>ضريبة المبيعات المستحقة</td><td>${money(outTax)}</td></tr>
        <tr class="h"><td>ضريبة المدخلات (المشتريات والمصروفات)</td><td></td></tr><tr class="ind"><td>المشتريات الخاضعة</td><td>${money(purNet)}</td></tr><tr class="ind"><td>ضريبة المشتريات</td><td>${money(inTax - expTax)}</td></tr><tr class="ind"><td>ضريبة المصروفات القابلة للاسترداد</td><td>${money(expTax)}</td></tr>
        <tr class="t"><td>صافي الضريبة ${outTax - inTax >= 0 ? 'المستحقة للدفع' : 'القابلة للاسترداد'}</td><td>${money(Math.abs(outTax - inTax))}</td></tr></tbody></table>
        <p class="muted" style="font-size:12px;margin-top:12px">${icon('info')} تقرير استرشادي لمساعدتك في تعبئة الإقرار. راجع محاسبك قبل التقديم الرسمي.</p>`,
      cust: tableOf(['العميل', 'عدد الفواتير', 'الإجمالي', 'المحصّل', 'المتبقي'], Object.entries(byCust).sort((a, b) => b[1].total - a[1].total).map(([k, v]) => [(Store.byId('customers', k) || { name: 'عميل نقدي' }).name, int(v.n), money(v.total), money(v.paid), money(v.total - v.paid)])),
      prod: tableOf(['الصنف', 'الكمية', 'المبيعات', 'التكلفة', 'الربح'], Object.values(byProd).sort((a, b) => b.total - a.total).map(v => [v.name, num(v.qty, 0), money(v.total), money(v.cost), money(v.total - v.cost)])),
      aging: `<div class="rep-kpis" style="grid-template-columns:repeat(5,minmax(0,1fr))">${[['cur', 'غير مستحقة'], ['a', '1–30 يوم'], ['b', '31–60 يوم'], ['c', '61–90 يوم'], ['d', '+90 يوم']].map(([k, l]) => `<div class="mini"><span>${l}</span><b style="font-size:var(--text-base);${k !== 'cur' && aging[k] ? 'color:var(--bad)' : ''}">${money(aging[k], { decimals: 0 })}</b></div>`).join('')}</div>
        ${tableOf(['الفاتورة', 'العميل', 'الاستحقاق', 'أيام التأخير', 'المتبقي'], agingRows.sort((a, b) => b.days - a.days).map(r => [r.d.number, (Store.byId('customers', r.d.customerId) || { name: 'نقدي' }).name, date(r.d.dueDate), r.days > 0 ? int(r.days) : '—', money(r.due)]))}`,
      exp: tableOf(['التصنيف', 'عدد القيود', 'الصافي', 'النسبة'], Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, int(exp.filter(e => (e.category || 'أخرى') === k).length), money(v), `${num(expNet ? v / expNet * 100 : 0, 1)}%`]))
    };
    function tableOf(h, rows) { return rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${h.map((x, i) => `<th class="${i ? 't-end' : ''}">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td class="${i ? 't-end' : 'strong'}">${i ? c : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : V.empty('file-search', 'لا بيانات في هذه الفترة', 'غيّر الفترة الزمنية أو أضف معاملات.'); }

    const html = `
      <div class="ph no-print"><div><h2>التقارير المالية</h2><p>${from ? `من ${date(from)} إلى ${date(to)}` : 'كل الفترات'}</p></div>
        <div class="ph-actions"><button class="btn btn-ghost" id="csv">${icon('download')}<span class="btn-label">CSV</span></button><button class="btn btn-ghost" onclick="window.print()">${icon('printer')}<span class="btn-label">طباعة</span></button></div></div>
      <div class="toolbar no-print"><div class="seg" id="per">${Object.entries(P).map(([k, v]) => `<button data-p="${k}" class="${repState.p === k ? 'on' : ''}">${v[0]}</button>`).join('')}<button data-p="custom" class="${repState.p === 'custom' ? 'on' : ''}">مخصص</button></div>
        <div id="cust" style="display:${repState.p === 'custom' ? 'flex' : 'none'};gap:8px;align-items:center"><input class="inp" type="date" id="f" value="${from}" style="height:40px;width:auto"><span class="muted">إلى</span><input class="inp" type="date" id="t" value="${to}" style="height:40px;width:auto"></div></div>
      <div class="rep-kpis">
        <div class="mini"><span>صافي المبيعات</span><b>${money(sales)}</b></div><div class="mini"><span>المحصّل</span><b style="color:var(--ok)">${money(collected)}</b></div>
        <div class="mini"><span>المصروفات + التكلفة</span><b style="color:var(--bad)">${money(expNet + cogs)}</b></div><div class="mini"><span>صافي الربح</span><b style="color:${net >= 0 ? 'var(--ok)' : 'var(--bad)'}">${money(net)}</b></div></div>
      <div class="card print-area"><div class="card-hd no-print" style="padding-bottom:4px"><div class="seg" id="rt">${tabs.map(([k, l, ic]) => `<button data-t="${k}" class="${repState.tab === k ? 'on' : ''}">${icon(ic)}${l}</button>`).join('')}</div></div>
        <div class="card-bd"><h3 style="font-family:var(--font-display);margin-bottom:12px">${tabs.find(t => t[0] === repState.tab)[1]} <small class="muted" style="font-size:12px;font-weight:500">${esc(Store.settings().company.name || '')} · ${from ? `${date(from)} — ${date(to)}` : 'كل الفترات'}</small></h3>${pane[repState.tab]}</div></div>`;
    return { title: 'التقارير المالية', html, after(view) {
      $$('#per button', view).forEach(b => b.onclick = () => { repState.p = b.dataset.p; if (b.dataset.p === 'custom') { repState.from = repState.from || P.month[1]; repState.to = repState.to || P.month[2]; } App.render(); });
      $$('#rt button', view).forEach(b => b.onclick = () => { repState.tab = b.dataset.t; App.render(); });
      ['f', 't'].forEach(id => $('#' + id, view).onchange = () => { repState.from = $('#f', view).value; repState.to = $('#t', view).value; App.render(); });
      $('#csv', view).onclick = () => {
        const tbl = $('.card-bd table', view); if (!tbl) return UI.toast('لا توجد بيانات للتصدير', 'info');
        UI.csv(`report-${repState.tab}.csv`, $$('tr', tbl).map(tr => $$('th,td', tr).map(td => td.innerText.replace(/\s+/g, ' ').trim())));
      };
    } };
  });

  // ================= سجل النشاط =================
  App.route('activity', () => {
    const acts = Store.all('activities');
    const ent = { invoices: ['فاتورة', 'receipt-text'], quotes: ['عرض سعر', 'file-signature'], purchases: ['فاتورة شراء', 'shopping-cart'], customers: ['عميل', 'user'], suppliers: ['مورد', 'truck'], products: ['صنف', 'package'], expenses: ['مصروف', 'credit-card'] };
    const act = { create: ['إضافة', 'b-ok'], update: ['تعديل', 'b-info'], delete: ['حذف', 'b-bad'] };
    const html = `<div class="ph"><div><h2>سجل النشاط</h2><p>آخر ${int(acts.length)} عملية على النظام</p></div>${acts.length ? `<div class="ph-actions"><button class="btn btn-ghost" id="clr">${icon('eraser')}<span class="btn-label">مسح السجل</span></button></div>` : ''}</div>
      <div class="card"><div class="card-bd">${acts.length ? `<div class="list">${acts.slice(0, 150).map(a => { const e = ent[a.entity] || [a.entity, 'circle']; const x = act[a.action] || [a.action, 'b-neutral']; return `<div class="li"><span class="li-ic">${icon(e[1])}</span><div class="lt"><b>${x[0]} ${e[0]}${a.label ? ': ' + esc(a.label) : ''}</b><small>${esc(a.user || '')} · ${UI.ago(a.at)}</small></div><span class="badge ${x[1]}">${x[0]}</span></div>`; }).join('')}</div>` : V.empty('history', 'السجل فارغ', 'ستظهر هنا كل عمليات الإضافة والتعديل والحذف.')}</div></div>`;
    return { title: 'سجل النشاط', html, after(view) { const c = $('#clr', view); if (c) c.onclick = async () => { if (await UI.confirm({ title: 'مسح السجل', message: 'سيتم حذف سجل النشاط فقط دون المساس بالبيانات.', ok: 'مسح', danger: true })) { Store.set('activities', []); App.render(); } }; } };
  });

  // ================= المزيد (للهاتف) =================
  App.route('more', () => {
    const u = App.user(), c = App.counts();
    const groups = [
      ['المبيعات', [['quotes', 'عروض الأسعار', 'file-signature'], ['payments', 'المقبوضات والمدفوعات', 'wallet']]],
      ['المشتريات والمخزون', [['purchases', 'فواتير المشتريات', 'shopping-cart'], ['suppliers', 'الموردون', 'truck'], ['products', 'المنتجات والخدمات', 'package', c.lowStock], ['expenses', 'المصروفات', 'credit-card']]],
      ['التحليل والإدارة', [['reports', 'التقارير المالية', 'chart-column'], ['activity', 'سجل النشاط', 'history'], ['settings', 'الإعدادات', 'settings']]]
    ];
    const html = `
      <div class="card" style="margin-bottom:16px"><div class="card-bd" style="display:flex;align-items:center;gap:14px;padding-top:16px">${V.avatar(u.name, 52)}<div style="flex:1;min-width:0"><b style="font-size:var(--text-lg)">${esc(u.name)}</b><div class="muted" style="font-size:var(--text-sm);overflow:hidden;text-overflow:ellipsis">${esc(Store.settings().company.name || u.email)}</div></div><button class="icon-btn" onclick="App.go('settings')" aria-label="الإعدادات">${icon('settings')}</button></div></div>
      ${groups.map(([g, items]) => `<div class="nav-sec" style="padding-inline:4px">${g}</div><div class="card" style="margin-bottom:12px;padding:4px 14px">${items.map(([id, l, ic, b]) => `<div class="li click" onclick="App.go('${id}')"><span class="li-ic" style="background:var(--p-3);color:var(--p)">${icon(ic)}</span><div class="lt"><b>${l}</b></div>${b ? `<span class="badge b-warn">${int(b)}</span>` : ''}${icon('chevron-left', 'muted')}</div>`).join('')}</div>`).join('')}
      <div class="card" style="padding:4px 14px;margin-bottom:12px">
        <div class="li click" onclick="App.toggleTheme();App.render()"><span class="li-ic">${icon('sun-moon')}</span><div class="lt"><b>الوضع ${document.documentElement.dataset.theme === 'dark' ? 'الفاتح' : 'الداكن'}</b></div>${icon('chevron-left', 'muted')}</div>
        ${App._install ? `<div class="li click" id="inst"><span class="li-ic">${icon('smartphone')}</span><div class="lt"><b>تثبيت التطبيق على الهاتف</b></div>${icon('chevron-left', 'muted')}</div>` : ''}
        <div class="li click" onclick="App.logout()"><span class="li-ic" style="background:var(--bad-bg);color:var(--bad)">${icon('log-out')}</span><div class="lt"><b style="color:var(--bad)">تسجيل الخروج</b></div></div>
      </div>
      <p class="muted" style="text-align:center;font-size:12px">المحاسب المالي Pro · الإصدار 2.0</p>`;
    return { title: 'المزيد', html, after(view) { const i = $('#inst', view); if (i) i.onclick = () => App._install.prompt(); } };
  });

  // ================= الإعدادات =================
  let setTab = 'company';
  App.route('settings', () => {
    const s = Store.settings(), co = s.company, iv = s.invoice, ap = s.app, u = App.user();
    const accents = [['emerald', '#0c7a5b', 'زمردي'], ['indigo', '#4f46e5', 'نيلي'], ['violet', '#7c3aed', 'بنفسجي'], ['sky', '#0c74b8', 'سماوي'], ['rose', '#d23a5f', 'وردي'], ['amber', '#b86e00', 'كهرماني']];
    const secs = [['company', 'بيانات المنشأة', 'building-2'], ['invoice', 'الفواتير والضريبة', 'receipt-text'], ['look', 'المظهر والعملة', 'palette'], ['cats', 'التصنيفات', 'tags'], ['account', 'الحساب والأمان', 'user-cog'], ['data', 'النسخ الاحتياطي', 'database']];
    const html = `
      <div class="ph"><div><h2>الإعدادات</h2><p>خصّص النظام ليناسب منشأتك</p></div></div>
      <div class="set-grid">
        <nav class="set-nav">${secs.map(([k, l, ic]) => `<button data-s="${k}" class="${setTab === k ? 'on' : ''}">${icon(ic)}${l}</button>`).join('')}</nav>
        <div>
          <section class="set-sec ${setTab === 'company' ? 'on' : ''}" data-sec="company"><div class="card"><div class="card-hd"><h3>${icon('building-2')} بيانات المنشأة</h3></div><div class="card-bd">
            <form id="coF" class="grid-2" novalidate>
              <div class="span-2 logo-drop"><div class="logo-prev" id="lp">${co.logo ? `<img src="${co.logo}" alt="الشعار">` : icon('image-plus')}</div><div><b style="font-size:var(--text-sm)">شعار المنشأة</b><p class="hint">PNG أو JPG، يفضّل مربع بخلفية شفافة</p><div style="display:flex;gap:8px;margin-top:8px"><label class="btn btn-soft btn-sm">${icon('upload')} رفع شعار<input type="file" accept="image/*" id="logoIn" hidden></label>${co.logo ? `<button type="button" class="btn btn-ghost btn-sm" id="logoRm">إزالة</button>` : ''}</div></div></div>
              ${field('اسم المنشأة', `<input class="inp" name="name" required value="${esc(co.name)}">`, '', 'span-2')}
              ${field('الرقم الضريبي', `<input class="inp" name="taxNumber" inputmode="numeric" maxlength="15" value="${esc(co.taxNumber)}" placeholder="3XXXXXXXXXXXXX3">`, 'يظهر في الفاتورة ورمز QR')}
              ${field('السجل التجاري', `<input class="inp" name="crNumber" value="${esc(co.crNumber)}">`)}
              ${field('الهاتف', `<input class="inp" name="phone" type="tel" dir="ltr" style="text-align:right" value="${esc(co.phone)}">`)}
              ${field('البريد الإلكتروني', `<input class="inp" name="email" type="email" dir="ltr" style="text-align:right" value="${esc(co.email)}">`)}
              ${field('العنوان', `<textarea class="inp" name="address" rows="2">${esc(co.address)}</textarea>`, '', 'span-2')}
              <div class="span-2" style="display:flex;justify-content:flex-end"><button class="btn btn-primary" type="submit">${icon('check')} حفظ البيانات</button></div>
            </form></div></div></section>

          <section class="set-sec ${setTab === 'invoice' ? 'on' : ''}" data-sec="invoice"><div class="card"><div class="card-hd"><h3>${icon('receipt-text')} الفواتير والضريبة</h3></div><div class="card-bd">
            <form id="ivF" class="grid-2" novalidate>
              ${field('بادئة فواتير البيع', `<input class="inp" name="prefix" required value="${esc(iv.prefix)}" dir="ltr" style="text-align:right">`, `مثال: ${esc(Store.nextNumber('invoices'))}`)}
              ${field('بادئة عروض الأسعار', `<input class="inp" name="quotePrefix" value="${esc(iv.quotePrefix)}" dir="ltr" style="text-align:right">`)}
              ${field('بادئة فواتير الشراء', `<input class="inp" name="purchasePrefix" value="${esc(iv.purchasePrefix)}" dir="ltr" style="text-align:right">`)}
              ${field('رقم البداية', `<input class="inp" name="startingNumber" type="number" min="1" value="${esc(iv.startingNumber)}">`)}
              ${field('نسبة الضريبة %', `<input class="inp" name="taxRate" type="number" step="0.01" min="0" value="${esc(iv.taxRate)}">`)}
              ${field('اسم الضريبة', `<input class="inp" name="taxName" value="${esc(iv.taxName)}">`)}
              ${field('مدة الاستحقاق الافتراضية (يوم)', `<input class="inp" name="dueDays" type="number" min="0" value="${esc(iv.dueDays)}">`)}
              <div class="field" style="justify-content:flex-end;gap:12px">
                <label class="switch"><input type="checkbox" name="pricesIncludeTax" ${iv.pricesIncludeTax ? 'checked' : ''}><span class="tr"></span>الأسعار شاملة الضريبة افتراضياً</label></div>
              <div class="span-2" style="display:flex;gap:20px;flex-wrap:wrap">
                <label class="switch"><input type="checkbox" name="showQR" ${iv.showQR ? 'checked' : ''}><span class="tr"></span>رمز QR (زاتكا) على الفاتورة</label>
                <label class="switch"><input type="checkbox" name="showLogo" ${iv.showLogo ? 'checked' : ''}><span class="tr"></span>إظهار الشعار</label></div>
              ${field('الشروط والأحكام الافتراضية', `<textarea class="inp" name="terms" rows="3">${esc(iv.terms)}</textarea>`, '', 'span-2')}
              <div class="span-2" style="display:flex;justify-content:flex-end"><button class="btn btn-primary" type="submit">${icon('check')} حفظ الإعدادات</button></div>
            </form></div></div></section>

          <section class="set-sec ${setTab === 'look' ? 'on' : ''}" data-sec="look"><div class="card"><div class="card-hd"><h3>${icon('palette')} المظهر والعملة</h3></div><div class="card-bd">
            <div class="set-row"><div><b>السمة</b><small>فاتح، داكن، أو حسب إعداد الجهاز</small></div><div class="seg" id="thm">${[['light', 'فاتح', 'sun'], ['dark', 'داكن', 'moon'], ['auto', 'تلقائي', 'monitor-smartphone']].map(([k, l, ic]) => `<button data-v="${k}" class="${ap.theme === k ? 'on' : ''}">${icon(ic)}${l}</button>`).join('')}</div></div>
            <div class="set-row"><div><b>اللون الأساسي</b><small>يُطبّق على الواجهة والفواتير</small></div><div class="swatches">${accents.map(([k, c, l]) => `<button class="sw ${ap.accent === k ? 'on' : ''}" data-a="${k}" style="background:${c}" title="${l}" aria-label="${l}"></button>`).join('')}</div></div>
            <div class="set-row"><div><b>العملة</b><small>تظهر في كل المبالغ والفواتير</small></div><select class="inp" id="curSel" style="width:220px">${Object.entries(UI.CURRENCIES).map(([k, v]) => opt(k, `${v.name} (${v.symbol})`, co.currency)).join('')}</select></div>
            <div class="set-row"><div><b>شكل الأرقام</b><small>${num(1234.5)} أو ${new Intl.NumberFormat('ar-SA', { minimumFractionDigits: 2 }).format(1234.5)}</small></div><div class="seg" id="dig"><button data-v="latn" class="${ap.digits !== 'arab' ? 'on' : ''}">123</button><button data-v="arab" class="${ap.digits === 'arab' ? 'on' : ''}">١٢٣</button></div></div>
          </div></div></section>

          <section class="set-sec ${setTab === 'cats' ? 'on' : ''}" data-sec="cats"><div class="card"><div class="card-hd"><h3>${icon('tags')} تصنيفات المصروفات</h3></div><div class="card-bd">
            <div class="tag-list" id="tags">${s.expenseCategories.map((c, i) => `<span class="tag">${esc(c)}<button data-rm="${i}" aria-label="حذف">${icon('x')}</button></span>`).join('')}</div>
            <form id="catF" style="display:flex;gap:8px;margin-top:14px"><input class="inp" name="c" placeholder="تصنيف جديد…" required style="max-width:280px"><button class="btn btn-soft">${icon('plus')} إضافة</button></form>
          </div></div></section>

          <section class="set-sec ${setTab === 'account' ? 'on' : ''}" data-sec="account"><div class="card" style="margin-bottom:16px"><div class="card-hd"><h3>${icon('user-cog')} الملف الشخصي</h3></div><div class="card-bd">
            <form id="meF" class="grid-2" novalidate>${field('الاسم', `<input class="inp" name="name" required value="${esc(u.name)}">`)}${field('البريد الإلكتروني', `<input class="inp" name="email" type="email" required value="${esc(u.email)}" dir="ltr" style="text-align:right">`)}
            <div class="span-2" style="display:flex;justify-content:flex-end"><button class="btn btn-primary">${icon('check')} حفظ</button></div></form></div></div>
            <div class="card"><div class="card-hd"><h3>${icon('key-round')} تغيير كلمة المرور</h3></div><div class="card-bd">
            <form id="pwF" class="grid-3" novalidate>${field('الحالية', `<input class="inp" type="password" name="old" required autocomplete="current-password">`)}${field('الجديدة', `<input class="inp" type="password" name="n1" required minlength="6" autocomplete="new-password">`)}${field('تأكيد الجديدة', `<input class="inp" type="password" name="n2" required minlength="6" autocomplete="new-password">`)}
            <div class="span-all" style="display:flex;justify-content:flex-end"><button class="btn btn-primary">${icon('shield-check')} تحديث كلمة المرور</button></div></form></div></div></section>

          <section class="set-sec ${setTab === 'data' ? 'on' : ''}" data-sec="data"><div class="card"><div class="card-hd"><h3>${icon('database')} النسخ الاحتياطي والبيانات</h3></div><div class="card-bd">
            <div class="set-row"><div><b>تصدير نسخة احتياطية</b><small>ملف JSON يحتوي على كل بياناتك — احفظه في مكان آمن</small></div><button class="btn btn-primary" id="bk">${icon('download')} تصدير</button></div>
            <div class="set-row"><div><b>استعادة نسخة احتياطية</b><small>سيتم استبدال البيانات الحالية بمحتوى الملف</small></div><label class="btn btn-ghost">${icon('upload')} استيراد<input type="file" accept="application/json,.json" id="rs" hidden></label></div>
            <div class="set-row"><div><b>تحميل بيانات نموذجية</b><small>لتجربة كل الخدمات بسرعة</small></div><button class="btn btn-ghost" id="sd">${icon('sparkles')} تحميل</button></div>
            <div class="set-row"><div><b style="color:var(--bad)">مسح كل البيانات</b><small>حذف الفواتير والعملاء والمنتجات والمصروفات مع الإبقاء على حسابك</small></div><button class="btn btn-danger-soft" id="wp">${icon('trash-2')} مسح</button></div>
            <div class="set-row"><div><b>حالة التخزين</b><small>${Store.persistent ? 'البيانات محفوظة على هذا الجهاز وتعمل بدون إنترنت' : 'وضع المعاينة: التخزين مؤقت، صدّر نسخة احتياطية قبل الإغلاق'}</small></div><span class="badge ${Store.persistent ? 'b-ok' : 'b-warn'}">${icon(Store.persistent ? 'hard-drive' : 'alert-triangle')}${Store.persistent ? 'محفوظ محلياً' : 'مؤقت'}</span></div>
          </div></div></section>
        </div>
      </div>`;
    return { title: 'الإعدادات', html, after(view) {
      $$('.set-nav button', view).forEach(b => b.onclick = () => { setTab = b.dataset.s; $$('.set-nav button', view).forEach(x => x.classList.toggle('on', x === b)); $$('.set-sec', view).forEach(x => x.classList.toggle('on', x.dataset.sec === setTab)); });
      // المنشأة
      $('#logoIn', view).onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        const img = new Image(), rd = new FileReader();
        rd.onload = () => { img.onload = () => { const max = 320, sc = Math.min(1, max / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = img.width * sc; cv.height = img.height * sc; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); let data; try { data = cv.toDataURL('image/png'); } catch (er) { data = rd.result; } Store.saveSettings({ company: { logo: data } }); UI.toast('تم رفع الشعار'); App.render(); }; img.src = rd.result; };
        rd.readAsDataURL(f);
      };
      const lr = $('#logoRm', view); if (lr) lr.onclick = () => { Store.saveSettings({ company: { logo: '' } }); App.render(); };
      $('#coF', view).onsubmit = e => { e.preventDefault(); if (!UI.validate(e.target)) return; Store.saveSettings({ company: UI.formData(e.target) }); UI.toast('تم حفظ بيانات المنشأة'); const sb = $('.side .brand small'); if (sb) sb.textContent = UI.formData(e.target).name; };
      $('#ivF', view).onsubmit = e => { e.preventDefault(); if (!UI.validate(e.target)) return; const d = UI.formData(e.target); ['startingNumber', 'taxRate', 'dueDays'].forEach(k => d[k] = +d[k] || 0); Store.saveSettings({ invoice: d }); UI.toast('تم حفظ إعدادات الفواتير'); };
      // المظهر
      $$('#thm button', view).forEach(b => b.onclick = () => { Store.saveSettings({ app: { theme: b.dataset.v } }); App.applyTheme(); App.render(); });
      $$('[data-a]', view).forEach(b => b.onclick = () => { Store.saveSettings({ app: { accent: b.dataset.a } }); App.applyTheme(); App.render(); });
      $('#curSel', view).onchange = e => { const c = UI.CURRENCIES[e.target.value]; Store.saveSettings({ company: { currency: e.target.value, currencySymbol: c.symbol } }); UI.toast(`تم اعتماد ${c.name}`); };
      $$('#dig button', view).forEach(b => b.onclick = () => { Store.saveSettings({ app: { digits: b.dataset.v } }); App.render(); });
      // التصنيفات
      $$('[data-rm]', view).forEach(b => b.onclick = () => { const c = [...s.expenseCategories]; c.splice(+b.dataset.rm, 1); Store.saveSettings({ expenseCategories: c }); App.render(); });
      $('#catF', view).onsubmit = e => { e.preventDefault(); const v = e.target.c.value.trim(); if (!v) return; if (s.expenseCategories.includes(v)) return UI.toast('التصنيف موجود', 'warning'); Store.saveSettings({ expenseCategories: [...s.expenseCategories, v] }); App.render(); };
      // الحساب
      $('#meF', view).onsubmit = e => { e.preventDefault(); if (!UI.validate(e.target)) return; const d = UI.formData(e.target); d.email = d.email.toLowerCase(); if (Store.all('users').some(x => x.email === d.email && x.id !== u.id)) return UI.toast('البريد مستخدم لحساب آخر', 'error'); const nu = Store.update('users', u.id, d, true); Store.setCurrentUser(nu, true); UI.toast('تم تحديث الملف الشخصي'); $('#root').innerHTML = ''; App.render(); };
      $('#pwF', view).onsubmit = async e => { e.preventDefault(); if (!UI.validate(e.target)) return; const d = UI.formData(e.target); if (d.n1 !== d.n2) return UI.toast('كلمتا المرور غير متطابقتين', 'error'); try { await Store.changePassword(u.id, d.old, d.n1); e.target.reset(); UI.toast('تم تغيير كلمة المرور'); } catch (er) { UI.toast(er.message, 'error'); } };
      // البيانات
      $('#bk', view).onclick = () => { UI.download(`almohaseb-backup-${todayISO()}.json`, JSON.stringify(Store.exportAll(), null, 1)); UI.toast('تم تصدير النسخة الاحتياطية'); };
      $('#rs', view).onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = async () => { try { const j = JSON.parse(r.result); if (!(await UI.confirm({ title: 'استعادة نسخة', message: 'سيتم استبدال كل البيانات الحالية. هل أنت متأكد؟', ok: 'استعادة', danger: true }))) return; Store.importAll(j); App.applyTheme(); UI.toast('تمت الاستعادة بنجاح'); $('#root').innerHTML = ''; App.render(); } catch (er) { UI.toast('ملف غير صالح', 'error'); } }; r.readAsText(f); };
      $('#sd', view).onclick = async () => { if (Store.all('invoices').length && !(await UI.confirm({ title: 'بيانات نموذجية', message: 'سيتم إضافة بيانات تجريبية إلى بياناتك الحالية.', ok: 'إضافة' }))) return; App.seed(); UI.toast('تمت إضافة بيانات نموذجية'); App.go('dashboard'); };
      $('#wp', view).onclick = async () => { if (!(await UI.confirm({ title: 'مسح كل البيانات', message: 'لا يمكن التراجع. ننصح بتصدير نسخة احتياطية أولاً.', ok: 'مسح نهائي', danger: true }))) return; Store.wipe(true); UI.toast('تم مسح البيانات', 'info'); App.go('dashboard'); };
    } };
  });
})();
