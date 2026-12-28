/* Shared editor lifecycle. No draft content is persisted or sent anywhere. */
(function(){
 'use strict';
 const selector='input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]):not([type=search]),textarea,select,[contenteditable=true]';
 const eligible=node=>!!node?.matches?.(selector)&&!node.readOnly&&!node.disabled&&!node.closest('[data-mdt-no-dirty]');
 function value(node){
  if(node.type==='checkbox'||node.type==='radio')return String(node.checked);
  if(node.type==='file')return JSON.stringify(Array.from(node.files||[],f=>[f.name,f.size,f.lastModified]));
  if(node.multiple&&node.options)return JSON.stringify(Array.from(node.options).filter(o=>o.selected).map(o=>o.value));
  if(node.isContentEditable)return node.textContent||'';
  return String(node.value??'');
 }
 function initial(node){
  if(node.type==='checkbox'||node.type==='radio')return String(node.defaultChecked);
  if(node.type==='file')return '[]';
  if(node.tagName==='SELECT'){
   const options=Array.from(node.options||[]),defaults=options.filter(o=>o.defaultSelected);
   return node.multiple?JSON.stringify(defaults.map(o=>o.value)):String((defaults[0]||options[0])?.value??'');
  }
  if(node.isContentEditable)return '';
  return String(node.defaultValue??'');
 }
 function create(root,onChange=()=>{}){
  let base=new WeakMap(), touched=new Set(), active=true;
  const fields=()=>Array.from(root.querySelectorAll(selector)).filter(eligible);
  const known=node=>base.has(node);
  function seed(){for(const node of fields())if(!known(node))base.set(node,value(node));}
  function changed(){
   for(const node of touched)if(!root.contains(node))touched.delete(node);
   return Array.from(touched).some(node=>base.get(node)!==value(node));
  }
  function mark(node){
   if(!active||!eligible(node)||!root.contains(node))return;
   if(!known(node))base.set(node,initial(node));
   touched.add(node);onChange(changed());
  }
  function prepare(event){const target=event.target;const node=target?.closest?.(selector)||target?.closest?.(".fib-ui-select")?.querySelector?.("select");if(active&&eligible(node)&&!known(node))base.set(node,value(node));}
  function handle(event){const node=event.target?.closest?.(selector);mark(node);}
  // focusin/pointerdown precede edits of dynamically inserted controls.
  root.addEventListener('focusin',prepare,true);root.addEventListener('pointerdown',prepare,true);
  root.addEventListener('input',handle,true);root.addEventListener('change',handle,true);
  function reset(){base=new WeakMap();touched=new Set();seed();onChange(false);}
  reset();
  return {dirty:changed,hasEditor:()=>fields().length>0,reset,seed,mark,destroy(){active=false;root.removeEventListener('focusin',prepare,true);root.removeEventListener('pointerdown',prepare,true);root.removeEventListener('input',handle,true);root.removeEventListener('change',handle,true);touched.clear();}};
 }
 window.LSPDFormGuard={create};
})();
