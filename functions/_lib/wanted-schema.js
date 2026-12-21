import {db} from "./supabase.js";

// v90.3.2: write only the confirmed production schema. Never retry a mutation.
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
