/* المحاسب المالي Pro — طبقة البيانات
 * متوافقة مع مفاتيح الإصدار السابق (almohaseb_pro_*) حتى لا تضيع البيانات القديمة.
 * تعمل على localStorage، وتتحول تلقائياً للذاكرة المؤقتة إن كان التخزين محجوباً. */
(function () {
  const PREFIX = 'almohaseb_pro_';
  const mem = new Map();
  let persistent = true;
  try { const k = '__t'; window.localStorage.setItem(k, '1'); window.localStorage.removeItem(k); }
  catch (e) { persistent = false; }

  const raw = {
    get(k) { try { return persistent ? localStorage.getItem(k) : (mem.has(k) ? mem.get(k) : null); } catch (e) { return mem.get(k) ?? null; } },
    set(k, v) { try { if (persistent) localStorage.setItem(k, v); else mem.set(k, v); return true; } catch (e) { mem.set(k, v); return false; } },
    del(k) { try { if (persistent) localStorage.removeItem(k); } catch (e) {} mem.delete(k); },
    keys() { try { return persistent ? Object.keys(localStorage) : [...mem.keys()]; } catch (e) { return [...mem.keys()]; } }
  };

  const ENTITIES = ['users', 'customers', 'suppliers', 'products', 'invoices', 'quotes', 'purchases', 'expenses', 'activities'];

  const DEFAULT_SETTINGS = {
    company: { name: '', address: '', phone: '', email: '', taxNumber: '', crNumber: '', logo: '', currency: 'SAR', currencySymbol: 'ر.س', language: 'ar', dateFormat: 'dd/MM/yyyy' },
    invoice: { prefix: 'INV', quotePrefix: 'QT', purchasePrefix: 'PUR', startingNumber: 1, taxRate: 15, taxName: 'ضريبة القيمة المضافة', pricesIncludeTax: false, dueDays: 14, terms: 'يرجى السداد خلال المدة المحددة. شكراً لتعاملكم معنا.', notes: '', showLogo: true, showQR: true },
    app: { theme: 'auto', accent: 'emerald', digits: 'latn', sidebarCollapsed: false, notifications: true, autoBackup: false, backupInterval: 7 },
    expenseCategories: ['إيجار', 'رواتب', 'كهرباء ومياه', 'إنترنت واتصالات', 'تسويق وإعلان', 'نقل ومواصلات', 'صيانة', 'مستلزمات مكتبية', 'رسوم حكومية', 'أخرى'],
    productCategories: ['عام']
  };

  function deepMerge(base, extra) {
    const out = Array.isArray(base) ? [...base] : { ...base };
    if (!extra || typeof extra !== 'object') return out;
    Object.keys(extra).forEach(k => {
      const v = extra[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) out[k] = deepMerge(base[k], v);
      else if (v !== undefined) out[k] = v;
    });
    return out;
  }

  const listeners = new Set();

  const Store = {
    persistent,
    get(key) { const v = raw.get(PREFIX + key); if (v == null) return null; try { return JSON.parse(v); } catch (e) { return null; } },
    set(key, value) { raw.set(PREFIX + key, JSON.stringify(value)); listeners.forEach(fn => { try { fn(key); } catch (e) {} }); return true; },
    remove(key) { raw.del(PREFIX + key); },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    init() {
      ENTITIES.forEach(e => { if (!Array.isArray(this.get(e))) this.set(e, []); });
      this.set('settings', deepMerge(DEFAULT_SETTINGS, this.get('settings') || {}));
      // ترحيل بيانات الإصدار القديم: الفواتير كانت قد تخلو من بعض الحقول
      const inv = this.all('invoices');
      let changed = false;
      inv.forEach(d => {
        if (!Array.isArray(d.items)) { d.items = []; changed = true; }
        if (!Array.isArray(d.payments)) { d.payments = d.paidAmount ? [{ id: this.uid(), amount: +d.paidAmount, date: d.date || today(), method: 'cash', note: '' }] : []; changed = true; }
      });
      if (changed) this.set('invoices', inv);
      this.set('initialized', true);
    },

    uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); },
    all(entity) { return this.get(entity) || []; },
    byId(entity, id) { return this.all(entity).find(x => x.id === id) || null; },
    create(entity, data, silent) {
      const items = this.all(entity);
      const now = new Date().toISOString();
      const item = { ...data, id: data.id || this.uid(), createdAt: now, updatedAt: now };
      items.push(item); this.set(entity, items);
      if (!silent) this.log('create', entity, item);
      return item;
    },
    update(entity, id, data, silent) {
      const items = this.all(entity);
      const i = items.findIndex(x => x.id === id);
      if (i < 0) return null;
      items[i] = { ...items[i], ...data, updatedAt: new Date().toISOString() };
      this.set(entity, items);
      if (!silent) this.log('update', entity, items[i]);
      return items[i];
    },
    remove_(entity, id) {
      const items = this.all(entity);
      const item = items.find(x => x.id === id);
      this.set(entity, items.filter(x => x.id !== id));
      if (item) this.log('delete', entity, item);
      return item;
    },

    settings() { return deepMerge(DEFAULT_SETTINGS, this.get('settings') || {}); },
    saveSettings(patch) { const s = deepMerge(this.settings(), patch); this.set('settings', s); return s; },

    log(action, entity, item) {
      if (entity === 'activities' || entity === 'users') return;
      const acts = this.all('activities');
      acts.unshift({ id: this.uid(), action, entity, label: item.number || item.name || item.title || item.description || '', at: new Date().toISOString(), user: (this.currentUser() || {}).name || '' });
      this.set('activities', acts.slice(0, 300));
    },

    // ---------- المستخدم والجلسة ----------
    currentUser() { return this.get('currentUser') || (() => { try { return JSON.parse(sessionStorage.getItem(PREFIX + 'currentUser')); } catch (e) { return null; } })(); },
    setCurrentUser(u, remember = true) {
      const safe = u ? { id: u.id, name: u.name, email: u.email, role: u.role || 'admin' } : null;
      if (!safe) { this.remove('currentUser'); try { sessionStorage.removeItem(PREFIX + 'currentUser'); } catch (e) {} return; }
      if (remember || !persistent) this.set('currentUser', safe);
      else { try { sessionStorage.setItem(PREFIX + 'currentUser', JSON.stringify(safe)); } catch (e) { this.set('currentUser', safe); } }
    },

    async hash(password, salt) {
      const text = salt + '::' + password;
      try {
        if (window.crypto && crypto.subtle) {
          const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
          return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
        }
      } catch (e) {}
      let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
      return 'f' + (h >>> 0).toString(16);
    },
    async register({ name, email, password, company, phone }) {
      email = email.trim().toLowerCase();
      if (this.all('users').some(u => (u.email || '').toLowerCase() === email)) throw new Error('هذا البريد الإلكتروني مسجّل مسبقاً');
      const salt = this.uid();
      const user = this.create('users', { name, email, phone: phone || '', role: 'admin', status: 'active', salt, passwordHash: await this.hash(password, salt) });
      if (company) this.saveSettings({ company: { name: company, email } });
      return user;
    },
    async login(email, password) {
      email = email.trim().toLowerCase();
      const user = this.all('users').find(u => (u.email || '').toLowerCase() === email);
      if (!user) throw new Error('البريد الإلكتروني أو كلمة المرور غير صحيحة');
      if (user.passwordHash) {
        if (await this.hash(password, user.salt) !== user.passwordHash) throw new Error('البريد الإلكتروني أو كلمة المرور غير صحيحة');
      } else {
        // حساب من الإصدار القديم بكلمة مرور نصية: نتحقق ثم نشفّرها
        if ((user.password || '') !== password) throw new Error('البريد الإلكتروني أو كلمة المرور غير صحيحة');
        const salt = this.uid();
        this.update('users', user.id, { salt, passwordHash: await this.hash(password, salt), password: undefined }, true);
      }
      return this.byId('users', user.id);
    },
    async changePassword(userId, oldPass, newPass) {
      const u = this.byId('users', userId);
      if (!u) throw new Error('المستخدم غير موجود');
      const ok = u.passwordHash ? (await this.hash(oldPass, u.salt)) === u.passwordHash : u.password === oldPass;
      if (!ok) throw new Error('كلمة المرور الحالية غير صحيحة');
      const salt = this.uid();
      this.update('users', userId, { salt, passwordHash: await this.hash(newPass, salt), password: undefined }, true);
    },

    // ---------- الترقيم ----------
    nextNumber(type) {
      const s = this.settings().invoice;
      const map = { invoices: s.prefix || 'INV', quotes: s.quotePrefix || 'QT', purchases: s.purchasePrefix || 'PUR' };
      const prefix = map[type];
      const docs = this.all(type);
      let max = (+s.startingNumber || 1) - 1;
      docs.forEach(d => { const m = String(d.number || '').match(/(\d+)$/); if (m) max = Math.max(max, +m[1]); });
      return `${prefix}-${String(max + 1).padStart(4, '0')}`;
    },

    // ---------- النسخ الاحتياطي ----------
    exportAll() {
      const out = { app: 'almohaseb-pro', version: 2, exportedAt: new Date().toISOString(), data: {} };
      [...ENTITIES, 'settings'].forEach(k => { out.data[k] = this.get(k); });
      out.data.users = (out.data.users || []).map(u => ({ ...u }));
      return out;
    },
    importAll(json) {
      const data = json && json.data ? json.data : json;
      if (!data || typeof data !== 'object') throw new Error('ملف غير صالح');
      [...ENTITIES, 'settings'].forEach(k => { if (data[k] !== undefined && data[k] !== null) this.set(k, data[k]); });
      this.init();
    },
    wipe(keepUsers = true) {
      ENTITIES.forEach(e => { if (keepUsers && e === 'users') return; this.set(e, []); });
    }
  };

  function today() { return new Date().toISOString().slice(0, 10); }

  // ---------- الحسابات المالية ----------
  const Calc = {
    line(it, taxRate, inclusive) {
      const qty = +it.qty || 0, price = +it.price || 0, disc = +it.discount || 0;
      const rate = it.taxRate === undefined || it.taxRate === '' ? taxRate : +it.taxRate;
      let gross = qty * price - disc;
      let net, tax;
      if (inclusive) { net = gross / (1 + rate / 100); tax = gross - net; }
      else { net = gross; tax = gross * rate / 100; }
      return { net, tax, total: net + tax, rate };
    },
    doc(d) {
      const s = Store.settings().invoice;
      const taxRate = d.taxRate ?? s.taxRate;
      const inclusive = d.pricesIncludeTax ?? s.pricesIncludeTax;
      let sub = 0, tax = 0;
      (d.items || []).forEach(it => { const l = Calc.line(it, taxRate, inclusive); sub += l.net; tax += l.tax; });
      const docDisc = +d.discount || 0;
      if (docDisc && sub > 0) { const ratio = Math.max(0, (sub - docDisc) / sub); tax *= ratio; sub = sub - docDisc; }
      const shipping = +d.shipping || 0;
      const total = round(sub + tax + shipping);
      const paid = round((d.payments || []).reduce((a, p) => a + (+p.amount || 0), 0));
      return { subtotal: round(sub), tax: round(tax), discount: docDisc, shipping, total, paid, due: round(Math.max(0, total - paid)) };
    },
    status(d) {
      if (d.status === 'draft' || d.status === 'cancelled') return d.status;
      const t = Calc.doc(d);
      if (t.total > 0 && t.paid >= t.total - 0.004) return 'paid';
      if (d.dueDate && d.dueDate < today()) return 'overdue';
      if (t.paid > 0) return 'partial';
      return 'unpaid';
    },
    quoteStatus(q) {
      if (q.status === 'converted' || q.status === 'rejected' || q.status === 'accepted' || q.status === 'draft') return q.status;
      if (q.validUntil && q.validUntil < today()) return 'expired';
      return 'sent';
    }
  };
  function round(n) { return Math.round((+n || 0) * 100) / 100; }

  window.Store = Store;
  window.Calc = Calc;
  window.todayISO = today;
  window.round2 = round;
  Store.init();
})();
