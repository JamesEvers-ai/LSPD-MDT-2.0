import {db} from "./supabase.js";

// The existing BOLO UI and older API use different explicitly known audit
// column names. Do not invent a column, fetch case data to detect schema, or
// retry a failed write. Probe the REST schema with limit=0 before mutation.
const CREATE_IDS = ["created_by_user_id","created_by_id"];
const CREATE_NAMES = ["created_by_name","created_by"];
const UPDATE_IDS = ["updated_by_user_id","updated_by_id"];
const UPDATE_NAMES = ["updated_by_name","updated_by"];
const CREATE_ACTORS = [...CREATE_IDS,...CREATE_NAMES];
const UPDATE_ACTORS = [...UPDATE_IDS,...UPDATE_NAMES];
const ACTOR_COLS = new Set([...CREATE_ACTORS,...UPDATE_ACTORS]);
const MAX_PROBES = 14;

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

function blank(value){return value===null||value===""||value===false;}

export async function makeWantedWrite(env,fields,actor,{creating=false,id,now=new Date().toISOString()}={}){
  const payload={...fields};
  if(creating)Object.assign(payload,{id,created_at:now});
  // Updated timestamps are part of the existing editing contract; on creation
  // they may be set if the corresponding column already exists.
  payload.updated_at=now;
  for(const name of (creating?[...CREATE_ACTORS,...UPDATE_ACTORS]:UPDATE_ACTORS)){
    payload[name]=[...CREATE_IDS,...UPDATE_IDS].includes(name)?actor.id:actor.name;
  }
  const candidates=new Set(Object.keys(payload));
  for(let i=0;i<MAX_PROBES;i++){
    try {
      await db(env,"fib_wanted",{query:{select:[...candidates].join(","),limit:"0"}});
      const audit=creating?CREATE_ACTORS:UPDATE_ACTORS;
      if(!audit.some(k=>candidates.has(k))){
        throw schemaError("Keine unterstützte Spalte für "+(creating?"den Ersteller":"den Bearbeiter")+" gefunden.");
      }
      // A stable actor ID is preferred; a real existing legacy name column
      // is also supported, without adding a duplicate column.
      return Object.fromEntries([...candidates].map(k=>[k,payload[k]]));
    } catch (error) {
      const col=missingWantedColumn(error);
      if(!col||!candidates.has(col))throw error;
      if(ACTOR_COLS.has(col)||(creating&&col==="updated_at")||
        (!["id","type","name","reason","status","created_at","updated_at"].includes(col)&&blank(payload[col]))){
        candidates.delete(col);
        continue;
      }
      throw schemaError("Das befüllte oder benötigte Feld „"+col+"“ fehlt in der BOLO-Tabelle. Der Eintrag wurde nicht gespeichert.");
    }
  }
  throw schemaError("Zu viele Abweichungen im BOLO-Schema. Der Eintrag wurde nicht gespeichert.");
}

export async function persistWanted(env,options){
  try{return await db(env,"fib_wanted",options);}
  catch(error){
    if(missingWantedColumn(error))throw schemaError("Das BOLO-Schema hat sich geändert oder der Schema-Cache ist veraltet. Der Eintrag wurde nicht gespeichert.");
    throw error;
  }
}
