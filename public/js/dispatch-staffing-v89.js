(() => {
 'use strict';
 const roles=[['dispatch','Dispatch'],['negotiation_1','Verhandlung 1'],['negotiation_2','Verhandlung 2'],['tactical_lead','EL Taktik'],['pursuit_lead','EL Verfolgung'],['incident_lead','Gesamt-EL']];
 let refreshCurrent=()=>{};
 function mount(root,lifecycle,getToken,{managed=false}={}){
  if(!root)return;
  let alive=true,model=null,loading=false,saving=false,editing=null,loadSerial=0,pendingModel=null;
  const notify=(kind,message)=>window.FIB_MDT_NOTIFICATIONS?.[kind]?.('Leitstellenbesetzung',message);
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
  const head=el('div','dispatch-staffing-heading');head.append(el('strong','','Leitstellenbesetzung'));const meta=el('small','','Wird geladen …');head.append(meta);
  const grid=el('div','dispatch-staffing-grid'),editor=el('div','dispatch-staffing-editor'),notice=el('div','dispatch-staffing-notice');notice.setAttribute('role','status');editor.hidden=true;root.replaceChildren(head,grid,notice,editor);
  function button(label,fn,cls='dispatch-staffing-action'){const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
  function canEdit(role){return !!model&&(model.master||(role==='dispatch'?(model.canClaim||model.ownDispatch):model.canManage));}
  function close(){editing=null;editor.hidden=true;editor.replaceChildren();}
  function render(){
   if(!alive||!model)return;
   meta.textContent=model.master?'Masterzugriff':model.ownDispatch?'Du bist im Dispatch':model.canClaim?'Dispatch frei':model.ownRole?'Bereits eingetragen · '+roles.find(r=>r[0]===model.ownRole)?.[1]:'Nur Lesezugriff';
   grid.replaceChildren();
   for(const [role,label] of roles){const slot=model.slots[role];const b=button('',()=>open(role,label),'dispatch-staffing-slot');b.dataset.role=role;b.classList.toggle('is-dispatch',role==='dispatch');b.classList.toggle('is-assigned',!!slot);b.disabled=saving||!canEdit(role);b.setAttribute('aria-label',`${label}: ${slot?.name||'Nicht besetzt'}`);b.setAttribute('aria-expanded',String(editing?.role===role));b.append(el('span','dispatch-staffing-label',label),el('span','dispatch-staffing-name',slot?slot.name+(slot.available?'':' · inaktiv'):'Nicht besetzt'));if(slot?.callSign)b.append(el('small','dispatch-staffing-callsign',slot.callSign));grid.append(b);}
  }
  function applySnapshot(data){
   if(!alive||!data)return;
   if(saving){if(!pendingModel||Number(data.version)>=Number(pendingModel.version))pendingModel=data;return;}
   if(model&&Number(data.version)<Number(model.version))return;
   if(editing&&data.version!==editing.version){editing.conflict=true;const hint=editor.querySelector('[data-staff-conflict]');if(!hint){const message=el('p','','Besetzung wurde zwischenzeitlich geändert. Deine Auswahl bleibt sichtbar. Bitte abbrechen und neu öffnen.');message.dataset.staffConflict='true';editor.append(message);}for(const b of editor.querySelectorAll('[data-staff-save]'))b.disabled=true;}
   const changed=!model||JSON.stringify(data)!==JSON.stringify(model);model=data;notice.textContent='';if(changed)render();
  }
  async function refresh(){
   if(!alive||loading||saving||document.visibilityState!=='visible')return;loading=true;const serial=++loadSerial;
   try{const data=await window.runServer('getDispatchStaffing',getToken());if(!alive||serial!==loadSerial)return;applySnapshot(data);
   }catch(e){if(!alive||serial!==loadSerial)return;notice.textContent=e.message||'Besetzung konnte nicht geladen werden.';if(!model)meta.textContent='Nicht verfügbar';else{model=null;close();grid.replaceChildren();} }
   finally{loading=false;}
  }
  async function save(role,userId,version){
   if(saving||!alive||editing?.conflict)return;let needsRefresh=true;saving=true;const serial=++loadSerial;render();for(const b of editor.querySelectorAll('button,select'))b.disabled=true;
   try{const data=await window.runServer('setDispatchStaffing',getToken(),{role,userId,version});if(!alive||serial!==loadSerial)return;model=data;needsRefresh=false;close();notify('success',userId?'Position erfolgreich besetzt.':'Position freigegeben.');}
   catch(e){if(!alive||serial!==loadSerial)return;notify('error',e.message||'Besetzung konnte nicht gespeichert werden.');if(e.status===409||e.status===403)close();}
   finally{if(alive&&serial===loadSerial){saving=false;render();for(const b of editor.querySelectorAll('button,select'))b.disabled=false;if(pendingModel){const next=pendingModel;pendingModel=null;applySnapshot(next);}if(needsRefresh){if(managed)window.LSPDDispatchLive?.request(false,true);else refresh();}}}
  }
  function decisionButton(label,action,context){const b=button(label,action,'dispatch-staffing-action primary');b.dataset.staffSave='true';b.disabled=!!context.conflict;return b;}
  async function open(role,label){
   if(!model||!canEdit(role)||saving)return;if(editing?.role===role){close();render();return;}
   close();const context={role,version:model.version};editing=context;editor.hidden=false;editor.append(el('strong','',label));render();
   const cancel=button('Abbrechen',()=>{close();render();});
   if(role==='dispatch'&&!model.master){
    const claim=model.canClaim;editor.append(el('p','',claim?'Dispatch selbst übernehmen.':'Dispatch freigeben. Die übrigen Positionen bleiben bestehen.'),decisionButton(claim?'Übernehmen':'Freigeben',()=>save(role,claim?currentId():null,context.version),context),cancel);return;
   }
   const status=el('small','','Mitarbeiter werden geladen …');editor.append(status,cancel);
   try{const options=await window.runServer('getDispatchStaffingOptions',getToken());if(!alive||editing!==context)return;
    const select=el('select','dispatch-staffing-select fib-modal-select');select.setAttribute('aria-label',`${label} – Mitarbeiter`);const free=el('option','','Nicht besetzt');free.value='';select.append(free);
    for(const user of options){const occupied=roles.find(([key])=>key!==role&&model.slots[key]?.id===user.id);const option=el('option','',user.name+(occupied?' · bereits '+occupied[1]:''));option.value=user.id;option.disabled=!!occupied;select.append(option);}
    const assigned=model.slots[role];if(assigned&&!options.some(u=>u.id===assigned.id)){const opt=el('option','',assigned.name+' · nicht verfügbar');opt.value=assigned.id;opt.disabled=true;select.append(opt);}
    select.value=assigned?.id||'';status.remove();editor.insertBefore(select,cancel);editor.insertBefore(decisionButton('Speichern',()=>save(role,select.value||null,context.version),context),cancel);window.FIB_MDT_SELECTS?.refresh(editor);select.focus();
   }catch(e){if(alive&&editing===context){status.textContent=e.message||'Mitarbeiter konnten nicht geladen werden.';notify('error',status.textContent);}}
  }
  // Server explicitly provides the authenticated account ID, never inferred from names.
  function currentId(){return model.viewerId;}
  refreshCurrent=refresh;let timer=null;if(!managed){refresh();timer=setInterval(()=>{if(document.visibilityState==='visible')refresh();},30000);}
  lifecycle?.addCleanup(()=>{alive=false;if(timer!==null)clearInterval(timer);if(refreshCurrent===refresh)refreshCurrent=()=>{};});
  return {apply:applySnapshot,refresh,clear:()=>{++loadSerial;saving=false;model=null;pendingModel=null;close();grid.replaceChildren();meta.textContent='Kein Zugriff';}};
 }
 window.LSPDDispatchStaffing={mount,refresh:()=>refreshCurrent()};
})();
