import {readFileSync} from 'node:fs';
import {checkServerIdentity, getCACertificates} from 'node:tls';
import pg from 'pg';

export function cloudPoolConfig(databaseUrl){
 const url=new URL(databaseUrl);
 const supavisor=/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/;
 const host=url.hostname;
 if(!['postgres:', 'postgresql:'].includes(url.protocol)||!supavisor.test(host)||url.searchParams.get('sslmode')!=='verify-full'){
  throw new Error('Verified Supabase pooler connection required');
 }
 // node-postgres URI SSL parameters override the explicit TLS options below.
 for(const key of ['sslmode','sslrootcert','sslkey','sslcert','ssl','uselibpqcompat'])url.searchParams.delete(key);
 const supabaseCa=readFileSync(new URL('./supabase-root-2021.crt',import.meta.url),'utf8');
 return {
  connectionString:url.href,
  max:1,connectionTimeoutMillis:5000,idleTimeoutMillis:30000,statement_timeout:5000,
  ssl:{
   rejectUnauthorized:true,
   ca:[...getCACertificates('default'),supabaseCa],
   servername:host,
   checkServerIdentity:(_name,certificate)=>checkServerIdentity(host,certificate)
  }
 };
}
export function createCloudPool(databaseUrl){
 return new pg.Pool(cloudPoolConfig(databaseUrl));
}
