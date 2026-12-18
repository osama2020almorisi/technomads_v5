require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const XLSX = require("xlsx");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA = path.join(ROOT, "data");
const BACKUPS = path.join(DATA, "backups");
const UPLOADS = path.join(ROOT, "uploads");
const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.startsWith("CHANGE_THIS")) {
  console.warn("تحذير: غيّر JWT_SECRET في ملف .env قبل النشر على الإنترنت.");
}
for (const dir of [DATA, BACKUPS, UPLOADS]) fs.mkdirSync(dir, {recursive:true});

const files = {
  schools: path.join(DATA,"schools.json"),
  employees: path.join(DATA,"employees.json"),
  users: path.join(DATA,"users.json"),
  settings: path.join(DATA,"settings.json"),
  audit: path.join(DATA,"audit-log.json")
};
const defaults = {
  schools: [], employees: [], users: [], audit: [],
  settings: {systemName:"نظام سنحان التعليمي",directorate:"مديرية سنحان وبني بهلول",
    headerLines:["الجمهورية اليمنية - وزارة التربية والتعليم","مديرية سنحان وبني بهلول - الإدارة العامة","نظام إدارة المدارس والكوادر التربوية"],
    printFooter:"نظام سنحان التعليمي - 1448هـ",logo:""}
};
function read(key) {
  try { return JSON.parse(fs.readFileSync(files[key],"utf8")); }
  catch { return structuredClone(defaults[key]); }
}
function write(key, value) {
  const tmp = files[key] + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(value,null,2), "utf8");
  fs.renameSync(tmp, files[key]);
}
function audit(user, action, details="") {
  const rows = read("audit");
  rows.unshift({id:crypto.randomUUID(), username:user?.username || "system",
    name:user?.name || "النظام", action, details:String(details), createdAt:new Date().toISOString()});
  write("audit", rows.slice(0,10000));
}
function safeText(v, max=250) { return String(v ?? "").trim().slice(0,max); }
function ensureArray(v) { return Array.isArray(v) ? v : []; }

async function initialize() {
  for (const k of Object.keys(files)) {
    if (!fs.existsSync(files[k])) write(k, defaults[k]);
  }
  const users = read("users");
  if (!users.some(u=>u.username==="admin")) {
    users.push({id:crypto.randomUUID(),username:"admin",name:"مدير النظام",
      password:await bcrypt.hash("admin123",10),role:"admin",active:true,
      lastLogin:null,createdAt:new Date().toISOString()});
    write("users",users);
    console.log("الحساب الافتراضي: admin / admin123 (غيّر كلمة المرور فوراً)");
  }
}
function createBackup(label="manual") {
  const stamp = new Date().toISOString().replace(/[:.]/g,"-");
  const name = `${stamp}_${safeText(label,30).replace(/[^a-zA-Z0-9_-]/g,"_")}.json`;
  const snapshot = {createdAt:new Date().toISOString(),label,
    schools:read("schools"),employees:read("employees"),settings:read("settings")};
  fs.writeFileSync(path.join(BACKUPS,name),JSON.stringify(snapshot,null,2),"utf8");
  const all = fs.readdirSync(BACKUPS).filter(x=>x.endsWith(".json"))
    .map(x=>({name:x,time:fs.statSync(path.join(BACKUPS,x)).mtimeMs}))
    .sort((a,b)=>b.time-a.time);
  all.slice(30).forEach(x=>fs.unlinkSync(path.join(BACKUPS,x.name)));
  return name;
}
function auth(req,res,next) {
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!token) return res.status(401).json({error:"يلزم تسجيل الدخول"});
  try {
    const payload=jwt.verify(token,SECRET || "development-only-change-me");
    const user=read("users").find(u=>u.id===payload.id && u.active);
    if(!user) return res.status(401).json({error:"الحساب غير متاح"});
    req.user=user; next();
  } catch { return res.status(401).json({error:"انتهت الجلسة أو أن الرمز غير صالح"}); }
}
function allow(...roles) {
  return (req,res,next)=>roles.includes(req.user.role)
    ? next() : res.status(403).json({error:"ليس لديك صلاحية لتنفيذ هذه العملية"});
}
const upload = multer({
  dest:UPLOADS, limits:{fileSize:(Number(process.env.MAX_UPLOAD_MB)||50)*1024*1024},
  fileFilter:(req,file,cb)=>cb(null,/\.xlsx?$/i.test(file.originalname))
});
const imageUpload = multer({dest:UPLOADS,limits:{fileSize:5*1024*1024},
  fileFilter:(req,file,cb)=>cb(null,/\.(png|jpe?g|webp)$/i.test(file.originalname))
});
app.use(helmet({contentSecurityPolicy:false}));
const allowed=(process.env.CORS_ORIGIN||"http://localhost:3000").split(",").map(x=>x.trim());
app.use(cors({origin:(origin,cb)=>!origin||allowed.includes(origin)?cb(null,true):cb(new Error("CORS blocked"))}));
app.use(express.json({limit:"2mb"}));
app.use(express.urlencoded({extended:true}));
app.use("/api/auth/login",rateLimit({windowMs:15*60*1000,max:30}));
app.use(express.static(path.join(ROOT,"public")));

