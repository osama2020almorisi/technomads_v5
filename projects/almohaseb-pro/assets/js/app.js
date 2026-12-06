/* المحاسب المالي Pro — النواة: السمة، المصادقة، الهيكل، التوجيه */
(function () {
  const { $, $$, esc, icon } = UI;

  const NAV = [
    { sec: 'الرئيسية' },
    { id: 'dashboard', label: 'لوحة التحكم', icon: 'layout-dashboard' },
    { sec: 'المبيعات' },
    { id: 'invoices', label: 'فواتير المبيعات', icon: 'receipt-text', badge: () => App.counts().overdue },
    { id: 'quotes', label: 'عروض الأسعار', icon: 'file-signature' },
    { id: 'payments', label: 'المقبوضات والمدفوعات', icon: 'wallet' },
    { id: 'customers', label: 'العملاء', icon: 'users' },
    { sec: 'المشتريات والمخزون' },
    { id: 'purchases', label: 'فواتير المشتريات', icon: 'shopping-cart' },
    { id: 'suppliers', label: 'الموردون', icon: 'truck' },
    { id: 'products', label: 'المنتجات والخدمات', icon: 'package', badge: () => App.counts().lowStock },
    { id: 'expenses', label: 'المصروفات', icon: 'credit-card' },
    { sec: 'التحليل والإدارة' },
    { id: 'reports', label: 'التقارير المالية', icon: 'chart-column' },
    { id: 'activity', label: 'سجل النشاط', icon: 'history' },
    { id: 'settings', label: 'الإعدادات', icon: 'settings' }
  ];
  const BN = [
    { id: 'dashboard', label: 'الرئيسية', icon: 'house' },
    { id: 'invoices', label: 'الفواتير', icon: 'receipt-text', badge: () => App.counts().overdue },
    { fab: true },
    { id: 'customers', label: 'العملاء', icon: 'users' },
    { id: 'more', label: 'المزيد', icon: 'layout-grid' }
  ];
  const QUICK = [
    { label: 'فاتورة بيع', icon: 'receipt-text', go: 'invoices/new' },
    { label: 'عرض سعر', icon: 'file-signature', go: 'quotes/new' },
    { label: 'سند قبض', icon: 'hand-coins', act: () => App.views.receivePayment && App.views.receivePayment() },
    { label: 'مصروف', icon: 'credit-card', act: () => App.views.expenseForm && App.views.expenseForm() },
    { label: 'فاتورة شراء', icon: 'shopping-cart', go: 'purchases/new' },
    { label: 'عميل جديد', icon: 'user-plus', act: () => App.views.customerForm && App.views.customerForm() },
    { label: 'منتج / خدمة', icon: 'package-plus', act: () => App.views.productForm && App.views.productForm() },
    { label: 'مورد جديد', icon: 'truck', act: () => App.views.supplierForm && App.views.supplierForm() },
    { label: 'التقارير', icon: 'chart-column', go: 'reports' }
  ];

  const routes = [];
  let current = null, charts = [];

  const App = {
    views: {},
    route(pattern, handler) {
      const keys = [];
      const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
      routes.push({ re, keys, handler });
    },
    go(path) { const h = '#/' + path.replace(/^#?\/?/, ''); if (location.hash === h) App.render(); else location.hash = h; },
    back(fallback) { if (history.length > 1 && App._navCount > 1) history.back(); else App.go(fallback || 'dashboard'); },
    chart(c) { charts.push(c); return c; },
    user() { return Store.currentUser(); },

    counts() {
      const inv = Store.all('invoices');
      const overdue = inv.filter(d => Calc.status(d) === 'overdue').length;
      const lowStock = Store.all('products').filter(p => p.type !== 'service' && p.trackStock !== false && +p.minStock > 0 && +p.stock <= +p.minStock).length;
      return { overdue, lowStock };
    },

    applyTheme() {
      const a = Store.settings().app;
      let t = a.theme || 'auto';
      if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = t;
      document.documentElement.dataset.accent = a.accent || 'emerald';
      const m = $('meta[name=theme-color]');
      if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0c7a5b';
    },

    start() {
      this.applyTheme();
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.applyTheme());
      App._navCount = 0;
      window.addEventListener('hashchange', () => { App._navCount++; this.render(); });
      document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (this.user()) this.palette(); }
        if (e.key === 'Escape') UI.closeTop();
      });
      if (!location.hash) history.replaceState(null, '', '#/dashboard');
      App._navCount = 1;
      this.render();
      this.registerSW();
      window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); App._install = e; });
      if (!Store.persistent) setTimeout(() => UI.toast('وضع المعاينة: البيانات مؤقتة ولن تُحفظ بعد إغلاق الصفحة', 'info', 5200), 900);
    },

    registerSW() {
      if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
      try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
    },

    // ================= التوجيه =================
    render() {
      const path = (location.hash || '#/dashboard').replace(/^#\/?/, '').split('?')[0] || 'dashboard';
      const user = this.user();
      charts.forEach(c => { try { c.destroy(); } catch (e) {} }); charts = [];
      while (UI.closeTop()) {}
      if (!user) { if (path !== 'login' && path !== 'register') { history.replaceState(null, '', '#/login'); } return this.renderAuth(path === 'register' ? 'register' : 'login'); }
      if (path === 'login' || path === 'register') { history.replaceState(null, '', '#/dashboard'); return this.render(); }
      if (!$('.shell')) this.renderShell();

      let match = null, params = {};
      for (const r of routes) { const m = path.match(r.re); if (m) { match = r; r.keys.forEach((k, i) => params[k] = decodeURIComponent(m[i + 1])); break; } }
      const view = $('#view');
      let out;
      try { out = match ? match.handler(params) : this.notFound(); }
      catch (err) { console.error(err); out = { title: 'خطأ', html: `<div class="card"><div class="empty"><div class="empty-art">${icon('bug')}</div><h4>حدث خطأ غير متوقع</h4><p>${esc(err.message)}</p><button class="btn btn-primary" onclick="App.go('dashboard')">العودة للرئيسية</button></div></div>` }; }
      current = out;
      const section = path.split('/')[0];
      $('#topTitle').textContent = out.title || '';
      $('#topCrumb').textContent = out.crumb || (Store.settings().company.name || 'المحاسب المالي Pro');
      $('#topBack').style.visibility = out.back ? 'visible' : 'hidden';
      $('#topBack').onclick = () => App.back(out.back);
      $('#topBrand').style.display = out.back ? 'none' : '';
      view.innerHTML = out.html;
      view.style.animation = 'none'; view.offsetHeight; view.style.animation = '';
      document.title = `${out.title || ''} — المحاسب المالي Pro`;
      this.markNav(section);
      UI.paintIcons();
      if (out.after) try { out.after(view); } catch (e) { console.error(e); }
      UI.countUp(view);
      window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    },
    notFound() { return { title: 'الصفحة غير موجودة', html: `<div class="card"><div class="empty"><div class="empty-art">${icon('map-pin-off')}</div><h4>الصفحة غير موجودة</h4><p>ربما تم نقلها أو حذفها.</p><button class="btn btn-primary" onclick="App.go('dashboard')">${icon('house')} العودة للرئيسية</button></div></div>` }; },

    markNav(section) {
      const counts = this.counts();
      $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.id === section));
      $$('.nav a .pill').forEach(p => { const n = NAV.find(x => x.id === p.parentElement.dataset.id); const v = n && n.badge ? n.badge() : 0; p.textContent = v; p.style.display = v ? '' : 'none'; });
      const bnMap = { quotes: 'invoices', payments: 'more', suppliers: 'more', purchases: 'more', products: 'more', expenses: 'more', reports: 'more', activity: 'more', settings: 'more' };
      const bnId = BN.some(b => b.id === section) ? section : bnMap[section] || '';
      $$('.bn-item').forEach(b => b.classList.toggle('on', b.dataset.id === bnId));
      $$('.bn-item .pill').forEach(p => { const v = counts.overdue; p.textContent = v; p.style.display = v ? '' : 'none'; });
      this.moveIndicator();
      const nb = $('#notifDot'); if (nb) nb.style.display = (counts.overdue + counts.lowStock) ? '' : 'none';
    },
    moveIndicator() {
      const ind = $('.bn-ind'), on = $('.bn-item.on');
      if (!ind) return;
      if (!on) { ind.style.opacity = 0; return; }
      const bn = $('.bn').getBoundingClientRect(), r = on.getBoundingClientRect();
      ind.style.opacity = 1; ind.style.width = (r.width - 8) + 'px';
      ind.style.transform = `translateX(${r.left - bn.left + 4}px)`;
      ind.style.left = '0px';
    },

    // ================= الهيكل =================
    renderShell() {
      const u = this.user(), s = Store.settings();
      const initials = (u.name || '؟').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('');
      $('#root').innerHTML = `
      <div class="shell">
        <aside class="side" aria-label="القائمة الرئيسية">
          <a class="brand" href="#/dashboard">${App.logoMark()}<span>المحاسب المالي <span style="color:var(--p)">Pro</span><small>${esc(s.company.name || 'نظام محاسبة متكامل')}</small></span></a>
          <nav class="nav">${NAV.map(n => n.sec ? `<div class="nav-sec">${n.sec}</div>` : `<a href="#/${n.id}" data-id="${n.id}">${icon(n.icon)}<span>${n.label}</span>${n.badge ? '<span class="pill" style="display:none"></span>' : ''}</a>`).join('')}</nav>
          <div class="side-foot">
            <div class="me"><div class="avatar">${esc(initials)}</div><div class="t"><div class="n">${esc(u.name)}</div><div class="e">${esc(u.email)}</div></div>
            <button class="icon-btn" title="تسجيل الخروج" aria-label="تسجيل الخروج" onclick="App.logout()">${icon('log-out')}</button></div>
          </div>
        </aside>
        <div class="main">
          <header class="top" id="top">
            <button class="icon-btn top-back" id="topBack" aria-label="رجوع">${icon('arrow-right')}</button>
            <span id="topBrand" class="top-back" style="display:none"></span>
            <div style="min-width:0"><div class="crumb" id="topCrumb"></div><h1 id="topTitle"></h1></div>
            <div class="top-search"><input class="inp" placeholder="ابحث في كل شيء…" readonly onclick="App.palette()" aria-label="بحث">${icon('search')}<span class="kbd">Ctrl K</span></div>
            <div class="top-actions" style="margin-inline-start:auto">
              <button class="icon-btn" aria-label="بحث" onclick="App.palette()" id="mSearch">${icon('search')}</button>
              <button class="icon-btn" aria-label="تبديل السمة" onclick="App.toggleTheme()">${icon('sun-moon')}</button>
              <button class="icon-btn" aria-label="التنبيهات" onclick="App.notifications()">${icon('bell')}<span class="dot" id="notifDot" style="display:none"></span></button>
            </div>
          </header>
          <main class="view" id="view"></main>
        </div>
      </div>
      <nav class="bn" id="bn" aria-label="التنقل السفلي">
        <span class="bn-ind"></span>
        ${BN.map(b => b.fab ? `<div class="fab-slot"><button class="fab" id="fab" aria-label="إنشاء جديد" onclick="App.quick()">${icon('plus')}</button></div>`
          : `<a class="bn-item" href="#/${b.id}" data-id="${b.id}">${icon(b.icon)}<span>${b.label}</span>${b.badge ? '<span class="pill" style="display:none"></span>' : ''}</a>`).join('')}
      </nav>`;
      UI.paintIcons();
      const top = $('#top');
      let lastY = 0;
      window.addEventListener('scroll', () => {
        const y = window.scrollY;
        top.classList.toggle('scrolled', y > 4);
        const bn = $('#bn'); if (bn) bn.classList.toggle('hide', y > lastY + 6 && y > 200);
        if (y < lastY - 6) bn && bn.classList.remove('hide');
        lastY = y;
      }, { passive: true });
      window.addEventListener('resize', () => this.moveIndicator());
      const ms = $('#mSearch'); if (ms) ms.style.display = matchMedia('(max-width: 900px)').matches ? '' : 'none';
    },
    logoMark(size) {
      return `<span class="brand-mark" ${size ? `style="width:${size}px;height:${size}px"` : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19V9"/><path d="M12 19V5"/><path d="M19 19v-7"/><path d="M3 21h18"/></svg></span>`;
    },

    toggleTheme() {
      const cur = document.documentElement.dataset.theme;
      Store.saveSettings({ app: { theme: cur === 'dark' ? 'light' : 'dark' } });
      this.applyTheme();
      charts.length && this.render();
    },

    quick() {
      const fab = $('#fab'); fab && fab.classList.add('open');
      const m = UI.modal({
        title: 'إنشاء جديد', icon: 'sparkles', size: 'md',
        body: `<div class="fab-sheet"><div class="qa-grid">${QUICK.map((q, i) => `<button class="qa" data-i="${i}" style="animation:rise .4s var(--ease) ${i * 0.03}s both"><span class="qi">${icon(q.icon)}</span>${q.label}</button>`).join('')}</div></div>`,
        onClose: () => fab && fab.classList.remove('open')
      });
      $$('[data-i]', m.el).forEach(b => b.onclick = () => { const q = QUICK[+b.dataset.i]; m.close(); setTimeout(() => q.go ? App.go(q.go) : q.act(), 120); });
    },

    notifications() {
      const inv = Store.all('invoices').filter(d => Calc.status(d) === 'overdue');
      const low = Store.all('products').filter(p => p.type !== 'service' && +p.minStock > 0 && +p.stock <= +p.minStock);
      const qs = Store.all('quotes').filter(q => Calc.quoteStatus(q) === 'sent' && q.validUntil && q.validUntil <= UI.addDays(todayISO(), 3));
      const items = [
        ...inv.map(d => ({ ic: 'alarm-clock', t: 'b-bad', title: `فاتورة متأخرة ${d.number}`, sub: `${(Store.byId('customers', d.customerId) || {}).name || 'عميل'} — مستحق ${UI.moneyText(Calc.doc(d).due)}`, go: 'invoices/' + d.id })),
        ...low.map(p => ({ ic: 'package-x', t: 'b-warn', title: `مخزون منخفض: ${p.name}`, sub: `المتبقي ${UI.int(p.stock)} ${p.unit || ''}`, go: 'products' })),
        ...qs.map(q => ({ ic: 'hourglass', t: 'b-info', title: `عرض سعر ينتهي قريباً ${q.number}`, sub: `صالح حتى ${UI.date(q.validUntil)}`, go: 'quotes/' + q.id }))
      ];
      const m = UI.modal({
        title: 'التنبيهات', icon: 'bell', size: 'md',
        body: items.length ? `<div class="list">${items.map((n, i) => `<div class="li click" data-g="${i}"><span class="li-ic badge ${n.t}" style="height:36px;padding:0;justify-content:center">${icon(n.ic)}</span><div class="lt"><b>${esc(n.title)}</b><small>${esc(n.sub)}</small></div>${icon('chevron-left', 'muted')}</div>`).join('')}</div>`
          : `<div class="empty sm"><div class="empty-art">${icon('bell-off')}</div><h4>لا توجد تنبيهات</h4><p>كل شيء على ما يرام.</p></div>`
      });
      $$('[data-g]', m.el).forEach(el => el.onclick = () => { m.close(); App.go(items[+el.dataset.g].go); });
    },

    palette() {
      const pages = NAV.filter(n => n.id).map(n => ({ g: 'الصفحات', l: n.label, i: n.icon, go: n.id }));
      const actions = QUICK.map(q => ({ g: 'إجراءات سريعة', l: q.label, i: q.icon, go: q.go, act: q.act }));
      const m = UI.modal({
        title: 'بحث', size: 'md',
        body: `<div class="cmd"><div class="cmd-in">${icon('search', 'muted')}<input id="cmdq" placeholder="ابحث عن فاتورة، عميل، منتج، أو صفحة…" autocomplete="off"></div><div class="cmd-res" id="cmdr"></div></div>`
      });
      m.el.querySelector('.dlg').classList.add('cmd');
      const q = $('#cmdq', m.el), res = $('#cmdr', m.el);
      let list = [], sel = 0;
      const draw = () => {
        const t = q.value.trim().toLowerCase();
        const has = s => String(s || '').toLowerCase().includes(t);
        let data = [];
        if (!t) data = [...actions.slice(0, 5), ...pages];
        else {
          data = [
            ...pages.filter(p => has(p.l)), ...actions.filter(a => has(a.l)),
            ...Store.all('invoices').filter(d => has(d.number) || has((Store.byId('customers', d.customerId) || {}).name)).slice(0, 6).map(d => ({ g: 'الفواتير', l: `${d.number} — ${(Store.byId('customers', d.customerId) || {}).name || ''}`, i: 'receipt-text', go: 'invoices/' + d.id, s: UI.moneyText(Calc.doc(d).total) })),
            ...Store.all('quotes').filter(d => has(d.number)).slice(0, 4).map(d => ({ g: 'عروض الأسعار', l: d.number, i: 'file-signature', go: 'quotes/' + d.id })),
            ...Store.all('customers').filter(c => has(c.name) || has(c.phone) || has(c.email)).slice(0, 6).map(c => ({ g: 'العملاء', l: c.name, i: 'user', go: 'customers/' + c.id, s: c.phone })),
            ...Store.all('suppliers').filter(c => has(c.name) || has(c.phone)).slice(0, 4).map(c => ({ g: 'الموردون', l: c.name, i: 'truck', go: 'suppliers/' + c.id })),
            ...Store.all('products').filter(p => has(p.name) || has(p.sku)).slice(0, 6).map(p => ({ g: 'المنتجات', l: p.name, i: 'package', go: 'products', s: UI.moneyText(p.price) })),
            ...Store.all('expenses').filter(e => has(e.description) || has(e.category)).slice(0, 4).map(e => ({ g: 'المصروفات', l: e.description || e.category, i: 'credit-card', go: 'expenses', s: UI.moneyText(e.amount) }))
          ];
        }
        list = data; sel = 0;
        let lastG = '';
        res.innerHTML = data.length ? data.map((d, i) => { const g = d.g !== lastG ? `<div class="cmd-grp">${d.g}</div>` : ''; lastG = d.g; return `${g}<div class="cmd-item ${i === 0 ? 'act' : ''}" data-k="${i}">${icon(d.i)}<span>${esc(d.l)}</span>${d.s ? `<small>${esc(d.s)}</small>` : ''}</div>`; }).join('')
          : `<div class="empty sm"><div class="empty-art">${icon('search-x')}</div><h4>لا نتائج</h4><p>جرّب كلمة أخرى.</p></div>`;
        UI.paintIcons();
        $$('[data-k]', res).forEach(el => el.onclick = () => pick(+el.dataset.k));
      };
      const pick = i => { const d = list[i]; if (!d) return; m.close(); setTimeout(() => d.go ? App.go(d.go) : d.act && d.act(), 100); };
      q.addEventListener('input', draw);
      q.addEventListener('keydown', e => {
        const items = $$('.cmd-item', res);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, i) => x.classList.toggle('act', i === sel)); items[sel] && items[sel].scrollIntoView({ block: 'nearest' }); }
        if (e.key === 'Enter') pick(sel);
      });
      draw(); setTimeout(() => q.focus(), 150);
    },

    // ================= المصادقة =================
    renderAuth(mode) {
      $('#root').innerHTML = `
      <div class="auth">
        <section class="auth-art" aria-hidden="true">
          <div class="auth-grid"></div>
          <div class="brand" style="color:#fff">${App.logoMark()}<span>المحاسب المالي Pro<small>نظام محاسبة متكامل للأعمال</small></span></div>
          <div>
            <div class="auth-hero"><h1>حساباتك واضحة، وقراراتك أسرع.</h1><p>فواتير ضريبية برمز QR، عروض أسعار، مشتريات ومخزون، مصروفات وتقارير أرباح لحظية — من الهاتف أو الحاسوب، وحتى بدون إنترنت.</p></div>
            <div class="auth-float">
              <div class="fcard fc1"><div class="k">إيرادات هذا الشهر</div><div class="v">48,250.00</div><span class="up">▲ 18.4% عن الشهر الماضي</span></div>
              <div class="fcard fc2"><div class="k">صافي الربح</div><div class="bars">${[38, 52, 44, 66, 58, 80, 92].map((h, i) => `<i style="height:${h}%;animation-delay:${i * .08}s"></i>`).join('')}</div></div>
              <div class="fcard fc3"><div class="k">فواتير مدفوعة</div><div class="v">126 من 140</div></div>
            </div>
          </div>
          <div class="auth-feats"><span>✓ ضريبة القيمة المضافة</span><span>✓ رمز QR متوافق مع زاتكا</span><span>✓ يعمل بدون إنترنت</span><span>✓ نسخ احتياطي</span></div>
        </section>
        <section class="auth-side">
          <div class="auth-card">
            <div class="auth-mobile-brand"><div class="brand">${App.logoMark(46)}<span>المحاسب المالي <span style="color:var(--p)">Pro</span><small>نظام محاسبة متكامل للأعمال</small></span></div></div>
            <div class="seg auth-tabs" role="tablist">
              <button class="${mode === 'login' ? 'on' : ''}" onclick="location.hash='#/login'">تسجيل الدخول</button>
              <button class="${mode === 'register' ? 'on' : ''}" onclick="location.hash='#/register'">حساب جديد</button>
            </div>
            <h2>${mode === 'login' ? 'مرحباً بعودتك' : 'ابدأ مجاناً خلال دقيقة'}</h2>
            <p class="sub">${mode === 'login' ? 'سجّل دخولك لمتابعة أعمالك.' : 'أنشئ حسابك واضبط شركتك، ثم أصدر أول فاتورة.'}</p>
            <div class="auth-err" id="authErr">${icon('alert-circle')}<span></span></div>
            <form id="authForm" class="form-stack" novalidate>
              ${mode === 'register' ? `
                ${UI.field('الاسم الكامل', `<div class="inp-wrap">${icon('user')}<input class="inp" name="name" required autocomplete="name" placeholder="مثال: أحمد محمد"></div>`)}
                ${UI.field('اسم المنشأة', `<div class="inp-wrap">${icon('building-2')}<input class="inp" name="company" autocomplete="organization" placeholder="اختياري"></div>`)}` : ''}
              ${UI.field('البريد الإلكتروني', `<div class="inp-wrap">${icon('mail')}<input class="inp" type="email" name="email" required autocomplete="email" inputmode="email" placeholder="name@company.com" dir="ltr" style="text-align:right"></div>`)}
              ${UI.field('كلمة المرور', `<div class="inp-wrap">${icon('lock')}<input class="inp" type="password" name="password" required minlength="${mode === 'register' ? 6 : 1}" autocomplete="${mode === 'register' ? 'new-password' : 'current-password'}" placeholder="${mode === 'register' ? '6 أحرف على الأقل' : '••••••••'}"><button type="button" class="icon-btn peek" aria-label="إظهار كلمة المرور" onclick="const i=this.previousElementSibling;i.type=i.type==='password'?'text':'password'">${icon('eye')}</button></div>`)}
              ${mode === 'register' ? UI.field('تأكيد كلمة المرور', `<div class="inp-wrap">${icon('shield-check')}<input class="inp" type="password" name="confirm" required minlength="6" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور"></div>`) : `
                <div class="row-between"><label class="switch"><input type="checkbox" name="remember" checked><span class="tr"></span>تذكرني</label>
                <a href="javascript:void(0)" onclick="App.forgot()" style="font-size:var(--text-sm)">نسيت كلمة المرور؟</a></div>`}
              <button class="btn btn-primary btn-lg btn-block" type="submit" id="authBtn">${mode === 'login' ? `${icon('log-in')} دخول` : `${icon('rocket')} إنشاء الحساب`}</button>
            </form>
            <div class="auth-alt">أو</div>
            <button class="btn btn-ghost btn-lg btn-block" onclick="App.demo()">${icon('sparkles')} تجربة فورية ببيانات نموذجية</button>
            <p class="auth-note">${icon('shield')} بياناتك محفوظة على جهازك فقط، ولا تُرسل لأي خادم.</p>
          </div>
        </section>
      </div>`;
      UI.paintIcons();
      const form = $('#authForm'), err = $('#authErr'), btn = $('#authBtn');
      const showErr = m => { err.querySelector('span').textContent = m; err.classList.remove('show'); err.offsetHeight; err.classList.add('show'); };
      form.addEventListener('submit', async e => {
        e.preventDefault(); err.classList.remove('show');
        if (!UI.validate(form)) return showErr('يرجى تعبئة الحقول المطلوبة بشكل صحيح');
        const d = UI.formData(form);
        if (mode === 'register' && d.password !== d.confirm) return showErr('كلمتا المرور غير متطابقتين');
        const html = btn.innerHTML; btn.disabled = true; btn.innerHTML = `${icon('loader-circle', 'spin')} جارٍ التحقق…`; UI.paintIcons();
        try {
          const user = mode === 'register' ? await Store.register(d) : await Store.login(d.email, d.password);
          Store.setCurrentUser(user, mode === 'register' ? true : d.remember);
          UI.toast(mode === 'register' ? `أهلاً ${user.name}، تم إنشاء حسابك` : `أهلاً بعودتك ${user.name}`);
          history.replaceState(null, '', mode === 'register' ? '#/settings' : '#/dashboard');
          $('#root').innerHTML = ''; App.render();
          if (mode === 'register') setTimeout(() => UI.toast('أكمل بيانات منشأتك لتظهر على الفواتير', 'info', 4500), 600);
        } catch (ex) { showErr(ex.message); btn.disabled = false; btn.innerHTML = html; UI.paintIcons(); }
      });
    },
    forgot() {
      UI.modal({ title: 'استعادة كلمة المرور', icon: 'key-round', size: 'sm', body: `<p class="confirm-msg">لأن بياناتك محفوظة على هذا الجهاز فقط، لا يمكن إرسال رابط استعادة. يمكنك إنشاء حساب جديد بنفس البريد بعد استيراد نسخة احتياطية، أو الدخول من الجهاز الذي أنشأت عليه الحساب.</p>`, footer: `<button class="btn btn-primary" data-close>فهمت</button>` });
    },
    async demo() {
      let u = Store.all('users').find(x => x.email === 'demo@almohaseb.pro');
      if (!u) u = await Store.register({ name: 'مستخدم تجريبي', email: 'demo@almohaseb.pro', password: 'demo1234', company: 'مؤسسة الأفق للتجارة' });
      if (!Store.all('invoices').length) App.seed();
      Store.setCurrentUser(u, true);
      history.replaceState(null, '', '#/dashboard');
      $('#root').innerHTML = ''; App.render();
      UI.toast('تم تحميل بيانات نموذجية — جرّب كل الخدمات بحرية');
    },
    async logout() {
      if (!(await UI.confirm({ title: 'تسجيل الخروج', message: 'هل تريد تسجيل الخروج من حسابك؟', ok: 'خروج', icon: 'log-out' }))) return;
      Store.setCurrentUser(null);
      $('#root').innerHTML = '';
      location.hash = '#/login';
    },

    // ================= بيانات نموذجية =================
    seed() {
      const S = Store, d = n => UI.addDays(todayISO(), -n);
      S.saveSettings({ company: { name: S.settings().company.name || 'مؤسسة الأفق للتجارة', address: 'الرياض، حي العليا، طريق الملك فهد', phone: '0501234567', email: 'info@alofuq.sa', taxNumber: '310123456700003', crNumber: '1010123456' } });
      const cs = [['شركة النخبة للمقاولات', '0551112233', 'الرياض'], ['مكتب الريادة للاستشارات', '0562223344', 'جدة'], ['متجر الياسمين', '0533334455', 'الدمام'], ['مؤسسة البناء الحديث', '0544445566', 'مكة'], ['عيادات الشفاء', '0595556677', 'المدينة'], ['مطعم البيت الشامي', '0506667788', 'الرياض']]
        .map(([name, phone, city], i) => S.create('customers', { name, phone, email: '', city, address: city, taxNumber: i % 2 ? '' : '30098765430000' + i, notes: '', openingBalance: 0 }, true));
      const sp = [['شركة التوريدات المتحدة', '0112223344'], ['مصنع الجودة للورق', '0126667788'], ['مؤسسة التقنية الذكية', '0139990011']]
        .map(([name, phone]) => S.create('suppliers', { name, phone, email: '', address: '', taxNumber: '', notes: '' }, true));
      const ps = [
        ['تصميم هوية بصرية', 'service', 3500, 0, 0, 'خدمة', 'خدمات'], ['تطوير موقع إلكتروني', 'service', 8000, 0, 0, 'خدمة', 'خدمات'], ['استضافة سنوية', 'service', 1200, 400, 0, 'سنة', 'خدمات'],
        ['طابعة ليزر HP', 'product', 1450, 1100, 14, 'قطعة', 'أجهزة'], ['ورق A4 (كرتون)', 'product', 120, 85, 6, 'كرتون', 'مستلزمات'], ['شاشة 27 بوصة', 'product', 980, 720, 9, 'قطعة', 'أجهزة'], ['حبر طابعة أصلي', 'product', 260, 170, 3, 'قطعة', 'مستلزمات']
      ].map(([name, type, price, cost, stock, unit, category], i) => S.create('products', { name, type, price, cost, stock, minStock: type === 'product' ? 5 : 0, unit, category, sku: 'SKU-' + (101 + i), description: '' }, true));
      S.saveSettings({ productCategories: ['عام', 'خدمات', 'أجهزة', 'مستلزمات'] });
      // فواتير موزعة على 6 أشهر بأحجام واقعية
      const plan = [];
      const pat = [[[1, 1], [2, 1]], [[0, 1], [6, 6]], [[3, 4], [4, 20]], [[5, 6], [6, 4]], [[1, 1]], [[0, 2], [2, 3]], [[3, 6], [5, 3]], [[1, 2], [4, 10]]];
      let k = 0;
      for (let m = 5; m >= 0; m--) {
        const cnt = m === 0 ? 4 : 5 + (m % 2);
        for (let j = 0; j < cnt; j++) { const ago = m * 30 + 27 - j * Math.floor(26 / cnt); plan.push([Math.max(0, ago - (m === 0 ? 20 : 0)), (k * 5 + j) % 6, pat[k % pat.length]]); k++; }
      }
      plan.sort((a, b) => b[0] - a[0]);
      plan.forEach(([ago, ci, its], i) => {
        const items = its.map(([pi, q]) => ({ productId: ps[pi].id, name: ps[pi].name, qty: q, price: ps[pi].price, discount: 0 }));
        const last = i >= plan.length - 4;
        const st = i === plan.length - 1 ? 'draft' : (last && i % 2) ? 'unpaid' : (i === plan.length - 6 || i === plan.length - 8) ? 'overdue' : i === plan.length - 5 ? 'partial' : 'paid';
        const doc = { number: `INV-${String(i + 1).padStart(4, '0')}`, customerId: cs[ci].id, date: d(ago), dueDate: d(ago - 14), items, discount: 0, notes: '', status: st === 'draft' ? 'draft' : 'issued', payments: [] };
        const tot = Calc.doc(doc).total;
        if (st === 'paid') doc.payments = [{ id: S.uid(), amount: tot, date: d(Math.max(0, ago - 5)), method: i % 3 ? 'bank' : 'cash', note: '' }];
        if (st === 'partial') doc.payments = [{ id: S.uid(), amount: Math.round(tot * .4), date: d(Math.max(0, ago - 3)), method: 'bank', note: 'دفعة أولى' }];
        S.create('invoices', doc, true);
      });
      [[175, 0, [[3, 10], [4, 20]]], [100, 1, [[4, 15], [6, 12]]], [45, 2, [[5, 12]]], [12, 0, [[3, 8]]]].forEach(([ago, si, its], k) => {
        const items = its.map(([pi, q]) => ({ productId: ps[pi].id, name: ps[pi].name, qty: q, price: ps[pi].cost, discount: 0 }));
        const doc = { number: `PUR-${String(k + 1).padStart(4, '0')}`, supplierId: sp[si].id, supplierRef: 'S-' + (5000 + k), date: d(ago), dueDate: d(ago - 30), items, discount: 0, notes: '', status: 'issued', payments: [] };
        if (k < 3) doc.payments = [{ id: S.uid(), amount: Calc.doc(doc).total, date: d(ago - 2), method: 'bank', note: '' }];
        S.create('purchases', doc, true);
      });
      [[0, 'sent', 5, -10], [3, 'accepted', 20, 5], [5, 'sent', 2, -3]].forEach(([ci, st, ago, valid], k) => {
        S.create('quotes', { number: `QT-${String(k + 1).padStart(4, '0')}`, customerId: cs[ci].id, date: d(ago), validUntil: d(valid), items: [{ productId: ps[1].id, name: ps[1].name, qty: 1, price: ps[1].price, discount: 500 }, { productId: ps[2].id, name: ps[2].name, qty: 1, price: ps[2].price, discount: 0 }], discount: 0, notes: '', status: st, payments: [] }, true);
      });
      const ex = [['إيجار', 'إيجار المكتب', 4500], ['رواتب', 'رواتب الموظفين', 9000], ['كهرباء ومياه', 'فاتورة الكهرباء', 620], ['إنترنت واتصالات', 'باقة الألياف البصرية', 350], ['تسويق وإعلان', 'حملة إعلانية', 1200]];
      for (let m = 5; m >= 0; m--) ex.forEach(([category, description, amount], i) => { if (m === 0 && i > 2) return; S.create('expenses', { category, description, amount: amount + (i === 2 ? (m * 37) % 140 : 0), date: d(m * 30 + 2 + i), method: i < 2 ? 'bank' : 'cash', taxIncluded: i > 1, vendor: '', reference: '', notes: '' }, true); });
      S.set('activities', []);
      S.log('create', 'invoices', { number: S.all('invoices').slice(-1)[0].number });
    }
  };

  window.App = App;
})();
