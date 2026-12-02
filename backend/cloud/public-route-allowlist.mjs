const readOnly=new Set(['/data.json','/api/v1/categories','/api/v1/account/orders','/api/v1/auth/me','/api/v1/marketplace/stores']);
const publicStore=/^\/api\/v1\/marketplace\/stores\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const readWrite=new Set(['/api/v1/account/commerce']);
const authWrite=new Set(['/api/v1/auth/register','/api/v1/auth/login','/api/v1/auth/logout']);
export function publicRouteAllowed(path,method){
 return ((method==='GET'||method==='HEAD')&&(readOnly.has(path)||publicStore.test(path)||readWrite.has(path)||/^\/assets\/img\/media\/[a-f0-9]{64}\.png$/.test(path)))||
  (method==='POST'&&(authWrite.has(path)||readWrite.has(path)));
}
