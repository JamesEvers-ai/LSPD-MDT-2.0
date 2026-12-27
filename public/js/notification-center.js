(() => {
 'use strict';
 const $=id=>document.getElementById(id),button=$('fibNotificationButton'),panel=$('fibNotificationPanel'),list=$('fibNotificationList'),badge=$('fibNotificationCount'),summary=$('fibNotificationSummary'),all=$('fibNotificationReadAll');
 if(!button||!panel)return;
 let session='',items=[],busy=false,marking=false,epoch=0,lastRefresh=0,mode='all',loaded=false;
 const token=()=>window.__fibSessionReady===false?'':(sessionStorage.getItem('fib_mdt_session')||'');
 const permitted=page=>window.LSPDNavigation86?.items().some(x=>x.id===page);
 const tabs=document.createElement('div');tabs.className='lspd-ux-notice-tabs lspd-ux-actions';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Benachrichtigungsfilter');
 for(const [id,title] of [['all','Alle'],['unread','Ungelesen'],['tasks','Aufgaben']]){const b=document.createElement('button');b.type='button';b.dataset.noticeMode=id;b.textContent=title;b.onclick=()=>{mode=id;paint();};tabs.append(b);}list.before(tabs);
 function close(){panel.hidden=true;button.setAttribute('aria-expanded','false');}
 function emit(){window.dispatchEvent(new CustomEvent('lspd:notification-feed'));}
 function snapshot(){return {loaded,items:items.map(x=>({...x})),unread:items.filter(x=>!x.read).length,tasks:items.filter(x=>x.actionRequired).length};}
 function activate(item){if(!permitted(item.page)){window.FIB_MDT_NOTIFICATIONS?.info("Benachrichtigung", "Für das verknüpfte Modul ist keine Berechtigung freigegeben.");return false;}close();if(item.targetId&&window.LSPDQuick86?.goTarget)window.LSPDQuick86.goTarget(item.page,{id:item.targetId,title:item.title,notification:true});else window.LSPDNavigation86.go(item.page);return true;}
 async function openItem(item){if(!item.read&&!(await mark([item.id])))return;activate(item);}
 function paint(){
  const n=items.filter(x=>!x.read).length,tasks=items.filter(x=>x.actionRequired).length;badge.hidden=!n;badge.textContent=String(n);button.setAttribute('aria-label',`Benachrichtigungen (${n} ungelesen)`);summary.textContent=`${n} ungelesen · ${tasks} Aufgaben`;all.disabled=!n;
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.noticeMode===mode));
  const shown=items.filter(x=>mode==='all'||mode==='unread'&&!x.read||mode==='tasks'&&x.actionRequired);
  list.replaceChildren();if(!shown.length){const empty=document.createElement('p');empty.className='fib-notice-empty';empty.textContent=loaded?(mode==='tasks'?'Keine offenen Aufgaben in den letzten Meldungen.':'Keine passenden Benachrichtigungen.'): 'Benachrichtigungen werden geladen …';list.append(empty);emit();return;}
  for(const item of shown){
   const el=document.createElement('button');el.type='button';el.className='fib-notice'+(item.read?'':' unread');const title=document.createElement('strong'),msg=document.createElement('span'),stamp=document.createElement('small');title.textContent=item.title;msg.textContent=item.message;const date=new Date(item.created_at);stamp.textContent=(Number.isNaN(date.getTime())?'':date.toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'}))+(item.read?' · Gelesen':' · Neu')+(item.actionRequired?' · Handlung erforderlich':'');el.append(title,msg,stamp);if(!permitted(item.page))el.title='Keine Berechtigung für das verknüpfte Modul';el.addEventListener('click',()=>openItem(item));list.append(el);
  }
  emit();
 }
 function syncSession(){const t=token();if(t!==session){session=t;epoch++;lastRefresh=0;items=[];busy=false;marking=false;loaded=false;mode='all';close();paint();}return t;}
 async function refresh(force=false){const t=syncSession();if(!t||busy||marking||document.visibilityState!=='visible'||(!force&&Date.now()-lastRefresh<30000)||typeof window.runServer!=='function')return;busy=true;lastRefresh=Date.now();const e=++epoch;try{const data=await window.runServer('getNotifications',t);if(e!==epoch||t!==token())return;const next=Array.isArray(data?.items)?data.items:[];const previous=new Set(items.map(x=>x.id));if(loaded&&next.some(x=>!x.read&&!previous.has(x.id)))window.LSPDUX?.tone();items=next;loaded=true;paint();}catch(err){if(e===epoch&&t===token()){summary.textContent='Abruf fehlgeschlagen – erneut öffnen';}}finally{if(e===epoch)busy=false;}}
 async function mark(ids){const t=syncSession();if(!t||!ids.length||marking)return false;marking=true;epoch++;busy=false;all.disabled=true;try{const data=await window.runServer('markNotificationsRead',t,ids);if(t!==token()||data?.success!==true)return false;const set=new Set(ids);items=items.map(x=>set.has(x.id)?{...x,read:true}:x);paint();return true;}catch(err){if(t===token())summary.textContent='Lesestatus konnte nicht gespeichert werden.';return false;}finally{if(t===token()){marking=false;all.disabled=!items.some(x=>!x.read);}}}
 function open(nextMode='all'){syncSession();mode=nextMode;panel.hidden=false;button.setAttribute('aria-expanded','true');paint();refresh(true);}
 button.addEventListener('click',()=>{syncSession();if(!panel.hidden){close();return;}open();});$('fibNotificationClose').addEventListener('click',close);all.addEventListener('click',()=>mark(items.filter(x=>!x.read).map(x=>x.id)));
 document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!button.contains(e.target))close();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){close();button.focus();}});
 let scheduled=null;function schedule(){if(scheduled!==null)return;scheduled=setTimeout(()=>{scheduled=null;refresh(true);},800);}
 window.addEventListener('fib-mdt:data-changed',e=>{if(e.detail?.method==='logout'){syncSession();close();return;}if(/Vacation|Bonus|Training|ModuleItem|Application|PersonnelAssistant|academyPassConfirm|academyPassSave|academySubmitTest|InternalFineCase|acknowledgeDocument/.test(e.detail?.method||''))schedule();});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
 window.addEventListener('fib-mdt:session-ready',()=>refresh());window.addEventListener('fib-mdt:session-cleared',syncSession);window.addEventListener('fib-mdt:session-invalid',()=>{epoch++;session='';busy=marking=false;items=[];loaded=false;paint();close();});window.addEventListener('fib-mdt:permissions-changed',()=>{epoch++;busy=marking=false;items=[];loaded=false;paint();refresh(true);});
 window.LSPDNoticeCenter={snapshot,open,openItem};
 setInterval(refresh,60000);refresh();
})();
