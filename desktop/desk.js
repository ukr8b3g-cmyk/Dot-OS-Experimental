'use strict';
const $=id=>document.getElementById(id);
const all=(sel,el=document)=>Array.from(el.querySelectorAll(sel));
const make=(tag,cls='',text='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el};
const paths={
  stack:'M12 3L2 8l10 5 10-5-10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',x:'M5 5l14 14M5 19L19 5',minus:'M4 12h16',
  expand:'M4 10V4h6m4 16h6v-6M4 4l16 16',plus:'M12 5v14M5 12h14',
  home:'M3 10l9-7 9 7v10H3z M9 20v-7h6v7',folder:'M2 7V5a1 1 0 0 1 1-1h7l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 9h20',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',star:'M12 2l3.1 6.5 7 .9-5.1 5 1.3 7-6.3-3.3-6.3 3.3 1.3-7-5.1-5 7-.9z',
  search:'M18.5 10.5a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16.2 16.3l5.4 5.4',
  sliders:'M3 7h4M11 7h10M3 17h10M17 17h4M11 7a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0M18 17a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0',
  panel:'M3 4h18v16H3zM9 4v16',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  lines:'M4 5h16M4 10h16M4 15h16M4 20h10',list:'M3 5h1M3 12h1M3 19h1M8 5h13M8 12h13M8 19h13',
  more:'M5 12a1 1 0 1 0-2 0 1 1 0 1 0 2 0M13 12a1 1 0 1 0-2 0 1 1 0 1 0 2 0M21 12a1 1 0 1 0-2 0 1 1 0 1 0 2 0',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  cloud:'M7 19h11a4.5 4.5 0 0 0 .5-9A7 7 0 0 0 5 9.5 4.8 4.8 0 0 0 7 19Z',check:'M4 12l5 5L20 6',
  gear:'M10 2h4l1 3 2 .8 2.7-1.1 2 3.6-2.1 2.2v3l2.1 2.2-2 3.6-2.7-1.1-2 .8-1 3h-4l-1-3-2-.8-2.7 1.1-2-3.6 2.1-2.2v-3L2.3 8.3l2-3.6L7 5.8 9 5ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  note:'M5 2h10l4 4v16H5zM9 10h6m-6 4h6m-6 4h3',pen:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',
  spark:'M10.5 3q1 8.5 9 9-8 1.5-9 10Q9 14 1.5 12q8-1.5 9-9ZM19 1v6m-3-3h6M20 16v4m-2-2h4',
  clip:'M20 11L11 20a6 6 0 0 1-8-8l9-9a4.4 4.4 0 0 1 6.2 6.2L9 18a2.4 2.4 0 0 1-3.2-3.5l9-9',
  send:'M21 3L3 10l7 3 3 8zM10 13L21 3',
  bulb:'M9 17h6c0-4 4-4 4-9a7 7 0 1 0-14 0c0 5 4 5 4 9zM10 21h4',
  wand:'M3 18L15 6l3 3L6 21zM12 9l3 3M6 3v5M3.5 5.5h5M19 14v5m-2.5-2.5h5M20 2v3m-1.5-1.5h3',
  upload:'M3 15v5h18v-5M12 3v13M7 8l5-5 5 5',download:'M3 16v4h18v-4M12 3v12M7 10l5 5 5-5',
  refresh:'M20 10A8 8 0 1 0 19 17M20 4v6h-6',picture:'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M16 7h1'
};
function icon(key){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 for(const [name,val] of Object.entries({class:'ico',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(name,val);
 p.setAttribute('d',paths[key]);svg.append(p);return svg;
}
for(const el of all('[data-icon]')){
 el.prepend(icon(el.dataset.icon));
 if(el.title)el.setAttribute('aria-label',el.title);
}
const button=(label,key,action,cls='')=>{
 const b=make('button',cls);b.type='button';b.setAttribute('aria-label',label);
 if(key)b.append(icon(key));b.append(make('span','',label));b.onclick=action;return b;
};
const getPref=k=>{try{return localStorage.getItem('dotos:'+k)}catch{return null}};
const setPref=(k,v)=>{try{localStorage.setItem('dotos:'+k,v)}catch{}};
let toastTimer;
function say(msg){
 clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false;
 toastTimer=setTimeout(()=>$('toast').hidden=true,4400);
}
const fail=e=>say(e?.message||'処理できませんでした。');
window.addEventListener('unhandledrejection',e=>{e.preventDefault();fail(e.reason)});
const reasons={multi_size:'選択した本文の合計が64 KiBを超えています。件数を減らしてください。',edit_size:'6,000文字以内の範囲を選んで「修正を依頼」を押してください。',not_found:'メモまたは修正案が見つかりません。ごみ箱も確認してください。',invalid_permission:'保存先またはメモが変わりました。最新の状態で選び直してください。',invalid:'名前・保存先を確認してください。予約名や記号は使えません。',duplicate:'同じ名前があります。別の名前にしてください。',not_empty:'中のメモを移動してから、ごみ箱に入れてください。',too_large:'メモは1件64 KiBまでです。',stale:'別の画面で更新されました。変更を確認してください。',unavailable:'保存先または500件の上限を確認してください。',subscription_changed:'接続状態が変わりました。',stale_or_busy:'前の回答を待っています。',invalid_turn:'500文字以内の文章を入力してください。',sign_in_required:'再ログインしてください。'};
async function api(path,body,signal) {
 const opts={cache:'no-store',signal:signal||AbortSignal.timeout(25000)};
 if(body)Object.assign(opts,{method:'POST',headers:{'Content-Type':'application/json','X-D5':'1'},body:JSON.stringify(body)});
 const r=await fetch('/api/'+path,opts);
 const data=await r.json().catch(()=>null);
 if(!r.ok||!data)throw Object.assign(new Error(reasons[data?.error]||'接続を確認できません。画面を更新してください。'),{code:data?.error});
 return data;
}
function options(el,entries,selected){
 el.replaceChildren(...entries.map(([id,title])=>new Option(title,id,false,id===selected)));
}
function ask(heading,{message='',field,choices,selected,ok='決定'}={}){
 const d=$('box'), f=$('field'),c=$('choice');
 $('heading').textContent=heading;$('explain').textContent=message;
 f.hidden=field===undefined;f.value=field??'';c.hidden=!choices;options(c,choices||[],selected);
 $('ok').textContent=ok;$('ok').value='ok';$('cancel').onclick=()=>d.close('cancel');
 d.returnValue='';d.showModal();
 if(!f.hidden){f.focus();f.select()}else if(!c.hidden)c.focus();
 return new Promise(resolve=>d.onclose=()=>{
  if(d.returnValue!=='ok')return resolve(null);
  if(choices&&!f.hidden)return resolve({title:f.value.trim(),source:c.value});
  resolve(choices?c.value:f.hidden?true:f.value.trim());
 });
}
function menu(at,entries){
 const m=$('menu');m.replaceChildren();
 for(const row of entries){
  if(!row){m.append(make('hr'));continue}
  const [label,key,fn]=row;
  m.append(button(label,key,()=>{m.hidden=true;return fn()}));
 }
 m.hidden=false;
 const r=at.getBoundingClientRect?.()||{left:at.clientX,bottom:at.clientY};
 m.style.left=Math.max(5,Math.min(innerWidth-m.offsetWidth-6,r.left))+'px';
 m.style.top=Math.max(5,Math.min(innerHeight-m.offsetHeight-8,r.bottom+4))+'px';
 m.querySelector('button')?.focus({preventScroll:true});
}
document.addEventListener('pointerdown',e=>{if(!$('menu').contains(e.target))$('menu').hidden=true});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('menu').hidden=true});
const apps={files:'ファイル',chat:'Codex',editor:'メモ',settings:'設定',picture:'画像ビューア'};
const appIcon={files:'folder',chat:'spark',editor:'note',settings:'gear',picture:'picture'};
const mobile=()=>matchMedia('(max-width:900px)').matches;
let z=1;
function layout(){
 const W=$('space').clientWidth,H=$('space').clientHeight,full=mobile(),g=W>1140?24:16;
 const total=Math.min(1390,W*(W>1180?.90:.96)),side=Math.min(460,Math.max(326,Math.round(total*.345)));
 const main=total-side-g,l=(W-total)/2,h=Math.min(600,Math.round(H*(H<650?.92:.80))),top=Math.round((H-h)*.39);
 function rect(key,x,y,w,h){
  const el=$(key);el.classList.remove('maxed');
  if(full){x=8;y=6;w=W-16;h=H-12}
  Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
 }
 rect('files',l,top,main,h);rect('chat',l+main+g,top,side,h);
 rect('editor',Math.max(6,l+22),Math.min(H-h,top+27),Math.min(main,790),h);
 rect('settings',(W-425)/2,(H-Math.min(H,514))/2,425,Math.min(514,H));
 rect('picture',W*.16,H*.07,W*.68,H*.87);
}
function focusApp(id){
 for(const k in apps)$(k).classList.toggle('focus',k===id);
 if(id)$(id).style.zIndex=++z;
 if(id==='chat')requestAnimationFrame(receipts);
}
function show(id){
 const w=$(id);w.hidden=false;
 if(id==='editor'&&!editing)setEditor(blank());
 if(id==='settings')info();
 focusApp(id);dock();
}
function hide(id){
 $(id).hidden=true;
 const next=Object.keys(apps).filter(k=>!$(k).hidden).sort((a,b)=>+$(b).style.zIndex-$(a).style.zIndex)[0];
 focusApp(next);dock();
}
function dock(){
 for(const el of all('.app[data-open]'))el.classList.toggle('running',!$(el.dataset.open).hidden);
}
function maximize(el){if(!mobile())el.classList.toggle('maxed')}
for(const w of all('.window')){
 const bar=w.querySelector('.drag'),lights=make('div','lights');
 new ResizeObserver(()=>{
  if(w.hidden||mobile()||w.classList.contains('maxed'))return;
  if(w.offsetLeft+w.offsetWidth>$('space').clientWidth)w.style.left=Math.max(0,$('space').clientWidth-w.offsetWidth)+'px';
  if(w.offsetTop+w.offsetHeight>$('space').clientHeight)w.style.top=Math.max(0,$('space').clientHeight-w.offsetHeight)+'px';
 }).observe(w);
 const keys=[['閉じる','x',async()=>{if(w.id==='editor'){if(!await canChange())return;editing=null;dirty=false}hide(w.id)}],['最小化','minus',()=>hide(w.id)],['最大化・元に戻す','expand',()=>maximize(w)]];
 for(const [title,key,action] of keys){
  const b=button(title,key,action);b.lastChild.remove();b.title=title;lights.append(b);
 }
 bar.prepend(lights);
 w.addEventListener('pointerdown',()=>{if(!w.classList.contains('focus'))focusApp(w.id)});
 for(const drag of all('.drag',w)){
  drag.ondblclick=e=>{if(!e.target.closest('button,a'))maximize(w)};
  drag.onpointerdown=e=>{
   if(e.target.closest('button,a')||e.button!==0||mobile()||w.classList.contains('maxed'))return;
   const dx=e.clientX-w.offsetLeft,dy=e.clientY-w.offsetTop;
   drag.setPointerCapture(e.pointerId);
   drag.onpointermove=p=>{
    w.style.left=Math.max(0,Math.min($('space').clientWidth-w.offsetWidth,p.clientX-dx))+'px';
    w.style.top=Math.max(0,Math.min($('space').clientHeight-w.offsetHeight,p.clientY-dy))+'px';
   };
   drag.onlostpointercapture=()=>drag.onpointermove=null;
  };
 }
}
for(const el of all('[data-open]'))el.onclick=()=>show(el.dataset.open);
function transferLights(){
 const w=$('files'),head=w.querySelector('.explorer .top'),side=w.querySelector('aside .top');
 const lights=w.querySelector('.lights');
 const dest=getComputedStyle(w.querySelector('aside')).display==='none'?head:side;
 if(lights.parentNode!==dest)dest.prepend(lights);
}
new ResizeObserver(transferLights).observe($('files'));
function restoreLayout(){layout();show('chat');show('files')}
window.addEventListener('resize',layout);
$('reset').onclick=restoreLayout;
const appMenu=()=>Object.entries(apps).map(([k,name])=>[name,appIcon[k],()=>show(k)]);
$('brand').onclick=()=>menu($('brand'),appMenu());
$('windowMenu').onclick=()=>menu($('windowMenu'),[...appMenu(),null,['配置を戻す','panel',restoreLayout],['デスクトップを表示','picture',()=>Object.keys(apps).forEach(hide)]]);
function theme(t){
 if(!['0','1','2'].includes(t))t='0';
 document.body.style.setProperty('--tone','var(--t'+t+')');
 all('[data-theme]').forEach(b=>b.classList.toggle('chosen',b.dataset.theme===t));
}
for(const b of all('[data-theme]')){
 b.style.setProperty('--filter','var(--t'+b.dataset.theme+')');
 b.onclick=()=>{theme(b.dataset.theme);setPref('wallpaper',b.dataset.theme)};
}
const fmt=(t,opts={})=>new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',...opts});
function clock(){
 const now=Date.now();
 $('clock').textContent=(innerWidth<570?'':fmt(now,{month:'short',day:'numeric',weekday:'short'})+'  ')+fmt(now,{hour:'2-digit',minute:'2-digit'});
 $('clock').title=fmt(now)+' JST';
}
clock();setInterval(clock,10000);theme(getPref('wallpaper'));

// Files and notes
const guide=['Dot OS へようこそ','','「複数メモ」で名前と本文を検索できます。フォルダを選んで「表示中を選択」するか、必要な資料にチェックを入れます。2〜20件、合計64 KiBまで。比較・要約・統合のどれかを選んで依頼し、回答は新しいメモとして保存できます。','','「ファイル操作」で保存先を指定し、新規フォルダや最大5件のメモを作成できます。「メモを読む」では、保存済みのメモを1件選んで質問できます。通常の送信ではファイルを変更しません。','「修正案」では、選んだメモの変更点を比較できます。適用するまでは原文を維持します。「修正履歴」から原文を復元したり、別名で保存したりできます。','','ファイルを1回クリックすると開きます。新しいメモは「新規」から作成し、保存ボタンか Ctrl + S で保存できます。','メモの一部を選び「Codex に相談」を押すと、選択した部分をメッセージ欄に挿入します。送信前に編集できます。','回答下の「メモに保存」で、回答を新しいメモとして残せます。','','Codex は直近3件の自由入力を文脈に使います。1件ずつ、500文字以内で送信してください。','ごみ箱からはいつでも復元できます。ファイルはこの本人用サイトに保存されます。','画面下のアイコンでアプリを切り替えます。設定から壁紙を変更できます。'].join('\n');
const builtins=[
 ['projects','プロジェクト','folder','blue'],['notes','メモ','folder','purple'],['docs','資料','folder','mint'],
 ['guide','はじめに.md','note'],['wall','夕凪.svg','image'],['report','通信レポート.txt','note']
].map(([id,title,kind,color])=>({id,title,kind,color,parent:'home',fixed:true}));
const locations=[['home','マイファイル','home'],['recent','最近使った項目','history'],['star','お気に入り','star'],['trash','ごみ箱','trash']];
const randId=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');
let files=[],where='home',back=[],ahead=[],editing=null,dirty=false,saving=false,mode=getPref('layout')==='list'?'list':'grid',sort='date',epoch=0;
const folders=()=>[...builtins,...files].filter(f=>!f.trash&&f.kind==='folder');
const folderLabel=f=>f.parent==='home'?f.title:(builtins.find(b=>b.id===f.parent)?.title||'')+' / '+f.title;
const choices=()=>[['home','マイファイル'],...folders().map(f=>[f.id,folderLabel(f)])];
const target=()=>folders().some(f=>f.id===where)?where:'home';
const autoTitle=(name,dir)=>{
 const exists=n=>[...builtins,...files].some(f=>f.parent===dir&&!f.trash&&f.title.toLowerCase()===n.toLowerCase());
 let n=1,title=name;
 while(exists(title))title=name.replace(/(\.[^.]+)?$/,s=>' ('+(++n)+')'+s);
 return title;
};
function blank(name='無題.txt',body='',dir=target()){
 return {id:randId(),rev:0,kind:'note',parent:dir,title:autoTitle(name,dir),body,star:0,trash:0};
}
async function refresh(){
 const rev=++epoch,d=await api('desk/files');
 if(epoch!==rev)return;
 files=d.items;$('disk').textContent=d.preview?'一時保存':'クラウド保存';
 if(editing&&!dirty)options($('parent'),choices(),editing.parent);
 render();
}
function go(id,push=true){
 if(push&&id!==where){back.push(where);ahead=[]}
 where=id;$('find').hidden=true;$('query').value='';show('files');render();$('items').scrollTop=0;
}
$('back').onclick=()=>{if(back.length){ahead.push(where);go(back.pop(),false)}};
$('forward').onclick=()=>{if(ahead.length){back.push(where);go(ahead.pop(),false)}};
$('bin').onclick=()=>go('trash');
function search(){show('files');$('find').hidden=false;$('query').focus();render()}
$('search').onclick=$('quick').onclick=search;$('query').oninput=render;
$('findEnd').onclick=()=>go(where);
$('layout').onclick=()=>{mode=mode==='grid'?'list':'grid';setPref('layout',mode);render()};
function report(s){
 if(!s)return '接続を確認中です。時間をおいて開いてください。';
 return ['Dot OS　通信レポート',fmt(Date.now())+' JST','','Codex　'+(s.active?'接続中':'未接続'),'要求　'+s.summary.requests+' 件','回答　'+s.summary.replies+' 件','表示確認　'+s.summary.displayed+' 件','','最近の自由入力（作成から画面表示まで）',...s.turns.map(t=>fmt(t.created_ms)+'　'+(t.continued?'継続':'通常起動')+'　'+(t.display_ms?((t.display_ms-t.created_ms)/1000).toFixed(3)+' 秒':'表示未確認'))].join('\n');
}
async function loadFile(f){
 if(f.fixed){
  const body=f.id==='guide'?guide:report(await api('desk/chat'));
  return {...blank(f.title,body,'docs'),template:true};
 }
 const data=await api('desk/file?id='+f.id);
 if(data.rev!==f.rev){await refresh();throw Error(reasons.stale)}
 return data;
}
async function persist(doc){
 const result=await api('desk/file',doc);
 Object.assign(doc,result);
 files=[{...doc,body:undefined,bytes:new Blob([doc.body]).size},...files.filter(f=>f.id!==doc.id)];
 epoch++;render();
}
async function newFolder(){
 const title=await ask('新規フォルダ',{field:'',message:'マイファイルの直下に作成します。',ok:'作成'});
 if(!title)return;
 await persist({...blank(title,'','home'),title,kind:'folder'});go('home');
}
function thumb(f){
 const el=make('div','thumb');
 if(f.kind==='folder')el.append(make('div','folder '+(f.color||'amber')));
 else if(f.kind==='image'){
  const img=make('img','land');img.src='/desktop/dusk.svg';img.alt='';el.append(img);
 }else{
  const ext=f.title.includes('.')?f.title.split('.').pop().toUpperCase().slice(0,4):'TXT';
  const p=make('div','paper');p.append(make('b',f.id==='report'?'report':ext==='MD'?'md':'',ext));el.append(p);
 }
 return el;
}
function render(){
 const fs=folders(),nav=$('folders'),root=locations.find(([id])=>id===where);
 if(!root&&!fs.some(f=>f.id===where)){where='home';return render()}
 const q=$('query').value.trim().toLowerCase(),bin=where==='trash';
 const places=locations.concat(fs.map(f=>[f.id,folderLabel(f),'folder']));
 $('place').textContent=q?'検索結果':places.find(a=>a[0]===where)[1];
 nav.replaceChildren();
 for(const [id,name,key] of places){
  if(id==='projects')nav.append(make('h3','','フォルダ'));
  const b=button(name,key,()=>go(id),where===id?'chosen':'');b.title=name;
  if(key==='folder'){
   const f=fs.find(v=>v.id===id);b.firstChild.setAttribute('stroke','var(--deep)');b.classList.add(f.color||'amber');
   b.oncontextmenu=e=>{e.preventDefault();itemMenu(f,e)};
  }
  nav.append(b);
 }
 $('locations').onclick=()=>menu($('locations'),places.map(([id,name,key])=>[name,key,()=>go(id)]));
 $('back').disabled=!back.length;$('forward').disabled=!ahead.length;
 $('layout').replaceChildren(icon(mode==='grid'?'list':'grid'));
 $('layout').title=mode==='grid'?'リスト表示':'アイコン表示';
 let items=[...builtins,...files].filter(f=>!!f.trash===bin);
 if(q)items=items.filter(f=>f.title.toLowerCase().includes(q));
 else if(where==='recent')items=items.filter(f=>!f.fixed&&f.kind==='note');
 else if(where==='star')items=items.filter(f=>f.star);
 else if(!bin)items=items.filter(f=>f.parent===where);
 if(sort==='name'&&where!=='recent')items.sort((a,b)=>a.title.localeCompare(b.title,'ja'));
 const area=$('items');area.replaceChildren();
 for(const [group,subset] of [['フォルダ',items.filter(f=>f.kind==='folder')],['ファイル',items.filter(f=>f.kind!=='folder')]]){
  if(!subset.length)continue;
  const wrapper=make('div',mode);area.append(make('div','group',group),wrapper);
  for(const f of subset){
   const b=button(f.title,null,()=>openItem(f),'open'),cell=make('div','item');
   b.firstChild.className='name';b.prepend(thumb(f));b.title=f.title;
   const meta=f.kind==='folder'?[...builtins,...files].filter(x=>x.parent===f.id&&!x.trash).length+'項目':(f.fixed?'Dot OS':fmt(f.updated,{month:'numeric',day:'numeric'}));
   b.append(make('span','meta',meta));cell.append(b);
   if(f.star){const star=make('i','fave');star.append(icon('star'));cell.append(star)}
   const more=button(f.title+' の操作','more',()=>itemMenu(f,more),'opts');more.lastChild.remove();
   cell.append(more);cell.oncontextmenu=e=>{e.preventDefault();itemMenu(f,e)};
   wrapper.append(cell);
  }
 }
 if(!items.length)area.append(make('p','empty',q?'一致する項目はありません':bin?'ごみ箱は空です':where==='star'?'項目のメニューからお気に入りに追加できます':where==='recent'?'保存したメモがここに表示されます':'「新規」からメモを作成できます'));
 $('count').textContent=items.length+'項目';
}
async function openItem(f){
 if(f.trash)return ask('ごみ箱から復元',{message:f.title,ok:'復元する'}).then(yes=>yes&&change(f,'restore'));
 if(f.kind==='folder')return go(f.id);
 if(f.kind==='image')return show('picture');
 if(editing?.id===f.id&&(dirty||editing.rev===f.rev))return show('editor');
 if(await canChange())setEditor(await loadFile(f));
}
async function change(f,op){
 if(editing?.id===f.id&&(dirty||saving)){show('editor');return say('先にメモを保存してください。')}
 const doc=await loadFile(f);
 if(op==='rename'){
  const title=await ask('名前を変更',{field:doc.title});if(!title)return;doc.title=title;
 }else if(op==='star')doc.star=1-doc.star;
 else if(op==='move'){
  const parent=await ask('移動先',{choices:choices(),selected:doc.parent,ok:'移動'});if(!parent)return;doc.parent=parent;
 }else if(op==='restore'){
  if(!choices().some(([id])=>id===doc.parent))doc.parent='home';
  doc.title=autoTitle(doc.title,doc.parent);doc.trash=0;
 }else if(op==='trash')doc.trash=1;
 await persist(doc);
 if(editing?.id===doc.id){
  if(doc.trash){editing=null;hide('editor')}else setEditor(doc,false);
 }
 if(doc.kind==='folder'&&!dirty&&editing)options($('parent'),choices(),editing.parent);
 if(op==='trash'||op==='restore')say(op==='trash'?'ごみ箱に移動しました':'復元しました');
}
function itemMenu(f,at){
 if(f.trash)return menu(at,[['復元する','refresh',()=>change(f,'restore')]]);
 const rows=[['開く',f.kind==='folder'?'folder':'note',()=>openItem(f)]];
 if(!f.fixed){
  rows.push([f.star?'お気に入りから外す':'お気に入りに追加','star',()=>change(f,'star')],['名前を変更','pen',()=>change(f,'rename')]);
  if(f.kind==='note')rows.push(['移動','folder',()=>change(f,'move')]);
 }
 if(f.kind==='folder')rows.push(['複数メモ','stack',()=>openMulti(f.id)]);
 if(f.kind==='note')rows.push(['ダウンロード','download',async()=>download(await loadFile(f))]);
 if(!f.fixed)rows.push(null,['ごみ箱に移動','trash',()=>change(f,'trash')]);
 menu(at,rows);
}
function download(doc){
 const a=make('a');a.href=URL.createObjectURL(new Blob([doc.body],{type:'text/plain;charset=utf-8'}));
 a.download=/\.(txt|md|markdown|log|csv|json)$/i.test(doc.title)?doc.title:doc.title+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
async function canChange(){
 if(saving)return false;
 return !dirty||await ask('未保存の変更があります',{message:'今のメモの変更を破棄しますか？',ok:'変更を破棄'});
}
function setEditor(doc,open=true){
 editing=doc;dirty=!!(!doc.rev&&doc.body&&!doc.template);
 $('title').value=doc.title;$('body').value=doc.body;
 options($('parent'),choices(),doc.parent);
 if(open){show('editor');$('body').focus()}
 label();
}
function label(){
 $('revise').hidden=$('revisions').hidden=!editing?.rev;
 $('revise').disabled=dirty||saving;
 selectionLabel();
 $('saved').textContent=(saving?'保存中…':dirty?'未保存':editing?.rev?'保存済み':editing?.template?'保存すると複製':'新規メモ')+' ・ '+Array.from($('body').value).length+'文字';
}
function selectionLabel(){
 const body=$('body'),selected=body.selectionStart!==body.selectionEnd;
 $('reviseText').textContent=selected?'選択を修正':'修正を依頼';
 $('revise').title=dirty?'先にメモを保存してください':selected?'選択範囲だけの修正案を依頼':'本文の一部を選ぶと、その範囲だけ修正できます';
}
$('body').addEventListener('selectionchange',selectionLabel);
$('body').addEventListener('select',selectionLabel);
// A textarea collapses CRLF to LF, but offsets refer to the saved, unnormalized note.
function savedRange(raw,start,end){
 const offset=pos=>{
  let i=0;
  for(let j=0;j<pos;j++){
   if(raw[i]==='\r'&&raw[i+1]==='\n')i++;
   i++;
  }
  return i;
 };
 return {start:offset(start),end:offset(end)};
}
async function newNote(name,body,parent){
 if(!await canChange())return;
 setEditor(blank(name,body,parent));
 if(!body){$('title').select();$('title').focus()}
}
for(const id of ['title','body','parent'])$(id).oninput=()=>{dirty=true;label()};
const draft=()=>({...editing,title:$('title').value.trim(),parent:$('parent').value,body:$('body').value});
async function save(){
 if(saving||!editing)return;
 const doc=draft();
 if(!doc.title)return say('ファイル名を入力してください。');
 delete doc.template;
 saving=true;label();
 try{
  await persist(doc);const current=draft();editing=doc;
  dirty=['title','body','parent'].some(k=>current[k]!==doc[k]);
  if(!dirty)$('title').value=doc.title;
  say('保存しました');
 }catch(e){
  if(e.code==='stale'){
   if(await ask('別のタブで更新されています',{message:'この内容を別のメモとして残しますか？',ok:'別名で保存'})){
    await refresh();const copy=blank(doc.title,doc.body,doc.parent);
    await persist(copy);const latest=draft();editing=copy;
    dirty=['title','body','parent'].some(k=>latest[k]!==doc[k]);if(latest.title===doc.title)$('title').value=copy.title;
    say('別のメモに保存しました');
   }
  }else throw e;
 }finally{saving=false;label()}
}
$('save').onclick=save;
$('download').onclick=()=>download(draft());
$('toChat').onclick=()=>{
 const t=$('body');insertText(t.value.slice(t.selectionStart,t.selectionEnd)||t.value);
};
window.addEventListener('beforeunload',e=>{if(dirty||saving){e.preventDefault();e.returnValue=''}});
async function readFile(f){
 if(!f)return;
 if(f.size>65536||!/[.](md|markdown|txt|json|csv|log)$/i.test(f.name))return say('64 KiB 以内の TXT・MD・JSON・CSV・LOG を選んでください。');
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())}catch{return say('UTF-8 のテキストを選んでください。')}
 await newNote(f.name,text);if(editing?.body===text)say('読み込みました。内容を確認して保存してください。');
}
$('import').onclick=()=>$('picker').click();
$('picker').onchange=()=>{const f=$('picker').files[0];$('picker').value='';return readFile(f)};
$('items').ondragover=e=>{e.preventDefault();$('items').classList.add('drop')};
$('items').ondragleave=()=>$('items').classList.remove('drop');
$('items').ondrop=e=>{e.preventDefault();$('items').classList.remove('drop');return readFile(e.dataTransfer.files[0])};
const createMenu=()=>[['新規メモ','note',()=>newNote()],['新規フォルダ','folder',newFolder],['テキストを読み込む','upload',()=>$('picker').click()]];
$('add').onclick=()=>menu($('add'),createMenu());
$('fileMenu').onclick=()=>menu($('fileMenu'),[...createMenu(),null,['マイファイル','home',()=>go('home')]]);
const viewMenu=()=>[['名前順',sort==='name'?'check':'lines',()=>{sort='name';render()}],['更新順',sort==='date'?'check':'history',()=>{sort='date';render()}],['一覧を更新','refresh',refresh]];
$('viewMenu').onclick=()=>menu($('viewMenu'),[...viewMenu(),['壁紙を変更','picture',()=>show('settings')]]);
$('more').onclick=()=>menu($('more'),viewMenu());
$('help').onclick=()=>openItem(builtins.find(f=>f.id==='guide'));

// Reuse the live D5 subscription. There is no subscription management here.
let chatState=null,watchController=null,pollTimer=0,posting=false,historyOpen=false,checking=0,signature='',clockOffset=0;
const noted=new Set();
function info(){
 const rows=['Dot OS  7.0  ・  本人用','保存先　'+(chatState?.preview?'プレビュー用の一時領域':'このサイトの D1（Library とは別）'),'メモ　各64 KiBまで、フォルダと合計500件'];
 if(chatState){
  rows.push('Codex　'+(chatState.active?'接続中':'未接続')+'　／　直近3件の会話を参照');
  if(chatState.expires_ms)rows.push('現在の購読期限　'+fmt(chatState.expires_ms)+' JST');
 }
 $('info').textContent=rows.join('\n');
}
function insertText(text){
 if(!text?.trim())return say('挿入する文章がありません。');
 const prompt=$('prompt'),v=prompt.value;
 const next=v+(v&&!v.endsWith('\n')?'\n':'')+text;
 if(next.length>500)return say('合計500文字以内になるよう、メモの一部を選択してください。');
 show('chat');prompt.value=next;prompt.focus();updateComposer();
}
$('attach').onclick=async()=>{
 const notes=files.filter(f=>!f.trash&&f.kind==='note');
 if(!notes.length)return say('メモを保存してから選んでください。');
 const id=await ask('保存したメモを挿入',{message:'本文をチャット欄に挿入します。送信前に編集できます。',choices:notes.map(f=>[f.id,f.title+'  ·  '+choices().find(a=>a[0]===f.parent)?.[1]]),ok:'挿入'});
 if(id)insertText((await loadFile(notes.find(f=>f.id===id))).body);
};
for(const el of all('[data-prompt]'))el.onclick=()=>insertText(el.dataset.prompt+'\n');
function updateComposer(){
 if($('multiBox').open)multiState();
 const t=$('prompt').value;
 $('letters').textContent=t.length+' / 500';
 $('send').disabled=!chatState?.ready||posting||!t.trim()||t.length>500;
}
$('prompt').oninput=updateComposer;
$('history').onclick=()=>{historyOpen=!historyOpen;drawHistory();poll()};
function drawHistory(){
 const area=$('talk'),turns=chatState?.turns||[];
 $('intro').hidden=historyOpen;area.hidden=!historyOpen;
 $('history').classList.toggle('active',historyOpen);
 $('history').title=historyOpen?'ホームに戻る':'会話履歴';
 const key=JSON.stringify(turns.map(t=>[t.id,t.reply_id,t.waiting,t.http,t.expired,t.display_ms,t.proposal,!!t.first_read_ms]));
 if(!historyOpen||key===signature){if(historyOpen)receipts();return}
 const keepScroll=area.scrollTop,keepPosition=!!area.childElementCount&&area.scrollHeight-area.scrollTop-area.clientHeight>30&&area.lastElementChild?.dataset.latest===turns[0]?.id;
 signature=key;area.replaceChildren();
 if(!turns.length)area.append(make('p','empty','まだ会話はありません'));
 for(const t of [...turns].reverse()){
  const q=make('p','question',t.question);
  const head=make('div','stamp');head.append(icon('spark'),make('span','','Codex'),make('time','',fmt(t.reply_ms||t.created_ms,{hour:'2-digit',minute:'2-digit'})));
  if(t.desktop)head.insertBefore(make('span','mode',(t.continued?'継続':'通常起動')+(t.display_ms?' · '+((t.display_ms-t.created_ms)/1000).toFixed(1)+'秒':'')),head.lastChild);
  if(t.desktop&&t.first_read_ms&&t.reply_ms){
   const parts=[['受信まで',t.first_read_ms-t.created_ms],['受信から保存',t.reply_ms-t.first_read_ms]];
   if(t.display_ms)parts.push(['保存から表示確認',t.display_ms-t.reply_ms]);
   head.title=parts.map(([name,ms])=>name+' '+(ms/1000).toFixed(2)+'秒').join(' ／ ');
  }
  const stage=t.first_read_ms?'Codex が回答を作成中です…':'Codex の受信を待っています…';
  const p=make('p','answer',t.answer||(t.waiting?stage:t.expired?'10分以内に回答を確認できませんでした。':'通知の受付を確認できませんでした。'));
  area.append(q);
  if(t.batch_count)area.append(make('p','fileScope','まとめて質問　'+t.batch_count+'問'));
  if(t.file?.mode==='multi')area.append(sourceList(t.file));
  else if(t.file)area.append(make('p','fileScope',t.file.mode==='edit'?(t.file.scope==='selection'?'選択範囲の修正案　':'修正案　')+t.file.title+'　v'+t.file.rev:t.file.mode==='read'?'読み取り　'+t.file.title:'新規作成　'+t.file.destination+(t.file.folder?' / '+t.file.folder:'')+'　メモ '+t.file.count+'件'));
  area.append(head,p);
  if(t.reply_id&&t.answer){
   p.dataset.answer=t.id;
   if(t.proposal){
    const caption={pending:'修正案を確認',applied:'適用済みの変更を見る',restored:'復元済みの変更を見る'}[t.proposal];
    const box=make('div','deliveries');
    box.append(button(caption,'pen',()=>reviewNote(t.file.id,t.id)));area.append(box);
   }else if(t.receipt)area.append(linksFor(t.receipt));
   else if(t.file?.mode==='multi')area.append(button('新しいメモに保存','note',()=>saveMulti(t).catch(fail),'saveReply'));
   else area.append(button('メモに保存','note',async()=>{
    const name=await ask('回答をメモに保存',{field:autoTitle('Codex の回答.txt','notes'),message:'「メモ」フォルダに保存します。',ok:'保存'});
    if(name){const doc=blank(name,t.answer,'notes');await persist(doc);say(doc.title+' を保存しました')}
   },'saveReply'));
  }
 }
 if(turns.length)area.lastElementChild.dataset.latest=turns[0].id;
 area.scrollTop=keepPosition?keepScroll:area.scrollHeight;
 requestAnimationFrame(()=>requestAnimationFrame(receipts));
}
async function receipts(){
 if(!historyOpen||document.hidden||$('chat').hidden||!chatState)return;
 const view=$('talk').getBoundingClientRect();
 for(const t of chatState.turns){
  if(!t.reply_id||t.display_ms||noted.has(t.id))continue;
  const el=all('[data-answer]',$('talk')).find(el=>el.dataset.answer===t.id);
  if(!el||el.textContent!==t.answer)continue;
  const rect=el.getBoundingClientRect(),top=Math.max(rect.top,view.top),bottom=Math.min(rect.bottom,view.bottom);
  if(bottom<=top||!el.contains(document.elementFromPoint(rect.left+rect.width/2,(top+bottom)/2)))continue;
  noted.add(t.id);
  try{await api('seen',{id:t.id,reply_id:t.reply_id});if(t.desktop&&!posting)schedule(200)}
  catch{noted.delete(t.id);say('表示の記録を確認できませんでした。')}
 }
}
$('talk').addEventListener('scroll',()=>requestAnimationFrame(receipts));
function status(){
 const s=chatState;
 if(posting){$('msgState').textContent='送信中…';return}
 const latest=s?.turns[0];
 const now=Date.now()+clockOffset;
 const left=s?.warm_valid_ms>now?Math.ceil((s.warm_until_ms-now)/1000):0;
 let message='直近3件の会話を参照　·　Ctrl + Enter で送信';
 if(!s)message='接続を確認中…';
 else if(s.preview)message='プレビューでは送信できません';
 else if(!s.active)message='Codex 未接続・履歴とメモを利用できます';
 else if(latest?.waiting)message=(latest.first_read_ms?'受信済み・作成中　':'受信待ち　')+Math.max(0,Math.floor((Date.now()+clockOffset-latest.created_ms)/1000))+' 秒';
 else if(!s.ready)message='ほかのリクエストを処理中です';
 else if(left>0)message='継続受付中　残り '+left+' 秒　·　あと '+(3-latest.step)+' 件';
 else if(latest?.desktop&&latest.reply_ms)message='次の送信で自動起動　·　直近3件を参照';
 else if(mobile())message='直近3件の会話を参照';
 $('msgState').textContent=message;
}
function schedule(ms,watch=false){
 clearTimeout(pollTimer);
 if(!document.hidden)pollTimer=setTimeout(()=>poll(watch),ms);
}
function stopWatch(){
 clearTimeout(pollTimer);checking++;
 watchController?.abort();watchController=null;
}
async function poll(watch=false){
 if(posting||document.hidden)return;
 stopWatch();
 const gen=checking,last=chatState?.turns[0];
 const follow=watch&&last?.desktop&&last.waiting;
 try{
  let path='desk/chat',signal;
  if(follow){
   path+='?watch='+encodeURIComponent(last.id)+'&read='+(last.first_read_ms?1:0);
   watchController=new AbortController();
   signal=AbortSignal.any([watchController.signal,AbortSignal.timeout(15000)]);
  }
  const data=await api(path,null,signal);
  if(gen!==checking)return;
  watchController=null;
  clockOffset=data.server_ms-Date.now();
  if(follow&&data.watch===last.id){
   if(last.first_read_ms!==data.first_read_ms){
    last.first_read_ms=data.first_read_ms;drawHistory();status();
   }
   schedule(40,true);
   return;
  }
  const next=data.turns[0];
  chatState=data;
  $('connection').classList.toggle('on',data.active);
  $('connLabel').textContent=data.preview?'プレビュー':data.active?'Codex 購読中':'未接続';
  if(next?.waiting||next?.reply_id&&(last?.waiting||(!last&&!next.display_ms)))historyOpen=true;
  if(next?.reply_id&&last?.waiting&&($('chat').hidden||mobile()&&!$('chat').classList.contains('focus')))say('Codex から回答が届きました');
  drawHistory();updateComposer();status();info();
  if(next?.receipt&&last?.reply_id!==next.reply_id){
   refresh().then(()=>{
    if(!mobile()&&last?.waiting&&!$('files').hidden&&!dirty&&$('find').hidden){
     const dest=next.receipt.parent;
     if(choices().some(([id])=>id===dest))go(dest);
    }
   }).catch(fail);
  }
  const starting=data.ready&&next?.desktop&&next.step<3&&next.reply_ms&&data.server_ms-next.reply_ms<7000&&!data.warm_until_ms;
  if(data.active&&next?.waiting&&next.desktop)schedule(40,true);
  else if(data.warm_valid_ms)schedule(Math.max(600,Math.min(4000,data.warm_valid_ms-data.server_ms-400)));
  else schedule(!data.active?45000:!data.ready||starting?850:45000);
 }catch{
  if(gen!==checking)return;
  watchController=null;
  if(follow){schedule(400);return}
  $('connLabel').textContent='接続確認中';$('connection').classList.remove('on');
  $('send').disabled=true;$('msgState').textContent='通信を確認中です。自動再送はしません。';
  if(chatState)chatState.ready=false;
  schedule(8000);
 }
}
setInterval(()=>{if(chatState?.turns[0]?.waiting||chatState?.warm_until_ms)status()},1000);
// File operations have their own explicit submit. Ordinary conversation carries no grant.
const op=$('fileOps'),opForm=$('opForm');
let opSeq,opSources,opDestinations,fromEditor,opRange;
const reading=()=>opForm.elements.op.value!=='create';
function opDisplay(){
 const read=reading(),edit=opForm.elements.op.value==='edit',dest=$('opParent').value;
 $('writes').hidden=read;$('reads').hidden=!read;
 $('opFolder').disabled=!['home','projects','docs','notes'].includes(dest);
 if($('opFolder').disabled)$('opFolder').value='';
 $('opText').placeholder=edit?'例　意味を変えずに、箇条書きで読みやすくして':read?'例　このメモの要点を3行でまとめて':'例　夜の都市をテーマに動画用プロンプトを作って';
 $('opScope').textContent=opRange?'選択した部分だけを渡します。「適用」を押すまで原文は変わりません。':edit?'保存済みの本文を今回だけ渡します。修正案を見て「適用」を押すまで原文は変わりません。上限は原文・修正案ともに6,000文字です。':read?'選んだメモの保存済み本文を今回だけ渡します。編集や削除は行いません。':'指定した場所に新規作成します。同名の項目があれば全件を取り消します。';
 $('opSend').textContent=edit?'修正案を依頼':read?'読み取りを依頼':'作成を依頼';
 $('opSend').disabled=read&&!$('opSource').value;
 $('opError').hidden=true;
}
async function fileDialog(mode='create',selected=null){
 if(posting||!chatState?.ready)return say('前の回答または接続をお待ちください。');
 let range=null,excerpt='';
 if(selected){
  const el=$('body');
  if(dirty||saving||selected!==editing||selected.body.replace(/\r\n?/g,'\n')!==el.value)return say(reasons.stale);
  if(el.selectionStart!==el.selectionEnd){
   range=savedRange(selected.body,el.selectionStart,el.selectionEnd);
   excerpt=selected.body.slice(range.start,range.end);
   if(!excerpt.trim()||!excerpt.isWellFormed())return say('文字の途中や空白だけの選択は修正できません。');
  }
  if((range?excerpt:selected.body).length>6000)return say(reasons.edit_size);
 }else{
  try{await refresh()}catch(e){return fail(e)}
 }
 if(op.open||posting||!chatState?.ready)return;
 opSeq=chatState.next_seq;fromEditor=!!selected;opRange=range;
 $('opSwitch').hidden=!!range;$('opSelection').hidden=!range;
 $('opSource').disabled=!!range;
 $('selectionCount').textContent=range?'修正する範囲　'+Array.from(excerpt).length+'文字':'';
 $('selectionText').textContent=excerpt;
 const prompt=selected?'':$('prompt').value,t=prompt.normalize('NFKC');
 opForm.elements.op.value=mode;
 opDestinations=choices().map(([id,name])=>({id,name,rev:files.find(f=>f.id===id)?.rev||0}));
 const dest=opDestinations.find(f=>f.id!=='home'&&t.includes(f.name+'フォルダ'))?.id||
    (t.includes('プロジェクト')?'projects':target()==='home'?'notes':target());
 options($('opParent'),opDestinations.map(f=>[f.id,f.name]),dest);
 $('opFolder').value=t.match(/[「『]([^」』]{1,96})[」』](?:という|の)?フォルダ/)?.[1]||'';
 const n=t.match(/(?:^|[^\d])([1-5])(?:件|種類|個|つ|本|枚)/)?.[1]||(/フォルダ/.test(t)&&!/メモ|ファイル|テンプレート|プロンプト/.test(t)?'0':'1');
 options($('opCount'),[1,2,3,4,5,0].map(i=>[String(i),i?i+'件':'フォルダのみ']),n);
 opSources=files.filter(f=>!f.trash&&f.kind==='note');
 const sources=opSources.map(f=>[f.id,f.title+'　·　'+opDestinations.find(d=>d.id===f.parent)?.name]);
 options($('opSource'),[['',sources.length?'メモを選択してください':'保存済みのメモがありません'],...sources],selected?.id||'');
 if(selected&&!opSources.some(f=>f.id===selected.id&&f.rev===selected.rev))return say(reasons.stale);
 $('opText').value=prompt;$('opPlain').hidden=!prompt.trim();opDisplay();op.showModal();
 $('opText').focus();
}
$('fileAction').onclick=()=>fileDialog();
$('revise').onclick=()=>fileDialog('edit',editing);
op.onclose=()=>{opRange=null;$('selectionText').textContent=''};
$('revisions').onclick=()=>reviewNote(editing.id);
$('opCancel').onclick=()=>op.close();
opForm.onchange=e=>{if(e.target.name==='op'||e.target.id==='opParent'||e.target.id==='opSource')opDisplay()};
$('opPlain').onclick=()=>{if($('opText').value.trim()){op.close();sendChat($('opText').value)}};
opForm.onsubmit=e=>{
 e.preventDefault();
 const error=message=>{$('opError').textContent=message;$('opError').hidden=false};
 if(posting||!chatState?.ready||chatState.next_seq!==opSeq)return error('会話が更新されました。閉じてからもう一度お試しください。');
 let text=$('opText').value.trim(),file;
 if(opRange&&(opForm.elements.op.value!=='edit'||$('opSource').value!==editing?.id))return error('対象のメモを開き直してください。');
 if(reading()){
  const source=opSources.find(f=>f.id===$('opSource').value);
  if(!source)return error('メモを選択してください。');
  if(opForm.elements.op.value==='edit'){
   if(!text)return error('どのように修正するか入力してください。');
   if(editing?.id===source.id&&(dirty||saving||editing.rev!==source.rev))return error('編集中の変更を保存するか、最新のメモを開き直してください。');
  }
  file={mode:opForm.elements.op.value,id:source.id,rev:source.rev,...opRange};
  if(!text)text='このメモの要点を簡潔にまとめてください。';
 }else{
  const dest=opDestinations.find(f=>f.id===$('opParent').value);
  const folder=$('opFolder').value.trim(),count=Number($('opCount').value);
  if(!dest||(!count&&!folder))return error('新しいフォルダ名を入力してください。');
  if(folder&&(/[\\/:*?"<>|]/.test(folder)||/^\.+$/.test(folder)))return error('使用できないフォルダ名です。');
  if(folder&&autoTitle(folder,dest.id)!==folder)return error('同名の項目があります。別の名前を指定してください。');
  if(count&&!text)return error('メモのテーマや内容を入力してください。');
  file={mode:'create',parent:dest.id,rev:dest.rev,folder,count};
  if(!text)text='指定したフォルダを作成してください。';
 }
 op.close();show('chat');sendChat(text,file);
};
function linksFor(receipt){
 const box=make('div','deliveries');
 for(const item of receipt.items)box.append(button(item.title,item.kind==='folder'?'folder':'note',async()=>{
  await refresh();
  const f=files.find(f=>f.id===item.id&&!f.trash);
  if(!f)return say('現在この項目は開けません。');
  await openItem(f);
 }));
 return box;
}

// Bundles have a separate draft and submit only a text request.
function bundleText(fields){
 return fields.map(s=>s.trim()).filter(Boolean).map((s,i)=>(i+1)+'. '+s).join('\n');
}
const bundleBox=$('bundleBox'),bundleInputs=all('textarea',bundleBox);
let bundleSeq;
function bundleState(){
 const fields=bundleInputs.map(el=>el.value.trim()),count=bundleText(fields).length;
 const missing=!fields[0]||!fields[1],over=count>500;
 const ready=!posting&&chatState?.ready&&chatState.next_seq===bundleSeq;
 $('bundleCount').textContent=count+' / 500';
 $('bundleHint').textContent=over?'番号を含めて500文字以内にしてください。':!ready?'会話の更新後に開き直してください。':missing?'質問 1 と 2 を入力してください。':'番号を含む合計文字数';
 $('bundleInfo').classList.toggle('over',over);
 $('bundleSend').disabled=!ready||missing||over;
 return fields.filter(Boolean);
}
$('bundle').onclick=()=>{
 if(posting||!chatState?.ready)return say('前の回答または接続をお待ちください。');
 bundleSeq=chatState.next_seq;
 bundleState();bundleBox.showModal();bundleInputs[0].focus();
};
$('bundleCancel').onclick=()=>bundleBox.close();
$('bundleForm').oninput=bundleState;
$('bundleForm').onsubmit=e=>{
 e.preventDefault();
 const questions=bundleState();
 if($('bundleSend').disabled)return;
 bundleBox.close();
 sendChat(bundleText(questions),null,questions);
};

$('compose').onsubmit=async e=>{
 e.preventDefault();if(posting||$('send').disabled||!chatState?.ready)return;
 const text=$('prompt').value;
 if(/(?:メモ|ファイル)/.test(text)&&/(?:修正|直して|校正|推敲|整えて|書き直|書き換|編集|リライト)/.test(text))return fileDialog('edit');
 if(/(?:メモ|ファイル|フォルダ)/.test(text)&&/(?:作って|作成して|保存して|作成お願い|作成し[、て]|新規作成)/.test(text))return fileDialog('create');
 if(/(?:メモ|ファイル)/.test(text)&&/(?:読んで|読み取って|読み込んで)/.test(text))return fileDialog('read');
 return sendChat(text);
};
async function sendChat(original,file,questions){
 if(posting||!chatState?.ready||!original.trim())return;
 const preserve=!!questions||file?.mode==='multi'||file&&fromEditor&&$('prompt').value.length>0;
 if(!preserve)$('prompt').value=original;
 posting=true;stopWatch();updateComposer();status();
 historyOpen=true;drawHistory();
 const area=$('talk'),pending=make('p','question dispatch',original.trim());
 $('history').disabled=true;
 area.querySelector('.empty')?.remove();
 area.append(pending);area.scrollTop=area.scrollHeight;
 try{
  const data=questions?{questions}:{text:original.trim(),...(file?{file}:{})};
  const r=await api('desk/chat',{seq:chatState.next_seq,series:chatState.series,...data});
  if(r.request_id&&(r.continued||r.http>=200&&r.http<300)){
   if(questions)$('bundleForm').reset();
   if(!preserve&&$('prompt').value===original)$('prompt').value='';
  }else say('受付を確認できませんでした。履歴を確認してください。');
 }catch(e){say((e.code?e.message:'送信結果が不明です。')+' 自動再送はしません。')}
 finally{
  posting=false;chatState.ready=false;$('history').disabled=false;
  signature='';pending.remove();updateComposer();status();await poll();
 }
};
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)stopWatch();
 else{clock();poll();refresh().catch(fail)}
});
document.addEventListener('keydown',e=>{
 if($('box').open||op.open||bundleBox.open||$('multiBox').open||$('review').open||e.isComposing)return;
 if(e.key==='Escape'&&!$('find').hidden&&$('files').classList.contains('focus'))go(where);
 if(!(e.ctrlKey||e.metaKey))return;
 if(e.key==='Enter'&&e.target===$('prompt')){e.preventDefault();$('compose').requestSubmit()}
 if(e.key.toLowerCase()==='s'&&$('editor').classList.contains('focus')){e.preventDefault();save().catch(fail)}
 if(e.key.toLowerCase()==='f'&&$('files').classList.contains('focus')){e.preventDefault();search()}
});
restoreLayout();render();poll();
refresh().catch(()=>{$('disk').textContent='読み込み失敗';say('ファイル一覧を取得できません。表示メニューから更新してください。')});

// Review is a separate user action. Note text is always rendered as text nodes.
const review=$('review'),picker=$('revisionList');
let revision=null,reviewBusy=false;
function lineDiff(before,after){
 const a=before.split('\n'),b=after.split('\n'),w=b.length+1;
 // Bound the LCS matrix. On exceptionally long lists compare the full texts.
 if((a.length+1)*w>300000)return null;
 const score=new Uint16Array((a.length+1)*w);
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--){
  const k=i*w+j;
  score[k]=a[i]===b[j]?1+score[k+w+1]:Math.max(score[k+w],score[k+1]);
 }
 let i=0,j=0;
 const rows=[];
 while(i<a.length||j<b.length){
  const k=i*w+j;
  if(i<a.length&&j<b.length&&a[i]===b[j]){rows.push(['same',a[i++]]);j++}
  else if(j===b.length||i<a.length&&score[k+w]>=score[k+1])rows.push(['remove',a[i++]]);
  else rows.push(['add',b[j++]]);
 }
 return rows;
}
function revisionParts(r){
 if(r.selection_start==null)return [r.before_body,r.after_body];
 const start=r.selection_start,tail=r.before_body.length-r.selection_end;
 return [r.before_body.slice(start,r.selection_end),r.after_body.slice(start,r.after_body.length-tail)];
}
function compare(full=false){
 const r=revision,panel=$('comparison');
 const rows=lineDiff(...revisionParts(r));
 $('changes').textContent=r.selection_start==null?'変更点':'選択範囲';
 full=full||!rows;
 $('changes').disabled=!rows;
 $('changes').setAttribute('aria-pressed',String(!full));
 $('both').setAttribute('aria-pressed',String(full));
 panel.classList.toggle('full',full);panel.replaceChildren();
 $('diffSummary').textContent=rows?'追加 '+rows.filter(([s])=>s==='add').length+' 行　削除 '+rows.filter(([s])=>s==='remove').length+' 行':'行数が多いため全文を表示';
 if(full){
  for(const [caption,body] of [['原文　v'+r.base_rev,r.before_body],['修正案',r.after_body]]){
   const col=make('div','textPane');
   col.append(make('h3','',caption),make('div','',body));panel.append(col);
  }
 }else{
  const block=document.createDocumentFragment();
  for(const [style,line] of rows){
   const row=make('div','diffRow '+style);
   row.append(make('span','',style==='remove'?'−':style==='add'?'+':''),make('span','',line.replace(/\r$/,'␍')));
   block.append(row);
  }
  panel.append(block);
 }
 panel.scrollTop=0;
}
function revisionState(r){
 return r.restored_ms?'復元済み':r.applied_ms?'適用済み':'未適用';
}
function revisionAction(r){
 if(r.restored_ms||r.rev!==r.base_rev+(r.applied_ms?1:0))return null;
 if(editing?.id===r.note_id&&(dirty||saving))return null;
 return r.applied_ms?'restore':'apply';
}
function reviewControls(){
 const r=revision,action=revisionAction(r);
 $('applyRevision').hidden=!action;
 $('applyRevision').textContent=action==='restore'?'元の版に戻す':'適用';
 $('applyRevision').disabled=$('saveAs').disabled=picker.disabled=reviewBusy;
 $('reviewHint').classList.remove('warning');
 const hint=action==='apply'&&r.selection_start!=null?'「適用」で選択範囲だけを更新します。修正履歴から元に戻せます。':
  action==='apply'?'「適用」で本文だけを更新します。変更前の本文は修正履歴に残ります。':
  action==='restore'?'適用済みです。元の版に戻すと、原文を新しい版として保存します。':
  r.restored_ms?'この修正は元に戻しました。':
  editing?.id===r.note_id&&(dirty||saving)?'未保存の変更があります。別名保存するか、先にメモを保存してください。':
  'メモが更新されています。原文と修正案は別名で保存できます。';
 $('reviewHint').textContent=hint;
}
function reviewError(e){
 $('reviewHint').textContent=e.code?e.message:'保存結果を確認できません。再送せず、修正履歴を開き直してください。';
 $('reviewHint').classList.add('warning');
}
async function reviewNote(noteId,requestId){
 if(reviewBusy)return;
 reviewBusy=true;
 if(review.open)reviewControls();
 try{
  const {entries}=await api('desk/revisions?note='+noteId);
  const id=requestId||entries[0]?.request_id;
  if(!id)return say('このメモにはまだ修正履歴がありません。');
  const r=await api('desk/revision?id='+id);
  if(r.note_id!==noteId)throw Error(reasons.stale);
  if(!entries.some(e=>e.request_id===id))entries.push(r);
  revision=r;
  $('reviewTitle').textContent=r.title+'　·　v'+r.base_rev+(r.selection_start!=null?' の部分修正案':' の修正案');
  $('reviewFile').textContent=(choices().find(([id])=>id===r.parent)?.[1]||'保存済みメモ')+' / '+r.current_title;
  options(picker,entries.map(e=>[e.request_id,'v'+e.base_rev+(e.selection_start!=null?' 部分修正　':'　')+fmt(e.created_ms)+'　'+revisionState(e)]),id);
  picker.hidden=entries.length<2;
  compare();
  if(!review.open)review.showModal();
 }catch(e){
  if(review.open)review.close();fail(e);
 }finally{
  reviewBusy=false;
  if(review.open)reviewControls();
 }
}
picker.onchange=()=>reviewNote(revision.note_id,picker.value);
$('changes').onclick=()=>compare();
$('both').onclick=()=>compare(true);
$('reviewClose').onclick=$('later').onclick=()=>{if(!reviewBusy)review.close()};
review.oncancel=e=>{if(reviewBusy)e.preventDefault()};
review.onclose=()=>{revision=null;$('comparison').replaceChildren()};
$('applyRevision').onclick=async()=>{
 const r=revision,action=revisionAction(r);
 if(reviewBusy||!action)return;
 reviewBusy=true;reviewControls();
 let committed=false;
 try{
  const res=await api('desk/revision',{id:r.request_id,action});
  if(!res.ok||res.action!==action)throw Error();
  committed=true;
  await refresh();
  const note=files.find(n=>n.id===r.note_id&&!n.trash);
  if(note&&editing?.id===note.id&&!dirty&&!saving)setEditor(await loadFile(note),false);
  review.close();
  say(action==='apply'?'修正案を適用しました。修正履歴から元の版に戻せます。':'元の本文に戻しました。');
 }catch(e){
  if(committed){review.close();say('保存済みです。一覧を更新してメモを開き直してください。')}
  else{
   $('applyRevision').hidden=true;
   reviewError(e);
  }
 }finally{
  reviewBusy=false;picker.disabled=$('saveAs').disabled=false;
  poll();
 }
};
$('saveAs').onclick=async()=>{
 if(reviewBusy)return;
 const r=revision;
 const suffix=r.title.match(/\.[^./]{1,10}$/)?.[0]||'';
 const name=(suffix?r.title.slice(0,-suffix.length):r.title).slice(0,75)+'（別版）'+suffix;
 const choice=await ask('別名で保存',{message:'同じフォルダに新しいメモを作成します。',field:autoTitle(name,r.parent),
   choices:[['after','修正案を保存'],['before','原文を保存']],selected:'after',ok:'保存'});
 if(!choice||reviewBusy||revision!==r)return;
 if(!choice.title)return reviewError({code:'invalid',message:'ファイル名を入力してください。'});
 reviewBusy=true;reviewControls();
 try{
  const doc=blank(choice.title,choice.source==='after'?r.after_body:r.before_body,r.parent);
  if(doc.title!==choice.title)throw {code:'duplicate',message:reasons.duplicate};
  await persist(doc);
  review.close();say('「'+doc.title+'」を別名で保存しました。');
 }catch(e){reviewError(e)}
 finally{reviewBusy=false;picker.disabled=$('saveAs').disabled=$('applyRevision').disabled=false}
};

