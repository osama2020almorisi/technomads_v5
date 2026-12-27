document.addEventListener("DOMContentLoaded",async()=>{
 if(document.body.dataset.page==="login")return;
 if(!Auth.guard())return;
 const page=document.body.dataset.page;
 try{window.settingsCache=await API.get("/api/settings")}catch{window.settingsCache={}}
 UI.shell(page==="school-detail"?"schools":page);
 const pf=document.querySelector(".global-print-footer span");if(pf)pf.textContent=window.settingsCache.printFooter||"نظام سنحان التعليمي · مديرية سنحان وبني بهلول";
 const root=document.getElementById("app");
 const fmt=n=>Number(n||0).toLocaleString("ar-YE");
 const stat=(icon,label,value)=>`<div class="card stat"><div class="stat-icon">${icon}</div><div><strong>${fmt(value)}</strong><span>${label}</span></div></div>`;
 const table=(headers,rows)=>`<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows||""}</tbody></table></div>`;
 const can=Auth.canEdit();

 if(page==="dashboard"){
  const [s,e,schools]=await Promise.all([API.get("/api/stats"),API.get("/api/employees"),API.get("/api/schools")]);
  root.innerHTML=UI.title("لوحة التحكم","نظرة شاملة على مؤشرات مدارس وكوادر مديرية سنحان وبني بهلول")+
  `<div class="dashboard-toolbar no-print"><span class="live-hint"><i></i> البيانات محفوظة محلياً على هذا الجهاز</span><button class="btn light" id="refreshDashboard">↻ تحديث البيانات</button></div><div class="grid dashboard-stats"><a class="card stat stat-link" href="./schools.html" title="الانتقال إلى المدارس"> <div class="stat-icon">🏫</div><div><strong>${fmt(s.schools)}</strong><span>إجمالي المدارس · عرض المدارس ←</span></div></a><a class="card stat stat-link" href="./employees.html" title="الانتقال إلى الكوادر"><div class="stat-icon">👥</div><div><strong>${fmt(s.total)}</strong><span>إجمالي الكوادر · عرض الموظفين ←</span></div></a>${stat("👨","الذكور",s.male)}${stat("👩","الإناث",s.female)}</div>
  <div class="grid" style="margin-top:15px">${stat("✅","ثابت",s.fixed)}${stat("🤝","متطوع",s.volunteer)}${stat("🕊️","متقاعد",s.retired)}${stat("📚","المؤهلات المسجلة",Object.keys(s.qualifications||{}).length)}</div>
  <section class="panel"><h3>🏫 المدارس</h3><div class="school-grid">${schools.map(x=>`<article class="card school-card"><h3>${UI.esc(x.schoolName)}</h3><div class="school-meta">رمز المدرسة: ${UI.esc(x.schoolCode)} · ${UI.esc(x.directorate)}</div><div class="mini-stats"><span>👥 ${fmt(x.employeeCount)} موظف</span><span>👨 ${fmt(x.stats.male)}</span><span>👩 ${fmt(x.stats.female)}</span></div><a class="btn small" href="./school-detail.html?code=${encodeURIComponent(x.schoolCode)}">عرض التفاصيل</a></article>`).join("")||UI.empty("🏫","لا توجد مدارس","ابدأ باستيراد ملف بيانات المدارس أو الكوادر.")}</div></section>
  <section class="panel"><h3>📊 توزيع الحالات الوظيفية</h3><div class="chart-grid"><div class="chart-box"><canvas id="statusChart"></canvas></div><div class="chart-box"><canvas id="jobChart"></canvas></div></div></section>`;
  document.getElementById("refreshDashboard")?.addEventListener("click",async e=>{const b=e.currentTarget;b.disabled=true;b.textContent="↻ جارٍ تحديث البيانات";try{await Promise.all([API.get("/api/stats"),API.get("/api/schools"),API.get("/api/employees")]);const reg=await navigator.serviceWorker?.getRegistration();if(reg&&navigator.onLine)await reg.update().catch(()=>{});UI.toast("تم فحص تحديثات التطبيق وقراءة أحدث البيانات المحلية","success");location.reload()}catch(err){b.disabled=false;b.textContent="↻ تحديث البيانات";UI.toast(err.message,"error")}});
  if(window.Chart){new Chart(document.getElementById("statusChart"),{type:"doughnut",data:{labels:Object.keys(s.statuses),datasets:[{data:Object.values(s.statuses)}]},options:{responsive:true,maintainAspectRatio:false}});new Chart(document.getElementById("jobChart"),{type:"bar",data:{labels:Object.keys(s.jobs),datasets:[{label:"عدد الكوادر",data:Object.values(s.jobs)}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:"y"}})}

 // ============ قسم المدارس المطوّر ============
 } else if(page==="schools"){
  let schools=await API.get("/api/schools");
  root.innerHTML=UI.title("إدارة المدارس","استيراد ملف بيانات المدارس · بحث وتصفية وتصدير")+
  `<div class="panel no-print">
    <div class="filters">
      <div class="field"><label>بحث</label><input id="search" placeholder="اسم المدرسة أو الرمز أو العزلة"></div>
      <div class="field"><label>المديرية</label><select id="directorate"><option value="">كل المديريات</option></select></div>
      <div class="field"><label>المرحلة</label><select id="typeFilter"><option value="">كل المراحل</option></select></div>
      <div class="field"><label>الحالة</label><select id="statusFilter"><option value="">كل الحالات</option></select></div>
      <button class="btn" id="export">📥 تصدير Excel</button>
      ${Auth.isAdmin()?'<button class="btn gold" id="importSchoolsBtn">📥 استيراد مدارس (Excel)</button><input type="file" id="schoolsFileInput" accept=".xlsx,.xls" style="display:none">':""}
      <button class="btn gold" onclick="window.print()">🖨️ طباعة</button>
    </div>
    <div id="importResult" style="margin-top:10px"></div>
  </div>
  <div class="panel"><div id="schoolTable"></div></div>`;

  const govSel=document.getElementById("directorate");
  [...new Set(schools.map(x=>x.directorate).filter(Boolean))].forEach(g=>govSel.insertAdjacentHTML("beforeend",`<option>${UI.esc(g)}</option>`));
  const typeSel=document.getElementById("typeFilter");
  [...new Set(schools.map(x=>x.type_name).filter(Boolean))].forEach(t=>typeSel.insertAdjacentHTML("beforeend",`<option>${UI.esc(t)}</option>`));
  const statusSel=document.getElementById("statusFilter");
  [...new Set(schools.map(x=>x.opr_name).filter(Boolean))].forEach(t=>statusSel.insertAdjacentHTML("beforeend",`<option>${UI.esc(t)}</option>`));

  const render=()=>{
    const q=document.getElementById("search").value.toLowerCase();
    const d=govSel.value,ty=typeSel.value,st=statusSel.value;
    const rows=schools.filter(x=>{
      const hay=[x.schoolName,x.schoolCode,x.ozla_name,x.city_name,x.name].join(" ").toLowerCase();
      if(q&&!hay.includes(q))return false;
      if(d&&x.directorate!==d)return false;
      if(ty&&x.type_name!==ty)return false;
      if(st&&x.opr_name!==st)return false;
      return true;
    });
    const headers=["م","اسم المدرسة","الرمز","المحافظة","المديرية","العزلة","القرية","المرحلة","الجنس","الحالة","الإشراف","سنة التشغيل","إجراءات"];
    const body=rows.map((x,i)=>`<tr>
      <td>${i+1}</td>
      <td><b>${UI.esc(x.schoolName||x.name||"—")}</b></td>
      <td>${UI.esc(x.schoolCode||"—")}</td>
      <td>${UI.esc(x.gov_name||"—")}</td>
      <td>${UI.esc(x.dist_name||x.directorate||"—")}</td>
      <td>${UI.esc(x.ozla_name||"—")}</td>
      <td>${UI.esc(x.city_name||"—")}</td>
      <td>${UI.esc(x.type_name||"—")}</td>
      <td>${UI.esc(x.gender_name||"—")}</td>
      <td>${UI.esc(x.opr_name||"—")}</td>
      <td>${UI.esc(x.kind_name||"—")}</td>
      <td>${UI.esc(x.year_work||"—")}</td>
      <td>
        <a class="btn small" href="./school-detail.html?code=${encodeURIComponent(x.schoolCode)}">عرض</a>
        ${Auth.canEdit()?`<button class="btn small" onclick='editSchool(${JSON.stringify({schoolCode:x.schoolCode}).replace(/'/g,"&#39;")})'>تعديل</button>`:""}
      </td>
    </tr>`).join("");
    document.getElementById("schoolTable").innerHTML=table(headers,body)||UI.empty("🏫","لا توجد نتائج","جرّب تغيير كلمات البحث أو استورد ملف المدارس.");
  };
  ["search","directorate","typeFilter","statusFilter"].forEach(id=>document.getElementById(id).addEventListener("input",render));
  render();

  document.getElementById("export").onclick=()=>downloadXlsx(schools.map(x=>({
    "المسلسل":x.id_school||"","اسم المدرسة":x.schoolName||x.name||"","رمز المدرسة":x.schoolCode||"",
    "المحافظة":x.gov_name||"","المديرية":x.dist_name||x.directorate||"","العزلة":x.ozla_name||"",
    "القرية":x.city_name||"","الحي":x.hai_name||"","الحارة":x.mahla_name||"","رقم المبنى":x.no_build||"",
    "الشارع":x.n_street||"","التلفون":x.tel||"","المرحلة":x.type_name||"","الجنس":x.gender_name||"",
    "الفترة":x.shift_name||"","الحالة":x.opr_name||"","الإشراف":x.kind_name||"","سنة التشغيل":x.year_work||"",
    "وجود سور":x.has_wall||"","وجود طريق":x.has_road||"","الكهرباء":x.has_elec||"","المياه":x.has_water||"",
    "الحمامات":x.has_bath||"","غرف صالحة أساسي":x.rooms_good_basic||"","غرف صالحة ثانوي":x.rooms_good_sec||"",
    "غرف ترميم أساسي":x.rooms_repair_basic||"","غرف غير صالحة أساسي":x.rooms_bad_basic||"",
    "إجمالي الطلاب":x.total_students||"","ذكور":x.male_students||"","إناث":x.female_students||"",
    "المعيدين":x.repeaters||"","الأيتام":x.orphans||"","أبناء الشهداء":x.martyrs_children||"",
    "النازحين":x.displaced||"","المعاقين":x.disabled||""
  })),"schools.xlsx");

  const importBtn=document.getElementById("importSchoolsBtn"),fileInput=document.getElementById("schoolsFileInput");
  if(importBtn&&fileInput){
    importBtn.onclick=()=>fileInput.click();
    fileInput.onchange=async e=>{
      if(!e.target.files[0])return;
      const out=document.getElementById("importResult");
      out.innerHTML='<span class="spinner"></span> جارٍ استيراد الملف...';
      try{
        const fd=new FormData();fd.append("file",e.target.files[0]);
        const r=await API.post("/api/import/schools-excel",fd);
        out.innerHTML=`<div class="card"><h3>✅ اكتمل الاستيراد</h3><p>تم استيراد: <b>${r.imported}</b> مدرسة · إجمالي: <b>${r.total}</b></p><p>مكرر: ${r.duplicates} · صفوف غير صالحة: ${r.invalid}</p></div>`;
        UI.toast("تم استيراد المدارس بنجاح","success");
        setTimeout(()=>location.reload(),2000);
      }catch(err){out.textContent="خطأ: "+err.message;UI.toast(err.message,"error")}
      e.target.value="";
    };
  }

 } else if(page==="school-detail"){
  const code=new URLSearchParams(location.search).get("code");const s=await API.get("/api/schools/"+encodeURIComponent(code));
  root.innerHTML=UI.title("🏫 "+UI.esc(s.schoolName),"رمز المدرسة: "+UI.esc(s.schoolCode))+
  `<div class="grid">${stat("👥","إجمالي الكوادر",s.employeeCount)}${stat("👨","الذكور",s.stats.male)}${stat("👩","الإناث",s.stats.female)}${stat("✅","الثابتون",s.stats.fixed)}</div>
  <section class="panel"><div class="filters"><div class="field"><label>بحث داخل المدرسة</label><input id="search" placeholder="اسم أو كود أو هاتف"></div><div class="field"><label>الحالة</label><select id="status"><option value="">الكل</option>${[...new Set(s.staff.map(x=>x.jobStatus))].filter(Boolean).map(x=>`<option>${UI.esc(x)}</option>`).join("")}</select></div><div class="field"><label>الجنس</label><select id="gender"><option value="">الكل</option><option>ذكر</option><option>أنثى</option><option>انثى</option></select></div><button class="btn" id="xlsx">📥 Excel</button>${can?'<button class="btn gold" id="add">➕ إضافة موظف</button>':""}</div><div id="staffTable"></div></section>`;
  const render=()=>{const q=document.getElementById("search").value.toLowerCase(),st=document.getElementById("status").value,g=document.getElementById("gender").value;let rows=s.staff.filter(e=>(e.fullName+" "+e.employeeCode+" "+e.phone).toLowerCase().includes(q)&&(!st||e.jobStatus===st)&&(!g||e.gender===g));document.getElementById("staffTable").innerHTML=table(["م","الاسم الثلاثي","الكود","الوظيفة","الحالة","الجنس","الهاتف","المؤهل"],rows.map((e,i)=>`<tr><td>${i+1}</td><td>${UI.esc(e.fullName)}</td><td>${UI.esc(e.employeeCode)}</td><td>${UI.esc(e.jobTitle)}</td><td>${UI.esc(e.jobStatus)}</td><td>${UI.esc(e.gender)}</td><td>${UI.esc(e.phone)}</td><td>${UI.esc(e.qualification)}</td></tr>`).join(""))};["search","status","gender"].forEach(id=>document.getElementById(id).addEventListener("input",render));render();
  document.getElementById("xlsx").onclick=()=>downloadXlsx(s.staff.map(e=>({الاسم:e.fullName,الكود:e.employeeCode,الوظيفة:e.jobTitle,الحالة:e.jobStatus,الجنس:e.gender,الهاتف:e.phone,المؤهل:e.qualification})),"school-staff.xlsx");
  document.getElementById("add")?.addEventListener("click",()=>employeeModal({schoolCode:s.schoolCode,schoolName:s.schoolName}));

 } else if(page==="employees"){
  const [all,schools]=await Promise.all([API.get("/api/employees"),API.get("/api/schools")]);let currentPage=1;const per=20;
  root.innerHTML=UI.title("إدارة الكوادر التربوية","بحث متقدم وإدارة بيانات الموظفين")+
  `<section class="panel"><div class="filters"><div class="field"><label>بحث</label><input id="q" placeholder="الاسم أو الكود أو الهاتف"></div><div class="field"><label>المدرسة</label><select id="school"><option value="">كل المدارس</option>${schools.map(s=>`<option value="${UI.esc(s.schoolCode)}">${UI.esc(s.schoolName)}</option>`).join("")}</select></div><div class="field"><label>الحالة الوظيفية</label><select id="status"><option value="">الكل</option>${[...new Set(all.map(e=>e.jobStatus))].filter(Boolean).map(x=>`<option>${UI.esc(x)}</option>`).join("")}</select></div><div class="field"><label>الجنس</label><select id="gender"><option value="">الكل</option><option>ذكر</option><option>أنثى</option><option>انثى</option></select></div><button class="btn" id="export">📥 تصدير Excel</button>${can?'<button class="btn gold" id="add">➕ إضافة موظف</button>':""}</div><div id="employeeTable"></div><div id="pages" class="pagination"></div></section>`;
  const render=()=>{const q=document.getElementById("q").value.toLowerCase(),sc=document.getElementById("school").value,st=document.getElementById("status").value,g=document.getElementById("gender").value;const rows=all.filter(e=>(e.fullName+" "+e.employeeCode+" "+e.phone).toLowerCase().includes(q)&&(!sc||e.schoolCode===sc)&&(!st||e.jobStatus===st)&&(!g||e.gender===g));window.__sanhanPrintEmployees=()=>{document.getElementById("employeeTable").innerHTML=table(["م","الاسم","المدرسة","الكود","الوظيفة","الحالة","الجنس","الهاتف"],rows.map((e,i)=>`<tr><td>${i+1}</td><td>${UI.esc(e.fullName)}</td><td>${UI.esc(e.schoolName)}</td><td>${UI.esc(e.employeeCode)}</td><td>${UI.esc(e.jobTitle)}</td><td>${UI.esc(e.jobStatus)}</td><td>${UI.esc(e.gender)}</td><td>${UI.esc(e.phone)}</td></tr>`).join(""));document.getElementById("pages").style.display="none"};const pages=Math.max(1,Math.ceil(rows.length/per));currentPage=Math.min(currentPage,pages);document.getElementById("employeeTable").innerHTML=table(["م","الاسم","المدرسة","الكود","الوظيفة","الحالة","الجنس","الهاتف",...(can?["إجراءات"]:[])],rows.slice((currentPage-1)*per,currentPage*per).map((e,i)=>`<tr><td>${(currentPage-1)*per+i+1}</td><td>${UI.esc(e.fullName)}</td><td>${UI.esc(e.schoolName)}</td><td>${UI.esc(e.employeeCode)}</td><td>${UI.esc(e.jobTitle)}</td><td>${UI.esc(e.jobStatus)}</td><td>${UI.esc(e.gender)}</td><td>${UI.esc(e.phone)}</td>${can?`<td><button class="btn small" onclick='employeeModal(${JSON.stringify(e).replace(/'/g,"&#39;")})'>تعديل</button> ${Auth.isAdmin()?`<button class="btn danger small" onclick="deleteEmployee('${e.id}')">حذف</button>`:""}</td>`:""}</tr>`).join(""))||UI.empty("👥","لا توجد سجلات","لم يتم العثور على موظفين مطابقين.");document.getElementById("pages").innerHTML=Array.from({length:pages},(_,i)=>`<button class="${i+1===currentPage?"active":""}" data-page="${i+1}">${i+1}</button>`).join("");document.querySelectorAll("#pages button").forEach(b=>b.onclick=()=>{currentPage=+b.dataset.page;render()})};
  ["q","school","status","gender"].forEach(id=>document.getElementById(id).addEventListener("input",()=>{currentPage=1;render()}));render();window.addEventListener("beforeprint",()=>window.__sanhanPrintEmployees?.());window.addEventListener("afterprint",()=>{document.getElementById("pages").style.display="";render()});
  document.getElementById("export").onclick=()=>downloadXlsx(all.map(e=>({الاسم:e.fullName,المدرسة:e.schoolName,الكود:e.employeeCode,الوظيفة:e.jobTitle,الحالة:e.jobStatus,الجنس:e.gender,الهاتف:e.phone,المؤهل:e.qualification})),"employees.xlsx");
  document.getElementById("add")?.addEventListener("click",()=>employeeModal({}));
  window.deleteEmployee=async id=>{if(!confirm("هل أنت متأكد من حذف الموظف؟"))return;try{await API.delete("/api/employees/"+id);UI.toast("تم حذف الموظف","success");location.reload()}catch(e){UI.toast(e.message,"error")}};

 } else if(page==="reports"){
  const [s,e]=await Promise.all([API.get("/api/stats"),API.get("/api/employees")]);
  root.innerHTML=UI.title("التقارير والإحصائيات","تقارير تفصيلية للكوادر التربوية")+
  `<div class="dashboard-toolbar no-print"><span class="live-hint"><i></i> إحصائيات محدثة من التخزين المحلي</span><button class="btn light" id="refreshReports">↻ تحديث البيانات</button></div><div class="grid dashboard-stats"><a class="card stat stat-link" href="./schools.html"><div class="stat-icon">🏫</div><div><strong>${fmt(s.schools)}</strong><span>إجمالي المدارس · عرض المدارس ←</span></div></a><a class="card stat stat-link" href="./employees.html"><div class="stat-icon">👥</div><div><strong>${fmt(s.total)}</strong><span>إجمالي الكوادر · عرض الموظفين ←</span></div></a>${stat("👨","الذكور",s.male)}${stat("👩","الإناث",s.female)}</div><section class="panel"><h3>التقرير حسب الحالة الوظيفية</h3>${table(["الحالة","العدد"],Object.entries(s.statuses).map(([k,v])=>`<tr><td>${UI.esc(k)}</td><td>${fmt(v)}</td></tr>`).join(""))}</section><section class="panel"><h3>التقرير حسب الوظيفة</h3>${table(["الوظيفة","العدد"],Object.entries(s.jobs).map(([k,v])=>`<tr><td>${UI.esc(k)}</td><td>${fmt(v)}</td></tr>`).join(""))}</section><section class="panel"><h3>التقرير حسب المؤهل</h3>${table(["المؤهل","العدد"],Object.entries(s.qualifications).map(([k,v])=>`<tr><td>${UI.esc(k)}</td><td>${fmt(v)}</td></tr>`).join(""))}</section><div class="no-print"><button class="btn" onclick="window.print()">🖨️ طباعة التقرير العام</button></div>`;
  document.getElementById("refreshReports")?.addEventListener("click",async e=>{e.currentTarget.disabled=true;try{await Promise.all([API.get("/api/stats"),API.get("/api/employees")]);const reg=await navigator.serviceWorker?.getRegistration();if(reg&&navigator.onLine)await reg.update().catch(()=>{});UI.toast("تم فحص التحديثات وقراءة أحدث البيانات المحلية","success");location.reload()}catch(err){e.currentTarget.disabled=false;UI.toast(err.message,"error")}});

 } else if(page==="backups"){
  root.innerHTML=UI.title("النسخ الاحتياطي","إنشاء نسخ JSON واستعادة البيانات")+
  `<section class="panel"><div class="toolbar"><button class="btn gold" id="create">💾 إنشاء نسخة الآن</button><button class="btn light" id="export">📤 تصدير كامل JSON</button></div><div id="backupTable"></div></section><section class="panel"><h3>استيراد ملف Excel للكوادر</h3><p class="muted">الأعمدة المتوقعة من A إلى N، ويجب أن يكون الصف الأول للعناوين.</p><form id="importForm" class="toolbar"><input type="file" name="file" accept=".xlsx,.xls" required><button class="btn">📥 استيراد Excel</button></form><div id="importResult"></div></section><section class="panel"><h3>استيراد ملف Excel للمدارس</h3><p class="muted">يدعم العناوين متعددة المستويات (الإطار العام / البيانات الجغرافية ...)</p><form id="importSchoolsForm" class="toolbar"><input type="file" name="file" accept=".xlsx,.xls" required><button class="btn gold">📥 استيراد مدارس</button></form><div id="importSchoolsResult"></div></section><section class="panel"><h3>استعادة نسخة JSON خارجية</h3><p class="muted">اختر نسخة سبق تصديرها من النظام. سيتم حفظ نسخة احتياطية من البيانات الحالية قبل الاستبدال.</p><form id="jsonImportForm" class="toolbar"><input type="file" name="file" accept=".json,application/json" required><button class="btn danger">استعادة ملف JSON</button></form><div id="jsonImportResult"></div></section>`;
  const load=async()=>{const list=await API.get("/api/backups");document.getElementById("backupTable").innerHTML=table(["اسم النسخة","الحجم","التاريخ","إجراء"],list.map(b=>`<tr><td>${UI.esc(b.name)}</td><td>${(b.size/1024).toFixed(1)} KB</td><td>${new Date(b.createdAt).toLocaleString("ar-YE")}</td><td><button class="btn danger small" onclick="restoreBackup('${UI.esc(b.name)}')">استعادة</button></td></tr>`).join(""))||UI.empty("💾","لا توجد نسخ","أنشئ أول نسخة احتياطية الآن.")};await load();
  document.getElementById("create").onclick=async()=>{try{await API.post("/api/backups",{});UI.toast("تم إنشاء النسخة","success");load()}catch(e){UI.toast(e.message,"error")}};
  document.getElementById("export").onclick=async()=>{try{const data=await API.get("/api/export/json?type=all");const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="sanhan-all-backup.json";a.click();URL.revokeObjectURL(url)}catch(e){UI.toast(e.message,"error")}};
  window.restoreBackup=async name=>{if(!confirm("سيتم استبدال البيانات الحالية بالنسخة المحددة. هل تريد المتابعة؟"))return;try{await API.post("/api/backups/restore",{name});UI.toast("تمت الاستعادة","success");load()}catch(e){UI.toast(e.message,"error")}};
  document.getElementById("importForm").onsubmit=async ev=>{ev.preventDefault();const fd=new FormData(ev.target);const out=document.getElementById("importResult");out.innerHTML='<span class="spinner"></span> جارٍ استيراد الملف...';try{const r=await API.post("/api/import/excel",fd);out.innerHTML=`<div class="card"><h3>اكتمل الاستيراد</h3><p>تم استيراد: <b>${r.imported}</b> موظف · مدارس: <b>${r.schools}</b> · إجمالي الكوادر: <b>${r.employees}</b></p><p>مكرر: ${r.duplicates} · صفوف غير صالحة: ${r.invalid}</p><ul>${r.schoolList.map(s=>`<li>${UI.esc(s.schoolName)} (${UI.esc(s.schoolCode)}): ${s.count}</li>`).join("")}</ul></div>`;UI.toast("اكتمل الاستيراد بنجاح","success");load()}catch(e){out.textContent=e.message;UI.toast(e.message,"error")}};
  document.getElementById("importSchoolsForm").onsubmit=async ev=>{ev.preventDefault();const fd=new FormData(ev.target);const out=document.getElementById("importSchoolsResult");out.innerHTML='<span class="spinner"></span> جارٍ استيراد الملف...';try{const r=await API.post("/api/import/schools-excel",fd);out.innerHTML=`<div class="card"><h3>✅ اكتمل استيراد المدارس</h3><p>تم استيراد: <b>${r.imported}</b> مدرسة · إجمالي: <b>${r.total}</b></p><p>مكرر: ${r.duplicates} · صفوف غير صالحة: ${r.invalid}</p></div>`;UI.toast("تم استيراد المدارس بنجاح","success");load()}catch(e){out.textContent=e.message;UI.toast(e.message,"error")}};
  document.getElementById("jsonImportForm").onsubmit=async ev=>{ev.preventDefault();if(!confirm("سيتم استبدال بيانات المدارس والموظفين الحالية. هل أنشأت نسخة احتياطية أو تريد المتابعة؟"))return;const out=document.getElementById("jsonImportResult");try{const r=await API.post("/api/backups/import",new FormData(ev.target));out.textContent=`تمت الاستعادة. المدارس: ${r.schools}، الموظفون: ${r.employees}`;UI.toast("تمت استعادة النسخة بنجاح","success");load()}catch(e){out.textContent=e.message;UI.toast(e.message,"error")}};

 } else if(page==="users"){
  const load=async()=>{const users=await API.get("/api/users");root.innerHTML=UI.title("إدارة المستخدمين","إضافة الحسابات وتحديد الأدوار والصلاحيات")+
  `<section class="panel"><button class="btn gold" id="add">➕ إضافة مستخدم</button><div style="margin-top:15px">${table(["الاسم","اسم المستخدم","الدور","الحالة","آخر دخول","إجراء"],users.map(u=>`<tr><td>${UI.esc(u.name)}</td><td>${UI.esc(u.username)}</td><td>${UI.esc(u.role)}</td><td>${u.active?"نشط":"معطل"}</td><td>${u.lastLogin?new Date(u.lastLogin).toLocaleString("ar-YE"):"لم يسجل"}</td><td><button class="btn small" onclick="editUser('${u.id}','${UI.esc(u.role)}',${u.active})">تعديل</button> <button class="btn danger small" onclick="removeUser('${u.id}')">حذف</button></td></tr>`).join(""))}</div></section>`;
  document.getElementById("add").onclick=()=>userModal();};await load();
  window.userModal=async()=>{const name=prompt("اسم المستخدم الظاهر");if(name===null)return;const username=prompt("اسم الدخول");if(!username)return;const password=prompt("كلمة المرور (8 أحرف على الأقل)");if(!password)return;const role=prompt("الدور: admin أو manager أو viewer","viewer");try{await API.post("/api/users",{name,username,password,role});UI.toast("تمت إضافة المستخدم","success");location.reload()}catch(e){UI.toast(e.message,"error")}};
  window.editUser=async(id,role,active)=>{const r=prompt("الدور: admin أو manager أو viewer",role);if(!r)return;const a=confirm("هل تريد أن يكون الحساب نشطاً؟");try{await API.put("/api/users/"+id,{role:r,active:a});UI.toast("تم التحديث","success");location.reload()}catch(e){UI.toast(e.message,"error")}};
  window.removeUser=async id=>{if(!confirm("حذف المستخدم؟"))return;try{await API.delete("/api/users/"+id);location.reload()}catch(e){UI.toast(e.message,"error")}};

 } else if(page==="audit"){
  const rows=await API.get("/api/audit-log");root.innerHTML=UI.title("سجل العمليات","تتبع تسجيل الدخول والتغييرات الإدارية")+
  `<section class="panel">${table(["المستخدم","العملية","التفاصيل","التاريخ"],rows.map(x=>`<tr><td>${UI.esc(x.name)} (${UI.esc(x.username)})</td><td><span class="badge">${UI.esc(x.action)}</span></td><td>${UI.esc(x.details)}</td><td>${new Date(x.createdAt).toLocaleString("ar-YE")}</td></tr>`).join(""))}</section>`;

 } else if(page==="settings"){
  const s=await API.get("/api/settings");
  root.innerHTML=UI.title("إعدادات النظام","تخصيص هوية النظام وترويسة الطباعة")+
  `<section class="panel"><form id="settingsForm"><div class="field"><label>اسم النظام</label><input name="systemName" value="${UI.esc(s.systemName)}"></div><div class="field"><label>اسم المديرية</label><input name="directorate" value="${UI.esc(s.directorate)}"></div>${[0,1,2].map(i=>`<div class="field"><label>سطر الترويسة ${i+1}</label><input name="h${i}" value="${UI.esc(s.headerLines?.[i]||"")}"></div>`).join("")}<div class="field"><label>تذييل الطباعة</label><input name="printFooter" value="${UI.esc(s.printFooter)}"></div><button class="btn" style="margin-top:15px">💾 حفظ الإعدادات</button></form><hr><h3>المظهر والألوان</h3><p class="muted">يمكنك تغيير الوضع الفاتح والداكن وألوان الواجهة من الزر ◈ أعلى الشاشة. يتم حفظ الاختيار على هذا الجهاز.</p><div class="appearance-settings"><button type="button" class="btn light" onclick="localStorage.setItem('sanhan_theme','light');location.reload()">☀ الوضع الفاتح</button><button type="button" class="btn light" onclick="localStorage.setItem('sanhan_theme','dark');location.reload()">☾ الوضع الداكن</button><button type="button" class="btn light" onclick="localStorage.setItem('sanhan_palette','teal');location.reload()">استعادة اللون الافتراضي</button></div><hr><h3>شعار النظام</h3><form id="logoForm"><input type="file" name="file" accept="image/png,image/jpeg,image/webp" required><button class="btn">رفع الشعار</button></form>${s.logo?`<img src="${UI.esc(API.url(s.logo))}" style="max-width:120px;margin-top:15px">`:""}</section>`;
  document.getElementById("settingsForm").onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.target);try{await API.put("/api/settings",{systemName:f.get("systemName"),directorate:f.get("directorate"),headerLines:[f.get("h0"),f.get("h1"),f.get("h2")],printFooter:f.get("printFooter")});UI.toast("تم حفظ الإعدادات","success")}catch(e){UI.toast(e.message,"error")}};
  document.getElementById("logoForm").onsubmit=async ev=>{ev.preventDefault();try{await API.post("/api/settings/logo",new FormData(ev.target));UI.toast("تم رفع الشعار","success");location.reload()}catch(e){UI.toast(e.message,"error")}};
 }
});

/* ============ دوال مساعدة عامة ============ */
function downloadXlsx(rows,name){
  if(!window.XLSX){UI.toast("مكتبة Excel غير متاحة حالياً","error");return}
  const ws=XLSX.utils.json_to_sheet(rows),wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,"البيانات");
  XLSX.writeFile(wb,name);
}

/* ============ نموذج الموظف (الأصلي) ============ */
function employeeModal(employee){
  const fields=[
    ["fullName","الاسم الثلاثي"],["employeeCode","الكود"],["financialNumber","الرقم المالي"],
    ["schoolName","اسم المدرسة"],["schoolCode","رمز المدرسة"],["phone","الهاتف"],
    ["gender","الجنس"],["jobStatus","الحالة الوظيفية"],["jobTitle","الوظيفة"],
    ["qualification","المؤهل"],["directorate","المديرية"]
  ];
  const html=`<div class="modal-backdrop show" id="empModal"><div class="modal"><h3>${employee.id?"تعديل موظف":"إضافة موظف"}</h3><form id="empForm">${fields.map(([k,l])=>`<div class="field"><label>${l}</label><input name="${k}" value="${UI.esc(employee[k]||"")}" ${["fullName","schoolCode"].includes(k)?"required":""}></div>`).join("")}<div class="actions" style="margin-top:16px"><button class="btn">حفظ</button><button type="button" class="btn light" onclick="document.getElementById('empModal').remove()">إلغاء</button></div></form></div></div>`;
  document.body.insertAdjacentHTML("beforeend",html);
  document.getElementById("empForm").onsubmit=async ev=>{
    ev.preventDefault();
    const data=Object.fromEntries(new FormData(ev.target));
    try{
      if(employee.id)await API.put("/api/employees/"+employee.id,data);
      else await API.post("/api/employees",data);
      UI.toast("تم حفظ بيانات الموظف","success");
      location.reload();
    }catch(e){UI.toast(e.message,"error")}
  };
}

/* ============ ✅ نموذج تعديل مدرسة بكل الحقول (جديد) ============ */
window.editSchool = async function(ref){
  const code = ref.schoolCode || ref.id;
  try{
    const s = await API.get("/api/schools/" + encodeURIComponent(code));
    const fields = [
      ["name","اسم المدرسة"],["id_school","المسلسل"],
      ["gov_name","المحافظة"],["dist_name","المديرية"],["ozla_name","العزلة"],
      ["city_name","المدينة/القرية"],["hai_name","الحي"],["mahla_name","الحارة/المحلة"],
      ["admu_name","الحالة الحضرية"],["no_build","رقم المبنى"],["no_school","عدد المدارس بالمبنى"],
      ["n_street","اسم الشارع"],["tel","التلفون"],
      ["type_name","المرحلة"],["gender_name","الجنس"],["shift_name","الفترة"],
      ["opr_name","حالة التشغيل"],["kind_name","جهة الإشراف"],["year_work","سنة التشغيل"],
      ["has_wall","وجود سور"],["wall_complete","اكتمال السور"],["has_road","وجود طريق"],["road_type","نوع الطريق"],
      ["has_elec","توفر الكهرباء"],["elec_source","مصدر الكهرباء"],["has_water","توفر المياه"],["water_source","مصدر المياه"],
      ["has_bath","وجود حمامات"],["bath_male","حمامات ذكور"],["bath_female","حمامات إناث"],["bath_mixed","حمامات مختلط"],
      ["rooms_prev_basic","غرف سابقة أساسي"],["rooms_prev_sec","غرف سابقة ثانوي"],["rooms_prev_serv","غرف سابقة خدمية"],
      ["rooms_add_basic","غرف مضافة أساسي"],["rooms_add_sec","غرف مضافة ثانوي"],["rooms_add_serv","غرف مضافة خدمية"],
      ["rooms_good_basic","غرف صالحة أساسي"],["rooms_good_sec","غرف صالحة ثانوي"],["rooms_good_serv","غرف صالحة خدمية"],
      ["rooms_repair_basic","غرف ترميم أساسي"],["rooms_repair_sec","غرف ترميم ثانوي"],["rooms_repair_serv","غرف ترميم خدمية"],
      ["rooms_bad_basic","غرف غير صالحة أساسي"],["rooms_bad_sec","غرف غير صالحة ثانوي"],["rooms_bad_serv","غرف غير صالحة خدمية"],
      ["seats_prev_double","مقاعد سابقة مزدوجة"],["seats_prev_single","مقاعد سابقة مفردة"],
      ["lab_prev_sci","معمل علوم سابق"],["lab_prev_comp","معمل حاسوب سابق"],["boards_prev","سبورات سابقة"],
      ["total_students","إجمالي الطلاب"],["male_students","الطلاب الذكور"],["female_students","الطلاب الإناث"],
      ["repeaters","المعيدين"],["orphans","الأيتام"],["martyrs_children","أبناء الشهداء"],["displaced","النازحين"],["disabled","المعاقين"]
    ];
    const html = `<div class="modal-backdrop show" id="schoolModal"><div class="modal" style="max-width:900px">
      <h3>تعديل بيانات المدرسة: ${UI.esc(s.schoolName||s.name||"")}</h3>
      <form id="schoolForm">
        <div class="form-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">
          ${fields.map(([k,l]) => `<div class="field"><label>${l}</label><input name="${k}" value="${UI.esc(s[k]||"")}"></div>`).join("")}
        </div>
        <div class="actions" style="margin-top:16px">
          <button class="btn">حفظ</button>
          <button type="button" class="btn light" onclick="document.getElementById('schoolModal').remove()">إلغاء</button>
        </div>
      </form>
    </div></div>`;
    document.body.insertAdjacentHTML("beforeend", html);
    document.getElementById("schoolForm").onsubmit = async ev => {
      ev.preventDefault();
      const data = Object.fromEntries(new FormData(ev.target));
      try{
        await API.put("/api/schools/" + encodeURIComponent(s.schoolCode), data);
        UI.toast("تم حفظ بيانات المدرسة","success");
        document.getElementById("schoolModal").remove();
        location.reload();
      }catch(err){ UI.toast(err.message,"error"); }
    };
  }catch(err){ UI.toast(err.message,"error"); }
};