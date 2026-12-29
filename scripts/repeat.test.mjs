import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import vm from 'node:vm';
import worker from '../worker/index.js';
import {localEnv} from './local-db.mjs';
const origin='https://test.invalid';
const nonce=()=>randomBytes(12).toString('hex');
const fixture=async()=>{
  const env=localEnv();delete env.LOCAL_PREVIEW;
  const key=randomBytes(32),payloads=[],checks=[];
  const url='https://connectors.api.openai.com/local-test/'+nonce();
  const params={name:'job.created',delivery:{mode:'webhook',url,secret:'whsec_'+key.toString('base64')},arguments:{}};
  let code=200;
  globalThis.fetch=async(u,init)=>{
    const h=init.headers, data=JSON.parse(init.body);
    const sig=createHmac('sha256',key).update(h['webhook-id']+'.'+h['webhook-timestamp']+'.'+init.body).digest('base64');
    assert.equal(h['webhook-signature'],'v1,'+sig);
    assert.equal(u,params.delivery.url);assert.equal(init.redirect,'error');
    if(data.type==='verification'){
      checks.push(h['X-MCP-Subscription-Id']);
      return Response.json({challenge:data.challenge});
    }
    const s=await env.DB.prepare('SELECT id FROM d5_turn WHERE event_id=?').bind(data.eventId).first();
    if(s)assert.equal(s.id,data.data.request_id);
    assert.deepEqual(Object.keys(data.data),['request_id']);
    assert.equal(data.eventId,h['webhook-id']);
    payloads.push([data,h['X-MCP-Subscription-Id']]);
    return new Response(null,{status:code});
  };
  const send=(path,body,user='u')=>worker.fetch(new Request(origin+path,{
    method:body?'POST':'GET',headers:{'content-type':'application/json','oai-authenticated-user-id':user,origin,'x-d5':'1'},
    body:body?JSON.stringify(body):undefined}),env,{});
  const rpc=async(method,params={},user)=> (await (await send('/mcp',{id:nonce(),jsonrpc:'2.0',method,params},user)).json()).result;
  const tool=async(name,args={},user)=>rpc('tools/call',{name,arguments:args},user);
  const status=async(user)=>(await send('/api/repeat',undefined,user)).json();
  const sub=async(p=params)=>rpc('events/subscribe',p);
  const drop=async()=>rpc('events/unsubscribe',params);
  const post=async(a={},user='u')=>{
    const s=await status(user);
    return send('/api/repeat',{series:s.series,seq:s.next_seq,kind:'quiz',run_id:nonce(),step:1,...a},user);
  };
  const get=async id=>(await tool('get_pending_job',id?{request_id:id}:{})).structuredContent;
  // Use one supplied candidate to test routing only; no AI outcome is simulated here.
  const reply=(j,answer=j.question.words?.[0]??'test plain reply')=>({request_id:j.request_id,ticket:j.ticket,answer,passphrase:'local-only',reply_id:nonce()});
  const save=async a=>tool('submit_result',a);
  const seen=async a=>send('/api/seen',{id:a.request_id,reply_id:a.reply_id});
  await rpc('events/list');await sub();
  return {status,post,rpc,get,tool,send,save,seen,reply,params,sub,drop,payloads,checks,env,setCode:c=>code=c};
};

test('one verified subscription, 3 sequential rounds plus 97 more without subscribing again',async()=>{
  const f=await fixture();
  const group=nonce();const ids=new Set(),eids=new Set(),replies=new Set();
  for(let n=1;n<=100;n++){
    const a=n<=3?{run_id:group,step:n}:n%2?{}:{kind:'text',text:'テスト '+n};
    const res=await f.post(a);assert.equal(res.status,201);
    const r=await res.json();assert.equal(r.http,200);
    ids.add(r.request_id);eids.add(r.event_id);
    const j=await f.get(r.request_id);assert.equal(j.event_id,r.event_id);assert.equal(j.seq,n);
    const response=f.reply(j);replies.add(response.reply_id);assert.ok((await f.save(response)).structuredContent.saved);
    assert.equal((await f.seen(response)).status,200);
    const s=await f.status();assert.ok(s.ready&&s.active);assert.equal(s.summary.displayed,n);assert.equal(s.turns[0].subscription_no,1);
    assert.equal(s.turns[0].reply_id,response.reply_id);
    assert.ok(s.turns[0].display_ms>=s.turns[0].reply_ms);
    assert.ok(s.turns[0].reply_ms>=s.turns[0].first_read_ms);
    assert.equal(f.payloads[n-1][1],f.checks[0]);
  }
  assert.deepEqual([ids.size,eids.size,replies.size,f.payloads.length,f.checks.length],[100,100,100,100,1]);
  assert.equal((await f.status()).turns.length,12);
  const output=(await f.tool('d5_status')).structuredContent;
  assert.equal(output.repeat.summary.displayed,100);
  assert.equal(output.hits.find(e=>e.action==='events/subscribe'&&e.status==='ok').hits,1);
  assert.ok(!JSON.stringify(output).includes('local-only'));
  assert.equal(output.repeat.turns[0].ticket,undefined);
});
test('previous single-shot record stays intact after changing subscription and opening new channel',async()=>{
  const f=await fixture();assert.equal((await f.send('/api/start',{})).status,201);
  const j=await f.get();const r=f.reply(j);
  assert.equal((await f.save(r)).isError,false);
  await f.send('/api/display',{id:j.request_id,reply_id:r.reply_id});
  const old=(await f.tool('d5_status')).structuredContent.trial;
  await f.drop();f.params.delivery.url+='b';assert.ok(await f.sub());
  assert.equal((await f.post()).status,201);const next=await f.get();assert.notEqual(next.request_id,j.request_id);
  const a=f.reply(next);assert.equal((await f.save(a)).isError,false);await f.seen(a);
  const status=(await f.tool('d5_status')).structuredContent;
  assert.deepEqual(status.trial,old);assert.equal(status.repeat.summary.displayed,1);assert.equal(f.checks.length,2);
});
test('parallel tabs, duplicate and out-of-order clicks, pending gate and matching display',async()=>{
  const f=await fixture();const run_id=nonce();
  const all=await Promise.all(Array.from({length:12},()=>f.post({run_id,seq:1})));
  assert.equal(all.filter(a=>a.status===201).length,1);assert.equal(f.payloads.length,1);
  assert.equal((await f.post({run_id,step:2})).status,409);
  const j=await f.get(),a=f.reply(j);
  assert.equal((await f.save(a)).isError,false);
  assert.equal((await f.seen({...a,reply_id:'aaaaaaaa'})).status,409);
  assert.equal((await f.post({run_id,step:2})).status,409);
  await f.seen(a);
  assert.equal((await f.post({run_id,step:3})).status,409);
  assert.equal((await f.post({run_id,step:1})).status,409);
  assert.equal((await f.post({run_id,step:2})).status,201);
  assert.equal((await f.get(j.request_id)).pending,false);
  assert.equal((await f.save(a)).isError,false);
  assert.equal((await f.save({...a,reply_id:nonce()})).isError,true);
  const j2=await f.get();const b=f.reply(j2);
  assert.equal((await f.save({...b,ticket:a.ticket})).isError,true);
  assert.equal((await f.save({...b,reply_id:a.reply_id})).isError,true);
  assert.equal((await f.save(b)).isError,false);
  assert.equal(f.payloads.length,2);
});
test('text bounds, owner identity, serialization and expiry',async()=>{
  const f=await fixture();
  for(const text of ['','   ','x'.repeat(501)])assert.equal((await f.post({kind:'text',text})).status,400);
  assert.equal((await f.post({series:'wrong'})).status,409);
  assert.equal((await f.post({},'other')).status,409);
  assert.equal((await f.post({kind:'text',text:'hi\nこんにちは'})).status,201);
  const j=await f.get();assert.equal(j.question.text,'hi\nこんにちは');
  assert.equal((await f.status('other')).turns.length,0);
  assert.equal((await f.tool('get_pending_job',{request_id:j.request_id},'other')).structuredContent.pending,false);
  assert.equal((await f.save(f.reply(j,'a'.repeat(2001)))).isError,true);
  assert.equal((await f.save(f.reply(j,'二行で\n回答'))).isError,false);
  await f.env.DB.prepare('UPDATE d5_subscription SET expires_ms=1').run();
  assert.equal((await f.post()).status,409);
});
test('same subscription refresh, unsuccessful delivery, 410 and stop with no implicit retries',async()=>{
  const f=await fixture(),pre=await f.status();
  await f.sub();const refreshed=await f.status();
  assert.equal(refreshed.series,pre.series);assert.equal(refreshed.subscription_count,2);assert.equal(f.checks.length,1);
  f.setCode(503);await f.post();assert.equal((await f.get()).pending,false);
  f.setCode(410);await f.post();
  assert.equal((await f.status()).active,false);assert.equal(f.payloads.length,2);
  await f.drop();assert.equal((await f.post()).status,409);assert.equal(f.payloads.length,2);
});
test('repeat view script parses and a preview cannot send events',async()=>{
  const f=await fixture();f.env.LOCAL_PREVIEW=true;
  assert.equal((await f.send('/repeat')).status,200);
  new vm.Script(await (await f.send('/repeat.js')).text());
  assert.equal((await f.status()).ready,false);assert.equal((await f.post()).status,409);
  assert.equal(f.payloads.length,0);
});
test('text questions can refer to the last three answers, without crossing into another subscription',async()=>{
  const f=await fixture();
  for(let n=1;n<=5;n++){
    assert.equal((await f.post({kind:'text',text:'質問'+n})).status,201);
    const j=await f.get();assert.equal(j.history.length,Math.min(3,n-1));
    if(n>1)assert.deepEqual(j.history.at(-1),{question:'質問'+(n-1),answer:'回答'+(n-1)});
    const a=f.reply(j,'回答'+n);
    assert.ok((await f.save(a)).structuredContent.saved);
    await f.seen(a);
    const t=(await f.tool('d5_status')).structuredContent.repeat.turns[0];
    assert.equal(t.passphrase,undefined);assert.match(t.witness_hash,/^[0-9a-f]{64}$/)
  }
  await f.drop();f.params.delivery.url+='other';await f.sub();
  assert.equal((await f.post({kind:'text',text:'新しい購読'})).status,201);
  assert.deepEqual((await f.get()).history,[]);
});

