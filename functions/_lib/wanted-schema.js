import {db} from "./supabase.js";

// v91: write only the confirmed production schema. Never retry a mutation.
function schemaError(message) {
  return Object.assign(new Error(message+" Bitte einen Master informieren (BOLO_SCHEMA_MISMATCH)."),{status:409,code:"BOLO_SCHEMA_MISMATCH"});
}

export function missingWantedColumn(error) {
  const message=String(error?.message||"");
  if(error?.code==="42703"){
    const match=message.match(/\bcolumn\s+(?:(?:"?public"?\.)?"?fib_wanted"?\.)?"?([a-z_][a-z0-9_]*)"?\s+does not exist\b/i);
    return match?.[1]||null;
  }
  if(error?.code==="PGRST204"){
    const match=message.match(/Could not find the '([a-z_][a-z0-9_]*)' column of 'fib_wanted' in the schema cache/i);
    return match?.[1]||null;
  }
  return null;
}

export async function makeWantedWrite(env,fields,actor,{creating=false,id,now=new Date().toISOString()}={}){
  const payload={...fields,updated_at:now,updated_by_user_id:actor.id,updated_by_name:actor.name||actor.username||"Unbekannt"};
  if(creating)Object.assign(payload,{id,created_at:now,created_by_user_id:actor.id,created_by_name:payload.updated_by_name});
  return payload;
}

export async function persistWanted(env,options){
  try{return await db(env,"fib_wanted",options);}
  catch(error){
    if(missingWantedColumn(error))throw schemaError("Das BOLO-Schema hat sich geändert oder der Schema-Cache ist veraltet. Der Eintrag wurde nicht gespeichert.");
    throw error;
  }
}

// Explicit projections, including a bounded READ-only compatibility path for older
// schemas. Never retry a write. Remember only missing column names, never row data.
const missingByProject=new Map();
export async function readWanted(env,query,search=""){
 const project=String(env.SUPABASE_URL||"");
 const cached=missingByProject.get(project);
 const missing=new Set(cached&&cached.until>Date.now()?cached.columns:[]);
 const requested=query.select.split(",");
 const legacy={created_by_name:"created_by",updated_by_name:"updated_by",created_by_user_id:"created_by_id",updated_by_user_id:"updated_by_id"};
 const searchable=["type","name","alias","person_id","plate","vehicle_model","vehicle_color","reason","danger_level","last_seen","wanted_since","captured_at","description","notes","created_by_name","updated_by_name"];
 const adapt=cols=>[...new Set(cols.flatMap(k=>!missing.has(k)?[k]:legacy[k]&&!missing.has(legacy[k])?[legacy[k]]:[]))];
 for(let attempt=0;attempt<8;attempt++){
  const columns=adapt(requested),q={...query,select:columns.join(",")};
  if(search)q.or="("+adapt(searchable).map(k=>k+".ilike.*"+search+"*").join(",")+")";
  try{
   const rows=await db(env,"fib_wanted",{query:q});
   return (rows||[]).map(r=>Object.fromEntries(columns.filter(k=>Object.hasOwn(r,k)).map(k=>[k,r[k]])));
  }catch(e){
   const column=missingWantedColumn(e);
   if(!column||missing.has(column)||!([...requested,...searchable,...Object.values(legacy)]).includes(column)||["id","name","type","reason","status"].includes(column))throw e;
   missing.add(column);missingByProject.set(project,{columns:[...missing],until:Date.now()+300000});
   if(missingByProject.size>20)missingByProject.delete(missingByProject.keys().next().value);
  }
 }
 throw schemaError("BOLO-Leseansicht nicht mit dem vorhandenen Schema kompatibel.");
}
