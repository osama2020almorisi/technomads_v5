/* =====================================================================
   js/modules/students.js
   وحدة الطلاب (Students) + وحدة الفصول الدراسية (Classes)
   ===================================================================== */
(function (global) {
  'use strict';

  const $ = UI.byId;
  const esc = UI.esc;

  function refresh() {
    if (global.App && typeof App.refresh === 'function') App.refresh();
  }

  function sortClasses(list) {
    return list.sort(function (a, b) {
      return a.level - b.level || String(a.section).localeCompare(String(b.section), 'ar');
    });
  }

  function classOptions(schoolId, withCounts) {
    return sortClasses(DB.where('classes', { schoolId: schoolId })).map(function (c) {
      if (!withCounts) return { value: c.id, label: c.name };
      const n = DB.count('students', function (s) { return s.classId === c.id && s.status === 'active'; });
      return { value: c.id, label: c.name + ' (' + n + '/' + c.capacity + ')' };
    });
  }

  function ageOn(birthISO) {
    const b = DB.parseISODate(birthISO);
    if (!b) return null;
    const now = new Date();
    let age = now.getFullYear() - b.getFullYear();
    const m = now.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
    return age;
  }

  /* ==================================================================
     أولاً: الطلاب
     ================================================================== */
  const state = { page: 1, search: '', classId: '', status: '' };

  function filtered() {
    const sid = Auth.schoolId();
    const q = DB.normalizeText(state.search);
    return DB.where('students', { schoolId: sid }).filter(function (s) {
      if (state.classId && s.classId !== state.classId) return false;
      if (state.status && s.status !== state.status) return false;
      if (q && DB.normalizeText([s.fullName, s.nationalId, s.regNo, s.guardianName, s.guardianPhone].join(' ')).indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) {
      const ca = DB.find('classes', a.classId) || { level: 99, section: '' };
      const cb = DB.find('classes', b.classId) || { level: 99, section: '' };
      return ca.level - cb.level || String(ca.section).localeCompare(String(cb.section), 'ar') || a.fullName.localeCompare(b.fullName, 'ar');
    });
  }

  function render() {
    const sid = Auth.schoolId();
    UI.fillSelect('studentsFilterClass', classOptions(sid), { placeholder: 'كل الفصول', value: state.classId });
    const list = filtered();
    const info = UI.paginate(list, state.page, DB.getSettings().pageSize);
    state.page = info.page;
    UI.setText('studentsCount', UI.fmtNum(list.length) + ' طالب');
    const from = DB.daysAgoISO(30);
    $('studentsTableBody').innerHTML = info.items.map(function (s) {
      const cls = DB.find('classes', s.classId);
      const att = DB.Stats.attendance({ studentId: s.id, from: from });
      return '<tr class="' + (s.status !== 'active' ? 'is-disabled' : '') + '">' +
        '<td><span class="mono" dir="ltr">' + esc(s.regNo) + '</span></td>' +
        '<td>' + UI.cellUser(s.fullName, s.gender === 'female' ? 'طالبة' : 'طالب', s.id) + '</td>' +
        '<td dir="ltr" class="mono">' + esc(s.nationalId) + '</td>' +
        '<td>' + esc(cls ? cls.name : '—') + '</td>' +
        '<td>' + esc(UI.fmtDate(s.birthDate)) + '</td>' +
        '<td>' + esc(s.guardianName) + (s.guardianRelation ? ' <small class="muted">(' + esc(s.guardianRelation) + ')</small>' : '') + '</td>' +
        '<td dir="ltr">' + esc(s.guardianPhone) + '</td>' +
        '<td>' + UI.miniProgress(att.rate) + '</td>' +
        '<td>' + UI.statusBadge(s.status, DB.STUDENT_STATUS) + '</td>' +
        '<td class="actions-col"><div class="cell-actions">' +
        UI.actionBtn('view', 'eye', 'عرض الملف', 'info', s.id) +
        UI.actionBtn('edit', 'edit', 'تعديل', 'primary', s.id) +
        UI.actionBtn('delete', 'trash', 'حذف', 'danger', s.id) +
        '</div></td></tr>';
    }).join('');
    UI.show('studentsEmpty', list.length === 0);
    UI.renderPagination('studentsPagination', info, function (p) {
      state.page = p;
      render();
    });
  }

  function openForm(student, schoolId, presetClassId) {
    const isEdit = !!student;
    const s = student || {};
    const sid = isEdit ? s.schoolId : (schoolId || Auth.schoolId());
    if (!sid || !Auth.canManageSchool(sid)) {
      UI.toast('error', 'غير مصرح', 'لا تملك صلاحية إدارة هذه المدرسة');
      return;
    }
    const school = DB.find('schools', sid);
    const classes = classOptions(sid, true);
    if (!classes.length) {
      UI.toast('warning', 'لا توجد فصول', 'أضف فصلاً دراسياً أولاً من صفحة الفصول والمواد');
      return;
    }
    const birthMin = (new Date().getFullYear() - 25) + '-01-01';
    const birthMax = (new Date().getFullYear() - 4) + '-12-31';

    UI.openForm({
      title: isEdit ? 'تعديل بيانات طالب' : 'تسجيل طالب جديد',
      subtitle: school ? school.name : '',
      icon: 'student',
      saveText: isEdit ? 'حفظ التعديلات' : 'تسجيل الطالب',
      fields: [
        { type: 'section', label: 'بيانات الطالب', icon: 'student' },
        { name: 'fullName', label: 'الاسم الرباعي', required: true, minlength: 8, span: 2, value: s.fullName, validate: Principals.validateFullName },
        UI.nationalIdField(isEdit ? s : null),
        {
          name: 'regNo', label: 'رقم القيد', dir: 'ltr', readonly: true, value: s.regNo || DB.nextRegNo(sid),
          hint: 'يُولَّد تلقائياً ولا يتكرر'
        },
        {
          name: 'gender', label: 'الجنس', type: 'select', required: true,
          options: [{ value: 'male', label: 'ذكر' }, { value: 'female', label: 'أنثى' }],
          value: s.gender || (school && school.type === 'بنات' ? 'female' : 'male'),
          validate: function (v) {
            if (!school || school.type === 'مختلط') return '';
            if (school.type === 'بنين' && v !== 'male') return 'المدرسة للبنين فقط';
            if (school.type === 'بنات' && v !== 'female') return 'المدرسة للبنات فقط';
            return '';
          }
        },
        {
          name: 'birthDate', label: 'تاريخ الميلاد', type: 'date', required: true, min: birthMin, max: birthMax, value: s.birthDate,
          validate: function (v) {
            const age = ageOn(v);
            if (age === null) return 'تاريخ غير صحيح';
            if (age < 5 || age > 25) return 'عمر الطالب يجب أن يكون بين 5 و 25 سنة';
            return '';
          }
        },
        {
          name: 'classId', label: 'الفصل', type: 'select', required: true, options: classes, placeholder: 'اختر الفصل',
          value: s.classId || presetClassId || state.classId || '',
          validate: function (v, all) {
            const c = DB.find('classes', v);
            if (!c) return 'اختر فصلاً صحيحاً';
            if (all.status !== 'active') return '';
            const n = DB.count('students', function (x) { return x.classId === v && x.status === 'active' && x.id !== s.id; });
            return n >= c.capacity ? 'الفصل ممتلئ (' + n + '/' + c.capacity + '). زِد السعة أو اختر فصلاً آخر.' : '';
          }
        },
        { name: 'enrollDate', label: 'تاريخ الالتحاق', type: 'date', max: DB.todayISO(), value: s.enrollDate || DB.todayISO() },
        {
          name: 'status', label: 'حالة القيد', type: 'select', required: true, value: s.status || 'active',
          options: Object.keys(DB.STUDENT_STATUS).map(function (k) { return { value: k, label: DB.STUDENT_STATUS[k] }; })
        },
        { type: 'section', label: 'بيانات ولي الأمر', icon: 'user' },
        { name: 'guardianName', label: 'اسم ولي الأمر', required: true, minlength: 6, value: s.guardianName },
        {
          name: 'guardianRelation', label: 'صلة القرابة', type: 'select', required: true, value: s.guardianRelation || 'الأب',
          options: ['الأب', 'الأم', 'الأخ', 'العم', 'الخال', 'الجد', 'أخرى']
        },
        UI.phoneField('guardianPhone', 'هاتف ولي الأمر', s.guardianPhone, true),
        { name: 'address', label: 'العنوان', value: s.address, placeholder: 'الحي / القرية' },
        { name: 'notes', label: 'ملاحظات (صحية / سلوكية)', type: 'textarea', span: 2, rows: 2, value: s.notes }
      ],
      onSubmit: function (v) {
        const payload = {
          fullName: v.fullName, gender: v.gender, birthDate: v.birthDate, classId: v.classId,
          enrollDate: v.enrollDate, status: v.status, guardianName: v.guardianName,
          guardianRelation: v.guardianRelation, guardianPhone: v.guardianPhone, address: v.address, notes: v.notes
        };
        if (!isEdit || Auth.canEditNationalId()) payload.nationalId = v.nationalId;
        let saved;
        if (isEdit) {
          const movedClass = s.classId !== v.classId;
          saved = DB.update('students', s.id, payload);
          DB.log('update', 'الطلاب', 'تعديل بيانات الطالب: ' + saved.fullName +
            (movedClass ? ' (نقل إلى ' + (DB.find('classes', v.classId) || {}).name + ')' : '') +
            (s.nationalId !== saved.nationalId ? ' (تعديل رقم الحافظة)' : ''), { schoolId: sid });
        } else {
          payload.schoolId = sid;
          payload.regNo = DB.nextRegNo(sid);
          saved = DB.insert('students', payload);
          DB.log('create', 'الطلاب', 'تسجيل طالب: ' + saved.fullName + ' - قيد ' + saved.regNo, { schoolId: sid });
        }
        if (Auth.isSupervisor()) {
          const p = DB.principalOfSchool(sid);
          if (p) DB.notify({ userId: p.id }, { schoolId: sid, tone: 'info', icon: 'student', title: 'تحديث بيانات الطلاب', text: 'قام الموجه التربوي ' + (isEdit ? 'بتعديل' : 'بتسجيل') + ' الطالب ' + saved.fullName + '.' });
        }
        UI.toast('success', isEdit ? 'تم حفظ التعديلات' : 'تم تسجيل الطالب', saved.fullName);
        refresh();
        return true;
      }
    });
  }

  function view(id) {
    const s = DB.find('students', id);
    if (!s) return;
    const cls = DB.find('classes', s.classId);
    const school = DB.find('schools', s.schoolId);
    const att = DB.Stats.attendance({ studentId: s.id });
    const subjects = DB.where('subjects', function (x) { return x.schoolId === s.schoolId && cls && x.levels.indexOf(cls.level) !== -1; });
    const gradeRows = subjects.map(function (sub) {
      const g1 = DB.all('grades').find(function (g) { return g.studentId === s.id && g.subjectId === sub.id && Number(g.term) === 1; });
      const g2 = DB.all('grades').find(function (g) { return g.studentId === s.id && g.subjectId === sub.id && Number(g.term) === 2; });
      const t1 = DB.gradeTotal(g1);
      const t2 = DB.gradeTotal(g2);
      return '<tr><td>' + esc(sub.name) + '</td><td>' + (t1 === null ? '—' : t1) + '</td><td>' + (t2 === null ? '—' : t2) + '</td><td>' +
        (t1 === null && t2 === null ? '—' : UI.gradeBadge(t2 !== null ? (t1 !== null ? DB.round((t1 + t2) / 2) : t2) : t1)) + '</td></tr>';
    }).join('');
    const absentDates = DB.where('attendance', function (a) { return a.records && (a.records[s.id] === 'absent'); })
      .map(function (a) { return a.date; }).sort().reverse().slice(0, 8);
    const avg1 = DB.Stats.studentAverage(s.id, 1);
    const age = ageOn(s.birthDate);

    const html = '<div class="detail-head">' + UI.avatar(s.fullName, 'lg', s.id) + '<div><h4>' + esc(s.fullName) + '</h4><p>' +
      esc((cls ? cls.name : '') + ' - ' + (school ? school.name : '')) + '</p>' + UI.statusBadge(s.status, DB.STUDENT_STATUS) + '</div></div>' +
      '<dl class="info-list detail-grid">' + UI.infoRows([
        ['رقم القيد', s.regNo, 'ltr'],
        ['رقم الحافظة', s.nationalId, 'ltr'],
        ['تاريخ الميلاد', UI.fmtDate(s.birthDate) + (age !== null ? ' (' + age + ' سنة)' : '')],
        ['الجنس', s.gender === 'female' ? 'أنثى' : 'ذكر'],
        ['ولي الأمر', s.guardianName + (s.guardianRelation ? ' - ' + s.guardianRelation : '')],
        ['هاتف ولي الأمر', s.guardianPhone, 'ltr'],
        ['العنوان', s.address],
        ['تاريخ الالتحاق', UI.fmtDate(s.enrollDate)]
      ]) + '</dl>' +
      '<div class="detail-section-title">ملخص الحضور</div><div class="stat-strip">' +
      '<div><strong>' + att.present + '</strong><small>حاضر</small></div>' +
      '<div><strong>' + att.absent + '</strong><small>غائب</small></div>' +
      '<div><strong>' + att.late + '</strong><small>متأخر</small></div>' +
      '<div><strong>' + att.excused + '</strong><small>بعذر</small></div>' +
      '<div><strong>' + UI.fmtPct(att.rate) + '</strong><small>نسبة الحضور</small></div></div>' +
      (absentDates.length ? '<p class="small muted">آخر أيام الغياب: ' + absentDates.map(function (d) { return UI.fmtDate(d, 'short'); }).join('، ') + '</p>' : '') +
      '<div class="detail-section-title">الدرجات' + (avg1 !== null ? ' - متوسط الفصل الأول: ' + avg1 : '') + '</div>' +
      (gradeRows ? '<table class="view-table"><thead><tr><th>المادة</th><th>الفصل الأول</th><th>الفصل الثاني</th><th>التقدير</th></tr></thead><tbody>' + gradeRows + '</tbody></table>'
        : '<p class="muted">لا توجد مواد مسجلة لهذا الصف.</p>') +
      (s.notes ? '<div class="detail-section-title">ملاحظات</div><p>' + esc(s.notes) + '</p>' : '');
    UI.openView({ title: 'ملف الطالب', html: html, size: 'lg', printTitle: 'ملف طالب - ' + s.fullName });
  }

  function remove(id) {
    const s = DB.find('students', id);
    if (!s || !Auth.canManageSchool(s.schoolId)) return;
    UI.confirm({
      title: 'حذف الطالب',
      html: 'سيتم حذف <b>' + esc(s.fullName) + '</b> (قيد ' + esc(s.regNo) + ') مع سجلات حضوره ودرجاته نهائياً.<br>' +
        '<small class="muted">إن كان الطالب قد انتقل لمدرسة أخرى يُفضّل تغيير حالته إلى "منقول" بدلاً من الحذف.</small>',
      okText: 'حذف نهائي'
    }).then(function (ok) {
      if (!ok) return;
      DB.deleteStudent(id);
      DB.log('delete', 'الطلاب', 'حذف الطالب: ' + s.fullName + ' (' + s.nationalId + ')', { schoolId: s.schoolId });
      UI.toast('success', 'تم حذف الطالب', s.fullName);
      refresh();
    });
  }

  function exportCSV() {
    const list = filtered();
    if (!list.length) return UI.toast('warning', 'لا توجد بيانات للتصدير');
    UI.downloadCSV('students_' + UI.fileStamp() + '.csv',
      ['رقم القيد', 'الاسم', 'رقم الحافظة', 'الجنس', 'الفصل', 'تاريخ الميلاد', 'ولي الأمر', 'صلة القرابة', 'هاتف ولي الأمر', 'العنوان', 'الحالة'],
      list.map(function (s) {
        const c = DB.find('classes', s.classId);
        return [s.regNo, s.fullName, s.nationalId, s.gender === 'female' ? 'أنثى' : 'ذكر', c ? c.name : '', s.birthDate, s.guardianName, s.guardianRelation, s.guardianPhone, s.address, DB.STUDENT_STATUS[s.status]];
      }));
    UI.toast('success', 'تم تصدير الملف', list.length + ' طالب');
  }

  function bind() {
    $('addStudentBtn').addEventListener('click', function () { openForm(null); });
    $('exportStudentsBtn').addEventListener('click', exportCSV);
    $('studentsSearch').addEventListener('input', UI.debounce(function () {
      state.search = this.value;
      state.page = 1;
      render();
    }, 200));
    $('studentsFilterClass').addEventListener('change', function () { state.classId = this.value; state.page = 1; render(); });
    $('studentsFilterStatus').addEventListener('change', function () { state.status = this.value; state.page = 1; render(); });
    $('studentsTableBody').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const a = btn.getAttribute('data-action');
      if (a === 'view') view(id);
      else if (a === 'edit') openForm(DB.find('students', id));
      else if (a === 'delete') remove(id);
    });
  }

  global.Students = {
    bind: bind,
    render: render,
    openForm: openForm,
    view: view,
    remove: remove,
    exportCSV: exportCSV,
    classOptions: classOptions,
    sortClasses: sortClasses,
    filterByClass: function (classId) {
      state.classId = classId || '';
      state.page = 1;
    }
  };

  /* ==================================================================
     ثانياً: الفصول الدراسية
     ================================================================== */
  function teacherOptions(schoolId) {
    return DB.where('teachers', function (t) { return t.schoolId === schoolId && t.status !== 'transferred'; })
      .sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ar'); })
      .map(function (t) { return { value: t.id, label: t.fullName + ' - ' + t.specialization }; });
  }

  function renderClasses() {
    const sid = Auth.schoolId();
    const list = sortClasses(DB.where('classes', { schoolId: sid }));
    UI.setText('classesCount', UI.fmtNum(list.length) + ' فصل');
    $('classesGrid').innerHTML = list.map(function (c) {
      const students = DB.Stats.activeStudents(sid, c.id).length;
      const att = DB.Stats.recentAttendance({ classId: c.id });
      const g = DB.Stats.grades({ classId: c.id });
      const t = DB.find('teachers', c.homeroomTeacherId);
      const full = students >= c.capacity;
      return '<article class="class-card">' +
        '<div class="class-card-head"><div><div class="class-card-title">' + esc(c.name) + '</div>' +
        '<div class="class-card-sub">' + esc(c.room ? 'القاعة: ' + c.room : 'بدون قاعة') + '</div></div>' +
        (full ? UI.badge('ممتلئ', 'danger') : UI.badge(students + '/' + c.capacity, 'info')) + '</div>' +
        '<div class="class-card-stats">' +
        '<div><strong>' + UI.fmtNum(students) + '</strong><small>طالب</small></div>' +
        '<div><strong>' + UI.fmtPct(att.rate) + '</strong><small>الحضور</small></div>' +
        '<div><strong>' + (g.avg === null ? '—' : UI.fmtNum(g.avg)) + '</strong><small>المتوسط</small></div>' +
        '</div>' +
        '<div class="class-card-footer"><span>' + UI.icon('teacher', 'icon-sm') + ' ' + esc(t ? UI.shortName(t.fullName) : 'بدون رائد فصل') + '</span>' +
        '<div class="cell-actions">' +
        UI.actionBtn('students', 'users', 'عرض طلاب الفصل', 'info', c.id) +
        UI.actionBtn('attendance', 'calendar-check', 'تحضير الفصل', 'success', c.id) +
        UI.actionBtn('edit', 'edit', 'تعديل', 'primary', c.id) +
        UI.actionBtn('delete', 'trash', 'حذف', 'danger', c.id) +
        '</div></div></article>';
    }).join('');
    UI.show('classesEmpty', list.length === 0);
    if (global.Subjects) Subjects.render();
  }

  function openClassForm(cls, schoolId) {
    const isEdit = !!cls;
    const c = cls || {};
    const sid = isEdit ? c.schoolId : (schoolId || Auth.schoolId());
    if (!sid || !Auth.canManageSchool(sid)) return;
    const school = DB.find('schools', sid);
    const levels = DB.levelsForStage(school ? school.stage : 'أساسي');
    UI.openForm({
      title: isEdit ? 'تعديل فصل' : 'إضافة فصل دراسي',
      subtitle: school ? school.name : '',
      icon: 'layers',
      size: 'md',
      saveText: isEdit ? 'حفظ' : 'إضافة الفصل',
      fields: [
        {
          name: 'level', label: 'الصف', type: 'select', required: true, value: c.level || '',
          placeholder: 'اختر الصف', options: levels.map(function (l) { return { value: l.level, label: l.name }; })
        },
        {
          name: 'section', label: 'الشعبة', type: 'select', required: true, options: DB.SECTIONS, value: c.section || 'أ',
          validate: function (v, all) {
            const dup = DB.all('classes').find(function (x) { return x.schoolId === sid && x.id !== c.id && Number(x.level) === Number(all.level) && x.section === v; });
            return dup ? 'هذه الشعبة موجودة مسبقاً: ' + dup.name : '';
          }
        },
        {
          name: 'capacity', label: 'السعة القصوى', type: 'number', required: true, min: 10, max: 80, value: c.capacity || 40,
          validate: function (v) {
            if (!isEdit) return '';
            const n = DB.count('students', function (x) { return x.classId === c.id && x.status === 'active'; });
            return v < n ? 'السعة أقل من عدد الطلاب الحاليين (' + n + ')' : '';
          }
        },
        { name: 'room', label: 'القاعة', value: c.room, placeholder: 'مثال: 12' },
        { name: 'homeroomTeacherId', label: 'رائد الفصل', type: 'select', span: 2, placeholder: 'بدون رائد فصل', options: teacherOptions(sid), value: c.homeroomTeacherId || '' }
      ],
      onSubmit: function (v) {
        const info = DB.gradeLevelInfo(Number(v.level));
        const payload = {
          level: Number(v.level),
          section: v.section,
          name: (info ? info.name : 'الصف ' + v.level) + ' - ' + v.section,
          capacity: v.capacity,
          room: v.room,
          homeroomTeacherId: v.homeroomTeacherId || null
        };
        let saved;
        if (isEdit) {
          saved = DB.update('classes', c.id, payload);
          DB.log('update', 'الفصول', 'تعديل فصل: ' + saved.name, { schoolId: sid });
        } else {
          payload.schoolId = sid;
          saved = DB.insert('classes', payload);
          DB.log('create', 'الفصول', 'إضافة فصل: ' + saved.name, { schoolId: sid });
        }
        UI.toast('success', isEdit ? 'تم حفظ الفصل' : 'تمت إضافة الفصل', saved.name);
        refresh();
        return true;
      }
    });
  }

  function removeClass(id) {
    const c = DB.find('classes', id);
    if (!c || !Auth.canManageSchool(c.schoolId)) return;
    const n = DB.count('students', { classId: id });
    if (n) {
      UI.toast('warning', 'لا يمكن الحذف', 'الفصل يحتوي على ' + n + ' طالب. انقلهم إلى فصل آخر أولاً.');
      return;
    }
    UI.confirm({
      title: 'حذف الفصل',
      html: 'سيتم حذف <b>' + esc(c.name) + '</b> مع سجلات الحضور والدرجات المرتبطة به.',
      okText: 'حذف'
    }).then(function (ok) {
      if (!ok) return;
      try {
        DB.deleteClass(id);
      } catch (err) {
        UI.toast('error', 'تعذّر الحذف', err.message);
        return;
      }
      DB.log('delete', 'الفصول', 'حذف فصل: ' + c.name, { schoolId: c.schoolId });
      UI.toast('success', 'تم حذف الفصل', c.name);
      refresh();
    });
  }

  function bindClasses() {
    $('addClassBtn').addEventListener('click', function () { openClassForm(null); });
    $('classesGrid').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const a = btn.getAttribute('data-action');
      if (a === 'edit') openClassForm(DB.find('classes', id));
      else if (a === 'delete') removeClass(id);
      else if (a === 'students') {
        Students.filterByClass(id);
        App.go('students');
      } else if (a === 'attendance') {
        Attendance.preset(id);
        App.go('attendance');
      }
    });
  }

  global.Classes = {
    bind: bindClasses,
    render: renderClasses,
    openForm: openClassForm,
    remove: removeClass,
    teacherOptions: teacherOptions
  };
})(window);
