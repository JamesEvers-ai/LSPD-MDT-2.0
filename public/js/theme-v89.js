(() => {
 'use strict';
 if(window.LSPDTheme)return;
 const key='lspd.mdt.theme.v1',root=document.documentElement;
 const media=typeof window.matchMedia==='function'?window.matchMedia('(prefers-color-scheme: dark)'):null;
 const valid=v=>['light','dark','system'].includes(v)?v:'light';
 let preference='light';try{preference=valid(localStorage.getItem(key));}catch{}
 function apply(value,persist=true){
  preference=valid(value);
  const current=preference==='system'?(media?.matches?'dark':'light'):preference;
  root.setAttribute('data-lspd-theme',current);root.setAttribute('data-lspd-theme-preference',preference);
  let saved=true;if(persist)try{localStorage.setItem(key,preference);}catch{saved=false;}
  document.querySelectorAll('button[data-lspd-appearance]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lspdAppearance===preference)));
  const status=document.getElementById('lspdAppearanceStatus');if(status)status.textContent=(preference==='system'?'Systemdarstellung aktiv · ':'Aktive Darstellung: ')+(current==='dark'?'Dunkel':'Hell')+(saved?'':' · Konnte nicht dauerhaft gespeichert werden.');
 }
 window.LSPDTheme=Object.freeze({setPreference:value=>apply(value),getPreference:()=>preference});
 apply(preference,false);
 function bindSettings(){
  document.querySelectorAll('button[data-lspd-appearance]').forEach(b=>b.addEventListener('click',()=>apply(b.dataset.lspdAppearance)));
  apply(preference,false);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindSettings,{once:true});else bindSettings();
 const systemChanged=()=>{if(preference==='system')apply(preference,false);};
 if(media?.addEventListener)media.addEventListener('change',systemChanged);else media?.addListener?.(systemChanged);
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null)apply(e.key===null?'light':e.newValue,false);});
})();
