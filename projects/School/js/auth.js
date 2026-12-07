/* =====================================================================
   js/auth.js
   تسجيل الدخول والخروج، الجلسات، حماية الصفحات، والصلاحيات
   ===================================================================== */
(function (global) {
  'use strict';

  const SESSION_KEY = 'sms_session';
  const REMEMBER_KEY = 'sms_remember_user';
  const ATTEMPTS_KEY = 'sms_login_attempts';
  const MAX_ATTEMPTS = 5;
  const LOCK_MINUTES = 2;
  const SESSION_HOURS = 12;          // الجلسة العادية
  const REMEMBER_DAYS = 14;          // عند اختيار "تذكرني"

  // صفحات كل دور
  const PAGE_ROLES = {
    'admin-dashboard': ['supervisor'],
    'schools': ['supervisor'],
    'school-details': ['supervisor'],
    'principals': ['supervisor'],
    'reports': ['supervisor'],
    'audit-log': ['supervisor'],
    'school-dashboard': ['principal'],
    'teachers': ['principal'],
    'staff': ['principal'],
    'students': ['principal'],
    'classes': ['principal'],
    'attendance': ['principal'],
    'grades': ['principal'],
    'school-reports': ['principal'],
    'backup': ['principal'],
    'profile': ['supervisor', 'principal'],
    'settings': ['supervisor', 'principal'],
    'forbidden': ['supervisor', 'principal']
  };

  // الصلاحيات التفصيلية
  const PERMISSIONS = {
    supervisor: [
      'schools.view', 'schools.manage',
      'principals.manage',
      'reports.view', 'audit.view', 'audit.clear',
      'people.view.all', 'people.manage.all',
      'nationalId.edit',
      'system.backup', 'system.reset'
    ],
    principal: [
      'school.view.own',
      'teachers.manage', 'staff.manage', 'students.manage',
      'classes.manage', 'subjects.manage',
      'attendance.manage', 'grades.manage',
      'school.reports', 'school.backup'
    ]
  };

  let currentUserId = null;
  let session = null;

  /* ------------------------------------------------------------------
     التخزين
     ------------------------------------------------------------------ */
  function readSession() {
    let raw = null;
    try { raw = global.sessionStorage.getItem(SESSION_KEY); } catch (e) { raw = null; }
    if (!raw) {
      try { raw = global.localStorage.getItem(SESSION_KEY); } catch (e) { raw = null; }
    }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function writeSession(s, persistent) {
    const raw = JSON.stringify(s);
    try { global.sessionStorage.setItem(SESSION_KEY, raw); } catch (e) { /* تجاهل */ }
    try {
      if (persistent) global.localStorage.setItem(SESSION_KEY, raw);
      else global.localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* تجاهل */ }
  }

  function clearSession() {
    try { global.sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* تجاهل */ }
    try { global.localStorage.removeItem(SESSION_KEY); } catch (e) { /* تجاهل */ }
  }

  function readAttempts() {
    try { return JSON.parse(global.localStorage.getItem(ATTEMPTS_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function writeAttempts(obj) {
    try { global.localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(obj)); } catch (e) { /* تجاهل */ }
  }

  function lockInfo(username) {
    const attempts = readAttempts();
    const a = attempts[String(username || '').toLowerCase()];
    if (!a || !a.lockedUntil) return null;
    const remaining = a.lockedUntil - Date.now();
    if (remaining <= 0) return null;
    return { remainingSeconds: Math.ceil(remaining / 1000) };
  }

  function registerFailure(username) {
    const key = String(username || '').toLowerCase();
    const attempts = readAttempts();
    const a = attempts[key] || { count: 0, lockedUntil: 0 };
    a.count += 1;
    if (a.count >= MAX_ATTEMPTS) {
      a.lockedUntil = Date.now() + LOCK_MINUTES * 60 * 1000;
      a.count = 0;
    }
    attempts[key] = a;
    writeAttempts(attempts);
    return MAX_ATTEMPTS - a.count;
  }

  function clearFailures(username) {
    const attempts = readAttempts();
    delete attempts[String(username || '').toLowerCase()];
    writeAttempts(attempts);
  }

  /* ------------------------------------------------------------------
     الدخول والخروج
     ------------------------------------------------------------------ */
  function login(role, username, password, remember) {
    const uname = String(username || '').trim().toLowerCase();
    const pw = String(password || '');

    if (!uname || !pw) {
      return { ok: false, error: 'يرجى إدخال اسم المستخدم وكلمة المرور' };
    }

    const lock = lockInfo(uname);
    if (lock) {
      return { ok: false, error: 'تم إيقاف المحاولات مؤقتاً بسبب تكرار الأخطاء. حاول بعد ' + lock.remainingSeconds + ' ثانية' };
    }

    const user = DB.all('users').find(function (u) { return String(u.username).toLowerCase() === uname; });
    if (!user || !DB.verifyPassword(pw, user.password)) {
      const left = registerFailure(uname);
      const extra = left > 0 && left < MAX_ATTEMPTS ? ' (المحاولات المتبقية: ' + left + ')' : '';
      return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' + extra };
    }

    if (user.role !== role) {
      return {
        ok: false,
        error: role === 'supervisor'
          ? 'هذا الحساب ليس حساب موجه تربوي. اختر "مدير المدرسة".'
          : 'هذا الحساب ليس حساب مدير مدرسة. اختر "الموجه التربوي".'
      };
    }

    if (user.status !== 'active') {
      return { ok: false, error: 'هذا الحساب معطّل. تواصل مع الموجه التربوي.' };
    }

    if (user.role === 'principal') {
      const school = DB.find('schools', user.schoolId);
      if (!school) return { ok: false, error: 'هذا الحساب غير مرتبط بأي مدرسة. تواصل مع الموجه التربوي.' };
      if (school.status !== 'active') return { ok: false, error: 'المدرسة المرتبطة بهذا الحساب موقوفة حالياً.' };
    }

    clearFailures(uname);

    const now = Date.now();
    const durationMs = remember ? REMEMBER_DAYS * 86400000 : SESSION_HOURS * 3600000;
    session = {
      userId: user.id,
      role: user.role,
      loginAt: new Date(now).toISOString(),
      expiresAt: now + durationMs,
      remember: !!remember
    };
    writeSession(session, !!remember);
    currentUserId = user.id;

    try {
      if (remember) global.localStorage.setItem(REMEMBER_KEY, user.username);
      else global.localStorage.removeItem(REMEMBER_KEY);
    } catch (e) { /* تجاهل */ }

    const previousLogin = user.lastLogin;
    DB.update('users', user.id, { lastLogin: new Date(now).toISOString(), previousLogin: previousLogin || null });
    DB.log('login', 'الدخول', 'تسجيل دخول ناجح');

    return { ok: true, user: user };
  }

  function logout(reason) {
    if (currentUserId) {
      DB.log('logout', 'الدخول', reason === 'expired' ? 'انتهاء الجلسة تلقائياً' : 'تسجيل خروج');
    }
    currentUserId = null;
    session = null;
    clearSession();
  }

  // استعادة الجلسة عند فتح التطبيق
  function restore() {
    const s = readSession();
    if (!s || !s.userId) return null;
    if (s.expiresAt && Date.now() > s.expiresAt) {
      clearSession();
      return null;
    }
    const user = DB.find('users', s.userId);
    if (!user || user.status !== 'active' || user.role !== s.role) {
      clearSession();
      return null;
    }
    if (user.role === 'principal') {
      const school = DB.find('schools', user.schoolId);
      if (!school || school.status !== 'active') {
        clearSession();
        return null;
      }
    }
    session = s;
    currentUserId = user.id;
    return user;
  }

  // يتحقق دورياً من صلاحية الجلسة (انتهاء الوقت أو تعطيل الحساب)
  function validate() {
    if (!currentUserId) return { ok: false, reason: 'none' };
    if (session && session.expiresAt && Date.now() > session.expiresAt) return { ok: false, reason: 'expired' };
    const user = DB.find('users', currentUserId);
    if (!user) return { ok: false, reason: 'deleted' };
    if (user.status !== 'active') return { ok: false, reason: 'disabled' };
    if (user.role === 'principal') {
      const school = DB.find('schools', user.schoolId);
      if (!school) return { ok: false, reason: 'no-school' };
      if (school.status !== 'active') return { ok: false, reason: 'school-inactive' };
    }
    return { ok: true };
  }

  function rememberedUsername() {
    try { return global.localStorage.getItem(REMEMBER_KEY) || ''; } catch (e) { return ''; }
  }

  /* ------------------------------------------------------------------
     المستخدم الحالي والصلاحيات
     ------------------------------------------------------------------ */
  function current() {
    return currentUserId ? DB.find('users', currentUserId) : null;
  }

  function role() {
    const u = current();
    return u ? u.role : null;
  }

  function isSupervisor() { return role() === 'supervisor'; }
  function isPrincipal() { return role() === 'principal'; }

  function schoolId() {
    const u = current();
    return u && u.role === 'principal' ? u.schoolId : null;
  }

  function school() {
    const id = schoolId();
    return id ? DB.find('schools', id) : null;
  }

  function can(permission) {
    const r = role();
    if (!r) return false;
    return (PERMISSIONS[r] || []).indexOf(permission) !== -1;
  }

  function canAccessPage(page) {
    const r = role();
    if (!r) return false;
    const roles = PAGE_ROLES[page];
    return !!roles && roles.indexOf(r) !== -1;
  }

  function homePage() {
    return isSupervisor() ? 'admin-dashboard' : 'school-dashboard';
  }

  // الموجه يدير كل المدارس، والمدير مدرسته فقط
  function canManageSchool(id) {
    if (isSupervisor()) return true;
    if (isPrincipal()) return schoolId() === id;
    return false;
  }

  // القاعدة الصارمة: تعديل رقم الحافظة للموجه فقط
  function canEditNationalId() {
    return isSupervisor();
  }

  function changePassword(currentPassword, newPassword) {
    const user = current();
    if (!user) return { ok: false, error: 'لا توجد جلسة نشطة' };
    if (!DB.verifyPassword(currentPassword, user.password)) return { ok: false, error: 'كلمة المرور الحالية غير صحيحة', field: 'currentPassword' };
    if (String(newPassword || '').length < 6) return { ok: false, error: 'كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف', field: 'newPassword' };
    if (currentPassword === newPassword) return { ok: false, error: 'كلمة المرور الجديدة يجب أن تختلف عن الحالية', field: 'newPassword' };
    DB.update('users', user.id, { password: DB.hashPassword(newPassword), passwordChangedAt: DB.nowISO() });
    DB.log('update', 'الملف الشخصي', 'تغيير كلمة المرور');
    return { ok: true };
  }

  function passwordStrength(pw) {
    const v = String(pw || '');
    if (!v) return { level: 0, text: '6 أحرف على الأقل' };
    let score = 0;
    if (v.length >= 6) score += 1;
    if (v.length >= 10) score += 1;
    if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score += 1;
    if (/\d/.test(v)) score += 1;
    if (/[^A-Za-z0-9]/.test(v)) score += 1;
    if (v.length < 6) return { level: 1, text: 'قصيرة جداً' };
    const level = Math.max(1, Math.min(4, score));
    const texts = { 1: 'ضعيفة', 2: 'متوسطة', 3: 'جيدة', 4: 'قوية' };
    return { level: level, text: 'قوة كلمة المرور: ' + texts[level] };
  }

  // ربط سياسة قاعدة البيانات بالمستخدم الحالي
  DB.setPolicy({
    canEditNationalId: canEditNationalId,
    actor: current
  });

  global.Auth = {
    PAGE_ROLES: PAGE_ROLES,
    login: login,
    logout: logout,
    restore: restore,
    validate: validate,
    rememberedUsername: rememberedUsername,
    current: current,
    role: role,
    isSupervisor: isSupervisor,
    isPrincipal: isPrincipal,
    schoolId: schoolId,
    school: school,
    can: can,
    canAccessPage: canAccessPage,
    canManageSchool: canManageSchool,
    canEditNationalId: canEditNationalId,
    homePage: homePage,
    changePassword: changePassword,
    passwordStrength: passwordStrength,
    lockInfo: lockInfo
  };
})(window);
