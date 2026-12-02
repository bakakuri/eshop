import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
export const ownerCookie='__Host-eshop-owner-admin';
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function equal(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y);}
function decodeBase32(raw){
 if(!/^[A-Z2-7]{32,64}$/.test(raw||''))return null;
 const out=[];let bits=0,value=0;
 for(const c of raw){value=(value<<5)|alphabet.indexOf(c);bits+=5;if(bits>=8){bits-=8;out.push(value>>bits&255);}}
 return Buffer.from(out);
}
function otp(secret,step){
 const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(step));const hash=createHmac('sha1',secret).update(b).digest();
 const pos=hash.at(-1)&15;return String((hash.readUInt32BE(pos)&0x7fffffff)%1000000).padStart(6,'0');
}
function err(status,message){return Object.assign(new Error(message),{status});}
export function ownerAdminAuth({env,pool,clock=Date.now}){
 const seed=decodeBase32(env.ESHOP_OWNER_ADMIN_TOTP_SECRET);
 const signing=env.ESHOP_OWNER_ADMIN_SIGNING_KEY;
 if(!seed||typeof signing!=='string'||Buffer.byteLength(signing)<32)return null;
 const h=(input)=>createHmac('sha256',signing).update(input).digest('hex');
 const matchesOwner=u=>u?.founder===true&&typeof u.id==='string';
 return {
  cookie(session,seconds=900){return ownerCookie+'='+session+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+seconds;},
  async unlock(user,publicToken,code){
   if(!matchesOwner(user))throw err(403,'founder_required');
   if(typeof code!=='string'||!/^\d{6}$/.test(code))throw err(401,'invalid_owner_code');
   const now=Math.floor(clock()/1000),step=Math.floor(now/30);
   const found=[step,step-1,step+1].find(n=>equal(otp(seed,n),code));
   if(found===undefined)throw err(401,'invalid_owner_code');
   const {rowCount}=await pool.query("INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts) VALUES($1,to_timestamp($2),1) ON CONFLICT DO NOTHING RETURNING bucket",[h('owner-otp:'+found),found*30]);
   if(!rowCount)throw err(401,'owner_code_used');
   const payload=(now+900)+'.'+randomBytes(16).toString('hex');
   return payload+'.'+h('owner-session:'+user.id+':'+publicToken+':'+payload);
  },
  valid(user,publicToken,cookie){
   if(!matchesOwner(user)||typeof cookie!=='string')return false;
   const [until,nonce,mac,extra]=cookie.split('.');
   if(extra!==undefined||!/^\d{10}$/.test(until)||! /^[0-9a-f]{32}$/.test(nonce||'')||! /^[0-9a-f]{64}$/.test(mac||''))return false;
   const now=Math.floor(clock()/1000);if(Number(until)<=now||Number(until)>now+900)return false;
   return equal(mac,h('owner-session:'+user.id+':'+publicToken+':'+until+'.'+nonce));
  }
 };
}
