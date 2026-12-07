/* =====================================================================
   js/modules/grades.js
   وحدة رصد الدرجات (Grades) + وحدة المواد الدراسية (Subjects)
   - المحصلة من 40 والاختبار من 60 والمجموع من 100
   - المواد تُفلتر حسب صف الفصل المختار
   - Enter ينقل للحقل التالي
   ===================================================================== */
(function (global) {
  'use strict';

  const $ = UI.byId;
  const esc = UI.esc;
  const SCHEME = DB.GRADE_SCHEME;

  function refresh() {
    if (global.App && typeof App.refresh === 'function') App.refresh();
  }

  function subjectsForClass(classId) {
    const cls = DB.find('classes', classId);
    if (!cls) return [];
    return DB.where('subjects', function (s) {
      return s.schoolId === cls.schoolId && (s.levels || []).map(Number).indexOf(Number(cls.level)) !== -1;
    }).sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
  }

  /* ==================================================================
     أولاً: رصد الدرجات
     ================================================================== */
  const state = {
    classId: '',
    subjectId: '',
    term: '1',
    loaded: false,
    dirty: false,
    students: [],
    values: {} // studentId -> {work, exam}
  };

  function setSaveState(s, text) {
    const el = $('gradesSaveState');
    el.setAttribute('data-state', s);
    el.textContent = text || { idle: 'لا توجد تغييرات', dirty: 'تغييرات غير محفوظة', saved: 'تم الحفظ', error: 'توجد أخطاء في الدرجات' }[s];
  }

  function fillSubjects() {
    const classId = $('gradesClass').value;
    const list = subjectsForClass(classId).map(function (s) {
      const t = DB.find('teachers', s.teacherId);
      return { value: s.id, label: s.name + (t ? ' - ' + UI.shortName(t.fullName) : '') };
    });
    UI.fillSelect('gradesSubject', list, { placeholder: classId ? (list.length ? 'اختر المادة' : 'لا توجد مواد لهذا الصف') : 'اختر الفصل أولاً', value: state.subjectId });
  }

  function render() {
    const sid = Auth.schoolId();
    UI.fillSelect('gradesClass', Students.classOptions(sid), { placeholder: 'اختر الفصل', value: state.classId });
    fillSubjects();
    $('gradesTerm').value = state.term;
    UI.setText('gMaxWork', SCHEME.work);
    UI.setText('gMaxExam', SCHEME.exam);
    UI.setText('gMaxTotal', SCHEME.total);
    if (state.loaded) {
      if (!DB.find('classes', state.classId) || !DB.find('subjects', state.subjectId)) {
        state.loaded = false;
        state.dirty = false;
        UI.show('gradesWorkspace', false);
        UI.show('gradesEmpty', true);
      } else {
        renderTable();
      }
    }
  }

  function load() {
    const classId = $('gradesClass').value;
    const subjectId = $('gradesSubject').value;
    const term = $('gradesTerm').value;
    if (!classId) { UI.toast('warning', 'اختر الفصل أولاً'); return; }
    if (!subjectId) { UI.toast('warning', 'اختر المادة'); return; }
    const go = function () { doLoad(classId, subjectId, term); };
    if (state.dirty && (classId !== state.classId || subjectId !== state.subjectId || term !== state.term)) {
      UI.confirm({
        title: 'تغييرات غير محفوظة',
        message: 'لديك درجات لم تُحفظ. هل تريد تجاهلها وفتح كشف آخر؟',
        tone: 'warning', icon: 'alert', okText: 'تجاهل التغييرات'
      }).then(function (ok) {
        if (ok) go();
        else {
          $('gradesClass').value = state.classId;
          fillSubjects();
          $('gradesSubject').value = state.subjectId;
          $('gradesTerm').value = state.term;
        }
      });
      return;
    }
    go();
  }

  function doLoad(classId, subjectId, term) {
    const cls = DB.find('classes', classId);
    if (!cls) return;
    state.classId = classId;
    state.subjectId = subjectId;
    state.term = String(term);
    state.students = DB.Stats.activeStudents(cls.schoolId, classId).sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ar'); });
    const existing = DB.getGrades(classId, subjectId, term);
    state.values = {};
    state.students.forEach(function (s) {
      const g = existing.find(function (x) { return x.studentId === s.id; }) ||
        DB.all('grades').find(function (x) { return x.studentId === s.id && x.subjectId === subjectId && Number(x.term) === Number(term); });
      state.values[s.id] = { work: g && g.work !== null && g.work !== undefined ? g.work : '', exam: g && g.exam !== null && g.exam !== undefined ? g.exam : '' };
    });
    state.loaded = true;
    state.dirty = false;
    UI.show('gradesWorkspace', true);
    UI.show('gradesEmpty', false);
    setSaveState(existing.length ? 'saved' : 'idle', existing.length ? 'مرصود مسبقاً (' + existing.length + ' طالب)' : 'كشف جديد');
    renderTable();
  }

  function passScore() {
    const sub = DB.find('subjects', state.subjectId);
    return sub && sub.passScore ? Number(sub.passScore) : SCHEME.pass;
  }

  function rowTotal(v) {
    return DB.gradeTotal({ work: v.work, exam: v.exam });
  }

  function resultHtml(total) {
    if (total === null) return '<span class="muted">—</span>';
    return total >= passScore() ? UI.badge('ناجح', 'success') : UI.badge('راسب', 'danger');
  }

  function renderTable() {
    const body = $('gradesTableBody');
    if (!state.students.length) {
      body.innerHTML = UI.emptyRow(7, 'لا يوجد طلاب منتظمون في هذا الفصل');
      updateStats();
      return;
    }
    body.innerHTML = state.students.map(function (s, i) {
      const v = state.values[s.id];
      const total = rowTotal(v);
      return '<tr data-id="' + s.id + '">' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td>' + UI.cellUser(s.fullName, 'قيد ' + s.regNo, s.id) + '</td>' +
        '<td class="num"><input type="text" inputmode="decimal" class="form-control grade-input" data-field="work" data-max="' + SCHEME.work + '" value="' + esc(v.work) + '" aria-label="محصلة ' + esc(s.fullName) + '"></td>' +
        '<td class="num"><input type="text" inputmode="decimal" class="form-control grade-input" data-field="exam" data-max="' + SCHEME.exam + '" value="' + esc(v.exam) + '" aria-label="اختبار ' + esc(s.fullName) + '"></td>' +
        '<td class="num"><span class="grade-total' + (total !== null && total < passScore() ? ' fail' : '') + '">' + (total === null ? '—' : total) + '</span></td>' +
        '<td class="g-label">' + UI.gradeBadge(total) + '</td>' +
        '<td class="g-result">' + resultHtml(total) + '</td>' +
        '</tr>';
    }).join('');
    updateStats();
  }

  function parseScore(raw, max) {
    const s = DB.normalizeDigits(String(raw || '')).replace(',', '.').replace('٫', '.').trim();
    if (s === '') return { value: '', error: '' };
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return { value: s, error: 'رقم غير صالح' };
    const n = Number(s);
    if (n < 0 || n > max) return { value: n, error: 'يجب أن تكون بين 0 و ' + max };
    return { value: n, error: '' };
  }

  function onInput(input) {
    const tr = input.closest('tr');
    const id = tr.getAttribute('data-id');
    const field = input.getAttribute('data-field');
    const max = Number(input.getAttribute('data-max'));
    const parsed = parseScore(input.value, max);
    input.classList.toggle('is-invalid', !!parsed.error);
    input.title = parsed.error || '';
    state.values[id][field] = parsed.error ? input.value : parsed.value;
    const v = state.values[id];
    const valid = !UI.$$('.grade-input.is-invalid', tr).length;
    const total = valid ? rowTotal(v) : null;
    const totalEl = tr.querySelector('.grade-total');
    totalEl.textContent = total === null ? '—' : DB.round(total, 2);
    totalEl.classList.toggle('fail', total !== null && total < passScore());
    tr.querySelector('.g-label').innerHTML = UI.gradeBadge(total);
    tr.querySelector('.g-result').innerHTML = resultHtml(total);
    state.dirty = true;
    setSaveState('dirty');
    updateStats();
  }

  function updateStats() {
    const totals = [];
    let pass = 0;
    state.students.forEach(function (s) {
      const v = state.values[s.id];
      if (!v) return;
      const w = parseScore(v.work, SCHEME.work);
      const e = parseScore(v.exam, SCHEME.exam);
      if (w.error || e.error) return;
      const t = rowTotal({ work: w.value, exam: e.value });
      if (t === null) return;
      totals.push(t);
      if (t >= passScore()) pass += 1;
    });
    const avg = totals.length ? DB.round(totals.reduce(function (a, b) { return a + b; }, 0) / totals.length, 1) : null;
    UI.setText('gStatAvg', avg === null ? '—' : UI.fmtNum(avg));
    UI.setText('gStatMax', totals.length ? UI.fmtNum(Math.max.apply(null, totals)) : '—');
    UI.setText('gStatMin', totals.length ? UI.fmtNum(Math.min.apply(null, totals)) : '—');
    UI.setText('gStatPass', totals.length ? UI.fmtPct(DB.round(pass / totals.length * 100, 1)) : '—');
  }

  function save() {
    if (!state.loaded) return;
    const invalid = UI.$$('#gradesTableBody .grade-input.is-invalid');
    if (invalid.length) {
      setSaveState('error');
      UI.toast('error', 'توجد درجات غير صحيحة', 'صحّح ' + invalid.length + ' حقل قبل الحفظ');
      invalid[0].focus();
      return;
    }
    const cls = DB.find('classes', state.classId);
    const sub = DB.find('subjects', state.subjectId);
    if (!cls || !sub || !Auth.canManageSchool(cls.schoolId)) {
      UI.toast('error', 'غير مصرح');
      return;
    }
    const entries = state.students.map(function (s) {
      const v = state.values[s.id];
      return {
        studentId: s.id,
        work: v.work === '' ? null : Number(v.work),
        exam: v.exam === '' ? null : Number(v.exam)
      };
    });
    try {
      DB.saveGrades(cls.schoolId, cls.id, sub.id, state.term, entries);
      const filled = entries.filter(function (e) { return e.work !== null || e.exam !== null; }).length;
      DB.log('grades', 'الدرجات', 'رصد درجات ' + sub.name + ' - ' + cls.name + ' - الفصل ' + (state.term === '1' ? 'الأول' : 'الثاني') + ' (' + filled + ' طالب)', { schoolId: cls.schoolId });
      state.dirty = false;
      setSaveState('saved', 'تم الحفظ - ' + UI.fmtDateTime(new Date().toISOString()));
      UI.toast('success', 'تم حفظ الدرجات', sub.name + ' - ' + cls.name);
    } catch (err) {
      setSaveState('error', 'خطأ في الحفظ');
      UI.toast('error', 'تعذّر الحفظ', err.message);
    }
  }

  function bind() {
    $('gradesFilters').addEventListener('submit', function (e) {
      e.preventDefault();
      load();
    });
    $('gradesClass').addEventListener('change', function () {
      if (!state.dirty) state.subjectId = '';
      fillSubjects();
    });
    $('gradesSubject').addEventListener('change', function () {
      if (this.value) load();
    });
    $('gradesTerm').addEventListener('change', function () {
      if (state.loaded && $('gradesSubject').value) load();
    });
    const body = $('gradesTableBody');
    body.addEventListener('input', function (e) {
      if (e.target.classList.contains('grade-input')) onInput(e.target);
    });
    body.addEventListener('focusin', function (e) {
      if (e.target.classList.contains('grade-input')) e.target.select();
    });
    body.addEventListener('keydown', function (e) {
      if (!e.target.classList.contains('grade-input')) return;
      const inputs = UI.$$('#gradesTableBody .grade-input');
      const idx = inputs.indexOf(e.target);
      const field = e.target.getAttribute('data-field');
      if (e.key === 'Enter') {
        e.preventDefault();
        const next = inputs[idx + 1];
        if (next) next.focus();
        else save();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const same = inputs.filter(function (x) { return x.getAttribute('data-field') === field; });
        const pos = same.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
        if (same[pos]) same[pos].focus();
      }
    });
    $('saveGradesBtn').addEventListener('click', save);
  }

  global.Grades = {
    bind: bind,
    render: render,
    save: save,
    isDirty: function () { return state.loaded && state.dirty; },
    discard: function () { state.dirty = false; },
    subjectsForClass: subjectsForClass
  };

  /* ==================================================================
     ثانياً: المواد الدراسية
     ================================================================== */
  function levelsOfSchool(schoolId) {
    const school = DB.find('schools', schoolId);
    const used = {};
    DB.where('classes', { schoolId: schoolId }).forEach(function (c) { used[c.level] = true; });
    const stageLevels = DB.levelsForStage(school ? school.stage : 'أساسي');
    return stageLevels.filter(function (l) { return used[l.level]; }).concat(stageLevels.filter(function (l) { return !used[l.level]; }));
  }

  function renderSubjects() {
    const sid = Auth.schoolId();
    const list = DB.where('subjects', { schoolId: sid }).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
    UI.setText('subjectsCount', UI.fmtNum(list.length) + ' مادة');
    $('subjectsTableBody').innerHTML = list.map(function (s) {
      const t = DB.find('teachers', s.teacherId);
      return '<tr>' +
        '<td><span class="mono" dir="ltr">' + esc(s.code) + '</span></td>' +
        '<td><strong>' + esc(s.name) + '</strong></td>' +
        '<td>' + (s.levels || []).sort(function (a, b) { return a - b; }).map(function (l) {
          const info = DB.gradeLevelInfo(l);
          return UI.badge(info ? info.short : l, '');
        }).join(' ') + '</td>' +
        '<td class="num">' + UI.fmtNum(s.weeklyLessons) + '</td>' +
        '<td class="num">' + UI.fmtNum(s.maxScore || SCHEME.total) + '</td>' +
        '<td class="num">' + UI.fmtNum(s.passScore || SCHEME.pass) + '</td>' +
        '<td>' + (t ? esc(t.fullName) : '<span class="text-warning small">غير مسندة</span>') + '</td>' +
        '<td class="actions-col"><div class="cell-actions">' +
        UI.actionBtn('edit', 'edit', 'تعديل', 'primary', s.id) +
        UI.actionBtn('delete', 'trash', 'حذف', 'danger', s.id) +
        '</div></td></tr>';
    }).join('');
    UI.show('subjectsEmpty', list.length === 0);
  }

  function openSubjectForm(subject, schoolId) {
    const isEdit = !!subject;
    const s = subject || {};
    const sid = isEdit ? s.schoolId : (schoolId || Auth.schoolId());
    if (!sid || !Auth.canManageSchool(sid)) return;
    const school = DB.find('schools', sid);
    const levels = levelsOfSchool(sid);
    UI.openForm({
      title: isEdit ? 'تعديل مادة' : 'إضافة مادة دراسية',
      subtitle: school ? school.name : '',
      icon: 'book',
      saveText: isEdit ? 'حفظ' : 'إضافة المادة',
      fields: [
        {
          name: 'name', label: 'اسم المادة', required: true, value: s.name, list: DB.SUBJECT_CATALOG.map(function (x) { return x.name; }),
          placeholder: 'اختر أو اكتب اسم المادة',
          onChange: function (v, api) {
            if (isEdit) return;
            const cat = DB.SUBJECT_CATALOG.find(function (x) { return x.name === v; });
            if (cat) {
              if (!api.get('code')) api.set('code', cat.code);
              api.set('weeklyLessons', cat.weekly);
            }
          },
          validate: function (v) {
            const dup = DB.all('subjects').find(function (x) { return x.schoolId === sid && x.id !== s.id && DB.normalizeText(x.name) === DB.normalizeText(v); });
            return dup ? 'المادة موجودة مسبقاً' : '';
          }
        },
        {
          name: 'code', label: 'رمز المادة', required: true, dir: 'ltr', maxlength: 10, value: s.code,
          pattern: /^[A-Za-z0-9-]+$/, patternMessage: 'حروف إنجليزية وأرقام فقط',
          validate: function (v) {
            const dup = DB.all('subjects').find(function (x) { return x.schoolId === sid && x.id !== s.id && String(x.code).toUpperCase() === String(v).toUpperCase(); });
            return dup ? 'الرمز مستخدم لمادة أخرى: ' + dup.name : '';
          }
        },
        {
          name: 'levels', label: 'الصفوف التي تُدرَّس فيها', type: 'checkboxes', required: true, span: 2,
          options: levels.map(function (l) { return { value: l.level, label: l.short }; }),
          value: (s.levels || []).map(String)
        },
        { name: 'weeklyLessons', label: 'الحصص الأسبوعية', type: 'number', required: true, min: 1, max: 12, value: s.weeklyLessons || 3 },
        { name: 'maxScore', label: 'الدرجة العظمى', type: 'number', readonly: true, value: SCHEME.total, hint: 'المحصلة ' + SCHEME.work + ' + الاختبار ' + SCHEME.exam },
        { name: 'passScore', label: 'درجة النجاح', type: 'number', required: true, min: 30, max: 70, value: s.passScore || SCHEME.pass },
        { name: 'teacherId', label: 'المعلم المسند', type: 'select', placeholder: 'غير مسندة', options: Classes.teacherOptions(sid), value: s.teacherId || '' }
      ],
      onSubmit: function (v) {
        const payload = {
          name: v.name,
          code: String(v.code).toUpperCase(),
          levels: v.levels.map(Number).sort(function (a, b) { return a - b; }),
          weeklyLessons: v.weeklyLessons,
          maxScore: SCHEME.total,
          passScore: v.passScore,
          teacherId: v.teacherId || null
        };
        let saved;
        if (isEdit) {
          saved = DB.update('subjects', s.id, payload);
          DB.log('update', 'المواد', 'تعديل مادة: ' + saved.name, { schoolId: sid });
        } else {
          payload.schoolId = sid;
          saved = DB.insert('subjects', payload);
          DB.log('create', 'المواد', 'إضافة مادة: ' + saved.name, { schoolId: sid });
        }
        UI.toast('success', isEdit ? 'تم حفظ المادة' : 'تمت إضافة المادة', saved.name);
        refresh();
        return true;
      }
    });
  }

  function removeSubject(id) {
    const s = DB.find('subjects', id);
    if (!s || !Auth.canManageSchool(s.schoolId)) return;
    const n = DB.count('grades', { subjectId: id });
    UI.confirm({
      title: 'حذف المادة',
      html: 'سيتم حذف مادة <b>' + esc(s.name) + '</b>' + (n ? ' مع ' + n + ' درجة مرصودة' : '') + ' نهائياً.',
      okText: 'حذف',
      requireText: n ? 'حذف' : undefined
    }).then(function (ok) {
      if (!ok) return;
      DB.deleteSubject(id);
      DB.log('delete', 'المواد', 'حذف مادة: ' + s.name, { schoolId: s.schoolId });
      UI.toast('success', 'تم حذف المادة', s.name);
      refresh();
    });
  }

  function bindSubjects() {
    $('addSubjectBtn').addEventListener('click', function () { openSubjectForm(null); });
    $('subjectsTableBody').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const a = btn.getAttribute('data-action');
      if (a === 'edit') openSubjectForm(DB.find('subjects', id));
      else if (a === 'delete') removeSubject(id);
    });
  }

  global.Subjects = {
    bind: bindSubjects,
    render: renderSubjects,
    openForm: openSubjectForm,
    remove: removeSubject
  };
})(window);