app.post("/api/auth/login",async(req,res)=>{
  const username=safeText(req.body.username,80), password=String(req.body.password||"");
  const user=read("users").find(u=>u.username===username && u.active);
  if(!user || !(await bcrypt.compare(password,user.password))) {
    audit(null,"LOGIN_FAILED",username); return res.status(401).json({error:"اسم المستخدم أو كلمة المرور غير صحيحة"});
  }
  user.lastLogin=new Date().toISOString(); write("users",read("users").map(u=>u.id===user.id?user:u));
  const token=jwt.sign({id:user.id,role:user.role},SECRET||"development-only-change-me",{expiresIn:process.env.JWT_EXPIRES_IN||"24h"});
  audit(user,"LOGIN","تسجيل دخول ناجح");
  res.json({token,user:{id:user.id,username:user.username,name:user.name,role:user.role,lastLogin:user.lastLogin}});
});
app.get("/api/auth/me",auth,(req,res)=>res.json({id:req.user.id,username:req.user.username,name:req.user.name,role:req.user.role,lastLogin:req.user.lastLogin}));

app.get("/api/settings",auth,(req,res)=>res.json(read("settings")));
app.put("/api/settings",auth,allow("admin"),(req,res)=>{
  const old=read("settings"), b=req.body||{};
  const next={...old,systemName:safeText(b.systemName,120),directorate:safeText(b.directorate,120),
    headerLines:ensureArray(b.headerLines).slice(0,3).map(x=>safeText(x,180)),
    printFooter:safeText(b.printFooter,180)};
  write("settings",next); audit(req.user,"SETTINGS_UPDATE","تحديث إعدادات النظام"); res.json(next);
});

function employeeStats(rows) {
  const count=(fn)=>rows.filter(fn).length;
  return {total:rows.length,male:count(e=>/ذكر|male/i.test(e.gender)),female:count(e=>/انثى|أنثى|female/i.test(e.gender)),
    fixed:count(e=>/ثابت/i.test(e.jobStatus)),volunteer:count(e=>/متطوع/i.test(e.jobStatus)),retired:count(e=>/متقاعد/i.test(e.jobStatus))};
}
function schoolStats(school, employees) {
  const rows=employees.filter(e=>e.schoolCode===school.schoolCode);
  return {...school,employees:rows.map(e=>e.id),employeeCount:rows.length,stats:employeeStats(rows)};
}
app.get("/api/schools",auth,(req,res)=>{
  const employees=read("employees");
  res.json(read("schools").map(s=>schoolStats(s,employees)));
});
app.get("/api/schools/:code",auth,(req,res)=>{
  const school=read("schools").find(s=>s.schoolCode===req.params.code);
  if(!school) return res.status(404).json({error:"المدرسة غير موجودة"});
  const employees=read("employees").filter(e=>e.schoolCode===school.schoolCode);
  res.json({...schoolStats(school,employees),staff:employees});
});
app.put("/api/schools/:code",auth,allow("admin","manager"),(req,res)=>{
  const schools=read("schools"), i=schools.findIndex(s=>s.schoolCode===req.params.code);
  if(i<0) return res.status(404).json({error:"المدرسة غير موجودة"});
  schools[i]={...schools[i],schoolName:safeText(req.body.schoolName,180)||schools[i].schoolName,
    directorate:safeText(req.body.directorate,120)||schools[i].directorate,updatedAt:new Date().toISOString()};
  write("schools",schools); audit(req.user,"SCHOOL_UPDATE",schools[i].schoolName); res.json(schools[i]);
});