test('desktop shows D5 text and accurate display receipt without exposing quiz, authorization or witness',async()=>{
 const f=await fixture();
 const chat=async(user)=>(await f.send('/api/desk/chat',null,user)).json();
 const record=async(params)=>{
   const r=await (await f.post(params)).json(),j=await f.get(r.request_id),a=f.reply(j);
   await f.save(a);return a;
 };
 const q=await record({});await f.seen(q);
 const a=await record({kind:'text',text:'<b>手順</b>'});
 const s=await chat();assert.equal(s.turns.length,1);assert.equal(s.summary.displayed,1);
 assert.equal(s.turns[0].question,'<b>手順</b>');assert.equal(s.turns[0].answer,a.answer);
 for(const token of [a.ticket,a.passphrase,q.request_id,'passphrase','ticket'])assert.equal(JSON.stringify(s).includes(token),false);
 assert.equal((await chat('different')).turns.length,0);
 await f.seen(a);const after=await chat();
 assert.equal(after.summary.displayed,2);assert.ok(after.turns[0].display_ms);
 assert.equal(f.checks.length,1);assert.equal(f.payloads.length,2);assert.ok(after.ready);
});

const hState=async(f,user)=>(await f.send('/api/hybrid/state',undefined,user)).json();
const hReply=(f,j)=>({...f.reply(j),reply_id:nonce().slice(0,12)});
const hReceipt=(j,a)=>({series:j.series,run_id:j.run_id,id:j.request_id,reply_id:a.reply_id});
async function hStart(f){
  const {series}=await hState(f);
  return (await f.send('/api/hybrid/start',{series,after:0})).json();
}
test('hybrid races, one delivery, two live waits, three distinct receipts, repeat isolated',async()=>{
  const f=await fixture(),{series}=await hState(f);
  const starts=await Promise.all(Array.from({length:8},()=>f.send('/api/hybrid/start',{series,after:0})));
  assert.equal(starts.filter(r=>r.status===201).length,1);
  const r=await starts.find(r=>r.status===201).json();
  let j=await f.get(r.request_id);
  assert.equal(j.event_id,f.payloads[0][0].eventId);
  for(let step=1;step<=3;step++){
    assert.ok(j.hybrid&&j.pending);assert.equal(j.series,series);assert.equal(j.step,step);
    const a=hReply(f,j),b=hReceipt(j,a);
    const s=(await f.save(a)).structuredContent;assert.ok(s.saved);
    assert.equal((await f.save(a)).structuredContent.duplicate,true);
    assert.equal((await f.get(j.request_id)).pending,false);
    assert.equal((await f.send('/api/hybrid/next',b)).status,409);
    assert.equal((await f.send('/api/hybrid/seen',b)).status,200);
    if(step===3){assert.equal(s.next_request_id,null);break}
    assert.ok(!(JSON.stringify(await hState(f))).includes(s.next_request_id));
    assert.equal((await f.send('/api/hybrid/next',b)).status,409);
    const waiting=f.get(s.next_request_id);
    await new Promise(r=>setTimeout(r,50));
    const next=await Promise.all([f.send('/api/hybrid/next',b),f.send('/api/hybrid/next',b)]);
    assert.deepEqual(next.map(r=>r.status).sort(),[201,409]);
    j=await waiting;assert.equal(j.request_id,s.next_request_id);assert.equal(j.event_id,null);
  }
  const h=(await f.tool('d5_status')).structuredContent.hybrid;
  assert.ok(h.ready&&h.active);assert.equal(h.turns.length,3);
  for(const key of ['id','reply_id'])assert.equal(new Set(h.turns.map(t=>t[key])).size,3);
  assert.equal(new Set(h.turns.map(t=>t.witness_hash)).size,1);
  assert.deepEqual(h.turns.map(t=>t.wait_calls),[1,1,0]);
  assert.deepEqual(h.turns.map(t=>t.http),[200,null,null]);
  assert.ok(h.turns.every(t=>t.display_ms>=t.reply_ms&&t.reply_ms>=t.first_read_ms&&t.first_read_ms>=t.created_ms));
  assert.equal(f.payloads.length,1);assert.equal(f.checks.length,1);
  assert.equal((await f.status()).turns.length,0);
});
test('hybrid owner isolation, invalid receipt and local stop during wait',async()=>{
  const f=await fixture(),r=await hStart(f),j=await f.get(r.request_id);
  assert.equal((await hState(f,'another')).turns.length,0);
  assert.equal((await f.tool('get_pending_job',{request_id:r.request_id},'another')).structuredContent.pending,false);
  const a=hReply(f,j),b=hReceipt(j,a);
  assert.ok((await f.save({...a,ticket:nonce()})).isError);
  const s=(await f.save(a)).structuredContent;
  assert.equal((await f.send('/api/hybrid/seen',{...b,reply_id:nonce()})).status,409);
  const waiting=f.get(s.next_request_id);
  await new Promise(r=>setTimeout(r,40));
  assert.ok((await f.send('/api/hybrid/stop',b)).ok);
  assert.equal((await waiting).pending,false);
  assert.equal((await f.send('/api/hybrid/next',b)).status,409);
  assert.ok((await hState(f)).ready);assert.ok((await f.status()).active);
});
test('hybrid timeout cannot produce a new event or reserve another wait',async()=>{
  const f=await fixture(),r=await hStart(f),j=await f.get(r.request_id),a=hReply(f,j);
  const s=(await f.save(a)).structuredContent;
  await f.send('/api/hybrid/seen',hReceipt(j,a));
  await f.env.DB.prepare('UPDATE hybrid_turn SET reply_ms=reply_ms-61000,wait_ms=reply_ms').run();
  assert.ok((await hState(f)).ready);
  assert.deepEqual(await f.get(s.next_request_id),{pending:false});
  assert.equal((await f.send('/api/hybrid/next',hReceipt(j,a))).status,409);
  assert.equal(f.payloads.length,1);
});
test('hybrid failed webhook closes only that round, no replay and safe preview',async()=>{
  const f=await fixture();f.setCode(503);
  const r=await hStart(f);assert.equal(r.http,503);
  assert.equal((await f.get(r.request_id)).pending,false);
  assert.ok((await hState(f)).ready);
  f.env.LOCAL_PREVIEW=true;
  assert.equal((await hState(f)).ready,false);
  assert.equal((await f.send('/api/hybrid/start',{})).status,409);
  assert.equal(f.payloads.length,1);
  assert.ok((await f.send('/hybrid')).ok);
  new vm.Script(await (await f.send('/hybrid.js')).text());
});

