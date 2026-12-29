import {deskAssets} from './desktop-assets.js';
// Dot OS / D5. Each trial can produce at most one application event.
const EVENT = 'job.created';
const VERSION = '2026-07-28';
const utf8 = new TextEncoder();
const enc = s => utf8.encode(s);
const hex = a => Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a)));
const bytes = s => Uint8Array.from(atob(s), c=>c.charCodeAt(0));
const digest = async s => hex(await crypto.subtle.digest('SHA-256',enc(s)));
const iso = n => new Date(n).toISOString();
const stmt = (db,q,...args) => args.length ? db.prepare(q).bind(...args) : db.prepare(q);
const first = (db,q,...args) => stmt(db,q,...args).first();
const run = (db,q,...args) => stmt(db,q,...args).run();
const log = (db,action,status='ok') => run(db,'INSERT INTO d5_log (at_ms,action,status) VALUES (?,?,?)',Date.now(),action,status);
const object = (properties={},required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const str = description=>({type:'string',description});
const record = x => !!x && typeof x==='object' && !Array.isArray(x);
const hasKeys = (a,keys) => record(a) && Object.keys(a).length===keys.length && keys.every(k=>Object.hasOwn(a,k));
const eventInfo = {
  name:EVENT,description:'Dot OS D5 本人用WebUIから質問または試験問題が新規登録されるたびに1件。フィルターなし。',
  delivery:['webhook'],inputSchema:object(),payloadSchema:object({request_id:str('D5 request identifier')})
};
const tool = (name,description,inputSchema,readonly=true) => ({
  name, description, inputSchema,
  annotations:{readOnlyHint:readonly,destructiveHint:false,idempotentHint:true,openWorldHint:false}
});
const catalog = [
  tool('d5_status','Read-only D5 subscription status. hybrid holds Phase 3.1 measurements. Desktop chat uses repeat.turns. repeat holds recent WebUI interactions. trial is the historical one-shot test. Does not open a job.',object()),
  tool('get_pending_job','Read the owner’s pending D5 WebUI question after job.created. Use the event request_id or a returned hybrid or desktop next_request_id (bounded wait). Includes a one-time ticket.',object({request_id:str('Optional request_id from job.created')},[])),
  tool('submit_result','Store the owner’s D5 result once. Only an explicit desktop create request can also create new notes and a folder in its fixed destination. A desktop edit request saves only a proposed draft. Never overwrites. No outgoing notification. Requires the ticket from get_pending_job and the trial phrase kept in the original conversation.',object({
    request_id:str('ID returned by get_pending_job'),ticket:str('Ticket from the same job'),
    answer:str('For quiz choose the exact fruit word. For file.mode=create use a JSON string with notes array of title/body pairs. For file.mode=edit send a JSON string with only body (revised full text up to 6000 UTF-16 units) or error. For file.mode=multi return one plain text answer up to 6000 UTF-16 units. Otherwise up to 2000 characters.'),
    passphrase:str('Non-secret trial witness from the original conversation, never a password.'),
    reply_id:str('Fresh 8 to 32 lowercase hexadecimal characters for this reply')
  }),false)
];
class Fault extends Error {
  constructor(code,message,reason) {super(message);this.code=code;this.reason=reason}
}
function requireField(ok) {if(!ok)throw new Fault(-32602,'Invalid parameters','invalid_params')}
function callbackFail(reason) {throw new Fault(-32015,'CallbackEndpointError',reason)}
function target(url) {
  let u;
  try {u=new URL(url)} catch {callbackFail('invalid_url')}
  // This trial accepts only the OpenAI callback host, never an arbitrary destination.
  if(u.origin!=='https://connectors.api.openai.com'||u.username||u.password||u.hash||u.pathname==='/'||url.length>4096)callbackFail('invalid_url');
  return u.href;
}
function signingKey(secret) {
  requireField(typeof secret==='string' && /^whsec_[A-Za-z0-9+/]{32,86}={0,2}$/.test(secret));
  let key;
  try {key=bytes(secret.slice(6))} catch {requireField(false)}
  requireField(key.length>=24 && key.length<=64);
  return key;
}
async function cryptKey(env) {
  if(!env.D5_VAULT_KEY) throw new Fault(-32603,'Storage key unavailable','no_vault');
  return crypto.subtle.importKey('raw',bytes(env.D5_VAULT_KEY),'AES-GCM',false,['encrypt','decrypt']);
}
async function seal(env,sid,value) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc(sid)},await cryptKey(env),enc(JSON.stringify(value)));
  return b64(iv)+'.'+b64(data);
}
async function openBox(env,s) {
  const [iv,box]=s.ciphertext.split('.');
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:enc(s.sid)},await cryptKey(env),bytes(box));
  return JSON.parse(new TextDecoder().decode(plain));
}
async function signature(secret,msg) {
  const key=await crypto.subtle.importKey('raw',signingKey(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return 'v1,'+b64(await crypto.subtle.sign('HMAC',key,enc(msg)));
}
async function postSigned(dest,sid,mid,event) {
  const now=Date.now(), timestamp=String(Math.floor(now/1000)), body=JSON.stringify(event);
  const msg=mid+'.'+timestamp+'.'+body;
  const sig=[await signature(dest.secret,msg)];
  if(dest.old && dest.oldUntil>now)sig.push(await signature(dest.old,msg));
  const abort=new AbortController();
  const timeout=setTimeout(()=>abort.abort(),8000);
  try {
    const response=await fetch(target(dest.url),{method:'POST',redirect:'error',signal:abort.signal,headers:{
      'content-type':'application/json','webhook-id':mid,'webhook-timestamp':timestamp,
      'webhook-signature':sig.join(' '),'X-MCP-Subscription-Id':sid
    },body});
    if(event.type==='verification') {
      if(!response.ok)callbackFail('challenge_failed');
      const value=await response.json().catch(()=>null);
      const echo=typeof value?.challenge==='string'?value.challenge:'';
      let mismatch=echo.length^event.challenge.length;
      for(let i=0;i<event.challenge.length;i++)mismatch|=(echo.charCodeAt(i)||0)^event.challenge.charCodeAt(i);
      if(mismatch || Date.now()-now>8000)callbackFail('challenge_failed');
    }
    return response.status;
  } catch(err) {
    if(err instanceof Fault)throw err;
    callbackFail(abort.signal.aborted?'timeout':'connection_failed');
  } finally {clearTimeout(timeout)}
}
async function subscription(env,owner,p,drop) {
  const db=env.DB;
  requireField(p.name===EVENT && hasKeys(p.arguments===undefined?{}:p.arguments,[]) && p.delivery?.mode==='webhook');
  const url=target(p.delivery.url);
  const sid='sub_'+await digest(JSON.stringify([owner,url,EVENT,{}]));
  if(drop) {
    await run(db,'DELETE FROM d5_subscription WHERE owner=? AND sid=?',owner,sid);
    return {};
  }
  const secret=p.delivery.secret; signingKey(secret);
  requireField(p.ttlMs==null || (Number.isSafeInteger(p.ttlMs) && p.ttlMs>0));
  const current=await first(db,'SELECT * FROM d5_subscription WHERE owner=?',owner);
  const now=Date.now(), expires=now+Math.min(86400000,p.ttlMs??86400000);
  if(current && current.expires_ms>now && current.sid!==sid)throw new Fault(-32001,'One subscription per D5 trial','different_subscription');
  // A completed one-shot trial must not block the separate multi-turn channel.
  const previous=current?.sid===sid && current.expires_ms>now ? await openBox(env,current):null;
  const dest={url,secret};
  if(previous && previous.secret!==secret){dest.old=previous.secret;dest.oldUntil=now+60000}
  else if(previous?.oldUntil>now) {dest.old=previous.old;dest.oldUntil=previous.oldUntil}
  let verified=previous?current.verified_ms:0;
  if(!verified || now-verified>=300000) {
    await postSigned(dest,sid,'verify_'+rand(16),{type:'verification',challenge:rand(24)});
    verified=Date.now();
    await log(db,'verification','echo_ok');
  }
  if(expires<=Date.now())callbackFail('timeout');
  const saved=await run(db,'INSERT INTO d5_subscription(owner,sid,ciphertext,verified_ms,expires_ms) VALUES(?,?,?,?,?) '+
    'ON CONFLICT(owner) DO UPDATE SET sid=excluded.sid,ciphertext=excluded.ciphertext,verified_ms=excluded.verified_ms,expires_ms=excluded.expires_ms '+
    'WHERE d5_subscription.sid=excluded.sid OR d5_subscription.expires_ms<=?',owner,sid,await seal(env,sid,dest),verified,expires,now);
  if(saved.meta.changes!==1)throw new Fault(-32001,'Subscription conflict','different_subscription');
  return {id:sid,refreshBefore:iso(expires),cursor:null,truncated:false};
}

function puzzle() {
  const pick = xs=>xs[crypto.getRandomValues(new Uint32Array(1))[0]%xs.length];
  const words = [pick(['ぶどう','すもも','みかん','いちご','もも','りんご','なし','びわ','かき']),
    pick(['傘','靴','本','自転車','椅子','時計']),pick(['ペン','定規','封筒','消しゴム','マグカップ','カメラ'])];
  for(let i=2;i>0;i--){const k=pick(i===2?[0,1,2]:[0,1]);[words[i],words[k]]=[words[k],words[i]]}
  return {words,mark:pick(['🍃','🌙','🎧','🌟'])+String(parseInt(rand(2),16)%1000).padStart(3,'0')};
}
const trialFields='id,event_id,created_ms,question,http,delivered_ms,first_read_ms,reply_ms,answer,passphrase,reply_id,display_ms';
async function state(env,owner) {
  const db=env.DB;
  const hits=(await stmt(db,'SELECT action, status, count(*) AS hits,max(at_ms) AS at_ms FROM d5_log GROUP BY action,status').all()).results;
  const seen = action=>hits.filter(e=>e.action===action && e.status==='ok').reduce((n,e)=>n+e.hits,0);
  const sub=await first(db,'SELECT verified_ms,expires_ms FROM d5_subscription WHERE owner=?',owner);
  const trial=await first(db,'SELECT '+trialFields+' FROM d5_trial WHERE owner=?',owner);
  const active=!!(sub && sub.expires_ms>Date.now());
  const discovered=seen('events/list')>0;
  if(trial)trial.question=JSON.parse(trial.question);
  return {server_ms:Date.now(),preview:!!env.LOCAL_PREVIEW,discovered,active,
    ready:!!(active && discovered && !trial && !env.LOCAL_PREVIEW),sub,trial,hits};
}
async function createTrial(env,owner) {
  const db=env.DB;
  if(env.LOCAL_PREVIEW)return json({error:'preview'},409);
  const sub=await first(db,'SELECT * FROM d5_subscription WHERE owner=? AND expires_ms>?',owner,Date.now());
  if(!sub)return json({error:'subscription_required'},409);
  const dest=await openBox(env,sub);
  const id=rand(10),eid='evt_'+rand(12),created=Date.now();
  // The primary key and INSERT...SELECT prevent double-clicks and ensure order.
  const claim=await run(db,'INSERT OR IGNORE INTO d5_trial(owner,id,sid,event_id,created_ms,question,ticket) '+
    'SELECT owner,?,?,?,?,?,? FROM d5_subscription WHERE owner=? AND sid=? AND expires_ms>? '+
    "AND EXISTS (SELECT 1 FROM d5_log WHERE action='events/list' AND status='ok')",
    id,sub.sid,eid,created,JSON.stringify(puzzle()),rand(16),owner,sub.sid,created);
  if(claim.meta.changes!==1)return json({error:'not_ready_or_used'},409);
  return deliver(db,owner,sub,dest,id,eid,created,'d5_trial');
}
async function deliver(db,owner,sub,dest,id,eid,created,table) {
  await log(db,'job.created','saved');
  let status=0;
  try {
    const still=await first(db,'SELECT sid FROM d5_subscription WHERE owner=? AND sid=? AND expires_ms>?',owner,sub.sid,Date.now());
    if(still)status=await postSigned(dest,sub.sid,eid,{eventId:eid,name:EVENT,timestamp:iso(created),data:{request_id:id},cursor:null});
  } catch {status=0} // Never replay a D5 observation, even on a timeout.
  await run(db,'UPDATE '+table+' SET http=?,delivered_ms=? WHERE owner=? AND id=?',status,Date.now(),owner,id);
  await log(db,'webhook',status?String(status):'no_ack');
  if(status===410)await run(db,'DELETE FROM d5_subscription WHERE owner=? AND sid=?',owner,sub.sid);
  return json({request_id:id,event_id:eid,http:status},201);
}
async function useTool(env,owner,p) {
  const db=env.DB, a=p.arguments??{};
  if(p.name==='d5_status') {
    requireField(hasKeys(a,[]));
    const s=await state(env,owner);
    if(s.trial)delete s.trial.passphrase;
    s.repeat=await repeatState(env,owner,true);
    s.hybrid=await hybridState(env,owner,true);
    return s;
  }
  if(typeof a.request_id==='string'&&a.request_id.startsWith('h31_'))return hybridTool(db,owner,p.name,a);
  const desk=isDesk(a.request_id);
  if(desk&&p.name==='get_pending_job'){
    requireField(hasKeys(a,['request_id']));
    const paused=await deskWait(db,owner,a.request_id);
    if(paused)return paused;
  }
  const turn=await currentTurn(db,owner,a.request_id);
  const multi=!!turn;
  const table=multi?'d5_turn':'d5_trial';
  const j=turn??await first(db,'SELECT * FROM d5_trial WHERE owner=?',owner);
  if(p.name==='get_pending_job') {
    requireField(hasKeys(a,[])||hasKeys(a,['request_id']));
    if(!j || j.reply_ms || ('request_id' in a && a.request_id!==j.id))return {pending:false};
    if(isDesk(j.id)&&!desk)return {pending:false};
    const read=await run(db,'UPDATE '+table+' SET first_read_ms=COALESCE(first_read_ms,?) WHERE id=? AND owner=? AND reply_ms IS NULL',Date.now(),j.id,owner);
    if(read.meta.changes!==1)return {pending:false};
    let context={};
    if(j.kind==='text'&&JSON.parse(j.question).file?.mode==='multi')context={history:[]};
    else if(j.kind==='text') {
      const recent=(await stmt(db,"SELECT question,answer FROM d5_turn WHERE owner=? AND sid=? AND kind='text' AND seq<? AND reply_ms IS NOT NULL ORDER BY seq DESC LIMIT 3",owner,j.sid,j.seq).all()).results;
      context={history:recent.reverse().flatMap(t=>{
        const q=JSON.parse(t.question);
        return q.file?.mode==='multi'?[]:[{question:q.text,answer:t.answer}];
      })};
    }
    return {pending:true,request_id:j.id,event_id:desk&&j.step>1?null:j.event_id,...(desk?{desktop:true}:{}),question:await jobQuestion(db,owner,j),ticket:j.ticket,
      ...(multi?{seq:j.seq,step:j.step,run_id:j.run_id,kind:j.kind,series:seriesTag(j.sid),...context}:{})};
  }
  requireField(p.name==='submit_result'&&hasKeys(a,['request_id','ticket','answer','passphrase','reply_id']));
  const file=desk&&j&&JSON.parse(j.question).file;
  const create=file?.mode==='create',edit=file?.mode==='edit';
  requireField(j && j.first_read_ms && a.request_id===j.id && a.ticket===j.ticket &&
    typeof a.answer==='string' && (j.kind==='text'?plain(a.answer,create||edit?50000:file?.mode==='multi'?6000:2000):JSON.parse(j.question).words.includes(a.answer)) &&
    typeof a.passphrase==='string' && /^[^\p{C}]{4,64}$/u.test(a.passphrase) &&
    typeof a.reply_id==='string' && /^[0-9a-f]{8,32}$/.test(a.reply_id));
  if(desk)requireField(/^[0-9a-f]{12}$/.test(a.reply_id)&&j.kind==='text');
  const witness=desk?await digest(a.passphrase):a.passphrase;
  const savedAt=Date.now();
  let answer=a.answer;
  if(create||edit){
    if(j.reply_ms)return {saved:true,duplicate:true,request_id:j.id,reply_id:j.reply_id};
    const outcome=await (edit?proposeRevision:createFromReply)(db,owner,j,a,witness,savedAt,file);
    if(outcome.proposed)return {saved:true,proposed:true,request_id:j.id,reply_id:a.reply_id,...await reserveChat(db,j,savedAt)};
    if(outcome.created)return {saved:true,created:outcome.created,request_id:j.id,reply_id:a.reply_id,...await reserveChat(db,j,savedAt)};
    answer=outcome.error;
  }
  const changed=await run(db,'UPDATE OR IGNORE '+table+' SET reply_ms=?,answer=?,passphrase=?,reply_id=? WHERE owner=? AND id=? AND reply_ms IS NULL',
      savedAt,answer,witness,a.reply_id,owner,j.id);
  if(changed.meta.changes!==1) {
    const old=await first(db,'SELECT answer,passphrase,reply_id FROM '+table+' WHERE owner=? AND id=?',owner,j.id);
    requireField(old && old.answer===answer && old.passphrase===witness && old.reply_id===a.reply_id);
    if(desk)return {saved:true,duplicate:true,request_id:j.id,reply_id:a.reply_id};
  }
  return {saved:true,...(create?{created:0}:edit?{proposed:false}:{}),request_id:j.id,reply_id:a.reply_id,...(desk?await reserveChat(db,j,savedAt):{})};
}
const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const json=(body,status=200)=>Response.json(body,{status,headers});
const capabilities={tools:{},events:{}};
const names=new Set(['server/discover','initialize','tools/list','events/list','events/subscribe','events/unsubscribe','tools/call','ping']);
async function rpc(req,env,owner) {
  const input=await req.json().catch(()=>null);
  const id=input?.id??null,m=input?.method,p=input?.params??{};
  const error=(code,message,reason)=>json({jsonrpc:'2.0',id,error:{code,message,...(reason?{data:{reason}}:{})}});
  if(!record(input)||input.jsonrpc!=='2.0'||typeof m!=='string'||!record(p))return error(-32600,'Invalid Request');
  if(m.startsWith('notifications/')&&id==null)return new Response(null,{status:202});
  if(id==null)return error(-32600,'Missing request id');
  if(!names.has(m))return error(-32601,'Method not found');
  const modern=m==='server/discover'||p._meta?.['io.modelcontextprotocol/protocolVersion']===VERSION||req.headers.get('mcp-protocol-version')===VERSION;
  const respond=result=>json({jsonrpc:'2.0',id,result:modern?{resultType:'complete',...result}:result});
  const action=m==='tools/call' && catalog.some(t=>t.name===p.name)?p.name:m;
  const db=env.DB;
  // Discovery is public to the Site's own authenticated indexer. Data requires a user.
  if(['events/subscribe','events/unsubscribe','tools/call'].includes(m) && !owner) {
    await log(db,action,'no_identity');return error(-32001,'Site identity required');
  }
  let result;
  try {
    switch(m) {
      case 'server/discover':result={supportedVersions:[VERSION],capabilities,serverInfo:{name:'dot-os-d5',version:'1.1.0'}};break;
      case 'initialize':result={protocolVersion:['2025-03-26','2025-06-18','2025-11-25',VERSION].includes(p.protocolVersion)?p.protocolVersion:'2025-11-25',capabilities,serverInfo:{name:'dot-os-d5',version:'1.1.0'}};break;
      case 'ping':return respond({});
      case 'tools/list':result={tools:catalog};break;
      case 'events/list':result={events:[eventInfo]};break;
      case 'events/subscribe':case 'events/unsubscribe':
        await log(db,m,'received');
        result=await subscription(env,owner,p,m==='events/unsubscribe');break;
      case 'tools/call':{
        const value=await useTool(env,owner,p);
        result={content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value,isError:false};break;
      }
    }
    await log(db,action);
    return respond(result);
  } catch(e) {
    const reason=e instanceof Fault?e.reason:'internal_error';
    await log(db,action,reason).catch(()=>{});
    if(m==='tools/call')return respond({content:[{type:'text',text:reason}],isError:true});
    return e instanceof Fault?error(e.code,e.message,e.reason):error(-32603,'Internal error');
  }
}
export default {
  async fetch(req,env) {
    try {
      const url=new URL(req.url), path=url.pathname;
      const who=req.headers.get('oai-authenticated-user-id');
      const owner=who?await digest('d5-owner/'+who):null;
      if(path==='/mcp') {
        if(req.method!=='POST')return new Response(null,{status:405,headers:{allow:'POST'}});
        if(req.headers.has('sec-fetch-mode')||req.headers.has('sec-fetch-site'))return json({error:'server_only'},403);
        if(!req.headers.get('content-type')?.toLowerCase().includes('application/json'))return json({error:'json_required'},415);
        return await rpc(req,env,owner);
      }
      if(!owner)return json({error:'sign_in_required'},401);
      if(path==='/hybrid'||path==='/hybrid/'||path==='/hybrid.js'||path.startsWith('/api/hybrid/'))
        return await hybridRoute(req,url,env,owner);
      if(path==='/desktop'||path.startsWith('/desktop/')||path.startsWith('/api/desk/'))
        return await desktop(req,url,env,owner);
      if(req.method==='GET') {
        if(path==='/'||path==='/repeat'||path==='/repeat/')return new Response(path==='/'?page:repeatPage,{headers:{...headers,'content-type':'text/html; charset=utf-8',
          'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"}});
        if(path==='/api/repeat')return json(await repeatState(env,owner));
        if(path==='/app.js'||path==='/repeat.js')return new Response(path==='/app.js'?client:repeatClient,{headers:{...headers,'content-type':'application/javascript; charset=utf-8'}});
        if(path==='/api/status')return json(await state(env,owner));
      }
      if(req.method==='POST' && ['/api/start','/api/display','/api/repeat','/api/seen'].includes(path)) {
        if(req.headers.get('origin')!==url.origin || req.headers.get('x-d5')!=='1')return json({error:'same_origin_required'},403);
        if(path==='/api/start')return await createTrial(env,owner);
        const a=await req.json().catch(()=>null);
        if(path==='/api/repeat')return await createTurn(env,owner,a);
        if(typeof a?.id!=='string'||typeof a?.reply_id!=='string')return json({error:'invalid_receipt'},400);
        const table=path==='/api/seen'?'d5_turn':'d5_trial';
        const saved=await run(env.DB,'UPDATE '+table+' SET display_ms=COALESCE(display_ms,?) WHERE owner=? AND id=? AND reply_id=? AND reply_ms IS NOT NULL',
          Date.now(),owner,a.id,a.reply_id);
        return json({recorded:saved.meta.changes===1},saved.meta.changes?200:409);
      }
      return new Response(null,{status:404});
    } catch {return json({error:'D5_internal'},500)}
  }
};

const page=String.raw`<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>Codex 自動起動テスト · Dot OS</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%232348e4'/%3E%3Ccircle cx='16' cy='16' r='8' stroke='white' stroke-width='4' fill='none'/%3E%3C/svg%3E">
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f8fb;color:#16223c;font:1rem/1.7 system-ui,"Yu Gothic UI",sans-serif}
h1,h2,p{margin:0}header{border-bottom:1px solid #e1e5ef;background:white}.wrap{width:min(100% - 40px,960px);margin:auto}
nav,.brand,.line,.pair,.chip,.flow,button{display:flex;align-items:center}nav,.line,.pair,.flow{justify-content:space-between}
nav{height:68px}.brand{gap:11px;font-weight:730;font-size:1.2rem;letter-spacing:-.04em}
.brand b{border-left:1px solid #d1d9e8;padding-left:16px;margin-left:6px;font-size:.88rem;color:#475775;letter-spacing:.02em;font-weight:560}
.mono,time,code{font-family:ui-monospace,"Cascadia Mono",Consolas,monospace;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.chip{gap:8px;color:#5d6b83;font-size:.875rem;font-weight:560}.chip:before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor}
.good{color:#067c5a}.warn{color:#a53619}main{padding-block:34px 42px}
h1{font-size:clamp(1.55rem,3.5vw,2.08rem);letter-spacing:-.035em;line-height:1.4;font-weight:710}
.intro{margin:5px 0 24px;color:#53617b}
.focus,.panel,details{border:1px solid #dbe2ed;border-radius:17px;background:white;box-shadow:0 2px 4px #20345a04}
.focus{position:relative;display:grid;grid-template-columns:1fr 300px;gap:24px;padding:27px 30px;align-items:center;
background:linear-gradient(115deg,#101f46 5%,#152d67 85%);color:white;border:0;overflow:hidden}
.focus p{color:#d7e1ff}.focus h2{font-size:1.48rem;letter-spacing:.01em;margin:4px 0 9px;line-height:1.5}
.tag{font:620 .82rem/1.6 ui-monospace,monospace;color:#aac6ff;letter-spacing:.07em}
.signal{width:100%;display:block;margin:0 auto 17px;max-width:310px}
button{font:inherit;font-weight:620;gap:10px;justify-content:center;background:white;color:#173bb0;padding:10px 20px;width:100%;border:none;border-radius:10px;cursor:pointer}
button:disabled{background:#ffffff16;color:#d7e1ff;border:1px solid #ffffff38;cursor:default}
button:enabled:hover{background:#e2ebff}button:focus-visible,summary:focus-visible{outline:3px solid #64a8ff;outline-offset:3px}
.panel{margin-top:18px;padding:8px 26px 12px}.line{padding:11px 0 13px;gap:12px}.line h2{font-size:1.08rem}.line span,small,footer,td{font-size:.875rem;color:#5a6b85}
.pair{border-top:1px solid #e8edf4;gap:10px;padding:12px 0}.pair span,.pair time{font-size:.89rem}
.pair>div{flex:1}.pair strong{font-size:1rem;font-weight:580}.pair time{min-width:115px;text-align:right;color:#54637e}
.phase{display:grid;place-items:center;border-radius:50%;width:20px;height:20px;border:1.5px solid #bdc9dc;flex:none;margin-right:4px}
.done .phase{background:#daf6eb;border-color:transparent;color:#067c5a}.done .phase:after{content:"✓";font:700 .88rem system-ui}
.done .result{color:#067c5a}.result{color:#657692;font-weight:530;text-align:right}.bad .result{color:#ad331f}
details{border-radius:13px;margin-top:16px;padding:12px 24px}summary{cursor:pointer;font-weight:580;font-size:.93rem}
details p{margin:12px 0;color:#445572}details code{font-size:.93rem}
table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:8px 0;border-bottom:1px solid #ecf0f6;font-weight:520}th{font-size:.87rem}
td:last-child,th:last-child{text-align:right}.resultBox{margin-top:13px;border-top:1px solid #ffffff40;padding-top:10px;word-break:break-word}
.resultBox strong{font-size:1.1rem}.resultBox p{padding:3px 0}.meta{font-size:.86rem;color:#bdd1fc;margin-top:8px}
footer{margin-top:17px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
[hidden]{display:none!important}#error{color:#af331a;margin-top:10px}#evidence{overflow-x:auto}
@media(max-width:760px){main{padding-top:23px}.focus{grid-template-columns:1fr;gap:18px;padding:23px}.signal{display:none}.panel{padding-inline:17px}.pair{gap:6px}.pair time{min-width:94px;font-size:.8rem}.wrap{width:min(100% - 28px,960px)}.brand{gap:7px}.brand b{padding-left:9px}.line span{font-size:.8rem}details{padding-inline:17px}.pair strong{font-size:.93rem}.pair span{font-size:.85rem}nav{height:60px}}
@media(max-width:530px){.pair{display:grid;grid-template-columns:25px 1fr auto}.pair time{grid-column:3;min-width:0}.pair time:empty{display:none}.phase{grid-row:1/3;align-self:center}.pair>div{grid-row:1/3}.line{align-items:baseline}.intro{margin-bottom:17px}.chip{font-size:.8rem}.brand b{font-size:.8rem}}
</style></head>
<body><header><nav class="wrap"><div class="brand"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="10" fill="#264be4"/><g fill="white"><circle cx="10" cy="10" r="3.2"/><circle cx="22" cy="10" r="3.2"/><circle cx="10" cy="22" r="3.2"/><circle cx="22" cy="22" r="3.2" opacity=".55"/></g></svg>Dot OS<b>Phase 2 / D5</b></div><span id="storage" class="chip">接続確認中</span></nav></header>
<main class="wrap">
<div class="line" style="flex-wrap:wrap"><h1>Codex 自動起動テスト</h1><a href="/repeat" style="color:#2248d8;font-weight:600">連続試験・質問画面を開く</a></div>
<p class="intro">会話の応答が終わったあと、Web画面からの通知で同じ会話が再開するかを調べます。</p>
<section class="focus">
<div><div class="tag">MCP EVENTS &nbsp; / &nbsp; job.created</div>
<div aria-live="polite"><h2 id="title">接続を確認中</h2><p id="note">購読と試験の記録を読み込んでいます。</p></div>
<div class="resultBox" id="box" hidden><p>問題　<strong id="question"></strong></p><p>回答　<strong id="answer"></strong></p><p id="witness"></p><div class="meta mono" id="ids"></div></div></div>
<div>
<svg class="signal" viewBox="0 0 300 62" fill="none" aria-hidden="true">
<defs><pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r=".8" fill="#779aed" opacity=".38"/></pattern></defs>
<rect width="300" height="62" fill="url(#dots)"/>
<path d="M53 31H247" stroke="#95b8ff" stroke-dasharray="3 5" opacity=".7"/>
<path id="wave" d="M97 31H118L125 24L132 39L141 11L151 49L160 19L167 33L174 26L180 31H203" stroke="#8ec7ff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
<g stroke="#95bcff" fill="#1c3873"><circle cx="31" cy="31" r="24"/><circle cx="269" cy="31" r="24"/></g>
<g stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="20" y="22" width="22" height="16" rx="2"/><path d="M31 38V42M26 42H36M263 24L256 31L263 38M275 24L282 31L275 38M267 40L271 22"/></g></svg>
<button id="start" disabled><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M5 3L17 10L5 17Z"/></svg><span id="buttonLabel">試験を1回実行</span></button>
</div></section>
<p id="error" aria-live="assertive" hidden></p>
<section class="panel"><div class="line"><h2>実行記録</h2><span id="updated">日本時間</span></div>
<div id="steps"></div></section>
<details><summary>接続の手順と判定方法</summary>
<p>ChatGPT で「Dot OS D5」のプラグインを接続し、イベント一覧に <code>job.created</code> があるか確認します。対象のクラウド会話でこのイベントを購読し、試験用の合言葉を会話にだけ残します。</p>
<p>購読タスクが有効で、Codex の返信が終わったことを確認してから、ボタンを1回押してください。押した時点で3つの単語を生成します。結果が出るまでこの画面を開いたままにし、手動で再送しないでください。</p>
<p>通知の受付、問題の取得、回答の保存を個別に記録します。表示された果物の名前と合言葉を確認し、元の会話の実行記録とも照合してください。終了後はこの試験の購読だけを解除します。</p>
</details>
<details><summary>通信ログと照合用の ID</summary>
<div id="evidence"><p class="mono" id="identity"></p><table><thead><tr><th>操作</th><th>結果</th><th>回数</th><th>最終時刻</th></tr></thead><tbody id="log"></tbody></table></div>
<p id="noLog">通信記録はまだありません。</p><p id="expiry"></p></details>
<footer><span id="mode">本人限定の試験</span><span id="poll">状態を自動更新</span></footer>
</main><script src="/app.js" defer></script></body></html>`;

const client=String.raw`
const $=id=>document.getElementById(id);
const put=(id,s)=>$(id).textContent=s;
const time=n=>!n?'':new Date(n+9*3600000).toISOString().slice(11,23);
const stamp=n=>new Date(n+9*3600000).toISOString().replace('T',' ').slice(0,19);
let busy=false, timer, attempted=false, receipt=false, last;
async function request(path,body) {
  const res=await fetch(path,body?{method:'POST',headers:{'content-type':'application/json','x-d5':'1'},body:JSON.stringify(body)}:{cache:'no-store'});
  if(!res.ok)throw new Error(String(res.status));
  return res.json();
}
function make(tag,s='',cls='') {const e=document.createElement(tag);e.textContent=s;e.className=cls;return e}
function row(name,out,at,ok,bad=false) {
  const d=make('div','','pair '+(ok?'done':bad?'bad':''));
  const label=make('div');label.append(make('strong',name));const t=make('time',time(at),'mono');
  if(at)t.title=stamp(at)+' JST';
  d.append(make('i','','phase'),label,make('span',out,'result'),t);$('steps').append(d)
}
function render(s) {
  const j=s.trial, now=s.server_ms, ack=j?.http>=200&&j.http<300;
  const hits=s.hits.sort((a,b)=>a.at_ms-b.at_ms);
  const hit=(k,status='ok')=>hits.find(h=>h.action===k && h.status===status);
  const ev=hit('events/list'),sub=s.sub,stop=hit('events/unsubscribe'),seen=hit('events/subscribe','received');
  $('storage').className='chip good';
  put('storage',s.preview?'ローカル試験':'D1 接続済み');
  put('mode',s.preview?'プレビュー専用 · SQLite / 送信停止中':'本人限定 · ChatGPT Sites / D1');
  put('updated',time(now).slice(0,8)+' JST 更新');
  let title,note;
  if(j?.reply_ms) {
    title='回答を受信しました';
    note='この画面は初回の記録です。次の質問には上の「連続試験・質問画面」をお使いください。';
  } else if(j) {
    title=!j.delivered_ms?'通知を送信中':!ack?'通知の受付を確認できません':j.first_read_ms?'Codex が問題を取得しました':'Codex の起動を待っています';
    const sec=Math.max(0,Math.round((now-j.created_ms)/1000));
    note=sec>=600?'10分以内の回答は確認できませんでした。再送せずに記録を確認してください。':
      '送信から '+sec+' 秒経過。画面は自動更新されます。再送は行いません。';
  } else if(s.preview) {
    title='プレビューで表示中';note='この画面は表示確認用です。実際の購読と通知は本人限定のサイトで行います。';
  } else if(attempted) {
    title='送信結果を確認中';note='二重送信を防ぐため、ボタンは無効になっています。通信ログを確認してください。';
  } else if(s.ready) {
    title='購読を確認しました';note='対象の購読タスクが有効で、Codex の応答が終了したことを確認してから、1回だけ実行してください。';
  } else if(!ev) {
    title='イベントの検出待ち';note='ChatGPT で「Dot OS D5」を接続し、プラグインのイベント一覧に job.created があるか確認してください。';
  } else {
    title=stop&&!sub?'購読を解除しました':sub&&!s.active?'購読の期限切れ':seen?'購読の確認待ち':'Codex の購読待ち';
    note=seen?'署名付きの確認と購読の保存が完了すると、試験ボタンが有効になります。':'対象のクラウド会話で job.created を購読してください。購読の確認後に試験を開始できます。';
  }
  put('title',title);put('note',note);$('start').disabled=!s.ready||busy||attempted;
  put('buttonLabel',j?'送信済み':attempted?'送信を確認中':'試験を1回実行');
  $('steps').replaceChildren();
  row('イベントの検出',ev?'検出済み':'未検出',ev?.at_ms,!!ev);
  row('購読と署名確認',s.active?'有効':sub?'期限切れ':stop?'解除済み':seen?'未成立':'未購読',sub?.verified_ms||stop?.at_ms||seen?.at_ms,s.active,!!seen&&!sub&&!stop);
  row('問題の保存',j?'保存済み':'未実行',j?.created_ms,!!j);
  row('Webhook の受付',j?.http?'HTTP '+j.http:j?.delivered_ms?'応答なし':'未確認',j?.delivered_ms,ack,!!j?.delivered_ms&&!ack);
  row('Codex の問題取得',j?.first_read_ms?'取得済み':'未確認',j?.first_read_ms,!!j?.first_read_ms);
  row('回答の保存',j?.reply_ms?'保存済み':'未確認',j?.reply_ms,!!j?.reply_ms);
  row('画面の表示記録',j?.display_ms?((j.display_ms-j.created_ms)/1000).toFixed(2)+' 秒':'未確認',j?.display_ms,!!j?.display_ms);
  $('box').hidden=!j;
  if(j) {
    put('question',j.question.words.join('・')+' '+j.question.mark);
    put('answer',j.answer||'受信待ち');
    put('witness',j.reply_ms?'照合用の合言葉　'+j.passphrase:'');
    put('ids','ID '+j.id+(j.reply_id?' / 返信 '+j.reply_id:''));
    put('identity',stamp(j.created_ms)+' JST  /  '+j.event_id+'  /  '+j.id);
  }
  put('expiry',sub?'購読期限　'+stamp(sub.expires_ms)+' JST':'');
  $('log').replaceChildren();$('noLog').hidden=!!hits.length;
  for(const h of hits) {
    const tr=make('tr');
    [h.action,h.status,String(h.hits),time(h.at_ms)].forEach(x=>tr.append(make('td',x,'mono')));
    tr.title=stamp(h.at_ms)+' JST';$('log').append(tr);
  }
}
function alertLine(msg) {put('error',msg);$('error').hidden=!msg}
async function update() {
  if(busy)return;busy=true;clearTimeout(timer);
  let delay=6000;
  try {
    last=await request('/api/status');
    busy=false;render(last);alertLine('');
    const j=last.trial;
    if(j?.reply_id && !j.display_ms && !receipt && !document.hidden) {
      receipt=true;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      if(document.hidden)receipt=false;
      else {
        try{await request('/api/display',{id:j.id,reply_id:j.reply_id})}
        catch{receipt=false;alertLine('回答を表示しましたが、表示時刻を保存できませんでした。')}
      }
    }
    delay=j?.reply_ms?(j.display_ms?15000:1100):j?(last.server_ms-j.created_ms>600000?15000:1400):last.preview?0:7000;
  } catch {
    $('start').disabled=true;$('storage').className='chip warn';put('storage','接続を確認');
    alertLine('状態を取得できませんでした。自動的に再確認します。');
  } finally {
    busy=false;clearTimeout(timer);
    if(document.hidden)delay=0;
    put('poll',delay?'状態を自動更新中':'自動更新を停止中');
    if(delay)timer=setTimeout(update,delay);
  }
}
$('start').addEventListener('click',async()=>{
  if(!last?.ready||busy||attempted)return;
  attempted=true;busy=true;clearTimeout(timer);$('start').disabled=true;
  put('buttonLabel','送信中');put('title','試験を開始しています');
  try{await request('/api/start',{})}catch{alertLine('送信結果を確認しています。再送は行いません。')}
  busy=false;await update();
});
document.addEventListener('visibilitychange',()=>{clearTimeout(timer);if(!document.hidden)update()});
update();`;

// The repeat view is independent of d5_trial. It shares only the owner's verified subscription.
const seriesTag=sid=>sid.slice(-12); // sid is a digest, not a signing credential
const plain=(s,max)=>typeof s==='string'&&!!s.trim()&&s.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s);
const accepted=t=>t.http>=200&&t.http<300;
const timedOut=t=>!t.reply_ms && Date.now()-t.created_ms>=600000;
const waiting=t=>!!t && !t.reply_ms && !timedOut(t) && (t.http===null||accepted(t));
const subscriptionCount="SELECT count(*) FROM d5_log WHERE action='events/subscribe' AND status='ok'";
const currentSession='SELECT sid FROM d5_subscription WHERE owner=? AND expires_ms>?';
async function currentTurn(db,owner,id) {
  if(id!==undefined && typeof id!=='string')return null;
  const j=await first(db,'SELECT t.*,s.expires_ms AS session_until FROM d5_turn t '+
    'LEFT JOIN d5_subscription s ON s.owner=t.owner AND s.sid=t.sid WHERE t.owner=? ORDER BY t.seq DESC LIMIT 1',owner);
  if(!j)return null;
  if(id!==undefined && id!==j.id) {
    // Only an identical completed result may be acknowledged twice.
    return first(db,'SELECT * FROM d5_turn WHERE owner=? AND id=? AND reply_ms IS NOT NULL',owner,id);
  }
  if(j.reply_ms)return j;
  return j.session_until>Date.now() && waiting(j)?j:null;
}
async function repeatState(env,owner,mcp=false) {
  const db=env.DB;
  // One D1 round trip and a consistent snapshot of the subscription and recent turns.
  const limit=mcp?4:12;
  const [session,metrics,recent,totals,reservations]=await db.batch([
    stmt(db,'SELECT sid,verified_ms,expires_ms FROM d5_subscription WHERE owner=?',owner),
    stmt(db,"SELECT ("+subscriptionCount+") AS subscriptions, EXISTS(SELECT 1 FROM d5_log WHERE action='events/list' AND status='ok') AS listed"),
    stmt(db,'SELECT '+trialFields+',seq,sid,subscription_no,run_id,step,kind,file_result,'+
    "(SELECT CASE WHEN restored_ms IS NOT NULL THEN 'restored' WHEN applied_ms IS NOT NULL THEN 'applied' ELSE 'pending' END "+
    "FROM desk_revision r WHERE r.owner=d5_turn.owner AND r.request_id=d5_turn.id) AS proposal "+
      'FROM d5_turn WHERE owner=? ORDER BY seq DESC LIMIT ?',owner,limit),
    stmt(db,'SELECT count(*) AS requests,count(reply_ms) AS replies,count(display_ms) AS displayed FROM d5_turn WHERE owner=? AND sid=COALESCE('+
      '(SELECT sid FROM d5_subscription WHERE owner=?),(SELECT sid FROM d5_turn WHERE owner=? ORDER BY seq DESC LIMIT 1))',owner,owner,owner),
    stmt(db,'SELECT parent,wait_ms,calls,last_ms,next_id FROM desk_wait WHERE parent IN ('+
      'SELECT id FROM d5_turn WHERE owner=? ORDER BY seq DESC LIMIT ?)',owner,limit)
  ]);
  const sub=session.results[0],counts=metrics.results[0],turns=recent.results,summary=totals.results[0];
  const active=!!sub && sub.expires_ms>Date.now();
  const latest=turns[0];
  const sameSub=!!latest&&latest.sid===sub?.sid;
  const ready=!!(active && counts.listed && !(sameSub&&waiting(latest)) && !env.LOCAL_PREVIEW);
  for(const t of turns) {
    t.series=seriesTag(t.sid);
    t.expired=timedOut(t);
    t.waiting=waiting(t)&&active&&t.sid===sub.sid;
    delete t.sid;
    if(t.file_result){
      const receipt=JSON.parse(t.file_result);
      if(mcp)t.created_items=receipt.items.length;
      else t.receipt=receipt;
    }
    delete t.file_result;
    if(isDesk(t.id)){
      t.desktop=true;t.continued=t.step>1;
      if(t.continued)t.event_id=null; // NOT NULL storage key is internal only.
      if(mcp&&t.passphrase)t.witness_hash=t.passphrase;
      if(mcp){
        const q=JSON.parse(t.question);
        if(q.batch_count)t.batch_count=q.batch_count;
        if(q.file?.mode==='multi'){
          t.source_count=q.file.sources.length;
          t.multi_action=q.file.action;
        }
        if(q.file?.scope==='selection')t.selected_units=q.file.end-q.file.start;
      }
      delete t.passphrase;
    }
    if(mcp) {
      // Neither the witness nor a previous user message is a source of instructions.
      if(t.passphrase)t.witness_hash=await digest(t.passphrase);
      delete t.passphrase;
      delete t.question;
      if(t.kind==='text')delete t.answer;
    } else t.question=JSON.parse(t.question);
  }
  let warm_until_ms=null,warm_valid_ms=null;
  if(turns.some(t=>t.desktop)){
    const waits=reservations.results;
    for(const t of turns.filter(t=>t.desktop)){
      const w=waits.find(w=>w.parent===t.id);
      if(mcp){t.wait_ms=w?.wait_ms??null;t.wait_calls=w?.calls??0}
      if(t===latest&&sameSub&&ready&&warmRoute({...t,...w},Date.now())){
        warm_until_ms=Math.min(t.reply_ms+deskWindow-3000,sub.expires_ms);
        warm_valid_ms=Math.min(warm_until_ms,w.last_ms+deskFreshness);
      }
    }
  }
  return {warm_until_ms,warm_valid_ms,server_ms:Date.now(),preview:!!env.LOCAL_PREVIEW,active,ready,series:sub?seriesTag(sub.sid):null,
    verified_ms:sub?.verified_ms??null,expires_ms:sub?.expires_ms??null,subscription_count:counts.subscriptions,
    next_seq:(latest?.seq??0)+1,summary,turns};
}
async function createTurn(env,owner,a,desk=false) {
  if(env.LOCAL_PREVIEW)return json({error:'preview'},409);
  const db=env.DB;
  if(!record(a)||!Number.isSafeInteger(a.seq)||a.seq<1||typeof a.run_id!=='string'||
    !/^[a-f0-9]{24}$/.test(a.run_id)||![1,2,3].includes(a.step)||
    !['quiz','text'].includes(a.kind)||(a.kind==='text'&&(a.step!==1||!plain(a.text,500))))
    return json({error:'invalid_turn'},400);
  const [subscription,latest]=await db.batch([
    stmt(db,'SELECT * FROM d5_subscription WHERE owner=? AND expires_ms>?',owner,Date.now()),
    stmt(db,'SELECT t.seq,t.sid,t.run_id,t.step,t.kind,t.http,t.created_ms,t.reply_ms,t.display_ms,w.next_id,w.last_ms '+
      'FROM d5_turn t LEFT JOIN desk_wait w ON w.parent=t.id WHERE t.owner=? ORDER BY t.seq DESC LIMIT 1',owner)
  ]);
  const sub=subscription.results[0],previous=latest.results[0];
  if(!sub || seriesTag(sub.sid)!==a.series)return json({error:'subscription_changed'},409);
  if(a.seq!==(previous?.seq??0)+1||previous?.sid===sub.sid&&waiting(previous))
    return json({error:'stale_or_busy'},409);
  if(a.step>1 && (!previous||previous.sid!==sub.sid||previous.run_id!==a.run_id||
    previous.step!==a.step-1||previous.kind!=='quiz'||!accepted(previous)||!previous.display_ms))
    return json({error:'prior_display_required'},409);
  const dest=await openBox(env,sub);
  const created=Date.now(),continued=desk&&previous?.sid===sub.sid&&previous.kind==='text'&&warmRoute(previous,created);
  const id=continued?previous.next_id:desk?deskRequest():rand(10);
  const eid=continued?'local_'+id:'evt_'+rand(12);
  const runId=continued?previous.run_id:desk?rand(12):a.run_id,step=continued?previous.step+1:a.step;
  const question=a.kind==='quiz'?puzzle():{text:a.text.trim(),...(desk&&a.file?{file:a.file}:{}),...(desk&&a.batch_count?{batch_count:a.batch_count}:{})};
  // seq is the expected next number from the user's view. Concurrent browser tabs
  // will contend for the same primary key, only the winning row may emit a webhook.
  const insert=await run(db,
    'INSERT OR IGNORE INTO d5_turn(owner,seq,sid,subscription_no,run_id,step,kind,id,event_id,question,ticket,created_ms) '+
    'SELECT owner,?,sid,('+subscriptionCount+'),?,?,?,?,?,?,?,? FROM d5_subscription WHERE owner=? AND sid=? AND expires_ms>? '+
    "AND EXISTS (SELECT 1 FROM d5_log WHERE action='events/list' AND status='ok')",
    a.seq,runId,step,a.kind,id,eid,JSON.stringify(question),rand(16),created,owner,sub.sid,created);
  if(insert.meta.changes!==1)return json({error:'conflict'},409);
  if(continued)return confirmChat(db,owner,sub,dest,id,created,a.seq);
  return deliver(db,owner,sub,dest,id,eid,created,'d5_turn');
}
const repeatPage=String.raw`<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Codex 連続通信テスト · Dot OS</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%232348e4'/%3E%3Ccircle cx='16' cy='16' r='8' stroke='white' stroke-width='4' fill='none'/%3E%3C/svg%3E">
<style>
*{box-sizing:border-box}
:root{font-family:system-ui,"Yu Gothic UI",sans-serif;color:#14233f;background:#f5f7fb;line-height:1.65}
body,h1,h2,p{margin:0}button,textarea{font:inherit}button{cursor:pointer;border:0;background:#234add;color:white;border-radius:11px;display:inline-flex;align-items:center;justify-content:center;gap:9px;font-weight:650;min-height:46px;padding:9px 22px}
button:disabled{cursor:default;opacity:.52}button:enabled:hover{filter:brightness(.92)}button:focus-visible,summary:focus-visible,a:focus-visible,textarea:focus{outline:3px solid #76b3ff;outline-offset:3px}
.wrap{width:min(974px,100% - 44px);margin:auto}header{background:#fff;border-bottom:1px solid #dfe6f0}
.flex,.row,.brand,.pill,.line,.actions,.mini{display:flex;align-items:center;gap:12px}.row,.line{justify-content:space-between;flex-wrap:wrap}
nav{min-height:68px}.brand{font-size:1.2rem;font-weight:740;letter-spacing:-.035em}.brand span{font-size:.89rem;color:#52627f;border-left:1px solid #ced8e6;padding-left:14px;letter-spacing:0;font-weight:600}
.pill{font-size:.90rem;color:#66758c;font-weight:630;gap:8px}.pill:before{content:"";height:9px;width:9px;border-radius:50%;background:currentColor}.up{color:#087860}.bad{color:#af301a}
main{padding:30px 0 40px}h1{font-size:clamp(1.55rem,3.4vw,2rem);line-height:1.3;letter-spacing:-.025em}h2{font-size:1.12rem}a{color:#284eac;text-underline-offset:4px;font-size:.9rem}
#intro{color:#536582;margin:7px 0 21px}
.hero{color:white;background:radial-gradient(ellipse at 72% 120%,#254b98,transparent 65%),#112653;border-radius:20px;padding:24px 29px}
.hero h2{font-size:1.35rem}.hero p{color:#d5e1ff;margin-top:6px}
.hero .row{gap:18px}.hero button{color:#183fbb;background:white;min-width:193px}
.stage{display:grid;grid-template-columns:repeat(3,1fr);margin:21px 0 16px;gap:12px}
.slot{padding:14px 16px 12px;background:#ffffff0c;border:1px solid #ffffff28;border-radius:12px}
.mono,time{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.slot small{color:#b5ccff;font-size:.87rem;font-weight:600}.slot strong{display:block;font-size:1.14rem;line-height:1.35;margin:6px 0 4px;overflow-wrap:anywhere}
.slot .dot{color:#a9bde5}.dot{width:10px;height:10px;border-radius:50%;border:2px solid currentColor}
.ok .dot,.now .dot{background:currentColor}.slot.ok .dot,.slot.ok small{color:#80f1d4}.slot.now .dot{color:#9ad0ff;box-shadow:0 0 0 4px #ffffff1a}
.slot.ok{border-color:#85dcca80;background:#0a413a38}.slot.now{border-color:#8ac3ff;background:#4473bc45}
.slot .mono{font-size:.875rem;color:#d7e6ff}.mini{color:#c0d3ff;font-size:.85rem;gap:8px;flex-wrap:wrap;justify-content:space-between}
.panel{border-radius:17px;background:white;border:1px solid #dbe2ec;margin-top:17px;padding:19px 25px;box-shadow:0 2px 3px #14295705}
small,.hint{font-size:.875rem;color:#5a6c87}.inputarea{display:flex;gap:14px;margin-top:13px;align-items:stretch}
textarea{min-width:0;flex:1;resize:vertical;border-radius:10px;padding:12px 14px;min-height:56px;background:#f8faff;color:#162847;border:1px solid #cad6e5;line-height:1.55}
textarea::placeholder{color:#65748b}.inputarea button{min-width:118px}.hint{margin-top:10px}
#lineError{margin:12px 0 0;color:#963c11;white-space:pre-line}
#records{max-height:680px;overflow:auto}article{border-top:1px solid #e0e7f1;padding:17px 0 11px;margin-top:15px;overflow-wrap:anywhere}
article small{font-size:.875rem}.index{font-weight:700;color:#31589a;font-size:.9rem}.prompt,.answer{white-space:pre-wrap}.prompt{padding:7px 0;color:#384b69}
.answer{font-weight:590;background:#eff5ff;border-radius:9px;padding:10px 13px}
details{margin-top:10px;font-size:.89rem;color:#556888}summary{cursor:pointer;width:fit-content}
details>.mono{white-space:pre-wrap;margin:8px 0 0;line-height:1.8}
#none{padding:20px 8px 4px;text-align:center;color:#5e708a}
footer{font-size:.875rem;color:#5e6e87;padding:18px 2px}#state{flex:1;min-width:250px}
@media(max-width:720px){.wrap{width:min(100% - 26px,974px)}main{padding:21px 0}.hero,.panel{padding:18px}.hero button{width:100%}.stage{gap:7px;margin:16px 0}.slot{padding:10px}.slot strong{font-size:1rem}.slot .mono{font-size:.8rem}.slot .line{gap:4px}.slot .dot{width:8px;height:8px}.brand span{padding-left:9px}.brand{gap:8px}h1{font-size:1.4rem}.inputarea{flex-direction:column;gap:9px}.line{gap:8px}#intro{margin:8px 0 16px}nav{min-height:60px}}
@media(max-width:395px){.slot{padding:8px}.slot .dot{display:none}.slot small{font-size:.8rem}.hero,.panel{padding:14px}.pill{font-size:.8rem}}
</style></head><body>
<header><nav class="wrap line"><div class="brand"><svg width="31" height="31" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="10" fill="#264be4"/><g fill="white"><circle cx="10" cy="10" r="3.2"/><circle cx="22" cy="10" r="3.2"/><circle cx="10" cy="22" r="3.2"/><circle cx="22" cy="22" r="3.2" opacity=".55"/></g></svg>Dot OS<span>Phase 2 / D5</span></div><div class="pill" id="status">接続確認中</div></nav></header>
<main class="wrap">
<div class="line"><h1>Codex 連続通信テスト</h1><a href="/">初回の記録</a></div>
<p id="intro">同じ購読で、質問ごとに Codex が回答を返せるか確認します。</p>
<section class="hero">
<div class="row"><div id="state" aria-live="polite"><h2 id="title">3問を順に送ります</h2><p id="note">購読の状態を確認しています。</p></div>
<button type="button" id="batch" disabled><svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 22 22" aria-hidden="true"><path d="M6 3L19 11L6 19Z" stroke-linejoin="round"/></svg><span id="batchLabel">3問を連続テスト</span></button></div>
<div class="stage" id="stage"></div>
<div class="mini"><span id="series" class="mono">購読を照合中</span><span id="meta">表示確認 0 件</span></div>
</section>
<form class="panel" id="chat"><div class="line"><h2><label for="question">Codex に質問する</label></h2><span class="hint" id="counter">0 / 500</span></div>
<div class="inputarea"><textarea id="question" maxlength="500" rows="2" placeholder="短い質問を入力してください" required></textarea>
<button id="send" disabled>送信</button></div>
<div class="hint">質問と回答は本人限定の D1 に保存します。同じ購読の直近3往復を質問の文脈に使います。秘密情報は入力しないでください。</div></form>
<p role="alert" hidden id="lineError"></p>
<section class="panel"><div class="line"><h2>やり取りの記録</h2><small id="stamp">直近12件 · 日本時間</small></div>
<div id="records"></div><p id="none">送信すると、ここに問題と回答が表示されます。</p></section>
<footer class="line"><span>本人限定 · ChatGPT Sites / D1</span><span id="footer">自動更新</span></footer>
</main><script src="/repeat.js" defer></script></body></html>`;
const repeatClient=String.raw`
const $=id=>document.getElementById(id);
const put=(id,s)=>$(id).textContent=s;
const el=(tag,cls='',s='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=s;return e};
const stamp=n=>n?new Date(n+32400000).toISOString().slice(11,23):'—';
const seconds=n=>(n/1000).toFixed(3)+' 秒';
const uuid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');
const ok=t=>t?.continued||t?.http>=200&&t.http<300;
const done=t=>!!(t?.display_ms&&t.reply_ms&&t.first_read_ms&&t.reply_id&&ok(t));
const fail=t=>!!(t?.expired||t?.delivered_ms&&!ok(t));
const label=t=>!t?'未送信':done(t)?seconds(t.display_ms-t.created_ms):t.expired?'10分経過':fail(t)?(t.http?'HTTP '+t.http:'応答なし'):t.reply_ms?'表示確認中':!t.delivered_ms&&!t.continued?'送信中':t.first_read_ms?'回答待ち':t.waiting?'起動待ち':'未完了';
const gap=35000;
let data,auto=null,busy=false,timer,offline=false,lastRecords='',error='',hold='';
function notice(s=''){error=s;put('lineError',s);$('lineError').hidden=!s}
async function api(path,body) {
  const response=await fetch(path,body?{method:'POST',headers:{'x-d5':'1','content-type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
  if(!response.ok)throw Error(String(response.status));
  return response.json();
}
function nextDelay(t){return Math.max(0,Math.ceil((t.display_ms+gap-data.server_ms)/1000))}
function buttons() {
  const enabled=!!data?.ready&&!busy&&!offline;
  $('batch').disabled=!auto&&!enabled;
  put('batchLabel',auto?'次の自動送信を止める':'3問を連続テスト');
  $('send').disabled=!!auto||!enabled||!$('question').value.trim();
  put('counter',$('question').value.length+' / 500');
}
function history(turns) {
  const sig=JSON.stringify(turns);
  if(sig===lastRecords)return;
  lastRecords=sig;
  const opened=new Set(Array.from($('records').querySelectorAll('details[open]'),x=>x.dataset.id));
  $('records').replaceChildren();$('none').hidden=!!turns.length;
  for(const t of turns) {
    const r=el('article'),top=el('div','line'),q=t.question;
    top.append(el('span','index','#'+t.seq+'　'+(t.kind==='text'?'質問':'果物を選択')+'　'+stamp(t.created_ms)),
      el('small',done(t)?'up':fail(t)?'bad':'',label(t)));
    r.append(top,el('div','prompt',t.kind==='text'?q.text:q.words.join('・')+' '+q.mark));
    if(t.answer)r.append(el('div','answer','Codex　'+t.answer));
    const d=el('details');d.dataset.id=t.id;d.open=opened.has(t.id);
    const trace=['購読識別子　'+t.series+'　登録・更新通番（初回試験を含む） '+t.subscription_no,
      '要求 ID　'+t.id,'イベント ID　'+(t.event_id||'なし（継続）'),'返信番号　'+(t.reply_id||'—'),'照合語　'+(t.passphrase||'—'),
      '送信　'+stamp(t.created_ms),'Webhook　'+stamp(t.delivered_ms)+'　'+(t.http?'HTTP '+t.http:''),
      '問題取得　'+stamp(t.first_read_ms),'回答保存　'+stamp(t.reply_ms),'画面確認　'+stamp(t.display_ms)];
    d.append(el('summary','','ID・照合語・時刻を確認'),el('div','mono',trace.join('\n')));
    r.append(d);$('records').append(r);
  }
}
function paint(){
  if(!data)return buttons();
  const {turns,series,active,summary,preview}=data,latest=turns[0];
  put('status',offline?'接続を再確認中':preview?'プレビュー':active?'購読中':'購読なし');
  $('status').className='pill '+(active&&!offline?'up':'');
  put('series',series?'購読 '+series+'　初回確認・更新 '+stamp(data.verified_ms).slice(0,8):'有効な購読なし');
  put('meta','送信 '+summary.requests+' 件　回答 '+summary.replies+' 件　表示 '+summary.displayed+' 件');
  put('stamp','直近12件 · '+stamp(data.server_ms).slice(0,8)+' JST');
  const rid=auto?.run_id||turns.find(t=>t.kind==='quiz')?.run_id;
  const group=turns.filter(t=>t.run_id===rid);
  const finished=group.length===3&&group.every(done);
  $('stage').replaceChildren();
  for(const i of [1,2,3]) {
    const t=group.find(x=>x.step===i);
    const card=el('div','slot '+(done(t)?'ok':t?.waiting?'now':''));
    const head=el('div','line');head.append(el('small','',i+'問目'),el('i','dot'));
    card.append(head,el('strong','',t?.answer||(t?.waiting?'回答待ち':'—')),el('div','mono',label(t)));
    $('stage').append(card);
  }
  let title='3問を順に送ります',note='回答の表示から35秒後に次の問題を送ります。このタブを開いたままお待ちください。';
  if(preview){title='プレビューで表示中';note='実際の通知は本人限定サイトで送信します。'}
  else if(!active){title='購読は停止中です';note='この会話で連続試験の購読を有効にすると送信できます。'}
  else if(auto){
    const t=group.find(x=>x.step===auto.step);
    title=auto.step+' / 3 問目　'+(t?label(t):'送信中');
    note=done(t)?'次の問題まで '+nextDelay(t)+' 秒。タブを開いたままお待ちください。':'回答と画面への反映を確認してから次に進みます。';
  } else if(latest?.waiting) {
    title='Codex の回答を待っています';note='送信済みの質問は再送せず、自動で回答を表示します。';
  } else if(hold) {
    title='連続テストを中断しました';note=hold;
  } else if(finished){
    const same=group.every(t=>t.series===group[0].series&&t.subscription_no===group[0].subscription_no);
    title=same?'同じ購読で3往復を確認':'3往復を確認しました';
    note=(same?'登録・更新の追加はありません。':'途中に購読の変更・更新がありました。')+'下の入力欄から質問を続けられます。';
  } else if(fail(latest)){
    title='前の要求は完了していません';note='記録を確認してください。自動再送は行いません。';
  }
  put('title',title);put('note',note);
  put('footer',offline?'自動再接続中':preview?'送信停止中':'表示中は自動更新');
  history(turns);buttons();
}
async function postTurn(a) {
  const res=await api('/api/repeat',a);
  if(!res.request_id)throw Error('request');
  if(a.kind==='text'&&$('question').value.trim()===a.text)$('question').value='';
  return res.request_id;
}
async function displayReceipt(t) {
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  if(document.hidden)return;
  await api('/api/seen',{id:t.id,reply_id:t.reply_id});
}
function stop(msg){auto=null;hold=msg}
async function cycle(payload=null) {
  if(busy)return;
  busy=true;clearTimeout(timer);buttons();
  let delay=6000;
  try {
    if(payload)await postTurn(payload);
    data=await api('/api/repeat');
    if(offline)notice();
    offline=false;
    const t=data.turns[0];
    if(auto){
      if(!data.active||auto.series!==data.series||t?.run_id!==auto.run_id||t?.step!==auto.step||fail(t)){
        stop('購読と送信結果を確認してください。自動で再送しません。');
      } else if(done(t)&&auto.step===3)auto=null;
    }
    paint();
    if(t?.reply_ms&&!t.display_ms&&!document.hidden){
      await displayReceipt(t);
      delay=600;
    } else if(auto&&done(t)&&data.ready&&nextDelay(t)===0&&!document.hidden) {
      auto.step++;
      await postTurn({...auto,seq:data.next_seq,kind:'quiz'});
      delay=500;
    } else if(auto||t?.waiting)delay=1200;
    else if(data.preview)delay=0;
    else if(!data.active)delay=12000;
  } catch(e) {
    offline=true;
    if(auto)stop('通信が途切れたため次の送信を止めました。');
    notice(e.message==='409'?'別の操作があったため送信を見送りました。記録を確認してください。':'通信の状態を確認中です。送信した内容は再送しません。');
    if(!data)put('status','接続エラー');
    paint();
  } finally {
    busy=false;buttons();
    if(delay&&!document.hidden)timer=setTimeout(()=>cycle(),delay);
  }
}
$('question').addEventListener('input',buttons);
$('chat').addEventListener('submit',ev=>{
  ev.preventDefault();
  if(busy||$('send').disabled||document.hidden)return;
  notice();hold='';
  cycle({kind:'text',text:$('question').value.trim(),run_id:uuid(),step:1,seq:data.next_seq,series:data.series});
});
$('batch').addEventListener('click',()=>{
  if(auto){stop('送信済みの問題はそのまま受け取ります。購読は継続します。');paint();return}
  if(busy||!data?.ready||offline||document.hidden)return;
  notice();hold='';
  auto={series:data.series,run_id:uuid(),step:1};paint();
  cycle({...auto,seq:data.next_seq,kind:'quiz'});
});
document.addEventListener('visibilitychange',()=>{clearTimeout(timer);if(!document.hidden)cycle()});
cycle();`;

// Dot OS. No file operation issues an event. Only an explicit chat send uses createTurn.
const deskTypes={'index.html':'text/html','desk.css':'text/css','desk.js':'application/javascript','dusk.svg':'image/svg+xml'};
const deskCols='id,kind,parent,title,star,trash,rev,updated,length(CAST(body AS BLOB)) AS bytes';
const deskId=x=>typeof x==='string' && /^[0-9a-f]{24}$/.test(x);
const roots=['home','projects','notes','docs'];
// A visible desktop with a pending message can wait briefly on one small row.
// Every change except the read receipt returns a fresh authenticated snapshot.
// Watching never claims a job, renews a reservation, or triggers a webhook.
async function watchChat(db,owner,id,reading,signal){
  const until=Date.now()+4800;
  const query=stmt(db,'SELECT t.id,t.first_read_ms,t.created_ms,t.reply_ms,t.http,s.expires_ms '+
    'FROM d5_turn t LEFT JOIN d5_subscription s ON s.owner=t.owner AND s.sid=t.sid '+
    'WHERE t.owner=? ORDER BY t.seq DESC LIMIT 1',owner);
  for(let i=0;i<24;i++){
    if(signal?.aborted)return new Response(null,{status:204,headers});
    const t=await query.first(),now=Date.now();
    if(!t||t.id!==id||!(t.expires_ms>now)||!waiting(t))return null;
    if(!!t.first_read_ms!==reading||now>=until||i===23)
      return json({watch:id,first_read_ms:t.first_read_ms,server_ms:now});
    // Startup is slower than generation. Check more frequently once read.
    const delay=!reading?1100:now-t.first_read_ms<30000?220:850;
    await new Promise(resolve=>setTimeout(resolve,Math.min(delay,until-now)));
  }
}
async function desktop(req,url,env,owner) {
  const db=env.DB,path=url.pathname;
  if(req.method==='GET'){
    if(path==='/desktop'||path.startsWith('/desktop/')){
      const name=path.slice('/desktop/'.length)||'index.html';
      if(!Object.hasOwn(deskTypes,name))return json({error:'not_found'},404);
      return new Response(deskAssets[name],{headers:{...headers,'content-type':deskTypes[name]+'; charset=utf-8',
        'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"}});
    }
    if(path==='/api/desk/files'){
      const items=(await stmt(db,'SELECT '+deskCols+' FROM desk_item WHERE owner=? ORDER BY updated DESC,id',owner).all()).results;
      return json({items,preview:!!env.LOCAL_PREVIEW});
    }
    if(path==='/api/desk/file'){
      const id=url.searchParams.get('id');
      const item=deskId(id)&&await first(db,'SELECT '+deskCols+',body FROM desk_item WHERE owner=? AND id=?',owner,id);
      return item?json(item):json({error:'not_found'},404);
    }
    if(path==='/api/desk/revisions'||path==='/api/desk/revision')return revisionView(db,owner,url);
    if(path==='/api/desk/chat'){
      const id=url.searchParams.get('watch');
      if(isDesk(id)&&!env.LOCAL_PREVIEW){
        const change=await watchChat(db,owner,id,url.searchParams.get('read')==='1',req.signal);
        if(change)return change;
      }
      const s=await repeatState(env,owner);
      // Exclude trial witnesses and quiz details. Retain the server-side one-at-a-time gate.
      const turns=s.turns.filter(t=>t.kind==='text'&&t.series===s.series).map(t=>({
        id:t.id,file:t.question.file,batch_count:t.question.batch_count,proposal:t.proposal,receipt:t.receipt,step:t.step,continued:!!t.continued,desktop:!!t.desktop,question:t.question.text,answer:t.answer,reply_id:t.reply_id,created_ms:t.created_ms,
        first_read_ms:t.first_read_ms,reply_ms:t.reply_ms,display_ms:t.display_ms,waiting:t.waiting,expired:t.expired,http:t.http
      }));
      return json({turns,warm_until_ms:s.warm_until_ms,warm_valid_ms:s.warm_valid_ms,active:s.active,ready:s.ready,preview:s.preview,series:s.series,next_seq:s.next_seq,
        server_ms:s.server_ms,expires_ms:s.expires_ms,summary:s.summary});
    }
    return json({error:'not_found'},404);
  }
  if(req.method!=='POST'||!['/api/desk/file','/api/desk/chat','/api/desk/revision','/api/desk/search'].includes(path))return json({error:'method'},405);
  if(req.headers.get('origin')!==url.origin||req.headers.get('x-d5')!=='1')return json({error:'same_origin_required'},403);
  if(!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'json_required'},415);
  if(Number(req.headers.get('content-length'))>410000)return json({error:'too_large'},413);
  const v=await req.json().catch(()=>null);
  if(path==='/api/desk/search')return searchNotes(db,owner,v);
  if(path==='/api/desk/revision')return commitRevision(db,owner,v);
  if(path==='/api/desk/chat'){
    // A bundle is one text-only turn. The caller cannot attach a file or set its count.
    if(hasKeys(v,['seq','series','questions'])){
      const q=v.questions;
      if(!Array.isArray(q)||q.length<2||q.length>3||!q.every(s=>plain(s,500)&&s.isWellFormed()))return json({error:'invalid_turn'},400);
      v.text=q.map((s,i)=>(i+1)+'. '+s.trim()).join('\n');
      v.batch_count=q.length;
    }else if(!hasKeys(v,['seq','series','text'])&&!hasKeys(v,['seq','series','text','file']))return json({error:'invalid_turn'},400);
    if('file' in v){
      try{v.file=await filePermission(db,owner,v.file)}
      catch(e){if(e instanceof Fault&&['edit_size','multi_size'].includes(e.reason))return json({error:e.reason},413);throw e}
      if(!v.file)return json({error:'invalid_permission'},409);
      if(v.file.folder&&await first(db,'SELECT 1 FROM desk_item WHERE owner=? AND parent=? AND title=? COLLATE NOCASE AND trash=0',owner,v.file.parent,v.file.folder))
        return json({error:'duplicate'},409);
    }
    return createTurn(env,owner,{...v,step:1,kind:'text',run_id:rand(12)},true);
  }
  if(!record(v)||!deskId(v.id)||!Number.isSafeInteger(v.rev)||v.rev<0||!['folder','note'].includes(v.kind)||
    ![0,1].includes(v.star)||![0,1].includes(v.trash)||(!v.rev&&v.trash)||
    !plain(v.title,96)||v.title!==v.title.trim()||/[\x00-\x1f\\/:*?"<>|]/.test(v.title)||/^\.{1,2}$/.test(v.title)||
    typeof v.body!=='string'||v.body.includes('\0')||(!roots.includes(v.parent)&&!deskId(v.parent))||
    (v.kind==='folder'&&(v.body!==''||!roots.includes(v.parent)))||
    (v.parent==='home'&&['プロジェクト','メモ','資料','はじめに.md','夕凪.svg','通信レポート.txt'].includes(v.title)))
    return json({error:'invalid'},400);
  if(enc(v.body).length>65536)return json({error:'too_large'},413);
  // Atomic checks include the destination and folder contents. A trashed child's
  // original folder can later be restored, or the child can move back to home.
  const gate=deskId(v.parent)?"EXISTS (SELECT 1 FROM desk_item WHERE owner=? AND id=? AND kind='folder' AND trash=0)":"1";
  const args=deskId(v.parent)?[owner,v.parent]:[];
  const t=Date.now();
  let result;
  if(v.rev===0){
    result=await run(db,'INSERT OR IGNORE INTO desk_item(owner,id,kind,parent,title,body,star,trash,rev,updated) '+
      'SELECT ?,?,?,?,?,?,?,0,1,? WHERE '+gate+' AND (SELECT COUNT(*) FROM desk_item WHERE owner=?)<500',
      owner,v.id,v.kind,v.parent,v.title,v.body,v.star,t,...args,owner);
  }else{
    const empty=v.kind==='folder'&&v.trash?' AND NOT EXISTS (SELECT 1 FROM desk_item WHERE owner=? AND parent=? AND trash=0)':'';
    if(empty)args.push(owner,v.id);
    result=await run(db,'UPDATE OR IGNORE desk_item SET parent=?,title=?,body=?,star=?,trash=?,rev=rev+1,updated=? '+
      'WHERE owner=? AND id=? AND rev=? AND kind=? AND '+gate+empty,
      v.parent,v.title,v.body,v.star,v.trash,t,owner,v.id,v.rev,v.kind,...args);
  }
  if(!result.meta.changes){
    const prev=await first(db,'SELECT rev FROM desk_item WHERE owner=? AND id=?',owner,v.id);
    if((prev?.rev??0)!==v.rev)return json({error:'stale'},409);
    if(await first(db,'SELECT 1 FROM desk_item WHERE owner=? AND parent=? AND title=? COLLATE NOCASE AND id<>? AND trash=0',owner,v.parent,v.title,v.id))return json({error:'duplicate'},409);
    if(v.kind==='folder'&&v.trash)return json({error:'not_empty'},409);
    return json({error:'unavailable'},409);
  }
  return json({id:v.id,updated:t,rev:v.rev+1},v.rev?200:201);
}

// Phase 3.1. The only outbound delivery is the first puzzle.
// The browser cannot read tickets, reserved IDs or trigger a new subscription.
const warmTTL=60000, firstTTL=300000;
const hybridFields='seq,run_id,step,id,event_id,http,created_ms,delivered_ms,first_read_ms,reply_ms,display_ms,wait_ms,wait_calls,closed_ms,answer,reply_id';
const hId=()=>'h31_'+rand(10);
const hLatest='SELECT * FROM hybrid_turn WHERE owner=? ORDER BY seq DESC LIMIT 1';
function hDeadline(t){
  if(t.closed_ms)return t.closed_ms;
  if(t.reply_ms)return t.reply_ms+warmTTL;
  return t.created_ms+(t.step===1?firstTTL:warmTTL);
}
function hDone(t){return !!(t.step===3&&t.display_ms)}
function hEnded(t,now){
  return !!t.closed_ms||hDone(t)||hDeadline(t)<=now||(t.step===1&&t.http!==null&&!accepted(t));
}
async function hybridState(env,owner,mcp=false){
  const db=env.DB,sub=await first(db,currentSession,owner,Date.now());
  const rows=(await stmt(db,'SELECT '+hybridFields+',sid,'+(mcp?'witness_hash':'question')+
    ' FROM hybrid_turn WHERE owner=? AND run_id=(SELECT run_id FROM hybrid_turn WHERE owner=? ORDER BY seq DESC LIMIT 1) ORDER BY step',owner,owner).all()).results;
  const now=Date.now(),tail=rows.at(-1),active=!!sub&&!env.LOCAL_PREVIEW;
  const ended=!tail||hEnded(tail,now)||tail.sid!==sub?.sid;
  const series=sub?seriesTag(sub.sid):null;
  for(const t of rows){
    t.series=seriesTag(t.sid);delete t.sid;
    if(!mcp)t.question=JSON.parse(t.question);
  }
  return {active,series,server_ms:now,ready:active&&ended,preview:!!env.LOCAL_PREVIEW,ended,
    deadline_ms:tail&&!ended?hDeadline(tail):null,run_id:tail?.run_id??null,turns:rows};
}
async function hybridRoute(req,url,env,owner){
  const path=url.pathname,db=env.DB;
  if(req.method==='GET'){
    if(path==='/api/hybrid/state')return json(await hybridState(env,owner));
    if(['/hybrid','/hybrid/','/hybrid.js'].includes(path)){
      const js=path==='/hybrid.js';
      return new Response(deskAssets[js?'hybrid.js':'hybrid.html'],{headers:{...headers,
        'content-type':(js?'application/javascript':'text/html')+'; charset=utf-8',
        'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'"}});
    }
    return json({error:'not_found'},404);
  }
  if(req.method!=='POST')return json({error:'method'},405);
  if(req.headers.get('origin')!==url.origin||req.headers.get('x-d5')!=='1')return json({error:'same_origin_required'},403);
  if(env.LOCAL_PREVIEW)return json({error:'preview'},409);
  const a=await req.json().catch(()=>null);
  if(!record(a))return json({error:'body'},400);
  const sub=await first(db,'SELECT * FROM d5_subscription WHERE owner=? AND expires_ms>?',owner,Date.now());
  if(!sub||a.series!==seriesTag(sub.sid))return json({error:'subscription'},409);
  const prev=await first(db,hLatest,owner),now=Date.now();
  const conflict=()=>json({error:'changed_or_expired'},409);
  if(path==='/api/hybrid/start'){
    if(a.after!==(prev?.seq??0)||(prev?.sid===sub.sid&&!hEnded(prev,now)))return conflict();
    const dest=await openBox(env,sub),runId=rand(12),id=hId(),eid='evt_'+rand(12);
    const claim=await run(db,
      'INSERT OR IGNORE INTO hybrid_turn(owner,sid,run_id,step,id,next_id,event_id,created_ms,question,ticket) '+
      'SELECT owner,sid,?,1,?,?,?,?,?,? FROM d5_subscription WHERE owner=? AND sid=? AND expires_ms>? '+
      'AND (SELECT COALESCE(MAX(seq),0) FROM hybrid_turn WHERE owner=?)=?',
      runId,id,hId(),eid,now,JSON.stringify(puzzle()),rand(16),owner,sub.sid,now,owner,a.after);
    if(claim.meta.changes!==1)return conflict();
    return deliver(db,owner,sub,dest,id,eid,now,'hybrid_turn');
  }
  if(!prev||prev.sid!==sub.sid||a.run_id!==prev.run_id)return conflict();
  if(path==='/api/hybrid/stop'){
    if(hEnded(prev,now))return conflict();
    await run(db,'UPDATE hybrid_turn SET closed_ms=COALESCE(closed_ms,?) WHERE owner=? AND sid=? AND run_id=? AND NOT EXISTS (SELECT 1 FROM hybrid_turn WHERE owner=? AND run_id=? AND step=3 AND display_ms IS NOT NULL)',now,owner,sub.sid,prev.run_id,owner,prev.run_id);
    return json({stopped:true});
  }
  if(a.id!==prev.id||!prev.reply_ms||prev.reply_id!==a.reply_id||prev.closed_ms)return conflict();
  if(path==='/api/hybrid/seen'){
    const result=await run(db,'UPDATE hybrid_turn SET display_ms=COALESCE(display_ms,?) WHERE owner=? AND id=? AND closed_ms IS NULL',now,owner,prev.id);
    return result.meta.changes?json({recorded:true}):conflict();
  }
  if(path!=='/api/hybrid/next')return json({error:'not_found'},404);
  if(prev.step>=3||!prev.next_id||!prev.display_ms||!prev.wait_ms||hEnded(prev,now)||
     (prev.step===1&&!accepted(prev))||now>=hDeadline(prev)-2500)return conflict();
  const added=await run(db,
    'INSERT OR IGNORE INTO hybrid_turn(owner,sid,run_id,step,id,next_id,created_ms,question,ticket) '+
    'SELECT owner,sid,run_id,step+1,next_id,?,?,?,? FROM hybrid_turn WHERE owner=? AND id=? '+
    'AND closed_ms IS NULL AND reply_ms>? AND sid=(SELECT sid FROM d5_subscription WHERE owner=? AND expires_ms>?)',
    prev.step===1?hId():null,now,JSON.stringify(puzzle()),rand(16),owner,prev.id,now-warmTTL+2500,owner,now);
  return added.meta.changes===1?json({request_id:prev.next_id,step:prev.step+1},201):conflict();
}

// Wait inside one tool call, in short bounded slices. No timer survives the call.
async function hybridTool(db,owner,name,a){
  const id=a.request_id;
  requireField(/^h31_[a-f0-9]{20}$/.test(id));
  const current=()=>first(db,'SELECT h.* FROM hybrid_turn h JOIN d5_subscription s ON h.owner=s.owner AND s.sid=h.sid '+
    'WHERE h.owner=? AND h.id=? AND s.expires_ms>? AND h.closed_ms IS NULL',owner,id,Date.now());
  let t=await current();
  if(name==='get_pending_job'){
    requireField(hasKeys(a,['request_id']));
    if(!t){
      const now=Date.now();
      const locked=await run(db,
        'UPDATE hybrid_turn SET wait_ms=COALESCE(wait_ms,?),wait_calls=wait_calls+1 WHERE owner=? AND next_id=? '+
        'AND closed_ms IS NULL AND reply_ms>? AND step<3 AND sid=(SELECT sid FROM d5_subscription WHERE owner=? AND expires_ms>?) '+
        'AND seq=(SELECT MAX(seq) FROM hybrid_turn WHERE owner=?)',now,owner,id,now-warmTTL,owner,now,owner);
      if(locked.meta.changes!==1)return {pending:false};
      const until=now+6000;
      for(let i=0;i<12;i++){
        const row=await first(db,
          'SELECT p.closed_ms,p.reply_ms,p.run_id,p.step,h.id FROM hybrid_turn p JOIN d5_subscription s ON s.owner=p.owner AND s.sid=p.sid '+
          'LEFT JOIN hybrid_turn h ON h.id=p.next_id AND h.owner=p.owner WHERE p.owner=? AND p.next_id=? AND s.expires_ms>?',
          owner,id,Date.now());
        if(!row||row.closed_ms)return {pending:false};
        const left=row.reply_ms+warmTTL-Date.now();
        if(left<=0)return {pending:false,expired:true};
        if(row.id){t=await current();break}
        if(i===11||Date.now()>=until||left<300)return {pending:false,waiting:left>=300,remaining_ms:left,run_id:row.run_id,step:row.step+1};
        await new Promise(resolve=>setTimeout(resolve,Math.min(550,left)));
      }
    }
    if(!t||t.reply_ms||hEnded(t,Date.now()))return {pending:false};
    const read=await run(db,'UPDATE hybrid_turn SET first_read_ms=COALESCE(first_read_ms,?) WHERE owner=? AND id=? AND reply_ms IS NULL AND closed_ms IS NULL',Date.now(),owner,id);
    if(read.meta.changes!==1)return {pending:false};
    return {pending:true,hybrid:true,kind:'quiz',series:seriesTag(t.sid),run_id:t.run_id,step:t.step,request_id:id,
      event_id:t.event_id,question:JSON.parse(t.question),ticket:t.ticket};
  }
  requireField(name==='submit_result'&&hasKeys(a,['request_id','ticket','answer','passphrase','reply_id'])&&t&&t.first_read_ms&&
    a.ticket===t.ticket&&JSON.parse(t.question).words.includes(a.answer)&&typeof a.passphrase==='string'&&/^[^\p{C}]{4,64}$/u.test(a.passphrase)&&
    typeof a.reply_id==='string'&&/^[a-f0-9]{12}$/.test(a.reply_id));
  if(t.reply_ms){
    requireField(t.reply_id===a.reply_id&&t.answer===a.answer&&t.witness_hash===await digest(a.passphrase));
    return {saved:true,duplicate:true,request_id:id,reply_id:a.reply_id};
  }
  requireField(!hEnded(t,Date.now()));
  const hash=await digest(a.passphrase),time=Date.now();
  const saved=await run(db,'UPDATE OR IGNORE hybrid_turn SET reply_ms=?,reply_id=?,answer=?,witness_hash=? '+
    'WHERE owner=? AND id=? AND reply_ms IS NULL AND closed_ms IS NULL AND sid=(SELECT sid FROM d5_subscription WHERE owner=? AND expires_ms>?)',
    time,a.reply_id,a.answer,hash,owner,id,owner,time);
  requireField(saved.meta.changes===1);
  return {saved:true,hybrid:true,request_id:id,reply_id:a.reply_id,run_id:t.run_id,step:t.step,next_request_id:t.next_id,
    wait_until_ms:t.next_id?time+warmTTL:null};
}

// Phase 3.2. Only desktop text messages use the short-lived continuation.
// The next ID is kept server-side until a real question has been submitted.
const deskPrefix='d32_';
const deskRequest=()=>deskPrefix+rand(10);
const isDesk=id=>typeof id==='string'&&/^d32_[0-9a-f]{20}$/.test(id);
const deskWindow=60000,deskFreshness=8500;
const warmRoute=(prev,now)=>!!(prev&&prev.next_id&&prev.reply_ms&&prev.step<3&&
  prev.last_ms>now-deskFreshness&&prev.reply_ms+deskWindow>now+3000);
async function reserveChat(db,j,time){
  const next=j.step<3?deskRequest():null;
  if(next)await run(db,'INSERT INTO desk_wait(parent,next_id) VALUES (?,?)',j.id,next);
  return {desktop:true,step:j.step,run_id:j.run_id,next_request_id:next,wait_until_ms:next?time+deskWindow:null};
}
async function deskWait(db,owner,id){
  const now=Date.now();
  // Only the current user's latest answer in the current subscription can be extended.
  const claim=await run(db,'UPDATE desk_wait SET wait_ms=COALESCE(wait_ms,?),last_ms=?,calls=calls+1 '+
    'WHERE next_id=? AND calls<10 AND parent=(SELECT id FROM d5_turn WHERE owner=? ORDER BY seq DESC LIMIT 1) '+
    'AND EXISTS (SELECT 1 FROM d5_turn t JOIN d5_subscription s ON s.owner=t.owner AND s.sid=t.sid '+
    'WHERE t.id=desk_wait.parent AND t.owner=? AND s.expires_ms>? AND t.reply_ms>? AND t.step<3)',
    now,now,id,owner,owner,now,now-deskWindow);
  if(!claim.meta.changes)return null;
  // Faster pickup in the first two seconds. Keep the 6s call and 60s lease limits.
  for(let i=0;i<=16;i++){
    const t=await first(db,'SELECT t.id,t.run_id,t.step,t.reply_ms,t.sid,w.parent,w.calls FROM desk_wait w JOIN d5_turn t ON t.owner=? '+
      'JOIN d5_subscription s ON s.owner=t.owner AND s.sid=t.sid WHERE w.next_id=? AND s.expires_ms>? ORDER BY t.seq DESC LIMIT 1',
      owner,id,Date.now());
    if(!t||t.id===id||t.id!==t.parent)return null;
    const remaining_ms=t.reply_ms+deskWindow-Date.now();
    if(remaining_ms<=100)return {pending:false};
    if(i===16||Date.now()-now>=6000)return {pending:false,waiting:t.calls<10,remaining_ms,
      request_id:id,wait_until_ms:t.reply_ms+deskWindow,desktop:true,series:seriesTag(t.sid),run_id:t.run_id,step:t.step+1};
    await new Promise(resolve=>setTimeout(resolve,Math.min(i<8?250:500,remaining_ms,Math.max(0,6000-(Date.now()-now)))));
  }
}
// A short acknowledgement window covers an interrupted receiver. The conditional
// UPDATE and the receiver's conditional first read compete for the very same row.
// A claimed question can never emit a fallback event.
async function confirmChat(db,owner,sub,dest,id,created,seq){
  for(let i=0;i<10;i++){
    await new Promise(resolve=>setTimeout(resolve,200));
    const t=await first(db,'SELECT first_read_ms FROM d5_turn WHERE owner=? AND id=?',owner,id);
    if(t?.first_read_ms)return json({request_id:id,continued:true},201);
  }
  const fresh=deskRequest(),eid='evt_'+rand(12);
  const promoted=await run(db,'UPDATE d5_turn SET id=?,event_id=?,run_id=?,step=1 WHERE owner=? AND seq=? AND id=? '+
    'AND first_read_ms IS NULL AND reply_ms IS NULL AND sid=(SELECT sid FROM d5_subscription WHERE owner=? AND expires_ms>?)',
    fresh,eid,rand(12),owner,seq,id,owner,Date.now());
  if(promoted.meta.changes)return deliver(db,owner,sub,dest,fresh,eid,created,'d5_turn');
  const read=await first(db,'SELECT first_read_ms FROM d5_turn WHERE owner=? AND id=?',owner,id);
  return read?.first_read_ms?json({request_id:id,continued:true},201):json({error:'subscription_changed'},409);
}

// Phase 4. A file permission is scoped to one desktop request. It is never
// inferred from the text of a question, previous replies or a note's contents.
const rootLabels={home:'マイファイル',projects:'プロジェクト',notes:'メモ',docs:'資料'};
function safeTitle(title,parent){
  return plain(title,96)&&title===title.trim()&&!/[\x00-\x1f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(title)&&
    !/^\.+$/.test(title)&&!(parent==='home'&&['プロジェクト','メモ','資料','はじめに.md','夕凪.svg','通信レポート.txt'].includes(title));
}
// Phase 7. A text search never creates a job. Only matching excerpts go to the browser.
async function searchNotes(db,owner,v){
  if(!hasKeys(v,['folder','query'])||typeof v.query!=='string'||v.query.length>120||
     !v.query.isWellFormed()||v.query.includes('\0')||
     !(v.folder==='all'||roots.includes(v.folder)||deskId(v.folder)))return json({error:'invalid'},400);
  const q=v.query.trim(),scope=v.folder;
  let filter='',args=[];
  if(scope!=='all'){
    filter=' AND parent=?';args=[scope];
    if(['projects','notes','docs'].includes(scope)){
      filter=" AND (parent=? OR parent IN (SELECT id FROM desk_item WHERE owner=? AND kind='folder' AND trash=0 AND parent=?))";
      args.push(owner,scope);
    }
  }
  const columns=deskCols+',NULL AS excerpt';
  const base=" FROM desk_item WHERE owner=? AND kind='note' AND trash=0"+filter;
  const sql=q?
    'WITH candidates AS (SELECT '+deskCols+',body,instr(lower(body),lower(?)) AS pos'+base+') '+
    'SELECT id,kind,parent,title,star,trash,rev,updated,bytes,CASE WHEN pos>0 THEN substr(body,max(1,pos-24),length(?)+60) END AS excerpt '+
    'FROM candidates WHERE pos>0 OR instr(lower(title),lower(?))>0':
    'SELECT '+columns+base;
  const bind=q?[q,owner,...args,q,q]:[owner,...args];
  const rows=await stmt(db,sql+' ORDER BY updated DESC,id LIMIT 500',...bind).all();
  return json({items:rows.results});
}

// One query per stage. A missing, moved, deleted or edited note invalidates the
// entire set. Only the job read may materialize bodies, in the selected order.
async function multiSources(db,owner,refs,read){
  const args=JSON.stringify(refs.map(({id,rev})=>({id,rev})));
  const columns=read?',n.body':',p.title AS folder_title,p.parent AS folder_root';
  const folders=read?'':"LEFT JOIN desk_item p ON p.owner=n.owner AND p.id=n.parent AND p.kind='folder' ";
  const rows=(await stmt(db,"SELECT n.id,n.rev,n.title,n.parent,length(CAST(n.body AS BLOB)) AS bytes"+columns+
    " FROM json_each(?) ref JOIN desk_item n ON n.owner=? AND n.id=json_extract(ref.value,'$.id') "+folders+
    "WHERE n.kind='note' AND n.trash=0 AND n.rev=json_extract(ref.value,'$.rev') ORDER BY ref.key",args,owner).all()).results;
  if(rows.length!==refs.length||rows.some((row,i)=>row.id!==refs[i].id||row.rev!==refs[i].rev))return null;
  if(rows.reduce((total,n)=>total+n.bytes,0)>65536){
    if(read)return null;
    throw new Fault(-32602,'Notes too large','multi_size');
  }
  return rows;
}
// Positions in a saved note are UTF-16 offsets. Never cut a surrogate pair or CRLF.
function validRange(body,start,end){
  const boundary=i=>!(body[i-1]==='\r'&&body[i]==='\n');
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end>start&&end<=body.length&&
    boundary(start)&&boundary(end)&&body.slice(start,end).isWellFormed()&&!!body.slice(start,end).trim();
}
async function filePermission(db,owner,v){
  if(!record(v))return null;
  if(v.mode==='multi'){
    const refs=v.sources;
    if(!hasKeys(v,['mode','action','sources'])||!['compare','summary','merge'].includes(v.action)||
       !Array.isArray(refs)||refs.length<2||refs.length>20||
       !refs.every(s=>hasKeys(s,['id','rev'])&&deskId(s.id)&&Number.isSafeInteger(s.rev)&&s.rev>0)||
       new Set(refs.map(s=>s.id)).size!==refs.length)return null;
    const sources=await multiSources(db,owner,refs,false);
    if(!sources)return null;
    // Store the original path for the browser even if a folder is renamed later.
    return {mode:'multi',action:v.action,sources:sources.map(({id,rev,parent,title,folder_root,folder_title})=>({
      id,rev,parent,title,folder_name:rootLabels[parent]||[rootLabels[folder_root],folder_title].filter(Boolean).join(' / ')
    }))};
  }
  const partial=v.mode==='edit'&&hasKeys(v,['mode','id','rev','start','end']);
  if(['read','edit'].includes(v.mode)&&(partial||hasKeys(v,['mode','id','rev']))&&deskId(v.id)&&Number.isSafeInteger(v.rev)){
    const note=await first(db,"SELECT id,rev,title,body FROM desk_item WHERE owner=? AND id=? AND rev=? AND kind='note' AND trash=0",owner,v.id,v.rev);
    if(!note)return null;
    if(partial&&!validRange(note.body,v.start,v.end))return null;
    if(v.mode==='edit'&&(partial?v.end-v.start:note.body.length)>6000)throw new Fault(-32602,'Note too long','edit_size');
    return {mode:v.mode,id:note.id,rev:note.rev,title:note.title,...(partial?{scope:'selection',start:v.start,end:v.end}:{})};
  }
  if(v.mode!=='create'||!hasKeys(v,['mode','parent','rev','folder','count'])||
     !Number.isInteger(v.count)||v.count<0||v.count>5||(!v.count&&!v.folder)||
     typeof v.folder!=='string'||(v.folder&&(!roots.includes(v.parent)||!safeTitle(v.folder,v.parent))))return null;
  if(roots.includes(v.parent)&&v.rev===0)return {...v,destination:rootLabels[v.parent]};
  if(!deskId(v.parent)||!Number.isSafeInteger(v.rev))return null;
  const dest=await first(db,"SELECT title FROM desk_item WHERE owner=? AND id=? AND rev=? AND kind='folder' AND trash=0",owner,v.parent,v.rev);
  return dest?{...v,destination:dest.title}:null;
}
async function jobQuestion(db,owner,j){
  const q=JSON.parse(j.question),f=q.file;
  if(!isDesk(j.id)||!f)return q;
  if(f.mode==='multi'){
    const rows=await multiSources(db,owner,f.sources,true);
    q.file=rows?{mode:'multi',action:f.action,sources:rows.map((n,i)=>({number:i+1,title:n.title,body:n.body}))}:{mode:'unavailable'};
  }else if(f.mode==='read'||f.mode==='edit'){
    const note=await first(db,"SELECT body FROM desk_item WHERE owner=? AND id=? AND rev=? AND kind='note' AND trash=0",owner,f.id,f.rev);
    if(!note)q.file={mode:'unavailable'};
    else if(f.scope==='selection')q.file={mode:'edit',scope:'selection',title:f.title,body:note.body.slice(f.start,f.end)};
    else q.file={mode:f.mode,title:f.title,body:note.body};
  }else q.file={mode:'create',destination:f.destination,folder:f.folder,count:f.count};
  return q;
}
function filePlan(f,answer){
  let plan;
  try{plan=JSON.parse(answer)}catch{return null}
  if(record(plan)&&hasKeys(plan,['error'])&&plain(plan.error,300))return {error:plan.error};
  if(!record(plan)||!hasKeys(plan,['notes'])||!Array.isArray(plan.notes)||plan.notes.length!==f.count)return null;
  const items=[],parent=f.folder?rand(12):f.parent;
  if(f.folder)items.push({id:parent,kind:'folder',parent:f.parent,title:f.folder,body:''});
  for(const n of plan.notes){
    if(!record(n)||!hasKeys(n,['title','body'])||!safeTitle(n.title,parent)||!plain(n.body,6000))return null;
    items.push({id:rand(12),kind:'note',parent,title:n.title,body:n.body});
  }
  return {items,parent};
}
// D1 batch is transactional. A failed INSERT cancels the answer too. The IDs
// are generated here and bind this insert to the winning response only.
async function createFromReply(db,owner,j,a,witness,time,f){
  const plan=filePlan(f,a.answer);
  if(plan?.error)return {error:'作成を見送りました。'+plan.error};
  if(!plan)return {error:'作成形式または件数が指定と異なるため、何も作成しませんでした。'};
  const {items,parent}=plan;
  const receipt=JSON.stringify({parent,items:items.map(({id,kind,title})=>({id,kind,title}))});
  const summary=[f.folder?'フォルダ「'+f.folder+'」':'',f.count?'メモ'+f.count+'件':''].filter(Boolean).join('と')+'を作成しました。';
  const guard=deskId(f.parent)?" AND EXISTS (SELECT 1 FROM desk_item WHERE owner=? AND id=? AND kind='folder' AND rev=? AND trash=0)":'';
  const update=stmt(db,'UPDATE d5_turn SET reply_ms=?,answer=?,passphrase=?,reply_id=?,file_result=? '+
    'WHERE owner=? AND id=? AND reply_ms IS NULL AND first_read_ms IS NOT NULL '+
    'AND sid=(SELECT sid FROM d5_subscription WHERE owner=? AND expires_ms>?) '+
    'AND (SELECT COUNT(*) FROM desk_item WHERE owner=?)+?<=500'+guard,
    time,summary,witness,a.reply_id,receipt,owner,j.id,owner,time,owner,items.length,...(guard?[owner,f.parent,f.rev]:[]));
  const insert=stmt(db,"INSERT INTO desk_item(owner,id,kind,parent,title,body,star,trash,rev,updated) "+
    "SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.kind'),json_extract(value,'$.parent'),"+
    "json_extract(value,'$.title'),json_extract(value,'$.body'),0,0,1,? FROM json_each(?) "+
    "WHERE EXISTS (SELECT 1 FROM d5_turn WHERE owner=? AND id=? AND file_result=? AND reply_id=?)",
    owner,time,JSON.stringify(items),owner,j.id,receipt,a.reply_id);
  try{
    const [saved,created]=await db.batch([update,insert]);
    if(saved.meta.changes===1&&created.meta.changes===items.length)return {created:items.length};
    return {error:'保存先の変更、購読期限、または500件の上限により作成できませんでした。'};
  }catch(e){
    if(!/UNIQUE constraint failed.*desk_item/i.test(String(e)))throw e;
    return {error:'同じ名前の項目があります。何も作成していません。名前を変更してもう一度依頼してください。'};
  }
}

// Phase 5. The MCP response can only propose a replacement. The original and
// proposed texts stay out of chat, webhook payloads and the MCP status response.
async function proposeRevision(db,owner,j,a,witness,time,f){
  let plan;
  try{plan=JSON.parse(a.answer)}catch{}
  if(hasKeys(plan,['error'])&&plain(plan.error,300))return {error:'修正案を見送りました。'+plan.error};
  if(!hasKeys(plan,['body'])||!plain(plan.body,6000)||!plan.body.isWellFormed())
    return {error:'修正案を作成できませんでした。依頼内容とメモの版、本文の長さを確認してください。'};
  // Compose against the same immutable version that the owner selected.
  // The subsequent batch also checks that version to guard concurrent edits.
  const partial=f.scope==='selection';
  if(partial){
    const note=await first(db,"SELECT body FROM desk_item WHERE owner=? AND id=? AND rev=? AND kind='note' AND trash=0",owner,f.id,f.rev);
    if(!note||!validRange(note.body,f.start,f.end))return {error:'メモが更新されました。最新の本文で範囲を選び直してください。'};
    plan.body=note.body.slice(0,f.start)+plan.body+note.body.slice(f.end);
    if(enc(plan.body).length>65536)return {error:'修正後のメモが64 KiBを超えるため、修正案を保存できませんでした。'};
  }
  const message=partial?'選択範囲の修正案ができました。変更点を確認してください。':'修正案ができました。原文と見比べてから保存方法を選んでください。';
  const save=stmt(db,'UPDATE d5_turn SET reply_ms=?,answer=?,passphrase=?,reply_id=? '+
    'WHERE owner=? AND id=? AND reply_ms IS NULL AND first_read_ms IS NOT NULL '+
    'AND sid=(SELECT sid FROM d5_subscription WHERE owner=? AND expires_ms>?) '+
    "AND EXISTS (SELECT 1 FROM desk_item WHERE owner=? AND id=? AND kind='note' AND trash=0 AND rev=? AND body<>?)",
    time,message,witness,a.reply_id,owner,j.id,owner,time,owner,f.id,f.rev,plan.body);
  const snapshot=stmt(db,'INSERT INTO desk_revision(request_id,owner,note_id,title,base_rev,before_body,after_body,created_ms) '+
    'SELECT t.id,n.owner,n.id,n.title,n.rev,n.body,?,? FROM desk_item n JOIN d5_turn t ON n.owner=t.owner '+
    "WHERE n.owner=? AND n.id=? AND n.rev=? AND n.kind='note' AND n.trash=0 "+
    'AND t.id=? AND t.reply_id=? AND t.reply_ms=? AND t.answer=? ON CONFLICT(request_id) DO NOTHING',
    plan.body,time,owner,f.id,f.rev,j.id,a.reply_id,time,message);
  const [saved,added]=await db.batch([save,snapshot]);
  if(saved.meta.changes===1&&added.meta.changes===1)return {proposed:true};
  const current=await first(db,"SELECT body FROM desk_item WHERE owner=? AND id=? AND rev=? AND trash=0 AND kind='note'",owner,f.id,f.rev);
  return {error:current?.body===plan.body?'原文と同じ内容のため、修正はありません。':'元の版または接続状態が変わりました。最新のメモを選び直してください。'};
}
async function revisionView(db,owner,url){
  const key=url.searchParams;
  const join=" FROM desk_revision r JOIN desk_item n ON n.owner=r.owner AND n.id=r.note_id AND n.trash=0 AND n.kind='note' "+
    "JOIN d5_turn t ON t.owner=r.owner AND t.id=r.request_id WHERE r.owner=? ";
  const columns='SELECT r.request_id,r.base_rev,r.created_ms,r.applied_ms,r.restored_ms,'+
    "json_extract(t.question,'$.file.start') AS selection_start,json_extract(t.question,'$.file.end') AS selection_end";
  if(url.pathname==='/api/desk/revisions'){
    const id=key.get('note');
    if(!deskId(id))return json({error:'invalid'},400);
    const entries=await stmt(db,columns+join+'AND r.note_id=? ORDER BY r.created_ms DESC LIMIT 30',owner,id).all();
    return json({entries:entries.results});
  }
  const id=key.get('id');
  const r=isDesk(id)&&await first(db,columns+',r.note_id,r.title,r.before_body,r.after_body,n.rev,n.parent,n.title AS current_title'+join+'AND r.request_id=?',owner,id);
  return r?json(r):json({error:'not_found'},404);
}

// Only the signed-in browser may approve. Neither the note ID nor its contents
// can be supplied at approval time. The batch binds the write to its winning claim.
async function commitRevision(db,owner,v){
  if(!hasKeys(v,['id','action'])||!isDesk(v.id)||!['apply','restore'].includes(v.action))return json({error:'invalid'},400);
  const revert=v.action==='restore',time=Date.now(),token=rand(16);
  const from=revert?'after_body':'before_body',to=revert?'before_body':'after_body';
  const expected=revert?'base_rev+1':'base_rev';
  const claim=stmt(db,'UPDATE desk_revision SET '+(revert?'restored_ms':'applied_ms')+'=?,action_token=? '+
    'WHERE owner=? AND request_id=? AND restored_ms IS NULL AND applied_ms IS '+(revert?'NOT NULL':'NULL')+
    " AND EXISTS (SELECT 1 FROM desk_item n WHERE n.owner=desk_revision.owner AND n.id=note_id AND n.trash=0 AND n.kind='note' "+
    'AND n.rev='+expected+' AND n.body='+from+')',time,token,owner,v.id);
  const write=stmt(db,'UPDATE desk_item SET body=r.'+to+',rev=rev+1,updated=? FROM desk_revision r '+
    'WHERE r.owner=? AND r.request_id=? AND r.action_token=? AND desk_item.owner=r.owner AND desk_item.id=r.note_id '+
    "AND desk_item.trash=0 AND desk_item.kind='note' AND desk_item.rev=r."+expected+' AND desk_item.body=r.'+from,
    time,owner,v.id,token);
  const [claimed,written]=await db.batch([claim,write]);
  if(claimed.meta.changes!==1||written.meta.changes!==1)return json({error:'stale'},409);
  return json({ok:true,action:v.action,updated:time});
}
