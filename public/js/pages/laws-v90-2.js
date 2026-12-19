(()=>{
'use strict';
const root=document.getElementById('lspdLaws');if(!root)return;
const $=id=>root.querySelector('#'+id),m=()=>window.FIB_MDT_MODAL;
const token=()=>sessionStorage.getItem('fib_mdt_session')||'';
const ownToken=token(),alive=()=>root.isConnected&&ownToken===token();
const api=(method,...args)=>window.runServer(method,ownToken,...args);
const notify=(type,title,message)=>window.FIB_MDT_NOTIFICATIONS?.[type]?.(title,message);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const statusLabel=v=>({draft:'Entwurf',published:'Veröffentlicht',archived:'Archiviert'}[v]||v);
const formatDate=v=>v?String(v).slice(0,10).split('-').reverse().join('.'):'';
let offset=0,manage=false,selected=null,items=[],listEpoch=0,detailEpoch=0,editEpoch=0,timer;
function message(text){$('lawNotice').textContent=text;}
function clearDetail(text='Wähle einen Gesetzestext aus dem Verzeichnis.'){
 selected=null;$('lawDetail').hidden=true;$('lawPlaceholder').textContent=text;$('lawPlaceholder').hidden=false;
}
function drawList(){
 const host=$('lawList');host.replaceChildren();let category='';
 for(const r of items){
  if(r.category!==category){category=r.category;host.append(node('div',category,'law-cat'));}
  const b=node('button',null,'law-row');b.type='button';b.dataset.id=r.id;b.setAttribute('aria-pressed',String(selected?.id===r.id));b.append(node('strong',r.title),node('span',[r.reference,manage?statusLabel(r.status):''].filter(Boolean).join(' · '),'law-small'));b.onclick=()=>loadDetail(r.id);host.append(b);
 }
}
async function loadList({selectId=null}={}){
 clearTimeout(timer);const epoch=++listEpoch;++detailEpoch;
 $('lawPrev').disabled=$('lawNext').disabled=true;message('Gesetzestexte werden geladen …');clearDetail();$('lawList').replaceChildren();
 try{
  const result=await api('getLaws',{search:$('lawSearch').value,status:$('lawStatus').value,offset});
  if(!alive()||epoch!==listEpoch)return;
  manage=result.canManage===true;items=result.items||[];$('lawNew').hidden=$('lawStatusLabel').hidden=!manage;
  if(!items.length&&offset>0){offset=Math.max(0,offset-50);return loadList();}
  drawList();message(items.length?items.length+' Gesetzestexte auf dieser Seite':'Keine passenden Gesetzestexte gefunden.');
  $('lawPage').textContent='Seite '+(offset/50+1);$('lawPrev').disabled=offset===0;$('lawNext').disabled=!result.hasMore;
  if(selectId)await loadDetail(selectId);
 }catch(e){if(alive()&&epoch===listEpoch){message(e.message||'Die Gesetzestexte konnten nicht geladen werden.');notify('error','Gesetzestexte',e.message||'Laden fehlgeschlagen.');}}
}
async function loadDetail(id){
 const epoch=++detailEpoch;if(!alive())return;
 clearDetail('Gesetzestext wird geladen …');
 try{
  const r=await api('getLaw',id);if(!alive()||epoch!==detailEpoch)return;selected=r;
  $('lawDetail').hidden=false;$('lawPlaceholder').hidden=true;$('lawTitle').textContent=r.title;
  $('lawMeta').textContent=[r.category,r.reference,'Fassung '+r.version,r.effective_on?'Gültig seit '+formatDate(r.effective_on):'',manage?statusLabel(r.status):'',r.updated_at?'Stand '+formatDate(r.updated_at):''].filter(Boolean).join(' · ');
  $('lawReader').textContent=r.content;const a=$('lawSource');a.hidden=true;a.removeAttribute('href');
  try{const u=new URL(r.source_url);if(u.protocol==='https:'&&!u.username&&!u.password){a.href=u.href;a.hidden=false;}}catch{}
  $('lawEdit').hidden=$('lawHistory').hidden=!manage;drawList();
 }catch(e){if(alive()&&epoch===detailEpoch){clearDetail(e.message||'Gesetzestext nicht verfügbar.');notify('error','Gesetzestext',e.message||'Laden fehlgeschlagen.');}}
}
function openEditor(r={}){
 if(!manage||!m()||!alive())return;const epoch=++editEpoch;
 m().open({title:r.id?'Gesetzestext bearbeiten':'Gesetzestext hinzufügen',subtitle:'Nur veröffentlichte Texte sind für Leser sichtbar.',body:`<div id="lawEditor" class="law-editor"><div class="law-fields"><label>Titel<input id="lawEdTitle" maxlength="180"></label><label>Kürzel / Paragraph<input id="lawEdReference" maxlength="100" placeholder="z. B. StGB § 12"></label><label>Kategorie<input id="lawEdCategory" maxlength="100"></label><label>Gültig seit (optional)<input id="lawEdEffective" type="date"></label></div><label>Offizielle Quelle (HTTPS, optional)<input id="lawEdSource" type="url" maxlength="2048"></label><label>Status<select id="lawEdStatus"><option value="draft">Entwurf</option><option value="published">Veröffentlicht</option>${r.id?'<option value="archived">Archiviert</option>':''}</select></label><label>Gesetzeswortlaut<textarea id="lawEdContent" maxlength="500000" placeholder="Offiziellen Gesetzestext einfügen …"></textarea></label><div id="lawEdError" class="law-error" role="alert"></div></div>`,saveVisible:true,saveText:'Speichern',cancelText:'Abbrechen',onClose:()=>{++editEpoch;},onSave:async button=>{
  const editor=document.getElementById('lawEditor');if(!editor||epoch!==editEpoch||!alive())return;
  const get=id=>editor.querySelector('#'+id);const err=get('lawEdError');err.textContent='';
  const data={id:r.id,version:r.version,title:get('lawEdTitle').value,category:get('lawEdCategory').value,reference:get('lawEdReference').value,effective_on:get('lawEdEffective').value,source_url:get('lawEdSource').value,status:get('lawEdStatus').value,content:get('lawEdContent').value};
  const current=()=>alive()&&epoch===editEpoch&&editor.isConnected;
  if(!String(data.content).trim()||!data.title.trim()||!data.category.trim()){err.textContent='Titel, Kategorie und Gesetzeswortlaut sind erforderlich.';return;}
  button.disabled=true;try{const saved=await api('saveLaw',data);if(current())m().close();if(alive()){notify('success','Gesetzestext gespeichert','Fassung '+saved.version);offset=0;$('lawStatus').value='';$('lawSearch').value='';await loadList({selectId:saved.id});}}
  catch(e){if(current()){err.textContent=e.message||String(e);notify('error','Speichern fehlgeschlagen',err.textContent);}}
  finally{if(current())button.disabled=false;}
 }});
 const editor=document.getElementById('lawEditor');if(!editor)return;
 for(const [suffix,field] of Object.entries({Title:'title',Reference:'reference',Category:'category',Effective:'effective_on',Source:'source_url',Status:'status',Content:'content'})){const e=editor.querySelector('#lawEd'+suffix);e.value=r[field]??(field==='status'?'draft':'');}
 window.FIB_MDT_SELECTS?.refresh(editor);
}
async function history(r,offset=0){
 if(!manage||!r||!m())return;const epoch=++editEpoch;
 m().open({title:'Versionshistorie',subtitle:r.title,body:'<div id="lawHistoryContent" class="law-editor">Versionen werden geladen …</div>',saveVisible:false,onClose:()=>{++editEpoch;}});
 const host=document.getElementById('lawHistoryContent');const current=()=>alive()&&epoch===editEpoch&&host?.isConnected;
 try{
  const result=await api('getLawHistory',r.id,offset);if(!current())return;host.replaceChildren();
  const rows=node('div',null,'law-history-rows');host.append(rows);
  for(const item of result.items||[]){const b=node('button','Fassung '+item.version+' · '+statusLabel(item.status)+' · '+formatDate(item.updated_at)+' · '+item.updated_by_name);b.type='button';b.onclick=async()=>{b.disabled=true;try{const v=await api('getLawVersion',r.id,item.version);if(current()){const content=node('div',v.content,'law-history-body');host.replaceChildren(node('h3',v.title+' · Fassung '+v.version),content);const back=node('button','Zurück zur Historie');back.onclick=()=>history(r,offset);host.append(back);}}catch(e){if(current())notify('error','Version nicht verfügbar',e.message);}finally{b.disabled=false;}};rows.append(b);}
  if(offset>0){const prev=node('button','Vorherige Seite');prev.onclick=()=>history(r,Math.max(0,offset-50));host.append(prev);}
  if(result.hasMore){const next=node('button','Weitere Fassungen');next.onclick=()=>history(r,offset+50);host.append(next);}
 }catch(e){if(current())host.textContent=e.message||'Versionshistorie nicht verfügbar.';}
}
$('lawNew').onclick=()=>openEditor();$('lawEdit').onclick=()=>selected&&openEditor(selected);$('lawHistory').onclick=()=>history(selected);
$('lawCopy').onclick=async()=>{if(!selected)return;try{await navigator.clipboard.writeText(selected.content);notify('success','Text kopiert','Gesetzeswortlaut in der Zwischenablage.');}catch{notify('error','Kopieren nicht möglich','Bitte den Text im Lesebereich markieren und kopieren.');}};
$('lawRefresh').onclick=()=>loadList();$('lawPrev').onclick=()=>{offset=Math.max(0,offset-50);loadList();};$('lawNext').onclick=()=>{offset+=50;loadList();};
$('lawSearch').oninput=()=>{clearTimeout(timer);++listEpoch;++detailEpoch;offset=0;timer=setTimeout(()=>{if(alive())loadList();},300);};$('lawStatus').onchange=()=>{clearTimeout(timer);offset=0;loadList();};
const quick=()=>window.LSPDQuick86?.takeTarget?.('laws');
loadList({selectId:quick()?.id});
window.__fibPageLifecycle?.on(window,'lspd:quick-target',()=>{const t=quick();if(alive()&&t?.id)loadDetail(t.id);});
})();