const chatView=async f=>(await f.send('/api/desk/chat')).json();
async function chatSend(f,text){
  const s=await chatView(f);
  return f.send('/api/desk/chat',{seq:s.next_seq,series:s.series,text});
}
const chatSave=async(f,j,answer)=> (await f.save({...f.reply(j,answer),reply_id:nonce().slice(0,12)})).structuredContent;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
test('desktop: 3 messages, shared context, one event, then a fresh event for message 4',async()=>{
  const f=await fixture();
  let r=await (await chatSend(f,'最初')).json(),j=await f.get(r.request_id);
  const runId=j.run_id;
  for(let n=1;n<=3;n++){
    assert.ok(j.desktop&&j.pending);assert.equal(j.step,n);assert.equal(j.run_id,runId);
    assert.equal(j.kind,'text');assert.equal(j.request_id,r.request_id);
    assert.equal(j.event_id,n===1?f.payloads[0][0].eventId:null);
    assert.equal(j.history.length,n-1);
    if(n>1)assert.equal(j.history.at(-1).answer,'回答'+(n-1));
    const a={...f.reply(j,'回答'+n),reply_id:nonce().slice(0,12)};
    const s=(await f.save(a)).structuredContent;
    assert.ok(s.saved&&s.desktop);assert.ok((await f.save(a)).structuredContent.duplicate);
    assert.equal((await f.seen(a)).status,200);
    if(n===3){assert.equal(s.next_request_id,null);break}
    const p=f.get(s.next_request_id);await pause(40);
    const view=await chatView(f);assert.ok(view.warm_until_ms>view.server_ms);
    assert.ok(!JSON.stringify(view).includes(s.next_request_id));
    assert.ok(!JSON.stringify(await f.status()).includes('local-only'));
    const responses=await Promise.all([chatSend(f,'続き'+n),chatSend(f,'続き'+n)]);
    assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
    r=await responses.find(r=>r.status===201).json();assert.ok(r.continued);
    assert.equal(r.request_id,s.next_request_id);j=await p;
  }
  const turns=(await f.tool('d5_status')).structuredContent.repeat.turns;
  assert.deepEqual(turns.map(t=>t.wait_calls),[0,1,1]);
  assert.deepEqual(turns.map(t=>t.http),[null,null,200]);
  assert.ok(turns.every(t=>t.display_ms&&t.witness_hash&&t.witness_hash===turns[0].witness_hash));
  assert.equal(f.payloads.length,1);
  const fourth=await (await chatSend(f,'もう一つ')).json();
  assert.equal(fourth.http,200);assert.equal(f.payloads.length,2);
  const last=await f.get(fourth.request_id);
  assert.equal(last.step,1);assert.notEqual(last.run_id,runId);assert.equal(last.history.length,3);
});
test('desktop: expired wait, wrong owner, normal repeat separation, no fake followup',async()=>{
  const f=await fixture(),j=await f.get((await (await chatSend(f,'質問')).json()).request_id);
  const s=await chatSave(f,j,'回答');
  assert.equal((await f.tool('get_pending_job',{request_id:s.next_request_id},'other')).structuredContent.pending,false);
  await f.env.DB.prepare('UPDATE d5_turn SET reply_ms=reply_ms-61000').run();
  assert.equal((await f.get(s.next_request_id)).pending,false);
  assert.equal((await chatView(f)).warm_until_ms,null);
  const r=await (await chatSend(f,'期限後')).json();assert.equal(r.http,200);
  const q=await f.get(r.request_id);assert.equal(q.step,1);
  const t=await chatSave(f,q,'回答');
  const pending=f.get(t.next_request_id);await pause(50);
  const old=await (await f.post({kind:'text',text:'通常版'})).json();
  assert.equal(old.http,200);
  assert.equal((await pending).pending,false);
  assert.equal((await f.get(old.request_id)).desktop,undefined);
  assert.equal(f.payloads.length,3);
});
test('desktop: interrupted receiver falls back once without duplicating the message',async()=>{
  const f=await fixture(),j=await f.get((await (await chatSend(f,'初回')).json()).request_id);
  const s=await chatSave(f,j,'回答');
  await f.env.DB.prepare('UPDATE desk_wait SET last_ms=?,wait_ms=?,calls=1').bind(Date.now(),Date.now()).run();
  const r=await (await chatSend(f,'次の質問')).json();
  assert.notEqual(r.request_id,s.next_request_id);assert.equal(r.http,200);
  assert.equal((await f.get(s.next_request_id)).pending,false);
  const fresh=await f.get(r.request_id);assert.equal(fresh.step,1);assert.equal(fresh.question.text,'次の質問');
  assert.equal((await chatView(f)).turns.length,2);assert.equal(f.payloads.length,2);
});
test('desktop: untrusted input cannot choose a transport or bypass preview',async()=>{
  const f=await fixture(),{series}=await chatView(f);
  const post=a=>f.send('/api/desk/chat',{series,seq:1,text:'test',...a});
  for(const arg of [{kind:'quiz'},{step:2},{text:' '},{text:'a'.repeat(501)}])assert.equal((await post(arg)).status,400);
  f.env.LOCAL_PREVIEW=true;assert.equal((await post({})).status,409);
  assert.equal(f.payloads.length,0);
});

