/* المحاسب المالي Pro — الفواتير، عروض الأسعار، المشتريات، المدفوعات */
(function () {
  const { $, $$, esc, icon, money, num, int, date, field, opt } = UI;
  const V = App.views;

  const DOC = {
    invoices: { one: 'فاتورة', title: 'فواتير المبيعات', paperTitle: 'فاتورة ضريبية', en: 'TAX INVOICE', icon: 'receipt-text', party: 'customers', key: 'customerId', partyOne: 'العميل', stock: -1, pay: true },
    quotes: { one: 'عرض سعر', title: 'عروض الأسعار', paperTitle: 'عرض سعر', en: 'QUOTATION', icon: 'file-signature', party: 'customers', key: 'customerId', partyOne: 'العميل', stock: 0, pay: false },
    purchases: { one: 'فاتورة شراء', title: 'فواتير المشتريات', paperTitle: 'فاتورة مشتريات', en: 'PURCHASE INVOICE', icon: 'shopping-cart', party: 'suppliers', key: 'supplierId', partyOne: 'المورد', stock: 1, pay: true }
  };
  V.DOC = DOC;
  const query = () => Object.fromEntries(new URLSearchParams((location.hash.split('?')[1] || '')));
  const statusOf = (type, d) => type === 'quotes' ? Calc.quoteStatus(d) : Calc.status(d);
  const counts = d => d && d.status !== 'draft' && d.status !== 'cancelled';

  // تأثير المستند على المخزون
  function applyStock(type, oldDoc, newDoc) {
    const sign = DOC[type].stock; if (!sign) return;
    const deltas = {};
    if (oldDoc && counts(oldDoc)) (oldDoc.items || []).forEach(it => { if (it.productId) deltas[it.productId] = (deltas[it.productId] || 0) - sign * (+it.qty || 0); });
    if (newDoc && counts(newDoc)) (newDoc.items || []).forEach(it => { if (it.productId) deltas[it.productId] = (deltas[it.productId] || 0) + sign * (+it.qty || 0); });
    Object.entries(deltas).forEach(([pid, dq]) => { const p = Store.byId('products', pid); if (p && p.type !== 'service' && dq) Store.update('products', pid, { stock: (+p.stock || 0) + dq }, true); });
  }
  function saveDoc(type, id, data) {
    const old = id ? Store.byId(type, id) : null;
    const saved = id ? Store.update(type, id, data) : Store.create(type, data);
    applyStock(type, old, saved);
    return saved;
  }
  async function deleteDoc(type, id) {
    const d = Store.byId(type, id);
    if (!(await UI.confirm({ title: `حذف ${DOC[type].one}`, message: `سيتم حذف ${d.number} نهائياً${DOC[type].stock ? ' وإرجاع أثرها على المخزون' : ''}.`, ok: 'حذف', danger: true }))) return false;
    applyStock(type, d, null); Store.remove_(type, id); UI.toast('تم الحذف'); return true;
  }

  // ================= القوائم =================
  Object.keys(DOC).forEach(type => {
    const c = DOC[type];
    App.route(type, () => {
      const all = Store.all(type).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.number || '').localeCompare(a.number || ''));
      const stats = {}; all.forEach(d => { const s = statusOf(type, d); stats[s] = (stats[s] || 0) + 1; });
      const tabs = type === 'quotes' ? [['all', 'الكل'], ['sent', 'مرسلة'], ['accepted', 'مقبولة'], ['converted', 'محوّلة'], ['expired', 'منتهية'], ['draft', 'مسودات']]
        : [['all', 'الكل'], ['unpaid', 'غير مدفوعة'], ['partial', 'جزئية'], ['overdue', 'متأخرة'], ['paid', 'مدفوعة'], ['draft', 'مسودات']];
      const issued = all.filter(counts);
      const tot = issued.reduce((a, d) => a + Calc.doc(d).total, 0), due = issued.reduce((a, d) => a + Calc.doc(d).due, 0);
      const html = `
        <div class="ph"><div><h2>${c.title}</h2><p>${int(all.length)} مستند · الإجمالي ${UI.moneyText(tot)}${c.pay ? ` · المستحق ${UI.moneyText(due)}` : ''}</p></div>
          <div class="ph-actions"><button class="btn btn-ghost" id="exp">${icon('download')}<span class="btn-label">تصدير</span></button><button class="btn btn-primary" onclick="App.go('${type}/new')">${icon('plus')}<span class="btn-label">${c.one} جديدة</span></button></div></div>
        ${all.length ? `${c.pay ? `<div class="rep-kpis">
            <div class="mini"><span>الإجمالي</span><b>${money(tot)}</b></div><div class="mini"><span>${type === 'purchases' ? 'المدفوع' : 'المحصّل'}</span><b style="color:var(--ok)">${money(tot - due)}</b></div>
            <div class="mini"><span>المستحق</span><b style="color:var(--warn)">${money(due)}</b></div><div class="mini"><span>متأخرة</span><b style="color:var(--bad)">${int(stats.overdue || 0)}</b></div></div>` : ''}
          <div class="toolbar"><div class="seg" id="tabs">${tabs.map(([k, l], i) => `<button class="${i === 0 ? 'on' : ''}" data-s="${k}">${l}<span class="cnt">${int(k === 'all' ? all.length : stats[k] || 0)}</span></button>`).join('')}</div>${V.searchBox('q', `ابحث برقم المستند أو ${c.partyOne}…`)}</div>
          <div class="card"><div class="tbl-wrap tbl-desk"><table class="tbl"><thead><tr><th>الرقم</th><th>${c.partyOne}</th><th>التاريخ</th><th>${type === 'quotes' ? 'صالح حتى' : 'الاستحقاق'}</th><th class="t-end">الإجمالي</th>${c.pay ? '<th class="t-end">المتبقي</th>' : ''}<th>الحالة</th></tr></thead><tbody id="tb"></tbody></table></div><div class="mlist" id="ml"></div></div>`
        : `<div class="card">${V.empty(c.icon, `لا توجد ${c.title} بعد`, type === 'quotes' ? 'أرسل عروض أسعار احترافية وحوّلها لفواتير بضغطة.' : type === 'purchases' ? 'سجّل مشترياتك لتحديث المخزون وحساب ضريبة المدخلات.' : 'أصدر فواتير ضريبية احترافية برمز QR خلال ثوانٍ.', `<button class="btn btn-primary" onclick="App.go('${type}/new')">${icon('plus')} ${c.one} جديدة</button>`)}</div>`}`;
      return { title: c.title, html, after(view) {
        $('#exp', view).onclick = () => UI.csv(`${type}.csv`, [['الرقم', c.partyOne, 'التاريخ', 'الاستحقاق', 'قبل الضريبة', 'الضريبة', 'الإجمالي', 'المدفوع', 'المتبقي', 'الحالة'], ...all.map(d => { const t = Calc.doc(d); const p = Store.byId(c.party, d[c.key]); return [d.number, p ? p.name : '', d.date, d.dueDate || d.validUntil, t.subtotal, t.tax, t.total, t.paid, t.due, (UI.STATUS[statusOf(type, d)] || [''])[0]]; })]);
        let st = 'all';
        const draw = () => {
          const q = ($('#q', view)?.value || '').toLowerCase();
          const f = all.filter(d => (st === 'all' || statusOf(type, d) === st) && (!q || String(d.number).toLowerCase().includes(q) || String((Store.byId(c.party, d[c.key]) || {}).name || '').toLowerCase().includes(q)));
          const tb = $('#tb', view); if (!tb) return;
          tb.innerHTML = f.map(d => { const t = Calc.doc(d), p = Store.byId(c.party, d[c.key]); return `<tr class="click" data-id="${d.id}"><td class="strong" dir="ltr" style="text-align:right">${esc(d.number)}</td><td>${esc(p ? p.name : (d.partyName || 'نقدي'))}</td><td>${date(d.date)}</td><td>${date(d.dueDate || d.validUntil)}</td><td class="t-end strong">${money(t.total)}</td>${c.pay ? `<td class="t-end">${t.due > 0.004 ? money(t.due) : '—'}</td>` : ''}<td>${UI.badge(statusOf(type, d))}</td></tr>`; }).join('') || `<tr><td colspan="7">${V.empty('search-x', 'لا نتائج', 'غيّر البحث أو الفلتر.')}</td></tr>`;
          $('#ml', view).innerHTML = f.map(d => { const t = Calc.doc(d), p = Store.byId(c.party, d[c.key]); return `<div class="mcard" data-id="${d.id}">${V.avatar(p ? p.name : '؟', 42)}<div class="mt"><b>${esc(p ? p.name : (d.partyName || 'نقدي'))}</b><small dir="ltr" style="text-align:right">${esc(d.number)} · ${date(d.date, 'short')}</small></div><div class="mv">${money(t.total)}${UI.badge(statusOf(type, d))}</div></div>`; }).join('') || V.empty('search-x', 'لا نتائج', 'غيّر البحث أو الفلتر.');
          UI.paintIcons();
          $$('[data-id]', view).forEach(el => el.onclick = () => App.go(`${type}/${el.dataset.id}`));
        };
        $$('#tabs button', view).forEach(b => b.onclick = () => { st = b.dataset.s; $$('#tabs button', view).forEach(x => x.classList.toggle('on', x === b)); draw(); });
        $('#q', view) && $('#q', view).addEventListener('input', draw);
        draw();
      } };
    });

    App.route(`${type}/new`, () => editor(type, null));
    App.route(`${type}/:id/edit`, ({ id }) => editor(type, id));
    App.route(`${type}/:id`, ({ id }) => detail(type, id));
  });

  // ================= المحرر =================
  function editor(type, id) {
    const c = DOC[type], s = Store.settings();
    const existing = id ? Store.byId(type, id) : null;
    if (id && !existing) return App.notFound();
    const q = query();
    let src = null;
    if (q.from) { const [ft, fid] = q.from.split(':'); src = Store.byId(ft, fid); }
    if (q.dup) src = Store.byId(type, q.dup);
    const d = existing ? JSON.parse(JSON.stringify(existing)) : {
      number: Store.nextNumber(type), date: todayISO(),
      dueDate: type === 'quotes' ? undefined : UI.addDays(todayISO(), type === 'purchases' ? 30 : s.invoice.dueDays),
      validUntil: type === 'quotes' ? UI.addDays(todayISO(), 15) : undefined,
      [c.key]: q[c.key] || (src && src[c.key]) || '', items: src ? JSON.parse(JSON.stringify(src.items)) : [{ name: '', qty: 1, price: 0, discount: 0 }],
      discount: src ? src.discount || 0 : 0, shipping: src ? src.shipping || 0 : 0, notes: src ? src.notes || '' : '', terms: s.invoice.terms, payments: [], status: 'issued'
    };
    const parties = Store.all(c.party);
    const html = `
      <form id="docf" novalidate>
      <div class="ph"><div><h2>${existing ? `تعديل ${esc(d.number)}` : `${c.one} جديدة`}</h2><p>${src && q.from ? `محوّلة من ${esc(src.number)}` : 'املأ البيانات وستُحسب الضريبة والإجماليات تلقائياً'}</p></div>
        <div class="ph-actions"><button type="button" class="btn btn-ghost" onclick="App.back('${type}')">إلغاء</button>${type !== 'purchases' ? `<button type="button" class="btn btn-ghost" id="sDraft">${icon('file-pen-line')}<span class="btn-label">حفظ كمسودة</span></button>` : ''}<button type="submit" class="btn btn-primary">${icon('check')} ${type === 'quotes' ? 'حفظ العرض' : 'حفظ وإصدار'}</button></div></div>
      <div class="card"><div class="card-bd" style="padding-top:20px">
        <div class="doc-head">
          ${field(c.partyOne, `<div style="display:flex;gap:6px"><select class="inp" name="party" ${type === 'purchases' ? 'required' : ''}><option value="">${type === 'purchases' ? 'اختر المورد' : 'عميل نقدي (بدون اسم)'}</option>${parties.map(p => opt(p.id, p.name, d[c.key])).join('')}</select><button type="button" class="icon-btn" id="newParty" title="إضافة جديد" style="border:1px solid var(--line-2);flex:none;width:44px;height:44px">${icon('plus')}</button></div>`, '', 'span-2')}
          ${field('رقم المستند', `<input class="inp" name="number" required value="${esc(d.number)}" dir="ltr" style="text-align:right">`)}
          ${field('التاريخ', `<input class="inp" type="date" name="date" required value="${esc(d.date)}">`)}
          ${type === 'quotes' ? field('صالح حتى', `<input class="inp" type="date" name="validUntil" value="${esc(d.validUntil || '')}">`) : field('تاريخ الاستحقاق', `<input class="inp" type="date" name="dueDate" value="${esc(d.dueDate || '')}">`)}
          ${type === 'purchases' ? field('رقم فاتورة المورد', `<input class="inp" name="supplierRef" value="${esc(d.supplierRef || '')}">`) : field('رقم أمر الشراء / المرجع', `<input class="inp" name="reference" value="${esc(d.reference || '')}">`)}
          <div class="field span-2" style="justify-content:flex-end"><label class="switch"><input type="checkbox" name="inclusive" ${(d.pricesIncludeTax ?? s.invoice.pricesIncludeTax) ? 'checked' : ''}><span class="tr"></span>الأسعار شاملة الضريبة (${num(d.taxRate ?? s.invoice.taxRate, 0)}%)</label></div>
        </div>
        <div class="items"><div class="items-hd"><span>الصنف / الوصف</span><span>الكمية</span><span>السعر</span><span>الخصم</span><span style="text-align:end">الإجمالي</span><span></span></div><div id="rows"></div>
          <div class="items-add"><button type="button" class="btn btn-soft btn-sm" id="addRow">${icon('plus')} إضافة بند</button><button type="button" class="btn btn-ghost btn-sm" id="addProd">${icon('package-plus')} صنف جديد في الكتالوج</button></div></div>
        <div class="doc-foot">
          <div class="form-stack">${field('ملاحظات تظهر على المستند', `<textarea class="inp" name="notes" rows="3" placeholder="مثال: رقم الحساب البنكي، شروط التسليم…">${esc(d.notes || '')}</textarea>`)}
            ${type !== 'purchases' ? field('الشروط والأحكام', `<textarea class="inp" name="terms" rows="2">${esc(d.terms ?? s.invoice.terms)}</textarea>`) : ''}</div>
          <div class="totals" id="tots"></div>
        </div>
      </div></div>
      </form>`;

    return { title: existing ? `تعديل ${d.number}` : `${c.one} جديدة`, crumb: c.title, back: type, html, after(view) {
      const rowsEl = $('#rows', view), form = $('#docf', view);
      const products = () => Store.all('products');
      const drawRows = () => {
        rowsEl.innerHTML = d.items.map((it, i) => `<div class="item-row" data-i="${i}">
          <div class="item-name c-n"><input class="inp" data-f="name" value="${esc(it.name)}" placeholder="ابحث عن صنف أو اكتب وصفاً…" autocomplete="off"><div class="ac"></div></div>
          <div class="c-q" data-l="الكمية"><input class="inp" data-f="qty" type="number" step="any" min="0" inputmode="decimal" value="${esc(it.qty)}"></div>
          <div class="c-p" data-l="السعر"><input class="inp" data-f="price" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(it.price)}"></div>
          <div class="c-d" data-l="الخصم"><input class="inp" data-f="discount" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(it.discount || 0)}"></div>
          <div class="lt" data-lt></div>
          <button type="button" class="icon-btn c-x" data-rm title="حذف البند">${icon('trash-2')}</button></div>`).join('');
        UI.paintIcons(); bindRows(); drawTotals();
      };
      const drawTotals = () => {
        const t = Calc.doc(d);
        const rate = d.taxRate ?? s.invoice.taxRate, inc = d.pricesIncludeTax ?? s.invoice.pricesIncludeTax;
        $$('.item-row', rowsEl).forEach(r => { const it = d.items[+r.dataset.i]; const l = Calc.line(it, rate, inc); $('[data-lt]', r).innerHTML = money(l.total); });
        $('#tots', view).innerHTML = `
          <div class="r"><span class="muted">المجموع قبل الضريبة</span><b class="tnum">${money(t.subtotal + (+d.discount || 0))}</b></div>
          <div class="r"><span class="muted">خصم إضافي</span><input class="inp" type="number" step="0.01" min="0" id="dDisc" value="${esc(d.discount || 0)}"></div>
          <div class="r"><span class="muted">${esc(s.invoice.taxName)} (${num(rate, 0)}%)</span><b class="tnum">${money(t.tax)}</b></div>
          <div class="r"><span class="muted">شحن / رسوم أخرى</span><input class="inp" type="number" step="0.01" min="0" id="dShip" value="${esc(d.shipping || 0)}"></div>
          <div class="r grand"><span>الإجمالي</span><span class="v tnum">${money(t.total)}</span></div>`;
        const dd = $('#dDisc', view), ds = $('#dShip', view);
        dd.oninput = () => { d.discount = +dd.value || 0; refreshT(); }; ds.oninput = () => { d.shipping = +ds.value || 0; refreshT(); };
      };
      const refreshT = () => {
        const t = Calc.doc(d), rate = d.taxRate ?? s.invoice.taxRate, inc = d.pricesIncludeTax ?? s.invoice.pricesIncludeTax;
        $$('.item-row', rowsEl).forEach(r => { const l = Calc.line(d.items[+r.dataset.i], rate, inc); $('[data-lt]', r).innerHTML = money(l.total); });
        const rs = $$('#tots .r', view);
        rs[0].querySelector('b').innerHTML = money(t.subtotal + (+d.discount || 0)); rs[2].querySelector('b').innerHTML = money(t.tax); rs[4].querySelector('.v').innerHTML = money(t.total);
      };
      const bindRows = () => {
        $$('.item-row', rowsEl).forEach(r => {
          const i = +r.dataset.i, it = d.items[i];
          $$('[data-f]', r).forEach(inp => inp.addEventListener('input', () => { const f = inp.dataset.f; it[f] = f === 'name' ? inp.value : +inp.value || 0; if (f === 'name') it.productId = it.productId && Store.byId('products', it.productId)?.name === inp.value ? it.productId : undefined; refreshT(); }));
          $('[data-rm]', r).onclick = () => { if (d.items.length === 1) { d.items[0] = { name: '', qty: 1, price: 0, discount: 0 }; } else d.items.splice(i, 1); drawRows(); };
          // الإكمال التلقائي
          const ni = $('[data-f=name]', r), ac = $('.ac', r); let sel = -1, opts = [];
          const showAc = () => {
            const t = ni.value.trim().toLowerCase();
            opts = products().filter(p => !t || p.name.toLowerCase().includes(t) || String(p.sku || '').toLowerCase().includes(t)).slice(0, 8);
            ac.innerHTML = opts.map((p, k) => `<div data-k="${k}"><span>${esc(p.name)}${p.type !== 'service' ? ` <small>(${int(p.stock)} متاح)</small>` : ''}</span><small class="tnum">${UI.moneyText(type === 'purchases' ? p.cost || p.price : p.price)}</small></div>`).join('');
            ac.classList.toggle('show', !!opts.length); sel = -1;
            $$('[data-k]', ac).forEach(o => o.onmousedown = e => { e.preventDefault(); pick(opts[+o.dataset.k]); });
          };
          const pick = p => { it.productId = p.id; it.name = p.name; it.price = type === 'purchases' ? (+p.cost || +p.price) : +p.price; if (p.taxRate !== undefined && p.taxRate !== null) it.taxRate = p.taxRate; ac.classList.remove('show'); drawRows(); const nr = $$('.item-row', rowsEl)[i]; nr && $('[data-f=qty]', nr).select(); };
          ni.addEventListener('focus', showAc); ni.addEventListener('input', showAc);
          ni.addEventListener('blur', () => setTimeout(() => ac.classList.remove('show'), 120));
          ni.addEventListener('keydown', e => { const items = $$('[data-k]', ac); if (!items.length) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, k) => x.classList.toggle('act', k === sel)); } if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); pick(opts[sel]); } });
        });
      };
      $('#addRow', view).onclick = () => { d.items.push({ name: '', qty: 1, price: 0, discount: 0 }); drawRows(); const rs = $$('.item-row', rowsEl); $('[data-f=name]', rs[rs.length - 1]).focus(); };
      $('#addProd', view).onclick = () => V.productForm(null, p => { const empty = d.items.findIndex(x => !x.name); const it = { productId: p.id, name: p.name, qty: 1, price: type === 'purchases' ? (+p.cost || +p.price) : +p.price, discount: 0 }; if (empty >= 0) d.items[empty] = it; else d.items.push(it); drawRows(); });
      $('#newParty', view).onclick = () => V.contactForm(c.party, null, p => { const sel = $('[name=party]', view); sel.insertAdjacentHTML('beforeend', opt(p.id, p.name)); sel.value = p.id; });
      $('[name=inclusive]', view).onchange = e => { d.pricesIncludeTax = e.target.checked; refreshT(); };
      const submit = async status => {
        if (!UI.validate(form)) return UI.toast('يرجى تعبئة الحقول المطلوبة', 'error');
        const f = UI.formData(form);
        const items = d.items.filter(it => it.name && (+it.qty) > 0);
        if (!items.length) return UI.toast('أضف بنداً واحداً على الأقل بكمية صحيحة', 'error');
        if (Store.all(type).some(x => x.number === f.number && x.id !== id)) return UI.toast('رقم المستند مستخدم مسبقاً', 'error');
        if (c.stock < 0 && status !== 'draft') {
          const short = items.filter(it => { const p = it.productId && Store.byId('products', it.productId); if (!p || p.type === 'service') return false; const prevQty = existing && counts(existing) ? (existing.items || []).filter(x => x.productId === p.id).reduce((a, x) => a + +x.qty, 0) : 0; return +it.qty > (+p.stock + prevQty); });
          if (short.length && !(await UI.confirm({ title: 'مخزون غير كافٍ', message: `الكمية المطلوبة من "${short[0].name}" أكبر من المتاح. هل تريد المتابعة؟ سيصبح المخزون سالباً.`, ok: 'متابعة' }))) return;
        }
        const data = { ...d, items, number: f.number, date: f.date, [c.key]: f.party || '', notes: f.notes, terms: f.terms, reference: f.reference, supplierRef: f.supplierRef, pricesIncludeTax: f.inclusive, taxRate: d.taxRate ?? s.invoice.taxRate };
        if (type === 'quotes') { data.validUntil = f.validUntil; data.status = status === 'draft' ? 'draft' : (existing && existing.status !== 'draft' ? existing.status : 'sent'); }
        else { data.dueDate = f.dueDate; data.status = status === 'draft' ? 'draft' : (existing && existing.status === 'cancelled' ? 'cancelled' : 'issued'); }
        delete data.id; delete data.createdAt; delete data.updatedAt;
        const saved = saveDoc(type, id, data);
        if (q.from) { const [ft, fid] = q.from.split(':'); Store.update(ft, fid, { status: 'converted', convertedTo: saved.id }); }
        UI.toast(status === 'draft' ? 'تم حفظ المسودة' : `تم حفظ ${saved.number}`);
        history.replaceState(null, '', `#/${type}/${saved.id}`); App.render();
      };
      form.addEventListener('submit', e => { e.preventDefault(); submit('issued'); });
      const sd = $('#sDraft', view); if (sd) sd.onclick = () => submit('draft');
      drawRows();
    } };
  }

  // ================= الورقة (معاينة/طباعة) =================
  V.paper = (type, d) => {
    const c = DOC[type], s = Store.settings(), co = s.company, t = Calc.doc(d), st = statusOf(type, d);
    const party = Store.byId(c.party, d[c.key]);
    const rate = d.taxRate ?? s.invoice.taxRate, inc = d.pricesIncludeTax ?? s.invoice.pricesIncludeTax;
    const seller = type === 'purchases' ? party || {} : co;
    const buyer = type === 'purchases' ? co : party;
    let qr = '';
    if (type === 'invoices' && s.invoice.showQR && st !== 'draft') {
      const tlv = UI.zatcaTLV({ seller: co.name || 'المنشأة', vat: co.taxNumber || '', time: new Date((d.date || todayISO()) + 'T' + ((d.createdAt || '').slice(11, 19) || '12:00:00') + 'Z').toISOString(), total: t.total.toFixed(2), tax: t.tax.toFixed(2) });
      qr = UI.qrSVG(tlv, 3);
    }
    const stamp = { paid: 'مدفوعة', overdue: 'متأخرة', draft: 'مسودة', cancelled: 'ملغاة' }[st];
    const title = type === 'invoices' ? (buyer && buyer.taxNumber ? 'فاتورة ضريبية' : 'فاتورة ضريبية مبسطة') : c.paperTitle;
    return `<div class="paper">
      ${stamp ? `<div class="stamp ${st}">${stamp}</div>` : ''}
      <div class="pp-top">
        <div class="pp-co">${co.logo && s.invoice.showLogo ? `<img class="pp-logo" src="${co.logo}" alt="">` : `<div class="pp-logo-fallback">${esc((co.name || 'م').trim()[0])}</div>`}
          <div><h2>${esc(co.name || 'اسم المنشأة')}</h2><p>${esc(co.address || '')}${co.phone ? `<br>هاتف: <span dir="ltr">${esc(co.phone)}</span>` : ''}${co.email ? ` · ${esc(co.email)}` : ''}</p>
          <p>${co.taxNumber ? `الرقم الضريبي: <b class="tnum">${esc(co.taxNumber)}</b>` : ''}${co.crNumber ? ` · س.ت: ${esc(co.crNumber)}` : ''}</p></div></div>
        <div class="pp-title"><div class="en">${c.en}</div><h1>${title}</h1><p class="tnum" style="font-weight:700;margin-top:4px" dir="ltr">${esc(d.number)}</p></div>
      </div>
      <div class="pp-grid">
        <div><h5>${type === 'purchases' ? 'المورد' : 'فاتورة إلى'}</h5><b>${esc(party ? party.name : (type === 'purchases' ? '—' : 'عميل نقدي'))}</b>
          <p style="color:#61656c;font-size:12.5px;line-height:1.7">${party ? [party.address, party.phone && `<span dir="ltr">${esc(party.phone)}</span>`, party.taxNumber && `الرقم الضريبي: ${esc(party.taxNumber)}`].filter(Boolean).map(x => x.startsWith('<') ? x : esc(x)).join('<br>') : ''}</p></div>
        <div><h5>التفاصيل</h5><p style="color:#61656c;font-size:12.5px;line-height:1.9">تاريخ الإصدار: <b style="color:#1b1d21;white-space:nowrap">${date(d.date)}</b><br>${type === 'quotes' ? `صالح حتى: <b style="color:#1b1d21;white-space:nowrap">${date(d.validUntil)}</b>` : `تاريخ الاستحقاق: <b style="color:#1b1d21;white-space:nowrap">${date(d.dueDate)}</b>`}${d.reference ? `<br>المرجع: ${esc(d.reference)}` : ''}${d.supplierRef ? `<br>فاتورة المورد: ${esc(d.supplierRef)}` : ''}</p></div>
        ${qr ? `<div class="pp-qr">${qr}</div>` : '<div></div>'}
      </div>
      <table class="pp-tbl"><thead><tr><th>#</th><th>الوصف</th><th class="e">الكمية</th><th class="e">سعر الوحدة</th><th class="e">الخصم</th><th class="e">الضريبة</th><th class="e">الإجمالي</th></tr></thead><tbody>
        ${(d.items || []).map((it, i) => { const l = Calc.line(it, rate, inc); return `<tr><td>${int(i + 1)}</td><td><b>${esc(it.name)}</b></td><td class="e">${num(it.qty, Number.isInteger(+it.qty) ? 0 : 2)}</td><td class="e">${num(it.price)}</td><td class="e">${+it.discount ? num(it.discount) : '—'}</td><td class="e">${num(l.tax)}</td><td class="e"><b>${num(l.total)}</b></td></tr>`; }).join('')}
      </tbody></table>
      <div class="pp-sum">
        <div class="notes">${d.notes ? `<h5>ملاحظات</h5><p>${esc(d.notes).replace(/\n/g, '<br>')}</p>` : ''}${d.terms && type !== 'purchases' ? `<h5 style="margin-top:12px">الشروط والأحكام</h5><p>${esc(d.terms).replace(/\n/g, '<br>')}</p>` : ''}</div>
        <div class="pp-tot">
          <div><span>المجموع (غير شامل الضريبة)</span><b>${num(t.subtotal + (+t.discount || 0))}</b></div>
          ${t.discount ? `<div><span>الخصم</span><b>- ${num(t.discount)}</b></div>` : ''}
          <div><span>${esc(s.invoice.taxName)} ${num(rate, 0)}%</span><b>${num(t.tax)}</b></div>
          ${t.shipping ? `<div><span>شحن / رسوم</span><b>${num(t.shipping)}</b></div>` : ''}
          <div class="g"><span>الإجمالي المستحق</span><span>${money(t.total)}</span></div>
          ${c.pay && t.paid ? `<div><span>المدفوع</span><b style="color:#0e9f6e">${num(t.paid)}</b></div><div><span>المتبقي</span><b>${num(t.due)}</b></div>` : ''}
        </div>
      </div>
      <div class="pp-foot">شكراً لتعاملكم معنا · ${esc(co.name || '')} — صدرت بواسطة المحاسب المالي Pro</div>
    </div>`;
  };

  // ================= التفاصيل =================
  function detail(type, id) {
    const c = DOC[type], d = Store.byId(type, id);
    if (!d) return App.notFound();
    const t = Calc.doc(d), st = statusOf(type, d), party = Store.byId(c.party, d[c.key]);
    const pct = t.total ? Math.min(100, t.paid / t.total * 100) : 0;
    const phone = party && party.phone ? String(party.phone).replace(/\D/g, '').replace(/^0/, '966') : '';
    const msg = encodeURIComponent(`مرحباً ${party ? party.name : ''}،\n${c.paperTitle} رقم ${d.number}\nالتاريخ: ${date(d.date)}\nالإجمالي: ${UI.moneyText(t.total)}${c.pay && t.due ? `\nالمتبقي: ${UI.moneyText(t.due)}` : ''}\n\n${Store.settings().company.name || ''}`);
    const html = `
      <div class="ph no-print"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><h2 dir="ltr">${esc(d.number)}</h2>${UI.badge(st)}</div>
        <div class="ph-actions">
          <button class="btn btn-ghost" onclick="window.print()">${icon('printer')}<span class="btn-label">طباعة / PDF</span></button>
          <a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/${phone}?text=${msg}">${icon('message-circle')}<span class="btn-label">واتساب</span></a>
          ${st !== 'converted' ? `<button class="btn btn-ghost" onclick="App.go('${type}/${d.id}/edit')">${icon('pencil')}<span class="btn-label">تعديل</span></button>` : ''}
          ${c.pay && t.due > 0.004 && st !== 'draft' && st !== 'cancelled' ? `<button class="btn btn-primary" id="payBtn">${icon('hand-coins')} ${type === 'purchases' ? 'تسجيل دفعة' : 'تسجيل دفعة'}</button>` : ''}
          ${type === 'quotes' && st !== 'converted' ? `<button class="btn btn-primary" onclick="App.go('invoices/new?from=quotes:${d.id}')">${icon('repeat')} تحويل لفاتورة</button>` : ''}
          ${st === 'draft' ? `<button class="btn btn-primary" id="issue">${icon('send')} إصدار</button>` : ''}
        </div></div>
      <div class="detail-grid">
        <div class="paper-wrap print-area">${V.paper(type, d)}</div>
        <div class="detail-side no-print">
          ${c.pay ? `<div class="card"><div class="card-hd"><h3>${icon('wallet')} حالة السداد</h3></div><div class="card-bd">
            <div class="row-between"><span class="muted" style="font-size:var(--text-sm)">تم سداد ${num(pct, 0)}%</span><b>${money(t.paid)}</b></div>
            <div class="progress"><i style="width:0" data-w="${pct}"></i></div>
            <div class="kv"><span>الإجمالي</span><b>${money(t.total)}</b></div><div class="kv"><span>المتبقي</span><b style="color:${t.due > 0.004 ? 'var(--warn)' : 'var(--ok)'}">${money(t.due)}</b></div>
            ${(d.payments || []).length ? `<div class="list" style="margin-top:8px">${d.payments.map(p => `<div class="li"><span class="li-ic" style="background:var(--ok-bg);color:var(--ok)">${icon('check')}</span><div class="lt"><b>${money(p.amount)}</b><small>${date(p.date)} · ${esc(V.methods[p.method] || '')}${p.note ? ' · ' + esc(p.note) : ''}</small></div><button class="icon-btn" data-rp="${p.id}" title="حذف الدفعة">${icon('x')}</button></div>`).join('')}</div>` : ''}
          </div></div>` : ''}
          <div class="card"><div class="card-hd"><h3>${icon('info')} معلومات</h3></div><div class="card-bd">
            <div class="kv"><span>${c.partyOne}</span>${party ? `<a href="#/${c.party}/${party.id}"><b>${esc(party.name)}</b></a>` : '<b>نقدي</b>'}</div>
            <div class="kv"><span>تاريخ الإصدار</span><b>${date(d.date)}</b></div>
            <div class="kv"><span>${type === 'quotes' ? 'صالح حتى' : 'الاستحقاق'}</span><b>${date(d.dueDate || d.validUntil)}</b></div>
            <div class="kv"><span>عدد البنود</span><b>${int((d.items || []).length)}</b></div>
            ${d.convertedTo ? `<div class="kv"><span>الفاتورة الناتجة</span><a href="#/invoices/${d.convertedTo}"><b>${esc((Store.byId('invoices', d.convertedTo) || {}).number || 'عرض')}</b></a></div>` : ''}
          </div></div>
          <div class="card"><div class="card-bd" style="display:flex;flex-direction:column;gap:8px">
            <button class="btn btn-ghost btn-block" onclick="App.go('${type}/new?dup=${d.id}')">${icon('copy')} نسخ المستند</button>
            ${type === 'quotes' && !['converted', 'accepted'].includes(st) ? `<button class="btn btn-ghost btn-block" id="accept">${icon('thumbs-up')} تعليم كمقبول</button>` : ''}
            ${type === 'quotes' && !['converted', 'rejected'].includes(st) ? `<button class="btn btn-ghost btn-block" id="reject">${icon('thumbs-down')} تعليم كمرفوض</button>` : ''}
            ${type !== 'quotes' && st !== 'cancelled' && st !== 'draft' ? `<button class="btn btn-ghost btn-block" id="cancel">${icon('ban')} إلغاء المستند</button>` : ''}
            <button class="btn btn-danger-soft btn-block" id="del">${icon('trash-2')} حذف</button>
          </div></div>
        </div>
      </div>`;
    return { title: `${c.one} ${d.number}`, crumb: c.title, back: type, html, after(view) {
      requestAnimationFrame(() => $$('[data-w]', view).forEach(el => el.style.width = el.dataset.w + '%'));
      const pb = $('#payBtn', view); if (pb) pb.onclick = () => V.paymentForm(type, d.id);
      const is = $('#issue', view); if (is) is.onclick = () => { saveDoc(type, d.id, { status: type === 'quotes' ? 'sent' : 'issued' }); UI.toast('تم إصدار المستند'); App.render(); };
      const ac = $('#accept', view); if (ac) ac.onclick = () => { Store.update(type, d.id, { status: 'accepted' }); UI.toast('تم تعليم العرض كمقبول'); App.render(); };
      const rj = $('#reject', view); if (rj) rj.onclick = () => { Store.update(type, d.id, { status: 'rejected' }); UI.toast('تم تعليم العرض كمرفوض', 'info'); App.render(); };
      const cn = $('#cancel', view); if (cn) cn.onclick = async () => { if (await UI.confirm({ title: 'إلغاء المستند', message: 'سيتم استبعاده من التقارير وإرجاع أثره على المخزون.', ok: 'إلغاء المستند', danger: true })) { saveDoc(type, d.id, { status: 'cancelled' }); UI.toast('تم الإلغاء', 'info'); App.render(); } };
      $('#del', view).onclick = async () => { if (await deleteDoc(type, d.id)) App.go(type); };
      $$('[data-rp]', view).forEach(b => b.onclick = async () => { if (await UI.confirm({ title: 'حذف الدفعة', message: 'سيتم حذف هذه الدفعة من السجل.', ok: 'حذف', danger: true })) { Store.update(type, d.id, { payments: d.payments.filter(p => p.id !== b.dataset.rp) }); UI.toast('تم حذف الدفعة'); App.render(); } });
    } };
  }

  // ================= الدفعات =================
  V.paymentForm = (type, id, after) => {
    const d = Store.byId(type, id), t = Calc.doc(d);
    const m = UI.modal({
      title: `${type === 'purchases' ? 'سند صرف' : 'سند قبض'} — ${d.number}`, icon: 'hand-coins', size: 'sm',
      body: `<form class="form-stack" id="pyf" novalidate>
        <div class="row-between" style="padding:12px 14px;border-radius:12px;background:var(--surface-2)"><span class="muted" style="font-size:var(--text-sm)">المتبقي</span><b class="tnum">${money(t.due)}</b></div>
        ${field('المبلغ', `<input class="inp" name="amount" type="number" step="0.01" min="0.01" max="${t.due}" inputmode="decimal" required value="${t.due.toFixed(2)}" style="font-size:20px;font-weight:700;height:52px">`)}
        <div class="seg" id="quick"><button type="button" data-p="1">كامل المبلغ</button><button type="button" data-p=".5">النصف</button><button type="button" data-p=".25">الربع</button></div>
        <div class="grid-2">${field('التاريخ', `<input class="inp" type="date" name="date" required value="${todayISO()}">`)}${field('طريقة الدفع', `<select class="inp" name="method">${Object.entries(V.methods).map(([k, v]) => opt(k, v, 'cash')).join('')}</select>`)}</div>
        ${field('ملاحظة', `<input class="inp" name="note" placeholder="اختياري">`)}
      </form>`,
      footer: `<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" id="pyOk">${icon('check')} تسجيل الدفعة</button>`
    });
    $$('#quick button', m.el).forEach(b => b.onclick = () => $('[name=amount]', m.el).value = (t.due * +b.dataset.p).toFixed(2));
    $('#pyOk', m.el).onclick = () => {
      const f = $('#pyf', m.el); if (!UI.validate(f)) return;
      const p = UI.formData(f); p.amount = round2(Math.min(+p.amount, t.due)); p.id = Store.uid();
      if (!(p.amount > 0)) return UI.toast('أدخل مبلغاً صحيحاً', 'error');
      const updated = Store.update(type, id, { payments: [...(d.payments || []), p] });
      m.close();
      if (Calc.doc(updated).due <= 0.004) { UI.toast('تم السداد بالكامل', 'success'); UI.confetti(); } else UI.toast('تم تسجيل الدفعة');
      after ? after() : App.render();
    };
  };
  V.receivePayment = () => {
    const open = Store.all('invoices').filter(d => counts(d) && Calc.doc(d).due > 0.004).sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    if (!open.length) return UI.toast('لا توجد فواتير مستحقة حالياً', 'info');
    const m = UI.modal({ title: 'سند قبض — اختر الفاتورة', icon: 'hand-coins', size: 'md',
      body: `<div class="list">${open.map(d => { const c = Store.byId('customers', d.customerId); return `<div class="li click" data-id="${d.id}">${V.avatar(c ? c.name : '؟', 36)}<div class="lt"><b>${esc(c ? c.name : 'عميل نقدي')}</b><small dir="ltr" style="text-align:right">${esc(d.number)} · ${date(d.dueDate)}</small></div><div class="lv">${money(Calc.doc(d).due)}<div style="margin-top:4px">${UI.badge(Calc.status(d))}</div></div></div>`; }).join('')}</div>` });
    $$('[data-id]', m.el).forEach(el => el.onclick = () => { m.close(); setTimeout(() => V.paymentForm('invoices', el.dataset.id), 200); });
  };

  App.route('payments', () => {
    const rows = [];
    ['invoices', 'purchases'].forEach(type => Store.all(type).forEach(d => (d.payments || []).forEach(p => rows.push({ type, d, p, party: Store.byId(DOC[type].party, d[DOC[type].key]) }))));
    Store.all('expenses').forEach(e => rows.push({ type: 'expenses', e, p: { amount: e.amount, date: e.date, method: e.method, id: e.id } }));
    rows.sort((a, b) => (b.p.date || '').localeCompare(a.p.date || ''));
    const inSum = rows.filter(r => r.type === 'invoices').reduce((a, r) => a + +r.p.amount, 0);
    const outSum = rows.filter(r => r.type !== 'invoices').reduce((a, r) => a + +r.p.amount, 0);
    const byMethod = {}; rows.forEach(r => { const k = r.p.method || 'cash'; byMethod[k] = (byMethod[k] || 0) + (r.type === 'invoices' ? 1 : -1) * +r.p.amount; });
    const html = `
      <div class="ph"><div><h2>المقبوضات والمدفوعات</h2><p>حركة النقدية الواردة والصادرة</p></div><div class="ph-actions"><button class="btn btn-ghost" id="exp">${icon('download')}<span class="btn-label">تصدير</span></button><button class="btn btn-primary" onclick="App.views.receivePayment()">${icon('hand-coins')}<span class="btn-label">سند قبض</span></button></div></div>
      <div class="rep-kpis"><div class="mini"><span>المقبوضات</span><b style="color:var(--ok)">${money(inSum)}</b></div><div class="mini"><span>المدفوعات</span><b style="color:var(--bad)">${money(outSum)}</b></div><div class="mini"><span>صافي التدفق</span><b>${money(inSum - outSum)}</b></div><div class="mini"><span>عدد الحركات</span><b>${int(rows.length)}</b></div></div>
      <div class="toolbar"><div class="seg" id="tabs"><button class="on" data-s="all">الكل</button><button data-s="in">مقبوضات</button><button data-s="out">مدفوعات</button></div><div class="tag-list">${Object.entries(byMethod).map(([k, v]) => `<span class="chip">${esc(V.methods[k] || k)}: <b class="tnum">${UI.moneyText(v)}</b></span>`).join('')}</div></div>
      <div class="card">${rows.length ? `<div class="tbl-wrap tbl-desk"><table class="tbl"><thead><tr><th>النوع</th><th>البيان</th><th>التاريخ</th><th>الطريقة</th><th class="t-end">المبلغ</th></tr></thead><tbody id="tb"></tbody></table></div><div class="mlist" id="ml"></div>` : V.empty('wallet', 'لا توجد حركات نقدية', 'ستظهر هنا الدفعات المستلمة من العملاء والمدفوعة للموردين والمصروفات.')}</div>`;
    return { title: 'المقبوضات والمدفوعات', html, after(view) {
      $('#exp', view).onclick = () => UI.csv('cashflow.csv', [['التاريخ', 'النوع', 'البيان', 'الطريقة', 'المبلغ'], ...rows.map(r => [r.p.date, r.type === 'invoices' ? 'قبض' : 'صرف', r.e ? r.e.description : `${r.d.number} — ${r.party ? r.party.name : ''}`, V.methods[r.p.method] || '', (r.type === 'invoices' ? 1 : -1) * r.p.amount])]);
      let s = 'all';
      const draw = () => {
        const f = rows.filter(r => s === 'all' || (s === 'in' ? r.type === 'invoices' : r.type !== 'invoices'));
        const lbl = r => r.e ? (r.e.description || r.e.category) : `${r.d.number}${r.party ? ' — ' + r.party.name : ''}`;
        const kind = r => r.type === 'invoices' ? `<span class="badge b-ok">${icon('arrow-down-left')}سند قبض</span>` : r.type === 'purchases' ? `<span class="badge b-warn">${icon('arrow-up-right')}دفعة مورد</span>` : `<span class="badge b-bad">${icon('arrow-up-right')}مصروف</span>`;
        const go = r => r.e ? 'expenses' : `${r.type}/${r.d.id}`;
        const tb = $('#tb', view); if (!tb) return;
        tb.innerHTML = f.map(r => `<tr class="click" data-go="${go(r)}"><td>${kind(r)}</td><td class="strong">${esc(lbl(r))}</td><td>${date(r.p.date)}</td><td>${esc(V.methods[r.p.method] || '—')}</td><td class="t-end strong" style="color:${r.type === 'invoices' ? 'var(--ok)' : 'var(--bad)'}">${r.type === 'invoices' ? '+' : '−'} ${money(r.p.amount)}</td></tr>`).join('');
        $('#ml', view).innerHTML = f.map(r => `<div class="mcard" data-go="${go(r)}"><span class="li-ic" style="width:42px;height:42px;background:${r.type === 'invoices' ? 'var(--ok-bg)' : 'var(--bad-bg)'};color:${r.type === 'invoices' ? 'var(--ok)' : 'var(--bad)'}">${icon(r.type === 'invoices' ? 'arrow-down-left' : 'arrow-up-right')}</span><div class="mt"><b>${esc(lbl(r))}</b><small>${date(r.p.date)} · ${esc(V.methods[r.p.method] || '')}</small></div><div class="mv" style="color:${r.type === 'invoices' ? 'var(--ok)' : 'var(--bad)'}">${r.type === 'invoices' ? '+' : '−'} ${money(r.p.amount)}</div></div>`).join('');
        UI.paintIcons();
        $$('[data-go]', view).forEach(el => el.onclick = () => App.go(el.dataset.go));
      };
      $$('#tabs button', view).forEach(b => b.onclick = () => { s = b.dataset.s; $$('#tabs button', view).forEach(x => x.classList.toggle('on', x === b)); draw(); });
      draw();
    } };
  });
})();