app.get("/api/employees",auth,(req,res)=>{
  let rows=read("employees"); const q=req.query;
  if(q.school) rows=rows.filter(e=>e.schoolCode===q.school);
  if(q.status) rows=rows.filter(e=>e.jobStatus===q.status);
  if(q.job) rows=rows.filter(e=>e.jobTitle===q.job);
  if(q.gender) rows=rows.filter(e=>e.gender===q.gender);
  if(q.qualification) rows=rows.filter(e=>e.qualification===q.qualification);
  if(q.search) {const s=String(q.search).toLowerCase();rows=rows.filter(e=>[e.fullName,e.employeeCode,e.phone].some(v=>String(v||"").toLowerCase().includes(s)));}
  res.json(rows);
});
function normalizeEmployee(b) {
  return {id:b.id||`EMP-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    employeeCode:safeText(b.employeeCode,60),financialNumber:safeText(b.financialNumber,60),
    fullName:safeText(b.fullName,180),gender:safeText(b.gender,30),phone:safeText(b.phone,40),
    schoolCode:safeText(b.schoolCode,60),schoolName:safeText(b.schoolName,180),
    directorate:safeText(b.directorate,120),directorateAfter:safeText(b.directorateAfter,120),
    jobStatus:safeText(b.jobStatus,80),jobStatusAfter:safeText(b.jobStatusAfter,80),
    jobTitle:safeText(b.jobTitle,100),jobTitleAfter:safeText(b.jobTitleAfter,100),
    qualification:safeText(b.qualification,120),createdAt:b.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
}
app.post("/api/employees",auth,allow("admin","manager"),(req,res)=>{
  const e=normalizeEmployee(req.body);
  if(!e.fullName||!e.schoolCode) return res.status(400).json({error:"الاسم ورمز المدرسة حقول مطلوبة"});
  createBackup("before_employee_add");
  const rows=read("employees"); rows.push(e); write("employees",rows);
  syncSchools(rows); audit(req.user,"EMPLOYEE_ADD",e.fullName); res.status(201).json(e);
});
app.put("/api/employees/:id",auth,allow("admin","manager"),(req,res)=>{
  const rows=read("employees"), i=rows.findIndex(e=>e.id===req.params.id);
  if(i<0) return res.status(404).json({error:"الموظف غير موجود"});
  const updated=normalizeEmployee({...rows[i],...req.body,id:rows[i].id,createdAt:rows[i].createdAt});
  rows[i]=updated; write("employees",rows); syncSchools(rows); audit(req.user,"EMPLOYEE_UPDATE",updated.fullName); res.json(updated);
});
app.delete("/api/employees/:id",auth,allow("admin"),(req,res)=>{
  const rows=read("employees"), target=rows.find(e=>e.id===req.params.id);
  if(!target) return res.status(404).json({error:"الموظف غير موجود"});
  createBackup("before_employee_delete");
  write("employees",rows.filter(e=>e.id!==req.params.id)); syncSchools(read("employees"));
  audit(req.user,"EMPLOYEE_DELETE",target.fullName); res.json({success:true});
});
function syncSchools(employees) {
  const map=new Map();
  for(const e of employees) {
    if(!e.schoolCode) continue;
    if(!map.has(e.schoolCode)) map.set(e.schoolCode,{schoolCode:e.schoolCode,schoolName:e.schoolName||"مدرسة غير مسماة",
      directorate:e.directorateAfter||e.directorate||"سنحان وبني بهلول",employees:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
    map.get(e.schoolCode).employees.push(e.id);
    if(e.schoolName) map.get(e.schoolCode).schoolName=e.schoolName;
  }
  const old=new Map(read("schools").map(s=>[s.schoolCode,s]));
  const schools=[...map.values()].map(s=>({...s,createdAt:old.get(s.schoolCode)?.createdAt||s.createdAt}));
  write("schools",schools);
}
app.get("/api/stats",auth,(req,res)=>{
  const employees=read("employees"), schools=read("schools");
  const group=(key)=>employees.reduce((a,e)=>{const k=e[key]||"غير محدد";a[k]=(a[k]||0)+1;return a;},{});
  res.json({schools:schools.length,...employeeStats(employees),statuses:group("jobStatus"),jobs:group("jobTitle"),qualifications:group("qualification"),genders:group("gender")});
});

app.post("/api/import/excel",auth,allow("admin"),upload.single("file"),(req,res)=>{
  if(!req.file) return res.status(400).json({error:"يرجى اختيار ملف Excel بصيغة xlsx أو xls"});
  try {
    const workbook=XLSX.readFile(req.file.path,{cellDates:true});
    const sheet=workbook.Sheets[workbook.SheetNames[0]];
    if(!sheet) throw new Error("ملف Excel لا يحتوي على ورقة بيانات");
    const rows=XLSX.utils.sheet_to_json(sheet,{header:1,defval:"",raw:false});
    if(rows.length<2) throw new Error("لا توجد بيانات بعد صف العناوين");
    createBackup("before_excel_import");
    const imported=[], seen=new Set(), errors=[];
    for(let i=1;i<rows.length;i++) {
      const r=rows[i]; if(!r||r.every(v=>String(v??"").trim()==="")) continue;
      const fullName=safeText(r[0],180), employeeCode=safeText(r[2],60), schoolName=safeText(r[5],180);
      const schoolCode=safeText(r[8],60);
      if(!fullName||!schoolCode) {errors.push({row:i+1,reason:"الاسم أو رمز المدرسة فارغ"});continue;}
      const unique=employeeCode||`${fullName}|${schoolCode}`;
      if(seen.has(unique)) {errors.push({row:i+1,reason:"صف مكرر داخل الملف"});continue;}
      seen.add(unique);
      imported.push(normalizeEmployee({
        employeeCode,financialNumber:r[1],fullName,jobStatus:r[3],jobTitle:r[4],schoolName,phone:r[6],
        gender:r[7],schoolCode,directorate:r[9],directorateAfter:r[10],jobStatusAfter:r[11],
        jobTitleAfter:r[12],qualification:r[13]
      }));
    }
    if(!imported.length) throw new Error("لم يتم العثور على صفوف صالحة للاستيراد");
    const existing=read("employees"), known=new Set(existing.map(e=>e.employeeCode).filter(Boolean));
    const fresh=imported.filter(e=>!e.employeeCode||!known.has(e.employeeCode));
    const duplicates=imported.length-fresh.length;
    write("employees",[...existing,...fresh]); syncSchools(read("employees"));
    const after=createBackup("after_excel_import");
    audit(req.user,"EXCEL_IMPORT",`تم استيراد ${fresh.length} موظف، وتجاهل ${duplicates} مكرر`);
    res.json({success:true,imported:fresh.length,duplicates,invalid:errors.length,errors:errors.slice(0,100),
      schools:read("schools").length,employees:read("employees").length,backup:after,
      schoolList:read("schools").map(s=>({schoolName:s.schoolName,schoolCode:s.schoolCode,count:s.employees.length}))});
  } catch(err) {res.status(400).json({error:err.message||"تعذر قراءة الملف"});}
  finally {fs.promises.unlink(req.file.path).catch(()=>{});}
});

app.get("/api/backups",auth,allow("admin"),(req,res)=>{
  const list=fs.readdirSync(BACKUPS).filter(n=>n.endsWith(".json")).map(name=>{
    const stat=fs.statSync(path.join(BACKUPS,name));return {name,size:stat.size,createdAt:stat.mtime.toISOString()};
  }).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  res.json(list);
});
app.post("/api/backups",auth,allow("admin"),(req,res)=>{
  const name=createBackup("manual");audit(req.user,"BACKUP_CREATE",name);res.json({success:true,name});
});
app.post("/api/backups/restore",auth,allow("admin"),(req,res)=>{
  const name=safeText(req.body.name,180);
  if(path.basename(name)!==name||!name.endsWith(".json")) return res.status(400).json({error:"اسم النسخة غير صالح"});
  const target=path.join(BACKUPS,name);
  if(!fs.existsSync(target)) return res.status(404).json({error:"النسخة غير موجودة"});
  try {
    const snapshot=JSON.parse(fs.readFileSync(target,"utf8"));
    if(!Array.isArray(snapshot.schools)||!Array.isArray(snapshot.employees)) throw new Error("بنية النسخة غير صالحة");
    createBackup("before_restore");write("schools",snapshot.schools);write("employees",snapshot.employees);
    if(snapshot.settings) write("settings",snapshot.settings);
    audit(req.user,"BACKUP_RESTORE",name);res.json({success:true});
  } catch(e){res.status(400).json({error:e.message});}
});
app.get("/api/export/json",auth,(req,res)=>{
  const type=["all","schools","employees"].includes(req.query.type)?req.query.type:"all";
  const data=type==="all"?{schools:read("schools"),employees:read("employees"),settings:read("settings")}:{[type]:read(type)};
  res.setHeader("Content-Disposition",`attachment; filename="sanhan-${type}.json"`);
  res.json({exportedAt:new Date().toISOString(),...data});
});

app.get("/api/users",auth,allow("admin"),(req,res)=>res.json(read("users").map(({password,...u})=>u)));
app.post("/api/users",auth,allow("admin"),async(req,res)=>{
  const username=safeText(req.body.username,80),password=String(req.body.password||""),role=req.body.role;
  if(!username||password.length<8||!["admin","manager","viewer"].includes(role)) return res.status(400).json({error:"أدخل اسم مستخدم وكلمة مرور من 8 أحرف على الأقل ودوراً صحيحاً"});
  const users=read("users");if(users.some(u=>u.username===username))return res.status(409).json({error:"اسم المستخدم مستخدم مسبقاً"});
  const u={id:crypto.randomUUID(),username,name:safeText(req.body.name,120)||username,password:await bcrypt.hash(password,10),role,active:true,lastLogin:null,createdAt:new Date().toISOString()};
  users.push(u);write("users",users);audit(req.user,"USER_ADD",username);res.status(201).json({id:u.id,username:u.username,name:u.name,role:u.role,active:u.active});
});
app.put("/api/users/:id",auth,allow("admin"),async(req,res)=>{
  const users=read("users"),i=users.findIndex(u=>u.id===req.params.id);
  if(i<0)return res.status(404).json({error:"المستخدم غير موجود"});
  if(users[i].id===req.user.id && req.body.active===false)return res.status(400).json({error:"لا يمكنك تعطيل حسابك الحالي"});
  if(req.body.role&&["admin","manager","viewer"].includes(req.body.role))users[i].role=req.body.role;
  if(typeof req.body.active==="boolean")users[i].active=req.body.active;
  if(req.body.name)users[i].name=safeText(req.body.name,120);
  if(req.body.password){if(String(req.body.password).length<8)return res.status(400).json({error:"كلمة المرور 8 أحرف على الأقل"});users[i].password=await bcrypt.hash(String(req.body.password),10);}
  write("users",users);audit(req.user,"USER_UPDATE",users[i].username);
  const {password,...safe}=users[i];res.json(safe);
});
app.delete("/api/users/:id",auth,allow("admin"),(req,res)=>{
  if(req.params.id===req.user.id)return res.status(400).json({error:"لا يمكنك حذف حسابك الحالي"});
  const users=read("users"),u=users.find(x=>x.id===req.params.id);
  if(!u)return res.status(404).json({error:"المستخدم غير موجود"});
  write("users",users.filter(x=>x.id!==req.params.id));audit(req.user,"USER_DELETE",u.username);res.json({success:true});
});
app.get("/api/audit-log",auth,allow("admin"),(req,res)=>{
  let rows=read("audit");if(req.query.action)rows=rows.filter(x=>x.action===req.query.action);res.json(rows);
});

app.post("/api/settings/logo",auth,allow("admin"),imageUpload.single("file"),(req,res)=>{
  if(!req.file)return res.status(400).json({error:"اختر صورة"});
  const ext=path.extname(req.file.originalname).toLowerCase();
  if(![".png",".jpg",".jpeg",".webp"].includes(ext)){fs.unlinkSync(req.file.path);return res.status(400).json({error:"صيغة الصورة غير مدعومة"});}
  const name=`logo-${Date.now()}${ext}`,dest=path.join(UPLOADS,name);fs.renameSync(req.file.path,dest);
  const settings=read("settings");settings.logo=`/uploads/${name}`;write("settings",settings);audit(req.user,"LOGO_UPDATE",name);
  res.json(settings);
});
app.use("/uploads",express.static(UPLOADS));
app.get("/",(req,res)=>res.sendFile(path.join(ROOT,"public","login.html")));
app.get("*",(req,res,next)=>{
  if(req.path.startsWith("/api/"))return res.status(404).json({error:"المسار غير موجود"});
  res.sendFile(path.join(ROOT,"public","login.html"));
});
app.use((err,req,res,next)=>{console.error(err);res.status(500).json({error:"حدث خطأ داخلي في الخادم"});});

initialize().then(()=>app.listen(PORT,()=>console.log(`Sanhan Schools running: http://localhost:${PORT}`)));
