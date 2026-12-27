/* Offline data layer: IndexedDB replaces the former Express API. */
(() => {
 const DB='sanhan-education-local', VERSION=1;
 const defaults={schools:[],employees:[],users:[],audit:[],settings:{systemName:'نظام سنحان التعليمي',directorate:'مديرية سنحان وبني بهلول',headerLines:['الجمهورية اليمنية - وزارة التربية والتعليم','مديرية سنحان وبني بهلول - الإدارة العامة','نظام إدارة المدارس والكوادر التربوية'],printFooter:'نظام سنحان التعليمي - 1448هـ',logo:''},backups:[]};
 let dbPromise;
 function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open(DB,VERSION);r.onupgradeneeded=()=>{const d=r.result;Object.keys(defaults).forEach(k=>{if(!d.objectStoreNames.contains(k))d.createObjectStore(k)});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});return dbPromise}
 async function get(key){const d=await db();return new Promise((res,rej)=>{const r=d.transaction(key).objectStore(key).get('data');r.onsuccess=()=>res(r.result===undefined?structuredClone(defaults[key]):r.result);r.onerror=()=>rej(r.error)})}
 async function set(key,value){const d=await db();return new Promise((res,rej)=>{const t=d.transaction(key,'readwrite');t.objectStore(key).put(value,'data');t.oncomplete=()=>res(value);t.onerror=()=>rej(t.error)})}
 const uid=()=>crypto.randomUUID?crypto.randomUUID():`id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
 const clean=v=>String(v??'').trim();
 async function digest(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
 function token(){return localStorage.getItem('sanhan_token')}
 async function current(){const id=localStorage.getItem('sanhan_user_id');return (await get('users')).find(u=>u.id===id&&u.active)||null}
 async function log(action,details=''){const rows=await get('audit'),u=await current();rows.unshift({id:uid(),username:u?.username||'system',name:u?.name||'النظام',action,details:String(details),createdAt:new Date().toISOString()});await set('audit',rows.slice(0,10000))}
 function employeeStats(rows){const count=f=>rows.filter(f).length;return{total:rows.length,male:count(e=>/ذكر|male/i.test(e.gender)),female:count(e=>/انثى|أنثى|female/i.test(e.gender)),fixed:count(e=>/ثابت/i.test(e.jobStatus)),volunteer:count(e=>/متطوع/i.test(e.jobStatus)),retired:count(e=>/متقاعد/i.test(e.jobStatus))}}
 function schoolStats(s,employees){const rows=employees.filter(e=>e.schoolCode===s.schoolCode);return{...s,employees:rows.map(e=>e.id),employeeCount:rows.length,stats:employeeStats(rows)}}
 async function syncSchools(){const em=await get('employees'),old=await get('schools'),map=new Map();for(const e of em){if(!e.schoolCode)continue;if(!map.has(e.schoolCode))map.set(e.schoolCode,{schoolCode:e.schoolCode,schoolName:e.schoolName||'مدرسة غير مسماة',directorate:e.directorateAfter||e.directorate||'سنحان وبني بهلول',createdAt:new Date().toISOString()});if(e.schoolName)map.get(e.schoolCode).schoolName=e.schoolName;}const oldMap=new Map(old.map(s=>[s.schoolCode,s]));await set('schools',[...map.values()].map(s=>({...s,createdAt:oldMap.get(s.schoolCode)?.createdAt||s.createdAt})));}
 async function snapshot(){return{createdAt:new Date().toISOString(),schools:await get('schools'),employees:await get('employees'),settings:await get('settings'),users:(await get('users')).map(({passwordHash,...u})=>u)}}
 async function backup(label='manual'){const b=await get('backups'),snap=await snapshot(),name=`${new Date().toISOString().replace(/[:.]/g,'-')}_${label}.json`;b.unshift({name,createdAt:snap.createdAt,data:snap});await set('backups',b.slice(0,30));return name}
 async function initialize(){const users=await get('users');if(!users.length){users.push({id:uid(),username:'admin',name:'مدير النظام',passwordHash:await digest('admin123'),role:'admin',active:true,lastLogin:null,createdAt:new Date().toISOString()});await set('users',users)}if(!localStorage.getItem('sanhan_local_install'))localStorage.setItem('sanhan_local_install','1')}

 // ============ تطبيع العناوين + مطابقة مرنة ============
 function normalizeHeader(h){return String(h??'').replace(/[\u064B-\u0652]/g,'').replace(/\s+/g,' ').replace(/[–—]/g,'-').trim()}
 function findKey(map,header){const h=normalizeHeader(header);if(map[h])return map[h];for(const k in map){const nk=normalizeHeader(k);if(h.includes(nk)||nk.includes(h))return map[k]}return null}

 const API={base:()=>'',url:p=>p,token,
 async request(url,options={}){await initialize();const method=(options.method||'GET').toUpperCase(),u=new URL(url,location.href),p=u.pathname.replace(/\/$/,'')||'/',parts=p.split('/').filter(Boolean),body=options.body;const logged=!!token();
 if(p==='/api/auth/login'&&method==='POST'){const data=JSON.parse(body||'{}'),users=await get('users'),user=users.find(x=>x.username===clean(data.username)&&x.active);if(!user||user.passwordHash!==await digest(String(data.password||'')))throw Error('اسم المستخدم أو كلمة المرور غير صحيحة');user.lastLogin=new Date().toISOString();await set('users',users);localStorage.setItem('sanhan_user_id',user.id);localStorage.setItem('sanhan_user',JSON.stringify({id:user.id,username:user.username,name:user.name,role:user.role,lastLogin:user.lastLogin}));localStorage.setItem('sanhan_token','LOCAL-'+user.id);await log('LOGIN','تسجيل دخول ناجح');return{token:token(),user:JSON.parse(localStorage.getItem('sanhan_user'))}}
 if(p==='/api/health')return{ok:true,mode:'offline-local'};
 if(p==='/api/settings'&&method==='GET')return get('settings');
 if(p==='/api/auth/me'){const u=await current();if(!u)throw Error('يلزم تسجيل الدخول');return u}
 if(!logged)throw Error('يرجى تسجيل الدخول أولاً');
 const me=await current();if(!me)throw Error('الجلسة غير صالحة، سجل الدخول مجدداً');
 const admin=me.role==='admin',manager=['admin','manager'].includes(me.role);const requireAdmin=()=>{if(!admin)throw Error('هذه العملية متاحة لمدير النظام فقط')};const requireManager=()=>{if(!manager)throw Error('ليس لديك صلاحية للتعديل')};
 const json=()=>typeof body==='string'?JSON.parse(body||'{}'):body||{};
 if(p==='/api/settings'&&method==='GET')return get('settings');
 if(p==='/api/settings'&&method==='PUT'){requireAdmin();const old=await get('settings'),b=json(),v={...old,systemName:clean(b.systemName),directorate:clean(b.directorate),headerLines:b.headerLines||old.headerLines,printFooter:clean(b.printFooter)};await set('settings',v);await log('SETTINGS_UPDATE','تحديث إعدادات النظام');return v}
 if(p==='/api/settings/logo'&&method==='POST'){requireAdmin();const f=body?.get?.('file');if(!f)throw Error('اختر صورة');if(f.size>5*1024*1024)throw Error('حجم الشعار يتجاوز 5 ميجابايت');const data=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)});const s=await get('settings');s.logo=data;await set('settings',s);await log('LOGO_UPDATE','تحديث شعار النظام');return s}
 if(p==='/api/schools'&&method==='GET'){const [s,e]=await Promise.all([get('schools'),get('employees')]);return s.map(x=>schoolStats(x,e))}
 if(parts[1]==='schools'&&parts[2]&&method==='GET'){const code=decodeURIComponent(parts[2]),s=(await get('schools')).find(x=>x.schoolCode===code);if(!s)throw Error('المدرسة غير موجودة');const e=(await get('employees')).filter(x=>x.schoolCode===code);return{...schoolStats(s,e),staff:e}}
 if(parts[1]==='schools'&&parts[2]&&method==='PUT'){requireManager();const rows=await get('schools'),i=rows.findIndex(x=>x.schoolCode===decodeURIComponent(parts[2]));if(i<0)throw Error('المدرسة غير موجودة');Object.assign(rows[i],json());await set('schools',rows);await log('SCHOOL_UPDATE',rows[i].schoolName);return rows[i]}
 if(parts[1]==='schools'&&parts[2]&&method==='DELETE'){requireAdmin();const rows=await get('schools'),s=rows.find(x=>x.schoolCode===decodeURIComponent(parts[2]));if(!s)throw Error('المدرسة غير موجودة');await backup('before_school_delete');await set('schools',rows.filter(x=>x.schoolCode!==decodeURIComponent(parts[2])));await log('SCHOOL_DELETE',s.schoolName);return{success:true}}
 if(p==='/api/employees'&&method==='GET'){let rows=await get('employees');if(u.searchParams.get('school'))rows=rows.filter(x=>x.schoolCode===u.searchParams.get('school'));if(u.searchParams.get('status'))rows=rows.filter(x=>x.jobStatus===u.searchParams.get('status'));if(u.searchParams.get('gender'))rows=rows.filter(x=>x.gender===u.searchParams.get('gender'));if(u.searchParams.get('search')){const q=u.searchParams.get('search').toLowerCase();rows=rows.filter(x=>[x.fullName,x.employeeCode,x.phone].some(v=>String(v||'').toLowerCase().includes(q)))}return rows}
 if(p==='/api/employees'&&method==='POST'){requireManager();const b=json(),rows=await get('employees');if(!clean(b.fullName)||!clean(b.schoolCode))throw Error('الاسم ورمز المدرسة حقول مطلوبة');await backup('before_employee_add');const e={...b,id:b.id||uid(),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};rows.push(e);await set('employees',rows);await syncSchools();await log('EMPLOYEE_ADD',e.fullName);return e}
 if(parts[1]==='employees'&&parts[2]&&method==='PUT'){requireManager();const rows=await get('employees'),i=rows.findIndex(x=>x.id===parts[2]);if(i<0)throw Error('الموظف غير موجود');rows[i]={...rows[i],...json(),updatedAt:new Date().toISOString()};await set('employees',rows);await syncSchools();await log('EMPLOYEE_UPDATE',rows[i].fullName);return rows[i]}
 if(parts[1]==='employees'&&parts[2]&&method==='DELETE'){requireAdmin();const rows=await get('employees'),e=rows.find(x=>x.id===parts[2]);if(!e)throw Error('الموظف غير موجود');await backup('before_employee_delete');await set('employees',rows.filter(x=>x.id!==parts[2]));await syncSchools();await log('EMPLOYEE_DELETE',e.fullName);return{success:true}}
 if(p==='/api/stats'){const [employees,schools]=await Promise.all([get('employees'),get('schools')]),group=k=>employees.reduce((a,e)=>{const x=e[k]||'غير محدد';a[x]=(a[x]||0)+1;return a},{});return{schools:schools.length,...employeeStats(employees),statuses:group('jobStatus'),jobs:group('jobTitle'),qualifications:group('qualification'),genders:group('gender')}}

 // ============ استيراد الكوادر (الأصلي) ============
 if(p==='/api/import/excel'&&method==='POST'){requireAdmin();const f=body?.get?.('file');if(!f)throw Error('يرجى اختيار ملف Excel');if(!window.XLSX)throw Error('مكتبة Excel لم تُحمّل بعد. افتح النظام مرة واحدة مع الإنترنت ثم أعد المحاولة.');const wb=XLSX.read(await f.arrayBuffer(),{type:'array'}),sheet=wb.Sheets[wb.SheetNames[0]],rows=XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:false});if(rows.length<2)throw Error('لا توجد بيانات بعد صف العناوين');await backup('before_excel_import');const existing=await get('employees'),known=new Set(existing.map(x=>x.employeeCode).filter(Boolean)),seen=new Set(),fresh=[];let invalid=0,duplicates=0;for(let i=1;i<rows.length;i++){const r=rows[i];if(!r||r.every(v=>clean(v)===''))continue;const fullName=clean(r[0]),employeeCode=clean(r[2]),schoolName=clean(r[5]),schoolCode=clean(r[8]);if(!fullName||!schoolCode){invalid++;continue}const key=employeeCode||`${fullName}|${schoolCode}`;if(seen.has(key)||(employeeCode&&known.has(employeeCode))){duplicates++;continue}seen.add(key);fresh.push({id:uid(),financialNumber:clean(r[1]),employeeCode,fullName,jobStatus:clean(r[3]),jobTitle:clean(r[4]),schoolName,phone:clean(r[6]),gender:clean(r[7]),schoolCode,directorate:clean(r[9]),directorateAfter:clean(r[10]),jobStatusAfter:clean(r[11]),jobTitleAfter:clean(r[12]),qualification:clean(r[13]),createdAt:new Date().toISOString()})}if(!fresh.length)throw Error('لم يتم العثور على صفوف صالحة جديدة للاستيراد');await set('employees',[...existing,...fresh]);await syncSchools();const schools=await get('schools');await backup('after_excel_import');await log('EXCEL_IMPORT',`تم استيراد ${fresh.length} موظف`);return{success:true,imported:fresh.length,duplicates,invalid,schools:schools.length,employees:existing.length+fresh.length,schoolList:schools.map(s=>({schoolName:s.schoolName,schoolCode:s.schoolCode,count:fresh.filter(e=>e.schoolCode===s.schoolCode).length}))}}

 // ============ ✅ استيراد المدارس (جديد - متعدد المستويات) ============
 if(p==='/api/import/schools-excel'&&method==='POST'){
  requireAdmin();
  const f=body?.get?.('file');
  if(!f)throw Error('يرجى اختيار ملف Excel');
  if(!window.XLSX)throw Error('مكتبة Excel لم تُحمّل بعد. افتح النظام مرة واحدة مع الإنترنت ثم أعد المحاولة.');
  const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
  const ws=wb.Sheets[wb.SheetNames[0]];
  const rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false});
  if(rows.length<2)throw Error('لا توجد بيانات بعد صف العناوين');

  // اكتشاف صف العناوين
  let headerRowIdx=0,maxScore=-1;
  rows.slice(0,8).forEach((r,i)=>{const score=r.filter(c=>String(c).trim().length>0).length;if(score>maxScore){maxScore=score;headerRowIdx=i}});

  // دمج العناوين من الصفوف السابقة
  const headerRow=rows[headerRowIdx].map(h=>normalizeHeader(h));
  const mergedHeaders=headerRow.slice();
  for(let r=headerRowIdx-1;r>=0;r--){
    const prev=rows[r];let currentGroup='';
    for(let c=0;c<mergedHeaders.length;c++){
      const cell=normalizeHeader(prev[c]);
      if(cell)currentGroup=cell;
      if(currentGroup&&mergedHeaders[c]&&!mergedHeaders[c].includes(currentGroup)){
        mergedHeaders[c]=currentGroup+' - '+mergedHeaders[c];
      }
    }
  }

  await backup('before_schools_excel_import');
  const existing=await get('schools');
  const known=new Set(existing.map(x=>x.schoolCode).filter(Boolean));
  const seen=new Set();
  const fresh=[];
  let invalid=0,duplicates=0;

  for(let i=headerRowIdx+1;i<rows.length;i++){
    const r=rows[i];
    if(!r||r.every(v=>String(v).trim()===''))continue;
    const rec={};let hasSchool=false;
    mergedHeaders.forEach((h,idx)=>{
      const key=findKey(window.SCHOOL_EXCEL_FIELDS||{},h);
      if(key){rec[key]=String(r[idx]??'').trim();hasSchool=true}
    });
    if(!hasSchool||(!rec.name&&!rec.id_school)){invalid++;continue}
    rec.schoolCode=rec.id_school||rec.no_build||('SCH-'+(fresh.length+1));
    rec.schoolName=rec.name||'مدرسة غير مسماة';
    rec.directorate=rec.dist_name||'سنحان وبني بهلول';
    if(seen.has(rec.schoolCode)||known.has(rec.schoolCode)){duplicates++;continue}
    seen.add(rec.schoolCode);
    rec.id=uid();
    rec.createdAt=new Date().toISOString();
    rec.updatedAt=new Date().toISOString();
    fresh.push(rec);
  }

  if(!fresh.length)throw Error('لم يتم العثور على صفوف صالحة جديدة للاستيراد');
  await set('schools',[...existing,...fresh]);
  await backup('after_schools_excel_import');
  await log('SCHOOLS_EXCEL_IMPORT',`تم استيراد ${fresh.length} مدرسة`);
  return{success:true,imported:fresh.length,duplicates,invalid,total:existing.length+fresh.length};
 }

 if(p==='/api/backups/import'&&method==='POST'){requireAdmin();const f=body?.get?.('file');if(!f)throw Error('اختر ملف النسخة الاحتياطية');let data;try{data=JSON.parse(await f.text())}catch{throw Error('ملف JSON غير صالح')}const source=data.data||data;if(!Array.isArray(source.schools)||!Array.isArray(source.employees))throw Error('الملف لا يحتوي على بيانات مدارس وموظفين صالحة');await backup('before_external_restore');await set('schools',source.schools);await set('employees',source.employees);if(source.settings)await set('settings',source.settings);await log('BACKUP_IMPORT',f.name);return{success:true,schools:source.schools.length,employees:source.employees.length}}
 if(p==='/api/backups'&&method==='GET'){requireAdmin();return(await get('backups')).map(({name,createdAt,data})=>({name,createdAt,size:JSON.stringify(data).length}))}
 if(p==='/api/backups'&&method==='POST'){requireAdmin();const name=await backup('manual');await log('BACKUP_CREATE',name);return{success:true,name}}
 if(p==='/api/backups/restore'&&method==='POST'){requireAdmin();const b=json(),all=await get('backups'),x=all.find(z=>z.name===b.name);if(!x)throw Error('النسخة غير موجودة');await backup('before_restore');await set('schools',x.data.schools||[]);await set('employees',x.data.employees||[]);if(x.data.settings)await set('settings',x.data.settings);await log('BACKUP_RESTORE',b.name);return{success:true}}
 if(p==='/api/export/json'){const type=u.searchParams.get('type')||'all',data=type==='schools'?{schools:await get('schools')}:type==='employees'?{employees:await get('employees')}:await snapshot();return{exportedAt:new Date().toISOString(),...data}}
 if(p==='/api/users'&&method==='GET'){requireAdmin();return(await get('users')).map(({passwordHash,...x})=>x)}
 if(p==='/api/users'&&method==='POST'){requireAdmin();const b=json(),users=await get('users');if(!b.username||String(b.password||'').length<8||!['admin','manager','viewer'].includes(b.role))throw Error('أدخل اسم مستخدم وكلمة مرور من 8 أحرف على الأقل ودوراً صحيحاً');if(users.some(x=>x.username===b.username))throw Error('اسم المستخدم مستخدم مسبقاً');const x={id:uid(),username:clean(b.username),name:clean(b.name)||clean(b.username),passwordHash:await digest(b.password),role:b.role,active:true,createdAt:new Date().toISOString()};users.push(x);await set('users',users);await log('USER_ADD',x.username);return{id:x.id,username:x.username,name:x.name,role:x.role,active:true}}
 if(parts[1]==='users'&&parts[2]&&method==='PUT'){requireAdmin();const users=await get('users'),i=users.findIndex(x=>x.id===parts[2]);if(i<0)throw Error('المستخدم غير موجود');Object.assign(users[i],json());await set('users',users);await log('USER_UPDATE',users[i].username);const{passwordHash,...safe}=users[i];return safe}
 if(parts[1]==='users'&&parts[2]&&method==='DELETE'){requireAdmin();if(parts[2]===me.id)throw Error('لا يمكنك حذف حسابك الحالي');await set('users',(await get('users')).filter(x=>x.id!==parts[2]));await log('USER_DELETE',parts[2]);return{success:true}}
 if(p==='/api/audit-log'){requireAdmin();return get('audit')}
 throw Error('العملية غير مدعومة في النسخة المحلية: '+method+' '+p)
 },get(url){return this.request(url)},post(url,data){return this.request(url,{method:'POST',body:data instanceof FormData?data:JSON.stringify(data||{})})},put(url,data){return this.request(url,{method:'PUT',body:JSON.stringify(data||{})})},delete(url){return this.request(url,{method:'DELETE'})}
 };
 window.API=API;window.SanhanDB={get,set,backup,snapshot};initialize().catch(console.error);
})();