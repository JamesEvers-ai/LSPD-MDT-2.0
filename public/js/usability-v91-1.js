/* Local per-account preferences, never credentials, record text or case names. */
(()=>{
 'use strict';
 const nav=()=>window.LSPDNavigation86,root=document.documentElement;
 const defaults=Object.freeze({compact:false,reduceMotion:false,autoGuide:true,start:'dashboard',notificationSound:false});
 let account='',prefs={...defaults},audio=null;
 const key=()=> 'lspd.ux.v91.1.'+account;
 function sanitize(p){const v={...defaults};for(const k of ['compact','reduceMotion','autoGuide','notificationSound'])if(typeof p?.[k]==='boolean')v[k]=p[k];if(typeof p?.start==='string'&&/^[a-z-]+$/.test(p.start))v.start=p.start;return v;}
 function store(){if(!account)return;try{localStorage.setItem(key(),JSON.stringify(prefs));}catch{window.FIB_MDT_NOTIFICATIONS?.info('Einstellungen','Die Einstellung bleibt nur für diese Sitzung aktiv.');}}
 function apply(){root.toggleAttribute('data-mdt-compact',prefs.compact);root.toggleAttribute('data-mdt-reduce-motion',prefs.reduceMotion);
  const host=document.getElementById('lspdUxSettings');if(host){
   host.querySelectorAll('[data-ux-pref]').forEach(x=>{x.checked=!!prefs[x.dataset.uxPref];});
   const select=host.querySelector('#lspdStartPage');if(select){const allowed=nav()?.items()||[];select.replaceChildren();for(const item of allowed){const o=document.createElement('option');o.value=item.id;o.textContent=item.title;select.append(o);}const desired=allowed.some(x=>x.id===prefs.start)?prefs.start:allowed[0]?.id||'';select.value=desired;window.FIB_MDT_SELECTS?.refresh(host);}
  }
  window.dispatchEvent(new CustomEvent('lspd:ux-settings',{detail:{...prefs}}));
 }
 function sync(){const next=nav()?.user()||'';if(next!==account){account=next;prefs={...defaults};if(account)try{prefs=sanitize(JSON.parse(localStorage.getItem(key())||'{}'));}catch{}apply();}}
 function set(k,value){sync();if(!account||!Object.hasOwn(defaults,k))return;if(k==='start'&&!(nav()?.items()||[]).some(x=>x.id===value))return;prefs=sanitize({...prefs,[k]:value});store();apply();}
 function tone(){if(!account||!prefs.notificationSound||!audio||audio.state!=='running'||document.visibilityState!=='visible')return;try{const osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=740;gain.gain.setValueAtTime(0.045,audio.currentTime);gain.gain.exponentialRampToValueAtTime(0.001,audio.currentTime+.14);osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+.15);}catch{}}
 function unlock(){if(!prefs.notificationSound&&!document.querySelector('[data-ux-pref="notificationSound"]')?.checked)return;try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;audio||=new Audio();audio.resume().catch(()=>{});}catch{}}
 function bind(){
  const host=document.getElementById('lspdUxSettings');if(!host)return;
  host.addEventListener('change',e=>{const target=e.target;if(target.matches('[data-ux-pref]')){set(target.dataset.uxPref,target.checked);if(target.dataset.uxPref==='notificationSound'&&target.checked){unlock();tone();}}else if(target.id==='lspdStartPage')set('start',target.value);});
  host.querySelector('#lspdResetUx')?.addEventListener('click',()=>{prefs={...defaults};store();apply();});
  document.addEventListener('pointerdown',unlock,{passive:true});sync();apply();
 }
 const inlineEditors=new Set();
 function registerEditor(check){inlineEditors.add(check);const off=()=>inlineEditors.delete(check);window.__fibPageLifecycle?.addCleanup(off);return off;}
 function inlineState(){const states=[...inlineEditors].map(fn=>{try{return fn()||{};}catch{return {};}});return {busy:states.some(x=>x.busy),dirty:states.some(x=>x.dirty)};}
 async function allowInlineLeave(){const state=inlineState();if(state.busy){window.FIB_MDT_NOTIFICATIONS?.info('Speicherung läuft','Bitte warte einen Moment.');return false;}if(!state.dirty)return true;return window.FIB_MDT_MODAL?.confirm({title:'Ungespeicherte Änderungen',message:'Möchtest du den Bereich verlassen und die Eingaben verwerfen?',cancelText:'Weiter bearbeiten',confirmText:'Verwerfen',danger:true});}
 window.LSPDUX={registerEditor,inlineState,allowInlineLeave,get:()=>({...prefs}),initialPage:()=>{sync();const items=nav()?.items()||[];return items.some(x=>x.id===prefs.start)?prefs.start:items[0]?.id||'dashboard';},tone};
 window.addEventListener('fib-mdt:session-ready',sync);window.addEventListener('fib-mdt:permissions-changed',()=>{sync();apply();});
 for(const type of ['fib-mdt:session-cleared','fib-mdt:session-invalid'])window.addEventListener(type,()=>{account='';prefs={...defaults};if(audio){try{audio.close();}catch{}audio=null;}apply();});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();
