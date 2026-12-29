import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHmac} from 'node:crypto';
import vm from 'node:vm';
import {localEnv} from './local-db.mjs';
import worker from '../worker/index.js';

const origin='https://test.invalid';
const env=localEnv(); delete env.LOCAL_PREVIEW;
const key=randomBytes(32),secret='whsec_'+key.toString('base64');
const callback='https://connectors.api.openai.com/unit-test-only';
const p={name:'job.created',arguments:{},cursor:null,delivery:{mode:'webhook',url:callback,secret}};
const opts={origin,'x-d5':'1'};
const own='test-principal';
let seq=0, events=[],checks=0,wrong=true, responseCode=202;
async function invoke(path,body,who=own,head={}) {
  const headers={'content-type':'application/json',...head};
  if(who)headers['oai-authenticated-user-id']=who;
  return worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined}),env,{});
}
async function rpc(method,params={},who=own,head={}) {
  return (await invoke('/mcp',{jsonrpc:'2.0',id:++seq,method,params},who,head)).json()
}
const call=async(name,args={},who=own)=>(await rpc('tools/call',{name,arguments:args},who)).result;
const status=async(who=own)=>(await invoke('/api/status',null,who)).json();
const start=(who=own)=>invoke('/api/start',{},who,opts);
const sub=(arg=p,who=own)=>rpc('events/subscribe',arg,who);
// Replace outbound fetch for the entire test. No real webhook or subscription.
globalThis.fetch=async(url,{headers:h,body,redirect})=>{
  assert.equal(url,callback);assert.equal(redirect,'error');
  assert.match(h['X-MCP-Subscription-Id'],/^sub_/);
  const data=JSON.parse(body);
  const signed=h['webhook-id']+'.'+h['webhook-timestamp']+'.'+body;
  assert.ok(h['webhook-signature'].split(' ').includes('v1,'+createHmac('sha256',key).update(signed).digest('base64')));
  if(data.type==='verification'){
    checks++;
    assert.ok(data.challenge);assert.equal(data.name,undefined);
    return Response.json({challenge:wrong?'no':data.challenge})
  }
  assert.equal(h['webhook-id'],data.eventId);events.push(data);return new Response(null,{status:responseCode})
};
test('browser script parses, no owner no data, no browser RPC, no launch before subscription',async()=>{
  const script=await (await invoke('/app.js')).text();new vm.Script(script);
  assert.equal((await invoke('/api/status',null,'')).status,401);
  assert.equal((await invoke('/mcp',{},own,{'sec-fetch-mode':'cors'})).status,403);
  assert.equal((await invoke('/api/start',{})).status,403);
  assert.equal((await start()).status,409);assert.equal(events.length,0);
  assert.equal((await status()).trial,null);
});
test('MCP discovery vs tools vs event list, both protocol styles',async()=>{
  const d=(await rpc('server/discover')).result;
  assert.equal(d.resultType,'complete');assert.ok(d.capabilities.events);
  assert.ok((await rpc('initialize')).result.capabilities.events);
  assert.equal((await rpc('tools/list')).result.tools.length,3);
  assert.equal((await status()).discovered,false);
  const e=await rpc('events/list',{_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28'}});
  assert.equal(e.result.events[0].name,'job.created');assert.equal(e.result.resultType,'complete');
  assert.equal((await call('d5_status')).structuredContent.discovered,true);
  assert.equal((await status()).ready,false)
});
test('reject missing identity, invalid filters, destinations, secrets and mismatched echo',async()=>{
  assert.equal((await sub(p,'')).error.code,-32001);
  assert.equal((await sub({...p,arguments:{owner:'other'}})).error.code,-32602);
  for(const url of ['http://connectors.api.openai.com/test','https://example.invalid/no','https://connectors.api.openai.com:8000/test','https://x@connectors.api.openai.com/test']){
    assert.equal((await sub({...p,delivery:{...p.delivery,url}})).error.code,-32015)
  }
  assert.equal((await sub({...p,delivery:{...p.delivery,secret:'whsec_AA=='}})).error.code,-32602);
  assert.equal(checks,0);assert.equal((await sub()).error.data.reason,'challenge_failed');assert.equal(checks,1);
  assert.equal((await status()).active,false);assert.equal((await start()).status,409);
});
test('verified signed challenge, encrypted storage, idempotent refresh and owner isolation',async()=>{
  wrong=false;
  const a=await sub(),b=await sub({...p,ttlMs:1200000});
  assert.ok(a.result?.id);assert.equal(a.result.id,b.result.id);assert.equal(checks,2);
  const box=await env.DB.prepare('SELECT ciphertext FROM d5_subscription').first();
  assert.ok(!box.ciphertext.includes(secret)&&!box.ciphertext.includes(callback));
  const st=await status();assert.equal(st.ready,true);
  assert.ok(!JSON.stringify(st).includes(callback)&&!JSON.stringify(st).includes(secret));
  assert.equal((await status('other')).ready,false);assert.equal((await start('other')).status,409);
  assert.equal((await sub({...p,delivery:{...p.delivery,url:callback+'2'}})).error.data.reason,'different_subscription')
});
test('concurrent attempts persist once before delivery, sign exact payload, no quiz or witness sent',async()=>{
  const launches=await Promise.all([start(),start(),start()]);
  assert.deepEqual(launches.map(s=>s.status).sort(),[201,409,409]);
  const s=await status();assert.equal(s.ready,false);assert.equal(s.trial.http,202);
  assert.equal(s.trial.first_read_ms,null);assert.equal(s.trial.reply_ms,null);
  assert.equal(events.length,1);assert.deepEqual(events[0],{eventId:s.trial.event_id,name:p.name,timestamp:new Date(s.trial.created_ms).toISOString(),cursor:null,data:{request_id:s.trial.id}});
  assert.equal(s.trial.ticket,undefined);
});
test('only matching owner, request, ticket and immutable reply; no event loop',async()=>{
  const s=await status(),request_id=s.trial.id;
  assert.equal((await call('get_pending_job',{},'other')).structuredContent.pending,false);
  assert.equal((await call('get_pending_job',{request_id:'bogus'})).structuredContent.pending,false);
  assert.equal((await status()).trial.first_read_ms,null);
  const job=(await call('get_pending_job',{request_id})).structuredContent;
  const reply={request_id,ticket:job.ticket,answer:job.question.words[0],passphrase:'test-only-witness',reply_id:'a63b184d'};
  for(const bad of [{request_id:'wrong'},{ticket:'bad'},{answer:'absent'},{passphrase:''},{reply_id:'0'}]){
    assert.equal((await call('submit_result',{...reply,...bad})).isError,true)
  }
  assert.equal((await call('submit_result',reply,'other')).isError,true);
  assert.equal((await status()).trial.reply_ms,null);
  assert.equal((await call('submit_result',reply)).structuredContent.saved,true);
  assert.equal((await call('submit_result',reply)).structuredContent.saved,true);
  assert.equal((await call('submit_result',{...reply,reply_id:'00000000'})).isError,true);
  assert.equal((await call('get_pending_job')).structuredContent.pending,false);
  assert.equal((await status()).trial.passphrase,reply.passphrase);
  assert.equal((await call('d5_status')).structuredContent.trial.passphrase,undefined);
  assert.equal(events.length,1);
});
test('display acknowledgement and idempotent unsubscribe',async()=>{
  const j=(await status()).trial;
  assert.equal((await invoke('/api/display',{id:j.id,reply_id:'bad'},own,opts)).status,409);
  assert.equal((await invoke('/api/display',{id:j.id,reply_id:j.reply_id},own,opts)).status,200);
  assert.ok((await status()).trial.display_ms>=j.reply_ms);
  const u={name:p.name,arguments:{},delivery:{url:callback,mode:'webhook'}};
  await rpc('events/unsubscribe',u,'other');assert.equal((await status()).active,true);
  for(let i=0;i<2;i++)assert.deepEqual((await rpc('events/unsubscribe',u)).result,{});
  assert.equal((await status()).active,false);assert.equal((await start()).status,409);assert.equal(events.length,1);
});
test('expiry stops delivery; 410 stops the subscription without replay',async()=>{
  const id='expired';await sub(p,id);
  await env.DB.prepare('UPDATE d5_subscription SET expires_ms=1').run();
  assert.equal((await start(id)).status,409);assert.equal(events.length,1);
  await sub(p,id);responseCode=410;
  assert.equal((await start(id)).status,201);assert.equal((await status(id)).trial.http,410);
  assert.equal((await status(id)).active,false);assert.equal((await start(id)).status,409);
  assert.equal(events.length,2);
});
