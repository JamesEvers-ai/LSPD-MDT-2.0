(() => {
 'use strict';
 const key='lspd.mdt.theme.v1',root=document.documentElement;
 const media=window.matchMedia('(prefers-color-scheme: dark)');
 const valid=v=>['light','dark','system'].includes(v)?v:'light';
 let preference='light';try{preference=valid(localStorage.getItem(key));}catch{}
 function apply(value,persist=true){
  preference=valid(value);
  const current=preference==='system'?(media.matches?'dark':'light'):preference;
  root.dataset.lspdTheme=current;root.dataset.lspdThemePreference=preference;
  let saved=true;if(persist)try{localStorage.setItem(key,preference);}catch{saved=false;}
  document.querySelectorAll('input[name="lspdAppearance"]').forEach(r=>{r.checked=r.value===preference;});
  const status=document.getElementById('lspdAppearanceStatus');if(status)status.textContent=(preference==='system'?'Systemdarstellung aktiv · ':'Aktive Darstellung: ')+(current==='dark'?'Dunkel':'Hell')+(saved?'':' · Konnte nicht dauerhaft gespeichert werden.');
 }
 apply(preference,false);
 document.addEventListener('DOMContentLoaded',()=>apply(preference,false),{once:true});
 document.addEventListener('change',e=>{if(e.target.matches?.('input[name="lspdAppearance"]'))apply(e.target.value);});
 media.addEventListener('change',()=>{if(preference==='system')apply(preference,false);});
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null)apply(e.key===null?'light':e.newValue,false);});
})();