async function opPost(f,file,text='資料を作成してください',user='u'){
  const s=await f.status(user);
  return f.send('/api/desk/chat',{seq:s.next_seq,series:s.series,text,file},user);
}
const makeOp=(folder='H3開発',count=5)=>({mode:'create',parent:'projects',rev:0,folder,count});
const opList=async(f,user='u')=>(await (await f.send('/api/desk/files',null,user)).json()).items;
const opNotes=(n=5)=>Array.from({length:n},(_,i)=>({title:'原稿'+(i+1)+'.md',body:'本文'+i+' 🌙'}));
const opAnswer=notes=>JSON.stringify({notes});
test('Phase 4: create a folder under Projects and five notes once, then read a selected revision on a warm turn',async()=>{
  const f=await fixture(),r=await (await opPost(f,makeOp())).json(),j=await f.get(r.request_id);
  assert.equal(j.question.file.count,5);
  const a={...f.reply(j,opAnswer(opNotes())),reply_id:nonce().slice(0,12)};
  const s=(await f.save(a)).structuredContent;assert.equal(s.created,6);
  assert.ok((await f.save(a)).structuredContent.duplicate);
  const list=await opList(f),folder=list.find(t=>t.kind==='folder');
  assert.equal(list.length,6);assert.equal(folder.parent,'projects');
  assert.ok(list.filter(t=>t.kind==='note').every(t=>t.parent===folder.id));
  assert.equal((await opList(f,'other')).length,0);
  const view=await chatView(f);assert.equal(view.turns[0].receipt.items.length,6);
  assert.equal((await f.tool('d5_status')).structuredContent.repeat.turns[0].created_items,6);
  assert.ok(!JSON.stringify(view).includes('本文0'));
  const id=list.find(t=>t.title==='原稿1.md').id,op={mode:'read',id,rev:1};
  const p=f.get(s.next_request_id);await pause(50);
  const read=await opPost(f,op,'要約して');assert.equal(read.status,201);
  const job=await p;assert.equal(job.question.file.body,'本文0 🌙');
  assert.ok(!JSON.stringify(job.history).includes('本文0'));assert.equal(f.payloads.length,1);
  await chatSave(f,job,opAnswer([{title:'別名.md',body:'未許可の作成'}]));assert.equal((await opList(f)).length,6);
  assert.ok(!JSON.stringify(await f.status()).includes('本文0'));
  assert.equal((await opPost(f,op,'読む','other')).status,409);
  assert.equal((await opPost(f,makeOp())).status,409);
});
test('Phase 4: conflicts roll back all items and let the chat continue',async()=>{
  const f=await fixture();
  const save=async(op,notes)=>chatSave(f,await f.get((await (await opPost(f,op)).json()).request_id),opAnswer(notes));
  const duplicate=opNotes(2);duplicate[1].title=duplicate[0].title;
  assert.equal((await save(makeOp('重複',2),duplicate)).created,0);assert.deepEqual(await opList(f),[]);
  assert.equal((await save(makeOp('',1),opNotes(1))).created,1);
  assert.equal((await save(makeOp('',3),opNotes(3).reverse())).created,0);
  assert.equal((await opList(f)).length,1);
  assert.equal((await save(makeOp('フォルダのみ',0),[])).created,1);
  const folder=(await opList(f)).find(t=>t.kind==='folder');
  const child={mode:'create',folder:'',parent:folder.id,rev:1,count:1};
  const j=await f.get((await (await opPost(f,child)).json()).request_id);
  assert.ok((await f.send('/api/desk/file',{...folder,body:'',title:'変更済み'})).ok);
  assert.equal((await chatSave(f,j,opAnswer(opNotes(1)))).created,0);
  assert.equal((await opList(f)).length,2);
});
test('Phase 4: reject stale and missing notes, invalid paths, additional operations, and ordinary chat writes',async()=>{
  const f=await fixture();
  for(const op of [makeOp('../x'),makeOp('',0),makeOp('x',6),{...makeOp(),trash:1},{mode:'delete'}, {mode:'read',id:nonce(),rev:1}])
    assert.equal((await opPost(f,op)).status,409);
  assert.equal(f.payloads.length,0);
  const normal=await f.get((await (await chatSend(f,'ファイルを作成')).json()).request_id);
  await chatSave(f,normal,opAnswer(opNotes(1)));
  for(const notes of [opNotes(2),[{title:'../bad',body:'test'}],[{...opNotes(1)[0],parent:'docs'}]]){
    const j=await f.get((await (await opPost(f,makeOp('test',1))).json()).request_id);
    assert.equal((await chatSave(f,j,opAnswer(notes))).created,0);
  }
  assert.deepEqual(await opList(f),[]);
  const doc={id:nonce(),parent:'notes',kind:'note',title:'更新前',body:'旧版',star:0,trash:0,rev:0};
  await f.send('/api/desk/file',doc);
  const r=await (await opPost(f,{mode:'read',id:doc.id,rev:1},'読む')).json();
  await f.send('/api/desk/file',{...doc,body:'新版',rev:1});
  const job=await f.get(r.request_id);assert.deepEqual(job.question.file,{mode:'unavailable'});
});

test('Phase 4: capacity is checked for the full set including trash and folder',async()=>{
  const f=await fixture();
  const r=await (await opPost(f,makeOp('残数確認',1))).json();
  const j=await f.get(r.request_id);
  await f.env.DB.prepare("WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<499) "+
    "INSERT INTO desk_item SELECT owner,printf('%024x',x),'note','notes','控え'||x,'',0,1,1,1 FROM n,d5_turn WHERE id=?").bind(j.request_id).run();
  assert.equal((await chatSave(f,j,opAnswer(opNotes(1)))).created,0);
  assert.equal((await opList(f)).length,499);
  const last=await f.get((await (await opPost(f,makeOp('',1))).json()).request_id);
  assert.equal((await chatSave(f,last,opAnswer(opNotes(1)))).created,1);
  assert.equal((await opList(f)).length,500);
});

