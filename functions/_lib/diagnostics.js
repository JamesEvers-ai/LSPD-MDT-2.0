import {db} from "./supabase.js";
// Each diagnostic request has its own Worker subrequest budget. Do not let
// callers override the batch size (including deep health requests).
export const DIAGNOSTIC_BATCH_SIZE = 20;
const specs=[
   ["users","id,username,name,rank,active,approved,master,profile_image,player_id"],
   ["lspd_badge_issues","id,user_id,player_id,rank_name,old_number,old_issued_on,new_number,issued_at,actor_id,discord_text"],
   ["ranks","id,name,short_name,level,active"],["permissions","id,key,name,label,description,category"],
   ["rank_permissions","rank_id,permission_id"],["fib_mdt_sessions","token_hash,user_id,expires_at"],
   ["patrols","id,callsign,number,vehicle_type,status,created_at,updated_at"],["patrol_members","patrol_id,user_id,position"],
   ["personnel","user_id,service_number,phone,call_sign,department,unit,primary_division,email,address,entry_date,personnel_status,note"],
   ["personnel_trainings","id,user_id,name,category,date,instructor,status,expiry_date,notes,created_by,created_at"],
   ["personnel_notes","id,user_id,type,title,content,created_by,created_by_name,created_at"],
   ["personnel_history","id,user_id,action,detail,actor_id,actor_name,created_at"],
   ["personnel_terminations","id,user_id,document_number,public_token_hash,payload,created_by,created_by_name,created_at"],
   ["lspd_service_regulations","id,title,category,content,status,version,updated_at,updated_by,updated_by_name,distribution,document_revision"],
   ["lspd_duty_sessions","id,user_id,patrol_id,started_at,ended_at,estimated_start"],
   ["lspd_department_development","id,organization,user_id,user_name,title,body,status,review_date,created_by,updated_by_name,updated_at,version"],
   ["lspd_department_entries","id,organization,kind,title,body,status,due_date,assignee_id,version,updated_at"],
   ["lspd_application_types","id,title,target_organization,choose_organization,active,instructions"],
   ["lspd_applications","id,type_id,applicant_id,target_organization,title,body,status,decision_note,created_at,updated_at"],
   ["fib_notifications","id,recipient_id,category,title,message,page,created_at,available_at,document_type,document_id,document_revision"],
   ["lspd_document_acknowledgements","document_type,document_id,revision,user_id,user_name,acknowledged_at"],
   ["fib_notification_reads","user_id,notification_id,read_at"],
   ["lspd_service_regulation_versions","regulation_id,version,title,category,content,status,updated_at,updated_by,updated_by_name"],
   ["fib_records","id,case_number,type,title,subject,status,classification,summary,content,created_at,created_by,created_by_name,updated_at,updated_by,updated_by_name,archived_at,archived_by,archived_by_name"],
   ["fib_wanted","id,type,name,alias,person_id,plate,vehicle_model,vehicle_color,reason,armed,danger_level,last_seen,wanted_since,captured_at,description,notes,status,created_by_user_id,created_by_name,updated_by_user_id,updated_by_name,created_at,updated_at,expires_on,image_url"],
   ["fib_record_shares","id,record_id,token_hash,expires_at,revoked_at"],
   ["fib_announcements","id,title,description,status,event_date,metadata,created_at,distribution,document_revision"],
   ["fib_vacations","id,title,description,status,event_date,metadata,created_at"],
   ["fib_equipment_catalog","id,name,category,weapon_class,special_key,description,image_url,rank_rules,organization_rules,active,updated_at"],
   ["lspd_equipment_special_access","user_id,special_key,enabled,note,updated_by,updated_by_name,updated_at"],
   ["fib_internal_fines","id,title,description,status,event_date,metadata,created_at"],
   ["fib_internal_fine_catalog","id,item_type,category_id,title,description,amount,sanction_type,sanction_value,sanction_unit,sanction_components,active,sort_order,created_at,updated_at,created_by"],
   ["fib_calendar_events","id,title,description,status,event_date,metadata,created_at"],
   ["fib_gang_profiles","id,title,description,status,event_date,metadata,created_at"],
   ["fib_bonus_entries","id,title,description,status,event_date,metadata,created_at"],
   ["fib_mdt_logs","id,action,module_name,item_id,detail,actor_id,actor_name,created_at"],
   ["department_permissions","id,department,permission_id,created_at,created_by"],
   ["academy_documents","id,title,category,content,description,active,eligible_rank_ids,eligible_user_ids,file_path,file_name,file_size,created_by,created_by_name,created_at,updated_at"],
   ["academy_tests","id,title,category,description,active,passing_score,questions,eligible_rank_ids,eligible_user_ids,created_by,created_by_name,created_at,updated_at"],
   ["lspd_academy_passes","id,user_id,user_name,fto_id,fto_name,title,steps,version,created_by,updated_at,active,template_id,rank_id"],
   ["lspd_ai_daily_usage","usage_day,bucket,calls"],
   ["academy_attempts","id,test_id,user_id,user_name,score,passed,answers,submitted_at"],
   ["fib_bonus_payouts","id,employee_id,employee_name,rank_id,rank_name,rank_level,event_count,towing_count,drugs_count,entry_control_count,total_amount,status,evidence,description,activity_date,submitted_at"],
   ["fib_org_account","id,balance,updated_at,updated_by"],
   ["fib_accounting_entries","id,entry_type,amount,purpose,description,reference_type,reference_id,created_by,created_by_name,created_at"]
   , ["fib_vehicle_catalog","id,name,vehicle_class,image_url,description,active,updated_at"],
   ["fib_uniform_catalog","id,name,uniform_class,description,image_url,organization_units,gender,active,updated_at"],
   ["fib_uniform_organization_rules","id,organization_unit,regular_class,supplementary_classes,source_note"],
   ["patrol_duty_settings","id,ten_codes,locations,activities,vehicles,ten_code_colors,status_colors"],
   ["patrol_ten_code_settings","id,codes"],
   ["fib_dispatch_briefings","id,title,description,status,metadata,created_by_name,updated_at"],
   ["lspd_dispatch_staffing","id,version,dispatch,negotiation_1,negotiation_2,tactical_lead,pursuit_lead,incident_lead,updated_at,updated_by"],
   ["lspd_academy_pass_templates","id,rank_id,title,steps,version,active,created_by,updated_at"],
   ["lspd_laws","id,title,category,reference,content,source_url,effective_on,status,version,updated_by,updated_by_name,updated_at"],
   ["lspd_law_versions","law_id,version,title,category,reference,content,source_url,effective_on,status,updated_by,updated_by_name,updated_at"]
  ];
