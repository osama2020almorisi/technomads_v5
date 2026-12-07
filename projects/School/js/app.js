/* =====================================================================
   js/app.js
   نقطة تشغيل التطبيق:
   - التوجيه بين الصفحات (Hash Router) مع حماية التعديلات غير المحفوظة
   - لوحة الموجه + التنبيهات الذكية + التقارير العامة + سجل العمليات
   - لوحة المدرسة + كشوفات المدرسة + النسخ الاحتياطي
   - الملف الشخصي + الإعدادات + الإشعارات
   - تسجيل الدخول، حالة الاتصال، تثبيت التطبيق (PWA)، Service Worker
   ===================================================================== */
(function (global) {
  'use strict';

  const $ = UI.byId;
  const esc = UI.esc;

  /* ==================================================================
     01. أدوات مساعدة
     ================================================================== */
  function activeSchools() {
    return DB.where('schools', { status: 'active' });
  }

  function sortedSchools() {
    return DB.all('schools').slice().sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
  }

  // عدّاد الغياب لكل طالب في مدرسة منذ تاريخ معين (تمريرة واحدة على السجلات)
  function absenceCounts(schoolId, from) {
    const map = {};
    DB.all('attendance').forEach(function (doc) {
      if (schoolId && doc.schoolId !== schoolId) return;
      if (from && doc.date < from) return;
      const recs = doc.records || {};
      Object.keys(recs).forEach(function (sid) {
        if (recs[sid] === 'absent') map[sid] = (map[sid] || 0) + 1;
      });
    });
    return map;
  }

  function chronicAbsentees(schoolId, threshold) {
    const counts = absenceCounts(schoolId, DB.daysAgoISO(30));
    return DB.Stats.activeStudents(schoolId).filter(function (s) {
      return (counts[s.id] || 0) >= (threshold || 3);
    }).map(function (s) {
      return { student: s, absences: counts[s.id] };
    }).sort(function (a, b) { return b.absences - a.absences; });
  }

  // اتجاه الحضور ضمن فترة محددة
  function trendBetween(schoolIds, from, to, limit) {
    const byDate = {};
    DB.all('attendance').forEach(function (doc) {
      if (schoolIds && schoolIds.indexOf(doc.schoolId) === -1) return;
      if (from && doc.date < from) return;
      if (to && doc.date > to) return;
      const b = byDate[doc.date] || (byDate[doc.date] = { ok: 0, total: 0 });
      const recs = doc.records || {};
      Object.keys(recs).forEach(function (k) {
        b.total += 1;
        if (recs[k] === 'present' || recs[k] === 'late') b.ok += 1;
      });
    });
    return Object.keys(byDate).sort().slice(-(limit || 30)).map(function (d) {
      return { date: d, rate: byDate[d].total ? DB.round(byDate[d].ok / byDate[d].total * 100, 1) : 0 };
    });
  }

  // عدد الأيام الدراسية منذ آخر تسجيل حضور
  function schoolDaysSince(dateISO) {
    if (!dateISO) return Infinity;
    return DB.Stats.schoolDaysBetween(dateISO, DB.todayISO());
  }

  function alertHTML(a) {
    return '<li class="alert-item" data-tone="' + a.tone + '">' +
      '<span class="alert-item-icon">' + UI.icon(a.icon || 'alert') + '</span>' +
      '<div class="alert-item-body"><strong class="alert-item-title">' + esc(a.title) + '</strong>' +
      '<p class="alert-item-text">' + esc(a.text) + '</p>' +
      (a.action ? '<button type="button" class="link-btn" data-goto="' + a.action.page + '"' +
        (a.action.param ? ' data-param="' + esc(a.action.param) + '"' : '') + '>' + esc(a.action.label) + '</button>' : '') +
      '</div></li>';
  }

  function renderAlerts(listId, countId, alerts) {
    const order = { danger: 0, warning: 1, info: 2 };
    alerts.sort(function (a, b) { return order[a.tone] - order[b.tone]; });
    UI.setText(countId, UI.fmtNum(alerts.length));
    $(listId).innerHTML = alerts.length
      ? alerts.map(alertHTML).join('')
      : '<li class="alert-empty">' + UI.icon('check-circle', 'icon-lg') + '<span>لا توجد تنبيهات. كل المؤشرات ضمن الحدود الطبيعية.</span></li>';
  }

  function activityHTML(entry) {
    return '<li class="activity-item" data-action="' + esc(entry.action) + '">' +
      '<span class="activity-dot"></span>' +
      '<div class="activity-body"><p class="activity-text"><b>' + esc(UI.shortName(entry.userName)) + '</b> ' + esc(entry.details) + '</p>' +
      '<span class="activity-time" title="' + esc(UI.fmtDateTime(entry.at)) + '">' + esc(UI.relativeTime(entry.at)) + ' - ' + esc(entry.module) + '</span></div></li>';
  }

  /* ==================================================================
     02. التنبيهات الذكية
     ================================================================== */
  function schoolAlerts(school, detailed) {
    const alerts = [];
    const sid = school.id;
    const name = school.name;
    const go = function (page, param, label) {
      return { page: page, param: param, label: label };
    };
    const supervisor = Auth.isSupervisor();
    const detailsAction = supervisor ? go('school-details', sid, 'عرض المدرسة') : null;

    if (school.status !== 'active') {
      if (supervisor) alerts.push({ tone: 'info', icon: 'lock', title: 'مدرسة موقوفة', text: name + ' موقوفة حالياً ولا يمكن لمديرها الدخول.', action: detailsAction });
      return alerts;
    }

    const principal = DB.principalOfSchool(sid);
    if (supervisor && !principal) {
      alerts.push({ tone: 'danger', icon: 'user-tie', title: 'مدرسة بدون مدير', text: name + ' لا يوجد لها حساب مدير مرتبط.', action: go('principals', null, 'حسابات المديرين') });
    } else if (supervisor && principal.status !== 'active') {
      alerts.push({ tone: 'warning', icon: 'lock', title: 'حساب مدير معطّل', text: 'حساب ' + principal.fullName + ' (' + name + ') معطّل.', action: go('principals', null, 'حسابات المديرين') });
    }

    const att = DB.Stats.recentAttendance({ schoolId: sid });
    if (att.rate !== null && att.rate < 85) {
      alerts.push({
        tone: att.rate < 75 ? 'danger' : 'warning', icon: 'trend-down',
        title: 'انخفاض نسبة الحضور', text: (supervisor ? name + ': ' : '') + 'نسبة الحضور ' + UI.fmtPct(att.rate) + ' (' + att.scope + ') أقل من الحد المطلوب 85%.',
        action: supervisor ? detailsAction : go('school-reports', null, 'تقرير الغياب')
      });
    }

    const last = DB.Stats.lastAttendanceDate(sid);
    const since = schoolDaysSince(last);
    if (since >= 3) {
      alerts.push({
        tone: 'warning', icon: 'calendar',
        title: 'تأخر في تسجيل الحضور',
        text: (supervisor ? name + ': ' : '') + (last ? 'آخر تسجيل حضور بتاريخ ' + UI.fmtDate(last) + ' (منذ ' + since + ' أيام دراسية).' : 'لم يُسجَّل أي حضور بعد.'),
        action: supervisor ? detailsAction : go('attendance', null, 'تسجيل الحضور')
      });
    }

    if (!supervisor || detailed) {
      const today = DB.todayISO();
      if (!DB.isWeekend(today)) {
        const classes = DB.where('classes', { schoolId: sid });
        const missing = classes.filter(function (c) { return !DB.getAttendance(c.id, today) && DB.Stats.activeStudents(sid, c.id).length; });
        if (missing.length && classes.length && since < 3) {
          alerts.push({
            tone: 'info', icon: 'calendar-check', title: 'حضور اليوم غير مكتمل',
            text: 'لم يُسجَّل حضور اليوم لـ ' + missing.length + ' من ' + classes.length + ' فصل: ' + missing.slice(0, 3).map(function (c) { return c.name; }).join('، ') + (missing.length > 3 ? '...' : ''),
            action: go('attendance', null, 'تسجيل الحضور')
          });
        }
      }
    }

    const grades = DB.Stats.grades({ schoolId: sid });
    if (grades.passRate !== null && grades.passRate < 70) {
      alerts.push({
        tone: grades.passRate < 55 ? 'danger' : 'warning', icon: 'award',
        title: 'انخفاض نسبة النجاح', text: (supervisor ? name + ': ' : '') + 'نسبة النجاح ' + UI.fmtPct(grades.passRate) + ' بمتوسط ' + UI.fmtNum(grades.avg) + '.',
        action: supervisor ? detailsAction : go('school-reports', null, 'كشف الدرجات')
      });
    }

    const over = DB.where('classes', { schoolId: sid }).filter(function (c) {
      return DB.Stats.activeStudents(sid, c.id).length > c.capacity;
    });
    if (over.length) {
      alerts.push({
        tone: 'warning', icon: 'layers', title: 'فصول تتجاوز السعة',
        text: (supervisor ? name + ': ' : '') + over.map(function (c) { return c.name; }).join('، ') + '.',
        action: supervisor ? detailsAction : go('classes', null, 'إدارة الفصول')
      });
    }

    const unassigned = DB.where('subjects', function (s) { return s.schoolId === sid && !s.teacherId; });
    if (unassigned.length) {
      alerts.push({
        tone: 'info', icon: 'book', title: 'مواد بدون معلم',
        text: (supervisor ? name + ': ' : '') + unassigned.map(function (s) { return s.name; }).join('، ') + ' غير مسندة لأي معلم.',
        action: supervisor ? detailsAction : go('classes', null, 'إسناد المواد')
      });
    }

    if (!supervisor || detailed) {
      const ungraded = DB.where('subjects', { schoolId: sid }).filter(function (s) {
        return !DB.count('grades', function (g) { return g.subjectId === s.id && Number(g.term) === 1; });
      });
      if (ungraded.length) {
        alerts.push({
          tone: 'info', icon: 'award', title: 'مواد لم تُرصد درجاتها',
          text: 'الفصل الأول: ' + ungraded.map(function (s) { return s.name; }).join('، ') + '.',
          action: go('grades', null, 'رصد الدرجات')
        });
      }
    }

    const chronic = chronicAbsentees(sid, 3);
    if (chronic.length) {
      alerts.push({
        tone: chronic.length >= 5 ? 'danger' : 'warning', icon: 'student',
        title: 'غياب متكرر', text: (supervisor ? name + ': ' : '') + chronic.length + ' طالب تغيب 3 أيام أو أكثر خلال 30 يوماً' +
          (!supervisor ? ' (' + chronic.slice(0, 3).map(function (c) { return UI.shortName(c.student.fullName) + ' ' + c.absences; }).join('، ') + ')' : '') + '.',
        action: supervisor ? detailsAction : go('school-reports', null, 'تقرير الغياب')
      });
    }

    const meta = DB.meta || {};
    const lastBackup = meta.lastBackups ? meta.lastBackups[sid] : null;
    const backupAge = lastBackup ? (Date.now() - new Date(lastBackup).getTime()) / 86400000 : Infinity;
    if (backupAge > 7) {
      alerts.push({
        tone: 'info', icon: 'database', title: 'لا توجد نسخة احتياطية حديثة',
        text: (supervisor ? name + ': ' : '') + (lastBackup ? 'آخر نسخة منذ ' + Math.floor(backupAge) + ' يوماً.' : 'لم تؤخذ أي نسخة احتياطية بعد.'),
        action: supervisor ? null : go('backup', null, 'أخذ نسخة الآن')
      });
    }
    return alerts;
  }

  function globalAlerts() {
    const alerts = [];
    const st = DB.storageInfo();
    if (st.percent >= 80) {
      alerts.push({ tone: 'danger', icon: 'database', title: 'مساحة التخزين ممتلئة تقريباً', text: 'تم استخدام ' + UI.fmtPct(st.percent) + ' من مساحة التخزين المحلية. صدّر نسخة احتياطية وامسح السجلات القديمة.', action: { page: 'settings', label: 'الإعدادات' } });
    }
    return alerts;
  }

  /* ==================================================================
     03. لوحة الموجه
     ================================================================== */
  const AdminDashboard = {
    render: function () {
      const user = Auth.current();
      UI.setText('welcomeName', UI.shortName(user.fullName));
      const schools = DB.all('schools');
      const ids = schools.map(function (s) { return s.id; });
      const students = DB.Stats.activeStudents();
      const males = students.filter(function (s) { return s.gender === 'male'; }).length;
      const teachers = DB.all('teachers');
      const staff = DB.all('staff');
      const att = DB.Stats.recentAttendance({ schoolIds: ids });
      const grades = DB.Stats.grades({});

      UI.setText('statSchools', UI.fmtNum(schools.length));
      UI.setText('statSchoolsMeta', activeSchools().length + ' تعمل - ' + (schools.length - activeSchools().length) + ' موقوفة');
      UI.setText('statStudents', UI.fmtNum(students.length));
      UI.setText('statStudentsMeta', 'بنين ' + UI.fmtNum(males) + ' - بنات ' + UI.fmtNum(students.length - males));
      UI.setText('statTeachers', UI.fmtNum(teachers.length));
      UI.setText('statTeachersMeta', 'على رأس العمل ' + teachers.filter(function (t) { return t.status === 'active'; }).length);
      UI.setText('statStaff', UI.fmtNum(staff.length));
      UI.setText('statStaffMeta', 'وكلاء ' + staff.filter(function (s) { return /وكيل/.test(s.jobTitle); }).length + ' - أمن ' + staff.filter(function (s) { return /أمن/.test(s.jobTitle); }).length);
      UI.setText('statAttendanceRate', UI.fmtPct(att.rate));
      UI.setText('statAttendanceMeta', att.scope || 'لا توجد سجلات');
      UI.setText('statAvgGrade', grades.avg === null ? '—' : UI.fmtNum(grades.avg));
      UI.setText('statAvgGradeMeta', 'نسبة النجاح ' + UI.fmtPct(grades.passRate));

      this.renderCharts();

      // التنبيهات الذكية
      let alerts = globalAlerts();
      sortedSchools().forEach(function (s) { alerts = alerts.concat(schoolAlerts(s, false)); });
      renderAlerts('smartAlerts', 'smartAlertsCount', alerts);

      // ملخص المدارس
      $('schoolsSummaryBody').innerHTML = sortedSchools().map(function (s) {
        const sum = DB.Stats.schoolSummary(s.id);
        return '<tr class="' + (s.status !== 'active' ? 'is-disabled' : '') + '">' +
          '<td><a class="cell-link" data-goto="school-details" data-param="' + s.id + '">' + esc(s.name) + '</a></td>' +
          '<td>' + UI.typeBadge(s.type) + '</td>' +
          '<td>' + esc(s.district) + '</td>' +
          '<td class="num">' + UI.fmtNum(sum.students) + '</td>' +
          '<td class="num">' + UI.fmtNum(sum.teachers) + '</td>' +
          '<td>' + UI.miniProgress(sum.attendanceRate) + '</td>' +
          '<td class="num">' + (sum.avgGrade === null ? '—' : UI.fmtNum(sum.avgGrade)) + '</td></tr>';
      }).join('') || UI.emptyRow(7, 'لا توجد مدارس');

      // آخر العمليات
      const recent = DB.all('audit').slice(0, 8);
      $('recentActivity').innerHTML = recent.length ? recent.map(activityHTML).join('') : '<li class="alert-empty">لا توجد عمليات بعد.</li>';
    },

    renderCharts: function () {
      const schools = sortedSchools();
      const short = function (n) { return n.replace(/^مدرسة\s+/, '').replace(/\s+(للبنين|للبنات|الأساسية|الثانوية)/g, ''); };
      UI.charts.bar('chartStudentsBySchool', {
        labels: schools.map(function (s) { return short(s.name); }),
        series: [
          { name: 'بنين', color: 'var(--chart-1)', values: schools.map(function (s) { return DB.Stats.activeStudents(s.id).filter(function (x) { return x.gender === 'male'; }).length; }) },
          { name: 'بنات', color: 'var(--chart-3)', values: schools.map(function (s) { return DB.Stats.activeStudents(s.id).filter(function (x) { return x.gender === 'female'; }).length; }) }
        ],
        emptyText: 'لا توجد بيانات طلاب'
      });
      const students = DB.Stats.activeStudents();
      const males = students.filter(function (s) { return s.gender === 'male'; }).length;
      UI.charts.donut('chartGender', {
        items: [
          { label: 'بنين', value: males, color: 'var(--chart-1)' },
          { label: 'بنات', value: students.length - males, color: 'var(--chart-3)' }
        ],
        centerValue: UI.fmtNum(students.length),
        centerLabel: 'طالب'
      });
      const trend = DB.Stats.attendanceTrend({}, 14);
      UI.charts.line('chartAttendanceTrend', {
        labels: trend.map(function (t) { return UI.fmtDate(t.date, 'day'); }),
        values: trend.map(function (t) { return t.rate; }),
        tooltips: trend.map(function (t) { return UI.fmtDate(t.date) + ': ' + UI.fmtPct(t.rate); }),
        min: 50, max: 100, suffix: '%', threshold: 85,
        emptyText: 'لا توجد سجلات حضور كافية'
      });
    }
  };

  /* ==================================================================
     04. لوحة المدرسة
     ================================================================== */
  const SchoolDashboard = {
    render: function () {
      const user = Auth.current();
      const school = Auth.school();
      if (!school) return;
      const sid = school.id;
      const sum = DB.Stats.schoolSummary(sid);
      UI.setText('schoolWelcomeName', UI.shortName(user.fullName));
      UI.setText('schoolDashName', school.name + ' - ' + school.district);

      UI.setText('sStatStudents', UI.fmtNum(sum.students));
      UI.setText('sStatStudentsMeta', school.type === 'مختلط' ? 'بنين ' + sum.males + ' - بنات ' + sum.females : 'إجمالي المسجلين ' + sum.allStudents);
      UI.setText('sStatTeachers', UI.fmtNum(sum.teachers));
      UI.setText('sStatTeachersMeta', 'على رأس العمل ' + sum.activeTeachers);
      UI.setText('sStatStaff', UI.fmtNum(sum.staff));
      const wakeel = DB.where('staff', function (s) { return s.schoolId === sid && /وكيل/.test(s.jobTitle); }).length;
      UI.setText('sStatStaffMeta', 'وكلاء ' + wakeel);
      const classes = DB.where('classes', { schoolId: sid });
      const capacity = classes.reduce(function (a, c) { return a + Number(c.capacity || 0); }, 0);
      UI.setText('sStatClasses', UI.fmtNum(classes.length));
      UI.setText('sStatClassesMeta', 'السعة ' + UI.fmtNum(capacity) + ' - ' + sum.subjects + ' مادة');

      const today = DB.todayISO();
      const todayAtt = DB.Stats.attendance({ schoolId: sid, from: today, to: today });
      const recordedClasses = classes.filter(function (c) { return DB.getAttendance(c.id, today); }).length;
      if (todayAtt.total) {
        UI.setText('sStatToday', UI.fmtPct(todayAtt.rate));
        UI.setText('sStatTodayMeta', 'غياب ' + todayAtt.absent + ' - ' + recordedClasses + ' من ' + classes.length + ' فصل');
      } else {
        UI.setText('sStatToday', '—');
        UI.setText('sStatTodayMeta', DB.isWeekend(today) ? 'عطلة أسبوعية' : 'لم يُسجَّل بعد');
      }
      UI.setText('sStatAvg', sum.avgGrade === null ? '—' : UI.fmtNum(sum.avgGrade));

      this.renderCharts();

      const top = DB.Stats.topStudents(sid, 5);
      $('topStudents').innerHTML = top.length ? top.map(function (t, i) {
        const c = DB.find('classes', t.student.classId);
        return '<li class="rank-item"><span class="rank-num">' + (i + 1) + '</span>' +
          '<div class="rank-body"><strong>' + esc(t.student.fullName) + '</strong><small>' + esc(c ? c.name : '') + '</small></div>' +
          '<span class="rank-score">' + UI.fmtNum(t.avg) + '</span></li>';
      }).join('') : '<li class="alert-empty">لم تُرصد درجات بعد.</li>';

      renderAlerts('schoolAlerts', 'schoolAlertsCount', globalAlerts().concat(schoolAlerts(school, true)));
    },

    renderCharts: function () {
      const sid = Auth.schoolId();
      if (!sid) return;
      const trend = DB.Stats.attendanceTrend({ schoolId: sid }, 14);
      UI.charts.line('chartSchoolAttendance', {
        labels: trend.map(function (t) { return UI.fmtDate(t.date, 'day'); }),
        values: trend.map(function (t) { return t.rate; }),
        tooltips: trend.map(function (t) { return UI.fmtWeekday(t.date) + ' ' + UI.fmtDate(t.date) + ': ' + UI.fmtPct(t.rate); }),
        min: 50, max: 100, suffix: '%', threshold: 85,
        emptyText: 'لا توجد سجلات حضور'
      });
      const classes = Students.sortClasses(DB.where('classes', { schoolId: sid }));
      UI.charts.bar('chartClassDistribution', {
        labels: classes.map(function (c) { return c.name.replace(' الأساسي', '').replace(' الثانوي', ' ث'); }),
        values: classes.map(function (c) { return DB.Stats.activeStudents(sid, c.id).length; }),
        tooltips: classes.map(function (c) { return c.name + ': ' + DB.Stats.activeStudents(sid, c.id).length + ' / ' + c.capacity; }),
        color: 'var(--chart-2)'
      });
    }
  };

  /* ==================================================================
     05. التقارير العامة (الموجه)
     ================================================================== */
  const Reports = {
    initialized: false,

    init: function () {
      $('reportFrom').value = DB.daysAgoISO(30);
      $('reportTo').value = DB.todayISO();
      $('reportFrom').max = DB.todayISO();
      $('reportTo').max = DB.todayISO();
      this.initialized = true;
    },

    fillFilters: function () {
      UI.fillSelect('reportDistrict', Schools.districtsInUse(), { placeholder: 'كل المديريات' });
      const d = $('reportDistrict').value;
      UI.fillSelect('reportSchool', sortedSchools().filter(function (s) { return !d || s.district === d; }).map(function (s) {
        return { value: s.id, label: s.name };
      }), { placeholder: 'كل المدارس' });
    },

    selectedSchools: function () {
      const d = $('reportDistrict').value;
      const id = $('reportSchool').value;
      return sortedSchools().filter(function (s) {
        if (d && s.district !== d) return false;
        if (id && s.id !== id) return false;
        return true;
      });
    },

    render: function () {
      if (!this.initialized) this.init();
      this.fillFilters();
      this.generate();
    },

    generate: function () {
      const type = $('reportType').value;
      let from = $('reportFrom').value;
      let to = $('reportTo').value;
      if (from && to && from > to) {
        const t = from; from = to; to = t;
        $('reportFrom').value = from;
        $('reportTo').value = to;
      }
      const schools = this.selectedSchools();
      const ids = schools.map(function (s) { return s.id; });
      const students = DB.all('students').filter(function (s) { return ids.indexOf(s.schoolId) !== -1; });
      const att = DB.Stats.attendance({ schoolIds: ids, from: from, to: to });
      const grades = DB.Stats.grades({ schoolIds: ids });
      UI.setText('rsSchools', UI.fmtNum(schools.length));
      UI.setText('rsStudents', UI.fmtNum(students.filter(function (s) { return s.status === 'active'; }).length));
      UI.setText('rsAttendance', UI.fmtPct(att.rate));
      UI.setText('rsPassRate', UI.fmtPct(grades.passRate));

      const meta = [];
      const d = $('reportDistrict').value;
      meta.push(d ? 'مديرية ' + d : 'كل المديريات');
      meta.push(schools.length === 1 ? schools[0].name : schools.length + ' مدرسة');
      if (type === 'attendance') meta.push('من ' + UI.fmtDate(from) + ' إلى ' + UI.fmtDate(to));
      UI.setText('reportOutputMeta', meta.join(' - '));
      UI.setText('reportPrintDate', UI.fmtDate(new Date()));

      const builder = this.builders[type] || this.builders.summary;
      const out = builder.call(this, schools, { from: from, to: to });
      UI.setText('reportOutputTitle', out.title);
      UI.setText('reportChartTitle1', out.chart1Title);
      UI.setText('reportChartTitle2', out.chart2Title);
      $('reportOutputHead').innerHTML = '<tr>' + out.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>';
      $('reportOutputBody').innerHTML = out.rows.map(function (r) {
        return '<tr>' + r.map(function (c) { return '<td>' + (c && c.html ? c.html : esc(c === null || c === undefined ? '—' : c)) + '</td>'; }).join('') + '</tr>';
      }).join('');
      $('reportOutputFoot').innerHTML = out.foot ? '<tr>' + out.foot.map(function (c) { return '<th>' + esc(c === null || c === undefined ? '' : c) + '</th>'; }).join('') + '</tr>' : '';
      UI.show('reportEmpty', out.rows.length === 0);
      UI.show($('reportOutputTable').closest('.table-wrap'), out.rows.length > 0);
      this.lastOutput = out;
      this.renderCharts();
    },

    renderCharts: function () {
      const out = this.lastOutput;
      if (!out) return;
      if (out.chart1) out.chart1();
      if (out.chart2) out.chart2();
    },

    builders: {
      summary: function (schools) {
        const sums = schools.map(function (s) { return { s: s, sum: DB.Stats.schoolSummary(s.id) }; });
        const tot = { st: 0, t: 0, sf: 0 };
        sums.forEach(function (x) { tot.st += x.sum.students; tot.t += x.sum.teachers; tot.sf += x.sum.staff; });
        const ids = schools.map(function (s) { return s.id; });
        return {
          title: 'ملخص عام للمدارس',
          head: ['المدرسة', 'الرمز', 'المديرية', 'النوع', 'الطلاب', 'المعلمون', 'الموظفون', 'الفصول', 'نسبة الحضور', 'متوسط الدرجات', 'نسبة النجاح'],
          rows: sums.map(function (x) {
            return [x.s.name, x.s.code, x.s.district, x.s.type, x.sum.students, x.sum.teachers, x.sum.staff, x.sum.classes,
              UI.fmtPct(x.sum.attendanceRate), x.sum.avgGrade === null ? '—' : x.sum.avgGrade, UI.fmtPct(x.sum.passRate)];
          }),
          foot: ['الإجمالي', '', '', '', tot.st, tot.t, tot.sf, '', UI.fmtPct(DB.Stats.recentAttendance({ schoolIds: ids }).rate), DB.Stats.grades({ schoolIds: ids }).avg, UI.fmtPct(DB.Stats.grades({ schoolIds: ids }).passRate)],
          chart1Title: 'عدد الطلاب حسب المدرسة',
          chart2Title: 'نسبة الحضور حسب المدرسة',
          chart1: function () {
            UI.charts.bar('reportChart1', { labels: sums.map(function (x) { return x.s.code; }), values: sums.map(function (x) { return x.sum.students; }), tooltips: sums.map(function (x) { return x.s.name + ': ' + x.sum.students; }) });
          },
          chart2: function () {
            UI.charts.hbar('reportChart2', {
              labels: sums.map(function (x) { return x.s.name; }), values: sums.map(function (x) { return x.sum.attendanceRate || 0; }), max: 100, suffix: '%',
              colorFn: function (v) { return v >= 90 ? 'var(--chart-1)' : v >= 85 ? 'var(--chart-2)' : 'var(--chart-6)'; }
            });
          }
        };
      },

      students: function (schools) {
        const rows = [];
        const byLevel = {};
        const status = { active: 0, transferred: 0, withdrawn: 0 };
        let tm = 0, tf = 0, tt = 0;
        schools.forEach(function (s) {
          const classes = DB.where('classes', { schoolId: s.id });
          const levels = {};
          classes.forEach(function (c) { (levels[c.level] = levels[c.level] || []).push(c); });
          Object.keys(levels).map(Number).sort(function (a, b) { return a - b; }).forEach(function (lv) {
            const clsIds = levels[lv].map(function (c) { return c.id; });
            const st = DB.all('students').filter(function (x) { return clsIds.indexOf(x.classId) !== -1; });
            const act = st.filter(function (x) { return x.status === 'active'; });
            const m = act.filter(function (x) { return x.gender === 'male'; }).length;
            st.forEach(function (x) { status[x.status] = (status[x.status] || 0) + 1; });
            const info = DB.gradeLevelInfo(lv);
            byLevel[info ? info.short : lv] = (byLevel[info ? info.short : lv] || 0) + act.length;
            tm += m; tf += act.length - m; tt += act.length;
            rows.push([s.name, info ? info.name : lv, levels[lv].length, m, act.length - m, act.length, st.length - act.length]);
          });
        });
        const levelKeys = Object.keys(byLevel);
        return {
          title: 'إحصائية الطلاب حسب الصفوف',
          head: ['المدرسة', 'الصف', 'عدد الشعب', 'ذكور', 'إناث', 'المنتظمون', 'منقول / منسحب'],
          rows: rows,
          foot: ['الإجمالي', '', '', tm, tf, tt, status.transferred + status.withdrawn],
          chart1Title: 'الطلاب حسب الصف',
          chart2Title: 'حالة القيد',
          chart1: function () { UI.charts.bar('reportChart1', { labels: levelKeys, values: levelKeys.map(function (k) { return byLevel[k]; }), color: 'var(--chart-2)' }); },
          chart2: function () {
            UI.charts.donut('reportChart2', {
              items: [
                { label: 'منتظم', value: status.active, color: 'var(--chart-1)' },
                { label: 'منقول', value: status.transferred, color: 'var(--chart-4)' },
                { label: 'منسحب', value: status.withdrawn, color: 'var(--chart-6)' }
              ],
              centerValue: UI.fmtNum(status.active + status.transferred + status.withdrawn), centerLabel: 'طالب'
            });
          }
        };
      },

      teachers: function (schools) {
        const quals = {};
        const rows = schools.map(function (s) {
          const t = DB.where('teachers', { schoolId: s.id });
          const st = DB.where('staff', { schoolId: s.id });
          t.forEach(function (x) { quals[x.qualification] = (quals[x.qualification] || 0) + 1; });
          const lessons = t.length ? DB.round(t.reduce(function (a, x) { return a + Number(x.weeklyLessons || 0); }, 0) / t.length, 1) : null;
          const higher = t.filter(function (x) { return ['بكالوريوس', 'ماجستير', 'دكتوراه'].indexOf(x.qualification) !== -1; }).length;
          const students = DB.Stats.activeStudents(s.id).length;
          return {
            s: s, t: t.length, st: st.length,
            row: [s.name, t.length, t.filter(function (x) { return x.status === 'active'; }).length, t.filter(function (x) { return x.status === 'leave'; }).length,
              t.filter(function (x) { return x.status === 'transferred'; }).length, higher, lessons === null ? '—' : lessons, st.length,
              t.length ? DB.round(students / t.length, 1) : '—']
          };
        });
        const palette = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];
        return {
          title: 'إحصائية المعلمين والموظفين',
          head: ['المدرسة', 'المعلمون', 'على رأس العمل', 'إجازة', 'منقول', 'بكالوريوس فأعلى', 'متوسط النصاب', 'الموظفون', 'طالب لكل معلم'],
          rows: rows.map(function (r) { return r.row; }),
          foot: ['الإجمالي', rows.reduce(function (a, r) { return a + r.t; }, 0), '', '', '', '', '', rows.reduce(function (a, r) { return a + r.st; }, 0), ''],
          chart1Title: 'المعلمون والموظفون حسب المدرسة',
          chart2Title: 'المؤهلات العلمية للمعلمين',
          chart1: function () {
            UI.charts.bar('reportChart1', {
              labels: rows.map(function (r) { return r.s.code; }),
              series: [
                { name: 'معلمون', values: rows.map(function (r) { return r.t; }), color: 'var(--chart-1)' },
                { name: 'موظفون', values: rows.map(function (r) { return r.st; }), color: 'var(--chart-4)' }
              ]
            });
          },
          chart2: function () {
            const keys = Object.keys(quals);
            UI.charts.donut('reportChart2', {
              items: keys.map(function (k, i) { return { label: k, value: quals[k], color: palette[i % palette.length] }; }),
              centerValue: UI.fmtNum(keys.reduce(function (a, k) { return a + quals[k]; }, 0)), centerLabel: 'معلم'
            });
          }
        };
      },

      attendance: function (schools, range) {
        const ids = schools.map(function (s) { return s.id; });
        const tot = { p: 0, a: 0, l: 0, e: 0 };
        const rows = schools.map(function (s) {
          const a = DB.Stats.attendance({ schoolId: s.id, from: range.from, to: range.to });
          tot.p += a.present; tot.a += a.absent; tot.l += a.late; tot.e += a.excused;
          return { s: s, a: a, row: [s.name, a.dayCount, a.present, a.absent, a.late, a.excused, UI.fmtPct(a.rate), chronicAbsentees(s.id, 3).length] };
        });
        const totalAll = tot.p + tot.a + tot.l + tot.e;
        const trend = trendBetween(ids, range.from, range.to, 30);
        return {
          title: 'تقرير الحضور والغياب',
          head: ['المدرسة', 'أيام مسجلة', 'حاضر', 'غائب', 'متأخر', 'بعذر', 'نسبة الحضور', 'غياب متكرر (30 يوماً)'],
          rows: rows.map(function (r) { return r.row; }),
          foot: ['الإجمالي', '', tot.p, tot.a, tot.l, tot.e, UI.fmtPct(totalAll ? DB.round((tot.p + tot.l) / totalAll * 100, 1) : null), ''],
          chart1Title: 'نسبة الحضور حسب المدرسة',
          chart2Title: 'اتجاه الحضور خلال الفترة',
          chart1: function () {
            UI.charts.hbar('reportChart1', {
              labels: rows.map(function (r) { return r.s.name; }), values: rows.map(function (r) { return r.a.rate || 0; }), max: 100, suffix: '%',
              colorFn: function (v) { return v >= 90 ? 'var(--chart-1)' : v >= 85 ? 'var(--chart-2)' : 'var(--chart-6)'; }
            });
          },
          chart2: function () {
            UI.charts.line('reportChart2', {
              labels: trend.map(function (t) { return UI.fmtDate(t.date, 'day'); }), values: trend.map(function (t) { return t.rate; }),
              tooltips: trend.map(function (t) { return UI.fmtDate(t.date) + ': ' + UI.fmtPct(t.rate); }), min: 50, max: 100, suffix: '%', threshold: 85
            });
          }
        };
      },

      grades: function (schools) {
        const ids = schools.map(function (s) { return s.id; });
        const all = DB.Stats.grades({ schoolIds: ids });
        const rows = schools.map(function (s) {
          const g1 = DB.Stats.grades({ schoolId: s.id, term: 1 });
          const g2 = DB.Stats.grades({ schoolId: s.id, term: 2 });
          const g = DB.Stats.grades({ schoolId: s.id });
          return { s: s, g: g, row: [s.name, g.count, g1.avg === null ? '—' : g1.avg, g2.avg === null ? '—' : g2.avg, g.max === null ? '—' : g.max, g.min === null ? '—' : g.min, g.pass, g.fail, UI.fmtPct(g.passRate)] };
        });
        const dist = all.distribution;
        const colors = { 'ممتاز': 'var(--chart-1)', 'جيد جداً': 'var(--chart-2)', 'جيد': 'var(--chart-3)', 'مقبول': 'var(--chart-4)', 'ضعيف': 'var(--chart-6)' };
        return {
          title: 'تقرير التحصيل الدراسي',
          head: ['المدرسة', 'درجات مرصودة', 'متوسط الفصل الأول', 'متوسط الفصل الثاني', 'أعلى درجة', 'أدنى درجة', 'ناجح', 'راسب', 'نسبة النجاح'],
          rows: rows.map(function (r) { return r.row; }),
          foot: ['الإجمالي', all.count, '', '', all.max, all.min, all.pass, all.fail, UI.fmtPct(all.passRate)],
          chart1Title: 'متوسط الدرجات حسب المدرسة',
          chart2Title: 'توزيع التقديرات',
          chart1: function () {
            UI.charts.bar('reportChart1', { labels: rows.map(function (r) { return r.s.code; }), values: rows.map(function (r) { return r.g.avg || 0; }), max: 100, tooltips: rows.map(function (r) { return r.s.name + ': ' + UI.fmtNum(r.g.avg); }), color: 'var(--chart-3)' });
          },
          chart2: function () {
            UI.charts.donut('reportChart2', {
              items: Object.keys(dist).map(function (k) { return { label: k, value: dist[k], color: colors[k] }; }),
              centerValue: UI.fmtNum(all.avg), centerLabel: 'المتوسط'
            });
          }
        };
      }
    },

    exportCSV: function () {
      const data = UI.tableToRows($('reportOutputTable'));
      if (!data.rows.length) return UI.toast('warning', 'لا توجد بيانات للتصدير');
      UI.downloadCSV('report_' + ($('reportType') ? $('reportType').value : 'general') + '_' + UI.fileStamp() + '.csv', data.head, data.rows);
      DB.log('backup', 'التقارير', 'تصدير تقرير: ' + $('reportOutputTitle').textContent);
      UI.toast('success', 'تم تصدير التقرير');
    },

    bind: function () {
      const self = this;
      $('reportFilters').addEventListener('submit', function (e) { e.preventDefault(); self.generate(); });
      $('reportType').addEventListener('change', function () { self.generate(); });
      $('reportDistrict').addEventListener('change', function () {
        const d = this.value;
        UI.fillSelect('reportSchool', sortedSchools().filter(function (s) { return !d || s.district === d; }).map(function (s) { return { value: s.id, label: s.name }; }), { placeholder: 'كل المدارس', keepValue: false });
        self.generate();
      });
      $('reportSchool').addEventListener('change', function () { self.generate(); });
      $('exportReportBtn').addEventListener('click', function () { self.exportCSV(); });
      $('printReportBtn').addEventListener('click', function () { UI.printPage('reports'); });
    }
  };

  /* ==================================================================
     06. سجل العمليات (الموجه)
     ================================================================== */
  const AuditLog = {
    state: { page: 1, search: '', action: '', user: '', date: '' },

    filtered: function () {
      const st = this.state;
      const q = DB.normalizeText(st.search);
      return DB.all('audit').filter(function (e) {
        if (st.action && e.action !== st.action) return false;
        if (st.user && e.userId !== st.user) return false;
        if (st.date && String(e.at).slice(0, 10) !== st.date && DB.toISODate(new Date(e.at)) !== st.date) return false;
        if (q) {
          const school = e.schoolId ? DB.find('schools', e.schoolId) : null;
          if (DB.normalizeText([e.details, e.module, e.userName, e.username, school ? school.name : ''].join(' ')).indexOf(q) === -1) return false;
        }
        return true;
      });
    },

    render: function () {
      const users = {};
      DB.all('audit').forEach(function (e) { if (e.userId) users[e.userId] = e.userName; });
      UI.fillSelect('auditFilterUser', Object.keys(users).map(function (id) { return { value: id, label: users[id] }; }), { placeholder: 'كل المستخدمين', value: this.state.user });
      const list = this.filtered();
      const info = UI.paginate(list, this.state.page, Math.max(20, DB.getSettings().pageSize));
      this.state.page = info.page;
      UI.setText('auditCount', UI.fmtNum(list.length) + ' عملية');
      $('auditTableBody').innerHTML = info.items.map(function (e) {
        const school = e.schoolId ? DB.find('schools', e.schoolId) : null;
        return '<tr><td><span title="' + esc(UI.relativeTime(e.at)) + '">' + esc(UI.fmtDateTime(e.at)) + '</span></td>' +
          '<td>' + UI.cellUser(e.userName || 'النظام', e.username || '', e.userId || 'sys') + '</td>' +
          '<td>' + esc(DB.ROLE_LABELS[e.role] || 'النظام') + '</td>' +
          '<td><span class="action-tag" data-action="' + esc(e.action) + '">' + esc(DB.AUDIT_ACTIONS[e.action] || e.action) + '</span></td>' +
          '<td>' + esc(e.module) + '</td>' +
          '<td>' + esc(e.details) + (school ? ' <small class="muted">(' + esc(school.name) + ')</small>' : '') + '</td></tr>';
      }).join('');
      UI.show('auditEmpty', list.length === 0);
      const self = this;
      UI.renderPagination('auditPagination', info, function (p) { self.state.page = p; self.render(); });
    },

    bind: function () {
      const self = this;
      $('auditSearch').addEventListener('input', UI.debounce(function () { self.state.search = this.value; self.state.page = 1; self.render(); }, 200));
      $('auditFilterAction').addEventListener('change', function () { self.state.action = this.value; self.state.page = 1; self.render(); });
      $('auditFilterUser').addEventListener('change', function () { self.state.user = this.value; self.state.page = 1; self.render(); });
      $('auditFilterDate').addEventListener('change', function () { self.state.date = this.value; self.state.page = 1; self.render(); });
      $('exportAuditBtn').addEventListener('click', function () {
        const list = self.filtered();
        if (!list.length) return UI.toast('warning', 'لا توجد عمليات للتصدير');
        UI.downloadCSV('audit_log_' + UI.fileStamp() + '.csv', ['التاريخ والوقت', 'المستخدم', 'اسم الدخول', 'الدور', 'العملية', 'القسم', 'المدرسة', 'التفاصيل'],
          list.map(function (e) {
            const s = e.schoolId ? DB.find('schools', e.schoolId) : null;
            return [UI.fmtDateTime(e.at), e.userName, e.username, DB.ROLE_LABELS[e.role] || 'النظام', DB.AUDIT_ACTIONS[e.action] || e.action, e.module, s ? s.name : '', e.details];
          }));
        UI.toast('success', 'تم تصدير السجل', list.length + ' عملية');
      });
      $('clearAuditBtn').addEventListener('click', function () {
        UI.confirm({
          title: 'مسح سجل العمليات',
          message: 'سيتم حذف جميع السجلات (' + DB.count('audit') + ' عملية). يُنصح بتصدير السجل أولاً.',
          okText: 'مسح السجل', requireText: 'مسح'
        }).then(function (ok) {
          if (!ok) return;
          DB.clearAudit();
          DB.log('system', 'سجل العمليات', 'مسح سجل العمليات بالكامل');
          UI.toast('success', 'تم مسح السجل');
          App.refresh();
        });
      });
    }
  };

  /* ==================================================================
     07. كشوفات وتقارير المدرسة (المدير)
     ================================================================== */
  const SchoolReports = {
    initialized: false,

    type: function () {
      const r = document.querySelector('input[name="schoolReportType"]:checked');
      return r ? r.value : 'students-list';
    },

    updateFilters: function () {
      const t = this.type();
      UI.show('srClassGroup', t === 'students-list' || t === 'grades-sheet' || t === 'absence-report');
      UI.show('srTermGroup', t === 'grades-sheet');
      UI.show('srFromGroup', t === 'absence-report');
      UI.show('srToGroup', t === 'absence-report');
      const sel = $('schoolReportClass');
      const first = sel.querySelector('option[value=""]');
      if (first) first.textContent = t === 'grades-sheet' ? 'اختر الفصل' : 'كل الفصول';
      if (t === 'grades-sheet' && !sel.value && sel.options.length > 1) sel.selectedIndex = 1;
    },

    render: function () {
      const sid = Auth.schoolId();
      if (!this.initialized) {
        $('schoolReportFrom').value = DB.daysAgoISO(30);
        $('schoolReportTo').value = DB.todayISO();
        $('schoolReportFrom').max = DB.todayISO();
        $('schoolReportTo').max = DB.todayISO();
        this.initialized = true;
      }
      UI.fillSelect('schoolReportClass', Students.classOptions(sid), { placeholder: 'كل الفصول' });
      this.updateFilters();
      this.generate();
    },

    generate: function () {
      const sid = Auth.schoolId();
      const school = Auth.school();
      const t = this.type();
      const classId = $('schoolReportClass').value;
      const cls = classId ? DB.find('classes', classId) : null;
      UI.setText('srSchoolName', school ? school.name : '');
      UI.setText('srDate', UI.fmtDate(new Date()));
      let out;
      if (t === 'grades-sheet' && !cls) {
        out = { title: 'كشف الدرجات', meta: 'اختر الفصل لعرض كشف الدرجات', head: [], rows: [] };
      } else {
        out = this.builders[t].call(this, sid, cls);
      }
      UI.setText('srTitle', out.title);
      UI.setText('srMeta', out.meta);
      $('srHead').innerHTML = out.head.length ? '<tr>' + out.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>' : '';
      $('srBody').innerHTML = out.rows.map(function (r) {
        return '<tr>' + r.map(function (c) { return '<td>' + (c && c.html ? c.html : esc(c === null || c === undefined || c === '' ? '—' : c)) + '</td>'; }).join('') + '</tr>';
      }).join('');
      const empty = $('srEmpty');
      empty.hidden = out.rows.length > 0;
      if (!out.rows.length) {
        empty.querySelector('h4').textContent = 'لا توجد بيانات';
        empty.querySelector('p').textContent = out.meta || 'لا توجد بيانات مطابقة للمعايير.';
      }
      this.current = out;
    },

    builders: {
      'students-list': function (sid, cls) {
        const list = DB.where('students', function (s) { return s.schoolId === sid && s.status === 'active' && (!cls || s.classId === cls.id); })
          .sort(function (a, b) {
            const ca = DB.find('classes', a.classId) || {};
            const cb = DB.find('classes', b.classId) || {};
            return (ca.level - cb.level) || String(ca.section).localeCompare(String(cb.section), 'ar') || a.fullName.localeCompare(b.fullName, 'ar');
          });
        return {
          title: 'كشف أسماء الطلاب',
          meta: (cls ? cls.name : 'جميع الفصول') + ' - العدد: ' + list.length + ' - العام الدراسي ' + ((DB.meta || {}).academicYear || ''),
          head: ['م', 'رقم القيد', 'اسم الطالب', 'رقم الحافظة', 'الفصل', 'تاريخ الميلاد', 'ولي الأمر', 'هاتف ولي الأمر'],
          rows: list.map(function (s, i) {
            const c = DB.find('classes', s.classId);
            return [i + 1, s.regNo, s.fullName, s.nationalId, c ? c.name : '', s.birthDate, s.guardianName, s.guardianPhone];
          })
        };
      },

      'grades-sheet': function (sid, cls) {
        const term = Number($('schoolReportTerm').value);
        const subjects = Grades.subjectsForClass(cls.id);
        const students = DB.Stats.activeStudents(sid, cls.id).sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ar'); });
        const grades = DB.where('grades', function (g) { return g.classId === cls.id && Number(g.term) === term; });
        const rows = students.map(function (s, i) {
          let sum = 0, n = 0, failed = 0;
          const cells = subjects.map(function (sub) {
            const g = grades.find(function (x) { return x.studentId === s.id && x.subjectId === sub.id; });
            const t = DB.gradeTotal(g);
            if (t !== null) {
              sum += t; n += 1;
              if (t < Number(sub.passScore || DB.GRADE_SCHEME.pass)) failed += 1;
            }
            return t === null ? '—' : t;
          });
          const avg = n ? DB.round(sum / n, 1) : null;
          const result = n === 0 ? '—' : failed === 0 ? 'ناجح' : failed <= 2 ? 'مكمل (' + failed + ')' : 'راسب';
          return [i + 1, s.fullName].concat(cells).concat([n ? sum : '—', avg === null ? '—' : avg, avg === null ? '—' : DB.gradeLabel(avg), result]);
        });
        return {
          title: 'كشف الدرجات',
          meta: cls.name + ' - الفصل الدراسي ' + (term === 1 ? 'الأول' : 'الثاني') + ' - ' + students.length + ' طالب',
          head: ['م', 'اسم الطالب'].concat(subjects.map(function (s) { return s.name; })).concat(['المجموع', 'المعدل', 'التقدير', 'النتيجة']),
          rows: rows
        };
      },

      'absence-report': function (sid, cls) {
        let from = $('schoolReportFrom').value;
        let to = $('schoolReportTo').value;
        if (from && to && from > to) { const x = from; from = to; to = x; }
        const students = DB.Stats.activeStudents(sid, cls ? cls.id : null);
        const counts = {};
        DB.all('attendance').forEach(function (doc) {
          if (doc.schoolId !== sid) return;
          if (cls && doc.classId !== cls.id) return;
          if (from && doc.date < from) return;
          if (to && doc.date > to) return;
          Object.keys(doc.records || {}).forEach(function (k) {
            const c = counts[k] || (counts[k] = { present: 0, absent: 0, late: 0, excused: 0, total: 0, dates: [] });
            const st = doc.records[k];
            if (c[st] === undefined) return;
            c[st] += 1;
            c.total += 1;
            if (st === 'absent') c.dates.push(doc.date);
          });
        });
        const list = students.filter(function (s) { return counts[s.id] && (counts[s.id].absent || counts[s.id].late || counts[s.id].excused); })
          .sort(function (a, b) { return counts[b.id].absent - counts[a.id].absent || counts[b.id].late - counts[a.id].late; });
        return {
          title: 'تقرير الغياب',
          meta: (cls ? cls.name : 'جميع الفصول') + ' - من ' + UI.fmtDate(from) + ' إلى ' + UI.fmtDate(to) + ' - ' + list.length + ' طالب لديه غياب أو تأخر',
          head: ['م', 'اسم الطالب', 'الفصل', 'أيام مسجلة', 'غائب', 'متأخر', 'بعذر', 'نسبة الحضور', 'آخر أيام الغياب', 'هاتف ولي الأمر'],
          rows: list.map(function (s, i) {
            const c = counts[s.id];
            const klass = DB.find('classes', s.classId);
            const rate = c.total ? DB.round((c.present + c.late) / c.total * 100, 1) : null;
            return [i + 1, s.fullName, klass ? klass.name : '', c.total, c.absent, c.late, c.excused, UI.fmtPct(rate),
              c.dates.sort().reverse().slice(0, 3).map(function (d) { return UI.fmtDate(d, 'short'); }).join('، '), s.guardianPhone];
          })
        };
      },

      'teachers-list': function (sid) {
        const list = DB.where('teachers', { schoolId: sid }).sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ar'); });
        return {
          title: 'كشف المعلمين',
          meta: 'العدد: ' + list.length + ' - على رأس العمل: ' + list.filter(function (t) { return t.status === 'active'; }).length,
          head: ['م', 'الاسم', 'رقم الحافظة', 'التخصص', 'المؤهل', 'الهاتف', 'الحصص', 'المواد المسندة', 'تاريخ التعيين', 'الحالة'],
          rows: list.map(function (t, i) {
            const subs = DB.where('subjects', { teacherId: t.id }).map(function (s) { return s.name; }).join('، ');
            return [i + 1, t.fullName, t.nationalId, t.specialization, t.qualification, t.phone, t.weeklyLessons, subs, t.hireDate, DB.TEACHER_STATUS[t.status]];
          })
        };
      },

      'staff-list': function (sid) {
        const list = DB.where('staff', { schoolId: sid }).sort(function (a, b) {
          return DB.STAFF_JOBS.indexOf(a.jobTitle) - DB.STAFF_JOBS.indexOf(b.jobTitle) || a.fullName.localeCompare(b.fullName, 'ar');
        });
        return {
          title: 'كشف الموظفين',
          meta: 'العدد: ' + list.length,
          head: ['م', 'الاسم', 'رقم الحافظة', 'المسمى الوظيفي', 'الدوام', 'الهاتف', 'تاريخ التعيين', 'الحالة'],
          rows: list.map(function (s, i) {
            return [i + 1, s.fullName, s.nationalId, s.jobTitle, s.shift, s.phone, s.hireDate, DB.STAFF_STATUS[s.status]];
          })
        };
      }
    },

    bind: function () {
      const self = this;
      UI.$$('input[name="schoolReportType"]').forEach(function (r) {
        r.addEventListener('change', function () { self.updateFilters(); self.generate(); });
      });
      $('schoolReportFilters').addEventListener('submit', function (e) { e.preventDefault(); self.generate(); });
      ['schoolReportClass', 'schoolReportTerm', 'schoolReportFrom', 'schoolReportTo'].forEach(function (id) {
        $(id).addEventListener('change', function () { self.generate(); });
      });
      $('exportSchoolReportBtn').addEventListener('click', function () {
        const out = self.current;
        if (!out || !out.rows.length) return UI.toast('warning', 'لا توجد بيانات للتصدير');
        UI.downloadCSV('school_report_' + (out.kind || 'report') + '_' + UI.fileStamp() + '.csv', out.head, out.rows.map(function (r) { return r.map(function (c) { return c && c.html ? '' : c; }); }));
        UI.toast('success', 'تم تصدير الكشف');
      });
      $('printSchoolReportBtn').addEventListener('click', function () {
        if (!self.current || !self.current.rows.length) return UI.toast('warning', 'أنشئ الكشف أولاً');
        UI.printPage('school-reports');
      });
    }
  };

  /* ==================================================================
     08. النسخ الاحتياطي للمدرسة (المدير)
     ================================================================== */
  const Backup = {
    pending: null,

    render: function () {
      const sid = Auth.schoolId();
      const sum = DB.schoolDataSummary(sid);
      const labels = { teachers: 'معلم', staff: 'موظف', students: 'طالب', classes: 'فصل', subjects: 'مادة', attendance: 'سجل حضور', grades: 'درجة' };
      $('backupContents').innerHTML = Object.keys(labels).map(function (k) {
        return '<li><strong>' + UI.fmtNum(sum[k] || 0) + '</strong><small>' + labels[k] + '</small></li>';
      }).join('');
      const last = (DB.meta && DB.meta.lastBackups) ? DB.meta.lastBackups[sid] : null;
      UI.setText('lastBackupInfo', last ? 'آخر نسخة احتياطية: ' + UI.fmtDateTime(last) + ' (' + UI.relativeTime(last) + ')' : 'لم يتم أخذ نسخة احتياطية بعد.');
      const history = DB.where('audit', function (e) { return e.action === 'backup' && e.schoolId === sid; }).slice(0, 20);
      $('backupHistoryBody').innerHTML = history.map(function (e) {
        return '<tr><td>' + esc(UI.fmtDateTime(e.at)) + '</td><td><span class="action-tag" data-action="backup">' + esc(/استيراد|استعادة/.test(e.details) ? 'استيراد' : 'تصدير') +
          '</span></td><td>' + esc(e.userName) + '</td><td>' + esc(e.details) + '</td></tr>';
      }).join('');
      UI.show('backupHistoryEmpty', history.length === 0);
      UI.show($('backupHistoryBody').closest('.table-wrap'), history.length > 0);
    },

    exportNow: function () {
      const school = Auth.school();
      if (!school) return;
      try {
        const payload = DB.exportSchool(school.id);
        UI.downloadJSON('backup_' + school.code + '_' + UI.fileStamp() + '.json', payload);
        const total = Object.keys(payload.data).reduce(function (a, k) { return a + (Array.isArray(payload.data[k]) ? payload.data[k].length : 0); }, 0);
        DB.log('backup', 'النسخ الاحتياطي', 'تصدير نسخة احتياطية للمدرسة (' + total + ' سجل)', { schoolId: school.id });
        DB.notify({ role: 'supervisor' }, { schoolId: school.id, tone: 'success', icon: 'database', title: 'نسخة احتياطية جديدة', text: school.name + ': قام المدير بتصدير نسخة احتياطية.' });
        UI.toast('success', 'تم تنزيل النسخة الاحتياطية', total + ' سجل');
        this.render();
      } catch (err) {
        UI.toast('error', 'تعذّر التصدير', err.message);
      }
    },

    setFile: function (file) {
      const self = this;
      const zone = $('backupDropzone');
      self.pending = null;
      $('importBackupBtn').disabled = true;
      zone.classList.remove('has-file');
      UI.setText('importFileName', '');
      if (!file) return;
      if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
        UI.toast('error', 'نوع ملف غير مدعوم', 'اختر ملف JSON');
        return;
      }
      UI.readJSONFile(file).then(function (obj) {
        const err = DB.validateSchoolBackup(obj, Auth.schoolId());
        if (err) {
          UI.toast('error', 'ملف غير صالح', err);
          UI.setText('importFileName', file.name + ' - غير صالح');
          return;
        }
        self.pending = obj;
        zone.classList.add('has-file');
        UI.setText('importFileName', file.name + ' - ' + obj.data.students.length + ' طالب، ' + obj.data.teachers.length + ' معلم - ' + UI.fmtDate(obj.exportedAt));
        $('importBackupBtn').disabled = false;
      }).catch(function (e) {
        UI.toast('error', 'تعذّرت قراءة الملف', e.message);
      });
    },

    importNow: function () {
      const self = this;
      if (!self.pending) return;
      const school = Auth.school();
      UI.confirm({
        title: 'استعادة النسخة الاحتياطية',
        html: 'سيتم <b>استبدال جميع بيانات ' + esc(school.name) + '</b> الحالية ببيانات النسخة المؤرخة ' + esc(UI.fmtDateTime(self.pending.exportedAt)) + '. لا يمكن التراجع.',
        okText: 'استعادة', requireText: 'استعادة', tone: 'danger', icon: 'upload'
      }).then(function (ok) {
        if (!ok) return;
        try {
          UI.loading(true, 'جارٍ استعادة البيانات...');
          const summary = DB.importSchool(self.pending, school.id);
          DB.log('backup', 'النسخ الاحتياطي', 'استيراد نسخة احتياطية (' + summary.students + ' طالب، ' + summary.teachers + ' معلم، ' + summary.attendance + ' سجل حضور)', { schoolId: school.id });
          DB.notify({ role: 'supervisor' }, { schoolId: school.id, tone: 'warning', icon: 'upload', title: 'استعادة نسخة احتياطية', text: school.name + ': قام المدير باستعادة بيانات المدرسة من نسخة احتياطية.' });
          self.pending = null;
          $('importBackupInput').value = '';
          self.setFile(null);
          UI.toast('success', 'تمت استعادة البيانات', summary.students + ' طالب');
          App.refresh();
        } catch (err) {
          UI.toast('error', 'تعذّرت الاستعادة', err.message);
        } finally {
          UI.loading(false);
        }
      });
    },

    bind: function () {
      const self = this;
      const zone = $('backupDropzone');
      $('exportBackupBtn').addEventListener('click', function () { self.exportNow(); });
      $('importBackupInput').addEventListener('change', function () { self.setFile(this.files[0]); });
      ['dragenter', 'dragover'].forEach(function (ev) {
        zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('is-dragover'); });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('is-dragover'); });
      });
      zone.addEventListener('drop', function (e) {
        const f = e.dataTransfer && e.dataTransfer.files ? e.dataTransfer.files[0] : null;
        self.setFile(f);
      });
      $('importBackupBtn').addEventListener('click', function () { self.importNow(); });
    }
  };

  /* ==================================================================
     09. الملف الشخصي
     ================================================================== */
  const Profile = {
    groupError: function (inputId, msg) {
      const input = $(inputId);
      const group = input.closest('.form-group');
      input.classList.toggle('is-invalid', !!msg);
      const err = group.querySelector('.form-error');
      if (err) err.textContent = msg || '';
    },

    render: function () {
      const u = Auth.current();
      if (!u) return;
      const school = u.schoolId ? DB.find('schools', u.schoolId) : null;
      const av = $('profileAvatar');
      av.textContent = UI.initials(u.fullName);
      UI.setText('profileDisplayName', u.fullName);
      UI.setText('profileDisplayRole', DB.ROLE_LABELS[u.role]);
      UI.setText('profileDisplayUsername', u.username);
      UI.setText('profileDisplaySchool', school ? school.name : (u.role === 'supervisor' ? 'جميع المدارس' : '—'));
      UI.setText('profileDisplayLastLogin', u.previousLogin ? UI.fmtDateTime(u.previousLogin) : 'هذا أول دخول');
      UI.setText('profileDisplayCreated', UI.fmtDate(u.createdAt));
      $('profileFullName').value = u.fullName || '';
      $('profileNationalId').value = u.nationalId || '';
      $('profilePhone').value = u.phone || '';
      $('profileEmail').value = u.email || '';
      $('profileUsername').value = u.username || '';
      const canEdit = Auth.canEditNationalId();
      const nid = $('profileNationalId');
      nid.readOnly = !canEdit;
      nid.classList.toggle('is-locked', !canEdit);
      UI.setText('profileNationalIdHint', canEdit ? 'رقم الحافظة فريد. لديك صلاحية تعديله.' : 'رقم الحافظة مقفل - تعديله من صلاحيات الموجه التربوي فقط.');
      ['profileFullName', 'profileNationalId', 'profilePhone', 'profileEmail'].forEach(function (id) { Profile.groupError(id, ''); });
      $('passwordForm').reset();
      $('passwordStrength').setAttribute('data-level', '0');
      UI.setText('passwordStrengthText', '6 أحرف على الأقل');
    },

    saveProfile: function () {
      const u = Auth.current();
      const fullName = $('profileFullName').value.trim();
      const nid = DB.normalizeDigits($('profileNationalId').value.trim());
      const phone = DB.normalizeDigits($('profilePhone').value.trim()).replace(/[\s-]/g, '');
      const email = $('profileEmail').value.trim();
      let ok = true;
      const nameErr = !fullName ? 'الاسم مطلوب' : Principals.validateFullName(fullName);
      Profile.groupError('profileFullName', nameErr);
      if (nameErr) ok = false;
      let nidErr = '';
      if (Auth.canEditNationalId()) {
        nidErr = DB.validateNationalId(nid) || (DB.isNationalIdTaken(nid, u.id) ? 'رقم الحافظة مستخدم مسبقاً (' + DB.nationalIdOwnerLabel(DB.nationalIdOwner(nid)) + ')' : '');
      }
      Profile.groupError('profileNationalId', nidErr);
      if (nidErr) ok = false;
      const phoneErr = DB.validatePhone(phone, false);
      Profile.groupError('profilePhone', phoneErr);
      if (phoneErr) ok = false;
      const emailErr = email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'بريد إلكتروني غير صحيح' : '';
      Profile.groupError('profileEmail', emailErr);
      if (emailErr) ok = false;
      if (!ok) return;
      const patch = { fullName: fullName, phone: phone, email: email };
      if (Auth.canEditNationalId()) patch.nationalId = nid;
      try {
        DB.update('users', u.id, patch);
        DB.log('update', 'الملف الشخصي', 'تحديث البيانات الشخصية');
        UI.toast('success', 'تم حفظ البيانات');
        Shell.renderUser();
        Profile.render();
      } catch (err) {
        if (/رقم الحافظة/.test(err.message)) Profile.groupError('profileNationalId', err.message);
        UI.toast('error', 'تعذّر الحفظ', err.message);
      }
    },

    savePassword: function () {
      const cur = $('currentPassword').value;
      const nw = $('newPassword').value;
      const conf = $('confirmPassword').value;
      ['currentPassword', 'newPassword', 'confirmPassword'].forEach(function (id) { Profile.groupError(id, ''); });
      if (!cur) return Profile.groupError('currentPassword', 'أدخل كلمة المرور الحالية');
      if (nw.length < 6) return Profile.groupError('newPassword', 'كلمة المرور يجب ألا تقل عن 6 أحرف');
      if (nw !== conf) return Profile.groupError('confirmPassword', 'كلمتا المرور غير متطابقتين');
      const res = Auth.changePassword(cur, nw);
      if (!res.ok) {
        Profile.groupError(res.field || 'currentPassword', res.error);
        return;
      }
      $('passwordForm').reset();
      $('passwordStrength').setAttribute('data-level', '0');
      UI.setText('passwordStrengthText', '6 أحرف على الأقل');
      UI.toast('success', 'تم تغيير كلمة المرور');
    },

    bind: function () {
      $('profileForm').addEventListener('submit', function (e) { e.preventDefault(); Profile.saveProfile(); });
      $('passwordForm').addEventListener('submit', function (e) { e.preventDefault(); Profile.savePassword(); });
      $('newPassword').addEventListener('input', function () {
        const s = Auth.passwordStrength(this.value);
        $('passwordStrength').setAttribute('data-level', String(s.level));
        UI.setText('passwordStrengthText', this.value ? s.text : '6 أحرف على الأقل');
      });
      ['profileFullName', 'profileNationalId', 'profilePhone', 'profileEmail', 'currentPassword', 'newPassword', 'confirmPassword'].forEach(function (id) {
        $(id).addEventListener('input', function () { Profile.groupError(id, ''); });
      });
    }
  };

  /* ==================================================================
     10. الإعدادات
     ================================================================== */
  const Settings = {
    render: function () {
      const s = DB.getSettings();
      UI.applySettings();
      $('compactTablesToggle').checked = !!s.compactTables;
      $('toastsToggle').checked = s.toasts !== false;
      $('pageSizeSelect').value = String(s.pageSize || 10);
      UI.setText('dbVersion', 'v' + DB.DB_VERSION);
      const st = DB.storageInfo();
      UI.setText('storageUsage', UI.fmtBytes(st.used));
      $('storageBar').style.width = st.percent + '%';
      $('storageBar').parentElement.setAttribute('data-tone', st.percent > 80 ? 'danger' : st.percent > 60 ? 'warning' : 'success');
      UI.setText('storageText', 'تم استخدام ' + UI.fmtBytes(st.used) + ' من حوالي ' + UI.fmtBytes(st.limit) + ' (' + UI.fmtPct(st.percent) + ')' + (st.available ? '' : ' - التخزين المحلي غير متاح'));
      UI.setText('settingsConnection', navigator.onLine ? 'متصل بالإنترنت' : 'غير متصل (يعمل محلياً)');
      UI.setText('swStatus', Pwa.statusText());
      const meta = DB.meta || {};
      UI.setText('dbSeededAt', meta.seededAt ? UI.fmtDateTime(meta.seededAt) : 'بدون بيانات تجريبية');
      UI.show('installAppBtn', !!Pwa.deferred);
    },

    bind: function () {
      UI.$$('#themeSegmented [data-theme-value]').forEach(function (b) {
        b.addEventListener('click', function () {
          const v = b.getAttribute('data-theme-value');
          DB.setSettings({ theme: v });
          UI.applyTheme(v);
          App.rerenderCharts();
        });
      });
      UI.$$('#fontSizeSegmented [data-font-value]').forEach(function (b) {
        b.addEventListener('click', function () {
          const v = b.getAttribute('data-font-value');
          DB.setSettings({ fontSize: v });
          UI.applyFontSize(v);
        });
      });
      $('compactTablesToggle').addEventListener('change', function () {
        DB.setSettings({ compactTables: this.checked });
        UI.applyCompact(this.checked);
      });
      $('toastsToggle').addEventListener('change', function () {
        DB.setSettings({ toasts: this.checked });
      });
      $('pageSizeSelect').addEventListener('change', function () {
        DB.setSettings({ pageSize: Number(this.value) });
        UI.toast('success', 'تم حفظ الإعداد', 'عدد الصفوف: ' + this.value);
      });
      $('installAppBtn').addEventListener('click', function () { Pwa.install(); });

      $('exportFullBackupBtn').addEventListener('click', function () {
        if (!Auth.isSupervisor()) return;
        const payload = DB.exportAll();
        UI.downloadJSON('backup_full_' + UI.fileStamp() + '.json', payload);
        DB.log('backup', 'النسخ الاحتياطي', 'تصدير نسخة احتياطية كاملة للنظام', { schoolId: null });
        UI.toast('success', 'تم تصدير النظام كاملاً');
      });
      $('importFullBackupInput').addEventListener('change', function () {
        const input = this;
        const file = input.files[0];
        if (!file || !Auth.isSupervisor()) return;
        UI.readJSONFile(file).then(function (obj) {
          const err = DB.validateFullBackup(obj);
          if (err) throw new Error(err);
          return UI.confirm({
            title: 'استيراد نسخة كاملة',
            html: 'سيتم <b>استبدال قاعدة البيانات بالكامل</b> بالنسخة المؤرخة ' + esc(UI.fmtDateTime(obj.exportedAt)) + ' (' + obj.data.schools.length + ' مدرسة، ' + obj.data.students.length + ' طالب). ستحتاج لتسجيل الدخول من جديد.',
            okText: 'استيراد', requireText: 'استيراد'
          }).then(function (ok) {
            if (!ok) return;
            DB.importAll(obj);
            Auth.logout('import');
            UI.toast('success', 'تم استيراد النسخة', 'سجّل الدخول من جديد');
            setTimeout(function () { global.location.reload(); }, 800);
          });
        }).catch(function (e) {
          UI.toast('error', 'تعذّر الاستيراد', e.message);
        }).finally(function () { input.value = ''; });
      });

      $('clearCacheBtn').addEventListener('click', function () {
        UI.confirm({
          title: 'مسح ذاكرة التخزين المؤقت',
          message: 'سيتم حذف ملفات التطبيق المخزنة وإعادة تحميل الصفحة. بياناتك لن تتأثر.',
          tone: 'warning', icon: 'refresh', okText: 'مسح وإعادة التحميل'
        }).then(function (ok) {
          if (!ok) return;
          Pwa.clearCache().then(function () { global.location.reload(); });
        });
      });
      $('resetDataBtn').addEventListener('click', function () {
        if (!Auth.isSupervisor()) return;
        UI.confirm({
          title: 'إعادة ضبط المصنع',
          html: 'سيتم <b>حذف جميع البيانات الحالية</b> واستعادة البيانات التجريبية الأولية (3 مدارس). يُنصح بتصدير نسخة كاملة أولاً.',
          okText: 'إعادة الضبط', requireText: 'إعادة الضبط'
        }).then(function (ok) {
          if (!ok) return;
          DB.reset();
          Auth.logout('reset');
          UI.toast('success', 'تمت إعادة الضبط', 'سجّل الدخول من جديد');
          setTimeout(function () { global.location.hash = ''; global.location.reload(); }, 700);
        });
      });
      $('wipeDataBtn').addEventListener('click', function () {
        if (!Auth.isSupervisor()) return;
        UI.confirm({
          title: 'مسح كل البيانات',
          html: 'سيتم حذف قاعدة البيانات بالكامل بدون بيانات تجريبية. سيبقى حساب الموجه فقط: <b dir="ltr">admin / admin123</b>.',
          okText: 'مسح الكل', requireText: 'مسح الكل'
        }).then(function (ok) {
          if (!ok) return;
          DB.wipe();
          Auth.logout('wipe');
          UI.toast('success', 'تم مسح البيانات');
          setTimeout(function () { global.location.hash = ''; global.location.reload(); }, 700);
        });
      });
    }
  };

  /* ==================================================================
     11. الإشعارات
     ================================================================== */
  const Notifications = {
    render: function () {
      const user = Auth.current();
      if (!user) return;
      const list = DB.notificationsFor(user).slice(0, 30);
      const unread = list.filter(function (n) { return !n.read; }).length;
      const badge = $('notifBadge');
      badge.textContent = unread > 9 ? '9+' : String(unread);
      badge.hidden = unread === 0;
      $('notifList').innerHTML = list.map(function (n) {
        return '<li class="notif-item' + (n.read ? '' : ' unread') + '" data-id="' + n.id + '" tabindex="0" role="button">' +
          '<span class="notif-icon" data-tone="' + esc(n.tone) + '">' + UI.icon(n.icon || 'bell') + '</span>' +
          '<div class="notif-body"><strong class="notif-title">' + esc(n.title) + '</strong>' +
          '<p class="notif-text">' + esc(n.text) + '</p>' +
          '<span class="notif-time">' + esc(UI.relativeTime(n.at)) + '</span></div></li>';
      }).join('');
      UI.show('notifEmpty', list.length === 0);
      UI.show('markAllReadBtn', unread > 0);
    },

    open: function (id) {
      const n = DB.find('notifications', id);
      if (!n) return;
      DB.markNotificationRead(id);
      this.render();
      if (Auth.isSupervisor() && n.schoolId && DB.find('schools', n.schoolId)) {
        UI.closeDropdowns();
        App.go('school-details', n.schoolId);
      }
    },

    bind: function () {
      const self = this;
      $('notifList').addEventListener('click', function (e) {
        const item = e.target.closest('.notif-item');
        if (item) self.open(item.getAttribute('data-id'));
      });
      $('notifList').addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        const item = e.target.closest('.notif-item');
        if (item) self.open(item.getAttribute('data-id'));
      });
      $('markAllReadBtn').addEventListener('click', function (e) {
        e.stopPropagation();
        DB.markAllNotificationsRead(Auth.current());
        self.render();
      });
    }
  };

  /* ==================================================================
     12. الإطار العام (المستخدم، القائمة، التاريخ)
     ================================================================== */
  const Shell = {
    renderUser: function () {
      const u = Auth.current();
      if (!u) return;
      const school = Auth.school();
      document.body.setAttribute('data-role', u.role);
      const initials = UI.initials(u.fullName);
      ['userAvatar', 'userPanelAvatar'].forEach(function (id) {
        const el = $(id);
        el.textContent = initials;
      });
      UI.setText('userName', UI.shortName(u.fullName));
      UI.setText('userRole', DB.ROLE_LABELS[u.role]);
      UI.setText('userPanelName', u.fullName);
      UI.setText('userPanelRole', DB.ROLE_LABELS[u.role] + (school ? ' - ' + school.name : ''));
      UI.setText('sidebarSubtitle', u.role === 'supervisor' ? 'مكتب التوجيه التربوي' : 'إدارة المدرسة');
      UI.setText('sidebarSchoolName', school ? school.name : '—');
    },

    updateCounts: function () {
      const sid = Auth.schoolId();
      UI.setText('navCountSchools', UI.fmtNum(DB.count('schools')));
      if (sid) {
        UI.setText('navCountTeachers', UI.fmtNum(DB.count('teachers', { schoolId: sid })));
        UI.setText('navCountStaff', UI.fmtNum(DB.count('staff', { schoolId: sid })));
        UI.setText('navCountStudents', UI.fmtNum(DB.count('students', function (s) { return s.schoolId === sid && s.status === 'active'; })));
      }
    },

    updateDate: function () {
      const now = new Date();
      UI.setText('topbarDateText', UI.fmtWeekday(now) + ' ' + UI.fmtDate(now) + ' - ' + UI.fmtHijri(now));
      const y = String(now.getFullYear());
      UI.setText('footerYear', y);
      UI.setText('loginYear', y);
    }
  };

  /* ==================================================================
     13. الموجّه (Router)
     ================================================================== */
  const RENDERERS = {
    'admin-dashboard': function () { AdminDashboard.render(); },
    'schools': function () { Schools.render(); },
    'school-details': function (param) { Schools.renderDetails(param); },
    'principals': function () { Principals.render(); },
    'reports': function () { Reports.render(); },
    'audit-log': function () { AuditLog.render(); },
    'school-dashboard': function () { SchoolDashboard.render(); },
    'teachers': function () { Teachers.render(); },
    'staff': function () { Staff.render(); },
    'students': function () { Students.render(); },
    'classes': function () { Classes.render(); },
    'attendance': function () { Attendance.render(); },
    'grades': function () { Grades.render(); },
    'school-reports': function () { SchoolReports.render(); },
    'backup': function () { Backup.render(); },
    'profile': function () { Profile.render(); },
    'settings': function () { Settings.render(); },
    'forbidden': function () { }
  };

  const CHART_PAGES = {
    'admin-dashboard': function () { AdminDashboard.renderCharts(); },
    'school-dashboard': function () { SchoolDashboard.renderCharts(); },
    'school-details': function () { Schools.renderDetailsCharts(); },
    'reports': function () { Reports.renderCharts(); }
  };

  const router = {
    page: null,
    param: null,
    suppress: false
  };

  function parseHash() {
    const h = (global.location.hash || '').replace(/^#\/?/, '');
    const parts = h.split('/').filter(Boolean).map(decodeURIComponent);
    return { page: parts[0] || '', param: parts[1] || null };
  }

  function hashFor(page, param) {
    return '#/' + page + (param ? '/' + encodeURIComponent(param) : '');
  }

  function dirtyModule() {
    if (router.page === 'attendance' && Attendance.isDirty()) return Attendance;
    if (router.page === 'grades' && Grades.isDirty()) return Grades;
    return null;
  }

  function go(page, param) {
    if (page === 'home') page = Auth.homePage();
    const target = hashFor(page, param);
    if (global.location.hash === target) {
      route();
    } else {
      global.location.hash = target;
    }
  }

  function route() {
    if (router.suppress) {
      router.suppress = false;
      return;
    }
    if (!Auth.current()) return;
    const parsed = parseHash();
    let page = parsed.page || Auth.homePage();
    const param = parsed.param;

    if (!RENDERERS[page]) page = 'forbidden';
    if (!Auth.canAccessPage(page)) page = 'forbidden';

    const leaving = dirtyModule();
    if (leaving && (page !== router.page)) {
      const prevHash = hashFor(router.page, router.param);
      UI.confirm({
        title: 'تغييرات غير محفوظة',
        message: 'لديك تغييرات لم تُحفظ في هذه الصفحة. هل تريد المغادرة وتجاهلها؟',
        tone: 'warning', icon: 'alert', okText: 'مغادرة بدون حفظ', cancelText: 'البقاء في الصفحة'
      }).then(function (ok) {
        if (ok) {
          leaving.discard();
          show(page, param);
        } else {
          router.suppress = true;
          global.location.hash = prevHash;
          setTimeout(function () { router.suppress = false; }, 50);
        }
      });
      return;
    }
    show(page, param);
  }

  function show(page, param) {
    if (page === 'school-details' && !param) page = 'schools';
    router.page = page;
    router.param = param;
    UI.showPage(page);
    try {
      RENDERERS[page](param);
    } catch (err) {
      console.error(err);
      UI.toast('error', 'خطأ في عرض الصفحة', err.message);
    }
    Shell.updateCounts();
    Notifications.render();
    const content = $('pageContent');
    if (content && document.activeElement === document.body) content.focus({ preventScroll: true });
  }

  function refresh() {
    if (!Auth.current() || !router.page) return;
    try {
      RENDERERS[router.page](router.param);
    } catch (err) {
      console.error(err);
    }
    Shell.updateCounts();
    Shell.renderUser();
    Notifications.render();
  }

  function rerenderCharts() {
    if (router.page && CHART_PAGES[router.page]) {
      try { CHART_PAGES[router.page](); } catch (e) { console.error(e); }
    }
  }

  /* ==================================================================
     14. تسجيل الدخول والخروج
     ================================================================== */
  const Login = {
    selectedRole: function () {
      const r = document.querySelector('input[name="loginRole"]:checked');
      return r ? r.value : 'supervisor';
    },

    showError: function (msg) {
      UI.setText('loginErrorText', msg);
      UI.show('loginError', true);
      const form = $('loginForm');
      form.classList.remove('shake');
      void form.offsetWidth;
      form.classList.add('shake');
    },

    submit: function () {
      UI.show('loginError', false);
      const btn = $('loginSubmit');
      btn.disabled = true;
      btn.classList.add('is-loading');
      const role = this.selectedRole();
      const username = $('loginUsername').value;
      const password = $('loginPassword').value;
      const remember = $('rememberMe').checked;
      setTimeout(function () {
        const res = Auth.login(role, username, password, remember);
        btn.disabled = false;
        btn.classList.remove('is-loading');
        if (!res.ok) {
          Login.showError(res.error);
          $('loginPassword').select();
          return;
        }
        $('loginPassword').value = '';
        enterApp(true);
      }, 250);
    },

    bind: function () {
      const self = this;
      $('loginForm').addEventListener('submit', function (e) { e.preventDefault(); self.submit(); });
      $('togglePassword').addEventListener('click', function () {
        const input = $('loginPassword');
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        this.setAttribute('aria-label', showing ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور');
        this.innerHTML = UI.icon(showing ? 'eye' : 'eye-off');
      });
      UI.$$('.demo-account').forEach(function (b) {
        b.addEventListener('click', function () {
          const role = b.getAttribute('data-role');
          const radio = document.querySelector('input[name="loginRole"][value="' + role + '"]');
          if (radio) radio.checked = true;
          $('loginUsername').value = b.getAttribute('data-username');
          $('loginPassword').value = b.getAttribute('data-password');
          UI.show('loginError', false);
          $('loginSubmit').focus();
        });
      });
      ['loginUsername', 'loginPassword'].forEach(function (id) {
        $(id).addEventListener('input', function () { UI.show('loginError', false); });
      });
      $('loginThemeToggle').addEventListener('click', toggleTheme);
      const remembered = Auth.rememberedUsername();
      if (remembered) {
        $('loginUsername').value = remembered;
        $('rememberMe').checked = true;
        const user = DB.all('users').find(function (u) { return u.username === remembered; });
        if (user) {
          const radio = document.querySelector('input[name="loginRole"][value="' + user.role + '"]');
          if (radio) radio.checked = true;
        }
      }
    }
  };

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    DB.setSettings({ theme: next });
    UI.applyTheme(next);
    rerenderCharts();
  }

  function enterApp(fresh) {
    const user = Auth.current();
    if (!user) return;
    $('loginScreen').hidden = true;
    $('appShell').hidden = false;
    Shell.renderUser();
    Shell.updateDate();
    Shell.updateCounts();
    Notifications.render();
    if (fresh) {
      const school = Auth.school();
      UI.toast('success', 'مرحباً ' + UI.shortName(user.fullName), school ? school.name : 'الموجه التربوي');
      const parsed = parseHash();
      if (!parsed.page || !Auth.canAccessPage(parsed.page)) {
        go(Auth.homePage());
        return;
      }
    }
    route();
  }

  function logout(reason, message) {
    const doIt = function () {
      Auth.logout(reason);
      document.body.removeAttribute('data-role');
      UI.closeDropdowns();
      UI.closeSidebar();
      UI.$$('.modal').forEach(function (m) { if (!m.hidden) UI.closeModal(m.id); });
      router.page = null;
      router.param = null;
      router.suppress = true;
      global.location.hash = '';
      setTimeout(function () { router.suppress = false; }, 50);
      $('appShell').hidden = true;
      $('loginScreen').hidden = false;
      if (message) Login.showError(message);
      else UI.show('loginError', false);
      $('loginPassword').value = '';
      setTimeout(function () { $('loginUsername').focus(); }, 50);
    };
    if (reason === 'manual' && dirtyModule()) {
      UI.confirm({
        title: 'تغييرات غير محفوظة',
        message: 'لديك تغييرات لم تُحفظ. هل تريد تسجيل الخروج وتجاهلها؟',
        tone: 'warning', icon: 'alert', okText: 'تسجيل الخروج'
      }).then(function (ok) {
        if (ok) {
          dirtyModule().discard();
          doIt();
        }
      });
      return;
    }
    if (reason === 'manual') {
      UI.confirm({
        title: 'تسجيل الخروج',
        message: 'هل تريد تسجيل الخروج من النظام؟',
        tone: 'info', icon: 'logout', okText: 'تسجيل الخروج'
      }).then(function (ok) { if (ok) doIt(); });
      return;
    }
    doIt();
  }

  const SESSION_MESSAGES = {
    expired: 'انتهت مدة الجلسة. سجّل الدخول من جديد.',
    disabled: 'تم تعطيل حسابك من قبل الموجه التربوي.',
    deleted: 'تم حذف هذا الحساب.',
    'no-school': 'لم يعد حسابك مرتبطاً بأي مدرسة.',
    'school-inactive': 'تم إيقاف المدرسة المرتبطة بحسابك.'
  };

  function checkSession() {
    if (!Auth.current()) return;
    const v = Auth.validate();
    if (!v.ok) logout(v.reason === 'expired' ? 'expired' : 'forced', SESSION_MESSAGES[v.reason] || 'انتهت الجلسة.');
  }

  /* ==================================================================
     15. حالة الاتصال + تثبيت التطبيق + Service Worker
     ================================================================== */
  function updateConnection() {
    const online = navigator.onLine;
    $('connectionStatus').setAttribute('data-status', online ? 'online' : 'offline');
    UI.setText('connectionText', online ? 'متصل - البيانات محفوظة محلياً' : 'غير متصل - يعمل بدون إنترنت');
    UI.show('offlineBanner', !online);
    if (router.page === 'settings') UI.setText('settingsConnection', online ? 'متصل بالإنترنت' : 'غير متصل (يعمل محلياً)');
  }

  const Pwa = {
    deferred: null,
    registration: null,
    supported: 'serviceWorker' in navigator,
    httpContext: /^https?:$/.test(global.location.protocol),

    statusText: function () {
      if (!this.httpContext) return 'غير مفعّل (الملف مفتوح مباشرة file://) - البيانات تعمل محلياً';
      if (!this.supported) return 'المتصفح لا يدعم العمل بدون إنترنت';
      if (this.registration && this.registration.active) return 'مفعّل - التطبيق متاح بدون إنترنت';
      if (this.registration) return 'جارٍ التفعيل...';
      return 'غير مفعّل';
    },

    register: function () {
      const self = this;
      if (!this.supported || !this.httpContext) return;
      navigator.serviceWorker.register('service-worker.js', { scope: './' }).then(function (reg) {
        self.registration = reg;
        reg.addEventListener('updatefound', function () {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              UI.toast('info', 'تحديث متاح', 'يوجد إصدار جديد من التطبيق. سيتم تطبيقه عند إعادة الفتح.', 8000);
              nw.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
        if (router.page === 'settings') UI.setText('swStatus', self.statusText());
      }).catch(function (err) {
        console.warn('تعذّر تسجيل Service Worker', err);
      });
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (router.page === 'settings') UI.setText('swStatus', self.statusText());
      });
    },

    clearCache: function () {
      const tasks = [];
      if (global.caches && caches.keys) {
        tasks.push(caches.keys().then(function (keys) { return Promise.all(keys.map(function (k) { return caches.delete(k); })); }));
      }
      if (this.supported && navigator.serviceWorker.getRegistrations) {
        tasks.push(navigator.serviceWorker.getRegistrations().then(function (regs) { return Promise.all(regs.map(function (r) { return r.unregister(); })); }));
      }
      return Promise.all(tasks).catch(function () { return null; });
    },

    install: function () {
      const self = this;
      if (!self.deferred) {
        UI.toast('info', 'التثبيت غير متاح حالياً', 'استخدم قائمة المتصفح ثم "إضافة إلى الشاشة الرئيسية".');
        return;
      }
      self.deferred.prompt();
      self.deferred.userChoice.then(function (choice) {
        if (choice.outcome === 'accepted') UI.toast('success', 'تم تثبيت التطبيق');
        self.deferred = null;
        UI.show('installPrompt', false);
        UI.show('installAppBtn', false);
      });
    },

    bind: function () {
      const self = this;
      global.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        self.deferred = e;
        const s = DB.getSettings();
        const dismissed = s.installDismissedAt ? (Date.now() - new Date(s.installDismissedAt).getTime()) < 7 * 86400000 : false;
        if (!dismissed) UI.show('installPrompt', true);
        UI.show('installAppBtn', true);
      });
      global.addEventListener('appinstalled', function () {
        self.deferred = null;
        UI.show('installPrompt', false);
        UI.show('installAppBtn', false);
      });
      $('installAccept').addEventListener('click', function () { self.install(); });
      $('installDismiss').addEventListener('click', function () {
        DB.setSettings({ installDismissedAt: new Date().toISOString() });
        UI.show('installPrompt', false);
      });
    }
  };

  /* ==================================================================
     16. ربط الأحداث العامة
     ================================================================== */
  function bindGlobalNavigation() {
    // روابط القائمة الجانبية
    UI.$$('.nav-link[data-page]').forEach(function (link) {
      link.addEventListener('click', function () {
        go(link.getAttribute('data-page'));
      });
    });

    // أي عنصر يحمل data-goto (أزرار سريعة، تنبيهات، روابط)
    document.addEventListener('click', function (e) {
      const el = e.target.closest('[data-goto]');
      if (!el) return;
      e.preventDefault();
      const page = el.getAttribute('data-goto');
      const param = el.getAttribute('data-param');
      const action = el.getAttribute('data-action');
      UI.closeDropdowns();
      if (UI.isModalOpen && UI.isModalOpen()) UI.closeTopModal();
      go(page, param);
      if (action === 'add') {
        setTimeout(function () {
          const map = { teachers: function () { Teachers.openForm(null); }, staff: function () { Staff.openForm(null); }, students: function () { Students.openForm(null); }, schools: function () { Schools.openForm(null); } };
          if (map[page] && router.page === page) map[page]();
        }, 120);
      }
    });

    $('sidebarLogout').addEventListener('click', function () { logout('manual'); });
    $('logoutBtn').addEventListener('click', function () { logout('manual'); });
    $('themeToggle').addEventListener('click', toggleTheme);

    global.addEventListener('hashchange', route);

    // التبويبات
    UI.onTabChange = function (tabsId, tab) {
      if (tabsId === 'sdTabs') Schools.onDetailsTab(tab);
    };
    UI.onThemeChange = rerenderCharts;

    // إعادة رسم المخططات عند تغيير حجم النافذة
    let lastWidth = global.innerWidth;
    global.addEventListener('resize', UI.debounce(function () {
      if (Math.abs(global.innerWidth - lastWidth) < 40) return;
      lastWidth = global.innerWidth;
      rerenderCharts();
    }, 250));

    // التحذير قبل إغلاق الصفحة مع وجود تعديلات
    global.addEventListener('beforeunload', function (e) {
      if (dirtyModule()) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
      return undefined;
    });

    // الاتصال
    global.addEventListener('online', function () {
      updateConnection();
      UI.toast('success', 'تمت استعادة الاتصال');
    });
    global.addEventListener('offline', function () {
      updateConnection();
      UI.toast('warning', 'انقطع الاتصال', 'التطبيق يعمل بدون إنترنت وبياناتك محفوظة محلياً');
    });

    // مزامنة بين التبويبات المفتوحة
    global.addEventListener('storage', function (e) {
      if (e.key === 'sms_database' && Auth.current()) {
        DB.init();
        checkSession();
        refresh();
      }
    });

    // تحديث التاريخ والجلسة دورياً
    setInterval(function () {
      Shell.updateDate();
      checkSession();
    }, 60000);

    // اختصارات لوحة المفاتيح: Ctrl+S للحفظ
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'س')) {
        if (router.page === 'attendance') { e.preventDefault(); Attendance.save(); }
        else if (router.page === 'grades') { e.preventDefault(); Grades.save(); }
      }
    });
  }

  /* ==================================================================
     17. التشغيل
     ================================================================== */
  function hideSplash() {
    const splash = $('splashScreen');
    if (!splash) return;
    splash.classList.add('is-hidden');
    setTimeout(function () { splash.hidden = true; }, 450);
  }

  function boot() {
    try {
      DB.init();
    } catch (err) {
      console.error(err);
      hideSplash();
      alert('تعذّر تحميل قاعدة البيانات المحلية: ' + err.message);
      return;
    }
    UI.applySettings();
    UI.UI_VERSION = DB.APP_VERSION;
    UI.$$('.app-version').forEach(function (el) { el.textContent = DB.APP_VERSION; });
    UI.bindGlobal();
    bindGlobalNavigation();

    // ربط الوحدات مرة واحدة
    [Schools, Principals, Teachers, Staff, Students, Classes, Subjects, Attendance, Grades,
      Reports, AuditLog, SchoolReports, Backup, Profile, Settings, Notifications, Login, Pwa].forEach(function (m) {
      try { m.bind(); } catch (err) { console.error('خطأ في ربط وحدة', err); }
    });

    Shell.updateDate();
    updateConnection();
    Pwa.register();

    const user = Auth.restore();
    if (user) {
      enterApp(false);
    } else {
      $('appShell').hidden = true;
      $('loginScreen').hidden = false;
    }
    setTimeout(hideSplash, 350);
  }

  global.App = {
    go: go,
    refresh: refresh,
    rerenderCharts: rerenderCharts,
    updateCounts: function () { Shell.updateCounts(); },
    logout: logout,
    get page() { return router.page; },
    get param() { return router.param; },
    alerts: { school: schoolAlerts, global: globalAlerts }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
