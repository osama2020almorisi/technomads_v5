/* =====================================================================
   js/modules/teachers.js
   وحدة الكادر: المعلمون (Teachers) + الموظفون (Staff)
   - مدير المدرسة يدير كادر مدرسته فقط
   - الموجه يستطيع الإدارة من صفحة تفاصيل المدرسة
   - رقم الحافظة إجباري وفريد ومقفل لمدير المدرسة بعد الإنشاء
   ===================================================================== */
(function (global) {
  'use strict';

  const $ = UI.byId;
  const esc = UI.esc;

  function refresh() {
    if (global.App && typeof App.refresh === 'function') App.refresh();
  }

  function resolveSchoolId(schoolId) {
    return schoolId || Auth.schoolId();
  }

  function genderOptions() {
    return [{ value: 'male', label: 'ذكر' }, { value: 'female', label: 'أنثى' }];
  }

  function defaultGender(schoolId) {
    const s = DB.find('schools', schoolId);
    return s && s.type === 'بنات' ? 'female' : 'male';
  }

  function todayMax() { return DB.todayISO(); }

  function validateHireDate(v) {
    if (!v) return '';
    if (v > DB.todayISO()) return 'تاريخ التعيين لا يمكن أن يكون في المستقبل';
    if (v < '1960-01-01') return 'تاريخ غير منطقي';
    return '';
  }

  function personHeader(name, sub, seed, badgeHtml) {
    return '<div class="detail-head">' + UI.avatar(name, 'lg', seed) +
      '<div><h4>' + esc(name) + '</h4><p>' + esc(sub || '') + '</p>' + (badgeHtml || '') + '</div></div>';
  }

  /* ==================================================================
     أولاً: المعلمون
     ================================================================== */
  const tState = { page: 1, search: '', subject: '', status: '' };

  function specializations(schoolId) {
    const set = {};
    DB.SUBJECT_CATALOG.forEach(function (s) { set[s.name] = true; });
    DB.where('teachers', { schoolId: schoolId }).forEach(function (t) { if (t.specialization) set[t.specialization] = true; });
    return Object.keys(set);
  }

  function teachersFiltered() {
    const sid = Auth.schoolId();
    const q = DB.normalizeText(tState.search);
    return DB.where('teachers', { schoolId: sid }).filter(function (t) {
      if (tState.subject && t.specialization !== tState.subject) return false;
      if (tState.status && t.status !== tState.status) return false;
      if (q && DB.normalizeText([t.fullName, t.nationalId, t.phone, t.specialization].join(' ')).indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ar'); });
  }

  function renderTeachers() {
    const sid = Auth.schoolId();
    const used = {};
    DB.where('teachers', { schoolId: sid }).forEach(function (t) { used[t.specialization] = true; });
    UI.fillSelect('teachersFilterSubject', Object.keys(used).filter(Boolean).sort(function (a, b) { return a.localeCompare(b, 'ar'); }),
      { placeholder: 'كل التخصصات', value: tState.subject });
    const list = teachersFiltered();
    const info = UI.paginate(list, tState.page, DB.getSettings().pageSize);
    tState.page = info.page;
    UI.setText('teachersCount', UI.fmtNum(list.length) + ' معلم');
    $('teachersTableBody').innerHTML = info.items.map(function (t) {
      return '<tr class="' + (t.status === 'transferred' ? 'is-disabled' : '') + '">' +
        '<td>' + UI.cellUser(t.fullName, t.gender === 'female' ? 'معلمة' : 'معلم', t.id) + '</td>' +
        '<td dir="ltr" class="mono">' + esc(t.nationalId) + '</td>' +
        '<td>' + esc(t.specialization) + '</td>' +
        '<td>' + esc(t.qualification) + '</td>' +
        '<td dir="ltr">' + esc(t.phone) + '</td>' +
        '<td class="num">' + UI.fmtNum(t.weeklyLessons || 0) + '</td>' +
        '<td>' + esc(UI.fmtDate(t.hireDate)) + '</td>' +
        '<td>' + UI.statusBadge(t.status, DB.TEACHER_STATUS) + '</td>' +
        '<td class="actions-col"><div class="cell-actions">' +
        UI.actionBtn('view', 'eye', 'عرض', 'info', t.id) +
        UI.actionBtn('edit', 'edit', 'تعديل', 'primary', t.id) +
        UI.actionBtn('delete', 'trash', 'حذف', 'danger', t.id) +
        '</div></td></tr>';
    }).join('');
    UI.show('teachersEmpty', list.length === 0);
    UI.renderPagination('teachersPagination', info, function (p) {
      tState.page = p;
      renderTeachers();
    });
  }

  function openTeacherForm(teacher, schoolId) {
    const isEdit = !!teacher;
    const t = teacher || {};
    const sid = isEdit ? t.schoolId : resolveSchoolId(schoolId);
    if (!sid) {
      UI.toast('error', 'لا توجد مدرسة محددة');
      return;
    }
    if (!Auth.canManageSchool(sid)) {
      UI.toast('error', 'غير مصرح', 'لا تملك صلاحية إدارة هذه المدرسة');
      return;
    }
    const school = DB.find('schools', sid);
    UI.openForm({
      title: isEdit ? 'تعديل بيانات معلم' : 'إضافة معلم جديد',
      subtitle: school ? school.name : '',
      icon: 'teacher',
      saveText: isEdit ? 'حفظ التعديلات' : 'إضافة المعلم',
      fields: [
        { type: 'section', label: 'البيانات الشخصية', icon: 'user' },
        { name: 'fullName', label: 'الاسم الرباعي', required: true, minlength: 8, span: 2, value: t.fullName, validate: Principals.validateFullName },
        UI.nationalIdField(isEdit ? t : null),
        { name: 'gender', label: 'الجنس', type: 'select', required: true, options: genderOptions(), value: t.gender || defaultGender(sid) },
        UI.phoneField('phone', 'رقم الهاتف', t.phone, true),
        { name: 'address', label: 'العنوان', value: t.address, placeholder: 'الحي / القرية' },
        { type: 'section', label: 'البيانات الوظيفية', icon: 'briefcase' },
        { name: 'specialization', label: 'التخصص', required: true, value: t.specialization, list: specializations(sid), placeholder: 'اختر أو اكتب التخصص' },
        { name: 'qualification', label: 'المؤهل العلمي', type: 'select', required: true, options: DB.QUALIFICATIONS, value: t.qualification || 'بكالوريوس' },
        { name: 'weeklyLessons', label: 'عدد الحصص الأسبوعية', type: 'number', min: 0, max: 40, required: true, value: t.weeklyLessons !== undefined ? t.weeklyLessons : 18 },
        { name: 'hireDate', label: 'تاريخ التعيين', type: 'date', required: true, max: todayMax(), value: t.hireDate, validate: validateHireDate },
        {
          name: 'status', label: 'الحالة الوظيفية', type: 'select', required: true, value: t.status || 'active',
          options: Object.keys(DB.TEACHER_STATUS).map(function (k) { return { value: k, label: DB.TEACHER_STATUS[k] }; })
        },
        { name: 'notes', label: 'ملاحظات', type: 'textarea', span: 2, rows: 2, value: t.notes }
      ],
      onSubmit: function (v) {
        const payload = {
          fullName: v.fullName, gender: v.gender, phone: v.phone, address: v.address,
          specialization: v.specialization, qualification: v.qualification, weeklyLessons: v.weeklyLessons,
          hireDate: v.hireDate, status: v.status, notes: v.notes
        };
        if (!isEdit || Auth.canEditNationalId()) payload.nationalId = v.nationalId;
        let saved;
        if (isEdit) {
          saved = DB.update('teachers', t.id, payload);
          DB.log('update', 'المعلمون', 'تعديل بيانات المعلم: ' + saved.fullName + (t.nationalId !== saved.nationalId ? ' (تعديل رقم الحافظة)' : ''), { schoolId: sid });
        } else {
          payload.schoolId = sid;
          saved = DB.insert('teachers', payload);
          DB.log('create', 'المعلمون', 'إضافة معلم: ' + saved.fullName, { schoolId: sid });
        }
        notifyPrincipalIfSupervisor(sid, 'تحديث بيانات الكادر', 'قام الموجه التربوي ' + (isEdit ? 'بتعديل' : 'بإضافة') + ' المعلم ' + saved.fullName + '.');
        UI.toast('success', isEdit ? 'تم حفظ التعديلات' : 'تمت إضافة المعلم', saved.fullName);
        refresh();
        return true;
      }
    });
  }

  function notifyPrincipalIfSupervisor(schoolId, title, text) {
    if (!Auth.isSupervisor()) return;
    const p = DB.principalOfSchool(schoolId);
    if (p) DB.notify({ userId: p.id }, { schoolId: schoolId, tone: 'info', icon: 'users', title: title, text: text });
  }

  function viewTeacher(id) {
    const t = DB.find('teachers', id);
    if (!t) return;
    const school = DB.find('schools', t.schoolId);
    const subjects = DB.where('subjects', { teacherId: t.id });
    const homeroom = DB.where('classes', { homeroomTeacherId: t.id });
    const html = personHeader(t.fullName, t.specialization + ' - ' + (school ? school.name : ''), t.id, UI.statusBadge(t.status, DB.TEACHER_STATUS)) +
      '<dl class="info-list detail-grid">' + UI.infoRows([
        ['رقم الحافظة', t.nationalId, 'ltr'],
        ['الجنس', t.gender === 'female' ? 'أنثى' : 'ذكر'],
        ['الهاتف', t.phone, 'ltr'],
        ['العنوان', t.address],
        ['التخصص', t.specialization],
        ['المؤهل', t.qualification],
        ['الحصص الأسبوعية', t.weeklyLessons],
        ['تاريخ التعيين', UI.fmtDate(t.hireDate)],
        ['سنوات الخدمة', t.hireDate ? Math.max(0, new Date().getFullYear() - Number(t.hireDate.slice(0, 4))) + ' سنة' : ''],
        ['رائد فصل', homeroom.map(function (c) { return c.name; }).join('، ')]
      ]) + '</dl>' +
      '<div class="detail-section-title">المواد المسندة</div>' +
      (subjects.length
        ? '<table class="view-table"><thead><tr><th>المادة</th><th>الصفوف</th><th>الحصص</th><th>متوسط الدرجات</th></tr></thead><tbody>' +
          subjects.map(function (s) {
            const g = DB.Stats.grades({ subjectId: s.id });
            return '<tr><td>' + esc(s.name) + '</td><td>' + esc(s.levels.map(function (l) { return (DB.gradeLevelInfo(l) || {}).short || l; }).join('، ')) +
              '</td><td>' + esc(s.weeklyLessons) + '</td><td>' + (g.avg === null ? '—' : UI.fmtNum(g.avg)) + '</td></tr>';
          }).join('') + '</tbody></table>'
        : '<p class="muted">لا توجد مواد مسندة لهذا المعلم.</p>') +
      (t.notes ? '<div class="detail-section-title">ملاحظات</div><p>' + esc(t.notes) + '</p>' : '');
    UI.openView({ title: 'بيانات المعلم', html: html, size: 'lg', printTitle: 'بطاقة معلم - ' + t.fullName });
  }

  function removeTeacher(id) {
    const t = DB.find('teachers', id);
    if (!t) return;
    if (!Auth.canManageSchool(t.schoolId)) return;
    const subjects = DB.count('subjects', { teacherId: t.id });
    const homeroom = DB.count('classes', { homeroomTeacherId: t.id });
    UI.confirm({
      title: 'حذف المعلم',
      html: 'سيتم حذف <b>' + esc(t.fullName) + '</b> نهائياً.' +
        (subjects || homeroom ? '<br>سيتم إلغاء إسناد ' + subjects + ' مادة و' + homeroom + ' ريادة فصل لهذا المعلم.' : ''),
      okText: 'حذف'
    }).then(function (ok) {
      if (!ok) return;
      DB.deleteTeacher(id);
      DB.log('delete', 'المعلمون', 'حذف المعلم: ' + t.fullName + ' (' + t.nationalId + ')', { schoolId: t.schoolId });
      notifyPrincipalIfSupervisor(t.schoolId, 'تحديث بيانات الكادر', 'قام الموجه التربوي بحذف المعلم ' + t.fullName + '.');
      UI.toast('success', 'تم حذف المعلم', t.fullName);
      refresh();
    });
  }

  function exportTeachers() {
    const list = teachersFiltered();
    if (!list.length) return UI.toast('warning', 'لا توجد بيانات للتصدير');
    UI.downloadCSV('teachers_' + UI.fileStamp() + '.csv',
      ['الاسم', 'رقم الحافظة', 'الجنس', 'التخصص', 'المؤهل', 'الهاتف', 'الحصص الأسبوعية', 'تاريخ التعيين', 'الحالة'],
      list.map(function (t) {
        return [t.fullName, t.nationalId, t.gender === 'female' ? 'أنثى' : 'ذكر', t.specialization, t.qualification, t.phone, t.weeklyLessons, t.hireDate, DB.TEACHER_STATUS[t.status]];
      }));
    DB.log('backup', 'المعلمون', 'تصدير قائمة المعلمين (' + list.length + ')', { schoolId: Auth.schoolId() });
    UI.toast('success', 'تم تصدير الملف', list.length + ' معلم');
  }

  function bindTeachers() {
    $('addTeacherBtn').addEventListener('click', function () { openTeacherForm(null); });
    $('exportTeachersBtn').addEventListener('click', exportTeachers);
    $('teachersSearch').addEventListener('input', UI.debounce(function () {
      tState.search = this.value;
      tState.page = 1;
      renderTeachers();
    }, 200));
    $('teachersFilterSubject').addEventListener('change', function () { tState.subject = this.value; tState.page = 1; renderTeachers(); });
    $('teachersFilterStatus').addEventListener('change', function () { tState.status = this.value; tState.page = 1; renderTeachers(); });
    $('teachersTableBody').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const a = btn.getAttribute('data-action');
      if (a === 'view') viewTeacher(id);
      else if (a === 'edit') openTeacherForm(DB.find('teachers', id));
      else if (a === 'delete') removeTeacher(id);
    });
  }

  global.Teachers = {
    bind: bindTeachers,
    render: renderTeachers,
    openForm: openTeacherForm,
    view: viewTeacher,
    remove: removeTeacher,
    exportCSV: exportTeachers
  };

  /* ==================================================================
     ثانياً: الموظفون (وكيل، إداري، أمن ...)
     ================================================================== */
  const sState = { search: '', job: '' };

  function staffFiltered(ignoreJob) {
    const sid = Auth.schoolId();
    const q = DB.normalizeText(sState.search);
    return DB.where('staff', { schoolId: sid }).filter(function (s) {
      if (!ignoreJob && sState.job && s.jobTitle !== sState.job) return false;
      if (q && DB.normalizeText([s.fullName, s.nationalId, s.phone, s.jobTitle].join(' ')).indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) {
      const ia = DB.STAFF_JOBS.indexOf(a.jobTitle);
      const ib = DB.STAFF_JOBS.indexOf(b.jobTitle);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.fullName.localeCompare(b.fullName, 'ar');
    });
  }

  function renderStaff() {
    const sid = Auth.schoolId();
    const all = DB.where('staff', { schoolId: sid });
    const counts = {};
    all.forEach(function (s) { counts[s.jobTitle] = (counts[s.jobTitle] || 0) + 1; });
    const jobs = DB.STAFF_JOBS.filter(function (j) { return counts[j]; }).concat(Object.keys(counts).filter(function (j) { return DB.STAFF_JOBS.indexOf(j) === -1; }));
    $('staffJobChips').innerHTML = '<button type="button" class="chip' + (!sState.job ? ' active' : '') + '" data-job="">الكل <b>' + all.length + '</b></button>' +
      jobs.map(function (j) {
        return '<button type="button" class="chip' + (sState.job === j ? ' active' : '') + '" data-job="' + esc(j) + '">' + esc(j) + ' <b>' + counts[j] + '</b></button>';
      }).join('');
    UI.fillSelect('staffFilterJob', DB.STAFF_JOBS, { placeholder: 'كل المسميات', value: sState.job });

    const list = staffFiltered();
    UI.setText('staffCount', UI.fmtNum(list.length) + ' موظف');
    $('staffTableBody').innerHTML = list.map(function (s) {
      return '<tr class="' + (s.status === 'transferred' ? 'is-disabled' : '') + '">' +
        '<td>' + UI.cellUser(s.fullName, s.gender === 'female' ? 'موظفة' : 'موظف', s.id) + '</td>' +
        '<td dir="ltr" class="mono">' + esc(s.nationalId) + '</td>' +
        '<td>' + UI.badge(s.jobTitle, /وكيل/.test(s.jobTitle) ? 'primary' : /أمن/.test(s.jobTitle) ? 'warning' : '') + '</td>' +
        '<td dir="ltr">' + esc(s.phone) + '</td>' +
        '<td>' + esc(s.shift) + '</td>' +
        '<td>' + esc(UI.fmtDate(s.hireDate)) + '</td>' +
        '<td>' + UI.statusBadge(s.status, DB.STAFF_STATUS) + '</td>' +
        '<td class="actions-col"><div class="cell-actions">' +
        UI.actionBtn('view', 'eye', 'عرض', 'info', s.id) +
        UI.actionBtn('edit', 'edit', 'تعديل', 'primary', s.id) +
        UI.actionBtn('delete', 'trash', 'حذف', 'danger', s.id) +
        '</div></td></tr>';
    }).join('');
    UI.show('staffEmpty', list.length === 0);
  }

  function openStaffForm(member, schoolId) {
    const isEdit = !!member;
    const m = member || {};
    const sid = isEdit ? m.schoolId : resolveSchoolId(schoolId);
    if (!sid || !Auth.canManageSchool(sid)) {
      UI.toast('error', 'غير مصرح', 'لا تملك صلاحية إدارة هذه المدرسة');
      return;
    }
    const school = DB.find('schools', sid);
    UI.openForm({
      title: isEdit ? 'تعديل بيانات موظف' : 'إضافة موظف جديد',
      subtitle: school ? school.name : '',
      icon: 'briefcase',
      saveText: isEdit ? 'حفظ التعديلات' : 'إضافة الموظف',
      fields: [
        { type: 'section', label: 'البيانات الشخصية', icon: 'user' },
        { name: 'fullName', label: 'الاسم الرباعي', required: true, minlength: 8, span: 2, value: m.fullName, validate: Principals.validateFullName },
        UI.nationalIdField(isEdit ? m : null),
        { name: 'gender', label: 'الجنس', type: 'select', required: true, options: genderOptions(), value: m.gender || defaultGender(sid) },
        UI.phoneField('phone', 'رقم الهاتف', m.phone, true),
        { name: 'address', label: 'العنوان', value: m.address },
        { type: 'section', label: 'البيانات الوظيفية', icon: 'briefcase' },
        {
          name: 'jobTitle', label: 'المسمى الوظيفي', type: 'select', required: true, options: DB.STAFF_JOBS, value: m.jobTitle || 'إداري',
          validate: function (v) {
            if (v !== 'وكيل المدرسة') return '';
            const other = DB.where('staff', function (x) { return x.schoolId === sid && x.jobTitle === 'وكيل المدرسة' && x.id !== m.id && x.status === 'active'; });
            return other.length ? 'يوجد وكيل مدرسة على رأس العمل بالفعل: ' + other[0].fullName : '';
          }
        },
        { name: 'shift', label: 'الدوام', type: 'select', required: true, options: DB.STAFF_SHIFTS, value: m.shift || 'صباحي' },
        { name: 'hireDate', label: 'تاريخ التعيين', type: 'date', required: true, max: todayMax(), value: m.hireDate, validate: validateHireDate },
        {
          name: 'status', label: 'الحالة', type: 'select', required: true, value: m.status || 'active',
          options: Object.keys(DB.STAFF_STATUS).map(function (k) { return { value: k, label: DB.STAFF_STATUS[k] }; })
        },
        { name: 'notes', label: 'ملاحظات', type: 'textarea', span: 2, rows: 2, value: m.notes }
      ],
      onSubmit: function (v) {
        const payload = {
          fullName: v.fullName, gender: v.gender, phone: v.phone, address: v.address,
          jobTitle: v.jobTitle, shift: v.shift, hireDate: v.hireDate, status: v.status, notes: v.notes
        };
        if (!isEdit || Auth.canEditNationalId()) payload.nationalId = v.nationalId;
        let saved;
        if (isEdit) {
          saved = DB.update('staff', m.id, payload);
          DB.log('update', 'الموظفون', 'تعديل بيانات الموظف: ' + saved.fullName + (m.nationalId !== saved.nationalId ? ' (تعديل رقم الحافظة)' : ''), { schoolId: sid });
        } else {
          payload.schoolId = sid;
          saved = DB.insert('staff', payload);
          DB.log('create', 'الموظفون', 'إضافة موظف: ' + saved.fullName + ' - ' + saved.jobTitle, { schoolId: sid });
        }
        notifyPrincipalIfSupervisor(sid, 'تحديث بيانات الموظفين', 'قام الموجه التربوي ' + (isEdit ? 'بتعديل' : 'بإضافة') + ' الموظف ' + saved.fullName + '.');
        UI.toast('success', isEdit ? 'تم حفظ التعديلات' : 'تمت إضافة الموظف', saved.fullName);
        refresh();
        return true;
      }
    });
  }

  function viewStaff(id) {
    const m = DB.find('staff', id);
    if (!m) return;
    const school = DB.find('schools', m.schoolId);
    const html = personHeader(m.fullName, m.jobTitle + ' - ' + (school ? school.name : ''), m.id, UI.statusBadge(m.status, DB.STAFF_STATUS)) +
      '<dl class="info-list detail-grid">' + UI.infoRows([
        ['رقم الحافظة', m.nationalId, 'ltr'],
        ['الجنس', m.gender === 'female' ? 'أنثى' : 'ذكر'],
        ['المسمى الوظيفي', m.jobTitle],
        ['الدوام', m.shift],
        ['الهاتف', m.phone, 'ltr'],
        ['العنوان', m.address],
        ['تاريخ التعيين', UI.fmtDate(m.hireDate)],
        ['سنوات الخدمة', m.hireDate ? Math.max(0, new Date().getFullYear() - Number(m.hireDate.slice(0, 4))) + ' سنة' : '']
      ]) + '</dl>' + (m.notes ? '<div class="detail-section-title">ملاحظات</div><p>' + esc(m.notes) + '</p>' : '');
    UI.openView({ title: 'بيانات الموظف', html: html, size: 'md', printTitle: 'بطاقة موظف - ' + m.fullName });
  }

  function removeStaff(id) {
    const m = DB.find('staff', id);
    if (!m || !Auth.canManageSchool(m.schoolId)) return;
    UI.confirm({
      title: 'حذف الموظف',
      html: 'سيتم حذف <b>' + esc(m.fullName) + '</b> (' + esc(m.jobTitle) + ') نهائياً.',
      okText: 'حذف'
    }).then(function (ok) {
      if (!ok) return;
      DB.remove('staff', id);
      DB.log('delete', 'الموظفون', 'حذف الموظف: ' + m.fullName + ' (' + m.nationalId + ')', { schoolId: m.schoolId });
      notifyPrincipalIfSupervisor(m.schoolId, 'تحديث بيانات الموظفين', 'قام الموجه التربوي بحذف الموظف ' + m.fullName + '.');
      UI.toast('success', 'تم حذف الموظف', m.fullName);
      refresh();
    });
  }

  function exportStaff() {
    const list = staffFiltered();
    if (!list.length) return UI.toast('warning', 'لا توجد بيانات للتصدير');
    UI.downloadCSV('staff_' + UI.fileStamp() + '.csv',
      ['الاسم', 'رقم الحافظة', 'المسمى الوظيفي', 'الهاتف', 'الدوام', 'تاريخ التعيين', 'الحالة'],
      list.map(function (s) { return [s.fullName, s.nationalId, s.jobTitle, s.phone, s.shift, s.hireDate, DB.STAFF_STATUS[s.status]]; }));
    UI.toast('success', 'تم تصدير الملف', list.length + ' موظف');
  }

  function bindStaff() {
    $('addStaffBtn').addEventListener('click', function () { openStaffForm(null); });
    $('exportStaffBtn').addEventListener('click', exportStaff);
    $('staffSearch').addEventListener('input', UI.debounce(function () {
      sState.search = this.value;
      renderStaff();
    }, 200));
    $('staffFilterJob').addEventListener('change', function () { sState.job = this.value; renderStaff(); });
    $('staffJobChips').addEventListener('click', function (e) {
      const chip = e.target.closest('[data-job]');
      if (!chip) return;
      sState.job = chip.getAttribute('data-job');
      renderStaff();
    });
    $('staffTableBody').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const a = btn.getAttribute('data-action');
      if (a === 'view') viewStaff(id);
      else if (a === 'edit') openStaffForm(DB.find('staff', id));
      else if (a === 'delete') removeStaff(id);
    });
  }

  global.Staff = {
    bind: bindStaff,
    render: renderStaff,
    openForm: openStaffForm,
    view: viewStaff,
    remove: removeStaff,
    exportCSV: exportStaff
  };
})(window);