export async function schemaDiagnostics(env, rawOffset=0){
  const offset = typeof rawOffset === "number" || (typeof rawOffset === "string" && /^\d+$/.test(rawOffset)) ? Number(rawOffset) : NaN;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= specs.length || offset % DIAGNOSTIC_BATCH_SIZE !== 0) {
    throw Object.assign(new Error("Ungültiger Diagnose-Abschnitt."), {status:400,code:"DIAGNOSTIC_OFFSET_INVALID"});
  }
  const batch = specs.slice(offset, offset + DIAGNOSTIC_BATCH_SIZE);
  const checks=[];
  for(let i=0;i<batch.length;i+=3){
    checks.push(...await Promise.all(batch.slice(i,i+3).map(async([table,columns])=>{
      const started=Date.now();
      try{
        await db(env,table,{query:{select:columns,limit:"0"}});
        return {table,ok:true,ms:Date.now()-started};
      }catch(e){
        const message=String(e?.message||e);
        const skipped=/too many subrequests/i.test(message);
        return {table,ok:false,ms:Date.now()-started,code:skipped?"WORKER_SUBREQUEST_LIMIT":e?.code||null,
          ...(skipped?{skipped:true}:{}),
          error:skipped?"Worker-Limit erreicht; Tabelle wurde nicht geprüft.":message.slice(0,240)};
      }
    })));
  }
  const next=offset+batch.length;
  return {success:true,version:"90.3.2",checkedAt:new Date().toISOString(),offset,total:specs.length,
    nextOffset:next<specs.length?next:null,checks,failed:checks.filter(x=>!x.ok),
    googleSheets:{configured:Boolean(String(env.GOOGLE_SHEETS_API_URL||"").trim())}};
}
