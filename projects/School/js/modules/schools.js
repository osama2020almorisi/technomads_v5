/* =====================================================================
   js/modules/schools.js
   وحدة المدارس (للموجه): القائمة، الإضافة، التعديل، الحذف، التفاصيل
   + وحدة حسابات مديري المدارس (Principals)
   ===================================================================== */
(function (global) {
  'use strict';

  const $ = UI.byId;
  const esc = UI.esc;

  function refresh() {
    if (global.App && typeof App.refresh === 'function') App.refresh();
  }

  /* ==================================================================
     أولاً: المدارس
     ================================================================== */
  const state = {
    page: 1,
    search: '',
    type: '',
    district: '',
    stage: '',
    detailsId: null,
    detailsTab: 'teachers',
    detailsSearch: ''
  };

  function districtsInUse() {
    const set = {};
    DB.all('schools').forEach(function (s) { if (s.district) set[s.district] = true; });
    return Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'ar'); });
  }

  function filtered() {
    const q = DB.normalizeText(state.search);
    return DB.all('schools').filter(function (s) {
      if (state.type && s.type !== state.type) return false;
      if (state.district && s.district !== state.district) return false;
      if (state.stage && s.stage !== state.stage) return false;
      if (q) {
        const principal = DB.principalOfSchool(s.id);
        const hay = DB.normalizeText([s.name, s.code, s.district, s.governorate, principal ? principal.fullName : ''].join(' '));
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
  }

  function render() {
    UI.fillSelect('schoolsFilterDistrict', districtsInUse(), { placeholder: 'كل المديريات', value: state.district });
    const list = filtered();
    const info = UI.paginate(list, state.page, DB.getSettings().pageSize);
    state.page = info.page;
    UI.setText('schoolsCount', UI.fmtNum(list.length) + ' مدرسة');

    const body = $('schoolsTableBody');
    body.innerHTML = info.items.map(function (s) {
      const principal = DB.principalOfSchool(s.id);
      const students = DB.Stats.activeStudents(s.id).length;
      const teachers = DB.count('teachers', { schoolId: s.id });
      return '<tr class="' + (s.status !== 'active' ? 'is-disabled' : '') + '">' +
        '<td><span class="mono" dir="ltr">' + esc(s.code) + '</span></td>' +
        '<td><a class="cell-link" data-action="details" data-id="' + s.id + '">' + esc(s.name) + '</a></td>' +
        '<td>' + UI.typeBadge(s.type) + '</td>' +
        '<td>' + esc(s.stage) + '</td>' +
        '<td>' + esc(s.district) + '</td>' +
        '<td>' + (principal ? esc(principal.fullName) : '<span class="text-danger small">بدون مدير</span>') + '</td>' +
        '<td class="num">' + UI.fmtNum(students) + '</td>' +
        '<td class="num">' + UI.fmtNum(teachers) + '</td>' +
        '<td>' + UI.statusBadge(s.status, DB.SCHOOL_STATUS) + '</td>' +
        '<td class="actions-col"><div class="cell-actions">' +
        UI.actionBtn('details', 'eye', 'عرض التفاصيل', 'info', s.id) +
        UI.actionBtn('edit', 'edit', 'تعديل', 'primary', s.id) +
        UI.actionBtn('toggle', s.status === 'active' ? 'lock' : 'unlock', s.status === 'active' ? 'إيقاف المدرسة' : 'تفعيل المدرسة', 'warning', s.id) +
        UI.actionBtn('delete', 'trash', 'حذف', 'danger', s.id) +
        '</div></td></tr>';
    }).join('');
    UI.show('schoolsEmpty', list.length === 0);
    UI.show($('schoolsTable').closest('.table-wrap'), list.length > 0);
    UI.renderPagination('schoolsPagination', info, function (p) {
      state.page = p;
      render();
    });
  }

  function principalOptions(currentSchoolId) {
    return DB.where('users', function (u) {
      return u.role === 'principal' && (!u.schoolId || u.schoolId === currentSchoolId || !DB.find('schools', u.schoolId));
    }).map(function (u) {
      return { value: u.id, label: u.fullName + ' (' + u.username + ')' + (u.status !== 'active' ? ' - معطّل' : '') };
    });
  }

  function openForm(school) {
    const isEdit = !!school;
    const s = school || {};
    const currentPrincipal = isEdit ? DB.principalOfSchool(s.id) : null;
    const year = new Date().getFullYear();

    UI.openForm({
      title: isEdit ? 'تعديل بيانات المدرسة' : 'إضافة مدرسة جديدة',
      subtitle: isEdit ? s.name : 'أدخل البيانات الأساسية للمدرسة',
      icon: 'school',
      saveText: isEdit ? 'حفظ التعديلات' : 'إضافة المدرسة',
      fields: [
        { type: 'section', label: 'البيانات الأساسية', icon: 'school' },
        {
          name: 'name', label: 'اسم المدرسة', required: true, minlength: 5, span: 2, value: s.name,
          placeholder: 'مثال: مدرسة الثورة للبنين',
          validate: function (v) {
            const dup = DB.all('schools').find(function (x) { return x.id !== s.id && DB.normalizeText(x.name) === DB.normalizeText(v); });
            return dup ? 'يوجد مدرسة بنفس الاسم' : '';
          }
        },
        {
          name: 'code', label: 'رمز المدرسة', required: true, dir: 'ltr', value: s.code || suggestCode(),
          maxlength: 20, placeholder: 'IB-104',
          pattern: /^[A-Za-z0-9-]+$/, patternMessage: 'الرمز يتكون من حروف إنجليزية وأرقام وشرطة فقط',
          validate: function (v) {
            const dup = DB.all('schools').find(function (x) { return x.id !== s.id && String(x.code).toLowerCase() === String(v).toLowerCase(); });
            return dup ? 'الرمز مستخدم لمدرسة أخرى: ' + dup.name : '';
          }
        },
        { name: 'type', label: 'نوع المدرسة', type: 'select', required: true, options: DB.SCHOOL_TYPES, value: s.type || 'بنين' },
        { name: 'stage', label: 'المرحلة الدراسية', type: 'select', required: true, options: DB.SCHOOL_STAGES, value: s.stage || 'أساسي' },
        {
          name: 'status', label: 'حالة المدرسة', type: 'select', required: true, value: s.status || 'active',
          options: [{ value: 'active', label: 'تعمل' }, { value: 'inactive', label: 'موقوفة' }]
        },
        { type: 'section', label: 'الموقع والتواصل', icon: 'map-pin' },
        { name: 'governorate', label: 'المحافظة', type: 'select', required: true, options: DB.GOVERNORATES, value: s.governorate || 'إب' },
        { name: 'district', label: 'المديرية', required: true, value: s.district, list: DB.IBB_DISTRICTS, placeholder: 'اختر أو اكتب المديرية' },
        { name: 'address', label: 'العنوان', span: 2, value: s.address, placeholder: 'الحي - الشارع - معلم قريب' },
        {
          name: 'phone', label: 'هاتف المدرسة', type: 'tel', dir: 'ltr', icon: 'phone', value: s.phone, placeholder: '04xxxxxx',
          validate: function (v) { return DB.validatePhone(v, false); }
        },
        { name: 'foundedYear', label: 'سنة التأسيس', type: 'number', min: 1900, max: year, value: s.foundedYear, placeholder: String(year - 20) },
        { name: 'capacity', label: 'الطاقة الاستيعابية (طالب)', type: 'number', min: 20, max: 10000, value: s.capacity || 500 },
        {
          name: 'principalId', label: 'مدير المدرسة', type: 'select', placeholder: 'بدون مدير حالياً',
          options: principalOptions(s.id), value: currentPrincipal ? currentPrincipal.id : '',
          hint: 'يمكن إنشاء حسابات المديرين من صفحة "حسابات المديرين".'
        },
        { name: 'notes', label: 'ملاحظات', type: 'textarea', span: 2, value: s.notes, rows: 2 }
      ],
      onSubmit: function (v) {
        const payload = {
          name: v.name,
          code: String(v.code).toUpperCase(),
          type: v.type,
          stage: v.stage,
          status: v.status,
          governorate: v.governorate,
          district: v.district,
          address: v.address,
          phone: v.phone,
          foundedYear: v.foundedYear === '' ? null : v.foundedYear,
          capacity: v.capacity === '' ? null : v.capacity,
          notes: v.notes
        };
        let saved;
        if (isEdit) {
          saved = DB.update('schools', s.id, payload);
          DB.log('update', 'المدارس', 'تعديل بيانات مدرسة: ' + saved.name, { schoolId: saved.id });
        } else {
          saved = DB.insert('schools', payload);
          DB.log('create', 'المدارس', 'إضافة مدرسة: ' + saved.name, { schoolId: saved.id });
        }
        assignPrincipal(saved.id, v.principalId);
        const principal = DB.principalOfSchool(saved.id);
        if (principal && isEdit) {
          DB.notify({ userId: principal.id }, {
            schoolId: saved.id, tone: 'info', icon: 'school',
            title: 'تحديث بيانات المدرسة', text: 'قام الموجه التربوي بتحديث بيانات ' + saved.name + '.'
          });
        }
        UI.toast('success', isEdit ? 'تم حفظ التعديلات' : 'تمت إضافة المدرسة', saved.name);
        refresh();
        return true;
      }
    });
  }

  function suggestCode() {
    let max = 100;
    DB.all('schools').forEach(function (s) {
      const m = /(\d+)$/.exec(String(s.code));
      if (m && Number(m[1]) > max) max = Number(m[1]);
    });
    return 'IB-' + (max + 1);
  }

  function assignPrincipal(schoolId, principalId) {
    const current = DB.principalOfSchool(schoolId);
    if (current && current.id === principalId) return;
    if (current) DB.update('users', current.id, { schoolId: null });
    if (principalId) {
      const user = DB.find('users', principalId);
      if (user) {
        DB.update('users', user.id, { schoolId: schoolId });
        DB.log('update', 'حسابات المديرين', 'ربط المدير ' + user.fullName + ' بمدرسة', { schoolId: schoolId });
        DB.notify({ userId: user.id }, {
          schoolId: schoolId, tone: 'success', icon: 'school',
          title: 'تم ربط حسابك بمدرسة', text: 'تم تعيينك مديراً لـ ' + (DB.find('schools', schoolId) || {}).name + '.'
        });
      }
    }
  }

  function toggleStatus(id) {
    const s = DB.find('schools', id);
    if (!s) return;
    const activating = s.status !== 'active';
    UI.confirm({
      title: activating ? 'تفعيل المدرسة' : 'إيقاف المدرسة',
      message: activating
        ? 'سيتمكن مدير المدرسة من الدخول مجدداً. هل تريد تفعيل ' + s.name + '؟'
        : 'لن يتمكن مدير المدرسة من الدخول أثناء الإيقاف. هل تريد إيقاف ' + s.name + '؟',
      tone: 'warning',
      icon: activating ? 'unlock' : 'lock',
      okText: activating ? 'تفعيل' : 'إيقاف'
    }).then(function (ok) {
      if (!ok) return;
      DB.update('schools', id, { status: activating ? 'active' : 'inactive' });
      DB.log('update', 'المدارس', (activating ? 'تفعيل' : 'إيقاف') + ' مدرسة: ' + s.name, { schoolId: id });
      UI.toast('success', activating ? 'تم تفعيل المدرسة' : 'تم إيقاف المدرسة', s.name);
      refresh();
    });
  }

  function remove(id) {
    const s = DB.find('schools', id);
    if (!s) return;
    const sum = DB.schoolDataSummary(id);
    UI.confirm({
      title: 'حذف المدرسة نهائياً',
      html: 'سيتم حذف <b>' + esc(s.name) + '</b> مع كل بياناتها: ' +
        UI.fmtNum(sum.students) + ' طالب، ' + UI.fmtNum(sum.teachers) + ' معلم، ' + UI.fmtNum(sum.staff) + ' موظف، ' +
        UI.fmtNum(sum.attendance) + ' سجل حضور، و' + UI.fmtNum(sum.grades) + ' درجة. لا يمكن التراجع.',
      tone: 'danger',
      okText: 'حذف نهائي',
      requireText: 'حذف'
    }).then(function (ok) {
      if (!ok) return;
      DB.deleteSchool(id);
      DB.log('delete', 'المدارس', 'حذف مدرسة: ' + s.name + ' (' + s.code + ')', { schoolId: null });
      UI.toast('success', 'تم حذف المدرسة', s.name);
      if (UI.currentPage() === 'school-details') App.go('schools');
      else refresh();
    });
  }

  function exportCSV() {
    const list = filtered();
    if (!list.length) {
      UI.toast('warning', 'لا توجد بيانات للتصدير');
      return;
    }
    const rows = list.map(function (s) {
      const sum = DB.Stats.schoolSummary(s.id);
      const p = DB.principalOfSchool(s.id);
      return [s.code, s.name, s.type, s.stage, s.governorate, s.district, p ? p.fullName : '', sum.students, sum.teachers, sum.staff,
        sum.attendanceRate === null ? '' : sum.attendanceRate, sum.avgGrade === null ? '' : sum.avgGrade, DB.SCHOOL_STATUS[s.status]];
    });
    UI.downloadCSV('schools_' + UI.fileStamp() + '.csv',
      ['الرمز', 'اسم المدرسة', 'النوع', 'المرحلة', 'المحافظة', 'المديرية', 'المدير', 'الطلاب', 'المعلمون', 'الموظفون', 'نسبة الحضور', 'متوسط الدرجات', 'الحالة'], rows);
    UI.toast('success', 'تم تصدير الملف', list.length + ' مدرسة');
  }

  /* ---------------- تفاصيل المدرسة ---------------- */
  function renderDetails(id) {
    const s = DB.find('schools', id || state.detailsId);
    if (!s) {
      UI.toast('error', 'المدرسة غير موجودة');
      App.go('schools');
      return;
    }
    if (state.detailsId !== s.id) {
      state.detailsTab = 'teachers';
      state.detailsSearch = '';
      $('sdSearch').value = '';
      UI.activateTab('sdTabs', 'teachers');
    }
    state.detailsId = s.id;
    const sum = DB.Stats.schoolSummary(s.id);
    UI.showPage('school-details', s.name);
    UI.setText('sdName', s.name);
    const typeEl = $('sdType');
    typeEl.textContent = s.type;
    typeEl.setAttribute('data-type', s.type);
    UI.setText('sdLocation', s.governorate + ' - ' + s.district);
    UI.setText('sdCode', s.code);
    UI.setText('sdStudents', UI.fmtNum(sum.students));
    UI.setText('sdTeachers', UI.fmtNum(sum.teachers));
    UI.setText('sdStaff', UI.fmtNum(sum.staff));
    UI.setText('sdAttendance', UI.fmtPct(sum.attendanceRate));

    const p = DB.principalOfSchool(s.id);
    $('sdPrincipal').innerHTML = p
      ? UI.avatar(p.fullName, 'xl', p.id) + '<h4>' + esc(p.fullName) + '</h4>' + UI.statusBadge(p.status, DB.USER_STATUS) +
        '<dl class="info-list info-list-compact">' + UI.infoRows([
          ['اسم المستخدم', p.username, 'ltr'],
          ['رقم الحافظة', p.nationalId, 'ltr'],
          ['الهاتف', p.phone, 'ltr'],
          ['آخر دخول', p.lastLogin ? UI.relativeTime(p.lastLogin) : 'لم يدخل بعد']
        ]) + '</dl>'
      : '<div class="empty-state">' + UI.icon('user-tie', 'icon-xl') + '<h4>لا يوجد مدير</h4><p>اربط حساب مدير بهذه المدرسة.</p>' +
        '<button type="button" class="btn btn-outline btn-sm" data-goto="principals">حسابات المديرين</button></div>';

    $('sdInfo').innerHTML = UI.infoRows([
      ['الاسم', s.name],
      ['الرمز', s.code, 'ltr'],
      ['النوع / المرحلة', s.type + ' - ' + s.stage],
      ['المحافظة / المديرية', s.governorate + ' - ' + s.district],
      ['العنوان', s.address],
      ['الهاتف', s.phone, 'ltr'],
      ['سنة التأسيس', s.foundedYear],
      ['الطاقة الاستيعابية', s.capacity ? UI.fmtNum(s.capacity) + ' طالب (المشغول ' + UI.fmtPct(DB.round(sum.students / s.capacity * 100)) + ')' : ''],
      ['الفصول / المواد', UI.fmtNum(sum.classes) + ' فصل - ' + UI.fmtNum(sum.subjects) + ' مادة'],
      ['متوسط الدرجات / النجاح', (sum.avgGrade === null ? '—' : UI.fmtNum(sum.avgGrade)) + ' / ' + UI.fmtPct(sum.passRate)],
      ['آخر تسجيل حضور', sum.lastAttendanceDate ? UI.fmtDate(sum.lastAttendanceDate) : 'لا يوجد'],
      ['الحالة', UI.statusBadge(s.status, DB.SCHOOL_STATUS), null, true]
    ]);

    renderDetailsCharts(s);
    renderDetailsTable();
  }

  function renderDetailsCharts(school) {
    const s = school || DB.find('schools', state.detailsId);
    if (!s) return;
    const classes = DB.where('classes', { schoolId: s.id }).sort(function (a, b) { return a.level - b.level || a.section.localeCompare(b.section, 'ar'); });
    UI.charts.bar('sdChartClasses', {
      labels: classes.map(function (c) { return c.name.replace(' الأساسي', '').replace(' الثانوي', ' ث'); }),
      values: classes.map(function (c) { return DB.Stats.activeStudents(s.id, c.id).length; }),
      tooltips: classes.map(function (c) {
        return c.name + ': ' + DB.Stats.activeStudents(s.id, c.id).length + ' من ' + c.capacity;
      })
    });
    const subjects = DB.Stats.subjectAverages(s.id).filter(function (x) { return x.avg !== null; });
    UI.charts.hbar('sdChartSubjects', {
      labels: subjects.map(function (x) { return x.subject.name; }),
      values: subjects.map(function (x) { return x.avg; }),
      max: 100,
      colorFn: function (v) { return v >= 75 ? 'var(--chart-1)' : v >= 60 ? 'var(--chart-2)' : 'var(--chart-6)'; },
      emptyText: 'لم تُرصد درجات بعد'
    });
  }

  const DETAIL_TABS = {
    teachers: { add: 'إضافة معلم', head: ['المعلم', 'رقم الحافظة', 'التخصص', 'الهاتف', 'الحالة', ''] },
    staff: { add: 'إضافة موظف', head: ['الموظف', 'رقم الحافظة', 'المسمى الوظيفي', 'الهاتف', 'الحالة', ''] },
    students: { add: 'إضافة طالب', head: ['الطالب', 'رقم الحافظة', 'الفصل', 'ولي الأمر', 'الحالة', ''] },
    classes: { add: 'إضافة فصل', head: ['الفصل', 'الطلاب', 'السعة', 'رائد الفصل', 'القاعة', ''] }
  };

  function renderDetailsTable() {
    const s = DB.find('schools', state.detailsId);
    if (!s) return;
    const tab = state.detailsTab;
    const cfg = DETAIL_TABS[tab];
    UI.setText('sdAddBtnText', cfg.add);
    $('sdTableHead').innerHTML = '<tr>' + cfg.head.map(function (h, i) {
      return '<th' + (i === cfg.head.length - 1 ? ' class="actions-col"' : '') + '>' + esc(h) + '</th>';
    }).join('') + '</tr>';
    const q = DB.normalizeText(state.detailsSearch);
    const match = function (parts) { return !q || DB.normalizeText(parts.join(' ')).indexOf(q) !== -1; };
    let rows = [];
    if (tab === 'teachers') {
      rows = DB.where('teachers', { schoolId: s.id }).filter(function (t) { return match([t.fullName, t.nationalId, t.specialization, t.phone]); }).map(function (t) {
        return '<tr><td>' + UI.cellUser(t.fullName, t.qualification, t.id) + '</td><td dir="ltr" class="mono">' + esc(t.nationalId) + '</td><td>' + esc(t.specialization) +
          '</td><td dir="ltr">' + esc(t.phone) + '</td><td>' + UI.statusBadge(t.status, DB.TEACHER_STATUS) + '</td><td class="actions-col"><div class="cell-actions">' +
          UI.actionBtn('view-teacher', 'eye', 'عرض', 'info', t.id) + UI.actionBtn('edit-teacher', 'edit', 'تعديل', 'primary', t.id) + UI.actionBtn('delete-teacher', 'trash', 'حذف', 'danger', t.id) + '</div></td></tr>';
      });
    } else if (tab === 'staff') {
      rows = DB.where('staff', { schoolId: s.id }).filter(function (t) { return match([t.fullName, t.nationalId, t.jobTitle, t.phone]); }).map(function (t) {
        return '<tr><td>' + UI.cellUser(t.fullName, t.shift, t.id) + '</td><td dir="ltr" class="mono">' + esc(t.nationalId) + '</td><td>' + esc(t.jobTitle) +
          '</td><td dir="ltr">' + esc(t.phone) + '</td><td>' + UI.statusBadge(t.status, DB.STAFF_STATUS) + '</td><td class="actions-col"><div class="cell-actions">' +
          UI.actionBtn('view-staff', 'eye', 'عرض', 'info', t.id) + UI.actionBtn('edit-staff', 'edit', 'تعديل', 'primary', t.id) + UI.actionBtn('delete-staff', 'trash', 'حذف', 'danger', t.id) + '</div></td></tr>';
      });
    } else if (tab === 'students') {
      rows = DB.where('students', { schoolId: s.id }).filter(function (t) { return match([t.fullName, t.nationalId, t.regNo, t.guardianName]); }).map(function (t) {
        const cls = DB.find('classes', t.classId);
        return '<tr><td>' + UI.cellUser(t.fullName, 'قيد: ' + t.regNo, t.id) + '</td><td dir="ltr" class="mono">' + esc(t.nationalId) + '</td><td>' + esc(cls ? cls.name : '—') +
          '</td><td>' + esc(t.guardianName) + '</td><td>' + UI.statusBadge(t.status, DB.STUDENT_STATUS) + '</td><td class="actions-col"><div class="cell-actions">' +
          UI.actionBtn('view-student', 'eye', 'عرض', 'info', t.id) + UI.actionBtn('edit-student', 'edit', 'تعديل', 'primary', t.id) + UI.actionBtn('delete-student', 'trash', 'حذف', 'danger', t.id) + '</div></td></tr>';
      });
    } else {
      rows = DB.where('classes', { schoolId: s.id }).filter(function (c) { return match([c.name, c.room]); })
        .sort(function (a, b) { return a.level - b.level; }).map(function (c) {
          const t = DB.find('teachers', c.homeroomTeacherId);
          const n = DB.count('students', function (x) { return x.classId === c.id && x.status === 'active'; });
          return '<tr><td><strong>' + esc(c.name) + '</strong></td><td class="num">' + UI.fmtNum(n) + '</td><td class="num">' + UI.fmtNum(c.capacity) +
            '</td><td>' + esc(t ? t.fullName : '—') + '</td><td>' + esc(c.room || '—') + '</td><td class="actions-col"><div class="cell-actions">' +
            UI.actionBtn('edit-class', 'edit', 'تعديل', 'primary', c.id) + UI.actionBtn('delete-class', 'trash', 'حذف', 'danger', c.id) + '</div></td></tr>';
        });
    }
    $('sdTableBody').innerHTML = rows.length ? rows.join('') : UI.emptyRow(cfg.head.length, 'لا توجد بيانات');
    UI.setText('sdCount', UI.fmtNum(rows.length) + ' سجل');
  }

  function detailsAction(action, id) {
    const sid = state.detailsId;
    const map = {
      'view-teacher': function () { Teachers.view(id); },
      'edit-teacher': function () { Teachers.openForm(DB.find('teachers', id), sid); },
      'delete-teacher': function () { Teachers.remove(id); },
      'view-staff': function () { Staff.view(id); },
      'edit-staff': function () { Staff.openForm(DB.find('staff', id), sid); },
      'delete-staff': function () { Staff.remove(id); },
      'view-student': function () { Students.view(id); },
      'edit-student': function () { Students.openForm(DB.find('students', id), sid); },
      'delete-student': function () { Students.remove(id); },
      'edit-class': function () { Classes.openForm(DB.find('classes', id), sid); },
      'delete-class': function () { Classes.remove(id); }
    };
    if (map[action]) map[action]();
  }

  function detailsAdd() {
    const sid = state.detailsId;
    if (state.detailsTab === 'teachers') Teachers.openForm(null, sid);
    else if (state.detailsTab === 'staff') Staff.openForm(null, sid);
    else if (state.detailsTab === 'students') Students.openForm(null, sid);
    else Classes.openForm(null, sid);
  }

  function printDetails() {
    const s = DB.find('schools', state.detailsId);
    if (!s) return;
    const sum = DB.Stats.schoolSummary(s.id);
    const p = DB.principalOfSchool(s.id);
    const classes = DB.where('classes', { schoolId: s.id }).sort(function (a, b) { return a.level - b.level; });
    const html = '<table class="table table-bordered"><tbody>' +
      [['اسم المدرسة', s.name], ['الرمز', s.code], ['النوع', s.type], ['المرحلة', s.stage], ['المحافظة / المديرية', s.governorate + ' - ' + s.district],
        ['المدير', p ? p.fullName : '—'], ['عدد الطلاب', sum.students], ['عدد المعلمين', sum.teachers], ['عدد الموظفين', sum.staff],
        ['نسبة الحضور', UI.fmtPct(sum.attendanceRate)], ['متوسط الدرجات', sum.avgGrade === null ? '—' : sum.avgGrade], ['نسبة النجاح', UI.fmtPct(sum.passRate)]]
        .map(function (r) { return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') +
      '</tbody></table><h4 style="margin:16px 0 8px">الفصول الدراسية</h4><table class="table table-bordered"><thead><tr><th>الفصل</th><th>الطلاب</th><th>السعة</th><th>نسبة الحضور</th></tr></thead><tbody>' +
      classes.map(function (c) {
        const att = DB.Stats.recentAttendance({ classId: c.id });
        return '<tr><td>' + esc(c.name) + '</td><td>' + DB.Stats.activeStudents(s.id, c.id).length + '</td><td>' + c.capacity + '</td><td>' + UI.fmtPct(att.rate) + '</td></tr>';
      }).join('') + '</tbody></table>';
    UI.printHTML('بطاقة بيانات مدرسة', html, s.name);
  }

  function bind() {
    $('addSchoolBtn').addEventListener('click', function () { openForm(null); });
    $('dashAddSchoolBtn').addEventListener('click', function () { openForm(null); });
    $('exportSchoolsBtn').addEventListener('click', exportCSV);
    $('schoolsSearch').addEventListener('input', UI.debounce(function () {
      state.search = this.value;
      state.page = 1;
      render();
    }, 200));
    [['schoolsFilterType', 'type'], ['schoolsFilterDistrict', 'district'], ['schoolsFilterStage', 'stage']].forEach(function (pair) {
      $(pair[0]).addEventListener('change', function () {
        state[pair[1]] = this.value;
        state.page = 1;
        render();
      });
    });
    $('schoolsTableBody').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const action = btn.getAttribute('data-action');
      if (action === 'details') App.go('school-details', id);
      else if (action === 'edit') openForm(DB.find('schools', id));
      else if (action === 'toggle') toggleStatus(id);
      else if (action === 'delete') remove(id);
    });

    // صفحة التفاصيل
    $('backToSchools').addEventListener('click', function () { App.go('schools'); });
    $('sdEditBtn').addEventListener('click', function () { openForm(DB.find('schools', state.detailsId)); });
    $('sdPrintBtn').addEventListener('click', printDetails);
    $('sdAddBtn').addEventListener('click', detailsAdd);
    $('sdSearch').addEventListener('input', UI.debounce(function () {
      state.detailsSearch = this.value;
      renderDetailsTable();
    }, 200));
    $('sdTableBody').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (btn) detailsAction(btn.getAttribute('data-action'), btn.getAttribute('data-id'));
    });
  }

  function onDetailsTab(tab) {
    state.detailsTab = tab;
    renderDetailsTable();
  }

  global.Schools = {
    bind: bind,
    render: render,
    renderDetails: renderDetails,
    renderDetailsCharts: renderDetailsCharts,
    onDetailsTab: onDetailsTab,
    openForm: openForm,
    remove: remove,
    exportCSV: exportCSV,
    districtsInUse: districtsInUse,
    get detailsId() { return state.detailsId; }
  };

  /* ==================================================================
     ثانياً: حسابات مديري المدارس
     ================================================================== */
  const pState = { search: '', status: '' };

  function principalsList() {
    const q = DB.normalizeText(pState.search);
    return DB.where('users', { role: 'principal' }).filter(function (u) {
      if (pState.status && u.status !== pState.status) return false;
      if (q) {
        const school = DB.find('schools', u.schoolId);
        const hay = DB.normalizeText([u.fullName, u.username, u.nationalId, u.phone, school ? school.name : ''].join(' '));
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ar'); });
  }

  function renderPrincipals() {
    const list = principalsList();
    UI.setText('principalsCount', UI.fmtNum(list.length) + ' حساب');
    $('principalsTableBody').innerHTML = list.map(function (u) {
      const school = DB.find('schools', u.schoolId);
      return '<tr class="' + (u.status !== 'active' ? 'is-disabled' : '') + '">' +
        '<td>' + UI.cellUser(u.fullName, u.email || '', u.id) + '</td>' +
        '<td dir="ltr" class="mono">' + esc(u.username) + '</td>' +
        '<td dir="ltr" class="mono">' + esc(u.nationalId) + '</td>' +
        '<td>' + (school ? esc(school.name) : '<span class="text-warning small">غير مرتبط</span>') + '</td>' +
        '<td dir="ltr">' + esc(u.phone || '—') + '</td>' +
        '<td>' + (u.lastLogin ? '<span title="' + esc(UI.fmtDateTime(u.lastLogin)) + '">' + esc(UI.relativeTime(u.lastLogin)) + '</span>' : '<span class="muted">لم يدخل بعد</span>') + '</td>' +
        '<td>' + UI.statusBadge(u.status, DB.USER_STATUS) + '</td>' +
        '<td class="actions-col"><div class="cell-actions">' +
        UI.actionBtn('edit', 'edit', 'تعديل', 'primary', u.id) +
        UI.actionBtn('password', 'key', 'تغيير كلمة المرور', 'info', u.id) +
        UI.actionBtn('toggle', u.status === 'active' ? 'lock' : 'unlock', u.status === 'active' ? 'تعطيل الحساب' : 'تفعيل الحساب', 'warning', u.id) +
        UI.actionBtn('delete', 'trash', 'حذف', 'danger', u.id) +
        '</div></td></tr>';
    }).join('');
    UI.show('principalsEmpty', list.length === 0);
  }

  function schoolOptionsForPrincipal(userId) {
    return DB.all('schools').map(function (s) {
      const p = DB.principalOfSchool(s.id);
      const taken = p && p.id !== userId;
      return { value: s.id, label: s.name + (taken ? ' (لديها مدير: ' + UI.shortName(p.fullName) + ')' : ''), disabled: taken };
    });
  }

  function openPrincipalForm(user) {
    const isEdit = !!user;
    const u = user || {};
    const fields = [
      { type: 'section', label: 'البيانات الشخصية', icon: 'user' },
      { name: 'fullName', label: 'الاسم الرباعي', required: true, minlength: 8, span: 2, value: u.fullName, validate: validateFullName },
      UI.nationalIdField(isEdit ? u : null),
      UI.phoneField('phone', 'رقم الهاتف', u.phone, true),
      { name: 'email', label: 'البريد الإلكتروني', type: 'email', dir: 'ltr', value: u.email, placeholder: 'name@example.com' },
      {
        name: 'schoolId', label: 'المدرسة', type: 'select', placeholder: 'بدون مدرسة حالياً',
        options: schoolOptionsForPrincipal(u.id), value: u.schoolId || ''
      },
      { type: 'section', label: 'بيانات الدخول', icon: 'lock' },
      {
        name: 'username', label: 'اسم المستخدم', required: true, dir: 'ltr', value: u.username, readonly: isEdit,
        hint: isEdit ? 'لا يمكن تغيير اسم المستخدم بعد الإنشاء.' : 'حروف إنجليزية صغيرة وأرقام فقط',
        pattern: /^[a-z0-9_.]{3,30}$/, patternMessage: 'من 3 إلى 30 حرفاً: حروف إنجليزية صغيرة وأرقام و _ .',
        validate: function (v) {
          const dup = DB.all('users').find(function (x) { return x.id !== u.id && String(x.username).toLowerCase() === String(v).toLowerCase(); });
          return dup ? 'اسم المستخدم مستخدم مسبقاً' : '';
        }
      }
    ];
    if (!isEdit) {
      fields.push({ name: 'password', label: 'كلمة المرور', type: 'password', required: true, minlength: 6, dir: 'ltr', autocomplete: 'new-password', hint: '6 أحرف على الأقل' });
    }
    fields.push({
      name: 'status', label: 'حالة الحساب', type: 'select', required: true, value: u.status || 'active',
      options: [{ value: 'active', label: 'نشط' }, { value: 'disabled', label: 'معطّل' }]
    });

    UI.openForm({
      title: isEdit ? 'تعديل حساب مدير' : 'إضافة حساب مدير مدرسة',
      subtitle: isEdit ? u.fullName : 'سيتمكن المدير من إدارة مدرسته فقط',
      icon: 'user-tie',
      saveText: isEdit ? 'حفظ التعديلات' : 'إنشاء الحساب',
      fields: fields,
      onSubmit: function (v, api) {
        if (v.schoolId) {
          const other = DB.principalOfSchool(v.schoolId);
          if (other && other.id !== u.id) {
            api.error('schoolId', 'هذه المدرسة لديها مدير بالفعل');
            return false;
          }
        }
        const payload = {
          fullName: v.fullName,
          nationalId: v.nationalId,
          phone: v.phone,
          email: v.email,
          schoolId: v.schoolId || null,
          status: v.status
        };
        let saved;
        if (isEdit) {
          saved = DB.update('users', u.id, payload);
          DB.log('update', 'حسابات المديرين', 'تعديل حساب المدير: ' + saved.username, { schoolId: saved.schoolId });
        } else {
          payload.role = 'principal';
          payload.username = String(v.username).toLowerCase();
          payload.password = DB.hashPassword(v.password);
          payload.lastLogin = null;
          saved = DB.insert('users', payload);
          DB.log('create', 'حسابات المديرين', 'إنشاء حساب مدير: ' + saved.username, { schoolId: saved.schoolId });
          DB.notify({ userId: saved.id }, {
            schoolId: saved.schoolId, tone: 'success', icon: 'user-tie',
            title: 'مرحباً بك', text: 'تم إنشاء حسابك في نظام إدارة المدارس. يُنصح بتغيير كلمة المرور.'
          });
        }
        UI.toast('success', isEdit ? 'تم حفظ الحساب' : 'تم إنشاء الحساب', saved.fullName);
        refresh();
        return true;
      }
    });
  }

  function validateFullName(v) {
    const parts = String(v || '').trim().split(/\s+/);
    if (parts.length < 3) return 'أدخل الاسم الثلاثي على الأقل (يفضّل الرباعي)';
    if (/[0-9]/.test(v)) return 'الاسم لا يجب أن يحتوي على أرقام';
    return '';
  }

  function resetPassword(id) {
    const u = DB.find('users', id);
    if (!u) return;
    UI.openForm({
      title: 'تغيير كلمة مرور المدير',
      subtitle: u.fullName + ' (' + u.username + ')',
      icon: 'key',
      size: 'md',
      saveText: 'تحديث كلمة المرور',
      intro: 'سيتم إشعار المدير بتغيير كلمة المرور. أبلغه بكلمة المرور الجديدة بطريقة آمنة.',
      fields: [
        { name: 'password', label: 'كلمة المرور الجديدة', type: 'password', required: true, minlength: 6, dir: 'ltr', span: 2, autocomplete: 'new-password' },
        {
          name: 'confirm', label: 'تأكيد كلمة المرور', type: 'password', required: true, dir: 'ltr', span: 2, autocomplete: 'new-password',
          validate: function (v, all) { return v !== all.password ? 'كلمتا المرور غير متطابقتين' : ''; }
        }
      ],
      onSubmit: function (v) {
        DB.update('users', u.id, { password: DB.hashPassword(v.password), passwordChangedAt: DB.nowISO() });
        DB.log('update', 'حسابات المديرين', 'إعادة تعيين كلمة مرور المدير: ' + u.username, { schoolId: u.schoolId });
        DB.notify({ userId: u.id }, {
          schoolId: u.schoolId, tone: 'warning', icon: 'key',
          title: 'تم تغيير كلمة المرور', text: 'قام الموجه التربوي بإعادة تعيين كلمة مرور حسابك.'
        });
        UI.toast('success', 'تم تحديث كلمة المرور', u.fullName);
        return true;
      }
    });
  }

  function togglePrincipal(id) {
    const u = DB.find('users', id);
    if (!u) return;
    const enabling = u.status !== 'active';
    UI.confirm({
      title: enabling ? 'تفعيل الحساب' : 'تعطيل الحساب',
      message: enabling ? 'سيتمكن ' + u.fullName + ' من الدخول مجدداً.' : 'لن يتمكن ' + u.fullName + ' من الدخول إلى النظام حتى يُعاد تفعيل الحساب.',
      tone: 'warning',
      icon: enabling ? 'unlock' : 'lock',
      okText: enabling ? 'تفعيل' : 'تعطيل'
    }).then(function (ok) {
      if (!ok) return;
      DB.update('users', id, { status: enabling ? 'active' : 'disabled' });
      DB.log('update', 'حسابات المديرين', (enabling ? 'تفعيل' : 'تعطيل') + ' حساب المدير: ' + u.username, { schoolId: u.schoolId });
      UI.toast('success', enabling ? 'تم تفعيل الحساب' : 'تم تعطيل الحساب', u.fullName);
      refresh();
    });
  }

  function removePrincipal(id) {
    const u = DB.find('users', id);
    if (!u) return;
    UI.confirm({
      title: 'حذف حساب المدير',
      html: 'سيتم حذف حساب <b>' + esc(u.fullName) + '</b> نهائياً. بيانات المدرسة لن تُحذف.',
      okText: 'حذف الحساب'
    }).then(function (ok) {
      if (!ok) return;
      DB.remove('users', id);
      DB.removeWhere('notifications', function (n) { return n.targetUserId === id; });
      DB.log('delete', 'حسابات المديرين', 'حذف حساب المدير: ' + u.username, { schoolId: u.schoolId });
      UI.toast('success', 'تم حذف الحساب', u.fullName);
      refresh();
    });
  }

  function bindPrincipals() {
    $('addPrincipalBtn').addEventListener('click', function () { openPrincipalForm(null); });
    $('principalsSearch').addEventListener('input', UI.debounce(function () {
      pState.search = this.value;
      renderPrincipals();
    }, 200));
    $('principalsFilterStatus').addEventListener('change', function () {
      pState.status = this.value;
      renderPrincipals();
    });
    $('principalsTableBody').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const action = btn.getAttribute('data-action');
      if (action === 'edit') openPrincipalForm(DB.find('users', id));
      else if (action === 'password') resetPassword(id);
      else if (action === 'toggle') togglePrincipal(id);
      else if (action === 'delete') removePrincipal(id);
    });
  }

  global.Principals = {
    bind: bindPrincipals,
    render: renderPrincipals,
    openForm: openPrincipalForm,
    validateFullName: validateFullName
  };
})(window);
