/* =====================================================================
   js/ui.js
   أدوات الواجهة: التنقل بين الأقسام، المودالات، النماذج الديناميكية،
   الإشعارات المنبثقة (Toasts)، التأكيد، الترقيم، الرسوم البيانية SVG،
   الطباعة، التصدير، والمظهر
   ===================================================================== */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------
     01. أدوات DOM الأساسية
     ------------------------------------------------------------------ */
  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function byId(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function icon(name, cls) {
    return '<svg class="icon' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  }

  function setText(id, value) {
    const el = typeof id === 'string' ? byId(id) : id;
    if (el) el.textContent = value === undefined || value === null ? '—' : value;
  }

  function setHTML(id, html) {
    const el = typeof id === 'string' ? byId(id) : id;
    if (el) el.innerHTML = html;
  }

  function show(el, visible) {
    const node = typeof el === 'string' ? byId(el) : el;
    if (node) node.hidden = !visible;
  }

  function debounce(fn, wait) {
    let t = null;
    return function () {
      const args = arguments;
      const ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, wait || 200);
    };
  }

  function fillSelect(select, options, opts) {
    const el = typeof select === 'string' ? byId(select) : select;
    if (!el) return;
    const o = opts || {};
    const previous = o.keepValue !== false ? el.value : '';
    let html = '';
    if (o.placeholder !== undefined && o.placeholder !== null) {
      html += '<option value="">' + esc(o.placeholder) + '</option>';
    }
    options.forEach(function (opt) {
      const value = typeof opt === 'object' ? opt.value : opt;
      const label = typeof opt === 'object' ? opt.label : opt;
      html += '<option value="' + esc(value) + '">' + esc(label) + '</option>';
    });
    el.innerHTML = html;
    const wanted = o.value !== undefined ? o.value : previous;
    if (wanted !== undefined && $$('option', el).some(function (x) { return x.value === String(wanted); })) {
      el.value = String(wanted);
    }
  }

  /* ------------------------------------------------------------------
     02. التنسيق (الأرقام والتواريخ)
     ------------------------------------------------------------------ */
  const LOCALE = 'ar-YE-u-nu-latn';
  const HIJRI_LOCALE = 'ar-SA-u-ca-islamic-umalqura-nu-latn';

  function fmtNum(n, digits) {
    if (n === null || n === undefined || n === '' || isNaN(n)) return '—';
    return Number(n).toLocaleString('en-US', { maximumFractionDigits: digits === undefined ? 1 : digits });
  }

  function fmtPct(n) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return fmtNum(n, 1) + '%';
  }

  function toDate(value) {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return DB.parseISODate(value);
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtDate(value, style) {
    const d = toDate(value);
    if (!d) return '—';
    try {
      if (style === 'short') return d.toLocaleDateString(LOCALE, { year: 'numeric', month: '2-digit', day: '2-digit' });
      if (style === 'day') return d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
      return d.toLocaleDateString(LOCALE, { year: 'numeric', month: 'long', day: 'numeric' });
    } catch (e) {
      return DB.toISODate(d);
    }
  }

  function fmtDateTime(value) {
    const d = toDate(value);
    if (!d) return '—';
    try {
      return d.toLocaleDateString(LOCALE, { year: 'numeric', month: 'short', day: 'numeric' }) + ' - ' +
        d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return d.toISOString();
    }
  }

  function fmtHijri(value) {
    const d = toDate(value);
    if (!d) return '—';
    try {
      return d.toLocaleDateString(HIJRI_LOCALE, { year: 'numeric', month: 'long', day: 'numeric' });
    } catch (e) {
      return '—';
    }
  }

  function fmtWeekday(value) {
    const d = toDate(value);
    if (!d) return '';
    try { return d.toLocaleDateString(LOCALE, { weekday: 'long' }); } catch (e) { return ''; }
  }

  function relativeTime(value) {
    const d = toDate(value);
    if (!d) return '—';
    const diff = Math.round((Date.now() - d.getTime()) / 1000);
    if (diff < 45) return 'الآن';
    if (diff < 3600) {
      const m = Math.round(diff / 60);
      return 'منذ ' + (m <= 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : m + (m <= 10 ? ' دقائق' : ' دقيقة'));
    }
    if (diff < 86400) {
      const h = Math.round(diff / 3600);
      return 'منذ ' + (h <= 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h + (h <= 10 ? ' ساعات' : ' ساعة'));
    }
    const days = Math.round(diff / 86400);
    if (days === 1) return 'أمس';
    if (days === 2) return 'منذ يومين';
    if (days <= 10) return 'منذ ' + days + ' أيام';
    if (days < 30) return 'منذ ' + days + ' يوماً';
    return fmtDate(d);
  }

  function fmtBytes(bytes) {
    if (!bytes) return '0 بايت';
    if (bytes < 1024) return bytes + ' بايت';
    if (bytes < 1024 * 1024) return fmtNum(bytes / 1024, 1) + ' كيلوبايت';
    return fmtNum(bytes / (1024 * 1024), 2) + ' ميجابايت';
  }

  function initials(name) {
    const parts = String(name || '').replace(/^(أ\.|د\.|م\.)\s*/, '').trim().split(/\s+/);
    if (!parts[0]) return 'م';
    return parts[0].charAt(0);
  }

  function shortName(name) {
    const parts = String(name || '').trim().split(/\s+/);
    if (parts.length <= 2) return parts.join(' ');
    return parts[0] + ' ' + parts[parts.length - 1];
  }

  /* ------------------------------------------------------------------
     03. عناصر HTML جاهزة
     ------------------------------------------------------------------ */
  const AVATAR_TONES = ['primary', 'accent', 'info', 'success', 'warning'];

  function avatarTone(seed) {
    const s = String(seed || '');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return AVATAR_TONES[h % AVATAR_TONES.length];
  }

  function avatar(name, size, seed) {
    const tone = avatarTone(seed || name);
    return '<span class="avatar' + (size ? ' avatar-' + size : '') + '" data-tone="' + tone + '">' + esc(initials(name)) + '</span>';
  }

  function cellUser(name, sub, seed) {
    return '<div class="cell-user">' + avatar(name, 'sm', seed) +
      '<div class="cell-user-text"><strong>' + esc(name) + '</strong>' +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div></div>';
  }

  function badge(text, tone, extraAttr) {
    return '<span class="badge' + (tone ? ' badge-' + tone : '') + '"' + (extraAttr || '') + '>' + esc(text) + '</span>';
  }

  function statusBadge(status, labels) {
    const tones = {
      active: 'success', disabled: 'danger', inactive: 'danger',
      leave: 'warning', transferred: 'info', withdrawn: 'danger'
    };
    return badge((labels && labels[status]) || status || '—', tones[status] || '');
  }

  function typeBadge(type) {
    return '<span class="badge" data-type="' + esc(type) + '">' + esc(type || '—') + '</span>';
  }

  function actionBtn(action, iconName, title, tone, id) {
    return '<button type="button" class="action-btn" data-action="' + action + '"' +
      (id ? ' data-id="' + esc(id) + '"' : '') +
      (tone ? ' data-tone="' + tone + '"' : '') +
      ' title="' + esc(title) + '" aria-label="' + esc(title) + '">' + icon(iconName) + '</button>';
  }

  function miniProgress(rate) {
    if (rate === null || rate === undefined) return '<span class="muted">—</span>';
    const tone = rate >= 90 ? 'success' : rate >= 80 ? 'warning' : 'danger';
    return '<div class="mini-progress"><div class="progress" data-tone="' + tone + '"><span class="progress-bar" style="width:' +
      Math.max(0, Math.min(100, rate)) + '%"></span></div><span>' + fmtPct(rate) + '</span></div>';
  }

  function gradeBadge(total) {
    const label = DB.gradeLabel(total);
    return '<span class="grade-badge" data-grade="' + esc(label) + '">' + esc(label) + '</span>';
  }

  function emptyRow(colspan, text) {
    return '<tr><td colspan="' + colspan + '" class="text-center muted">' + esc(text || 'لا توجد بيانات') + '</td></tr>';
  }

  function infoRows(pairs) {
    return pairs.map(function (p) {
      return '<div><dt>' + esc(p[0]) + '</dt><dd' + (p[2] ? ' dir="' + p[2] + '"' : '') + '>' +
        (p[1] === undefined || p[1] === null || p[1] === '' ? '—' : (p[3] ? p[1] : esc(p[1]))) + '</dd></div>';
    }).join('');
  }

  /* ------------------------------------------------------------------
     04. المظهر والإعدادات المرئية
     ------------------------------------------------------------------ */
  const darkQuery = global.matchMedia ? global.matchMedia('(prefers-color-scheme: dark)') : null;

  function resolveTheme(mode) {
    if (mode === 'system') return darkQuery && darkQuery.matches ? 'dark' : 'light';
    return mode === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(mode) {
    const theme = resolveTheme(mode);
    document.documentElement.setAttribute('data-theme', theme);
    $$('#themeSegmented [data-theme-value]').forEach(function (b) {
      const active = b.getAttribute('data-theme-value') === mode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    return theme;
  }

  function applyFontSize(size) {
    document.documentElement.setAttribute('data-font', size || 'medium');
    $$('#fontSizeSegmented [data-font-value]').forEach(function (b) {
      const active = b.getAttribute('data-font-value') === size;
      b.classList.toggle('active', active);
      b.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  function applyCompact(on) {
    document.body.classList.toggle('compact-tables', !!on);
  }

  function applySettings() {
    const s = DB.getSettings();
    applyTheme(s.theme);
    applyFontSize(s.fontSize);
    applyCompact(s.compactTables);
  }

  if (darkQuery && darkQuery.addEventListener) {
    darkQuery.addEventListener('change', function () {
      if (DB.getSettings().theme === 'system') {
        applyTheme('system');
        if (UI.onThemeChange) UI.onThemeChange();
      }
    });
  }

  /* ------------------------------------------------------------------
     05. التنقل بين الأقسام (الصفحات)
     ------------------------------------------------------------------ */
  const PAGE_META = {
    'admin-dashboard': { title: 'لوحة التحكم', root: 'الرئيسية' },
    'schools': { title: 'إدارة المدارس', root: 'الإدارة' },
    'school-details': { title: 'تفاصيل المدرسة', root: 'إدارة المدارس' },
    'principals': { title: 'حسابات المديرين', root: 'الإدارة' },
    'reports': { title: 'الإحصائيات والتقارير', root: 'المتابعة' },
    'audit-log': { title: 'سجل العمليات', root: 'المتابعة' },
    'school-dashboard': { title: 'لوحة المدرسة', root: 'الرئيسية' },
    'teachers': { title: 'المعلمون', root: 'الكادر والطلاب' },
    'staff': { title: 'الموظفون', root: 'الكادر والطلاب' },
    'students': { title: 'الطلاب', root: 'الكادر والطلاب' },
    'classes': { title: 'الفصول والمواد', root: 'الكادر والطلاب' },
    'attendance': { title: 'الحضور والغياب', root: 'الشؤون الأكاديمية' },
    'grades': { title: 'رصد الدرجات', root: 'الشؤون الأكاديمية' },
    'school-reports': { title: 'التقارير والكشوفات', root: 'الشؤون الأكاديمية' },
    'backup': { title: 'النسخ الاحتياطي', root: 'الشؤون الأكاديمية' },
    'profile': { title: 'الملف الشخصي', root: 'الحساب والنظام' },
    'settings': { title: 'الإعدادات', root: 'الحساب والنظام' },
    'forbidden': { title: 'غير مصرح', root: 'النظام' }
  };

  let currentPage = null;

  function showPage(page, titleOverride) {
    const target = $('.page[data-page="' + page + '"]');
    if (!target) return false;
    $$('.page').forEach(function (p) { p.hidden = p !== target; });
    $$('.nav-link').forEach(function (link) {
      const active = link.getAttribute('data-page') === page ||
        (page === 'school-details' && link.getAttribute('data-page') === 'schools');
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    const meta = PAGE_META[page] || { title: page, root: 'الرئيسية' };
    const title = titleOverride || meta.title;
    setText('pageTitle', title);
    setText('breadcrumbRoot', meta.root);
    setText('breadcrumbCurrent', title);
    document.title = title + ' - نظام إدارة المدارس';
    currentPage = page;
    closeSidebar();
    closeDropdowns();
    const content = byId('pageContent');
    if (content) {
      content.scrollTop = 0;
      global.scrollTo(0, 0);
    }
    return true;
  }

  function getCurrentPage() { return currentPage; }

  /* ------------------------------------------------------------------
     06. القائمة الجانبية والقوائم المنسدلة
     ------------------------------------------------------------------ */
  function openSidebar() {
    const sb = byId('sidebar');
    if (!sb) return;
    sb.classList.add('open');
    show('sidebarOverlay', true);
    const t = byId('menuToggle');
    if (t) t.setAttribute('aria-expanded', 'true');
    document.body.classList.add('no-scroll');
  }

  function closeSidebar() {
    const sb = byId('sidebar');
    if (!sb) return;
    if (!sb.classList.contains('open')) return;
    sb.classList.remove('open');
    show('sidebarOverlay', false);
    const t = byId('menuToggle');
    if (t) t.setAttribute('aria-expanded', 'false');
    if (!openModals.length) document.body.classList.remove('no-scroll');
  }

  function toggleSidebar() {
    const sb = byId('sidebar');
    if (sb && sb.classList.contains('open')) closeSidebar();
    else openSidebar();
  }

  function toggleDropdown(btnId, panelId) {
    const panel = byId(panelId);
    const btn = byId(btnId);
    if (!panel || !btn) return;
    const willOpen = panel.hidden;
    closeDropdowns();
    panel.hidden = !willOpen;
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }

  function closeDropdowns() {
    [['notifBtn', 'notifPanel'], ['userMenuBtn', 'userPanel']].forEach(function (pair) {
      const panel = byId(pair[1]);
      const btn = byId(pair[0]);
      if (panel) panel.hidden = true;
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  /* ------------------------------------------------------------------
     07. التبويبات
     ------------------------------------------------------------------ */
  function activateTab(tabsEl, tabName) {
    const container = typeof tabsEl === 'string' ? byId(tabsEl) : tabsEl;
    if (!container) return;
    $$('.tab', container).forEach(function (t) {
      const active = t.getAttribute('data-tab') === tabName;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
      const panel = byId(t.getAttribute('data-tab'));
      if (panel && panel.classList.contains('tab-panel')) {
        panel.hidden = !active;
        panel.classList.toggle('active', active);
      }
    });
  }

  /* ------------------------------------------------------------------
     08. المودالات
     ------------------------------------------------------------------ */
  const openModals = [];
  let lastFocused = null;

  function openModal(id) {
    const modal = byId(id);
    if (!modal) return;
    if (openModals.indexOf(id) === -1) {
      if (!openModals.length) lastFocused = document.activeElement;
      openModals.push(id);
    }
    modal.hidden = false;
    document.body.classList.add('no-scroll');
    setTimeout(function () {
      const focusable = modal.querySelector('[autofocus], input:not([type=hidden]):not([readonly]):not([disabled]), select:not([disabled]), textarea:not([readonly]), button.btn-primary, button.btn-danger');
      if (focusable) focusable.focus();
    }, 60);
  }

  function closeModal(id) {
    const modal = byId(id);
    if (!modal) return;
    modal.hidden = true;
    const i = openModals.indexOf(id);
    if (i !== -1) openModals.splice(i, 1);
    if (!openModals.length) {
      document.body.classList.remove('no-scroll');
      if (lastFocused && lastFocused.focus) {
        try { lastFocused.focus(); } catch (e) { /* تجاهل */ }
      }
    }
    if (id === 'confirmModal' && confirmState.resolve) {
      const r = confirmState.resolve;
      confirmState.resolve = null;
      r(false);
    }
    if (id === 'formModal') formState.current = null;
  }

  function closeTopModal() {
    if (!openModals.length) return false;
    closeModal(openModals[openModals.length - 1]);
    return true;
  }

  function isModalOpen() { return openModals.length > 0; }

  function trapFocus(e) {
    if (e.key !== 'Tab' || !openModals.length) return;
    const modal = byId(openModals[openModals.length - 1]);
    const items = $$('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', modal)
      .filter(function (el) { return el.offsetParent !== null; });
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------------------
     09. النماذج الديناميكية (مودال الإضافة/التعديل)
     ------------------------------------------------------------------ */
  const formState = { current: null };

  function normalizeOptions(options) {
    return (options || []).map(function (o) {
      return typeof o === 'object' ? o : { value: o, label: o };
    });
  }

  function fieldId(name) { return 'ff_' + name; }

  function renderField(f) {
    if (f.type === 'section') {
      return '<div class="form-section-title">' + (f.icon ? icon(f.icon, 'icon-sm') : '') + esc(f.label) + '</div>';
    }
    if (f.type === 'html') {
      return '<div class="form-group col-span-2">' + f.html + '</div>';
    }
    if (f.type === 'hidden') {
      return '<input type="hidden" name="' + esc(f.name) + '" id="' + fieldId(f.name) + '" value="' + esc(f.value) + '">';
    }

    const id = fieldId(f.name);
    const span = f.span === 2 || f.span === 'full' ? ' col-span-2' : '';
    const readonly = f.readonly || f.locked;
    const value = f.value === undefined || f.value === null ? '' : f.value;
    let control = '';
    const common = ' id="' + id + '" name="' + esc(f.name) + '"' +
      (f.required ? ' required' : '') +
      (readonly ? ' readonly' : '') +
      (f.disabled ? ' disabled' : '') +
      (f.dir ? ' dir="' + f.dir + '"' : '') +
      (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') +
      (f.inputmode ? ' inputmode="' + f.inputmode + '"' : '') +
      (f.autocomplete ? ' autocomplete="' + f.autocomplete + '"' : '') +
      (f.minlength ? ' minlength="' + f.minlength + '"' : '') +
      (f.maxlength ? ' maxlength="' + f.maxlength + '"' : '') +
      (f.min !== undefined ? ' min="' + f.min + '"' : '') +
      (f.max !== undefined ? ' max="' + f.max + '"' : '') +
      (f.step !== undefined ? ' step="' + f.step + '"' : '') +
      (f.list ? ' list="' + id + '_list"' : '');
    const cls = 'form-control' + (f.locked ? ' is-locked national-id' : '') + (f.type === 'select' ? ' form-select' : '');

    if (f.type === 'select') {
      const opts = normalizeOptions(f.options);
      control = '<select class="' + cls + '"' + common + (readonly ? ' tabindex="-1" data-readonly="1"' : '') + '>' +
        (f.placeholder !== undefined ? '<option value="">' + esc(f.placeholder) + '</option>' : '') +
        opts.map(function (o) {
          return '<option value="' + esc(o.value) + '"' + (String(o.value) === String(value) ? ' selected' : '') +
            (o.disabled ? ' disabled' : '') + '>' + esc(o.label) + '</option>';
        }).join('') + '</select>';
    } else if (f.type === 'textarea') {
      control = '<textarea class="' + cls + '"' + common + ' rows="' + (f.rows || 3) + '">' + esc(value) + '</textarea>';
    } else if (f.type === 'checkboxes') {
      const opts = normalizeOptions(f.options);
      const selected = (Array.isArray(value) ? value : []).map(String);
      control = '<div class="chips" id="' + id + '" data-checkboxes="' + esc(f.name) + '">' + opts.map(function (o) {
        const checked = selected.indexOf(String(o.value)) !== -1;
        return '<label class="chip' + (checked ? ' active' : '') + '"><input type="checkbox" class="sr-only" name="' + esc(f.name) +
          '" value="' + esc(o.value) + '"' + (checked ? ' checked' : '') + '> ' + esc(o.label) + '</label>';
      }).join('') + '</div>';
    } else {
      control = '<input type="' + (f.type || 'text') + '" class="' + cls + '"' + common + ' value="' + esc(value) + '">';
      if (f.list) {
        control += '<datalist id="' + id + '_list">' + f.list.map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist>';
      }
      if (f.icon) control = '<div class="input-icon">' + icon(f.icon) + control + '</div>';
    }

    let hint = '';
    if (f.locked && f.lockedNote !== false) {
      hint = '<span class="locked-note">' + icon('lock') + esc(f.lockedNote || 'لا يمكن تعديل هذا الحقل') + '</span>';
    } else if (f.hint) {
      hint = '<span class="form-hint">' + esc(f.hint) + '</span>';
    }

    return '<div class="form-group' + span + '" data-field="' + esc(f.name) + '">' +
      '<label class="form-label' + (f.required ? ' required' : '') + '" for="' + id + '">' + esc(f.label) + '</label>' +
      control + hint + '<span class="form-error"></span></div>';
  }

  function openForm(config) {
    const c = config || {};
    formState.current = c;
    setText('formModalTitle', c.title || 'نموذج');
    setText('formModalSubtitle', c.subtitle || '');
    setHTML('formModalIcon', icon(c.icon || 'edit'));
    setText('formModalSaveText', c.saveText || 'حفظ');
    const dialog = $('#formModal .modal-dialog');
    if (dialog) {
      dialog.classList.remove('modal-sm', 'modal-md', 'modal-lg', 'modal-xl');
      dialog.classList.add('modal-' + (c.size || 'lg'));
    }
    const body = byId('formModalBody');
    body.innerHTML = (c.intro ? '<div class="form-alert form-alert-' + (c.introTone || 'info') + ' mb-4">' + icon(c.introIcon || 'info') + '<span>' + c.intro + '</span></div>' : '') +
      '<div class="form-grid' + (c.columns === 3 ? ' form-grid-3' : '') + '">' + (c.fields || []).map(renderField).join('') + '</div>';

    // منع تغيير القوائم المقفلة
    $$('select[data-readonly]', body).forEach(function (s) {
      s.addEventListener('mousedown', function (e) { e.preventDefault(); });
      s.addEventListener('keydown', function (e) { if (e.key !== 'Tab') e.preventDefault(); });
    });

    // مربعات الاختيار المتعددة
    $$('[data-checkboxes] input[type=checkbox]', body).forEach(function (cb) {
      cb.addEventListener('change', function () {
        cb.closest('.chip').classList.toggle('active', cb.checked);
      });
    });

    // مسح الخطأ عند الكتابة + أحداث onChange
    (c.fields || []).forEach(function (f) {
      if (!f.name) return;
      const el = byId(fieldId(f.name));
      if (!el) return;
      const handler = function () {
        clearFieldError(f.name);
        if (typeof f.onChange === 'function') f.onChange(getFieldValue(f), formApi);
      };
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    });

    const save = byId('formModalSave');
    if (save) {
      save.disabled = false;
      save.classList.remove('is-loading');
    }
    openModal('formModal');
    if (typeof c.onOpen === 'function') c.onOpen(formApi);
  }

  function getFieldValue(f) {
    if (f.type === 'checkboxes') {
      return $$('#formModalBody input[name="' + f.name + '"]:checked').map(function (x) { return x.value; });
    }
    const el = byId(fieldId(f.name));
    if (!el) return undefined;
    let v = el.value;
    if (typeof v === 'string' && f.type !== 'password') v = v.trim();
    if (f.digits || f.type === 'tel') v = DB.normalizeDigits(v).replace(/[\s-]/g, '');
    if (f.type === 'number') {
      v = DB.normalizeDigits(v);
      v = v === '' ? '' : Number(v);
    }
    return v;
  }

  function setFieldError(name, message) {
    const group = $('#formModalBody [data-field="' + name + '"]');
    if (!group) return;
    const control = group.querySelector('.form-control');
    const err = group.querySelector('.form-error');
    if (control) control.classList.add('is-invalid');
    if (err) err.textContent = message;
  }

  function clearFieldError(name) {
    const group = $('#formModalBody [data-field="' + name + '"]');
    if (!group) return;
    const control = group.querySelector('.form-control');
    const err = group.querySelector('.form-error');
    if (control) control.classList.remove('is-invalid');
    if (err) err.textContent = '';
  }

  function setFieldValue(name, value) {
    const el = byId(fieldId(name));
    if (el) el.value = value === undefined || value === null ? '' : value;
  }

  function setFieldOptions(name, options, placeholder) {
    const el = byId(fieldId(name));
    if (!el) return;
    fillSelect(el, normalizeOptions(options), { placeholder: placeholder });
  }

  const formApi = {
    get: function (name) {
      const f = (formState.current && formState.current.fields || []).find(function (x) { return x.name === name; });
      return f ? getFieldValue(f) : undefined;
    },
    set: setFieldValue,
    setOptions: setFieldOptions,
    error: setFieldError,
    clear: clearFieldError
  };

  function collectAndValidate() {
    const c = formState.current;
    if (!c) return null;
    const values = {};
    let valid = true;
    (c.fields || []).forEach(function (f) {
      if (!f.name || f.type === 'section' || f.type === 'html') return;
      values[f.name] = getFieldValue(f);
    });
    (c.fields || []).forEach(function (f) {
      if (!f.name || f.type === 'section' || f.type === 'html' || f.type === 'hidden') return;
      clearFieldError(f.name);
      const v = values[f.name];
      let msg = '';
      const empty = v === '' || v === undefined || v === null || (Array.isArray(v) && !v.length);
      if (f.required && empty) {
        msg = f.type === 'checkboxes' ? 'اختر عنصراً واحداً على الأقل' : 'هذا الحقل مطلوب';
      } else if (!empty) {
        if (f.minlength && String(v).length < f.minlength) msg = 'يجب ألا يقل عن ' + f.minlength + ' أحرف';
        else if (f.type === 'number' && isNaN(v)) msg = 'أدخل رقماً صحيحاً';
        else if (f.type === 'number' && f.min !== undefined && v < f.min) msg = 'القيمة يجب ألا تقل عن ' + f.min;
        else if (f.type === 'number' && f.max !== undefined && v > f.max) msg = 'القيمة يجب ألا تزيد عن ' + f.max;
        else if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) msg = 'بريد إلكتروني غير صحيح';
        else if (f.pattern && !f.pattern.test(String(v))) msg = f.patternMessage || 'صيغة غير صحيحة';
      }
      if (!msg && typeof f.validate === 'function') msg = f.validate(v, values) || '';
      if (msg) {
        valid = false;
        setFieldError(f.name, msg);
      }
    });
    if (!valid) {
      const firstInvalid = $('#formModalBody .is-invalid');
      if (firstInvalid) firstInvalid.focus();
      const content = $('#formModal .modal-content');
      if (content) {
        content.classList.remove('shake');
        void content.offsetWidth;
        content.classList.add('shake');
      }
      return null;
    }
    return values;
  }

  function submitForm(e) {
    if (e) e.preventDefault();
    const c = formState.current;
    if (!c) return;
    const values = collectAndValidate();
    if (!values) return;
    let result;
    try {
      result = c.onSubmit ? c.onSubmit(values, formApi) : true;
    } catch (err) {
      const message = err && err.message ? err.message : 'حدث خطأ غير متوقع';
      if (/رقم الحافظة/.test(message)) setFieldError('nationalId', message);
      toast('error', 'تعذّر الحفظ', message);
      return;
    }
    if (result === false) return;
    if (typeof result === 'string') {
      toast('error', 'تعذّر الحفظ', result);
      return;
    }
    closeModal('formModal');
  }

  /* ------------------------------------------------------------------
     10. مودال العرض
     ------------------------------------------------------------------ */
  let viewPrintHandler = null;

  function openView(config) {
    const c = config || {};
    setText('viewModalTitle', c.title || 'التفاصيل');
    setHTML('viewModalBody', c.html || '');
    const dialog = $('#viewModal .modal-dialog');
    if (dialog) {
      dialog.classList.remove('modal-sm', 'modal-md', 'modal-lg', 'modal-xl');
      dialog.classList.add('modal-' + (c.size || 'md'));
    }
    viewPrintHandler = c.onPrint || function () {
      printHTML(c.printTitle || c.title || 'التفاصيل', byId('viewModalBody').innerHTML);
    };
    show('viewModalPrint', c.printable !== false);
    openModal('viewModal');
  }

  /* ------------------------------------------------------------------
     11. نافذة التأكيد
     ------------------------------------------------------------------ */
  const confirmState = { resolve: null, requireText: '' };

  function confirmDialog(options) {
    const o = options || {};
    return new Promise(function (resolve) {
      if (confirmState.resolve) {
        const prev = confirmState.resolve;
        confirmState.resolve = null;
        prev(false);
      }
      confirmState.resolve = resolve;
      confirmState.requireText = o.requireText || '';
      setText('confirmTitle', o.title || 'تأكيد الإجراء');
      setHTML('confirmMessage', o.html || esc(o.message || 'هل أنت متأكد من تنفيذ هذا الإجراء؟'));
      const tone = o.tone || 'danger';
      const iconBox = byId('confirmIcon');
      iconBox.setAttribute('data-tone', tone);
      iconBox.innerHTML = icon(o.icon || (tone === 'danger' ? 'trash' : tone === 'warning' ? 'alert' : 'info'), 'icon-lg');
      const ok = byId('confirmOk');
      ok.textContent = o.okText || 'نعم، تأكيد';
      ok.className = 'btn ' + (tone === 'danger' ? 'btn-danger' : tone === 'warning' ? 'btn-accent' : 'btn-primary');
      setText('confirmCancel', o.cancelText || 'إلغاء');
      const extra = byId('confirmExtra');
      const input = byId('confirmInput');
      if (o.requireText) {
        extra.hidden = false;
        byId('confirmInputLabel').innerHTML = 'اكتب كلمة <b>' + esc(o.requireText) + '</b> للمتابعة';
        input.value = '';
        ok.disabled = true;
      } else {
        extra.hidden = true;
        ok.disabled = false;
      }
      openModal('confirmModal');
      if (o.requireText) setTimeout(function () { input.focus(); }, 80);
    });
  }

  function resolveConfirm(value) {
    const r = confirmState.resolve;
    confirmState.resolve = null;
    const modal = byId('confirmModal');
    if (modal) modal.hidden = true;
    const i = openModals.indexOf('confirmModal');
    if (i !== -1) openModals.splice(i, 1);
    if (!openModals.length) document.body.classList.remove('no-scroll');
    if (r) r(value);
  }

  /* ------------------------------------------------------------------
     12. الإشعارات المنبثقة (Toasts)
     ------------------------------------------------------------------ */
  const TOAST_ICONS = { success: 'check-circle', error: 'x-circle', warning: 'alert', info: 'info' };

  function toast(type, title, message, duration) {
    const t = type || 'info';
    const settings = DB.getSettings();
    if (settings.toasts === false && t !== 'error' && t !== 'warning') return null;
    const container = byId('toastContainer');
    if (!container) return null;
    const ms = duration || (t === 'error' ? 6000 : 4000);
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('data-type', t);
    el.setAttribute('role', t === 'error' ? 'alert' : 'status');
    el.innerHTML = '<span class="toast-icon">' + icon(TOAST_ICONS[t] || 'info') + '</span>' +
      '<div class="toast-body"><strong class="toast-title">' + esc(title || '') + '</strong>' +
      (message ? '<p class="toast-message">' + esc(message) + '</p>' : '') + '</div>' +
      '<button type="button" class="toast-close" aria-label="إغلاق">' + icon('close') + '</button>' +
      '<span class="toast-progress" style="animation-duration:' + ms + 'ms"></span>';
    container.appendChild(el);
    while (container.children.length > 4) container.removeChild(container.firstElementChild);

    let removed = false;
    const remove = function () {
      if (removed) return;
      removed = true;
      el.classList.add('is-leaving');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    };
    const timer = setTimeout(remove, ms);
    el.querySelector('.toast-close').addEventListener('click', function () {
      clearTimeout(timer);
      remove();
    });
    return el;
  }

  /* ------------------------------------------------------------------
     13. طبقة التحميل
     ------------------------------------------------------------------ */
  function loading(on, text) {
    setText('loadingText', text || 'جارٍ المعالجة...');
    show('loadingOverlay', !!on);
  }

  /* ------------------------------------------------------------------
     14. الترقيم (Pagination)
     ------------------------------------------------------------------ */
  function paginate(list, page, size) {
    const pageSize = Math.max(1, Number(size) || 10);
    const total = list.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(Math.max(1, page || 1), pages);
    const start = (current - 1) * pageSize;
    return {
      items: list.slice(start, start + pageSize),
      page: current,
      pages: pages,
      total: total,
      from: total ? start + 1 : 0,
      to: Math.min(total, start + pageSize)
    };
  }

  function renderPagination(container, info, onChange) {
    const el = typeof container === 'string' ? byId(container) : container;
    if (!el) return;
    if (!info || info.total === 0 || info.pages <= 1) {
      el.innerHTML = info && info.total ? '<span class="pagination-info">عرض ' + info.from + ' - ' + info.to + ' من ' + info.total + '</span>' : '';
      return;
    }
    const pages = [];
    const p = info.page;
    const n = info.pages;
    const windowSize = 1;
    for (let i = 1; i <= n; i++) {
      if (i === 1 || i === n || (i >= p - windowSize && i <= p + windowSize)) pages.push(i);
      else if (pages[pages.length - 1] !== '...') pages.push('...');
    }
    el.innerHTML = '<span class="pagination-info">عرض ' + info.from + ' - ' + info.to + ' من ' + info.total + '</span>' +
      '<div class="pagination-pages">' +
      '<button type="button" class="page-btn" data-p="' + (p - 1) + '"' + (p <= 1 ? ' disabled' : '') + ' aria-label="السابق">' + icon('chevron-right') + '</button>' +
      pages.map(function (x) {
        if (x === '...') return '<span class="page-btn" aria-hidden="true">…</span>';
        return '<button type="button" class="page-btn' + (x === p ? ' active' : '') + '" data-p="' + x + '">' + x + '</button>';
      }).join('') +
      '<button type="button" class="page-btn" data-p="' + (p + 1) + '"' + (p >= n ? ' disabled' : '') + ' aria-label="التالي">' + icon('chevron-left') + '</button>' +
      '</div>';
    $$('button[data-p]', el).forEach(function (b) {
      b.addEventListener('click', function () {
        const target = Number(b.getAttribute('data-p'));
        if (target >= 1 && target <= n && target !== p) onChange(target);
      });
    });
  }

  /* ------------------------------------------------------------------
     15. الرسوم البيانية SVG (بدون مكتبات خارجية)
     ------------------------------------------------------------------ */
  const CHART_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];

  function chartSize(container) {
    const w = Math.max(240, Math.floor(container.clientWidth || 400));
    const h = Math.max(180, Math.floor(container.clientHeight || 260));
    return { w: w, h: h };
  }

  function niceMax(value) {
    if (!value || value <= 0) return 10;
    const exp = Math.pow(10, Math.floor(Math.log10(value)));
    const f = value / exp;
    let nice;
    if (f <= 1) nice = 1;
    else if (f <= 2) nice = 2;
    else if (f <= 2.5) nice = 2.5;
    else if (f <= 5) nice = 5;
    else nice = 10;
    return nice * exp;
  }

  function truncate(text, max) {
    const s = String(text || '');
    return s.length > max ? s.slice(0, Math.max(1, max - 1)) + '…' : s;
  }

  function chartEmpty(container, text) {
    container.innerHTML = '<div class="chart-empty">' + esc(text || 'لا توجد بيانات كافية لعرض الرسم') + '</div>';
  }

  function attachTooltips(container) {
    const tip = document.createElement('div');
    tip.className = 'chart-tooltip';
    container.appendChild(tip);
    $$('[data-tip]', container).forEach(function (node) {
      node.addEventListener('mouseenter', function () {
        tip.textContent = node.getAttribute('data-tip');
        tip.classList.add('visible');
      });
      node.addEventListener('mousemove', function (e) {
        const rect = container.getBoundingClientRect();
        tip.style.right = (rect.right - e.clientX) + 'px';
        tip.style.top = (e.clientY - rect.top - 6) + 'px';
      });
      node.addEventListener('mouseleave', function () { tip.classList.remove('visible'); });
    });
  }

  // رسم أعمدة رأسية (يدعم أكثر من سلسلة)
  function barChart(container, opts) {
    const el = typeof container === 'string' ? byId(container) : container;
    if (!el) return;
    const o = opts || {};
    const labels = o.labels || [];
    const series = o.series || [{ name: '', values: o.values || [], color: o.color }];
    const allValues = [];
    series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null && !isNaN(v)) allValues.push(Number(v)); }); });
    if (!labels.length || !allValues.length || allValues.every(function (v) { return v === 0; }) && !o.allowZero) {
      chartEmpty(el, o.emptyText);
      return;
    }
    const size = chartSize(el);
    const legendH = series.length > 1 ? 30 : 0;
    const w = size.w;
    const h = size.h - legendH;
    const pad = { top: 22, right: 44, bottom: 44, left: 10 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const max = o.max || niceMax(Math.max.apply(null, allValues) * 1.1);
    const suffix = o.suffix || '';
    const step = plotW / labels.length;
    const groupW = Math.min(64, step * 0.62);
    const barW = groupW / series.length;
    let svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="height:' + h + 'px" role="presentation">';

    for (let i = 0; i <= 4; i++) {
      const y = pad.top + plotH * (1 - i / 4);
      const val = max * i / 4;
      svg += '<line class="chart-grid-line" x1="' + pad.left + '" x2="' + (w - pad.right) + '" y1="' + y + '" y2="' + y + '"/>';
      svg += '<text class="chart-axis-label" x="' + (w - pad.right + 8) + '" y="' + (y + 4) + '" text-anchor="start">' + fmtNum(val, 0) + suffix + '</text>';
    }

    const maxChars = Math.max(4, Math.floor(step / 7));
    labels.forEach(function (label, i) {
      const cx = pad.left + plotW - (i + 0.5) * step;
      series.forEach(function (s, si) {
        const raw = s.values[i];
        const v = raw === null || raw === undefined || isNaN(raw) ? 0 : Number(raw);
        const bh = Math.max(v > 0 ? 2 : 0, plotH * (v / max));
        const x = cx + groupW / 2 - (si + 1) * barW + 1;
        const y = pad.top + plotH - bh;
        const color = s.color || CHART_COLORS[(series.length > 1 ? si : i) % CHART_COLORS.length];
        const tip = (o.tooltips && o.tooltips[i]) ? o.tooltips[i] : (label + (s.name ? ' - ' + s.name : '') + ': ' + fmtNum(v) + suffix);
        svg += '<rect class="chart-bar" x="' + x + '" y="' + y + '" width="' + Math.max(2, barW - 2) + '" height="' + bh + '" rx="4" style="fill:' + color + '" data-tip="' + esc(tip) + '"/>';
        if (series.length === 1 || barW > 22) {
          svg += '<text class="chart-value-label" x="' + (x + (barW - 2) / 2) + '" y="' + (y - 6) + '" text-anchor="middle">' + fmtNum(raw) + suffix + '</text>';
        }
      });
      svg += '<text class="chart-axis-label" x="' + cx + '" y="' + (h - pad.bottom + 18) + '" text-anchor="middle"><title>' + esc(label) + '</title>' + esc(truncate(label, maxChars)) + '</text>';
    });
    svg += '</svg>';

    let legend = '';
    if (series.length > 1) {
      legend = '<div class="chart-legend">' + series.map(function (s, si) {
        return '<span class="chart-legend-item"><span class="chart-legend-swatch" style="background:' + (s.color || CHART_COLORS[si % CHART_COLORS.length]) + '"></span>' + esc(s.name) + '</span>';
      }).join('') + '</div>';
    }
    el.innerHTML = svg + legend;
    attachTooltips(el);
  }

  // رسم أعمدة أفقية (مناسب للأسماء الطويلة)
  function hBarChart(container, opts) {
    const el = typeof container === 'string' ? byId(container) : container;
    if (!el) return;
    const o = opts || {};
    const labels = o.labels || [];
    const values = o.values || [];
    const valid = values.filter(function (v) { return v !== null && !isNaN(v); });
    if (!labels.length || !valid.length) {
      chartEmpty(el, o.emptyText);
      return;
    }
    const size = chartSize(el);
    const w = size.w;
    const h = size.h;
    const labelW = Math.min(130, Math.floor(w * 0.34));
    const pad = { top: 8, right: labelW + 10, bottom: 8, left: 48 };
    const plotW = w - pad.left - pad.right;
    const rowH = (h - pad.top - pad.bottom) / labels.length;
    const barH = Math.min(22, rowH * 0.62);
    const max = o.max || niceMax(Math.max.apply(null, valid));
    const suffix = o.suffix || '';
    let svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="height:' + h + 'px" role="presentation">';
    labels.forEach(function (label, i) {
      const raw = values[i];
      const v = raw === null || raw === undefined || isNaN(raw) ? 0 : Number(raw);
      const cy = pad.top + rowH * i + rowH / 2;
      const bw = Math.max(v > 0 ? 3 : 0, plotW * (v / max));
      const xRight = w - pad.right;
      const color = (o.colorFn ? o.colorFn(v, i) : null) || o.color || CHART_COLORS[i % CHART_COLORS.length];
      svg += '<text class="chart-axis-label" x="' + (w - 4) + '" y="' + (cy + 4) + '" text-anchor="end" direction="rtl"><title>' + esc(label) + '</title>' + esc(truncate(label, Math.floor(labelW / 7))) + '</text>';
      svg += '<rect x="' + pad.left + '" y="' + (cy - barH / 2) + '" width="' + plotW + '" height="' + barH + '" rx="5" style="fill:var(--chart-grid);opacity:.55"/>';
      svg += '<rect class="chart-bar" x="' + (xRight - bw) + '" y="' + (cy - barH / 2) + '" width="' + bw + '" height="' + barH + '" rx="5" style="fill:' + color + '" data-tip="' + esc(label + ': ' + (raw === null ? 'لا توجد بيانات' : fmtNum(v) + suffix)) + '"/>';
      svg += '<text class="chart-value-label" x="' + (pad.left - 6) + '" y="' + (cy + 4) + '" text-anchor="end">' + (raw === null ? '—' : fmtNum(v) + suffix) + '</text>';
    });
    svg += '</svg>';
    el.innerHTML = svg;
    attachTooltips(el);
  }

  // رسم خطي
  function lineChart(container, opts) {
    const el = typeof container === 'string' ? byId(container) : container;
    if (!el) return;
    const o = opts || {};
    const labels = o.labels || [];
    const values = o.values || [];
    if (labels.length < 2) {
      chartEmpty(el, o.emptyText || 'لا توجد سجلات كافية لعرض الاتجاه');
      return;
    }
    const size = chartSize(el);
    const w = size.w;
    const h = size.h;
    const pad = { top: 20, right: 46, bottom: 40, left: 14 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const minV = o.min !== undefined ? o.min : Math.max(0, Math.floor(Math.min.apply(null, values) / 10) * 10 - 10);
    const maxV = o.max !== undefined ? o.max : niceMax(Math.max.apply(null, values));
    const range = Math.max(1, maxV - minV);
    const suffix = o.suffix || '';
    const color = o.color || 'var(--chart-1)';
    const n = labels.length;
    const xAt = function (i) { return pad.left + plotW - (i / (n - 1)) * plotW; };
    const yAt = function (v) { return pad.top + plotH * (1 - (v - minV) / range); };
    let svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="height:' + h + 'px" role="presentation">';
    for (let i = 0; i <= 4; i++) {
      const val = minV + range * i / 4;
      const y = yAt(val);
      svg += '<line class="chart-grid-line" x1="' + pad.left + '" x2="' + (w - pad.right) + '" y1="' + y + '" y2="' + y + '"/>';
      svg += '<text class="chart-axis-label" x="' + (w - pad.right + 8) + '" y="' + (y + 4) + '" text-anchor="start">' + fmtNum(val, 0) + suffix + '</text>';
    }
    const points = values.map(function (v, i) { return [xAt(i), yAt(v)]; });
    const path = points.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    const area = path + ' L' + points[n - 1][0].toFixed(1) + ' ' + (pad.top + plotH) + ' L' + points[0][0].toFixed(1) + ' ' + (pad.top + plotH) + ' Z';
    svg += '<path class="chart-area" d="' + area + '" style="fill:' + color + '"/>';
    svg += '<path class="chart-line" d="' + path + '" style="stroke:' + color + '"/>';
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 64))));
    points.forEach(function (p, i) {
      const tip = (o.tooltips && o.tooltips[i]) || (labels[i] + ': ' + fmtNum(values[i]) + suffix);
      svg += '<circle class="chart-dot" cx="' + p[0] + '" cy="' + p[1] + '" r="4" style="fill:' + color + '" data-tip="' + esc(tip) + '"/>';
      if (i % every === 0 || i === n - 1) {
        svg += '<text class="chart-axis-label" x="' + p[0] + '" y="' + (h - pad.bottom + 18) + '" text-anchor="middle">' + esc(labels[i]) + '</text>';
      }
    });
    if (o.threshold !== undefined) {
      const ty = yAt(o.threshold);
      svg += '<line x1="' + pad.left + '" x2="' + (w - pad.right) + '" y1="' + ty + '" y2="' + ty + '" style="stroke:var(--color-danger);stroke-dasharray:4 4;opacity:.6"/>';
    }
    svg += '</svg>';
    el.innerHTML = svg;
    attachTooltips(el);
  }

  // رسم دائري مجوّف
  function donutChart(container, opts) {
    const el = typeof container === 'string' ? byId(container) : container;
    if (!el) return;
    const o = opts || {};
    const items = (o.items || []).filter(function (it) { return Number(it.value) > 0; });
    const total = items.reduce(function (a, it) { return a + Number(it.value); }, 0);
    if (!items.length || !total) {
      chartEmpty(el, o.emptyText);
      return;
    }
    const size = chartSize(el);
    const legendH = 46;
    const w = size.w;
    const h = size.h - legendH;
    const r = Math.max(40, Math.min(w, h) / 2 - 12);
    const stroke = Math.max(16, r * 0.32);
    const cx = w / 2;
    const cy = h / 2;
    const C = 2 * Math.PI * r;
    let offset = 0;
    let svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="height:' + h + 'px" role="presentation">';
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" style="fill:none;stroke:var(--chart-grid);stroke-width:' + stroke + '"/>';
    items.forEach(function (it, i) {
      const len = (Number(it.value) / total) * C;
      const color = it.color || CHART_COLORS[i % CHART_COLORS.length];
      const pct = DB.round((Number(it.value) / total) * 100, 1);
      svg += '<circle class="chart-bar" cx="' + cx + '" cy="' + cy + '" r="' + r + '" transform="rotate(-90 ' + cx + ' ' + cy + ')" ' +
        'style="fill:none;stroke:' + color + ';stroke-width:' + stroke + '" stroke-dasharray="' + Math.max(0, len - 1.5).toFixed(2) + ' ' + (C - Math.max(0, len - 1.5)).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" ' +
        'data-tip="' + esc(it.label + ': ' + fmtNum(it.value) + ' (' + pct + '%)') + '"/>';
      offset += len;
    });
    svg += '<text class="chart-donut-center" x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" style="font-size:' + Math.max(16, r * 0.36) + 'px">' + esc(o.centerValue !== undefined ? o.centerValue : fmtNum(total)) + '</text>';
    svg += '<text class="chart-donut-sub" x="' + cx + '" y="' + (cy + Math.max(18, r * 0.3)) + '" text-anchor="middle">' + esc(o.centerLabel || 'الإجمالي') + '</text>';
    svg += '</svg>';
    const legend = '<div class="chart-legend">' + items.map(function (it, i) {
      const pct = DB.round((Number(it.value) / total) * 100, 1);
      return '<span class="chart-legend-item"><span class="chart-legend-swatch" style="background:' + (it.color || CHART_COLORS[i % CHART_COLORS.length]) + '"></span>' +
        esc(it.label) + ' <b>' + fmtNum(it.value) + '</b> (' + pct + '%)</span>';
    }).join('') + '</div>';
    el.innerHTML = svg + legend;
    attachTooltips(el);
  }

  /* ------------------------------------------------------------------
     16. التصدير والتنزيل
     ------------------------------------------------------------------ */
  function download(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }

  function csvCell(v) {
    const s = String(v === undefined || v === null ? '' : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function downloadCSV(filename, headers, rows) {
    // BOM حتى يفتح Excel الملف بالترميز العربي الصحيح
    const lines = [headers.map(csvCell).join(',')].concat(rows.map(function (r) { return r.map(csvCell).join(','); }));
    download(filename, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  }

  function downloadJSON(filename, obj) {
    download(filename, JSON.stringify(obj, null, 2), 'application/json;charset=utf-8');
  }

  function readJSONFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error('لم يتم اختيار ملف'));
        return;
      }
      if (!/\.json$/i.test(file.name) && file.type && file.type.indexOf('json') === -1) {
        reject(new Error('الملف يجب أن يكون بصيغة JSON'));
        return;
      }
      const reader = new FileReader();
      reader.onload = function () {
        try {
          resolve(JSON.parse(String(reader.result).replace(/^\uFEFF/, '')));
        } catch (e) {
          reject(new Error('محتوى الملف ليس JSON صالحاً'));
        }
      };
      reader.onerror = function () { reject(new Error('تعذّر قراءة الملف')); };
      reader.readAsText(file, 'utf-8');
    });
  }

  function tableToRows(table) {
    const head = $$('thead th', table).map(function (th) { return th.textContent.trim(); });
    const rows = $$('tbody tr', table).map(function (tr) {
      return $$('td', tr).map(function (td) { return td.textContent.replace(/\s+/g, ' ').trim(); });
    }).filter(function (r) { return r.length > 1; });
    const foot = $$('tfoot tr', table).map(function (tr) {
      return $$('td, th', tr).map(function (td) { return td.textContent.replace(/\s+/g, ' ').trim(); });
    });
    return { head: head, rows: rows.concat(foot) };
  }

  function fileStamp() {
    const d = new Date();
    return DB.toISODate(d) + '_' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
  }

  /* ------------------------------------------------------------------
     17. الطباعة
     ------------------------------------------------------------------ */
  function printPage(pageEl) {
    const page = typeof pageEl === 'string' ? $('.page[data-page="' + pageEl + '"]') : pageEl;
    if (!page) return;
    page.classList.add('is-printing');
    const cleanup = function () {
      page.classList.remove('is-printing');
      global.removeEventListener('afterprint', cleanup);
    };
    global.addEventListener('afterprint', cleanup);
    setTimeout(function () {
      global.print();
      setTimeout(cleanup, 1000);
    }, 50);
  }

  function printHTML(title, html, subtitle) {
    const area = byId('printArea');
    if (!area) return;
    area.innerHTML = '<div class="print-header"><div><strong>الجمهورية اليمنية</strong><span>وزارة التربية والتعليم</span><span>مكتب التوجيه التربوي</span></div>' +
      '<div class="print-header-center"><h3>' + esc(title) + '</h3><span>' + esc(subtitle || '') + '</span></div>' +
      '<div class="print-header-end"><span>التاريخ: ' + esc(fmtDate(new Date())) + '</span></div></div>' +
      '<div class="print-body">' + html + '</div>';
    document.body.classList.add('print-custom');
    const cleanup = function () {
      document.body.classList.remove('print-custom');
      area.innerHTML = '';
      global.removeEventListener('afterprint', cleanup);
    };
    global.addEventListener('afterprint', cleanup);
    setTimeout(function () {
      global.print();
      setTimeout(cleanup, 1000);
    }, 50);
  }

  /* ------------------------------------------------------------------
     18. ربط أحداث الواجهة العامة (تُستدعى مرة واحدة من app.js)
     ------------------------------------------------------------------ */
  function bindGlobal() {
    // إغلاق المودالات
    document.addEventListener('click', function (e) {
      const closer = e.target.closest('[data-close-modal]');
      if (closer) {
        const modal = closer.closest('.modal');
        if (modal) {
          if (modal.id === 'confirmModal') resolveConfirm(false);
          else closeModal(modal.id);
        }
      }
      // إغلاق القوائم المنسدلة عند النقر خارجها
      if (!e.target.closest('.dropdown')) closeDropdowns();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (openModals.length) {
          const top = openModals[openModals.length - 1];
          if (top === 'confirmModal') resolveConfirm(false);
          else closeModal(top);
          e.preventDefault();
          return;
        }
        closeDropdowns();
        closeSidebar();
      }
      trapFocus(e);
    });

    const form = byId('formModalForm');
    if (form) form.addEventListener('submit', submitForm);

    byId('confirmOk').addEventListener('click', function () {
      if (confirmState.requireText && byId('confirmInput').value.trim() !== confirmState.requireText) return;
      resolveConfirm(true);
    });
    byId('confirmCancel').addEventListener('click', function () { resolveConfirm(false); });
    byId('confirmInput').addEventListener('input', function () {
      byId('confirmOk').disabled = this.value.trim() !== confirmState.requireText;
    });
    byId('confirmInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        byId('confirmOk').click();
      }
    });

    byId('viewModalPrint').addEventListener('click', function () {
      if (viewPrintHandler) viewPrintHandler();
    });

    // القائمة الجانبية
    byId('menuToggle').addEventListener('click', toggleSidebar);
    byId('sidebarClose').addEventListener('click', closeSidebar);
    byId('sidebarOverlay').addEventListener('click', closeSidebar);

    // القوائم المنسدلة
    byId('notifBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      toggleDropdown('notifBtn', 'notifPanel');
    });
    byId('userMenuBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      toggleDropdown('userMenuBtn', 'userPanel');
    });

    // التبويبات العامة
    $$('.tabs').forEach(function (tabs) {
      tabs.addEventListener('click', function (e) {
        const tab = e.target.closest('.tab');
        if (!tab || !tabs.contains(tab)) return;
        activateTab(tabs, tab.getAttribute('data-tab'));
        if (typeof UI.onTabChange === 'function') UI.onTabChange(tabs.id, tab.getAttribute('data-tab'));
      });
    });
  }

  /* ------------------------------------------------------------------
     19. حقل رقم الحافظة الموحّد (يطبق قاعدة القفل لمدير المدرسة)
     ------------------------------------------------------------------ */
  function nationalIdField(record, opts) {
    const o = opts || {};
    const isEdit = !!(record && record.id);
    const locked = isEdit && !(global.Auth && Auth.canEditNationalId());
    return {
      name: 'nationalId',
      label: o.label || 'رقم الحافظة',
      type: 'text',
      required: true,
      digits: true,
      dir: 'ltr',
      inputmode: 'numeric',
      icon: 'id',
      maxlength: 15,
      autocomplete: 'off',
      value: record ? record.nationalId : '',
      placeholder: 'مثال: 10123456789',
      locked: locked,
      lockedNote: 'رقم الحافظة مقفل - تعديله من صلاحيات الموجه التربوي فقط',
      hint: isEdit
        ? 'رقم الحافظة فريد. لديك صلاحية تعديله بصفتك الموجه التربوي.'
        : 'إجباري وفريد، ولا يمكن لمدير المدرسة تعديله بعد الحفظ.',
      validate: function (v) {
        if (locked) return '';
        const err = DB.validateNationalId(v);
        if (err) return err;
        if (DB.isNationalIdTaken(v, record && record.id)) {
          return 'رقم الحافظة مستخدم مسبقاً (' + DB.nationalIdOwnerLabel(DB.nationalIdOwner(v)) + ')';
        }
        return '';
      }
    };
  }

  function phoneField(name, label, value, required) {
    return {
      name: name,
      label: label,
      type: 'tel',
      dir: 'ltr',
      icon: 'phone',
      inputmode: 'tel',
      maxlength: 12,
      required: !!required,
      placeholder: '77xxxxxxx',
      value: value || '',
      validate: function (v) { return DB.validatePhone(v, required); }
    };
  }

  /* ------------------------------------------------------------------
     20. الواجهة العامة
     ------------------------------------------------------------------ */
  const UI = {
    $: $,
    $$: $$,
    byId: byId,
    esc: esc,
    icon: icon,
    setText: setText,
    setHTML: setHTML,
    show: show,
    debounce: debounce,
    fillSelect: fillSelect,

    fmtNum: fmtNum,
    fmtPct: fmtPct,
    fmtDate: fmtDate,
    fmtDateTime: fmtDateTime,
    fmtHijri: fmtHijri,
    fmtWeekday: fmtWeekday,
    fmtBytes: fmtBytes,
    relativeTime: relativeTime,
    initials: initials,
    shortName: shortName,

    avatar: avatar,
    avatarTone: avatarTone,
    cellUser: cellUser,
    badge: badge,
    statusBadge: statusBadge,
    typeBadge: typeBadge,
    actionBtn: actionBtn,
    miniProgress: miniProgress,
    gradeBadge: gradeBadge,
    emptyRow: emptyRow,
    infoRows: infoRows,

    applyTheme: applyTheme,
    applyFontSize: applyFontSize,
    applyCompact: applyCompact,
    applySettings: applySettings,
    resolveTheme: resolveTheme,
    onThemeChange: null,
    onTabChange: null,

    PAGE_META: PAGE_META,
    showPage: showPage,
    currentPage: getCurrentPage,
    openSidebar: openSidebar,
    closeSidebar: closeSidebar,
    closeDropdowns: closeDropdowns,
    activateTab: activateTab,

    openModal: openModal,
    closeModal: closeModal,
    closeTopModal: closeTopModal,
    isModalOpen: isModalOpen,
    openForm: openForm,
    form: formApi,
    openView: openView,
    confirm: confirmDialog,
    toast: toast,
    loading: loading,

    paginate: paginate,
    renderPagination: renderPagination,

    charts: {
      bar: barChart,
      hbar: hBarChart,
      line: lineChart,
      donut: donutChart,
      empty: chartEmpty
    },

    download: download,
    downloadCSV: downloadCSV,
    downloadJSON: downloadJSON,
    readJSONFile: readJSONFile,
    tableToRows: tableToRows,
    fileStamp: fileStamp,
    printPage: printPage,
    printHTML: printHTML,

    nationalIdField: nationalIdField,
    phoneField: phoneField,

    bindGlobal: bindGlobal
  };

  global.UI = UI;
})(window);