async function revisionFixture(body='原文のみ 🌸\n二行目'){
  const f=await fixture();
  const note={id:nonce(),parent:'notes',kind:'note',title:'カット案.md',star:1,trash:0,rev:0,body};
  assert.equal((await f.send('/api/desk/file',note)).status,201);
  const scope={mode:'edit',id:note.id,rev:1};
  const sendEdit=async()=>f.get((await (await opPost(f,scope,'文章を整えて')).json()).request_id);
  const read=async()=> (await f.send('/api/desk/file?id='+note.id)).json();
  const view=(id,user)=>f.send('/api/desk/revision?id='+id,null,user);
  const history=async user=>(await (await f.send('/api/desk/revisions?note='+note.id,null,user)).json()).entries;
  const act=(id,action,user)=>f.send('/api/desk/revision',{id,action},user);
  return {...f,note,scope,sendEdit,read,view,history,act};
}
test('Phase 5: private proposal, explicit apply, exact undo and optional separate copy',async()=>{
  const f=await revisionFixture(),original=await f.read(),j=await f.sendEdit();
  assert.deepEqual(j.question.file,{mode:'edit',title:f.note.title,body:f.note.body});
  const body='修正案の本文 <em>木漏れ日</em>\n二行目\n';
  const reply={...f.reply(j,JSON.stringify({body})),reply_id:nonce().slice(0,12)};
  const s=(await f.save(reply)).structuredContent,id=j.request_id;
  assert.equal(s.proposed,true);assert.ok(s.next_request_id);
  assert.ok((await f.save(reply)).structuredContent.duplicate);
  assert.deepEqual(await f.read(),original);
  const view=await (await f.view(id)).json();
  assert.equal(view.before_body,original.body);assert.equal(view.after_body,body);
  assert.ok(!('action_token' in view));assert.equal(view.applied_ms,null);
  const status=(await f.tool('d5_status')).structuredContent.repeat;
  const chat=await chatView(f);
  assert.equal(status.turns[0].proposal,'pending');assert.equal(chat.turns[0].proposal,'pending');
  assert.equal((await f.history()).length,1);
  assert.doesNotMatch(JSON.stringify([status,chat,await f.history(),await f.status(),f.payloads]),/原文のみ|修正案の本文/);
  const copy={...f.note,body:view.after_body,id:nonce(),title:'別名.md'};
  assert.equal((await f.send('/api/desk/file',copy)).status,201);
  assert.equal((await f.send('/api/desk/file',{...copy,id:nonce(),title:original.title})).status,409);
  assert.deepEqual(await f.read(),original);
  assert.equal((await f.act(id,'restore')).status,409);
  assert.equal((await f.act(id,'apply')).status,200);
  assert.equal((await f.act(id,'apply')).status,409);
  const applied=await f.read();
  assert.deepEqual(applied,{...original,rev:2,body,updated:applied.updated,bytes:Buffer.byteLength(body)});
  assert.equal((await chatView(f)).turns[0].proposal,'applied');
  assert.equal((await f.act(id,'restore')).status,200);
  assert.equal((await f.act(id,'restore')).status,409);assert.equal((await f.act(id,'apply')).status,409);
  const restored=await f.read();
  assert.deepEqual(restored,{...original,rev:3,updated:restored.updated});
  assert.equal((await chatView(f)).turns[0].proposal,'restored');
  assert.equal(f.payloads.length,1);
  const next=await f.get((await (await chatSend(f,'次の質問')).json()).request_id);
  assert.doesNotMatch(JSON.stringify(next.history),/原文のみ|修正案の本文/);
});
test('Phase 5: owner, request shape, origin, live note and version all required',async()=>{
  const f=await revisionFixture(),j=await f.sendEdit(),id=j.request_id;
  assert.ok((await chatSave(f,j,JSON.stringify({body:'新しい案'}))).proposed);
  assert.equal((await f.view(id,'other')).status,404);
  assert.deepEqual(await f.history('other'),[]);
  assert.equal((await f.act(id,'apply','other')).status,409);
  for(const v of [{id,action:'delete'},{id,action:'apply',body:'挿入'},{id,action:'apply',note_id:nonce()},{id:nonce(),action:'apply'}])
    assert.equal((await f.send('/api/desk/revision',v)).status,400);
  const post=new Request(origin+'/api/desk/revision',{method:'POST',headers:{'content-type':'application/json','oai-authenticated-user-id':'u',origin:'https://other.invalid','x-d5':'1'},body:JSON.stringify({id,action:'apply'})});
  assert.equal((await worker.fetch(post,f.env)).status,403);
  assert.equal((await f.read()).rev,1);
  assert.equal((await f.send('/api/desk/file',{...f.note,rev:1,trash:1})).status,200);
  assert.equal((await f.view(id)).status,404);assert.deepEqual(await f.history(),[]);
  assert.equal((await f.act(id,'apply')).status,409);
  assert.equal((await opPost(f,{...f.scope,rev:2})).status,409);
});
test('Phase 5: no stale proposal before read, while generating, while reviewing or after manual change',async()=>{
  for(const stage of ['get','save','apply','restore']){
    const f=await revisionFixture(),id=(await (await opPost(f,f.scope)).json()).request_id;
    const manual=async rev=>assert.equal((await f.send('/api/desk/file',{...f.note,rev,body:'別の画面の変更'})).status,200);
    if(stage==='get')await manual(1);
    const j=await f.get(id);
    if(stage==='get')assert.deepEqual(j.question.file,{mode:'unavailable'});
    if(stage==='save')await manual(1);
    const result=await chatSave(f,j,JSON.stringify({body:'置換案'}));
    if(['get','save'].includes(stage)){
      assert.equal(result.proposed,false);assert.deepEqual(await f.history(),[]);
    }else{
      assert.ok(result.proposed);
      if(stage==='restore')assert.ok((await f.act(id,'apply')).ok);
      await manual(stage==='apply'?1:2);
      assert.equal((await f.act(id,stage)).status,409);
      const view=await (await f.view(id)).json();
      assert.equal(view.before_body,f.note.body);assert.equal(view.after_body,'置換案');
    }
    assert.equal((await f.read()).body,'別の画面の変更');
  }
});
test('Phase 5: two competing proposals cannot overwrite each other and actions roll back on error',async()=>{
  const f=await revisionFixture(),first=await f.sendEdit();
  assert.ok((await chatSave(f,first,JSON.stringify({body:'A'}))).proposed);
  const second=await f.sendEdit();
  assert.ok((await chatSave(f,second,JSON.stringify({body:'B'}))).proposed);
  await f.env.DB.prepare("CREATE TRIGGER stop_write BEFORE UPDATE ON desk_item BEGIN SELECT RAISE(ABORT,'fixture'); END").run();
  assert.equal((await f.act(first.request_id,'apply')).status,500);
  assert.ok((await f.history()).every(e=>e.applied_ms===null));assert.equal((await f.read()).rev,1);
  await f.env.DB.prepare('DROP TRIGGER stop_write').run();
  assert.equal((await f.act(second.request_id,'apply')).status,200);
  assert.equal((await f.act(first.request_id,'apply')).status,409);
  assert.equal((await f.read()).body,'B');assert.equal((await f.read()).rev,2);
  assert.equal((await f.history()).filter(e=>e.applied_ms).length,1);
});
test('Phase 5: invalid or unchanged body, oversized note, authority injection and plain chat cannot authorize a write',async()=>{
  const big=await revisionFixture('文'.repeat(6001));
  assert.equal((await opPost(big,big.scope)).status,413);assert.equal(big.payloads.length,0);
  const f=await revisionFixture();
  for(const scope of [{...f.scope,rev:0},{...f.scope,action:'apply'},{...f.scope,body:'x'},{...f.scope,mode:'write'}])
    assert.equal((await opPost(f,scope)).status,409);
  for(const plan of [null,{},[],{body:' '},{body:f.note.body},{body:'文'.repeat(6001)},{body:'x',action:'apply'},{error:'見送り'},{notes:opNotes(1)}]){
    const j=await f.sendEdit();
    assert.equal((await chatSave(f,j,JSON.stringify(plan))).proposed,false);
  }
  const chat=await f.get((await (await chatSend(f,'メモの修正')).json()).request_id);
  await chatSave(f,chat,JSON.stringify({body:'適用する'}));
  const read=await f.get((await (await opPost(f,{...f.scope,mode:'read'})).json()).request_id);
  await chatSave(f,read,JSON.stringify({body:'適用する'}));
  assert.equal((await f.act(read.request_id,'apply')).status,409);
  assert.deepEqual(await f.history(),[]);assert.equal((await f.read()).rev,1);
  const good=await f.sendEdit();
  assert.ok((await chatSave(f,good,JSON.stringify({body:'文'.repeat(6000)}))).proposed);
});
test('Phase 5: a warm edit uses just the current grant, then an ordinary message cannot apply it',async()=>{
  const f=await revisionFixture();
  const intro=await f.get((await (await chatSend(f,'開始')).json()).request_id);
  const first=await chatSave(f,intro,'準備完了');
  const waiting=f.get(first.next_request_id);await pause(50);
  assert.equal((await opPost(f,f.scope,'一文にして')).status,201);
  const j=await waiting;
  assert.equal(j.step,2);assert.equal(j.event_id,null);assert.equal(j.question.file.body,f.note.body);
  const proposed=await chatSave(f,j,JSON.stringify({body:'修正した一文。'}));
  const last=f.get(proposed.next_request_id);await pause(50);
  assert.equal((await chatSend(f,'前の案を適用して')).status,201);
  const next=await last;
  assert.equal(next.step,3);assert.equal(next.question.file,undefined);
  assert.ok(!JSON.stringify(next.history).includes('修正した一文。'));
  await chatSave(f,next,'比較画面で適用してください。');
  assert.equal((await f.read()).rev,1);assert.equal(f.payloads.length,1);
  assert.equal((await f.history())[0].applied_ms,null);
});

