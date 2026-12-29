import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {Script} from 'node:vm';
import worker from '../worker/index.js';
import {localEnv} from './local-db.mjs';

const origin='https://desktop.test';
function fixture(){
 const env=localEnv();
 function request(path,payload,user='A',source=origin){
  const headers={'oai-authenticated-user-id':user,'x-d5':'1',origin:source,'content-type':'application/json'};
  return worker.fetch(new Request(origin+path,{method:payload?'POST':'GET',headers,body:payload?JSON.stringify(payload):undefined}),env);
 }
 const write=(...args)=>request('/api/desk/file',...args);
 const get=(v,user)=>request('/api/desk/file?id='+v.id,null,user);
 const read=async v=>(await get(v)).json();
 const list=async user=>(await (await request('/api/desk/files',null,user)).json()).items;
 return {env,request,write,get,read,list};
}
function note(title='計画.md',parent='home'){
 return {id:randomBytes(12).toString('hex'),rev:0,title,parent,body:'<b>計画</b>\n雨の日☔',trash:0,star:0,kind:'note'};
}
test('all assets are private and present, client parses, no live calls on load',async()=>{
 const {request,env}=fixture();
 for(const path of ['/desktop','/desktop/','/desktop/desk.css','/desktop/desk.js','/desktop/dusk.svg','/api/desk/files','/api/desk/chat']){
  assert.equal((await request(path,null,'')).status,401);
  const res=await request(path);assert.equal(res.status,200);
  assert.equal(res.headers.get('cache-control'),'no-store');
  if(path.endsWith('.js'))new Script(await res.text());
  if(path==='/desktop')assert.match(await res.text(),/Codex に相談/);
 }
 assert.equal((await request('/desktop/constructor')).status,404);
 assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM d5_log').first()).n,0);
});
test('notes round trip, cross-user and cross-origin isolation',async()=>{
 const {write,read,get,list}=fixture();const a=note();
 assert.equal((await write(a,'A','https://elsewhere.test')).status,403);
 assert.equal((await write(a,'')).status,401);
 assert.equal((await write(a)).status,201);
 assert.equal((await read(a)).body,a.body);
 assert.equal((await get(a,'B')).status,404);assert.deepEqual(await list('B'),[]);
 assert.equal((await write({...a,rev:1},'B')).status,409);
 assert.equal((await list('A'))[0].body,undefined);
 assert.equal((await write(note())).status,409);
});
test('one tab wins a conflicting edit, stale revisions cannot overwrite',async()=>{
 const {write,read}=fixture();const a=note();await write(a);
 const edits=await Promise.all(['変更A','変更B'].map(body=>write({...a,body,rev:1})));
 assert.deepEqual(edits.map(r=>r.status).sort(),[200,409]);assert.equal((await read(a)).rev,2);
 assert.equal((await write({...a,rev:1,trash:1})).status,409);
 assert.equal((await read(a)).trash,0);
});
test('folder ownership, move, favorites, nonempty guard, restore',async()=>{
 const {write,read}=fixture();
 const f={...note('アイデア'),kind:'folder',body:''},a=note('試作.txt','notes');
 assert.equal((await write(f)).status,201);await write(a);
 assert.equal((await write(note('外部.txt',f.id),'B')).status,409);
 assert.equal((await write({...a,rev:1,title:'更新.txt',parent:f.id,star:1})).status,200);
 const updated=await read(a);assert.equal(updated.parent,f.id);assert.equal(updated.star,1);
 assert.equal((await write({...f,rev:1,trash:1})).status,409);
 assert.equal((await write({...updated,trash:1})).status,200);
 assert.equal((await write({...f,rev:1,trash:1})).status,200);
 assert.equal((await write(note('非表示.txt',f.id))).status,409);
 assert.equal((await write({...updated,rev:3,parent:'home',trash:0})).status,200);
 assert.equal((await read(a)).body,a.body);
});
test('size, path and field checks, no notification on save',async()=>{
 const {write,env}=fixture();const a=note();
 for(const change of [{title:'a/b'},{title:'..'},{kind:'bad'},{body:'nul\0'},{title:'はじめに.md'},{parent:'../'}])assert.equal((await write({...a,...change})).status,400);
 assert.equal((await write({...a,body:'あ'.repeat(22000)})).status,413);
 assert.equal((await write({...a,body:'a'.repeat(65536)})).status,201);
 assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM d5_turn').first()).n,0);
});

test('Phase 5: change rows reconstruct both texts including blank, repeated and trailing lines',async()=>{
 const {request}=fixture();
 const src=await (await request('/desktop/desk.js')).text();
 const diff=new Script(src.slice(src.indexOf('function lineDiff('),src.indexOf('function compare('))+'\nlineDiff').runInNewContext();
 for(const [left,right] of [['一\n二\n三\n','一\n二 🌙\n三'],['','あ'],['\n\n猫\n犬\n猫','猫\n猫\n犬\n'],['x\r\ny','x\ny'],['<b>alpha</b>','<i>beta</i>']]){
  const rows=diff(left,right);
  assert.equal(rows.filter(([s])=>s!=='add').map(([,s])=>s).join('\n'),left);
  assert.equal(rows.filter(([s])=>s!=='remove').map(([,s])=>s).join('\n'),right);
 }
 assert.equal(diff('\n'.repeat(5900),'\n'.repeat(5800)),null);
});

test('Phase 6: editor offsets survive CRLF, isolated CR, emoji and repeated words',async()=>{
 const src=await (await fixture().request('/desktop/desk.js')).text();
 const fn=(name,until)=>new Script(src.slice(src.indexOf('function '+name+'('),src.indexOf(until))+'\n'+name).runInNewContext();
 const range=fn('savedRange','async function newNote('),parts=fn('revisionParts','function compare(');
 for(const [left,mark,right] of [['','🌙','末尾'],['前\r\n行\r🌙','文\r\n文','\r\n後'],['a\r\nb\r','文','']]){
  const norm=s=>s.replace(/\r\n?/g,'\n');
  const before=left+mark+right;
  const {start,end}=range(before,norm(left).length,norm(left+mark).length);
  assert.equal(before.slice(start,end),mark);
  assert.deepEqual([...parts({before_body:before,after_body:left+'別案'+right,selection_start:start,selection_end:end})],[mark,'別案']);
 }
 const bundle=fn('bundleText','const bundleBox=');
 assert.equal(bundle([' 一行目 \n続き ',' 🌙 ',' ']),'1. 一行目 \n続き\n2. 🌙');
});
