window.Auth={
 user(){try{return JSON.parse(localStorage.getItem("sanhan_user")||"null")}catch{return null}},
 async login(username,password){
  const result=await API.post("/api/auth/login",{username,password});
  localStorage.setItem("sanhan_token",result.token);localStorage.setItem("sanhan_user",JSON.stringify(result.user));return result.user;
 },
 logout(){localStorage.removeItem("sanhan_token");localStorage.removeItem("sanhan_user");location.href="/login.html"},
 guard(){
  if(!API.token()){location.replace("/login.html");return false}
  const user=this.user();if(user&&document.body.dataset.roles){
   const roles=document.body.dataset.roles.split(",");
   if(!roles.includes(user.role)){document.body.innerHTML='<main class="container"><section class="panel empty"><div class="empty-icon">🔒</div><h2>ليس لديك صلاحية لعرض هذه الصفحة</h2><a class="btn" href="/dashboard.html">العودة للرئيسية</a></section></main>';return false}
  }
  return true;
 },
 canEdit(){return ["admin","manager"].includes(this.user()?.role)},
 isAdmin(){return this.user()?.role==="admin"}
};