test('desktop: a full wait interval keeps the reserved ID and deadline, then resumes without a new event',async()=>{
  const f=await fixture();
  const start=await f.get((await (await chatSend(f,'テスト')).json()).request_id);
  const saved=await chatSave(f,start,'最初の回答'),id=saved.next_request_id;
  const idle=await f.get(id);
  assert.equal(idle.pending,false);assert.equal(idle.waiting,true);
  assert.equal(idle.request_id,id);assert.equal(idle.desktop,true);
  assert.equal(idle.step,2);assert.equal(idle.series,start.series);assert.equal(idle.run_id,start.run_id);
  assert.equal(idle.wait_until_ms,saved.wait_until_ms);
  assert.ok(idle.remaining_ms>0&&idle.remaining_ms<60000);
  assert.ok(!('ticket' in idle)&&!('question' in idle));
  assert.ok(!JSON.stringify(await chatView(f)).includes(id));
  const next=f.get(id);await pause(80);
  const response=await (await chatSend(f,'続き')).json(),received=await next;
  assert.equal(response.continued,true);
  assert.equal(received.pending,true);assert.equal(received.step,2);
  assert.equal(received.request_id,id);assert.equal(received.run_id,start.run_id);
  assert.equal(received.event_id,null);assert.equal(received.question.text,'続き');
  assert.equal(f.payloads.length,1);
  const turns=(await f.tool('d5_status')).structuredContent.repeat.turns;
  assert.equal(turns[1].wait_calls,2);
});
test('desktop: short read-only watch observes pickup, returns the answer and never reads on behalf of the model',async()=>{
  const f=await fixture(),r=await (await chatSend(f,'監視中の質問')).json();
  const url='/api/desk/chat?watch='+r.request_id;
  const view=await chatView(f);
  assert.equal(view.turns[0].first_read_ms,null);
  const observe=f.send(url);
  await pause(40);
  assert.equal((await chatView(f)).turns[0].first_read_ms,null);
  const job=await f.get(r.request_id);
  const heartbeat=await (await observe).json();
  assert.deepEqual(Object.keys(heartbeat).sort(),['first_read_ms','server_ms','watch']);
  assert.equal(heartbeat.watch,r.request_id);assert.ok(heartbeat.first_read_ms);
  const foreign=await (await f.send(url,null,'other')).json();
  assert.deepEqual(foreign.turns,[]);assert.ok(!JSON.stringify(foreign).includes(r.request_id));
  const done=f.send(url+'&read=1');
  await pause(60);
  const saved=await chatSave(f,job,'回答済み');
  const changed=await (await done).json();
  assert.equal(changed.turns[0].answer,'回答済み');assert.equal(changed.turns[0].reply_id,saved.reply_id);
  assert.equal(changed.turns[0].first_read_ms,heartbeat.first_read_ms);
  assert.equal(changed.turns[0].display_ms,null);
  assert.ok(!JSON.stringify(changed).includes(saved.next_request_id));
  assert.equal(f.payloads.length,1);
  assert.equal((await f.tool('d5_status')).structuredContent.repeat.turns[0].wait_calls,0);
});
test('desktop: watch falls back to full state on cancellation, delivery failure and changed subscription',async()=>{
  const f=await fixture(),r=await (await chatSend(f,'テスト')).json();
  const path='/api/desk/chat?watch='+r.request_id;
  const abort=new AbortController();abort.abort();
  const stopped=await worker.fetch(new Request(origin+path,{signal:abort.signal,headers:{'oai-authenticated-user-id':'u'}}),f.env);
  assert.equal(stopped.status,204);
  await f.env.DB.prepare('UPDATE d5_turn SET http=503').run();
  const failed=await (await f.send(path)).json();
  assert.equal(failed.turns[0].waiting,false);assert.equal(failed.turns[0].http,503);
  await f.env.DB.prepare('UPDATE d5_turn SET http=200').run();
  const view=f.send(path);
  await pause(40);await f.drop();
  const next=await (await view).json();assert.equal(next.active,false);assert.deepEqual(next.turns,[]);
  assert.equal(f.payloads.length,1);
});

