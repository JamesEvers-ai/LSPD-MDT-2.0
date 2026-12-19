import {db} from './supabase.js';
import {authz,effectivePermission,recordError,id} from './api-access.js';
export const LAW_META='id,title,category,reference,status,version,source_url,effective_on,updated_at,updated_by_name';
export const LAW_METHODS=['getLaws','getLaw','getLawHistory','getLawVersion','saveLaw'];
const TABLE='lspd_laws',HISTORY='lspd_law_versions';
const text=v=>String(v??'').trim();
function identifier(v){const s=text(v);if(!/^LAW[A-Z0-9]{14}$/.test(s))throw recordError('Ungültige Gesetzes-ID.');return s;}
function page(v){const i=Number(v??0);if(!Number.isSafeInteger(i)||i<0||i>100000)throw recordError('Ungültiger Seitenbereich.');return i;}
function validDate(v){
 const s=text(v);if(!s)return null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw recordError('Ungültiges Gültigkeitsdatum.');
 return s;
}
function source(v){
 const s=text(v);if(!s)return null;
 try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.href.length>2048)throw Error();return u.href;}catch{throw recordError('Bitte eine gültige HTTPS-Quellenadresse angeben.');}
}
function version(v){const n=Number(v);if(!Number.isSafeInteger(n)||n<1)throw recordError('Ungültige Versionsnummer.');return n;}
export function lawSearchFilter(raw){
 const s=text(raw).slice(0,100).replace(/[^\p{L}\p{N}\s§-]/gu,' ').replace(/\s+/g,' ').trim();
 // PostgREST expression syntax is never accepted from the client.
 return s?`(title.ilike.*${s}*,category.ilike.*${s}*,reference.ilike.*${s}*,content.ilike.*${s}*)`:null;
}
export async function lawsDispatch(method,args,env,token){
 if(!LAW_METHODS.includes(method))return undefined;
 const au=await authz(env,token,'laws.view',{fresh:true});
 const manage=effectivePermission(au,'laws.manage');
 if(['saveLaw','getLawHistory','getLawVersion'].includes(method)&&!manage)throw recordError('Keine Berechtigung zur Gesetzesverwaltung.',403);
 if(method==='getLaws'){
  const d=args[1]||{},q={select:LAW_META,order:'category.asc,title.asc,id.asc',offset:String(page(d.offset)),limit:'51'};
  if(!manage)q.status='eq.published';
  else if(['draft','published','archived'].includes(d.status))q.status='eq.'+d.status;
  const filter=lawSearchFilter(d.search);if(filter)q.or=filter;
  const rows=await db(env,TABLE,{query:q});return {items:rows.slice(0,50),hasMore:rows.length>50,canManage:manage};
 }
 if(method==='getLaw'){
  const q={select:LAW_META+',content',id:'eq.'+identifier(args[1]),limit:'1'};if(!manage)q.status='eq.published';
  const r=(await db(env,TABLE,{query:q}))?.[0];if(!r)throw recordError('Gesetzestext nicht gefunden.',404);return r;
 }
 if(method==='getLawHistory'||method==='getLawVersion'){
  const q={select:LAW_META.replace(/^id,/,'law_id,')+(method==='getLawVersion'?',content':''),law_id:'eq.'+identifier(args[1]),order:'version.desc',limit:method==='getLawHistory'?'51':'1'};
  if(method==='getLawHistory')q.offset=String(page(args[2]));else q.version='eq.'+version(args[2]);
  const rows=await db(env,HISTORY,{query:q});
  if(method==='getLawHistory')return {items:rows.slice(0,50),hasMore:rows.length>50};
  if(!rows.length)throw recordError('Version nicht gefunden.',404);return rows[0];
 }
 const d=args[1]||{},title=text(d.title),category=text(d.category),reference=text(d.reference),content=String(d.content??''),status=text(d.status);
 if(!title||title.length>180||!category||category.length>100||reference.length>100||!content.trim()||content.length>500000||!['draft','published','archived'].includes(status))throw recordError('Titel, Kategorie, Gesetzestext und gültiger Status erforderlich. Inhalt maximal 500.000 Zeichen.');
 if(!d.id&&status==='archived')throw recordError('Ein neuer Gesetzestext kann nicht direkt archiviert werden.');
 const patch={title,category,reference,content,source_url:source(d.source_url),effective_on:validDate(d.effective_on),status,updated_by:au.user.id,updated_by_name:au.user.name||''};
 const rows=await db(env,TABLE,d.id?{method:'PATCH',query:{id:'eq.'+identifier(d.id),version:'eq.'+version(d.version),select:LAW_META},body:patch,prefer:'return=representation'}:{method:'POST',query:{select:LAW_META},body:{...patch,id:id('LAW')},prefer:'return=representation'});
 if(!rows?.length)throw recordError(d.id?'Der Gesetzestext wurde zwischenzeitlich geändert. Bitte öffne ihn erneut; deine Eingaben bleiben erhalten.':'Die Datenbank hat die Speicherung nicht bestätigt.',d.id?409:502);
 return rows[0];
}
