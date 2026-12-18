window.API={
 token:()=>localStorage.getItem("sanhan_token"),
 async request(url,options={}) {
   const headers={...(options.headers||{})};
   if(!(options.body instanceof FormData)) headers["Content-Type"]="application/json";
   if(this.token()) headers.Authorization="Bearer "+this.token();
   const res=await fetch(url,{...options,headers});
   if(res.status===401){localStorage.removeItem("sanhan_token");localStorage.removeItem("sanhan_user");if(!location.pathname.endsWith("login.html"))location.href="/login.html";}
   const type=res.headers.get("content-type")||"";
   const data=type.includes("application/json")?await res.json():await res.blob();
   if(!res.ok)throw new Error(data.error||"تعذر تنفيذ الطلب");
   return data;
 },
 get(url){return this.request(url)},
 post(url,data){return this.request(url,{method:"POST",body:data instanceof FormData?data:JSON.stringify(data||{})})},
 put(url,data){return this.request(url,{method:"PUT",body:JSON.stringify(data||{})})},
 delete(url){return this.request(url,{method:"DELETE"})}
};