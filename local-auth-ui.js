(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const call=async(path,body)=>{
  const r=await fetch('/api/v1/auth/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});
  const data=await r.json();if(!r.ok)throw Error(data.error||'request_failed');return data;
 };
 function update(user){
  api.state.loggedIn=!!user;
  api.state.profileName=user?.name||'სტუმარი';api.state.profileEmail=user?.email||'';
  api.render();
 }
 let busy=false;
 document.addEventListener('submit',async e=>{
  if(!['loginForm','registerForm'].includes(e.target.id))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(busy||!e.target.reportValidity())return;
  const form=e.target,fd=new FormData(form),button=form.querySelector('button[type=submit]');
  busy=true;if(button)button.disabled=true;
  try{
   const email=String(fd.get('email')||''),password=String(fd.get('password')||'');
   if(form.id==='registerForm'){
    if(password!==fd.get('repeat')){api.toast('პაროლები ერთმანეთს არ ემთხვევა');return;}
    if(password.length<12){api.toast('პაროლი მინიმუმ 12 სიმბოლო უნდა იყოს');return;}
    await call('register',{email,password,name:String(fd.get('fullname')||'')});
    api.go('login');api.toast('ანგარიში შეიქმნა');
   }else{const {user}=await call('login',{email,password});update(user);api.go('profile');api.toast('შესვლა წარმატებულია');}
  }catch(e){api.toast(e.message==='invalid_credentials'?'არასწორი ელფოსტა ან პაროლი':e.message==='registration_failed'?'რეგისტრაცია ვერ მოხერხდა — გადაამოწმე ელფოსტა':'მოთხოვნა ვერ შესრულდა');}
  finally{busy=false;if(button)button.disabled=false;}
 },true);
 document.addEventListener('click',async e=>{
  const action=e.target.closest('[data-act]')?.dataset.act;
  if(!['logout','forgot','social'].includes(action))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(action!=='logout'){api.toast('ლოკალურ რეჟიმში ელფოსტის აღდგენა და სოციალური ავტორიზაცია არ არის ჩართული');return;}
  if(busy)return;busy=true;
  try{await call('logout',{});update(null);api.toast('გამოსვლა წარმატებულია');}catch{api.toast('გამოსვლა ვერ შესრულდა');}finally{busy=false;}
 },true);
 call('me').then(({user})=>update(user)).catch(()=>update(null));
})();