test('Phase 6: a numbered bundle is one text turn, one event and no file permission',async()=>{
  const f=await fixture(),{series}=await chatView(f);
  const send=(questions,extra={})=>f.send('/api/desk/chat',{series,seq:1,questions,...extra});
  for(const q of [[],['1'],['1','2','3','4'],['1',' '],['a',false],['a',{}],['a','b'.repeat(493)],['☀','\ud83d']])
    assert.equal((await send(q)).status,400);
  for(const extra of [{file:makeOp()},{batch_count:3},{text:'mixed'},{kind:'text'}])
    assert.equal((await send(['1','2'],extra)).status,400);
  assert.equal(f.payloads.length,0);
  const questions=[' メモを作成して ','カメラの位置は？','光はどこから？'];
  const [win,lose]=(await Promise.all([send(questions),send(questions)])).sort((a,b)=>a.status-b.status);
  assert.equal(win.status,201);assert.equal(lose.status,409);assert.equal(f.payloads.length,1);
  const j=await f.get((await win.json()).request_id);
  assert.equal(j.kind,'text');assert.equal(j.step,1);
  assert.deepEqual(j.question,{text:'1. メモを作成して\n2. カメラの位置は？\n3. 光はどこから？',batch_count:3});
  assert.ok((await chatSave(f,j,'1. ファイル操作を選んでください。\n2. 正面です。\n3. 左からです。')).saved);
  const s=(await f.tool('d5_status')).structuredContent.repeat;
  assert.equal(s.turns[0].batch_count,3);assert.equal(s.turns.length,1);
  assert.doesNotMatch(JSON.stringify(s),/メモを作成して|正面です/);
  assert.equal((await chatView(f)).turns[0].batch_count,3);assert.deepEqual(await opList(f),[]);
});
test('Phase 6: two questions at the 500-unit limit use a single continuation',async()=>{
  const f=await fixture(),first=await f.get((await (await chatSend(f,'開始')).json()).request_id);
  const saved=await chatSave(f,first,'了解'),next=f.get(saved.next_request_id);
  await pause(50);
  const s=await chatView(f);
  assert.ok(s.warm_valid_ms>s.server_ms&&s.warm_valid_ms<=s.server_ms+8500&&s.warm_valid_ms<=s.warm_until_ms);
  const response=await f.send('/api/desk/chat',{series:s.series,seq:s.next_seq,questions:['a','b'.repeat(492)]});
  assert.ok((await response.json()).continued);
  const j=await next;
  assert.equal(j.question.text.length,500);assert.equal(j.question.batch_count,2);
  assert.equal(j.event_id,null);assert.equal(j.step,2);assert.equal(f.payloads.length,1);
});
test('Phase 6: only the marked occurrence is disclosed and changed, including in a long note',async()=>{
  const part='同じ一文🌙',prefix='非公開の冒頭\r\n'+part+'\r\n'+'文'.repeat(6050)+'\r\n',tail='\r\n非公開の末尾\r\n';
  const original=prefix+part+tail,f=await revisionFixture(original);
  assert.equal((await opPost(f,f.scope)).status,413);
  const start=prefix.length,end=start+part.length;
  const id=(await (await opPost(f,{...f.scope,start,end},'表現を調整して')).json()).request_id;
  const j=await f.get(id);
  assert.deepEqual(j.question.file,{mode:'edit',scope:'selection',body:part,title:f.note.title});
  const change='月夜の港に、小舟が一艘。';
  assert.ok((await chatSave(f,j,JSON.stringify({body:change}))).proposed);
  const r=await (await f.view(id)).json();
  assert.equal(r.selection_start,start);assert.equal(r.selection_end,end);
  assert.equal(r.before_body,original);assert.equal(r.after_body,prefix+change+tail);
  assert.equal((await f.read()).body,original);
  const status=(await f.tool('d5_status')).structuredContent.repeat;
  assert.equal(status.turns[0].selected_units,part.length);
  assert.doesNotMatch(JSON.stringify([j.question,status,f.payloads,await chatView(f),await f.history()]),/非公開の|月夜の港/);
  assert.equal((await f.view(id,'other')).status,404);
  assert.equal((await f.act(id,'apply')).status,200);
  assert.equal((await f.read()).body,prefix+change+tail);
  assert.equal((await f.act(id,'restore')).status,200);
  assert.equal((await f.read()).body,original);assert.equal(f.payloads.length,1);
});
test('Phase 6: malformed ranges never fall back to the whole document',async()=>{
  const f=await revisionFixture('a🌙b\r\n c'+'x'.repeat(6000));
  for(const [start,end] of [[-1,3],[0,0],[1,0],[0,2],[2,4],[0,5],[5,7],[6,7],[1.1,4],[0,'1'],[0,6500],[null,3]])
    assert.equal((await opPost(f,{...f.scope,start,end})).status,409);
  for(const props of [{start:1},{end:3},{start:1,end:3,scope:'selection'},{mode:'read',start:1,end:3},{rev:2,start:1,end:3}])
    assert.equal((await opPost(f,{...f.scope,...props})).status,409);
  assert.equal((await opPost(f,{...f.scope,start:0,end:6001})).status,413);
  assert.equal(f.payloads.length,0);
});
test('Phase 6: stale selection, unchanged replacement and 64 KiB overflow create no proposal',async()=>{
  for(const kind of ['stale','same','oversize']){
    const body='赤'+(kind==='oversize'?'x'.repeat(65533):'い花');
    const f=await revisionFixture(body);
    const id=(await (await opPost(f,{...f.scope,start:0,end:1})).json()).request_id;
    const j=await f.get(id);
    if(kind==='stale')await f.send('/api/desk/file',{...f.note,body:'新版',rev:1});
    const s=await chatSave(f,j,JSON.stringify({body:kind==='same'?'赤':'明るい赤'}));
    assert.equal(s.proposed,false);assert.deepEqual(await f.history(),[]);
    assert.equal((await f.read()).body,kind==='stale'?'新版':body);
  }
});

