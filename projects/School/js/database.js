/* =====================================================================
   js/database.js
   قاعدة البيانات المحلية (LocalStorage) + البيانات الأولية (Seed Data)
   + التصدير والاستيراد + دوال الإحصائيات المشتركة
   نظام إدارة المدارس والتوجيه التربوي - الجمهورية اليمنية
   ===================================================================== */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------
     01. الثوابت العامة
     ------------------------------------------------------------------ */
  const DB_KEY = 'sms_database';
  const SETTINGS_KEY = 'sms_settings';
  const DB_VERSION = 1;
  const APP_VERSION = '1.0.0';
  const MAX_AUDIT = 3000;
  const MAX_NOTIFICATIONS = 300;
  const STORAGE_LIMIT = 5 * 1024 * 1024; // الحد التقريبي لمساحة LocalStorage في المتصفحات

  const COLLECTIONS = [
    'users', 'schools', 'teachers', 'staff', 'students',
    'classes', 'subjects', 'attendance', 'grades', 'audit', 'notifications'
  ];

  // الجداول التي تحتوي على حقل رقم الحافظة (يجب أن يكون فريداً عبرها جميعاً)
  const NATIONAL_ID_COLLECTIONS = ['users', 'teachers', 'staff', 'students'];

  // الجداول الخاصة بمدرسة معيّنة (تُصدَّر في النسخة الاحتياطية للمدرسة)
  const SCHOOL_COLLECTIONS = ['teachers', 'staff', 'students', 'classes', 'subjects', 'attendance', 'grades'];

  const GOVERNORATES = [
    'أمانة العاصمة', 'صنعاء', 'إب', 'تعز', 'عدن', 'الحديدة', 'ذمار', 'حضرموت', 'حجة',
    'البيضاء', 'لحج', 'أبين', 'شبوة', 'المهرة', 'مأرب', 'الجوف', 'عمران', 'صعدة',
    'المحويت', 'ريمة', 'الضالع', 'أرخبيل سقطرى'
  ];

  const IBB_DISTRICTS = [
    'المشنة', 'الظهار', 'جبلة', 'يريم', 'السياني', 'ذي السفال', 'العدين', 'بعدان',
    'المخادر', 'حبيش', 'السبرة', 'الرضمة', 'السدة', 'النادرة', 'القفر', 'الشعر',
    'مذيخرة', 'حزم العدين', 'فرع العدين', 'إب'
  ];

  const GRADE_LEVELS = [
    { level: 1, name: 'الأول الأساسي', short: 'الأول', stage: 'أساسي' },
    { level: 2, name: 'الثاني الأساسي', short: 'الثاني', stage: 'أساسي' },
    { level: 3, name: 'الثالث الأساسي', short: 'الثالث', stage: 'أساسي' },
    { level: 4, name: 'الرابع الأساسي', short: 'الرابع', stage: 'أساسي' },
    { level: 5, name: 'الخامس الأساسي', short: 'الخامس', stage: 'أساسي' },
    { level: 6, name: 'السادس الأساسي', short: 'السادس', stage: 'أساسي' },
    { level: 7, name: 'السابع الأساسي', short: 'السابع', stage: 'أساسي' },
    { level: 8, name: 'الثامن الأساسي', short: 'الثامن', stage: 'أساسي' },
    { level: 9, name: 'التاسع الأساسي', short: 'التاسع', stage: 'أساسي' },
    { level: 10, name: 'الأول الثانوي', short: 'أول ثانوي', stage: 'ثانوي' },
    { level: 11, name: 'الثاني الثانوي', short: 'ثاني ثانوي', stage: 'ثانوي' },
    { level: 12, name: 'الثالث الثانوي', short: 'ثالث ثانوي', stage: 'ثانوي' }
  ];

  const SECTIONS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

  const SCHOOL_TYPES = ['بنين', 'بنات', 'مختلط'];
  const SCHOOL_STAGES = ['أساسي', 'ثانوي', 'أساسي وثانوي'];

  const STAFF_JOBS = [
    'وكيل المدرسة', 'وكيل شؤون الطلاب', 'إداري', 'سكرتير', 'أمين صندوق',
    'أمين مكتبة', 'مشرف مختبر', 'أخصائي اجتماعي', 'حارس أمن', 'عامل نظافة'
  ];

  const STAFF_SHIFTS = ['صباحي', 'مسائي', 'دوام كامل'];

  const QUALIFICATIONS = ['ثانوية عامة', 'دبلوم معلمين', 'دبلوم عالٍ', 'بكالوريوس', 'ماجستير', 'دكتوراه'];

  const SUBJECT_CATALOG = [
    { code: 'QUR', name: 'القرآن الكريم', levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], weekly: 4 },
    { code: 'ISL', name: 'التربية الإسلامية', levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], weekly: 3 },
    { code: 'ARB', name: 'اللغة العربية', levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], weekly: 6 },
    { code: 'ENG', name: 'اللغة الإنجليزية', levels: [4, 5, 6, 7, 8, 9, 10, 11, 12], weekly: 4 },
    { code: 'MTH', name: 'الرياضيات', levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], weekly: 5 },
    { code: 'SCI', name: 'العلوم', levels: [1, 2, 3, 4, 5, 6, 7, 8, 9], weekly: 4 },
    { code: 'SOC', name: 'الاجتماعيات', levels: [4, 5, 6, 7, 8, 9], weekly: 3 },
    { code: 'PHY', name: 'الفيزياء', levels: [10, 11, 12], weekly: 4 },
    { code: 'CHM', name: 'الكيمياء', levels: [10, 11, 12], weekly: 3 },
    { code: 'BIO', name: 'الأحياء', levels: [10, 11, 12], weekly: 3 }
  ];

  const ATTENDANCE_STATUS = {
    present: 'حاضر',
    absent: 'غائب',
    late: 'متأخر',
    excused: 'بعذر'
  };

  const TEACHER_STATUS = { active: 'على رأس العمل', leave: 'إجازة', transferred: 'منقول' };
  const STAFF_STATUS = { active: 'على رأس العمل', leave: 'إجازة', transferred: 'منقول' };
  const STUDENT_STATUS = { active: 'منتظم', transferred: 'منقول', withdrawn: 'منسحب' };
  const USER_STATUS = { active: 'نشط', disabled: 'معطّل' };
  const SCHOOL_STATUS = { active: 'تعمل', inactive: 'موقوفة' };
  const ROLE_LABELS = { supervisor: 'الموجه التربوي', principal: 'مدير المدرسة' };

  const AUDIT_ACTIONS = {
    login: 'تسجيل دخول',
    logout: 'تسجيل خروج',
    create: 'إضافة',
    update: 'تعديل',
    delete: 'حذف',
    attendance: 'حضور',
    grades: 'درجات',
    backup: 'نسخ احتياطي',
    system: 'نظام'
  };

  // توزيع الدرجة المعتمد: المحصلة 40 + الاختبار 60 = 100، والنجاح من 50
  const GRADE_SCHEME = { work: 40, exam: 60, total: 100, pass: 50 };

  // أيام العطلة الأسبوعية في المدارس (0 = الأحد ... 4 = الخميس، 5 = الجمعة، 6 = السبت)
  const DEFAULT_WEEKEND = [4, 5];

  const DEFAULT_SETTINGS = {
    theme: 'light',        // light | dark | system
    fontSize: 'medium',    // small | medium | large
    compactTables: false,
    toasts: true,
    pageSize: 10,
    installDismissedAt: null
  };

  /* ------------------------------------------------------------------
     02. الحالة الداخلية
     ------------------------------------------------------------------ */
  let data = null;
  let settingsCache = null;
  let idCounter = 0;
  const changeListeners = [];

  // سياسة الصلاحيات يتم ضبطها من auth.js (حتى تبقى قاعدة البيانات مستقلة)
  const policy = {
    canEditNationalId: function () { return true; },
    actor: function () { return null; }
  };

  /* ------------------------------------------------------------------
     03. أدوات مساعدة عامة
     ------------------------------------------------------------------ */
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function nowISO() {
    return new Date().toISOString();
  }

  function pad(n, size) {
    let s = String(n);
    while (s.length < (size || 2)) s = '0' + s;
    return s;
  }

  // تاريخ محلي بصيغة YYYY-MM-DD (بدون تحويل للتوقيت العالمي)
  function toISODate(date) {
    const d = date instanceof Date ? date : new Date(date);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseISODate(iso) {
    if (!iso) return null;
    const parts = String(iso).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function todayISO() {
    return toISODate(new Date());
  }

  function addDays(date, days) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() + days);
    return d;
  }

  function daysAgoISO(days) {
    return toISODate(addDays(new Date(), -days));
  }

  function isWeekend(date) {
    const d = date instanceof Date ? date : parseISODate(date);
    if (!d) return false;
    const weekend = (data && data.meta && Array.isArray(data.meta.weekendDays)) ? data.meta.weekendDays : DEFAULT_WEEKEND;
    return weekend.indexOf(d.getDay()) !== -1;
  }

  function generateId(prefix) {
    idCounter = (idCounter + 1) % 1679616;
    return (prefix || 'id') + '_' + Date.now().toString(36) + idCounter.toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function round(value, digits) {
    const f = Math.pow(10, digits === undefined ? 1 : digits);
    return Math.round((Number(value) || 0) * f) / f;
  }

  function normalizeDigits(value) {
    // تحويل الأرقام العربية والفارسية إلى أرقام لاتينية
    return String(value === undefined || value === null ? '' : value)
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
      .trim();
  }

  function normalizeText(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/[إأآا]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[\u064B-\u0652]/g, '')
      .toLowerCase()
      .trim();
  }

  // دالة تجزئة بسيطة (cyrb53) لكلمات المرور - مناسبة للتخزين المحلي غير المتصل
  function cyrb53(str, seed) {
    let h1 = 0xdeadbeef ^ (seed || 0);
    let h2 = 0x41c6ce57 ^ (seed || 0);
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
    h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
    h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  function hashPassword(password) {
    const pw = String(password || '');
    return 'h1$' + cyrb53('sms::' + pw + '::yemen', 7) + cyrb53(pw.split('').reverse().join('') + '::school', 13);
  }

  function verifyPassword(password, hash) {
    return hashPassword(password) === hash;
  }

  // مولّد أرقام عشوائية ثابت (حتى تكون البيانات الأولية متطابقة في كل مرة)
  function createRandom(seed) {
    let a = seed >>> 0;
    const next = function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      next: next,
      int: function (min, max) { return Math.floor(next() * (max - min + 1)) + min; },
      pick: function (list) { return list[Math.floor(next() * list.length)]; },
      chance: function (p) { return next() < p; }
    };
  }

  function gradeLabel(total) {
    if (total === null || total === undefined || total === '' || isNaN(total)) return '—';
    const t = Number(total);
    if (t >= 90) return 'ممتاز';
    if (t >= 80) return 'جيد جداً';
    if (t >= 65) return 'جيد';
    if (t >= 50) return 'مقبول';
    return 'ضعيف';
  }

  function gradeLevelInfo(level) {
    return GRADE_LEVELS.find(function (g) { return g.level === Number(level); }) || null;
  }

  function levelsForStage(stage) {
    if (stage === 'أساسي') return GRADE_LEVELS.filter(function (g) { return g.level <= 9; });
    if (stage === 'ثانوي') return GRADE_LEVELS.filter(function (g) { return g.level >= 10; });
    return GRADE_LEVELS.slice();
  }

  function validateNationalId(value) {
    const v = normalizeDigits(value);
    if (!v) return 'رقم الحافظة إجباري';
    if (!/^\d+$/.test(v)) return 'رقم الحافظة يجب أن يحتوي على أرقام فقط';
    if (v.length < 6 || v.length > 15) return 'رقم الحافظة يجب أن يكون بين 6 و 15 رقماً';
    return '';
  }

  function validatePhone(value, required) {
    const v = normalizeDigits(value).replace(/[\s-]/g, '');
    if (!v) return required ? 'رقم الهاتف إجباري' : '';
    if (!/^(7[01378]\d{7}|0\d{6,8})$/.test(v)) return 'رقم هاتف يمني غير صحيح (مثال: 777123456)';
    return '';
  }

  /* ------------------------------------------------------------------
     04. التخزين (قراءة / كتابة)
     ------------------------------------------------------------------ */
  function storageAvailable() {
    try {
      const k = '__sms_test__';
      global.localStorage.setItem(k, '1');
      global.localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  const memoryStore = {};
  const store = {
    get: function (key) {
      try { return global.localStorage.getItem(key); } catch (e) { return memoryStore[key] || null; }
    },
    set: function (key, value) {
      try {
        global.localStorage.setItem(key, value);
        return true;
      } catch (e) {
        memoryStore[key] = value;
        if (e && (e.name === 'QuotaExceededError' || e.code === 22)) {
          throw new Error('QUOTA_EXCEEDED');
        }
        return false;
      }
    },
    remove: function (key) {
      try { global.localStorage.removeItem(key); } catch (e) { delete memoryStore[key]; }
    }
  };

  function emptyDatabase() {
    const db = {
      meta: {
        version: DB_VERSION,
        appVersion: APP_VERSION,
        createdAt: nowISO(),
        seededAt: null,
        updatedAt: nowISO(),
        academicYear: '1447-1448هـ',
        academicYearGregorian: '2026-2027',
        weekendDays: DEFAULT_WEEKEND.slice(),
        gradeScheme: clone(GRADE_SCHEME),
        lastBackups: {}
      }
    };
    COLLECTIONS.forEach(function (c) { db[c] = []; });
    return db;
  }

  function ensureShape(db) {
    if (!db || typeof db !== 'object') return emptyDatabase();
    const base = emptyDatabase();
    db.meta = Object.assign({}, base.meta, db.meta || {});
    if (!db.meta.lastBackups || typeof db.meta.lastBackups !== 'object') db.meta.lastBackups = {};
    COLLECTIONS.forEach(function (c) {
      if (!Array.isArray(db[c])) db[c] = [];
    });
    return db;
  }

  function load() {
    const raw = store.get(DB_KEY);
    if (!raw) return null;
    try {
      return ensureShape(JSON.parse(raw));
    } catch (e) {
      console.error('تعذّر قراءة قاعدة البيانات، سيتم إنشاء نسخة جديدة', e);
      return null;
    }
  }

  function save() {
    if (!data) return false;
    data.meta.updatedAt = nowISO();
    store.set(DB_KEY, JSON.stringify(data));
    changeListeners.forEach(function (fn) {
      try { fn(); } catch (e) { console.error(e); }
    });
    return true;
  }

  function onChange(fn) {
    if (typeof fn === 'function') changeListeners.push(fn);
  }

  /* ------------------------------------------------------------------
     05. توليد البيانات الأولية اليمنية (Seed Data)
     ------------------------------------------------------------------ */
  const MALE_NAMES = [
    'محمد', 'أحمد', 'علي', 'عبدالله', 'عبدالرحمن', 'صالح', 'ناصر', 'فيصل', 'خالد', 'عمر',
    'يحيى', 'حسين', 'عبدالكريم', 'فؤاد', 'ماجد', 'عادل', 'هشام', 'وليد', 'مازن', 'رشاد',
    'أنور', 'نبيل', 'عمار', 'معاذ', 'أسامة', 'بسام', 'زكريا', 'إبراهيم', 'منصور', 'توفيق',
    'عبدالملك', 'عبدالسلام', 'جمال', 'سامي', 'طارق', 'مراد', 'نشوان', 'هاني', 'وضاح', 'أيمن',
    'يوسف', 'مصطفى', 'عبدالعزيز', 'سليمان', 'حمزة', 'بلال', 'أكرم', 'عصام', 'رضوان', 'غالب'
  ];

  const FEMALE_NAMES = [
    'فاطمة', 'عائشة', 'مريم', 'خديجة', 'أسماء', 'سمية', 'هدى', 'أمل', 'نور', 'رحاب',
    'إيمان', 'سارة', 'آمنة', 'بلقيس', 'أروى', 'شيماء', 'رغد', 'هبة', 'منى', 'سلوى',
    'ابتسام', 'نجلاء', 'وفاء', 'ريم', 'زينب', 'حنان', 'سعاد', 'نادية', 'لمياء', 'أفراح',
    'غدير', 'جميلة', 'صفاء', 'ياسمين', 'رنا', 'دعاء', 'إسراء', 'آلاء', 'تسنيم', 'ملاك'
  ];

  const FAMILY_NAMES = [
    'الحميري', 'العنسي', 'الشرعبي', 'الإرياني', 'الأغبري', 'الصبري', 'المخلافي', 'العديني',
    'الشميري', 'القدسي', 'الوصابي', 'السياني', 'اليريمي', 'الجبلي', 'العواضي', 'الحداء',
    'الكبسي', 'الأهدل', 'باوزير', 'الزبيري', 'الشامي', 'المقطري', 'البعداني', 'السبري',
    'الشعيبي', 'العامري', 'الحكيمي', 'الدبعي', 'المذحجي', 'النهمي', 'الريمي', 'الحاشدي',
    'الصلوي', 'الذبحاني', 'الأكحلي', 'البريهي', 'الظاهري', 'الحبيشي', 'العزي', 'الخولاني'
  ];

  function buildSeed() {
    const rnd = createRandom(20261126);
    const db = emptyDatabase();
    const now = new Date();
    const createdBase = addDays(now, -75);
    const usedNationalIds = {};
    const usedNames = {};
    let seq = 0;

    function sid(prefix) {
      seq += 1;
      return prefix + '_' + seq.toString(36);
    }

    function nationalId() {
      let v;
      do {
        v = '1' + pad(rnd.int(0, 9999999999), 10);
      } while (usedNationalIds[v]);
      usedNationalIds[v] = true;
      return v;
    }

    function phone() {
      const prefix = rnd.pick(['77', '73', '71', '70', '78']);
      return prefix + pad(rnd.int(0, 9999999), 7);
    }

    function personName(gender) {
      let name;
      let tries = 0;
      do {
        const first = gender === 'female' ? rnd.pick(FEMALE_NAMES) : rnd.pick(MALE_NAMES);
        const father = rnd.pick(MALE_NAMES);
        const grand = rnd.pick(MALE_NAMES);
        const family = rnd.pick(FAMILY_NAMES);
        name = first + ' ' + father + ' ' + grand + ' ' + family;
        tries += 1;
      } while (usedNames[name] && tries < 50);
      usedNames[name] = true;
      return name;
    }

    function pastDate(minDays, maxDays) {
      return toISODate(addDays(now, -rnd.int(minDays, maxDays)));
    }

    function stamp(daysAgo) {
      const d = addDays(now, -daysAgo);
      d.setHours(rnd.int(7, 13), rnd.int(0, 59), rnd.int(0, 59));
      return d.toISOString();
    }

    /* ---------- الموجه التربوي ---------- */
    const supervisorId = 'usr_admin';
    db.users.push({
      id: supervisorId,
      role: 'supervisor',
      username: 'admin',
      password: hashPassword('admin123'),
      fullName: 'فؤاد علي صالح العنسي',
      nationalId: nationalId(),
      phone: '777100200',
      email: 'supervisor@ibb-edu.ye',
      schoolId: null,
      status: 'active',
      lastLogin: stamp(1),
      createdAt: createdBase.toISOString(),
      updatedAt: createdBase.toISOString()
    });

    /* ---------- المدارس ---------- */
    const schoolDefs = [
      {
        code: 'IB-101', name: 'مدرسة الثورة للبنين', type: 'بنين', stage: 'أساسي وثانوي',
        district: 'المشنة', address: 'حي المشنة - شارع تعز', phone: '04412345', foundedYear: 1972,
        capacity: 900, levels: [7, 8, 9, 10], perClass: [16, 18],
        principal: { username: 'manager1', fullName: 'عبدالكريم محمد ناصر الحميري', gender: 'male', phone: '777234561', email: 'althawra@ibb-edu.ye' },
        attendanceBias: 0.93
      },
      {
        code: 'IB-102', name: 'مدرسة الزهراء للبنات', type: 'بنات', stage: 'أساسي وثانوي',
        district: 'الظهار', address: 'حي الظهار - جوار جامع الجند', phone: '04423456', foundedYear: 1985,
        capacity: 800, levels: [7, 8, 9, 10], perClass: [15, 18],
        principal: { username: 'manager2', fullName: 'أمل عبدالله أحمد الإرياني', gender: 'female', phone: '733456782', email: 'alzahraa@ibb-edu.ye' },
        attendanceBias: 0.95
      },
      {
        code: 'IB-103', name: 'مدرسة 22 مايو الأساسية للبنين', type: 'بنين', stage: 'أساسي',
        district: 'جبلة', address: 'مدينة جبلة - الحي القديم', phone: '04434567', foundedYear: 1991,
        capacity: 600, levels: [4, 5, 6], perClass: [14, 17],
        principal: { username: 'manager3', fullName: 'صالح يحيى حسين الوصابي', gender: 'male', phone: '711567893', email: 'may22@ibb-edu.ye' },
        attendanceBias: 0.82
      }
    ];

    const schoolDocs = [];

    schoolDefs.forEach(function (def, schoolIndex) {
      const schoolId = 'sch_' + (schoolIndex + 1);
      const schoolCreated = addDays(createdBase, schoolIndex).toISOString();
      const isGirls = def.type === 'بنات';
      const gender = isGirls ? 'female' : 'male';

      const school = {
        id: schoolId,
        code: def.code,
        name: def.name,
        type: def.type,
        stage: def.stage,
        governorate: 'إب',
        district: def.district,
        address: def.address,
        phone: def.phone,
        foundedYear: def.foundedYear,
        capacity: def.capacity,
        status: 'active',
        notes: '',
        createdAt: schoolCreated,
        updatedAt: schoolCreated
      };
      db.schools.push(school);
      schoolDocs.push({ school: school, def: def });

      /* ---------- مدير المدرسة ---------- */
      const principalId = 'usr_p' + (schoolIndex + 1);
      db.users.push({
        id: principalId,
        role: 'principal',
        username: def.principal.username,
        password: hashPassword('123456'),
        fullName: def.principal.fullName,
        nationalId: nationalId(),
        phone: def.principal.phone,
        email: def.principal.email,
        schoolId: schoolId,
        status: 'active',
        lastLogin: stamp(schoolIndex + 1),
        createdAt: schoolCreated,
        updatedAt: schoolCreated
      });

      /* ---------- المواد الخاصة بالمراحل الموجودة في المدرسة ---------- */
      const schoolSubjects = SUBJECT_CATALOG.filter(function (s) {
        return s.levels.some(function (l) { return def.levels.indexOf(l) !== -1; });
      }).map(function (s) {
        return {
          id: sid('sub'),
          schoolId: schoolId,
          code: s.code + '-' + (schoolIndex + 1),
          name: s.name,
          levels: s.levels.filter(function (l) { return def.levels.indexOf(l) !== -1; }),
          weeklyLessons: s.weekly,
          maxScore: GRADE_SCHEME.total,
          passScore: GRADE_SCHEME.pass,
          teacherId: null,
          createdAt: schoolCreated,
          updatedAt: schoolCreated
        };
      });

      /* ---------- المعلمون (معلم لكل مادة + إضافيون) ---------- */
      const teacherSpecs = schoolSubjects.map(function (s) { return s.name; });
      if (teacherSpecs.indexOf('الرياضيات') !== -1) teacherSpecs.push('الرياضيات');
      if (teacherSpecs.indexOf('اللغة العربية') !== -1) teacherSpecs.push('اللغة العربية');

      const schoolTeachers = teacherSpecs.map(function (spec, i) {
        const status = (i === teacherSpecs.length - 1 && schoolIndex === 0) ? 'leave' : 'active';
        return {
          id: sid('tch'),
          schoolId: schoolId,
          fullName: personName(gender),
          nationalId: nationalId(),
          gender: gender,
          phone: phone(),
          specialization: spec,
          qualification: rnd.pick(['بكالوريوس', 'بكالوريوس', 'بكالوريوس', 'دبلوم معلمين', 'ماجستير', 'دبلوم عالٍ']),
          weeklyLessons: rnd.int(14, 24),
          hireDate: pastDate(800, 7000),
          status: status,
          address: def.district + ' - إب',
          notes: '',
          createdAt: schoolCreated,
          updatedAt: schoolCreated
        };
      });
      db.teachers = db.teachers.concat(schoolTeachers);

      // إسناد المواد للمعلمين حسب التخصص
      schoolSubjects.forEach(function (subject) {
        const t = schoolTeachers.find(function (x) { return x.specialization === subject.name; });
        subject.teacherId = t ? t.id : null;
      });
      // مادة واحدة بدون معلم في المدرسة الثالثة (لإظهار التنبيه الذكي)
      if (schoolIndex === 2) {
        const soc = schoolSubjects.find(function (s) { return s.name === 'الاجتماعيات'; });
        if (soc) soc.teacherId = null;
      }
      db.subjects = db.subjects.concat(schoolSubjects);

      /* ---------- الموظفون ---------- */
      const jobs = schoolIndex === 2
        ? ['وكيل المدرسة', 'إداري', 'سكرتير', 'أخصائي اجتماعي', 'حارس أمن', 'عامل نظافة']
        : ['وكيل المدرسة', 'وكيل شؤون الطلاب', 'إداري', 'سكرتير', 'أمين صندوق', 'أمين مكتبة', 'مشرف مختبر', 'أخصائي اجتماعي', 'حارس أمن', 'حارس أمن', 'عامل نظافة'];
      jobs.forEach(function (job) {
        const staffGender = (job === 'حارس أمن') ? 'male' : gender;
        db.staff.push({
          id: sid('stf'),
          schoolId: schoolId,
          fullName: personName(staffGender),
          nationalId: nationalId(),
          gender: staffGender,
          jobTitle: job,
          phone: phone(),
          shift: job === 'حارس أمن' ? rnd.pick(['صباحي', 'مسائي']) : 'صباحي',
          hireDate: pastDate(500, 6000),
          status: 'active',
          notes: '',
          createdAt: schoolCreated,
          updatedAt: schoolCreated
        });
      });

      /* ---------- الفصول والطلاب ---------- */
      let regSeq = 0;
      def.levels.forEach(function (level, levelIndex) {
        const info = gradeLevelInfo(level);
        const classId = sid('cls');
        const homeroom = schoolTeachers[levelIndex % schoolTeachers.length];
        const capacity = level >= 10 ? 35 : 40;
        db.classes.push({
          id: classId,
          schoolId: schoolId,
          level: level,
          section: 'أ',
          name: info.name + ' - أ',
          capacity: capacity,
          room: 'قاعة ' + (levelIndex + 1),
          homeroomTeacherId: homeroom ? homeroom.id : null,
          createdAt: schoolCreated,
          updatedAt: schoolCreated
        });

        const count = rnd.int(def.perClass[0], def.perClass[1]);
        const birthYearBase = now.getFullYear() - (level + 6);
        for (let i = 0; i < count; i++) {
          regSeq += 1;
          const studentGender = gender;
          const guardianName = (function () {
            return rnd.pick(MALE_NAMES) + ' ' + rnd.pick(MALE_NAMES) + ' ' + rnd.pick(FAMILY_NAMES);
          })();
          const fullName = personName(studentGender);
          const family = fullName.split(' ').slice(-1)[0];
          const fatherName = fullName.split(' ')[1];
          let status = 'active';
          if (rnd.chance(0.03)) status = 'transferred';
          db.students.push({
            id: sid('stu'),
            schoolId: schoolId,
            regNo: String(1447) + String(schoolIndex + 1) + pad(regSeq, 4),
            fullName: fullName,
            nationalId: nationalId(),
            gender: studentGender,
            classId: classId,
            birthDate: toISODate(new Date(birthYearBase - rnd.int(0, 1), rnd.int(0, 11), rnd.int(1, 28))),
            guardianName: fatherName + ' ' + guardianName.split(' ')[1] + ' ' + family,
            guardianRelation: 'الأب',
            guardianPhone: phone(),
            address: def.district + ' - إب',
            enrollDate: pastDate(60, 70),
            status: status,
            ability: round(0.35 + rnd.next() * 0.63, 2), // تُستخدم فقط لتوليد الدرجات التجريبية
            notes: '',
            createdAt: schoolCreated,
            updatedAt: schoolCreated
          });
        }
      });
    });

    /* ---------- سجلات الحضور (آخر 25 يوماً دراسياً قبل اليوم) ---------- */
    db.meta.weekendDays = DEFAULT_WEEKEND.slice();
    const schoolDays = [];
    let cursor = addDays(now, -1);
    while (schoolDays.length < 25) {
      if (DEFAULT_WEEKEND.indexOf(cursor.getDay()) === -1) schoolDays.push(toISODate(cursor));
      cursor = addDays(cursor, -1);
    }
    schoolDays.reverse();

    // طلاب كثيرو الغياب (لإظهار التنبيهات الذكية)
    const chronicAbsentees = {};
    db.students.forEach(function (s, i) {
      if (i % 23 === 5) chronicAbsentees[s.id] = true;
    });

    schoolDocs.forEach(function (entry) {
      const school = entry.school;
      const bias = entry.def.attendanceBias;
      const principal = db.users.find(function (u) { return u.schoolId === school.id; });
      db.classes.filter(function (c) { return c.schoolId === school.id; }).forEach(function (cls) {
        const classStudents = db.students.filter(function (s) { return s.classId === cls.id && s.status === 'active'; });
        schoolDays.forEach(function (day, dayIndex) {
          // المدرسة الثالثة لم تسجّل الحضور في آخر يومين (تنبيه للموجه)
          if (school.id === 'sch_3' && dayIndex >= schoolDays.length - 2) return;
          const records = {};
          const notes = {};
          classStudents.forEach(function (s) {
            let p = bias;
            if (chronicAbsentees[s.id]) p = 0.6;
            const r = rnd.next();
            let status = 'present';
            if (r > p) {
              const r2 = rnd.next();
              status = r2 < 0.55 ? 'absent' : (r2 < 0.82 ? 'late' : 'excused');
            }
            records[s.id] = status;
            if (status === 'excused') notes[s.id] = rnd.pick(['مرض', 'ظرف عائلي', 'مراجعة طبية', 'سفر']);
          });
          db.attendance.push({
            id: sid('att'),
            schoolId: school.id,
            classId: cls.id,
            date: day,
            records: records,
            notes: notes,
            createdBy: principal ? principal.id : null,
            createdAt: parseISODate(day).toISOString(),
            updatedAt: parseISODate(day).toISOString()
          });
        });
      });
    });

    /* ---------- الدرجات (الفصل الدراسي الأول) ---------- */
    db.students.forEach(function (student) {
      if (student.status !== 'active') return;
      const cls = db.classes.find(function (c) { return c.id === student.classId; });
      if (!cls) return;
      const subjects = db.subjects.filter(function (s) { return s.schoolId === student.schoolId && s.levels.indexOf(cls.level) !== -1; });
      subjects.forEach(function (subject) {
        // المدرسة الثالثة لم تكمل رصد مادة الاجتماعيات
        if (student.schoolId === 'sch_3' && subject.name === 'الاجتماعيات') return;
        const ability = Math.min(0.99, Math.max(0.2, student.ability + (rnd.next() - 0.5) * 0.25));
        const work = Math.min(GRADE_SCHEME.work, Math.max(8, Math.round(GRADE_SCHEME.work * (ability + (rnd.next() - 0.5) * 0.12))));
        const exam = Math.min(GRADE_SCHEME.exam, Math.max(10, Math.round(GRADE_SCHEME.exam * (ability + (rnd.next() - 0.5) * 0.18))));
        db.grades.push({
          id: sid('grd'),
          schoolId: student.schoolId,
          classId: cls.id,
          subjectId: subject.id,
          studentId: student.id,
          term: 1,
          work: work,
          exam: exam,
          updatedAt: stamp(rnd.int(3, 12))
        });
      });
    });
    db.students.forEach(function (s) { delete s.ability; });

    /* ---------- سجل العمليات الأولي ---------- */
    const auditSeed = [
      { d: 74, u: 'usr_admin', a: 'system', m: 'النظام', t: 'تهيئة النظام وإنشاء قاعدة البيانات' },
      { d: 74, u: 'usr_admin', a: 'create', m: 'المدارس', t: 'إضافة مدرسة: مدرسة الثورة للبنين' },
      { d: 73, u: 'usr_admin', a: 'create', m: 'المدارس', t: 'إضافة مدرسة: مدرسة الزهراء للبنات' },
      { d: 72, u: 'usr_admin', a: 'create', m: 'المدارس', t: 'إضافة مدرسة: مدرسة 22 مايو الأساسية للبنين' },
      { d: 72, u: 'usr_admin', a: 'create', m: 'حسابات المديرين', t: 'إنشاء حساب مدير: manager1' },
      { d: 72, u: 'usr_admin', a: 'create', m: 'حسابات المديرين', t: 'إنشاء حساب مدير: manager2' },
      { d: 71, u: 'usr_admin', a: 'create', m: 'حسابات المديرين', t: 'إنشاء حساب مدير: manager3' },
      { d: 60, u: 'usr_p1', a: 'create', m: 'الطلاب', t: 'قيد طلاب العام الدراسي الجديد' },
      { d: 59, u: 'usr_p2', a: 'create', m: 'الطلاب', t: 'قيد طالبات العام الدراسي الجديد' },
      { d: 12, u: 'usr_p1', a: 'grades', m: 'الدرجات', t: 'رصد درجات الفصل الدراسي الأول' },
      { d: 10, u: 'usr_p2', a: 'grades', m: 'الدرجات', t: 'رصد درجات الفصل الدراسي الأول' },
      { d: 8, u: 'usr_p2', a: 'backup', m: 'النسخ الاحتياطي', t: 'تصدير نسخة احتياطية لبيانات المدرسة' },
      { d: 3, u: 'usr_p1', a: 'login', m: 'الدخول', t: 'تسجيل دخول ناجح' },
      { d: 3, u: 'usr_p1', a: 'attendance', m: 'الحضور', t: 'تسجيل حضور الصف السابع الأساسي - أ' },
      { d: 2, u: 'usr_p2', a: 'login', m: 'الدخول', t: 'تسجيل دخول ناجح' },
      { d: 2, u: 'usr_p2', a: 'update', m: 'الطلاب', t: 'تعديل بيانات طالبة' },
      { d: 1, u: 'usr_admin', a: 'login', m: 'الدخول', t: 'تسجيل دخول ناجح' },
      { d: 1, u: 'usr_admin', a: 'update', m: 'المدارس', t: 'تحديث بيانات مدرسة الثورة للبنين' }
    ];
    auditSeed.forEach(function (row) {
      const user = db.users.find(function (u) { return u.id === row.u; });
      db.audit.push({
        id: sid('log'),
        at: stamp(row.d),
        userId: user.id,
        userName: user.fullName,
        username: user.username,
        role: user.role,
        schoolId: user.schoolId,
        action: row.a,
        module: row.m,
        details: row.t
      });
    });
    db.audit.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    db.meta.lastBackups = { sch_2: stamp(8) };

    /* ---------- الإشعارات الأولية ---------- */
    db.notifications.push(
      { id: sid('ntf'), targetRole: 'supervisor', targetUserId: null, schoolId: null, tone: 'info', icon: 'info', title: 'مرحباً بك في النظام', text: 'تمت تهيئة النظام بالبيانات الأولية لمدارس محافظة إب.', at: stamp(1), read: false },
      { id: sid('ntf'), targetRole: 'supervisor', targetUserId: null, schoolId: 'sch_3', tone: 'warning', icon: 'alert', title: 'تأخر تسجيل الحضور', text: 'مدرسة 22 مايو الأساسية لم تسجّل الحضور في آخر يومين دراسيين.', at: stamp(0), read: false },
      { id: sid('ntf'), targetRole: 'supervisor', targetUserId: null, schoolId: 'sch_2', tone: 'success', icon: 'database', title: 'نسخة احتياطية جديدة', text: 'قامت مدرسة الزهراء للبنات بتصدير نسخة احتياطية.', at: stamp(8), read: true },
      { id: sid('ntf'), targetRole: null, targetUserId: 'usr_p1', schoolId: 'sch_1', tone: 'info', icon: 'info', title: 'تذكير بالنسخ الاحتياطي', text: 'يُنصح بأخذ نسخة احتياطية أسبوعياً من بيانات المدرسة.', at: stamp(2), read: false },
      { id: sid('ntf'), targetRole: null, targetUserId: 'usr_p1', schoolId: 'sch_1', tone: 'warning', icon: 'award', title: 'رصد الدرجات', text: 'لم يتم رصد درجات الفصل الدراسي الثاني بعد.', at: stamp(1), read: false },
      { id: sid('ntf'), targetRole: null, targetUserId: 'usr_p2', schoolId: 'sch_2', tone: 'success', icon: 'check-circle', title: 'تم اعتماد البيانات', text: 'اطلع الموجه التربوي على كشوفات الفصل الدراسي الأول.', at: stamp(3), read: false },
      { id: sid('ntf'), targetRole: null, targetUserId: 'usr_p3', schoolId: 'sch_3', tone: 'danger', icon: 'alert', title: 'مادة بدون معلم', text: 'مادة الاجتماعيات غير مسندة لأي معلم.', at: stamp(1), read: false }
    );

    db.meta.seededAt = nowISO();
    db.meta.createdAt = createdBase.toISOString();
    return db;
  }

  /* ------------------------------------------------------------------
     06. التهيئة
     ------------------------------------------------------------------ */
  function init() {
    data = load();
    if (!data) {
      data = buildSeed();
      try {
        save();
      } catch (e) {
        console.error('تعذّر حفظ البيانات الأولية', e);
      }
    }
    return data;
  }

  function reset() {
    data = buildSeed();
    save();
    return data;
  }

  // مسح كل البيانات مع الإبقاء على حساب موجه افتراضي حتى يمكن الدخول مرة أخرى
  function wipe() {
    const fresh = emptyDatabase();
    fresh.meta.seededAt = null;
    fresh.users.push({
      id: 'usr_admin',
      role: 'supervisor',
      username: 'admin',
      password: hashPassword('admin123'),
      fullName: 'الموجه التربوي',
      nationalId: '10000000001',
      phone: '',
      email: '',
      schoolId: null,
      status: 'active',
      lastLogin: null,
      createdAt: nowISO(),
      updatedAt: nowISO()
    });
    data = fresh;
    save();
    return data;
  }

  /* ------------------------------------------------------------------
     07. عمليات CRUD العامة
     ------------------------------------------------------------------ */
  function assertCollection(name) {
    if (COLLECTIONS.indexOf(name) === -1) throw new Error('جدول غير معروف: ' + name);
  }

  function all(collection) {
    assertCollection(collection);
    return data[collection];
  }

  function find(collection, id) {
    if (!id) return null;
    return all(collection).find(function (r) { return r.id === id; }) || null;
  }

  function where(collection, predicate) {
    const list = all(collection);
    if (typeof predicate === 'function') return list.filter(predicate);
    if (predicate && typeof predicate === 'object') {
      const keys = Object.keys(predicate);
      return list.filter(function (r) {
        return keys.every(function (k) { return r[k] === predicate[k]; });
      });
    }
    return list.slice();
  }

  function count(collection, predicate) {
    return where(collection, predicate).length;
  }

  function nationalIdOwner(nid) {
    const v = normalizeDigits(nid);
    if (!v) return null;
    for (let i = 0; i < NATIONAL_ID_COLLECTIONS.length; i++) {
      const c = NATIONAL_ID_COLLECTIONS[i];
      const rec = data[c].find(function (r) { return normalizeDigits(r.nationalId) === v; });
      if (rec) return { collection: c, record: rec };
    }
    return null;
  }

  function isNationalIdTaken(nid, excludeId) {
    const owner = nationalIdOwner(nid);
    return !!(owner && owner.record.id !== excludeId);
  }

  function nationalIdOwnerLabel(owner) {
    if (!owner) return '';
    const labels = { users: 'حساب مستخدم', teachers: 'معلم', staff: 'موظف', students: 'طالب' };
    return (labels[owner.collection] || '') + ': ' + (owner.record.fullName || '');
  }

  function insert(collection, record) {
    assertCollection(collection);
    const rec = Object.assign({}, record);
    if (!rec.id) rec.id = generateId(collection.slice(0, 3));
    if (NATIONAL_ID_COLLECTIONS.indexOf(collection) !== -1) {
      rec.nationalId = normalizeDigits(rec.nationalId);
      const err = validateNationalId(rec.nationalId);
      if (err) throw new Error(err);
      if (isNationalIdTaken(rec.nationalId, rec.id)) {
        throw new Error('رقم الحافظة مستخدم مسبقاً (' + nationalIdOwnerLabel(nationalIdOwner(rec.nationalId)) + ')');
      }
    }
    const t = nowISO();
    if (!rec.createdAt) rec.createdAt = t;
    rec.updatedAt = t;
    data[collection].push(rec);
    save();
    return rec;
  }

  function update(collection, id, patch) {
    assertCollection(collection);
    const rec = find(collection, id);
    if (!rec) throw new Error('السجل غير موجود');
    const changes = Object.assign({}, patch);
    delete changes.id;
    if (NATIONAL_ID_COLLECTIONS.indexOf(collection) !== -1 && changes.nationalId !== undefined) {
      changes.nationalId = normalizeDigits(changes.nationalId);
      if (changes.nationalId !== normalizeDigits(rec.nationalId)) {
        // القاعدة الصارمة: مدير المدرسة لا يمكنه تعديل رقم الحافظة بعد إنشائه
        if (!policy.canEditNationalId()) {
          throw new Error('غير مسموح بتعديل رقم الحافظة. هذه الصلاحية للموجه التربوي فقط.');
        }
        const err = validateNationalId(changes.nationalId);
        if (err) throw new Error(err);
        if (isNationalIdTaken(changes.nationalId, rec.id)) {
          throw new Error('رقم الحافظة مستخدم مسبقاً (' + nationalIdOwnerLabel(nationalIdOwner(changes.nationalId)) + ')');
        }
      }
    }
    Object.assign(rec, changes, { updatedAt: nowISO() });
    save();
    return rec;
  }

  function remove(collection, id) {
    assertCollection(collection);
    const list = data[collection];
    const index = list.findIndex(function (r) { return r.id === id; });
    if (index === -1) return null;
    const removed = list.splice(index, 1)[0];
    save();
    return removed;
  }

  function removeWhere(collection, predicate, skipSave) {
    assertCollection(collection);
    const before = data[collection].length;
    data[collection] = data[collection].filter(function (r) { return !predicate(r); });
    const removed = before - data[collection].length;
    if (!skipSave) save();
    return removed;
  }

  /* ------------------------------------------------------------------
     08. عمليات مركّبة (حذف متسلسل وغيره)
     ------------------------------------------------------------------ */
  function deleteSchool(schoolId) {
    const school = find('schools', schoolId);
    if (!school) return null;
    SCHOOL_COLLECTIONS.forEach(function (c) {
      removeWhere(c, function (r) { return r.schoolId === schoolId; }, true);
    });
    data.users.forEach(function (u) {
      if (u.role === 'principal' && u.schoolId === schoolId) {
        u.schoolId = null;
        u.updatedAt = nowISO();
      }
    });
    data.schools = data.schools.filter(function (s) { return s.id !== schoolId; });
    if (data.meta.lastBackups) delete data.meta.lastBackups[schoolId];
    save();
    return school;
  }

  function deleteStudent(studentId) {
    const student = find('students', studentId);
    if (!student) return null;
    removeWhere('grades', function (g) { return g.studentId === studentId; }, true);
    data.attendance.forEach(function (doc) {
      if (doc.records && doc.records[studentId] !== undefined) delete doc.records[studentId];
      if (doc.notes && doc.notes[studentId] !== undefined) delete doc.notes[studentId];
    });
    data.students = data.students.filter(function (s) { return s.id !== studentId; });
    save();
    return student;
  }

  function deleteTeacher(teacherId) {
    const teacher = find('teachers', teacherId);
    if (!teacher) return null;
    data.subjects.forEach(function (s) { if (s.teacherId === teacherId) s.teacherId = null; });
    data.classes.forEach(function (c) { if (c.homeroomTeacherId === teacherId) c.homeroomTeacherId = null; });
    data.teachers = data.teachers.filter(function (t) { return t.id !== teacherId; });
    save();
    return teacher;
  }

  function deleteClass(classId) {
    const cls = find('classes', classId);
    if (!cls) return null;
    const hasStudents = data.students.some(function (s) { return s.classId === classId; });
    if (hasStudents) throw new Error('لا يمكن حذف فصل يحتوي على طلاب. انقل الطلاب أولاً.');
    removeWhere('attendance', function (a) { return a.classId === classId; }, true);
    removeWhere('grades', function (g) { return g.classId === classId; }, true);
    data.classes = data.classes.filter(function (c) { return c.id !== classId; });
    save();
    return cls;
  }

  function deleteSubject(subjectId) {
    const subject = find('subjects', subjectId);
    if (!subject) return null;
    removeWhere('grades', function (g) { return g.subjectId === subjectId; }, true);
    data.subjects = data.subjects.filter(function (s) { return s.id !== subjectId; });
    save();
    return subject;
  }

  function principalOfSchool(schoolId) {
    return data.users.find(function (u) { return u.role === 'principal' && u.schoolId === schoolId; }) || null;
  }

  function nextRegNo(schoolId) {
    const school = find('schools', schoolId);
    const index = data.schools.indexOf(school) + 1;
    const prefix = '1447' + String(index > 0 ? index : 9);
    let max = 0;
    data.students.forEach(function (s) {
      if (s.schoolId === schoolId && String(s.regNo).indexOf(prefix) === 0) {
        const n = parseInt(String(s.regNo).slice(prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    });
    let candidate;
    do {
      max += 1;
      candidate = prefix + pad(max, 4);
    } while (data.students.some(function (s) { return s.regNo === candidate; }));
    return candidate;
  }

  /* ------------------------------------------------------------------
     09. الحضور والدرجات (قراءة / كتابة)
     ------------------------------------------------------------------ */
  function getAttendance(classId, date) {
    return data.attendance.find(function (a) { return a.classId === classId && a.date === date; }) || null;
  }

  function saveAttendance(schoolId, classId, date, records, notes, userId) {
    let doc = getAttendance(classId, date);
    const t = nowISO();
    if (doc) {
      doc.records = records;
      doc.notes = notes || {};
      doc.updatedAt = t;
      doc.updatedBy = userId || null;
    } else {
      doc = {
        id: generateId('att'),
        schoolId: schoolId,
        classId: classId,
        date: date,
        records: records,
        notes: notes || {},
        createdBy: userId || null,
        createdAt: t,
        updatedAt: t
      };
      data.attendance.push(doc);
    }
    save();
    return doc;
  }

  function getGrades(classId, subjectId, term) {
    const t = Number(term);
    return data.grades.filter(function (g) {
      return g.classId === classId && g.subjectId === subjectId && Number(g.term) === t;
    });
  }

  function saveGrades(schoolId, classId, subjectId, term, entries) {
    // entries: [{studentId, work, exam}] - القيمة null تعني عدم الرصد
    const t = Number(term);
    const stampNow = nowISO();
    entries.forEach(function (e) {
      const existing = data.grades.find(function (g) {
        return g.studentId === e.studentId && g.subjectId === subjectId && Number(g.term) === t;
      });
      const empty = (e.work === null || e.work === '') && (e.exam === null || e.exam === '');
      if (existing) {
        if (empty) {
          data.grades.splice(data.grades.indexOf(existing), 1);
        } else {
          existing.work = e.work === '' ? null : e.work;
          existing.exam = e.exam === '' ? null : e.exam;
          existing.classId = classId;
          existing.updatedAt = stampNow;
        }
      } else if (!empty) {
        data.grades.push({
          id: generateId('grd'),
          schoolId: schoolId,
          classId: classId,
          subjectId: subjectId,
          studentId: e.studentId,
          term: t,
          work: e.work === '' ? null : e.work,
          exam: e.exam === '' ? null : e.exam,
          updatedAt: stampNow
        });
      }
    });
    save();
  }

  function gradeTotal(g) {
    if (!g) return null;
    const w = (g.work === null || g.work === undefined || g.work === '') ? null : Number(g.work);
    const e = (g.exam === null || g.exam === undefined || g.exam === '') ? null : Number(g.exam);
    if (w === null && e === null) return null;
    return (w || 0) + (e || 0);
  }

  /* ------------------------------------------------------------------
     10. سجل العمليات والإشعارات
     ------------------------------------------------------------------ */
  function log(action, module, details, extra) {
    if (!data) return null;
    const actor = policy.actor() || {};
    const entry = {
      id: generateId('log'),
      at: nowISO(),
      userId: actor.id || null,
      userName: actor.fullName || 'النظام',
      username: actor.username || '',
      role: actor.role || 'system',
      schoolId: (extra && extra.schoolId !== undefined) ? extra.schoolId : (actor.schoolId || null),
      action: action,
      module: module,
      details: details
    };
    data.audit.unshift(entry);
    if (data.audit.length > MAX_AUDIT) data.audit.length = MAX_AUDIT;
    try { save(); } catch (e) { console.error(e); }
    return entry;
  }

  function clearAudit() {
    data.audit = [];
    save();
  }

  function notify(target, payload) {
    // target: { role: 'supervisor' } أو { userId: '...' }
    const n = {
      id: generateId('ntf'),
      targetRole: target.role || null,
      targetUserId: target.userId || null,
      schoolId: payload.schoolId || null,
      tone: payload.tone || 'info',
      icon: payload.icon || 'info',
      title: payload.title || '',
      text: payload.text || '',
      at: nowISO(),
      read: false
    };
    data.notifications.unshift(n);
    if (data.notifications.length > MAX_NOTIFICATIONS) data.notifications.length = MAX_NOTIFICATIONS;
    save();
    return n;
  }

  function notificationsFor(user) {
    if (!user) return [];
    return data.notifications.filter(function (n) {
      return n.targetUserId === user.id || (n.targetRole && n.targetRole === user.role);
    }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }

  function markNotificationRead(id) {
    const n = find('notifications', id);
    if (n && !n.read) {
      n.read = true;
      save();
    }
  }

  function markAllNotificationsRead(user) {
    notificationsFor(user).forEach(function (n) { n.read = true; });
    save();
  }

  /* ------------------------------------------------------------------
     11. التصدير والاستيراد (النسخ الاحتياطي)
     ------------------------------------------------------------------ */
  function exportAll() {
    return {
      type: 'sms-full-backup',
      app: 'نظام إدارة المدارس - اليمن',
      version: DB_VERSION,
      appVersion: APP_VERSION,
      exportedAt: nowISO(),
      data: clone(data)
    };
  }

  function validateFullBackup(obj) {
    if (!obj || typeof obj !== 'object') return 'الملف غير صالح';
    if (obj.type !== 'sms-full-backup' || !obj.data) return 'هذا الملف ليس نسخة احتياطية كاملة للنظام';
    const missing = COLLECTIONS.filter(function (c) { return !Array.isArray(obj.data[c]); });
    if (missing.length) return 'الملف ناقص، الجداول المفقودة: ' + missing.join('، ');
    const hasSupervisor = obj.data.users.some(function (u) { return u.role === 'supervisor'; });
    if (!hasSupervisor) return 'الملف لا يحتوي على أي حساب موجه';
    return '';
  }

  function importAll(obj) {
    const err = validateFullBackup(obj);
    if (err) throw new Error(err);
    data = ensureShape(clone(obj.data));
    save();
    return data;
  }

  function exportSchool(schoolId) {
    const school = find('schools', schoolId);
    if (!school) throw new Error('المدرسة غير موجودة');
    const payload = {
      type: 'sms-school-backup',
      app: 'نظام إدارة المدارس - اليمن',
      version: DB_VERSION,
      appVersion: APP_VERSION,
      exportedAt: nowISO(),
      schoolId: schoolId,
      schoolCode: school.code,
      schoolName: school.name,
      data: { school: clone(school) }
    };
    SCHOOL_COLLECTIONS.forEach(function (c) {
      payload.data[c] = clone(data[c].filter(function (r) { return r.schoolId === schoolId; }));
    });
    data.meta.lastBackups[schoolId] = nowISO();
    save();
    return payload;
  }

  function validateSchoolBackup(obj, schoolId) {
    if (!obj || typeof obj !== 'object') return 'الملف غير صالح';
    if (obj.type !== 'sms-school-backup' || !obj.data) return 'هذا الملف ليس نسخة احتياطية لمدرسة';
    if (obj.schoolId !== schoolId) return 'هذا الملف خاص بمدرسة أخرى (' + (obj.schoolName || obj.schoolId) + ')';
    const missing = SCHOOL_COLLECTIONS.filter(function (c) { return !Array.isArray(obj.data[c]); });
    if (missing.length) return 'الملف ناقص، الجداول المفقودة: ' + missing.join('، ');
    // كل السجلات يجب أن تتبع نفس المدرسة
    const foreign = SCHOOL_COLLECTIONS.some(function (c) {
      return obj.data[c].some(function (r) { return r.schoolId !== schoolId; });
    });
    if (foreign) return 'الملف يحتوي على بيانات لا تخص هذه المدرسة';
    // التحقق من تفرد أرقام الحافظة مقابل بقية المدارس
    const others = {};
    NATIONAL_ID_COLLECTIONS.forEach(function (c) {
      data[c].forEach(function (r) {
        if (c === 'users' || r.schoolId !== schoolId) others[normalizeDigits(r.nationalId)] = true;
      });
    });
    const seen = {};
    let conflict = '';
    ['teachers', 'staff', 'students'].some(function (c) {
      return obj.data[c].some(function (r) {
        const v = normalizeDigits(r.nationalId);
        if (!v || others[v] || seen[v]) {
          conflict = r.fullName + ' (' + (v || 'بدون رقم') + ')';
          return true;
        }
        seen[v] = true;
        return false;
      });
    });
    if (conflict) return 'رقم الحافظة مكرر أو مفقود في السجل: ' + conflict;
    return '';
  }

  function importSchool(obj, schoolId) {
    const err = validateSchoolBackup(obj, schoolId);
    if (err) throw new Error(err);
    SCHOOL_COLLECTIONS.forEach(function (c) {
      data[c] = data[c].filter(function (r) { return r.schoolId !== schoolId; }).concat(clone(obj.data[c]));
    });
    save();
    const summary = {};
    SCHOOL_COLLECTIONS.forEach(function (c) { summary[c] = obj.data[c].length; });
    return summary;
  }

  function schoolDataSummary(schoolId) {
    const summary = {};
    SCHOOL_COLLECTIONS.forEach(function (c) {
      summary[c] = data[c].filter(function (r) { return r.schoolId === schoolId; }).length;
    });
    return summary;
  }

  /* ------------------------------------------------------------------
     12. الإعدادات (منفصلة عن قاعدة البيانات)
     ------------------------------------------------------------------ */
  function getSettings() {
    if (settingsCache) return settingsCache;
    let s = {};
    try { s = JSON.parse(store.get(SETTINGS_KEY) || '{}') || {}; } catch (e) { s = {}; }
    settingsCache = Object.assign({}, DEFAULT_SETTINGS, s);
    return settingsCache;
  }

  function setSettings(patch) {
    settingsCache = Object.assign({}, getSettings(), patch);
    store.set(SETTINGS_KEY, JSON.stringify(settingsCache));
    return settingsCache;
  }

  /* ------------------------------------------------------------------
     13. معلومات التخزين
     ------------------------------------------------------------------ */
  function storageInfo() {
    let used = 0;
    try {
      for (let i = 0; i < global.localStorage.length; i++) {
        const key = global.localStorage.key(i);
        if (key && key.indexOf('sms_') === 0) {
          used += (key.length + (global.localStorage.getItem(key) || '').length) * 2;
        }
      }
    } catch (e) {
      used = JSON.stringify(data || {}).length * 2;
    }
    return {
      used: used,
      limit: STORAGE_LIMIT,
      percent: Math.min(100, round((used / STORAGE_LIMIT) * 100, 1)),
      available: storageAvailable()
    };
  }

  /* ------------------------------------------------------------------
     14. الإحصائيات المشتركة (Stats)
     ------------------------------------------------------------------ */
  const Stats = {
    activeStudents: function (schoolId, classId) {
      return data.students.filter(function (s) {
        return s.status === 'active' && (!schoolId || s.schoolId === schoolId) && (!classId || s.classId === classId);
      });
    },

    // filter: { schoolId, schoolIds, classId, from, to, studentId }
    attendance: function (filter) {
      const f = filter || {};
      const res = { present: 0, absent: 0, late: 0, excused: 0, total: 0, days: {}, rate: null };
      data.attendance.forEach(function (doc) {
        if (f.schoolId && doc.schoolId !== f.schoolId) return;
        if (f.schoolIds && f.schoolIds.indexOf(doc.schoolId) === -1) return;
        if (f.classId && doc.classId !== f.classId) return;
        if (f.from && doc.date < f.from) return;
        if (f.to && doc.date > f.to) return;
        const recs = doc.records || {};
        if (f.studentId) {
          const st = recs[f.studentId];
          if (!st) return;
          res[st] = (res[st] || 0) + 1;
          res.total += 1;
          res.days[doc.date] = true;
          return;
        }
        Object.keys(recs).forEach(function (sid) {
          const st = recs[sid];
          if (res[st] === undefined) return;
          res[st] += 1;
          res.total += 1;
        });
        res.days[doc.date] = true;
      });
      res.dayCount = Object.keys(res.days).length;
      res.rate = res.total ? round(((res.present + res.late) / res.total) * 100, 1) : null;
      return res;
    },

    // نسبة الحضور خلال آخر 30 يوماً، وإن لم توجد سجلات فكل السجلات
    recentAttendance: function (filter) {
      const f = Object.assign({}, filter || {}, { from: daysAgoISO(30) });
      const recent = Stats.attendance(f);
      if (recent.total) {
        recent.scope = 'آخر 30 يوماً';
        return recent;
      }
      const allTime = Stats.attendance(Object.assign({}, filter || {}));
      allTime.scope = 'كل السجلات';
      return allTime;
    },

    // اتجاه الحضور: آخر N أيام مسجلة
    attendanceTrend: function (filter, limit) {
      const f = filter || {};
      const byDate = {};
      data.attendance.forEach(function (doc) {
        if (f.schoolId && doc.schoolId !== f.schoolId) return;
        if (f.schoolIds && f.schoolIds.indexOf(doc.schoolId) === -1) return;
        if (f.classId && doc.classId !== f.classId) return;
        const recs = doc.records || {};
        const bucket = byDate[doc.date] || (byDate[doc.date] = { ok: 0, total: 0 });
        Object.keys(recs).forEach(function (sid) {
          bucket.total += 1;
          if (recs[sid] === 'present' || recs[sid] === 'late') bucket.ok += 1;
        });
      });
      const dates = Object.keys(byDate).sort();
      const sliced = dates.slice(-(limit || 14));
      return sliced.map(function (d) {
        const b = byDate[d];
        return { date: d, rate: b.total ? round((b.ok / b.total) * 100, 1) : 0 };
      });
    },

    // filter: { schoolId, schoolIds, classId, subjectId, term, studentId }
    grades: function (filter) {
      const f = filter || {};
      const totals = [];
      let pass = 0;
      const dist = { 'ممتاز': 0, 'جيد جداً': 0, 'جيد': 0, 'مقبول': 0, 'ضعيف': 0 };
      const subjectMap = {};
      data.subjects.forEach(function (s) { subjectMap[s.id] = s; });
      data.grades.forEach(function (g) {
        if (f.schoolId && g.schoolId !== f.schoolId) return;
        if (f.schoolIds && f.schoolIds.indexOf(g.schoolId) === -1) return;
        if (f.classId && g.classId !== f.classId) return;
        if (f.subjectId && g.subjectId !== f.subjectId) return;
        if (f.studentId && g.studentId !== f.studentId) return;
        if (f.term && Number(g.term) !== Number(f.term)) return;
        const total = gradeTotal(g);
        if (total === null) return;
        totals.push(total);
        const subject = subjectMap[g.subjectId];
        const passScore = subject && subject.passScore ? Number(subject.passScore) : GRADE_SCHEME.pass;
        if (total >= passScore) pass += 1;
        dist[gradeLabel(total)] += 1;
      });
      const sum = totals.reduce(function (a, b) { return a + b; }, 0);
      return {
        count: totals.length,
        avg: totals.length ? round(sum / totals.length, 1) : null,
        max: totals.length ? Math.max.apply(null, totals) : null,
        min: totals.length ? Math.min.apply(null, totals) : null,
        passRate: totals.length ? round((pass / totals.length) * 100, 1) : null,
        pass: pass,
        fail: totals.length - pass,
        distribution: dist
      };
    },

    studentAverage: function (studentId, term) {
      const r = Stats.grades({ studentId: studentId, term: term });
      return r.avg;
    },

    subjectAverages: function (schoolId, term) {
      return data.subjects.filter(function (s) { return s.schoolId === schoolId; }).map(function (s) {
        const r = Stats.grades({ subjectId: s.id, term: term });
        return { subject: s, avg: r.avg, count: r.count, passRate: r.passRate };
      });
    },

    topStudents: function (schoolId, limit, term) {
      const list = Stats.activeStudents(schoolId).map(function (s) {
        return { student: s, avg: Stats.studentAverage(s.id, term) };
      }).filter(function (x) { return x.avg !== null; });
      list.sort(function (a, b) { return b.avg - a.avg; });
      return list.slice(0, limit || 5);
    },

    studentAbsences: function (studentId, from) {
      return Stats.attendance({ studentId: studentId, from: from || null });
    },

    schoolSummary: function (schoolId) {
      const students = Stats.activeStudents(schoolId);
      const att = Stats.recentAttendance({ schoolId: schoolId });
      const grades = Stats.grades({ schoolId: schoolId });
      return {
        students: students.length,
        males: students.filter(function (s) { return s.gender === 'male'; }).length,
        females: students.filter(function (s) { return s.gender === 'female'; }).length,
        allStudents: data.students.filter(function (s) { return s.schoolId === schoolId; }).length,
        teachers: data.teachers.filter(function (t) { return t.schoolId === schoolId; }).length,
        activeTeachers: data.teachers.filter(function (t) { return t.schoolId === schoolId && t.status === 'active'; }).length,
        staff: data.staff.filter(function (t) { return t.schoolId === schoolId; }).length,
        classes: data.classes.filter(function (c) { return c.schoolId === schoolId; }).length,
        subjects: data.subjects.filter(function (c) { return c.schoolId === schoolId; }).length,
        attendanceRate: att.rate,
        attendanceScope: att.scope,
        avgGrade: grades.avg,
        passRate: grades.passRate,
        lastAttendanceDate: Stats.lastAttendanceDate(schoolId)
      };
    },

    lastAttendanceDate: function (schoolId) {
      let last = null;
      data.attendance.forEach(function (a) {
        if (a.schoolId === schoolId && (!last || a.date > last)) last = a.date;
      });
      return last;
    },

    // عدد الأيام الدراسية بين تاريخين (بدون العطلة الأسبوعية)
    schoolDaysBetween: function (fromISO, toISO) {
      const from = parseISODate(fromISO);
      const to = parseISODate(toISO);
      if (!from || !to || from > to) return 0;
      let n = 0;
      let d = from;
      while (d < to) {
        d = addDays(d, 1);
        if (!isWeekend(d)) n += 1;
      }
      return n;
    }
  };

  /* ------------------------------------------------------------------
     15. الواجهة العامة للوحدة
     ------------------------------------------------------------------ */
  const DB = {
    // ثوابت
    DB_VERSION: DB_VERSION,
    APP_VERSION: APP_VERSION,
    COLLECTIONS: COLLECTIONS,
    GOVERNORATES: GOVERNORATES,
    IBB_DISTRICTS: IBB_DISTRICTS,
    GRADE_LEVELS: GRADE_LEVELS,
    SECTIONS: SECTIONS,
    SCHOOL_TYPES: SCHOOL_TYPES,
    SCHOOL_STAGES: SCHOOL_STAGES,
    STAFF_JOBS: STAFF_JOBS,
    STAFF_SHIFTS: STAFF_SHIFTS,
    QUALIFICATIONS: QUALIFICATIONS,
    SUBJECT_CATALOG: SUBJECT_CATALOG,
    ATTENDANCE_STATUS: ATTENDANCE_STATUS,
    TEACHER_STATUS: TEACHER_STATUS,
    STAFF_STATUS: STAFF_STATUS,
    STUDENT_STATUS: STUDENT_STATUS,
    USER_STATUS: USER_STATUS,
    SCHOOL_STATUS: SCHOOL_STATUS,
    ROLE_LABELS: ROLE_LABELS,
    AUDIT_ACTIONS: AUDIT_ACTIONS,
    GRADE_SCHEME: GRADE_SCHEME,

    // التهيئة
    init: init,
    reset: reset,
    wipe: wipe,
    save: save,
    onChange: onChange,
    get meta() { return data ? data.meta : null; },
    setPolicy: function (p) { Object.assign(policy, p || {}); },

    // CRUD
    all: all,
    find: find,
    where: where,
    count: count,
    insert: insert,
    update: update,
    remove: remove,
    removeWhere: removeWhere,

    // عمليات مركبة
    deleteSchool: deleteSchool,
    deleteStudent: deleteStudent,
    deleteTeacher: deleteTeacher,
    deleteClass: deleteClass,
    deleteSubject: deleteSubject,
    principalOfSchool: principalOfSchool,
    nextRegNo: nextRegNo,

    // رقم الحافظة
    validateNationalId: validateNationalId,
    isNationalIdTaken: isNationalIdTaken,
    nationalIdOwner: nationalIdOwner,
    nationalIdOwnerLabel: nationalIdOwnerLabel,
    validatePhone: validatePhone,

    // الحضور والدرجات
    getAttendance: getAttendance,
    saveAttendance: saveAttendance,
    getGrades: getGrades,
    saveGrades: saveGrades,
    gradeTotal: gradeTotal,
    gradeLabel: gradeLabel,
    gradeLevelInfo: gradeLevelInfo,
    levelsForStage: levelsForStage,

    // السجل والإشعارات
    log: log,
    clearAudit: clearAudit,
    notify: notify,
    notificationsFor: notificationsFor,
    markNotificationRead: markNotificationRead,
    markAllNotificationsRead: markAllNotificationsRead,

    // النسخ الاحتياطي
    exportAll: exportAll,
    importAll: importAll,
    validateFullBackup: validateFullBackup,
    exportSchool: exportSchool,
    importSchool: importSchool,
    validateSchoolBackup: validateSchoolBackup,
    schoolDataSummary: schoolDataSummary,

    // الإعدادات والتخزين
    getSettings: getSettings,
    setSettings: setSettings,
    storageInfo: storageInfo,
    storageAvailable: storageAvailable,

    // أدوات
    hashPassword: hashPassword,
    verifyPassword: verifyPassword,
    generateId: generateId,
    toISODate: toISODate,
    parseISODate: parseISODate,
    todayISO: todayISO,
    daysAgoISO: daysAgoISO,
    addDays: addDays,
    isWeekend: isWeekend,
    normalizeDigits: normalizeDigits,
    normalizeText: normalizeText,
    round: round,
    clone: clone,
    nowISO: nowISO,

    // الإحصائيات
    Stats: Stats
  };

  global.DB = DB;
})(window);
