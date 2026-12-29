'use strict';
const $=key=>document.getElementById(key);
const el=(c,s='')=>{const d=document.createElement('div');d.className=c;d.textContent=s;return d};
const seconds=t=>(t/1000).toFixed(3);
const tm=t=>t?new Date(t+32400000).toISOString().slice(11,23):'—';
const colors=['#8982e6','#4e3acc','#15b79d'];
let state,localRun=null,timer,busy=false,skew=0,active=false,stopped=false;
const attempted=new Set();
const now=()=>Date.now()+skew;
const bind=t=>({series:state.series,run_id:state.run_id,id:t.id,reply_id:t.reply_id});
const last=()=>state?.turns.at(-1);
async function api(path,body){
 const r=await fetch('/api/hybrid/'+path,body?{method:'POST',headers:{'Content-Type':'application/json','X-D5':'1'},body:JSON.stringify(body),signal:AbortSignal.timeout(18000)}:{cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error(String(r.status));return r.json();
}
function tick(){
 if(!state)return;
 const t=last(),left=Math.max(0,Math.ceil((state.deadline_ms-now())/1000));
 $('notice').textContent=state.preview?'送信は無効です':!state.active?'購読状態を確認してください':state.ended?
  (!t?'準備完了':t.closed_ms?'試験を中止しました':t.step===3&&t.display_ms?'計測完了':t.http!==null&&t.step===1&&(t.http<200||t.http>=300)?'Webhook 受付失敗':'試験時間が終了しました'):
  stopped?'中止処理中':!active?'記録を表示中':!t.reply_ms?(t.first_read_ms?'回答中':'受信待ち')+'　'+Math.max(0,Math.floor((now()-t.created_ms)/1000))+'秒':
  !t.display_ms?'表示を確認中':t.wait_ms?'次の問題を準備中':'継続待機の開始を確認中　残り'+left+'秒';
}
function render(){
 const {turns,ended}=state;
 $('status').textContent=state.preview?'プレビュー':state.active?'●  イベント購読中':'未接続';
 $('start').disabled=!state.ready||busy||active;
 $('stop').disabled=ended||stopped||!state.active;
 const done=turns.filter(t=>t.display_ms);
 $('count').textContent=done.length+' / 3 問　・　Webhook 受付 '+turns.filter(t=>t.http>=200&&t.http<300).length+' 件';
 const max=Math.max(1000,...done.map(t=>t.display_ms-t.created_ms));
 $('rows').replaceChildren();
 for(let i=0;i<3;i++){
  const t=turns[i],r=el('entry'+(i?' warm':'')),role=el('role',(i+1)+'問目');
  role.append(el('pill',i?'継続':'初回'));
  const q=el('q',t?t.question.words.join(' ・ '):i?'前の回答に続けて出題':'Webhook で自動起動');
  const time=el('t',t?.display_ms?seconds(t.display_ms-t.created_ms):'—');
  if(t?.display_ms){const unit=document.createElement('small');unit.textContent='秒';time.append(unit)}
  const track=el('track');
  let label=i?'追加の Webhook なし':'MCP Events';
  if(t){
   const points=[t.created_ms,t.first_read_ms,t.reply_ms,t.display_ms];
   for(let k=1;k<4;k++)if(points[k]){
    const bar=document.createElement('i');bar.style.background=colors[k-1];
    bar.style.width=100*(points[k]-points[k-1])/max+'%';track.append(bar);
   }
   label=t.answer?'回答　'+t.answer+(t.display_ms?'　・　表示確認済み':'　・　保存済み'):ended?'未完了':t.first_read_ms?'質問取得済み':i?'実行中の Codex に送信済み':'Webhook '+(t.http??'送信中');
  }
  r.append(role,q,time,track,el('sub',label));$('rows').append(r);
 }
 let summary='同じ3語選択の課題で、初回と継続時の応答時間を比べます。';
 if(done.length===3){
  const [a,b,c]=done.map(t=>t.display_ms-t.created_ms);
  summary='初回 '+seconds(a)+' 秒　／　継続2問の平均 '+seconds((b+c)/2)+' 秒\n'+
    '初回との差 '+seconds(Math.abs(a-(b+c)/2))+' 秒'+(a>(b+c)/2?'短縮':a<(b+c)/2?'増加':'');
 }else if(turns.length)summary=ended?'途中までの記録です。未確認の問題は集計しません。':active?'画面が隠れている間は次の問題を送りません。':'開始したタブで計測を続けてください。再読み込み時は記録だけを表示します。';
 $('result').textContent=summary;
 $('detail').textContent=turns.length?turns.map(t=>[
  t.step+'問目　'+t.id+'　返信 '+(t.reply_id||'—'),
  '作成 '+tm(t.created_ms)+'　Webhook '+(t.event_id?tm(t.delivered_ms):'なし'),
  '取得 '+tm(t.first_read_ms)+'　保存 '+tm(t.reply_ms)+'　表示確認 '+tm(t.display_ms),
  t.step<3?'次の要求の待機開始 '+tm(t.wait_ms)+'　待機呼び出し '+t.wait_calls+'回':'試験終了後の待機なし'
 ].join('\n')).join('\n\n'):'まだ記録がありません。';
 tick();
}
function problem(){ $('err').hidden=false;$('err').textContent='通信結果を確認できません。要求の自動再送を止めました。現在の記録をご確認ください。';active=false }
async function cycle(start=false){
 if(busy||document.hidden)return;
 clearTimeout(timer);busy=true;$('start').disabled=true;
 let delay=900;
 try{
  if(start){
   $('err').hidden=true;stopped=false;$('notice').textContent='1問目を送信中';
   const res=await api('start',{series:state.series,after:last()?.seq??0});
   localRun=res.request_id;active=true;
  }
  state=await api('state');skew=state.server_ms-Date.now();
  if(state.ended||localRun!==state.turns[0]?.id)active=false;
  render();
  const t=last();
  if(active&&!stopped&&t?.reply_ms&&!t.display_ms&&!document.hidden){
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const item=$('rows').children[t.step-1].querySelector('.sub');
    if(!document.hidden&&!stopped&&item.textContent.includes(t.answer)){
     const rect=item.getBoundingClientRect();
     if(rect.top<0||rect.bottom>innerHeight)item.scrollIntoView({block:'nearest'});
     const b=item.getBoundingClientRect();
     if(item.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))){
      await api('seen',bind(t));delay=100;
     }
    }
  }else if(active&&!stopped&&t?.display_ms&&t.step<3&&t.wait_ms&&!document.hidden&&!attempted.has(t.id)){
    // Keep the agent waiting briefly before a follow-up exists. The gap is outside latency.
    if(now()>=Math.max(t.wait_ms,t.display_ms)+(t.step===1?2200:5000)){
      attempted.add(t.id);await api('next',bind(t));delay=100;
    }
  }else if(state.ended)delay=state.active?0:12000;
 }catch{problem();delay=4000}
 finally{
  busy=false;
  if(state)$('start').disabled=!state.ready||active;
  if(delay&&!document.hidden)timer=setTimeout(()=>cycle(),delay);
 }
}
$('start').onclick=()=>{if(!busy&&state?.ready)cycle(true)};
$('stop').onclick=async()=>{
 if(!state||state.ended||stopped)return;
 stopped=true;active=false;$('stop').disabled=true;
 try{await api('stop',{series:state.series,run_id:state.run_id})}catch{problem()}
 finally{stopped=false;cycle()}
};
document.addEventListener('visibilitychange',()=>{clearTimeout(timer);if(!document.hidden)cycle()});
setInterval(tick,1000);cycle();
