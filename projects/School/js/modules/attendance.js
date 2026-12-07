/* =====================================================================
   js/modules/attendance.js
   وحدة تسجيل الحضور والغياب (حسب الفصل والتاريخ)
   - منع التواريخ المستقبلية
   - تنبيه عند اختيار يوم عطلة أسبوعية
   - عرض التاريخ الهجري
   - حماية التعديلات غير المحفوظة
   ===================================================================== */
(function (global) {
  'use strict';

  const $ = UI.byId;
  const esc = UI.esc;

  const STATUSES = [
    { value: 'present', label: 'حاضر', short: 'ح', icon: 'check' },
    { value: 'absent', label: 'غائب', short: 'غ', icon: 'close' },
    { value: 'late', label: 'متأخر', short: 'م', icon: 'clock' },
    { value: 'excused', label: 'بعذر', short: 'ع', icon: 'info' }
  ];

  const state = {
    classId: '',
    date: '',
    loaded: false,
    records: {},
    notes: {},
    students: [],
    dirty: false,
    existed: false,
    search: '',
    presetClassId: null
  };

  function setSaveState(s, text) {
    const el = $('attendanceSaveState');
    el.setAttribute('data-state', s);
    el.textContent = text || { idle: 'لا توجد تغييرات', dirty: 'تغييرات غير محفوظة', saved: 'تم الحفظ', error: 'خطأ في الحفظ' }[s];
  }

  function markDirty() {
    state.dirty = true;
    setSaveState('dirty');
  }

  function updateHijri() {
    const v = $('attendanceDate').value;
    $('attendanceHijri').value = v ? UI.fmtHijri(v) + ' - ' + UI.fmtWeekday(v) : '';
  }

  function render() {
    const sid = Auth.schoolId();
    const options = Students.classOptions(sid);
    const wanted = state.presetClassId || state.classId || $('attendanceClass').value;
    UI.fillSelect('attendanceClass', options, { placeholder: 'اختر الفصل', value: wanted });
    const dateEl = $('attendanceDate');
    dateEl.max = DB.todayISO();
    if (!dateEl.value) dateEl.value = DB.todayISO();
    updateHijri();
    if (state.presetClassId) {
      state.presetClassId = null;
      load(true);
      return;
    }
    if (state.loaded && state.classId) {
      // إعادة الرسم بعد الرجوع للصفحة مع الإبقاء على التعديلات
      if (!DB.find('classes', state.classId)) {
        reset();
      } else {
        renderList();
      }
    }
  }

  function reset() {
    state.loaded = false;
    state.dirty = false;
    state.classId = '';
    UI.show('attendanceWorkspace', false);
    UI.show('attendanceEmpty', true);
  }

  function load(skipConfirm) {
    const classId = $('attendanceClass').value;
    const date = $('attendanceDate').value;
    if (!classId) {
      UI.toast('warning', 'اختر الفصل أولاً');
      $('attendanceClass').focus();
      return;
    }
    if (!date) {
      UI.toast('warning', 'اختر التاريخ');
      return;
    }
    if (date > DB.todayISO()) {
      UI.toast('error', 'تاريخ غير مسموح', 'لا يمكن تسجيل الحضور لتاريخ مستقبلي');
      $('attendanceDate').value = DB.todayISO();
      updateHijri();
      return;
    }
    const proceed = function () {
      doLoad(classId, date);
    };
    if (state.dirty && !skipConfirm && (classId !== state.classId || date !== state.date)) {
      UI.confirm({
        title: 'تغييرات غير محفوظة',
        message: 'لديك تغييرات لم تُحفظ في الكشف الحالي. هل تريد تجاهلها وفتح كشف آخر؟',
        tone: 'warning', icon: 'alert', okText: 'تجاهل التغييرات'
      }).then(function (ok) { if (ok) proceed(); });
      return;
    }
    proceed();
  }

  function doLoad(classId, date) {
    const cls = DB.find('classes', classId);
    if (!cls) return;
    state.classId = classId;
    state.date = date;
    state.students = DB.Stats.activeStudents(cls.schoolId, classId).sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ar'); });
    const doc = DB.getAttendance(classId, date);
    state.existed = !!doc;
    state.records = {};
    state.notes = {};
    state.students.forEach(function (s) {
      state.records[s.id] = doc && doc.records && doc.records[s.id] ? doc.records[s.id] : 'present';
      state.notes[s.id] = doc && doc.notes && doc.notes[s.id] ? doc.notes[s.id] : '';
    });
    state.loaded = true;
    state.dirty = false;
    state.search = '';
    $('attendanceSearch').value = '';
    UI.show('attendanceWorkspace', true);
    UI.show('attendanceEmpty', false);
    if (doc) {
      setSaveState('saved', 'محفوظ مسبقاً - ' + UI.relativeTime(doc.updatedAt || doc.createdAt));
    } else {
      setSaveState('idle', 'كشف جديد - لم يُحفظ بعد');
    }
    if (DB.isWeekend(date)) {
      UI.toast('warning', 'يوم عطلة أسبوعية', UI.fmtWeekday(date) + ' يوم عطلة. تأكد من التاريخ قبل الحفظ.');
    }
    renderList();
  }

  function renderList() {
    const q = DB.normalizeText(state.search);
    const list = $('attendanceList');
    if (!state.students.length) {
      list.innerHTML = '<li class="att-row"><span></span><span class="muted">لا يوجد طلاب منتظمون في هذا الفصل.</span></li>';
      updateCounts();
      return;
    }
    const since = DB.daysAgoISO(30);
    list.innerHTML = state.students.map(function (s, i) {
      const status = state.records[s.id];
      const hidden = q && DB.normalizeText(s.fullName + ' ' + s.regNo).indexOf(q) === -1;
      const abs = DB.Stats.attendance({ studentId: s.id, from: since }).absent;
      return '<li class="att-row" data-id="' + s.id + '" data-status="' + status + '"' + (hidden ? ' hidden' : '') + '>' +
        '<span class="att-index">' + (i + 1) + '</span>' +
        '<div class="att-student">' + UI.avatar(s.fullName, 'sm', s.id) +
        '<div class="att-student-text"><strong>' + esc(s.fullName) + '</strong><small>قيد ' + esc(s.regNo) +
        (abs ? ' - غياب 30 يوماً: ' + abs : '') + '</small></div></div>' +
        '<div class="att-toggle" role="radiogroup" aria-label="حالة ' + esc(s.fullName) + '">' +
        STATUSES.map(function (st) {
          return '<button type="button" role="radio" aria-checked="' + (st.value === status) + '" class="' + (st.value === status ? 'active' : '') +
            '" data-value="' + st.value + '" data-short="' + st.short + '" title="' + st.label + '">' + UI.icon(st.icon) + '<span>' + st.label + '</span></button>';
        }).join('') + '</div>' +
        '<input type="text" class="form-control att-note" maxlength="80" placeholder="ملاحظة (اختياري)" value="' + esc(state.notes[s.id] || '') + '">' +
        '</li>';
    }).join('');
    updateCounts();
  }

  function updateCounts() {
    const c = { present: 0, absent: 0, late: 0, excused: 0 };
    state.students.forEach(function (s) { c[state.records[s.id]] = (c[state.records[s.id]] || 0) + 1; });
    const total = state.students.length;
    const rate = total ? DB.round((c.present + c.late) / total * 100, 1) : 0;
    UI.setText('attCountPresent', UI.fmtNum(c.present));
    UI.setText('attCountAbsent', UI.fmtNum(c.absent));
    UI.setText('attCountLate', UI.fmtNum(c.late));
    UI.setText('attCountExcused', UI.fmtNum(c.excused));
    UI.setText('attRate', UI.fmtPct(rate));
    $('attRateBar').style.width = rate + '%';
    const cls = DB.find('classes', state.classId);
    UI.setText('attendanceFooterInfo', (cls ? cls.name : '') + ' - ' + UI.fmtDate(state.date) + ' - ' + UI.fmtNum(total) + ' طالب');
  }

  function setStatus(studentId, value) {
    if (state.records[studentId] === value) return;
    state.records[studentId] = value;
    const row = $('attendanceList').querySelector('.att-row[data-id="' + studentId + '"]');
    if (row) {
      row.setAttribute('data-status', value);
      UI.$$('.att-toggle button', row).forEach(function (b) {
        const on = b.getAttribute('data-value') === value;
        b.classList.toggle('active', on);
        b.setAttribute('aria-checked', String(on));
      });
    }
    markDirty();
    updateCounts();
  }

  function markAll(value) {
    let changed = false;
    state.students.forEach(function (s) {
      if (state.records[s.id] !== value) {
        state.records[s.id] = value;
        changed = true;
      }
    });
    if (!changed) return;
    markDirty();
    renderList();
  }

  function save() {
    if (!state.loaded) return;
    if (!state.students.length) {
      UI.toast('warning', 'لا يوجد طلاب في الكشف');
      return;
    }
    if (state.date > DB.todayISO()) {
      UI.toast('error', 'لا يمكن الحفظ لتاريخ مستقبلي');
      return;
    }
    const cls = DB.find('classes', state.classId);
    if (!cls || !Auth.canManageSchool(cls.schoolId)) {
      UI.toast('error', 'غير مصرح');
      return;
    }
    try {
      const notes = {};
      Object.keys(state.notes).forEach(function (k) { if (state.notes[k]) notes[k] = state.notes[k]; });
      DB.saveAttendance(cls.schoolId, cls.id, state.date, Object.assign({}, state.records), notes, Auth.current() ? Auth.current().id : null);
      const absent = Object.keys(state.records).filter(function (k) { return state.records[k] === 'absent'; }).length;
      DB.log('attendance', 'الحضور', (state.existed ? 'تعديل' : 'تسجيل') + ' حضور ' + cls.name + ' ليوم ' + state.date + ' (غياب ' + absent + ')', { schoolId: cls.schoolId });
      state.existed = true;
      state.dirty = false;
      setSaveState('saved', 'تم الحفظ - ' + UI.fmtDateTime(new Date().toISOString()));
      UI.toast('success', 'تم حفظ الحضور', cls.name + ' - ' + UI.fmtDate(state.date));
      checkChronicAbsence(cls);
      if (global.App && App.updateCounts) App.updateCounts();
    } catch (err) {
      setSaveState('error');
      UI.toast('error', 'تعذّر الحفظ', err.message);
    }
  }

  // تنبيه المدير عند تجاوز الطالب 3 أيام غياب خلال 30 يوماً
  function checkChronicAbsence(cls) {
    const since = DB.daysAgoISO(30);
    const flagged = state.students.filter(function (s) {
      return state.records[s.id] === 'absent' && DB.Stats.attendance({ studentId: s.id, from: since }).absent >= 3;
    });
    if (!flagged.length) return;
    UI.toast('warning', 'غياب متكرر', flagged.length + ' طالب تجاوز 3 أيام غياب خلال 30 يوماً');
  }

  function bind() {
    $('attendanceFilters').addEventListener('submit', function (e) {
      e.preventDefault();
      load(false);
    });
    $('attendanceDate').addEventListener('change', function () {
      if (this.value > DB.todayISO()) {
        UI.toast('error', 'تاريخ غير مسموح', 'لا يمكن اختيار تاريخ مستقبلي');
        this.value = DB.todayISO();
      }
      updateHijri();
      if (state.loaded && $('attendanceClass').value) load(false);
    });
    $('attendanceClass').addEventListener('change', function () {
      if (this.value) load(false);
    });
    $('attendanceList').addEventListener('click', function (e) {
      const btn = e.target.closest('.att-toggle button');
      if (!btn) return;
      const row = btn.closest('.att-row');
      setStatus(row.getAttribute('data-id'), btn.getAttribute('data-value'));
    });
    $('attendanceList').addEventListener('input', function (e) {
      if (!e.target.classList.contains('att-note')) return;
      const row = e.target.closest('.att-row');
      state.notes[row.getAttribute('data-id')] = e.target.value.trim();
      markDirty();
    });
    $('attendanceList').addEventListener('keydown', function (e) {
      // اختصارات: 1 حاضر، 2 غائب، 3 متأخر، 4 بعذر
      if (e.target.classList.contains('att-note')) return;
      const row = e.target.closest('.att-row');
      if (!row) return;
      const map = { '1': 'present', '2': 'absent', '3': 'late', '4': 'excused' };
      const v = map[DB.normalizeDigits(e.key)];
      if (v) {
        e.preventDefault();
        setStatus(row.getAttribute('data-id'), v);
      }
    });
    $('attendanceSearch').addEventListener('input', UI.debounce(function () {
      state.search = this.value;
      const q = DB.normalizeText(state.search);
      UI.$$('#attendanceList .att-row[data-id]').forEach(function (row) {
        const s = DB.find('students', row.getAttribute('data-id'));
        row.hidden = !!q && (!s || DB.normalizeText(s.fullName + ' ' + s.regNo).indexOf(q) === -1);
      });
    }, 150));
    $('markAllPresent').addEventListener('click', function () { markAll('present'); });
    $('markAllAbsent').addEventListener('click', function () {
      UI.confirm({
        title: 'تسجيل الكل غائب',
        message: 'سيتم تسجيل جميع طلاب الفصل غائبين. هل أنت متأكد؟',
        tone: 'warning', icon: 'alert', okText: 'نعم، الكل غائب'
      }).then(function (ok) { if (ok) markAll('absent'); });
    });
    $('saveAttendanceBtn').addEventListener('click', save);
  }

  global.Attendance = {
    bind: bind,
    render: render,
    save: save,
    reset: reset,
    isDirty: function () { return state.loaded && state.dirty; },
    discard: function () { state.dirty = false; },
    preset: function (classId) {
      state.presetClassId = classId;
      $('attendanceDate').value = DB.todayISO();
    }
  };
})(window);
