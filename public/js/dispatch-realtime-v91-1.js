/* V91.1: one private, read-only WebSocket per visible Dispatch page.
 * Broadcast carries only a revision hint. All data is read through the MDT API.
 * The journal cursor, not the WebSocket delivery order, determines changes. */
(() => {
 'use strict';
 const TOPIC='lspd:dispatch:v91.1', POLL_MS=30000, CHECK_MS=120000, FULL_MS=600000;
 const HEARTBEAT_MS=25000, JOIN_MS=10000, RENEW_MS=45000, BATCH_MS=250;
 let current=null;
 const validRevision=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,17})$/.test(v);
 const newer=(a,b)=>validRevision(a)&&(!validRevision(b)||BigInt(a)>BigInt(b));
 function mount(opts){
  current?.dispose();
  const {root,status,lifecycle,getToken,canView,apply,legacyRefresh,denied}=opts;
  if(!root)return null;
  let alive=true, epoch=0, mode='starting', socket=null, ticket=null, joined=false, live=false, joinRef='', heartbeatRef='', heartbeatAt=0, joinAt=0, seq=0;
  let cursor=null, highest=null, task=null, batchTimer=null, tickTimer=null, pending=false, pendingFull=false, localSerial=0;
  let nextConnect=0, retry=0, lastRead=0,lastFull=0,lastLegacy=0, stopped=false, session='', nextProbe=0, nextTicketAt=0;
  const visible=()=>document.visibilityState==='visible';
  const attached=()=>alive&&root.isConnected;
  const eligible=()=>attached()&&visible()&&window.__fibSessionReady!==false&&!!getToken()&&canView()&&!stopped;
  const valid=(g,t)=>eligible()&&g===epoch&&t===session&&t===getToken();
  function paint(state,txt,title=''){
   if(!attached())return;if(status){status.dataset.state=state;status.textContent=txt;status.title=title;}
  }
  function disconnect(){
   joined=live=false;joinRef=heartbeatRef='';heartbeatAt=joinAt=0;
   const ws=socket;socket=null;
   if(ws){ws.onopen=ws.onmessage=ws.onclose=ws.onerror=null;try{ws.close(1000,'Leitstelle pausiert');}catch{}}
  }
  function clearBatch(){if(batchTimer!==null){clearTimeout(batchTimer);batchTimer=null;}}
  function reset(){
   epoch++;disconnect();clearBatch();task=null;pending=pendingFull=false;ticket=null;cursor=highest=null;retry=0;nextConnect=0;lastRead=lastFull=lastLegacy=0;nextProbe=nextTicketAt=0;
  }
  function failPermission(){
   stopped=true;reset();mode='denied';paint('error','Kein Zugriff','Leitstellenberechtigung oder Sitzung ungültig.');denied?.();
  }
  function socketFailure(){
   if(!eligible()){disconnect();return;}
   const wasLive=live;disconnect();retry++;nextConnect=Date.now()+Math.min(60000,5000*2**Math.min(retry-1,4));
   if(mode==='delta'){paint('fallback','Polling · 30 Sek.','Live-Verbindung unterbrochen; Datenabgleich bleibt aktiv.');if(wasLive||Date.now()-lastRead>=POLL_MS)queue(false,true);}
  }
  // Existing Phoenix JSON wire protocol. No client-side Broadcast, presence,
  // Postgres subscriptions, or persistent credential storage.
  function send(topic,event,payload,ref=String(++seq)){
   if(!socket||socket.readyState!==1)throw Error('Socket not open');
   socket.send(JSON.stringify({topic,event,payload,ref,join_ref:topic==='phoenix'?null:joinRef}));return ref;
  }
  function connect(){
   if(!eligible()||mode!=='delta'||socket||Date.now()<nextConnect||!ticket||ticket.expiresAt<=Date.now()+10000)return;
   if(typeof WebSocket!=='function'){nextConnect=Date.now()+60000;return;}
   let ws;
   try{
    const url=new URL(ticket.url);if(url.protocol!=='https:'||ticket.topic!==TOPIC)throw Error();
    url.protocol='wss:';url.pathname='/realtime/v1/websocket';url.search='';url.searchParams.set('apikey',ticket.publicKey);url.searchParams.set('vsn','1.0.0');
    ws=new WebSocket(url.toString());
   }catch{socketFailure();return;}
   socket=ws;joined=live=false;joinAt=Date.now();
   const g=epoch,t=session,ours=()=>valid(g,t)&&socket===ws;
   ws.onopen=()=>{
    if(!ours())return;
    try{joinRef=String(++seq);joinAt=Date.now();send('realtime:'+TOPIC,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:true},access_token:ticket.accessToken},joinRef);}
    catch{socketFailure();}
   };
   ws.onmessage=e=>{
    if(!ours()||typeof e.data!=='string'||e.data.length>16000)return;
    let m;try{m=JSON.parse(e.data);}catch{return;}
    if(m.topic==='phoenix'&&m.event==='phx_reply'&&String(m.ref)===heartbeatRef){
     if(m.payload?.status==='ok')heartbeatRef='';else socketFailure();return;
    }
    if(m.topic!=='realtime:'+TOPIC)return;
    if(m.event==='phx_error'||m.event==='phx_close'){socketFailure();return;}
    if(m.event==='system'&&m.payload?.status==='error'){socketFailure();return;}
    if(m.event==='phx_reply'&&String(m.ref)===joinRef&&!joined){
     if(m.payload?.status!=='ok'){socketFailure();return;}
     joined=true;joinAt=0;heartbeatAt=Date.now();retry=0;
     paint('connecting','Live · Datenabgleich','Verbindung bestätigt, prüfe seit dem letzten Stand eingegangene Änderungen.');
     // Initial snapshot was taken before subscription. Recover every change in between.
     queue(false,true);return;
    }
    if(m.event==='broadcast'&&joined&&m.payload?.event==='changed'){
     const revision=m.payload?.payload?.revision;
     if(!validRevision(revision)||!newer(revision,cursor))return;
     if(newer(revision,highest))highest=revision;
     queue(false,false);
    }
   };
   ws.onerror=()=>{if(ours())socketFailure();};
   ws.onclose=()=>{if(ours())socketFailure();};
  }
  function legacy(){
   if(!eligible())return;
   lastLegacy=Date.now();Promise.resolve().then(()=>eligible()&&legacyRefresh?.()).catch(()=>{});
  }
  function useLegacy(reason,retryLater=false){
   disconnect();ticket=null;cursor=highest=null;mode='legacy';nextProbe=retryLater?Date.now()+300000:0;pending=pendingFull=false;clearBatch();
   paint('fallback','Polling · 30 Sek.',reason||'Realtime nicht aktiviert.');
   legacy();
  }
  function queue(full=false,immediate=false,local=false){
   if(!eligible())return;
   if(local)localSerial++;
   if(mode==='legacy'){
    // Local writes/manual refresh still refresh immediately (coalesced).
    if(batchTimer===null)batchTimer=setTimeout(()=>{batchTimer=null;legacy();},immediate?0:BATCH_MS);
    return;
   }
   pending=true;pendingFull ||= full;
   if(task)return;
   if(batchTimer!==null){if(!immediate)return;clearBatch();}
   batchTimer=setTimeout(()=>{batchTimer=null;read();},immediate?0:BATCH_MS);
  }
  async function read(){
   if(!eligible()||mode==='legacy'||task)return;
   const g=epoch,t=session,serial=localSerial,full=pendingFull||cursor===null||Date.now()-lastFull>=FULL_MS,wantTicket=Date.now()>=nextTicketAt&&(!ticket||ticket.expiresAt-Date.now()<=RENEW_MS);
   // A local write during this call invalidates the response: don't advance
   // the cursor until the newer data have arrived.
   pending=pendingFull=false;lastRead=Date.now();
   const wasJoined=joined,ws=socket,previousCursor=cursor;
   const job=(async()=>{
    try{
     const result=await window.runServer('getDispatchLiveData',t,{since:full?null:cursor,ticket:wantTicket});
     if(!valid(g,t))return;
     if(result?.enabled===false){useLegacy('Realtime ist nicht freigeschaltet.');return;}
     if(result?.enabled!==true||!validRevision(result.revision)||!Array.isArray(result.patrols)||!Array.isArray(result.ids)||typeof result.full!=='boolean'||(full&&!result.full))throw Error('Leitstellen-Datenstand unvollständig');
     if(newer(cursor,result.revision)&&!result.full)throw Error('Veraltete Leitstellen-Antwort');
     mode='delta';
     if(wantTicket){
      if(result.ticket?.accessToken&&result.ticket?.topic===TOPIC&&Number.isFinite(result.ticket.expiresAt)&&result.ticket.expiresAt>Date.now()){
       ticket=result.ticket;nextTicketAt=0;
       if(joined&&socket){try{send('realtime:'+TOPIC,'access_token',{access_token:ticket.accessToken});}catch{socketFailure();}}
      }else{ticket=null;disconnect();nextConnect=Date.now()+60000;nextTicketAt=Date.now()+300000;}
     }
     if(serial!==localSerial){pending=true;pendingFull ||= full;return;}
     apply(result);
     cursor=result.revision;if(result.full)lastFull=Date.now();
     if(!newer(highest,cursor)||(result.full&&newer(previousCursor,cursor)))highest=cursor;
     if(wasJoined&&joined&&socket===ws){
      live=true;paint('live','Live verbunden','Änderungen werden gebündelt und ereignisgesteuert geladen.');
     }else if(!joined){
      paint('fallback','Polling · 30 Sek.','Realtime wird verbunden; Daten bleiben verfügbar.');connect();
     }
     if(newer(highest,cursor)&&newer(cursor,previousCursor))pending=true;
    }catch(error){
     if(!valid(g,t))return;
     if(error?.status===401||error?.status===403){failPermission();return;}
     useLegacy('Live-Datenabgleich nicht verfügbar; herkömmliche Abfragen aktiv.',true);
    }
   })();
   task=job;
   try{await job;}finally{
    if(task===job)task=null;
    if(valid(g,t)&&pending&&mode!=='legacy')queue(pendingFull,false);
   }
  }
  function tick(){
   if(!eligible())return;
   const now=Date.now();
   if(mode==='legacy'){
    if(nextProbe&&now>=nextProbe){mode='starting';nextProbe=0;queue(true,true);}
    else if(now-lastLegacy>=POLL_MS)legacy();
    return;
   }
   if(mode==='starting'){if(!task&&batchTimer===null)queue(true,true);return;}
   if(socket){
    if(!joined&&now-joinAt>=JOIN_MS){socketFailure();}
    else if(joined&&now-heartbeatAt>=HEARTBEAT_MS){
     if(heartbeatRef){socketFailure();}
     else{try{heartbeatAt=now;heartbeatRef=String(++seq);send('phoenix','heartbeat',{},heartbeatRef);}catch{socketFailure();}}
    }
   }
   // Only one maintenance loop. A cheap cursor check catches a missed Broadcast;
   // full reconciliation is infrequent and piggybacks on the same loop.
   const renew=now>=nextTicketAt&&(!ticket||ticket.expiresAt-now<=RENEW_MS);
   if(renew&&now-lastRead>=POLL_MS)queue(false,true);
   else if(now-lastRead>=(live?CHECK_MS:POLL_MS))queue(now-lastFull>=FULL_MS,true);
   if(!socket&&ticket&&now>=nextConnect)connect();
   // An expired credential must never leave the indicator green.
   if(socket&&ticket&&ticket.expiresAt<=now){disconnect();paint('fallback','Polling · 30 Sek.');queue(false,true);}
  }
  function resume(){
   if(!eligible())return;
   reset();session=getToken();mode='starting';paint('connecting','Verbindung wird aufgebaut …');queue(true,true);
  }
  function suspend(){
   reset();mode='paused';paint('paused','Pausiert','Nur im sichtbaren Leitstellen-Tab aktiv.');
  }
  function onVisibility(){if(!attached())return;if(!visible())suspend();else if(!stopped)resume();}
  function onPermission(){
   if(!attached())return;
   if(!canView()){failPermission();return;}
   if(visible()&&(stopped||session!==getToken())){stopped=false;resume();}
  }
  function onSessionEnd(){failPermission();}
  function dispose(){
   if(!alive)return;alive=false;reset();clearInterval(tickTimer);
   document.removeEventListener('visibilitychange',onVisibility);
   window.removeEventListener('fib-mdt:permissions-changed',onPermission);
   window.removeEventListener('fib-mdt:session-cleared',onSessionEnd);
   window.removeEventListener('fib-mdt:session-invalid',onSessionEnd);
   if(current===api)current=null;
  }
  const api={dispose,request:(full=false,local=false)=>queue(full,true,local),isLegacy:()=>mode==='legacy',isManaged:()=>attached(),state:()=>mode};
  current=api;
  lifecycle?.addCleanup(dispose);
  document.addEventListener('visibilitychange',onVisibility);
  window.addEventListener('fib-mdt:permissions-changed',onPermission);
  window.addEventListener('fib-mdt:session-cleared',onSessionEnd);
  window.addEventListener('fib-mdt:session-invalid',onSessionEnd);
  tickTimer=setInterval(tick,1000);
  if(visible())resume();else suspend();
  return api;
 }
 window.LSPDDispatchLive={mount,manages:()=>!!current?.isManaged(),isLegacy:()=>!!current?.isLegacy(),request:(full=false,local=false)=>current?.request(full,local)};
})();