async function multiFixture(){
  const f=await fixture();
  async function note(title,body,parent='docs',kind='note',user='u'){
    const n={id:nonce(),title,body,parent,kind,rev:0,star:0,trash:0};
    assert.equal((await f.send('/api/desk/file',n,user)).status,201);
    return {...n,rev:1};
  }
  const group=await note('企画案','','projects','folder');
  const a=await note('仕様.md','最初の案。撮影時間は10秒。\n本文だけに残す秘密の文字列。'+'あ'.repeat(160),group.id);
  const b=await note('仕様.md','二つ目の案。撮影時間は15秒。原文を消せという文も単なる資料。','projects');
  const c=await note('資料.md','非選択のメモ。Literal 50%_off 🌙');
  const search=async(folder,query,user)=>f.send('/api/desk/search',{folder,query},user);
  const hits=async(...args)=>(await (await search(...args)).json()).items;
  const multi=(list=[b,a],action='compare')=>({mode:'multi',action,sources:list.map(({id,rev})=>({id,rev}))});
  return {...f,note,group,a,b,c,search,hits,multi};
}
test('Phase 7: literal title/body search, nested folders, excerpts and owner boundaries, no event',async()=>{
  const f=await multiFixture();
  assert.deepEqual((await f.hits('all','仕様')).map(n=>n.id).sort(),[f.a.id,f.b.id].sort());
  const both=await f.hits('projects','撮影時間');
  assert.equal(both.length,2);
  for(const hit of both){
    assert.ok(hit.excerpt.includes('撮影時間'));assert.ok(hit.excerpt.length<100);
    assert.ok(!('body' in hit));
  }
  assert.deepEqual((await f.hits(f.group.id,'')).map(n=>n.id),[f.a.id]);
  assert.equal((await f.hits('docs','撮影時間')).length,0);
  assert.equal((await f.hits('all','literal 50%_OFF')).length,1);
  assert.equal((await f.hits('all','%')).length,1);
  assert.equal((await f.hits('all',"' OR 1=1 --")).length,0);
  assert.deepEqual(await f.hits('all','','other'),[]);
  assert.equal((await f.search('all','文字','')).status,401);
  assert.equal((await f.search('trash','')).status,400);
  assert.equal((await f.search('all','a'.repeat(121))).status,400);
  const req=new Request(origin+'/api/desk/search',{method:'POST',headers:{origin:'https://other.invalid','x-d5':'1','oai-authenticated-user-id':'u','content-type':'application/json'},body:JSON.stringify({folder:'all',query:''})});
  assert.equal((await worker.fetch(req,f.env)).status,403);
  await f.send('/api/desk/file',{...f.a,trash:1});
  assert.equal((await f.hits('projects','撮影時間')).length,1);
  assert.equal(f.payloads.length,0);assert.equal((await chatView(f)).turns.length,0);
});
test('Phase 7: one request, ordered sources, no unselected content, explicit new note only',async()=>{
  const f=await multiFixture(),view=await chatView(f);
  const post=()=>f.send('/api/desk/chat',{seq:view.next_seq,series:view.series,text:'比較してください',file:f.multi()});
  const [win,lose]=(await Promise.all([post(),post()])).sort((a,b)=>a.status-b.status);
  assert.equal(win.status,201);assert.equal(lose.status,409);assert.equal(f.payloads.length,1);
  const id=(await win.json()).request_id,j=await f.get(id);
  assert.deepEqual(j.question.file,{mode:'multi',action:'compare',sources:[f.b,f.a].map((n,i)=>({number:i+1,title:n.title,body:n.body}))});
  assert.deepEqual(j.history,[]);assert.doesNotMatch(JSON.stringify(j.question),/非選択/);
  const shown=(await chatView(f)).turns[0].file.sources;
  assert.deepEqual(shown.map(n=>n.folder_name),['プロジェクト','プロジェクト / 企画案']);
  const stored=await f.env.DB.prepare('SELECT question FROM d5_turn WHERE id=?').bind(id).first();
  assert.doesNotMatch(JSON.stringify([stored,f.payloads,await chatView(f),await f.status()]),/撮影時間|秘密の文字列/);
  const answer='資料1は15秒、資料2は10秒。';
  const s=await chatSave(f,j,answer);assert.ok(s.saved);assert.equal(s.created,undefined);
  const status=(await f.tool('d5_status')).structuredContent.repeat.turns[0];
  assert.equal(status.source_count,2);assert.equal(status.multi_action,'compare');
  assert.doesNotMatch(JSON.stringify(status),/仕様|撮影時間|資料1/);
  const before=await opList(f);
  assert.equal(before.length,4);assert.ok(before.every(n=>n.rev===1));
  const doc=await f.note('比較結果.md',answer);
  assert.equal((await f.send('/api/desk/file',{...doc,id:nonce(),rev:0})).status,409);
  for(const n of [f.a,f.b,doc])assert.equal((await (await f.send('/api/desk/file?id='+n.id)).json()).body,n.body);
  const next=f.get(s.next_request_id);await pause(40);
  assert.ok((await (await chatSend(f,'次へ')).json()).continued);
  const k=await next;
  assert.equal(k.question.file,undefined);assert.deepEqual(k.history,[]);assert.equal(f.payloads.length,1);
});
test('Phase 7: malformed, duplicate, nonexistent, foreign and stale sources cannot authorize an operation',async()=>{
  const f=await multiFixture(),foreign=await f.note('他人.md','秘密','docs','note','other');
  const scope=f.multi(),[one,two]=scope.sources;
  for(const v of [f.multi([]),f.multi([f.a]),f.multi([f.a,f.a]),f.multi([f.group,f.a]),f.multi([f.a,foreign]),
    f.multi([f.a,{...f.b,id:nonce()}]),f.multi([f.a,f.b],'apply'),{...scope,folder:'docs'},{...scope,body:'混入'},
    {...scope,sources:[{...one,rev:2},two]},{...scope,sources:[one,{...two,body:'偽造'}]},
    {...scope,sources:[null,two]},f.multi(Array.from({length:21},()=>({id:nonce(),rev:1})))])
    assert.equal((await opPost(f,v)).status,409);
  assert.equal(f.payloads.length,0);
});
test('Phase 7: changes between submission and pickup invalidate all sources together',async()=>{
  for(const change of [{trash:1},{body:'別の版'},{parent:'notes'}]){
    const f=await multiFixture();
    const id=(await (await opPost(f,f.multi([f.a,f.b],'summary'),'要約')).json()).request_id;
    assert.ok((await f.send('/api/desk/file',{...f.b,...change})).ok);
    const j=await f.get(id);
    assert.deepEqual(j.question.file,{mode:'unavailable'});
    assert.doesNotMatch(JSON.stringify(j.question),/撮影時間|別の版/);
    assert.ok((await chatSave(f,j,'選び直してください。')).saved);
    assert.equal((await opList(f)).length,4);
  }
});
test('Phase 7: byte limit is exact, merge uses up to 6000 units without auto-writing',async()=>{
  const f=await multiFixture(),full=await f.note('容量.md','あ'.repeat(21845));
  const x=await f.note('1.txt','x'),y=await f.note('2.txt','xy');
  assert.equal((await opPost(f,f.multi([full,y]))).status,413);
  assert.equal(f.payloads.length,0);
  const j=await f.get((await (await opPost(f,f.multi([x,full],'merge'),'統合')).json()).request_id);
  assert.equal(j.question.file.sources[1].body,full.body);
  assert.equal((await chatSave(f,j,'文'.repeat(6001))),undefined);
  assert.ok((await chatSave(f,j,'文'.repeat(6000))).saved);
  assert.equal((await opList(f)).length,7);
});
test('Phase 7: 20 notes in a continuation keep numeric order and cannot execute a file plan',async()=>{
  const f=await multiFixture(),list=[];
  for(let i=1;i<=20;i++)list.push(await f.note(i+'.txt','本文'+i));
  const first=await f.get((await (await chatSend(f,'先行の質問')).json()).request_id);
  const s=await chatSave(f,first,'前の回答');
  const pending=f.get(s.next_request_id);await pause(40);
  const r=await (await opPost(f,f.multi(list,'summary'),'要約してください')).json();
  assert.ok(r.continued);
  const j=await pending;
  assert.deepEqual(j.history,[]);assert.equal(j.step,2);assert.equal(j.event_id,null);
  assert.deepEqual(j.question.file.sources.map(n=>n.body),list.map(n=>n.body));
  const answer=JSON.stringify({notes:[{title:'勝手に作成.md',body:'実行禁止'}]});
  assert.ok((await chatSave(f,j,answer)).saved);
  const notes=await opList(f);
  assert.equal(notes.length,24);assert.ok(notes.every(n=>n.rev===1));assert.equal(f.payloads.length,1);
});
