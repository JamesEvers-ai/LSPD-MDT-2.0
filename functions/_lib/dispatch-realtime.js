import {config} from './supabase.js';
import {recordError} from './api-access.js';

const encoder=new TextEncoder();
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
const encode=value=>b64url(encoder.encode(JSON.stringify(value)));
const ROLE='lspd_dispatch_rt_v91_1';
const TOPIC='lspd:dispatch:v91.1';
const TTL_SECONDS=300;
function isPublishable(key){
 if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return true;
 try{
  const parts=key.split('.');
  if(parts.length!==3)return false;
  const decoded=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));
  return decoded?.role==='anon';
 }catch{return false;}
}
// A distinct publishable/anon key, never the existing Supabase secret key.
// A JWT signing key remains entirely inside the Worker.
export function realtimeSettings(env){
 if(env.LSPD_DISPATCH_REALTIME!=='true')return null;
 const publicKey=String(env.SUPABASE_REALTIME_PUBLIC_KEY||'').trim();
 if(!isPublishable(publicKey)||publicKey===String(env.SUPABASE_SECRET_KEY||''))return null;
 const hasJwk=!!String(env.LSPD_REALTIME_JWT_JWK||'').trim(),hasLegacy=!!String(env.LSPD_REALTIME_JWT_SECRET||'').trim();
 if(hasJwk===hasLegacy)return null; // exactly one signing mode
 let url;
 try{url=new URL(config(env).url);}catch{return null;}
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return null;
 return {publicKey,url:url.origin,hasJwk};
}
export function normalizeCursor(value){
 if(value===null||value===undefined)return null;
 if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,17})$/.test(value))throw recordError('Ungültiger Leitstellen-Datenstand.',400);
 return value;
}
export async function makeRealtimeTicket(env,settings,auth){
 const now=Math.floor(Date.now()/1000);
 const expires=Math.min(now+TTL_SECONDS,Math.floor(Date.parse(auth.session.expires_at)/1000));
 if(!Number.isFinite(expires)||expires<=now+3)throw Object.assign(recordError('Deine Sitzung ist abgelaufen. Bitte erneut anmelden.',401),{code:'SESSION_INVALID'});
 let header,key,algorithm;
 try{
  if(settings.hasJwk){
   const jwk=JSON.parse(env.LSPD_REALTIME_JWT_JWK);
   if(jwk.kty!=='EC'||jwk.crv!=='P-256'||!jwk.d||typeof jwk.kid!=='string'||!jwk.kid)throw Error();
   header={alg:'ES256',typ:'JWT',kid:jwk.kid};
   key=await crypto.subtle.importKey('jwk',{kty:jwk.kty,crv:jwk.crv,d:jwk.d,x:jwk.x,y:jwk.y,ext:false},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
   algorithm={name:'ECDSA',hash:'SHA-256'};
  }else{
   const secret=String(env.LSPD_REALTIME_JWT_SECRET||'');
   if(secret.length<32||secret===String(env.SUPABASE_SECRET_KEY||'')||/^sb_(secret|publishable)_/.test(secret)||secret.split('.').length===3)throw Error();
   header={alg:'HS256',typ:'JWT'};
   key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
   algorithm='HMAC';
  }
  // No auth.users impersonation, service access, MDT session token, or claims
  // permitting other topics. The DB role cannot be assumed by authenticator.
  const body={iss:settings.url+'/auth/v1',aud:'authenticated',role:ROLE,lspd_dispatch:true,iat:now,exp:expires,jti:crypto.randomUUID()};
  const unsigned=encode(header)+'.'+encode(body);
  const signed=await crypto.subtle.sign(algorithm,key,encoder.encode(unsigned));
  return {url:settings.url,publicKey:settings.publicKey,topic:TOPIC,accessToken:unsigned+'.'+b64url(signed),expiresAt:expires*1000};
 }catch{
  throw recordError('Realtime-Signierschlüssel ist nicht korrekt konfiguriert.',503);
 }
}
