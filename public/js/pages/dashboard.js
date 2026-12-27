(function () {
  "use strict";
  const root=document.getElementById("fibDashboard");
  if(!root)return;
  const life=window.__fibPageLifecycle;
  const byId=id=>root.querySelector('#'+id);
  const can=key=>typeof hasPermission==='function'&&hasPermission(key);
  const getUser=()=>typeof currentUser!=='undefined'?currentUser:window.currentUser;
  const getToken=()=>sessionStorage.getItem('fib_mdt_session')||sessionStorage.getItem('lspd_mdt_session')||'';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const set=(id,v)=>{const el=byId(id);if(el)el.textContent=v??'—';};
  const time=v=>new Date(v).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
  const recordPermissions=['records.investigations.view','records.reports.view','records.ia.view','records.highcommand.view'];
  const stats=[['warrants','openWarrants','dashboardWarrantCount','warrants.view'],['wanted','activeWanted','dashboardSearchCount','wanted.view'],['records','openRecords','dashboardRecordCount','records.view'],['users','activeUsers','dashboardUserCount','officers.view'],['patrols','activePatrols','dashboardPatrolCount','patrols.view']];
  const actions=[['patrols','Leitstelle','Aktive Streifen und Einsatzdaten','◉'],['officers','Personalakte','Beamte und Dienstinformationen','▣'],['records','Akten & Berichte','Ermittlungen und Berichte','▤'],['wanted','BOLO-Einträge','Aktuelle Ausschreibungen','⌕'],['warrants','Haftbefehle','Offene Verfahren','⚑'],['workspace','Meine Abteilung','Personal, Aufgaben und Anträge','▣'],['announcements','Bekanntmachungen','Dienstliche Mitteilungen','ⓘ'],['calendar','Kalender','Termine und Urlaube','▦'],['bonuses','Bonus / Buchhaltung','Einreichungen und Auszahlungen','$'],['academy','Police Academy','Ausbildung und Prüfungen','△'],['vacations','Urlaubsanträge','Abwesenheiten verwalten','◇'],['uniform-catalog','Dienstkleidung','Persönliche Uniformvorgaben','□'],['armory','Waffenkammer & Ausrüstung','Persönliche Ausrüstungsfreigaben','▣'],['lawyers','Anwaltskammer','Zugelassene Anwälte','✎']];
  let alive=true,initialized=false,loading=false,refreshPending=false,serial=0;
  const valid=()=>alive&&root.isConnected&&can('dashboard.view');
  function go(page){if(valid()&&typeof navigateTo==='function')navigateTo(page);}
  function allowed(page){const item=(typeof NAVIGATION!=='undefined'?NAVIGATION:[]).flatMap(s=>s.items||[]).find(i=>i.id===page);if(!item)return false;if(page==='records'&&!recordPermissions.some(can))return false;return typeof canAccessNavigation==='function'&&canAccessNavigation(item);}
  function clock(){set('dashboardClock',new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}));set('dashboardDate',new Date().toLocaleDateString('de-DE',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}));}
  function profile(){const user=getUser()||{},name=String(user.name||user.username||'');set('dashboardWelcomeTitle',name?'Willkommen, '+name:'Willkommen');set('dashboardUserName',name||'—');set('dashboardUserRank',user.rankName||user.rank||'Kein Rang');set('dashboardSystemRank',user.rankName||user.rank||'Kein Rang');set('dashboardMasterStatus',user.master?'Ja':'Nein');set('dashboardDepartment',typeof myDepartment!=='undefined'&&myDepartment?myDepartment:'—');set('dashboardAccessStatus','Autorisiert');set('dashboardPermissionCount',user.master?'Master':String((typeof myPermissions!=='undefined'?myPermissions:[]).filter(can).length));const avatar=byId('dashboardProfileAvatar');if(avatar){const initials=name.split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'L';avatar.textContent=initials;if(user.profileImage){const img=document.createElement('img');img.alt='Profilbild';img.src=user.profileImage;img.addEventListener('error',()=>{avatar.textContent=initials;},{once:true});avatar.replaceChildren(img);}}}
  function renderActions(){const area=byId('dashboardQuickActions');area.replaceChildren();const favorites=(window.LSPDQuick86?.getFavorites()||[]).filter(x=>x.id!=='dashboard'&&allowed(x.id));const chosen=favorites.length?favorites.map(x=>[x.id,x.title,x.section,'']):actions;for(const [page,label,desc,icon] of chosen){if(!allowed(page))continue;const b=document.createElement('button');b.type='button';b.className='dashboard-quick-action';b.dataset.page=page;b.innerHTML=`<span class="dashboard-quick-action-icon" aria-hidden="true">${typeof navIcon==='function'?navIcon(page):esc(icon)}</span><span class="dashboard-action-copy"><strong class="dashboard-quick-action-title">${esc(label)}</strong><span class="dashboard-quick-action-description">${esc(desc)}</span></span><span class="dash-arrow" aria-hidden="true">›</span>`;b.onclick=()=>go(page);area.append(b);}if(!area.children.length)area.textContent='Keine weiteren Bereiche freigeschaltet.';const hint=area.closest('section')?.querySelector('.dashboard-card-header .dash-muted');if(hint)hint.textContent=favorites.length?'Deine Favoriten':'Freigegebene Module';}
  function renderMyWork(){
    const area=byId('dashboardMyTasks'),links=byId('dashboardPersonalActions');if(!area||!links||!valid())return;
    const feed=window.LSPDNoticeCenter?.snapshot();area.replaceChildren();links.replaceChildren();
    function action(parent,title,sub,fn){const b=document.createElement('button');b.type='button';b.className='lspd-ux-link';const span=document.createElement('span');span.textContent=title;if(sub){const note=document.createElement('small');note.textContent=sub;span.append(note);}b.append(span);const arrow=document.createElement('span');arrow.textContent='›';b.append(arrow);b.onclick=fn;parent.append(b);}
    if(!feed?.loaded)area.textContent='Benachrichtigungen werden geladen …';
    else {
      const tasks=feed.items.filter(x=>x.actionRequired);
      const unread=feed.items.filter(x=>!x.read&&!x.actionRequired);
      const shown=[...tasks,...unread].slice(0,5);
      if(!shown.length)area.textContent='Keine offenen Aufgaben oder ungelesenen Meldungen in den zuletzt geladenen Benachrichtigungen.';
      for(const item of shown)action(area,item.title,item.actionRequired?'Handlung erforderlich':'Neue Information',()=>window.LSPDNoticeCenter?.openItem(item));
      if(tasks.length+unread.length>shown.length)action(area,'Weitere Meldungen anzeigen',null,()=>window.LSPDNoticeCenter?.open('all'));
    }
    const uid=String(getUser()?.id||'');
    if(uid&&allowed('officers'))action(links,'Meine Personalakte',null,()=>window.LSPDQuick86?.goTarget('officers',{id:uid}));
    if(allowed('academy-pass'))action(links,'Meine Ausbildung',null,()=>go('academy-pass'));
    if(allowed('workspace'))action(links,'Meine Abteilung',null,()=>go('workspace'));
    if(allowed('applications')&&can('applications.manage'))action(links,'Anträge bearbeiten',null,()=>window.LSPDQuick86?.goTarget('applications',{action:'review'}));
    if(allowed('command-center')&&can('command.view'))action(links,'Führungsübersicht',null,()=>go('command-center'));
  }
  function applyAccess(access){for(const [key,,id,permission] of stats){const el=byId(id);if(!el)continue;const local=can(permission)&&(key!=='records'||recordPermissions.some(can));el.closest('.dashboard-stat').hidden=!(local&&access?.[key]!==false);}byId('dashboardStats').hidden=!stats.some(([, ,id])=>!byId(id).closest('.dashboard-stat').hidden);byId('dashboardAnnouncementsCard').hidden=!(can('announcements.view')&&access?.announcements!==false);}
  function render(data){if(!valid()||!data?.access)return;applyAccess(data.access);for(const [key,field,id] of stats){const el=byId(id);const count=data[field];el.textContent=count==null?'—':Number(count).toLocaleString('de-DE');el.title=count==null?'Zahl derzeit nicht verfügbar':'';}const area=byId('dashboardAnnouncements');if(!byId('dashboardAnnouncementsCard').hidden){if(data.announcements===null)area.textContent='Bekanntmachungen derzeit nicht verfügbar.';else if(!data.announcements?.length)area.textContent='Keine aktiven Bekanntmachungen.';else area.innerHTML=data.announcements.map(r=>`<article class="dashboard-announcement-item${r.important?' important':''}"><div class="dashboard-announcement-title">${r.important?'<span class="dash-important">Wichtig</span> ':''}${esc(r.title||'Bekanntmachung')}${r.acknowledgement?.required&&!r.acknowledgement.at?' · Kenntnisnahme offen':''}</div><div class="dashboard-announcement-meta">${r.eventDate?esc(new Date(r.eventDate).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'})):''}</div><div class="dashboard-announcement-text mdt-rich-content">${window.MDTRichText ? window.MDTRichText.render(r.description||'') : esc(r.description||'')}</div></article>`).join('');}set('dashboardDepartment',data.profileDepartment??'—');set('dashboardUpdatedAt',data.updatedAt?'Stand '+time(data.updatedAt):'Stand unbekannt');}
  async function load(force=false){if(!valid())return;if(loading){refreshPending=true;return;}loading=true;const id=++serial;const btn=byId('dashboardRefresh');btn.disabled=true;set('dashboardUpdatedAt','Wird aktualisiert …');try{const data=await window.runServer('getDashboardStatistics',getToken(),force===true);if(valid()&&id===serial)render(data);}catch(e){if(valid()&&id===serial){applyAccess();set('dashboardUpdatedAt','Aktualisierung fehlgeschlagen');}}finally{if(valid()&&id===serial){loading=false;btn.disabled=false;if(refreshPending){refreshPending=false;load();}}}}
  function initialize(){if(initialized||!valid())return;initialized=true;profile();clock();applyAccess();renderActions();renderMyWork();load();}
  if(!valid()){root.textContent='Für das Dashboard fehlt die erforderliche Berechtigung.';return;}
  for(const [key,,id] of stats){const btn=byId(id).closest('button');btn.onclick=()=>go(key==='users'?'officers':key==='patrols'?'patrols':key);}
  byId('dashboardRefresh').onclick=()=>load(true);byId('dashboardAnnouncementsLink').onclick=()=>go('announcements');
  life.interval(clock,1000);life.on(window,'fib-mdt:refresh-request',()=>{if(valid()&&document.visibilityState==='visible')load();});
  life.on(window,'fib-mdt:data-changed',e=>{if(/Record|Wanted|Patrol|Duty|ModuleItem|Warrant|Personnel|system/i.test(String(e.detail?.method||'')))load();});
  byId('dashboardNoticeLink')?.addEventListener('click',()=>window.LSPDNoticeCenter?.open('all'));
  life.on(window,'lspd:notification-feed',renderMyWork);
  life.on(window,'fib-mdt:permissions-changed',()=>{if(valid()){profile();renderActions();renderMyWork();}});
  life.on(window,'lspd:quick-favorites',()=>{if(valid())renderActions();});
  life.addCleanup(()=>{alive=false;serial++;});
  window.initializeDashboard=initialize;initialize();
})();