// Phase 7. Searching is independent of the chat. A submission carries only
// the ordered identifiers and saved revisions that the owner has checked.
const multiBox=$('multiBox'),picked=new Map();
const multiNames={compare:'比較',summary:'要約',merge:'統合'};
const multiPrompts={
 compare:'共通点と相違点を整理し、矛盾している箇所を資料番号とともに示してください。',
 summary:'全体の要点をまとめ、各資料に固有の情報と未決事項を箇条書きにしてください。',
 merge:'重複を省いて、見出しのある1つの文書に統合してください。矛盾は未決事項として残してください。'
};
const chosenAction=()=>$('multiActions').querySelector(':checked').value;
const byteSize=n=>n<1024?n+' B':(n/1024).toFixed(1)+' KiB';
const combinedSize=notes=>notes.reduce((sum,n)=>sum+n.bytes,0);
const parentName=n=>choices().find(([id])=>id===n.parent)?.[1]||'保存済みメモ';
let multiRows=[],multiTimer,multiSearchId=0,searchController,multiSeq;
function multiNotice(msg,warning=false){
 $('multiNotice').textContent=msg;$('multiNotice').classList.toggle('warning',warning);
}
function multiState(){
 const selected=[...picked.values()],count=selected.length,bytes=combinedSize(selected);
 const unsaved=selected.some(n=>n.id===editing?.id&&(dirty||saving||editing.rev!==n.rev));
 const over=count>20||bytes>65536;
 const stale=multiSeq!==chatState?.next_seq||selected.some(n=>{
  const live=files.find(f=>f.id===n.id&&!f.trash);
  return !live||live.rev!==n.rev;
 });
 $('multiSize').textContent='選択中　'+count+'件　'+byteSize(bytes);
 $('clearPicks').disabled=!count;
 $('multiSend').textContent=multiNames[chosenAction()]+'を依頼';
 $('multiSend').disabled=over||stale||unsaved||posting||!chatState?.ready||count<2;
 multiNotice(over?'20件、合計64 KiBまでに絞ってください。':unsaved?'変更を保存してから、メモを選び直してください。':
  stale?'内容が更新されました。画面を開き直してください。':
  !chatState?.active?'Codex 未接続です。検索と閲覧ができます。':!chatState.ready||posting?'回答を待っています。':
  '2〜20件、本文の合計64 KiBまで',over||stale||unsaved);
}
function renderPicks(){
 const area=$('multiPicked');area.replaceChildren();
 if(!picked.size)area.append(make('p','empty','比較・要約・統合したいメモを\n2件以上選んでください。'));
 let i=0;
 for(const n of picked.values()){
  const row=make('div','sourceTag'),label=make('span');
  label.append(make('b','',n.title),make('small','',parentName(n)+'　v'+n.rev));
  label.title=parentName(n)+' / '+n.title;
  const remove=button(n.title+' を選択解除','x',()=>{picked.delete(n.id);renderPicks()});
  remove.lastChild.remove();
  row.append(make('i','',String(++i)),label,remove);area.append(row);
 }
 for(const input of all('input',$('multiResults')))input.checked=picked.has(input.value);
 $('pickAll').disabled=!multiRows.some(n=>!picked.has(n.id));
 multiState();
}
function pickNotes(notes){
 const total=new Map(picked);
 for(const n of notes)if(!total.has(n.id))total.set(n.id,n);
 if(total.size>20||combinedSize([...total.values()])>65536){
  multiNotice('選択できるのは20件、合計64 KiBまでです。検索で絞り込んでください。',true);
  return false;
 }
 for(const [id,n] of total)picked.set(id,n);
 renderPicks();return true;
}
function renderResults(rows,query){
 const area=$('multiResults'),fragment=document.createDocumentFragment();
 multiRows=rows;
 $('multiCount').textContent=rows.length+'件のメモ';
 if(!rows.length)fragment.append(make('p','empty',query?'一致するメモはありません。':'この場所に保存済みのメモはありません。'));
 const names=new Map(choices());
 for(const n of rows){
  const row=make('div','sourceRow'),label=make('label'),input=make('input'),cell=make('span');
  input.type='checkbox';input.value=n.id;input.setAttribute('aria-label',n.title+' を選択');
  input.checked=picked.has(n.id);
  input.onchange=()=>{
   if(input.checked){if(!pickNotes([n]))input.checked=false}
   else{picked.delete(n.id);renderPicks()}
  };
  cell.append(make('b','',n.title),make('small','',names.get(n.parent)+'　·　'+byteSize(n.bytes)));
  cell.title=names.get(n.parent)+' / '+n.title;
  if(n.excerpt){
   const p=make('span','excerpt'),i=n.excerpt.toLowerCase().indexOf(query.toLowerCase());
   if(i<0)p.textContent=n.excerpt;
   else p.append(n.excerpt.slice(0,i),make('mark','',n.excerpt.slice(i,i+query.length)),n.excerpt.slice(i+query.length));
   cell.append(p);
  }
  const open=button(n.title+' を開く',null,()=>{multiBox.close();openItem(n).catch(fail)});
  open.textContent='開く';label.append(input,cell);row.append(label,open);fragment.append(row);
 }
 area.replaceChildren(fragment);area.scrollTop=0;
 $('pickAll').disabled=!rows.some(n=>!picked.has(n.id));
}
function searchMulti(delay=0){
 const generation=++multiSearchId,query=$('multiQuery').value.trim(),folder=$('multiFolder').value;
 clearTimeout(multiTimer);searchController?.abort();
 $('pickAll').disabled=true;$('multiCount').textContent='検索中…';
 $('multiResults').replaceChildren();multiRows=[];
 multiTimer=setTimeout(async()=>{
  searchController=new AbortController();
  try{
   const data=await api('desk/search',{folder,query},AbortSignal.any([searchController.signal,AbortSignal.timeout(15000)]));
   if(generation===multiSearchId&&multiBox.open)renderResults(data.items,query);
  }catch(e){
   if(generation!==multiSearchId||!multiBox.open)return;
   $('multiCount').textContent='検索できませんでした';
   $('multiResults').replaceChildren(button('再検索','refresh',()=>searchMulti()));
  }
 },delay);
}
async function openMulti(folder='all',query='',prompt=''){
 if(multiBox.open)return;
 try{await refresh()}catch(e){return fail(e)}
 if(multiBox.open||op.open||$('box').open||$('review').open||bundleBox.open)return;
 if(folder!=='all'&&!choices().some(([id])=>id===folder))return say(reasons.stale);
 picked.clear();multiRows=[];multiSeq=chatState?.next_seq;
 $('multiQuery').value=query.slice(0,120);
 $('multiText').value=prompt.trim()||multiPrompts[chosenAction()];
 $('multiText').placeholder=multiPrompts[chosenAction()];
 options($('multiFolder'),[['all','すべての場所'],...choices().map(([id,s])=>[id,id==='home'?'マイファイル直下':s])],folder);
 multiBox.showModal();renderPicks();searchMulti();$('multiQuery').focus();
}
$('multiOpen').onclick=()=>openMulti(target()==='home'?'all':target());
$('findBody').onclick=()=>openMulti('all',$('query').value);
$('multiChat').onclick=()=>{$('multiActions').querySelector('input').checked=true;openMulti()};
$('opMulti').onclick=()=>{op.close();openMulti('all','',$('opText').value)};
$('multiClose').onclick=()=>multiBox.close();
multiBox.onclose=()=>{
 multiSearchId++;clearTimeout(multiTimer);searchController?.abort();picked.clear();multiRows=[];
 $('multiResults').replaceChildren();$('multiPicked').replaceChildren();
};
$('multiFolder').onchange=()=>searchMulti();
$('multiQuery').oninput=()=>searchMulti(230);
$('multiQuery').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();searchMulti()}};
$('multiActions').onchange=()=>{
 const field=$('multiText');
 if(!field.value.trim()||Object.values(multiPrompts).includes(field.value))field.value=multiPrompts[chosenAction()];
 field.placeholder=multiPrompts[chosenAction()];multiState();
};
$('pickAll').onclick=()=>pickNotes(multiRows);
$('clearPicks').onclick=()=>{picked.clear();renderPicks()};
$('multiSend').onclick=()=>{
 multiState();if($('multiSend').disabled)return;
 const action=chosenAction(),sources=[...picked.values()].map(({id,rev})=>({id,rev}));
 const text=$('multiText').value.trim()||multiPrompts[action];
 multiBox.close();show('chat');sendChat(text,{mode:'multi',action,sources});
};
function sourceList(file){
 const block=make('details','sourceList'),list=make('ol');
 block.append(make('summary','',multiNames[file.action]+'　'+file.sources.length+'件の資料'),list);
 for(const n of file.sources)list.append(make('li','',n.folder_name+' / '+n.title+'　v'+n.rev));
 return block;
}
async function saveMulti(t){
 const selected=t.file.sources,dir=selected.every(n=>n.parent===selected[0].parent)?selected[0].parent:'notes';
 const parent=choices().some(([id])=>id===dir)?dir:'notes';
 const name=autoTitle(multiNames[t.file.action]+'結果.md',parent);
 const choice=await ask('新しいメモに保存',{field:name,choices:choices(),selected:parent,
  message:'回答を保存するフォルダとファイル名を選んでください。元のメモは変更しません。',ok:'新規保存'});
 if(!choice)return;
 if(!choice.title)return say('メモの名前を入力してください。');
 const doc=blank(choice.title,t.answer,choice.source);
 if(doc.title!==choice.title)return say(reasons.duplicate);
 await persist(doc);
 say('「'+doc.title+'」を保存しました。');
 if(!mobile()&&!$('files').hidden&&!dirty&&$('find').hidden)go(doc.parent);
}
