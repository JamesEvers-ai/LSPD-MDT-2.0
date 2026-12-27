/* Record editor helpers: append only, use metadata lists, never store drafts outside the editor. */
(()=>{
 'use strict';
 const templates=Object.freeze({
  investigation:'## Sachverhalt\n\n## Beteiligte\n\n## Ermittlungsstand\n\n## Beweismittel\n\n## Weitere Maßnahmen\n',
  report:'## Anlass und Sachverhalt\n\n## Beteiligte\n\n## Durchgeführte Maßnahmen\n\n## Ergebnis / Übergabe\n',
  ia:'## Anlass\n\n## Sachverhalt\n\n## Feststellungen\n\n## Bewertung und weitere Schritte\n',
  highcommand:'## Gegenstand\n\n## Sachverhalt\n\n## Entscheidung\n\n## Zuständigkeit / Wiedervorlage\n'
 });
 function append(editor,value){
  if(!editor?.isConnected||editor.disabled||editor.readOnly)return false;
  const old=editor.value,add=(old.trim()?'\n\n':'')+String(value);
  if(old.length+add.length>editor.maxLength&&editor.maxLength>0){window.FIB_MDT_NOTIFICATIONS?.error('Akteninhalt zu lang','Bitte kürze den Inhalt vor dem Einfügen.');return false;}
  editor.value=old+add;editor.dispatchEvent(new Event('input',{bubbles:true}));editor.focus({preventScroll:true});editor.setSelectionRange?.(editor.value.length,editor.value.length);return true;
 }
 function mount(body,{getType,token,can}){
  const editor=body?.querySelector('#recordContent');if(!editor)return;
  const tools=body.querySelector('[data-record-tools]');if(!tools)return;
  const type=()=>getType()||'report';
  const create=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;};
  const action=(txt,fn)=>{const b=create('button',txt,'lspd-ux-link');b.type='button';b.onclick=fn;return b;};
  const row=create('div',null,'lspd-ux-actions'),hint=create('p','Verweise werden als nachvollziehbare Textangabe in den Akteninhalt übernommen.');tools.append(row,hint);
  row.append(action('Aktenvorlage einfügen',()=>append(editor,templates[type()]||templates.report)));
  const panel=create('div');panel.hidden=true;tools.append(panel);
  const label=create('label','Suchbegriff'),input=create('input');input.type='search';input.maxLength=100;input.placeholder='Titel, Paragraph oder Name';input.setAttribute('aria-label','Verweise durchsuchen');label.append(input);
  const controls=create('div',null,'lspd-ux-tools'),results=create('div',null,'lspd-ux-results'),status=create('p');status.setAttribute('role','status');
  let kind='',generation=0;
  const available=()=>editor.isConnected&&body.contains(editor)&&token()&& !body.inert;
  async function search(){
   if(!available())return;const text=input.value.trim();if(text.length<2){status.textContent='Bitte mindestens zwei Zeichen eingeben.';return;}
   const rev=++generation,mode=kind,t=token();results.replaceChildren();status.textContent='Suche läuft …';find.disabled=true;
   try{
    const rows=mode==='law'?(await window.runServer('getLaws',t,{search:text,status:'published',offset:0})).items:await window.runServer('getWanted',t,text,20);
    if(!available()||rev!==generation||t!==token()||mode!==kind)return;
    const items=(rows||[]).filter(r=>mode!=='law'||r.status==='published').slice(0,20);
    status.textContent=items.length?items.length+' Treffer – Einfügen per Klick':'Keine passenden Einträge gefunden.';
    for(const r of items){
     const label=mode==='law'?[r.reference,r.title].filter(Boolean).join(' · '):[r.name,r.plate].filter(Boolean).join(' · ');
     const value=mode==='law'?'Gesetzesverweis: '+label+(r.version?' (Fassung '+r.version+')':''):'BOLO-Verweis: '+label+' (ID: '+r.id+')';
     results.append(action(label,()=>{if(available()&&rev===generation&&can(mode==='law'?'laws.view':'wanted.view'))append(editor,value);}));
    }
   }catch(e){if(available()&&rev===generation)status.textContent=e.message||'Die Suche ist fehlgeschlagen.';}
   finally{if(rev===generation)find.disabled=false;}
  }
  const find=action('Suchen',search);controls.append(label,find);panel.append(controls,status,results);
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search();}};
  input.oninput=()=>{generation++;results.replaceChildren();status.textContent='';find.disabled=false;};
  const show=mode=>{generation++;if(kind===mode&&!panel.hidden){panel.hidden=true;kind='';return;}kind=mode;panel.hidden=false;input.value='';results.replaceChildren();find.disabled=false;status.textContent=mode==='law'?'Veröffentlichte Gesetzestexte suchen.':'Vorhandene BOLOs suchen.';input.focus();};
  if(can('laws.view'))row.append(action('Gesetzesverweis',()=>show('law')));
  if(can('wanted.view'))row.append(action('BOLO-Verweis',()=>show('bolo')));
 }
 window.LSPDRecordWorkflow={mount,append,templates};
})();
