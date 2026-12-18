window.UI={
 toast(message,type="info"){
  let wrap=document.querySelector(".toast-wrap");if(!wrap){wrap=document.createElement("div");wrap.className="toast-wrap";document.body.append(wrap)}
  const el=document.createElement("div");el.className="toast "+type;el.setAttribute("role","status");el.textContent=message;wrap.append(el);setTimeout(()=>el.remove(),3400)
 },
 esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))},
 nav(active){
  const links=[["dashboard","⌂","الرئيسية","dashboard.html"],["schools","▦","المدارس","schools.html"],["employees","♙","الكوادر","employees.html"],["reports","▤","التقارير","reports.html"],["backups","◫","النسخ","backups.html"],["settings","⚙","الإعدادات","settings.html"]];
  return `<nav class="bottom-nav no-print" aria-label="التنقل الرئيسي"><div class="bottom-nav-inner">${links.map(x=>`<a class="nav-link ${x[0]===active?"active":""}" ${x[0]===active?'aria-current="page"':''} href="${x[3]}"><span class="nav-icon" aria-hidden="true">${x[1]}</span><span class="nav-label">${x[2]}</span></a>`).join("")}</div></nav>`
 },
 header(){
  const u=Auth.user();const admin=u?.role==="admin";
  return `<header class="app-header no-print"><div class="header-capsule"><a class="brand" href="./dashboard.html" aria-label="الرئيسية"><span class="brand-mark"><span>س</span></span><span class="brand-copy"><strong>نظام سنحان التعليمي</strong><small>إدارة المدارس والكوادر التربوية</small></span></a><div class="header-tools"><span class="connection-state" id="connectionState"><i></i><span>محلي · جاهز</span></span>${admin?`<a class="header-shortcut" href="./users.html" title="إدارة المستخدمين">♙ <span>المستخدمون</span></a><a class="header-shortcut" href="./audit.html" title="سجل العمليات">◷ <span>السجل</span></a>`:""}<span class="user-chip"><span class="user-avatar">${UI.esc((u?.name||"م").trim().charAt(0))}</span><span class="user-name" id="userName">${UI.esc(u?.name||"")}</span></span><button class="logout-btn" onclick="Auth.logout()" title="تسجيل الخروج"><span>⇥</span><span class="logout-text">خروج</span></button></div></div></header>`
 },
 shell(active){
  document.body.insertAdjacentHTML("afterbegin",this.header());
  document.body.insertAdjacentHTML("beforeend",this.nav(active));
  document.body.insertAdjacentHTML("beforeend",'<div class="toast-wrap" aria-live="polite"></div>');
  if(!document.querySelector(".global-print-footer"))document.body.insertAdjacentHTML("beforeend",this.printFoot().replace('print-footer','print-footer global-print-footer'));
  const state=document.getElementById("connectionState");
  const update=()=>{if(!state)return;state.classList.toggle("offline",!navigator.onLine);state.querySelector("span").textContent=navigator.onLine?"محلي · متصل":"وضع دون إنترنت"};
  update();window.addEventListener("online",update);window.addEventListener("offline",update);
 },
 title(title,sub=""){
  return `${this.printHead(title)}<div class="page-title"><div class="title-copy"><span class="eyebrow">الإدارة التعليمية · سنحان وبني بهلول</span><h2>${title}</h2><p>${sub}</p></div><div class="actions no-print"><button class="btn print-action" onclick="window.print()"><span>▤</span> طباعة</button></div></div>`
 },
 empty(icon,title,desc,button=""){return `<div class="empty"><div class="empty-icon">${icon}</div><h3>${title}</h3><p>${desc}</p>${button}</div>`},
 printHead(title){
  const s=window.settingsCache||{};const lines=s.headerLines||["الجمهورية اليمنية - وزارة التربية والتعليم","مديرية سنحان وبني بهلول - الإدارة العامة","نظام إدارة المدارس والكوادر التربوية"];
  return `<section class="print-head"><div class="print-emblem">${s.logo?`<img src="${UI.esc(s.logo)}" alt="شعار النظام">`:`<b>س</b>`}</div><div class="print-authority">${lines.map(x=>`<div>${UI.esc(x)}</div>`).join("")}</div><div class="print-meta"><span>تاريخ الطباعة: ${new Date().toLocaleDateString("ar-YE")}</span><span>الوقت: ${new Date().toLocaleTimeString("ar-YE",{hour:"2-digit",minute:"2-digit"})}</span></div><h2>${UI.esc(title)}</h2></section>`
 },
 printFoot(){return `<footer class="print-footer"><span>${UI.esc(window.settingsCache?.printFooter||"نظام سنحان التعليمي · مديرية سنحان وبني بهلول")}</span><span>اعتماد الإدارة: ____________________</span></footer>`}
};
