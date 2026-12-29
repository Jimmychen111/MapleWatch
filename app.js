(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const el=(q,base=document)=>base.querySelector(q);
  const els=(q,base=document)=>Array.from(base.querySelectorAll(q));
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const proper=(obj,key)=>obj!=null&&Object.prototype.hasOwnProperty.call(obj,key)?obj[key]:undefined;
  const numbers=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:4});
  const exact=n=>Number.isFinite(n)?numbers.format(n):'—';
  function money(value){
    if(!Number.isFinite(value))return '—';
    if(value>=1e8)return Number((value/1e8).toFixed(2))+'亿';
    if(value>=1e4)return Number((value/1e4).toFixed(value>=1e6?1:2))+'万';
    return exact(Math.round(value));
  }
  const date=t=>new Date((t+28800)*1000).toISOString().replace('T',' ').slice(0,16);
  const shortTime=t=>date(t).slice(5);
  const precise=t=>new Date((t+28800)*1000).toISOString().replace('T',' ').slice(0,19);
  const ranges=rooms=>{
    const groups=[];for(let i=0;i<rooms.length;i++){
      const first=rooms[i];while(rooms[i+1]===rooms[i]+1)i++;
      groups.push(first===rooms[i]?first:first+'～'+rooms[i]);
    }return groups.join('，');
  };
  const unique=a=>[...new Set(a)];
  const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replaceAll('能手册','技能手册').replaceAll('商人','摊主').replaceAll('纳米','奈米');
  const words=q=>norm(q).trim().split(/\s+/).filter(Boolean);
  const avg=v=>v.length?v.reduce((a,b)=>a+b,0)/v.length:null;
  const median=v=>{const m=v.slice().sort((a,b)=>a-b);return m.length?(m[(m.length-1)>>1]+m[m.length>>1])/2:null;};
  const stock=lots=>lots.reduce((s,r)=>s+r.stock,0);
  const where=r=>r?`${r.room}洞 ${r.floor}层 · ${esc(r.seller||'摊主待核对')}`:'—';
  const tag=(label,style='')=>`<span class="tag ${style}">${esc(label)}</span>`;
  const percent=n=>Math.abs(n)<.05&&n!==0?'＜0.1%':Number(Math.abs(n).toFixed(1))+'%';
  const delta=g=>g.change==null?tag('新记录'):Math.abs(g.change)<.5?tag('持平'):tag((g.change<0?'↓':'↑')+percent(g.change),g.change<0?'green':'red');
  const byPrice=(a,b)=>a.unit-b.unit||a.price-b.price||a.room-b.room||a.floor-b.floor||a.slot-b.slot;
  const categories={all:'全部分类',consume:'🧪 消耗/补给',material:'💎 材料/杂货',equip:'⚔️ 装备/武器',other:'📦 其他物品',scroll:'📜 卷轴',card:'🃏 怪物卡片',book:'📘 技能手册'};
  const tabs={summary:['📊','查价汇总'],listings:['📋','在售明细'],movers:['🔥','捡漏与异动'],recipes:['🔨','配方']};
  const ranks={bargain:'🔥 抄底捡漏',down:'📉 近期降价',up:'📈 近期涨价',sold:'🏷️ 热门已售空'};
  const sortLabels={atk:'最高攻',matk:'最高魔攻',plus:'最高强化',stat:'最高主属性',level:'最高等级'};
  const primary=['力量','敏捷','智力','运气'];
  const statNames={'攻击力':'攻击','魔法力':'魔攻','力量':'力量','敏捷':'敏捷','智力':'智力','运气':'运气','HP':'HP','MP':'MP','命中率':'命中','回避率':'回避','移动速度':'移速','跳跃力':'跳跃','防御力':'防御','魔法防御力':'魔防'};
  const statFields=Object.keys(statNames).slice(0,6);
  const extraFields=['防御力','魔法防御力','HP','MP','命中率','回避率','移动速度','跳跃力'];
  const btn=(key,value,label,active=false)=>`<button data-${key}="${esc(value)}" class="${active?'on':''}" aria-pressed="${active}">${label}</button>`;
  const saveKey='maplewatch:saved:v1',recentKey='maplewatch:recent:v2',heatKey='maplewatch:queries:v2',dataKey='maplewatch:market:v2';
  const artKey='maplewatch:art:v1',historyKey='maplewatch:history:v1';
  let archiveData=null,archiveRequest=null,historyView=null;
  function rawCache(key){try{return localStorage.getItem(key);}catch{return null;}}
  function putCache(key,text){try{localStorage.setItem(key,text);}catch{ /* Quota or private browsing. The in-memory copy still works. */ }}
  function read(key,defaultValue){try{return JSON.parse(rawCache(key))??defaultValue;}catch{return defaultValue;}}
  function write(key,v){try{localStorage.setItem(key,JSON.stringify(v));return true;}catch{return false;}}
  function list(key){const a=read(key,[]);return Array.isArray(a)?a.filter(x=>typeof x==='string'&&x.length<=100):[];}
  let saved=new Set(list(saveKey));let recent=list(recentKey).slice(0,10),heat=new Map();
  for(const pair of readPairs())heat.set(pair[0],pair[1]);
  function readPairs(){const a=read(heatKey,[]);return Array.isArray(a)?a.filter(v=>Array.isArray(v)&&typeof v[0]==='string'&&Number.isSafeInteger(v[1])):[];}
  let market,all=[],live=[],groups=[],lookup=new Map(),changed={},shown=[],matching=[],activeGroup=null;
  let tab='summary',category='all',rank='bargain',savedOnly=false,limit=60,chart=null,loading=null,toastTimer,lastLoad=0,cacheUsed=false;
  let currentBook=new Map(),artRequest=null,loadedArt=null,marketText='',pendingMarket=null;
  const dialog=$('dialog');
  const getSort=()=>$('sort').value;
  const isRank=()=>Object.hasOwn(sortLabels,getSort());
  const layoutKey='maplewatch:layout:v1';
  const layoutNames={auto:'自动',cards:'卡片',list:'单列',portrait:'竖屏适应'};
  const tallScreen=matchMedia('(orientation: portrait), (max-width: 767px), (max-height: 500px) and (max-width: 1099px)');
  const narrowTools=matchMedia('(max-width: 767px), (max-height: 620px)');
  const shortScreen=matchMedia('(max-height: 800px)');
  let layoutChoice=read(layoutKey,'auto'),showingHighlights=false,highlightsOpen=null;
  if(typeof layoutChoice!=='string'||!Object.hasOwn(layoutNames,layoutChoice))layoutChoice='auto';
  function showHighlights(){
    const fold=layoutChoice!=='cards'&&(document.documentElement.dataset.view!=='cards'||shortScreen.matches);
    const open=!fold||highlightsOpen===true;
    $('spotlight').hidden=!showingHighlights||!open;
    const toggle=$('showSpotlight');
    toggle.hidden=!showingHighlights||!fold;
    toggle.setAttribute('aria-expanded',String(open));
    toggle.lastElementChild.textContent=open?'收起 ︿':'展开 ﹀';
  }
  function adaptLayout(){
    const mode=layoutChoice==='auto'?(tallScreen.matches?'portrait':'cards'):layoutChoice;
    document.documentElement.dataset.view=mode;
    document.documentElement.dataset.layoutChoice=layoutChoice;
    for(const b of els('#layouts button'))b.setAttribute('aria-pressed',String(b.dataset.layout===layoutChoice));
    showHighlights();
  }
  function chooseLayout(next){
    if(!Object.hasOwn(layoutNames,next)||layoutChoice===next)return;
    // Reflow the existing nodes, anchoring the first item being read below the toolbar.
    const bar=el('.bar');
    const boundary=()=>Math.max(0,bar.getBoundingClientRect().bottom);
    const top=boundary();
    const anchor=window.scrollY>0&&$('results').getBoundingClientRect().top<=top+3
      ?els('#results article').find(node=>node.getBoundingClientRect().bottom>top+8):null;
    layoutChoice=next;highlightsOpen=null;adaptLayout();
    if(anchor)window.scrollBy(0,anchor.getBoundingClientRect().top-boundary()-5);
    if(!write(layoutKey,next))note('本次使用'+layoutNames[next]+'排版，当前浏览器无法保存偏好');
  }
  function note(s,festive=false){
    const out=$('message');out.textContent=s;out.classList.toggle('wish',festive);out.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>out.hidden=true,festive?4000:2500);
  }
  function kind(r){
    if(r.category==='equip')return 'equip';
    if(r.subtype==='怪物卡片'||r.name.endsWith('卡片'))return 'card';
    if(/手册|技能书/.test(r.subtype))return 'book';
    if(/卷轴/.test(r.subtype)||r.category==='consume'&&r.name.includes('卷轴'))return 'scroll';
    if(r.category==='consume')return 'consume';
    if(r.category==='etc'&&/矿|结晶|宝石|水晶|锻造|粉末|皮革|钢铁|木材|螺丝|母矿/.test(r.subtype+r.name))return 'material';
    return 'other';
  }
  function displayName(r){
    if(r.kind==='book')return r.name.replace('[能手册]','[技能手册]').replace(/\s+(\d+)$/,'$1');
    if(r.kind==='scroll'&&r.name.endsWith('100%')&&r.id&&r.meta.strongScroll)return r.name+'(必成)';
    return r.name;
  }
  const validIcon=v=>typeof v==='string'&&v.startsWith('iVBORw0KGgo')&&/^[A-Za-z0-9+/]+={0,2}$/.test(v);
  const png=v=>'data:image/png;base64,'+v;
  const iconImage=src=>'<img alt="" src="'+src+'" decoding="async">';
  function icon(row,size=''){
    const {src,refId}=row?.meta||{};
    const pending=!src&&refId?' data-art-id="'+refId+'"':'';
    return '<span class="art '+size+'"'+pending+'>'+(src?iconImage(src):'🍁')+'</span>';
  }
  function gearText(r){
    const s=r.stats;const a=[];
    if(s['强化等级']>0)a.push('+'+s['强化等级']);
    else if(r.category==='equip'&&!r.sold&&s['强化等级']==null)a.push('强化未知');
    const values=Object.entries(statNames).filter(([k])=>s[k]!=null).map(([k,n])=>n+(primary.includes(k)&&s[k]>0?'+':'')+s[k]);
    if(values.length)a.push(values.join(' '));
    if(s['可升级次数']!=null)a.push('剩'+s['可升级次数']+'次');
    return a.join(' · ');
  }
  function packaging(r){return r.size===1?'单卖 '+exact(r.price)+' / 个':`${exact(r.size)} 个 / 组 · 每组 ${exact(r.price)} · 剩 ${exact(r.packs)} 组`;}
  function analyze(rows){
    const prices=rows.map(r=>r.unit);
    return [Math.min(...prices),median(prices),avg(prices),stock(rows),rows.length];
  }
  function summarize(name,rows,older=[]){
    const active=rows.filter(r=>!r.sold).sort(byPrice),sold=rows.filter(r=>r.sold).sort(byPrice);
    const best=active[0]||sold[0]||older[0],current=active.length?analyze(active):null;
    const past=market.history.map(h=>({at:h.at,rooms:h.rooms,unread:h.unread,values:proper(h.prices,name)||null}));
    const prev=past.at(-1)?.values?.[0]||null;
    const reference=median(past.map(h=>h.values?.[1]).filter(n=>n>0));
    const unit=current?.[0]??null;
    const change=unit&&prev?(unit-prev)/prev*100:null;
    const history=[...past,{at:market.meta.at,rooms:market.meta.rooms,unread:market.meta.unread,values:current}];
    return {name,active,sold,older,best,current,unit,prev,change,history,reference,
      count:active.length,stock:current?.[3]||0,med:current?.[1],mean:current?.[2],max:active.at(-1)?.unit,
      sellers:unique(active.map(r=>r.seller)).length,soldMedian:median(sold.map(r=>r.unit)),
      discount:reference&&unit?(1-unit/reference)*100:0,
      record:past.some(p=>p.values)&&!!unit&&past.every(p=>!p.values||unit<p.values[0])};
  }
  const weapons=new Set('单手剑 双手剑 单手斧 双手斧 单手钝器 双手钝器 短剑 短杖 长杖 枪 矛 弓 弩 拳套 指节 拳甲 短枪'.split(' '));
  const powerStat=r=>['短杖','长杖'].includes(r.subtype)?'魔法力':'攻击力';
  function peerKey(r){
    if(!weapons.has(r.subtype)||!r.id||r.stats['强化等级']!==0||r.meta.slots==null||r.meta.slots!==r.stats['可升级次数'])return '';
    const value=r.stats[powerStat(r)];
    return value>0?r.id+'-'+value:'';
  }
  function dealsFor(raw){
    // Older snapshots can still be opened during a site upgrade.
    if(!Array.isArray(raw.deals))return groups.filter(g=>g.unit&&g.best.kind!=='equip'&&g.discount>=20&&g.discount<=90&&(g.sellers>=3||g.record)).sort((a,b)=>b.discount-a.discount);
    return raw.deals.flatMap(([index,reference,mode,sellers])=>{
      const best=all[index],g=lookup.get(best?.name);
      if(!g||best.sold||!(reference>best.unit)||![1,2,3,4].includes(mode)||!Number.isInteger(sellers))return [];
      const offer={...g,best,mode,reference,sellers,unit:best.unit,discount:(1-best.unit/reference)*100,record:mode<3&&g.record};
      if(mode>=3){
        offer.active=g.active.filter(r=>peerKey(r)===peerKey(best));
        offer.stock=stock(offer.active);
      }
      g.deal=offer;
      return [offer];
    });
  }
  function soldShops(g){return unique(g.sold.map(r=>r.room+'-'+r.floor+'-'+r.seller)).length;}
  function reconcileScrolls(){
    // Retain old favorites when a formerly ambiguous scroll gets a verified name.
    const aliases=new Map();
    for(const g of groups){
      if(!g.best.meta.strongScroll||!g.name.endsWith('卷轴100%(必成)'))continue;
      const old=g.name.slice(0,-4);if(!lookup.has(old))aliases.set(old,g.name);
    }
    let changed=false;
    for(const [old,name] of aliases){
      aliasesForStars.set(old,name);
      if(guest.delete(old)){guest.add(name);changed=true;}
      if(saved!==guest&&saved.delete(old))saved.add(name);
      if(heat.has(old)){heat.set(name,(heat.get(name)||0)+heat.get(old));heat.delete(old);changed=true;}
      if(recent.includes(old)){recent=unique(recent.map(n=>n===old?name:n));changed=true;}
    }
    if(changed){write(saveKey,[...guest]);write(heatKey,[...heat]);write(recentKey,recent);}
  }
  function coverageGaps(record){
    if(record.unread===undefined)return [];
    const rows=record.unread;
    if(!Array.isArray(rows)||!rows.length||rows.length>22||!rows.every((a,i)=>
      Array.isArray(a)&&a.length===2&&Number.isInteger(a[0])&&a[0]>=1&&a[0]<=22&&record.rooms.includes(a[0])&&
      (!i||rows[i-1][0]<a[0])&&Number.isInteger(a[1])&&a[1]>0&&a[1]<=10000))throw Error('未读摊位统计有误');
    return rows;
  }
  const gapTotal=r=>(r.unread||[]).reduce((sum,pair)=>sum+pair[1],0);
  const gapRooms=r=>(r.unread||[]).map(([room,n])=>room+' 洞漏读 '+n+' 摊').join('、');
  const gapNote=r=>r.unread?'<span class="gapNote">漏读 '+gapTotal(r)+' 摊</span>':'';
  function parseData(raw){
    if(raw?.art!=null&&(typeof raw.art!=='string'||!/^[a-f0-9]{64}$/.test(raw.art)))throw Error('图标版本无效');
    if(raw?.schema!=='maplewatch/1'||raw.channel!==1||raw.columns?.join(' ')!=='name id category subtype room floor seller price size packs stock unit sold stats observed slot'||!raw.listings?.length||!raw.meta?.rooms?.length||!raw.meta.rooms.every(n=>Number.isInteger(n)&&n>=1&&n<=22)||!Array.isArray(raw.history)||!Number.isFinite(raw.meta.at))throw Error('无法识别数据格式');
    if(raw.archive!=null&&(!/^[a-f0-9]{64}$/.test(raw.archive)||!Array.isArray(raw.missing)))throw Error('历史版本无效');
    coverageGaps(raw.meta);
    raw.history.forEach(coverageGaps);
    if(!Number.isSafeInteger(raw.meta.shops)||raw.meta.shops<1)throw Error('摊位数有误');
    const byName=new Map(),info=new Map();
    for(const [k,entry] of Object.entries(raw.book||{})){
      if(!/^[1-9]\d{0,9}$/.test(k)||typeof entry?.name!=='string')continue;
      const e={...entry,src:validIcon(entry.icon)?png(entry.icon):'',refId:Number(k)};
      if(!byName.has(e.name))byName.set(e.name,e);
      info.set(+k,e);
    }
    function parseRow(values,index){
      const r=Object.fromEntries(raw.columns.map((key,i)=>[key,values[i]]));
      if(![r.name,r.category,r.seller,r.subtype].every(x=>typeof x==='string')||![r.id,r.unit,r.price,r.stock,r.size,r.packs,r.room,r.floor,r.slot,r.observed].every(Number.isFinite)||!r.stats||typeof r.stats!=='object')throw Error('明细不完整');
      r.index=index;r.meta=info.get(r.id)||byName.get(r.name)||{};
      r.kind=kind(r);r.label=displayName(r);
      r.text=gearText(r);
      const alias=[r.text.includes('攻击')?'物理攻击力 物攻':'',r.text.includes('魔攻')?'魔法攻击力 魔法力 魔力':'',r.stats['强化等级']>0?'强化':'',...Object.keys(r.stats).filter(k=>k!=='强化等级')];
      r.search=norm([r.name,r.label,r.seller,r.id||r.meta.refId||'',r.subtype,categories[r.kind],r.room+'洞',r.floor+'层',r.text,...alias,...(r.meta.jobs||[])].join(' '));
      return r;
    }
    const rows=raw.listings.map(parseRow),pastNames=new Map();
    for(const [name,id,category,subtype,at] of raw.missing||[]){
      const row=parseRow([name,id,category,subtype,0,0,'',0,0,0,0,0,0,{},at,0],-1);
      if(!pastNames.has(name))pastNames.set(name,[]);
      pastNames.get(name).push(row);
    }
    return {rows,info,pastNames};
  }
  async function verifyHash(text,hash){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    if(Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')!==hash)throw Error('文件版本不符');
  }
  async function checkArt(text,hash){
    await verifyHash(text,hash);
    const {images,refs}=JSON.parse(text);
    if(!Array.isArray(images)||!images.every(validIcon)||!refs||typeof refs!=='object')throw Error('图标数据不完整');
    const icons=new Map();
    for(const [key,i] of Object.entries(refs)){
      if(!Number.isInteger(i)||i<0||i>=images.length)throw Error('图标编号错误');
      icons.set(+key,png(images[i]));
    }
    return {hash,icons};
  }
  function applyArt(art){
    if(!art||art.hash!==market?.art)return false;
    if(art.icons.size!==currentBook.size||[...currentBook].some(([k,v])=>!art.icons.has(k)||v.icon&&art.icons.get(k)!==png(v.icon)))return false;
    loadedArt=art;
    for(const [k,v] of currentBook)v.src=art.icons.get(k);
    // Patch only waiting images. Keep the list, open chart, focus and scroll intact.
    for(const node of els('[data-art-id]')){
      const src=art.icons.get(+node.dataset.artId);
      if(src){node.innerHTML=iconImage(src);delete node.dataset.artId;}
    }
    $('artWarning').hidden=true;
    return true;
  }
  async function fillArt(force=false){
    const hash=market?.art;
    if(!hash||!force&&(applyArt(loadedArt)||artRequest?.hash===hash))return;
    artRequest?.controller.abort();
    const request=artRequest={hash,controller:new AbortController()};
    const active=()=>artRequest===request&&market?.art===hash;
    $('artWarning').hidden=true;
    const timer=setTimeout(()=>request.controller.abort(),35000);
    try{
      const cache=!force&&rawCache(artKey);
      if(cache&&cache.startsWith(hash+'\n')){
        try{
          const art=await checkArt(cache.slice(65),hash);
          if(!active()||applyArt(art))return;
        }catch{ /* Fetch a new copy if browser storage was truncated. */ }
      }
      if(!active())return;
      const response=await fetch('./data/art.json?v='+hash,{cache:force?'reload':'default',credentials:'omit',signal:request.controller.signal});
      if(!response.ok)throw Error('图标下载失败');
      const text=await response.text(),art=await checkArt(text,hash);
      if(!active())return;
      if(!applyArt(art))throw Error('图标索引有变化');
      putCache(artKey,hash+'\n'+text);
    }catch{if(active())$('artWarning').hidden=false;}
    finally{clearTimeout(timer);if(artRequest===request)artRequest=null;}
  }
  function install(raw,text,forceArt=false){
    const {rows,info,pastNames}=parseData(raw),byName=new Map();
    if(archiveRequest&&archiveRequest.hash!==raw.archive){archiveRequest.controller.abort();archiveRequest=null;}
    if(archiveData?.hash!==raw.archive)archiveData=null;
    if(artRequest&&artRequest.hash!==raw.art){artRequest.controller.abort();artRequest=null;}
    currentBook=info;market=raw;marketText=text;all=rows;live=rows.filter(r=>!r.sold);
    $('artWarning').hidden=true;
    for(const r of all){if(!byName.has(r.name))byName.set(r.name,[]);byName.get(r.name).push(r);}
    groups=Array.from(byName,([name,entries])=>summarize(name,entries));
    for(const [name,older] of pastNames)if(!byName.has(name))groups.push(summarize(name,[],older));
    lookup=new Map(groups.map(g=>[g.name,g]));
    reconcileScrolls();
    changed={
      bargain:dealsFor(raw),
      down:groups.filter(g=>g.change<=-.5).sort((a,b)=>a.change-b.change),
      up:groups.filter(g=>g.change>=.5).sort((a,b)=>b.change-a.change),
      sold:groups.filter(g=>g.sold.length).sort((a,b)=>soldShops(b)-soldShops(a)||b.sold.length-a.sold.length||b.count-a.count)
    };
    const m=raw.meta;
    $('asof').textContent=`更新时间：${date(m.at)} · 覆盖 ${ranges(m.rooms)}洞`;
    const missed=gapTotal(m),perRoom=new Map(m.unread||[]);
    $('asof').title='北京时间 · 1 线 · 已读 '+m.shops+' 摊'+(missed?' · '+gapRooms(m):'');
    $('readCoverage').hidden=!missed;
    $('readStatus').textContent=missed?'已读 '+m.shops+' / '+(m.shops+missed)+' 摊 · '+
      (perRoom.size===1?gapRooms(m):'共漏读 '+missed+' 摊，涉及 '+perRoom.size+' 个洞'):'';
    options('room','全部洞口',m.rooms.map(n=>[n,n+'洞'+(perRoom.has(n)?' · 漏读 '+perRoom.get(n)+' 摊':'')]));
    options('equipType','全部装备部位',unique(live.filter(r=>r.kind==='equip').map(r=>r.subtype).filter(Boolean)).sort((a,b)=>a.localeCompare(b,'zh-CN')).map(n=>[n,n]));
    paintRecent();render(false);fillArt(forceArt);
  }
  function options(id,title,pairs){
    const node=$(id),old=node.value;
    node.replaceChildren(new Option(title,''),...pairs.map(([val,label])=>new Option(label,val)));
    if(pairs.some(([v])=>String(v)===old))node.value=old;
  }
  function gearFilters(){
    const values={};
    for(const id of ['job','equipType','plus','slots','loLevel','hiLevel','maxCost'])if($(id).value!=='')values[id]=$(id).value;
    if(values.job&&values.job!=='全职业'&&$('exclusive').checked)values.only=true;
    const conditions=els('#requirements [data-stat]').filter(node=>Number(node.value)>0).map(node=>[node.dataset.stat,Number(node.value)]);
    if(+$('extraMin').value>0)conditions.push([$('extra').value,+$('extraMin').value]);
    const count=Object.keys(values).filter(k=>k!=='only').length+conditions.length;
    const accepts=r=>{
      if(!count)return true;
      const {stats:s,meta:m}=r;
      if(r.kind!=='equip')return false;
      if(values.job&&!m.jobs?.includes(values.job)&&(values.only||!m.jobs?.includes('全职业')))return false;
      if(values.equipType&&r.subtype!==values.equipType)return false;
      if(values.loLevel!=null&&!(m.level>=+values.loLevel)||values.hiLevel!=null&&!(m.level<=+values.hiLevel))return false;
      if(values.maxCost!=null&&r.unit>+values.maxCost)return false;
      const match=(a,b)=>b==null||(b==='0'?a===0:a>=+b);
      return match(s['强化等级'],values.plus)&&match(s['可升级次数'],values.slots)&&conditions.every(([k,v])=>s[k]>=v);
    };
    return {count,accepts};
  }
  function score(r,sort=getSort()){
    const s=r.stats;
    return ({atk:s['攻击力'],matk:s['魔法力'],plus:s['强化等级'],stat:Math.max(...primary.map(k=>s[k]??0)),level:r.meta.level})[sort]??-1;
  }
  function byStat(a,b){return score(b)-score(a)||byPrice(a,b);}
  function predicate(filter){
    const tokens=words($('q').value),room=+$('room').value,floor=+$('floor').value;
    return r=>{
      if(category!=='all'&&r.kind!==category)return false;
      if(savedOnly&&!saved.has(r.name))return false;
      if(tab==='listings'&&((room&&room!==r.room)||(floor&&floor!==r.floor)))return false;
      if(!filter.accepts(r))return false;
      return tokens.every(token=>{
        const place=token.match(/^(?:第)?(\d{1,2})(洞|层)$/);
        if(place)return (place[2]==='洞'?r.room:r.floor)===Number(place[1]);
        if(token.includes('必成'))return r.search.includes('必成')&&token.split('必成').every(v=>r.search.includes(v));
        if(r.id===2070019&&['科技飞镖','科技镖','高科技飞镖','电光飞镖'].includes(token))return true;
        if(r.id===2070016||r.id===4031912)token=token.replace('水晶飞镖','水晶齿轮镖');
        if(r.id===4031910)token=token.replace('闪耀手套制作卷轴','闪耀手套锻造指南');
        if(r.id>=4032166&&r.id<=4032168)return r.search.replace(/[()]/g,'').includes(token.replace(/[()]/g,''));
        return r.search.includes(token);
      });
    };
  }
  function rankRows(rows){
    const s=getSort(),ranked=isRank();
    if(tab==='listings'){
      if(ranked)return rows.sort(byStat);
      if(s==='stock')return rows.sort((a,b)=>b.stock-a.stock||byPrice(a,b));
      if(s==='high')return rows.sort((a,b)=>b.unit-a.unit||byPrice(a,b));
      if(s==='fall')return rows.sort((a,b)=>(lookup.get(a.name).change??Infinity)-(lookup.get(b.name).change??Infinity)||byPrice(a,b));
      return rows.sort(byPrice);
    }
    const selected=new Map();
    for(const r of rows){if(!selected.has(r.name))selected.set(r.name,[]);selected.get(r.name).push(r);}
    const cards=Array.from(selected,([n,lots])=>{
      const g=lookup.get(n),byCost=lots.slice().sort(byPrice);
      const best=ranked?lots.slice().sort(byStat)[0]:byCost[0];
      return {g,lots,best,low:byCost[0].unit,med:median(lots.map(r=>r.unit)),stock:stock(lots)};
    });
    const order={popular:(a,b)=>b.lots.length-a.lots.length||b.stock-a.stock, low:(a,b)=>a.low-b.low,high:(a,b)=>b.low-a.low,
      stock:(a,b)=>b.stock-a.stock,fall:(a,b)=>(a.g.change??Infinity)-(b.g.change??Infinity)};
    const cmp=ranked?(a,b)=>byStat(a.best,b.best):order[s];
    return cards.sort((a,b)=>cmp(a,b)||a.low-b.low||a.g.name.localeCompare(b.g.name,'zh-CN'));
  }
  function setTabs(){
    for(const bar of els('nav'))bar.innerHTML=Object.entries(tabs).map(([k,[emoji,title]])=>btn('tab',k,`<span>${emoji}</span>${bar.classList.contains('bottom')?title.replace('与',''):title}`,k===tab)).join('');
    el('.tabs [data-tab=recipes]').id='recipes';
    $('categories').innerHTML='<button id="monsterGuide" data-monsters="" aria-haspopup="dialog">👾 怪物图鉴</button><button id="scrollGuide" data-scroll-query="" aria-haspopup="dialog">📜 卷轴出处</button>'+Object.entries(categories).map(([k,label])=>btn('cat',k,label,k===category)).join('');
  }
  function savedLabel(){
    $('savedN').textContent=saved.size?' ('+saved.size+')':'';
    $('saveFilter').setAttribute('aria-pressed',String(savedOnly));
  }
  function paintRecent(){
    const node=$('recent');node.hidden=!recent.length;
    if(!recent.length)return;
    const left=node.scrollLeft;
    node.innerHTML='<span>🕒 最近查看</span>'+recent.map(n=>`<button data-recent="${esc(n)}">${icon(lookup.get(n)?.best,'mini')}${esc(n)}</button>`).join('')+'<button data-clear-recent>清空</button>';
    node.scrollLeft=left;
  }
  function remember(name){
    recent=[name,...recent.filter(n=>n!==name)].slice(0,10);write(recentKey,recent);
    heat.set(name,(heat.get(name)||0)+1);
    write(heatKey,[...heat].sort((a,b)=>b[1]-a[1]).slice(0,80));
    paintRecent();
  }
  function hotRows(){
    const ranked=groups.filter(g=>g.count).sort((a,b)=>b.sellers-a.sellers||b.count-a.count);
    const hot=[...heat].filter(([n])=>lookup.get(n)?.count).sort((a,b)=>b[1]-a[1]).map(([n])=>n);
    const picks=unique([...hot,...ranked.map(g=>g.name)]).slice(0,14);
    return picks.map(n=>{const r=lookup.get(n).best;return `<button data-find="${esc(n)}">${icon(r,'mini')}${esc(r.label)}${heat.has(n)?'<em>热搜</em>':picks.indexOf(n)<6?'<em>热门</em>':''}</button>`;}).join('');
  }
  function spotlight(){
    const deals=changed.bargain.slice(0,4);
    $('dealCount').textContent='('+changed.bargain.length+')';
    $('spotPreview').innerHTML=deals.slice(0,3).map(g=>`<span>${icon(g.best,'mini')}${esc(g.best.label)} <b>${money(g.unit)}</b></span>`).join('');
    $('spotlight').innerHTML=`<section class="box discovery">
      <div class="sectionTitle"><strong>✨ 热搜风向</strong><small title="根据本浏览器查价次数和本轮在售商人数排列">点击一键查价</small></div>
      <div class="hot">${hotRows()}</div>
      <div class="shortcuts"><div class="sectionTitle"><strong>⚡ 快捷筛选直达</strong><small>高频查价入口</small></div>
      <div class="quick">${[['atk','⚔️ 高攻装备排行'],['matk','🪄 法师魔攻排行'],['scroll','📜 全部卷轴行情'],['down','📉 近期降价榜']].map(([key,v])=>btn('quick',key,v)).join('')}</div></div>
    </section><section class="box picks">
      <div class="sectionTitle"><strong>🔥 精选捡漏</strong><button data-quick="bargain">查看全部 (${changed.bargain.length}) ›</button></div>
      <div class="featured">${deals.map(g=>`<button data-open="${esc(g.name)}" data-idx="${g.best.index}" data-deal>${icon(g.best,'small')}<span class="flexFill"><span class="featuredName"><b>${esc(g.best.label)}</b>${g.mode>=3?tag(powerLabel(g.best),'blue'):g.record?tag('破历史低','green'):''}</span><span class="spot">🧭 ${where(g.best)}</span></span><span class="cost"><b>${money(g.unit)}</b>${tag('-'+percent(g.discount),'green')}</span></button>`).join('')||'<div class="empty">本轮暂未发现符合条件的低价挂单</div>'}</div>
    </section>`;
  }
  function metrics(){
    const summary=tab==='summary';
    const cheapest=matching.slice().sort(byPrice)[0];
    const highest=Math.max(...matching.map(r=>r.unit));
    const mean=avg(summary?shown.map(c=>c.low):matching.map(r=>r.unit));
    const unit=cheapest.unit;
    const card=(key,value,sub,cls='')=>`<div class="box metric ${cls}"><small>${key}</small><strong>${value}</strong><small>${sub}</small></div>`;
    $('metrics').innerHTML=card(summary?'📦 匹配在售':'📋 匹配挂单',(summary?exact(shown.length)+' 种 · ':'')+exact(matching.length)+' 条','总库存 '+exact(stock(matching))+' 件')+
      card(summary?'💰 匹配最低单价':'💰 当前最低单价',money(unit),exact(unit)+' 金币','teal')+
      card(summary?'📊 最低价均值':'📊 匹配平均单价',money(mean),summary?'跨匹配物品参考':exact(mean)+' 金币','teal')+
      card(summary?'📈 匹配最高挂价':'📈 当前最高单价',money(highest),summary?'在售最高单价':exact(highest)+' 金币','teal')+
      `<button class="box metric where" data-open="${esc(cheapest.name)}"><small>🧭 ${summary?'当前最便宜直达':'最便宜去哪买'}</small><strong>${where(cheapest)}</strong><small>${esc(cheapest.label)}</small></button>`;
  }
  function rangesFor(r,k){
    const m=r.meta,n=m.base?.[k];if(!(n>0))return null;
    const fixed=!m.recipe&&!m.drops?.length&&m.level<70;
    const d=fixed?0:Math.min(5,Math.ceil(n*.1));
    const high=n+d,drop=high+(fixed?0:5),max=drop+(m.recipe?3:0);
    return {min:Math.max(1,n-d),high,drop,max,fixed};
  }
  function quality(r){
    if(r.kind!=='equip'||r.stats['强化等级']!==0)return '';
    const jobs=r.meta.jobs||[];
    const major={战士:'力量',飞侠:'运气',魔法师:'智力',弓箭手:'敏捷',海盗:r.subtype==='短枪'?'敏捷':'力量'};
    const main=jobs.length&&!jobs.includes('全职业')?unique(jobs.map(n=>major[n]).filter(Boolean)):primary;
    const out=[];
    for(const k of ['攻击力','魔法力',...main]){
      const range=rangesFor(r,k),v=r.stats[k];if(!range||range.fixed||!v||v>range.max)continue;
      const base=r.meta.base[k],threshold=Math.max(base+1,range.max-Math.max(1,Math.round((range.max-range.min)/4)));
      if(v===range.max)out.push(tag('极品'+statNames[k]+' (上限'+range.max+')','gold'));
      else if(v>=threshold)out.push(tag('高'+({'攻击力':'攻','魔法力':'魔攻'}[k]||k[0])+' (上限'+range.max+')','quality'));
      else if(!primary.includes(k))out.push(tag((v>base?'偏高':v<range.min?'偏低':'常规')+` (${range.min}~${range.max})`,v>base?'bright':''));
    }
    return out.join('');
  }
  function metaTags(r,ranked=false){
    const m=r.meta;
    return tag(categories[r.kind])+(m.level!=null?tag('Lv.'+m.level,'orange'):'')+(ranked?tag('🏆 '+sortLabels[getSort()],'gold'):'')+(m.jobs?.length?tag(m.jobs.join('/'),'blue'):'');
  }
  function spark(g){
    const values=g.history.slice(-12).map(p=>p.values?.[0]).filter(v=>Number.isFinite(v));
    if(values.length<2)return '<svg class="spark" viewBox="0 0 58 22" aria-hidden="true"><path d="M4 11H54" stroke="#cbd5e1" stroke-dasharray="4 3"/></svg>';
    const lo=Math.min(...values),hi=Math.max(...values);
    const points=g.history.slice(-12).map(p=>p.values?.[0]);
    const pts=points.map((v,i)=>v==null?null:[3+52*i/(points.length-1),lo===hi?11:19-15*(v-lo)/(hi-lo)]);
    const color=values.at(-1)>values[0]?'#dc2626':values.at(-1)<values[0]?'#059669':'#0f766e';
    return `<svg class="spark" viewBox="0 0 58 22" role="img" aria-label="近期最低价走势"><path d="${pts.map((p,i)=>p?(pts[i-1]?'L':'M')+p.join(' '):'').join(' ')}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>${pts.map((p,i)=>p&&(i===points.length-1||!pts[i-1]&&!pts[i+1])?`<circle cx="${p[0]}" cy="${p[1]}" r="2.4" fill="${color}"/>`:'').join('')}</svg>`;
  }
  function insight(g){
    const sold=g.sold.length;
    if(g.best.kind==='equip')return `⚔️ 同名装备属性有差异，共 ${g.count} 件可对比`;
    if(g.max<=g.unit*1.06&&g.count>1)return '⚖️ 各摊标价接近，价格较稳定'+(sold?`（已售空 ${sold} 条）`:'');
    if(g.count===1)return '📌 仅剩一条挂单，建议对照历史价格';
    if(g.deal)return '🔥 比'+(g.deal.mode===2?'综合':'历史')+'参考价低 '+percent(g.deal.discount)+'，留意每组数量';
    if(sold>=3)return `⚡ 已有 ${sold} 条售空，可优先查看低价摊位`;
    return `👍 货源${g.count>=6?'充足':'有限'}，共 ${g.count} 条挂单，可逐摊比价`;
  }
  function itemCard({g,lots,best,med,stock},filter){
    const ranked=isRank()&&best.kind==='equip'&&score(best)>0;
    const lowLabel='<span class="amount">最低 '+money(g.unit)+'</span>';
    const sub=ranked?sortLabels[getSort()]+' · '+lowLabel:filter.count?`匹配${lots.length}件 · 全服${lowLabel}`:'中位 '+money(med);
    const gear=(best.text&&(filter.count||ranked||category==='equip'||$('q').value.trim()||savedOnly));
    const brief=insight(g);
    return `<article class="box card" role="button" tabindex="0" data-open="${esc(g.name)}">
    <div class="firstLine">${icon(best)}<div class="flexFill"><div class="name" title="${esc(best.label)}">${esc(best.label)}</div>
      <div class="chips"><span class="typeTags">${metaTags(best,ranked)}</span><span class="changeTag">${delta(g)}</span><span class="stockTags">${tag(`在售 ${lots.length} 条 · 剩 ${exact(stock)}`,'stock')}${g.sold.length?tag('已售空 '+g.sold.length,'gold'):''}</span></div>
      ${gear?`<div class="attrs">✨ ${esc(best.text)}${lots.length>1?' · 共'+lots.length+'件':''}</div><div class="qualities">${quality(best)}</div>`:''}
    </div><div class="cost"><b title="${exact(best.unit)} 金币">${money(best.unit)}</b><small>${sub}</small></div></div>
    <div class="middle"><span class="spot">🧭 ${where(best)}</span>${spark(g)}</div>
    <div class="tail"><span title="${esc(brief)}">${esc(brief)}</span><strong>历史价格与比价 ›</strong></div></article>`;
  }
  function rowLine(r){
    return `<article tabindex="0" role="button" class="box line" data-open="${esc(r.name)}" data-slot="${r.slot}" data-idx="${r.index}">${icon(r,'small')}
      <div class="flexFill"><div class="rowTitle"><b>${esc(r.label)}</b>${metaTags(r)}${quality(r)}</div><div class="spot">🧭 ${where(r)}</div>
      ${r.text?`<div class="attrs">✨ ${esc(r.text)}</div>`:`<small>${esc(packaging(r))}</small>`}</div>
      <div class="cost"><b>${money(r.unit)}</b><small>${exact(r.unit)} 金币</small>${tag('剩 '+exact(r.stock),'stock')}</div></article>`;
  }
  function movement(g){
    const sold=rank==='sold',deal=rank==='bargain';
    const r=sold?g.sold[0]:g.best;
    const basis=g.mode>=3?powerLabel(r)+' 白板':g.mode===2?'综合':'历史';
    const label=sold?tag(soldShops(g)+' 家已售空','gold'):deal?tag('低于'+basis+'参考价 '+percent(g.discount),'green')+(g.record?tag('📉 破历史低'):''):delta(g);
    const desc=sold?`售空标价区间：${money(r.unit)} ~ ${money(g.sold.at(-1).unit)}（中位 ${money(g.soldMedian)}）`:deal?
      `${basis}参考价 ${money(g.reference)} · ${g.sellers} 位可比摊主 · ${g.mode>=3?'同攻':''}库存 ${exact(g.stock)}`:`上期最低 ${money(g.prev)} → 当前 ${money(g.unit)} · 总库存 ${exact(g.stock)}`;
    return `<article class="box line" role="button" tabindex="0" data-open="${esc(g.name)}" ${sold?"data-sold-history":""} ${deal?'data-deal data-idx="'+r.index+'"':''}>${icon(r,'small')}
      <div class="flexFill"><div class="rowTitle"><b>${esc(r.label)}</b>${label}</div><div class="spot">${sold?'参考摊位：':'🧭 '}${where(r)}</div><small>${desc}</small></div>
      <div class="cost ${sold?'soldPrice':''}"><b>${money(sold?g.soldMedian:g.unit)}</b><small>${sold?'售空中位价':deal?exact(g.unit)+' 金币':'原 '+money(g.prev)}</small></div></article>`;
  }
  function paint(append=false){
    const list=$('results');
    list.className=tab==='summary'?'cards':'lines';
    $('listTitles').hidden=tab!=='summary'||!shown.length;
    $('priceTitle').textContent=isRank()?sortLabels[getSort()]+'挂价':'最低单价';
    if(!shown.length){
      list.className='';
      const title=savedOnly&&!saved.size?'还没有收藏，打开物品详情可点击星标收藏':tab==='movers'?'当前筛选下暂无该类异动记录':'没有匹配的在售商品';
      const craft=$('q').value.trim()?'<button data-recipes>查制作配方</button>':'';
      list.innerHTML=`<section class="box empty"><b>${title}</b>${craft}<button data-all>查看全部行情</button></section>`;
    }else{
      const filter=gearFilters();
      const cards=shown.slice(append?list.childElementCount:0,limit).map(r=>tab==='summary'?itemCard(r,filter):tab==='listings'?rowLine(r):movement(r)).join('');
      if(append)list.insertAdjacentHTML('beforeend',cards);else list.innerHTML=cards;
    }
    $('more').hidden=limit>=shown.length;
    $('more').textContent=`加载更多（剩余 ${Math.max(0,shown.length-limit)} ${tab==='listings'?'条':'种'}）`;
  }
  function pastMatches(accepts){
    const section=$('pastMatches');
    section.hidden=true;section.replaceChildren();
    if(tab!=='summary'||!($('q').value.trim()||savedOnly))return;
    const missing=groups.filter(g=>!g.count&&[...g.sold,...g.older].some(accepts));
    const absent=savedOnly&&!$('q').value.trim()?[...saved].filter(n=>!lookup.has(n)):[];
    if(!missing.length&&!absent.length)return;
    section.innerHTML=`<h3>本轮未在售 · 历史查价</h3>`+missing.map(g=>{
      const row=g.best,seen=Math.max(...[...g.sold,...g.older].map(r=>r.observed));
      return `<div><button data-open="${esc(g.name)}" ${g.sold.length?'data-sold-history':''}>${icon(row,'small')}<span>${esc(row.label)}<small>${g.sold.length?'本轮售空':'本轮未见'} · 最近看到 ${shortTime(seen)}</small></span><b>查历史 ›</b></button>${savedOnly?btn('forget',g.name,'取消收藏'):''}</div>`;
    }).join('')+absent.map(n=>`<div>${esc(n)} · 近几轮未见${btn('forget',n,'取消收藏')}</div>`).join('');
    section.hidden=false;
  }
  function render(reset=true){
    if(reset)limit=60;
    document.documentElement.dataset.page=tab;
    setTabs();savedLabel();
    if(switchCatalogue())return;
    const filter=gearFilters(),query=$('q').value.trim();
    const isList=tab==='listings',isMoving=tab==='movers';
    $('sort').hidden=$('toggleGear').hidden=isMoving;
    $('clear').hidden=!$('q').value;
    $('room').hidden=$('floor').hidden=!isList;
    $('exclusiveLabel').hidden=!$('job').value||$('job').value==='全职业';
    $('toggleGear').textContent='⚔️ 装备属性筛选'+(filter.count?' ('+filter.count+')':'');
    $('toggleGear').classList.toggle('on',filter.count>0);
    $('toggleGear').setAttribute('aria-expanded',String(!$('gear').hidden));
    const scoped=query||category!=='all'||filter.count||savedOnly||isList&&($('room').value||$('floor').value);
    $('reset').hidden=!scoped;
    if(!market)return;
    const accepts=predicate(filter);
    matching=live.filter(accepts);
    $('gearSummary').hidden=!filter.count;
    if(filter.count)$('gearHint').textContent=`✨ 已启用 ${filter.count} 项筛选，匹配 ${matching.length} 件在售装备`;
    $('compare').hidden=isList;
    $('ranks').hidden=!isMoving;
    if(isMoving){
      const sets={};
      for(const [key,items] of Object.entries(changed))sets[key]=items.filter(g=>key==='bargain'?accepts(g.best):(key==='sold'?g.sold:g.active).some(accepts));
      $('ranks').innerHTML=Object.entries(ranks).map(([k,label])=>btn('rank',k,`${label} (${sets[k].length})`,rank===k)).join('');
      shown=sets[rank];
      $('count').textContent=rank==='sold'?'参考基准：本轮已售空标价':rank==='bargain'?'参考基准：历史行情与同类摊位，已排除极端标价':'对比基准：上一轮最低单价';
    }else{
      if(isRank())matching=matching.filter(r=>r.kind==='equip');
      shown=rankRows(matching.slice());
      $('count').textContent=(savedOnly?'⭐ 收藏 · ':'')+`共 ${exact(shown.length)} ${isList?'条挂单':'种物品'}`;
    }
    $('metrics').hidden=isMoving||!(scoped||isRank())||!matching.length;
    $('viewMatches').textContent='查看结果 ('+shown.length+')';
    if(!$('metrics').hidden)metrics();
    showingHighlights=tab==='summary'&&!scoped&&getSort()==='popular';
    if(showingHighlights)spotlight();
    showHighlights();
    paint();pastMatches(accepts);marketLinks(query);
  }
  function clearGear(close=false){
    for(const input of els('input,select',$('gear'))){
      if(input.type==='checkbox')input.checked=false;
      else if(input.tagName==='SELECT')input.selectedIndex=0;
      else input.value='';
    }
    if(close)$('gear').hidden=true;
  }
  function clearAll(){
    category='all';savedOnly=false;rank='bargain';
    for(const id of ['q','room','floor'])$(id).value='';
    $('sort').value='popular';clearGear(true);$('categories').scrollLeft=0;
  }
  function go(next,clean=false,saveHistory=true){
    if(dialog.open)dialog.close();
    if(clean)clearAll();
    tab=next;
    if(next==='movers'&&!gearFilters().count)$('gear').hidden=true;
    const target=next==='recipes'?'recipes':savedOnly?'saved':({summary:'market',listings:'listings',movers:'deals'})[next];
    if(saveHistory&&location.hash!=='#'+target)history.pushState(null,'','#'+target);
    render();window.scrollTo(0,0);
  }
  function restore(){
    if(location.hash==='#recipes')return go('recipes',false,false);
    if(tab!=='recipes')clearAll();
    savedOnly=location.hash==='#saved';
    go(location.hash==='#deals'?'movers':location.hash==='#listings'?'listings':'summary',false,false);
  }
  function find(value,seller=false){clearAll();$('q').value=value;go(seller?'listings':'summary');}
  function quick(k){
    clearAll();if(k==='down'||k==='bargain'){rank=k;go('movers');return;}
    if(k==='scroll')category='scroll';else{category='equip';$('sort').value=k;$('gear').hidden=narrowTools.matches;}
    go('summary');
  }
  const apiRoot=document.querySelector('meta[name="community"]')?.content;
  const sessionKey='maplewatch:session:v1';
  const guest=saved;
  let session=apiRoot?read(sessionKey,''):'',member='',revision=0,writing=false,returnBoard=false;
  const aliasesForStars=new Map();
  function alertUser(message){
    if(!dialog.open)return note(message);
    let out=$('socialStatus');
    if(!out){
      out=document.createElement('div');out.id='socialStatus';out.setAttribute('role','status');
      $('dialogBody').prepend(out);
    }
    out.textContent=message;
    $('dialogBody').scrollTop=0;
  }
  async function request(route,body,token=session){
    const headers={};
    if(body&&token)headers.Authorization='Bearer '+token;
    if(body)headers['Content-Type']='application/json';
    let res,data;
    try{
      res=await fetch(apiRoot+'/api/'+route,{method:body?'POST':'GET',headers,credentials:'omit',cache:'no-store',
        body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
      data=await res.json();
    }catch{throw Error('连接失败，请检查网络后重试');}
    if(!res.ok){
      if(res.status===401&&session===token){resetAccount('');if(dialog.open&&(route!=='online'||$('profile')||$('boardView')))dialog.close();}
      throw Error(data.error||'服务暂时不可用');
    }
    return data;
  }
  function paintStars(){
    $('account').textContent=member?'👤 '+member:session?'账号 · 重试':'登录 / 注册';
    const star=$('star');
    if(star&&activeGroup){
      const active=saved.has(activeGroup.name);
      star.textContent=active?'★':'☆';star.setAttribute('aria-pressed',String(active));
      star.title=active?'取消收藏':'收藏物品';star.disabled=writing;
    }
    savedLabel();if(savedOnly)render(false);
  }
  let remoteItems=[];
  function acceptProfile(data){
    member=data.nickname;remoteItems=data.items;
    saved=new Set(remoteItems.map(item=>aliasesForStars.get(item)||item));paintStars();
  }
  function resetAccount(token,store=true){
    const changed=session!==token;
    ++revision;session=token;member='';remoteItems=[];writing=false;
    if(changed)syncOnline();
    if(store)write(sessionKey,session);
    saved=session?new Set():guest;paintStars();
  }
  async function syncProfile(){
    if(!session||writing)return;
    const current=++revision;
    try{
      const data=await request('me',{});
      if(current===revision){acceptProfile(data);if($('socialStatus')&&$('profile'))$('socialStatus').remove();}
    }catch(e){if(current===revision||!session)alertUser(e.message);return false;}
    return true;
  }
  async function changeStars(items,remove=false){
    if(writing)return;
    if(!member){alertUser('请先点账号重试，恢复登录后再收藏');return;}
    const current=++revision;writing=true;paintStars();
    try{
      const data=await request('stars',{items,remove});
      if(current!==revision)return;
      acceptProfile(data);
      if(dialog.open&&$('profile'))showAccount(returnBoard);
      if($('socialStatus'))$('socialStatus').remove();
    }catch(e){if(current===revision||!session)alertUser(e.message);}
    finally{if(current===revision){writing=false;paintStars();}}
  }
  function setSaved(name){
    if(session){
      const remove=saved.has(name);
      return changeStars(remove?remoteItems.filter(x=>(aliasesForStars.get(x)||x)===name):[name],remove);
    }
    if(saved.has(name))saved.delete(name);else saved.add(name);
    if(!write(saveKey,[...guest]))alertUser('当前浏览器仅支持本次访问期间收藏');
    paintStars();
  }
  function showAccount(back=false){
    returnBoard=back;
    if(!session){
      dialogFrame('枫叶集市账号','',`<iframe id="signIn" title="登录或注册" src="${esc(apiRoot)}/login"></iframe>
        <button class="socialLink" id="reloadLogin">无法加载？重新连接</button>`);
      $('reloadLogin').onclick=()=>showAccount(back);
      return;
    }
    const extra=[...guest].filter(n=>!saved.has(n)).slice(0,500);
    dialogFrame('我的账号','',`<section class="socialBox" id="profile">
      <h3>${esc(member)||'暂时无法同步'}</h3>
      <p>${member?'已同步 '+saved.size+' 件收藏。登录同一账号即可在其他设备查看。':'请检查网络，重新连接账号服务。'}</p>
      ${member&&extra.length?`<button class="primary" id="mergeStars">导入本机另外 ${extra.length} 件收藏</button><p>导入后仍保留本机游客收藏。</p>`:''}
      <div class="socialRow"><button id="syncStars">重新同步</button><button id="logout">退出登录</button></div>
    </section>`);
    if($('mergeStars'))$('mergeStars').onclick=()=>changeStars(extra);
    $('syncStars').onclick=async()=>{const node=$('profile');if(await syncProfile()&&dialog.open&&node===$('profile'))showAccount(back);};
    $('logout').onclick=async()=>{
      const old=session;resetAccount('');dialog.close();
      try{await request('logout',{},old);note('已退出，当前显示本机收藏');}
      catch{note('已从本机退出，未能确认服务器会话注销');}
    };
  }
  function showBoard(){
    dialogFrame('💬 留言板','',`<section class="socialBox" id="boardView">
      ${member?`<form id="compose"><textarea id="postText" maxlength="300" required placeholder="分享行情、交流配方，或留下建议…" aria-label="留言内容"></textarea>
      <div class="socialRow"><small>${esc(member)} · 公开留言 · <span id="chars">0</span>/300</small><button class="primary" id="sendPost">发布留言</button></div></form>`:
      '<div class="socialRow"><span>登录后即可发表留言</span><button class="primary" id="joinBoard">登录 / 注册</button></div>'}
      <div class="socialRow boardTitle"><b>最新留言</b><button id="reloadBoard">刷新</button></div>
      <div id="boardRows"></div><button id="olderPosts" hidden>加载更多</button>
    </section>`);
    const rows=$('boardRows'),more=$('olderPosts'),reload=$('reloadBoard');
    let cursor=0;
    async function fetchPosts(append=false){
      if(reload.disabled)return;
      reload.disabled=more.disabled=true;reload.textContent='读取中…';
      $('socialStatus')?.remove();
      try{
        const data=await request('board'+(append?'?before='+cursor:''));
        if(!append)rows.replaceChildren();
        for(const post of data.posts){
          cursor=post.id;
          const box=document.createElement('section');
          box.className='post';
          box.innerHTML=`<div class="socialRow"><b>${esc(post.nickname)}</b><time>${esc(new Date(post.created).toLocaleString('zh-CN',{dateStyle:'short',timeStyle:'short'}))}</time>${post.nickname===member?'<button>删除</button>':''}</div><p></p>`;
          box.querySelector('p').textContent=post.body;
          const drop=box.querySelector('button');
          if(drop)drop.onclick=async()=>{
            if(!confirm('确定删除这条留言？'))return;
            drop.disabled=true;
            try{await request('delete',{id:post.id});await fetchPosts();}
            catch(e){alertUser(e.message);}finally{drop.disabled=false;}
          };
          rows.append(box);
        }
        if(!rows.children.length)rows.innerHTML='<p class="boardEmpty">还没有留言，来写第一条吧。</p>';
        more.hidden=!data.more;
      }catch(e){if(rows===$('boardRows'))alertUser(e.message+'，可点击刷新');}
      finally{reload.disabled=more.disabled=false;reload.textContent='刷新';}
    }
    more.onclick=()=>fetchPosts(true);reload.onclick=()=>fetchPosts();
    if($('joinBoard'))$('joinBoard').onclick=()=>showAccount(true);
    if($('compose')){
      const field=$('postText'),send=$('sendPost');
      field.oninput=()=>{$('chars').textContent=field.value.length;};
      $('compose').onsubmit=async e=>{
        e.preventDefault();if(!field.value.trim()){alertUser('请输入留言内容');return;}if(send.disabled||reload.disabled)return;
        send.disabled=field.disabled=true;
        try{await request('post',{body:field.value});field.value='';field.oninput();await fetchPosts();}
        catch(e){alertUser(e.message);}finally{send.disabled=field.disabled=false;}
      };
    }
    fetchPosts();
  }
  let syncOnline=()=>{};
  function setupOnline(){
    // Keep local previews and offline fixtures out of the public visitor count.
    if(location.origin!=='https://jimmychen111.github.io'&&new URL(apiRoot).hostname!==location.hostname)return;
    const button=$('online'),label=$('onlineLabel'),key='maplewatch:visit:v1';
    const freshId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
    let lastVisit=null,refreshTimer,ticker,busy=false,queued=false,page=1;
    function visitor(){
      const previous=read(key,lastVisit),now=Date.now();
      const id=previous&&/^[a-f0-9]{32}$/.test(previous.id)&&Math.abs(now-previous.at)<120000?previous.id:freshId();
      lastVisit={id,at:now};write(key,lastVisit);
      return id;
    }
    const opened=()=>dialog.open&&$('onlineView');
    const duration=seconds=>[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
    function showCount(total){
      label.textContent=total==null?'在线 · 重试':total+' 人在线';
      button.classList.toggle('unavailable',total==null);
      button.setAttribute('aria-label',total==null?'在线人数未更新，点此重试':'当前在线 '+total+' 人，查看在线用户');
    }
    function paint(data){
      clearInterval(ticker);
      $('onlineSummary').textContent=data.total+' 人在线';
      $('onlineBreakdown').textContent='已登录 '+data.members+' 人 · 游客 '+data.guests+' 人';
      $('onlineNotice').hidden=true;
      $('onlineTable').hidden=false;
      $('onlineRows').innerHTML=data.users.map(person=>`<tr class="${person.self?'isMe':''}">
        <td><span>${esc(person.nickname)}</span>${person.self?'<small>我</small>':''}</td>
        <td>${esc(person.id)}</td><td class="elapsed">${duration(person.seconds)}</td></tr>`).join('');
      const elapsed=els('#onlineRows .elapsed'),received=performance.now();
      ticker=setInterval(()=>{
        if(!opened()){clearInterval(ticker);return;}
        const add=Math.floor((performance.now()-received)/1000);
        elapsed.forEach((node,i)=>node.textContent=duration(data.users[i].seconds+add));
      },1000);
      $('onlinePager').hidden=data.pages===1;
      $('onlinePage').textContent=data.page+' / '+data.pages;
      $('onlineBack').disabled=data.page<=1;
      $('onlineNext').disabled=data.page>=data.pages;
    }
    function failed(){
      clearInterval(ticker);showCount(null);
      if(!opened())return;
      $('onlineRows').replaceChildren();
      $('onlineTable').hidden=$('onlinePager').hidden=true;
      $('onlineSummary').textContent='在线人数暂不可用';
      $('onlineBreakdown').textContent='';
      $('onlineNotice').hidden=false;
      $('onlineNotice').textContent='连接中断，点击刷新重试。';
    }
    async function refresh(){
      clearTimeout(refreshTimer);
      if(document.hidden)return;
      if(busy){queued=true;return;}
      busy=true;
      const token=session,view=opened(),index=page;
      if(view)$('onlineReload').disabled=true;
      try{
        const result=await request('online',{visitor:visitor(),details:!!view,page:index},token);
        if(token!==session||index!==page)return;
        showCount(result.total);
        if(view&&view===opened()){
          if(index>result.pages){page=result.pages;queued=true;return;}
          paint(result);
        }
      }catch{
        if(token===session)failed();
      }finally{
        busy=false;
        if(opened())$('onlineReload').disabled=false;
        const delay=queued?0:opened()?20000:50000;
        queued=false;
        if(!document.hidden)refreshTimer=setTimeout(refresh,delay);
      }
    }
    button.onclick=()=>{
      page=1;
      dialogFrame('在线用户','',`<section id="onlineView" class="socialBox">
        <div class="socialRow"><div><strong id="onlineSummary">正在读取…</strong><small id="onlineBreakdown"></small></div>
          <button id="onlineReload">刷新</button></div>
        <p id="onlineNotice" role="status" hidden></p>
        <table id="onlineTable" hidden aria-label="当前在线用户">
          <thead><tr><th>昵称</th><th>公开 ID</th><th>本次在线时长</th></tr></thead>
          <tbody id="onlineRows"></tbody>
        </table>
        <div class="socialRow" id="onlinePager" hidden><button id="onlineBack">上一页</button><small id="onlinePage"></small><button id="onlineNext">下一页</button></div>
        <p class="onlineHelp">统计最近 2 分钟访问本站的用户。同一账号只计一次，游客使用临时 ID。时长从本次进入网站算起。</p>
      </section>`);
      $('onlineReload').onclick=refresh;
      $('onlineBack').onclick=()=>{if(!busy&&page>1){page--;refresh();}};
      $('onlineNext').onclick=()=>{if(!busy){page++;refresh();}};
      refresh();
    };
    dialog.addEventListener('close',()=>{
      if(dialog.open)return;
      clearInterval(ticker);
      if($('onlineView'))$('dialogBody').replaceChildren();
    });
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){clearTimeout(refreshTimer);clearInterval(ticker);}
      else refresh();
    });
    window.addEventListener('online',refresh);
    window.addEventListener('offline',failed);
    window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
    button.hidden=false;syncOnline=refresh;refresh();
  }
  function setupCommunity(){
    if(!apiRoot){
      $('board').onclick=()=>dialogFrame('💬 留言板','','<section class="socialBox"><h3>留言板暂未开放</h3><p>开放后，大家可以在这里分享行情、交流配方。登录后即可发表留言。</p></section>');
      return;
    }
    $('account').hidden=false;
    $('board').onclick=showBoard;$('account').onclick=()=>showAccount();
    window.addEventListener('message',e=>{
      if(!dialog.open||e.origin!==apiRoot||!$('signIn')||e.source!==$('signIn').contentWindow)return;
      if(e.data?.type==='maple-auth-mode'){
        $('signIn').classList.toggle('registering',e.data.register===true);
        return;
      }
      if(e.data?.type!=='maple-login')return;
      resetAccount(e.data.token);acceptProfile(e.data);
      if(returnBoard)showBoard();else showAccount();
    });
    window.addEventListener('storage',e=>{
      if(e.key===sessionKey||e.key===null){
        if(dialog.open)dialog.close();resetAccount(read(sessionKey,''),false);syncProfile();
      }
    });
    window.addEventListener('focus',()=>{if(!dialog.open)syncProfile();});
    if(session){resetAccount(session,false);syncProfile();}
    setupOnline();
    setInterval(()=>{if(session&&savedOnly&&!document.hidden&&!dialog.open)syncProfile();},60000);
  }
  function dialogFrame(title,head,body){
    const content=$('dialogBody');
    $('dialogHead').innerHTML=`${head||`<h2 id="dialogTitle">${esc(title)}</h2>`}<button id="close" aria-label="关闭窗口" data-close>×</button>`;
    content.innerHTML=body;
    if(!dialog.open)dialog.showModal();
    content.scrollTop=0;
  }
  function about(){
    if(!market)return;
    const m=market.meta,missed=gapTotal(m),perRoom=new Map(m.unread||[]);
    dialogFrame('🧭 1 线采集范围','',`<section class="explain"><h3 class="scanTime"><span>${date(m.start)} 至</span> <span>${date(m.at)}（北京时间）</span></h3>
      <div class="map">${Array.from({length:22},(_,i)=>{
        const n=i+1,count=perRoom.get(n);
        return `<span class="${m.rooms.includes(n)?'visited':''}${count?' withGaps':''}" title="${n} 洞${count?'漏读 '+count+' 摊':m.rooms.includes(n)?'已读完':'未进入'}">${n}</span>`;
      }).join('')}</div>
      ${missed?`<section class="coverageDetail"><b>已读 ${m.shops} / ${m.shops+missed} 摊，漏读 ${missed} 摊</b>
        <div>${gapRooms(m)}</div>价格和库存只统计已读挂单，漏读的摊位不计入售空。</section>`:''}
      <p>已进入 ${ranges(m.rooms)} 洞，已读 ${m.shops} 个摊位，${exact(live.length)} 条在售，${exact(all.length-live.length)} 条售空。${m.review?'另有 '+m.review+' 条待核对，未公开。':''}</p>
      <p>${m.skipped.length?'灰色洞号本轮未进入，无法判断有无商品。':'本轮已进入全部洞口。'}</p>
      <h3>如何对比价格</h3><p>所有价格以冒险币为单位。每组标价除以每组件数得到单价，统计中每条挂单权重相同。物品名称相同的装备可能有不同的属性。售空记录不参与在售行情统计。</p>
      <p>涨跌榜比较近两轮最低单价。两轮覆盖的洞口不同时，最低价也可能变化。售空只说明采集时已无库存，挂价无法证明实际成交价。</p>
      <h3>历史售价与历史成交参考</h3>
      <p>保留最近 48 轮行情，包括当前轮。有漏读的轮次会标明数量。每轮每格在售标价各算一条，持续在售的商品在每轮都会记录。均价按单价取算术平均，不按库存加权。图表按采集轮次排列，明细显示摊位的实际采集时间，均为北京时间。</p>
      <p>成交参考只收录明确标记“售空”的格子，按首次观察的轮次计入。按摊主、洞层、物品、组价和组量匹配，优先同格，移位后按相同条件逐条合并。上轮同格在售、本轮售空时可筛选“在售转售空”。缺少摊主的记录仅展示，无法可靠去重。遗漏、下架和跳洞均不算售空。同价重挂可能被合并。</p>
      <p>首次看到售空的时间不代表实际交易时间，售空标价也无法确认实付金额或成交件数。图表空白表示当轮无相应样本。</p>
      <h3>精选捡漏怎么算</h3><p>每位摊主只取最低单价。剔除低于本轮中位价四分之一或高于四倍的极端挂价。低于参考价十分之一的商品不进捡漏榜，仍可在普通行情和涨跌榜中查看。</p>
      <p>普通商品有三位以上可比摊主时，比较本轮摊主中位价与历史各轮中位价的中位数，取较低者。便宜至少 18% 才入选。摊主较少时，要求低于历史参考价至少 20%，仅有一轮历史还要创出新低。仅两条挂单且中位价超过最低价两倍的历史样本不参与。</p>
      <p>白板武器只比较同编号、未强化且卷数完整的装备。法杖按相同魔攻比，其他武器按相同攻击力比。至少需要三位摊主，最低价比其余摊主的中位价便宜至少 20% 才入选。请查看各件装备的其他属性再决定。</p>
      <h3>图标与属性</h3><p>图标和说明来自本地道具库。同名且无法区分编号的商品使用同名参考图。强化等级来自装备名称旁的加号数字，白板区间和属性评价为估算，实际以游戏内为准。</p>
      <p>搜索记录和收藏仅保存在当前浏览器。热搜按本机浏览次数排列，热门物品按本轮在售商人数补充。</p>
      <h3>近期采集记录</h3>${[...market.history,m].reverse().map(h=>`<p>${date(h.at)}　${ranges(h.rooms)} 洞 ${gapNote(h)}</p>`).join('')}</section>`);
  }
  function changelog(){
    dialogFrame('📝 枫叶集市更新日志','',`<section class="explain"><h3>漏读摊位提示</h3><p>本轮有摊位未能读取时，页头显示已读和漏读数量。点击提示查看洞号。物品历史走势也会标出漏读的轮次。</p><h3>在线用户</h3><p>点击页头的在线人数，可查看公开 ID、昵称与本次在线时长。同一账号多端登录只计一次。</p><h3>独立配方页</h3><p>点导航栏的“配方”查看全部可制作的物品。选择“只搜材料”可反查用途。按职业、制作方式筛选，点开成品核对材料、用量和报价。</p><h3>冒险助手 · 道具资料</h3><p>新增飞镖、子弹、箭矢弩矢等八类道具。可查询制作地点、材料用量和本轮报价，点击材料名查看用途，点击查价查看摊位。</p><p>在搜索框旁点“道具”查看冒险助手资料。点开商品能查看制作要求和材料用途。宝石合成按道具包中的权重显示随机产出概率。</p><h3>2026 年 12 月 26 日 · 历史查价</h3>
      <p>点击物品切换历史售价和历史成交参考。可按时间、摊主和装备属性筛选，展开明细核对组价、单价与位置。本轮没在售的商品也能搜到历史。成交参考按售空标价去重，无法确认实际成交金额。</p>
      <h3>横屏与竖屏排版</h3>
      <p>筛选栏可切换卡片、单列和竖屏适应。自动模式根据窗口方向和宽度调整。用单列逐行比价，用竖屏查看紧凑的双列或单列。点击“热搜与精选捡漏”可展开推荐。浏览器会记住排版选择。</p>
      <h3>图标与捡漏榜</h3>
      <p>优先加载价格与首屏图标，剩余图片在后台补齐。白底金枫叶卷轴可用“必成”或“耳环必成”搜索。白板武器支持同攻比价，精选捡漏按摊主去重并剔除极端标价。</p>
      <h3>查价与装备对比</h3>
      <p>支持按多个关键词、洞号、商人和编号查找。手机底部可直接切换汇总、明细和异动榜。点击物品打开详情，点击星标收藏，点击位置复制路线。</p>
      <p>新增攻击、魔攻、职业、强化等级和剩余卷数的组合筛选。道具图鉴可查看掉落怪物、怪物卡片资料和配方，点击锻造材料可以直接查价。</p>
      <p>价格曲线可切换最低价、中位价、均价和库存。点击或拖动图表可比较采集记录。在售挂单和售空标价分开展示。</p>
      <h3>2026 年 12 月 26 日 · 首次上线</h3><p>自由市场 1 线采集完成后自动更新。公开行情展示摊主名，隐藏店名。</p>
      <button data-about>查看采集范围与计算方式 ›</button></section>`);
  }
  function clearCache(){
    const amount=[dataKey,artKey,historyKey].reduce((n,k)=>n+new Blob([rawCache(k)||'']).size,0);
    const size=amount?'约 '+(amount/1048576).toFixed(1)+' MB ':'';
    dialogFrame('🧹 清理缓存','',`<section class="explain"><p>清除当前浏览器中${size}行情、历史与图标缓存并重新加载。保留收藏和最近查看，不影响已发布的市场数据。</p><div class="actions"><button data-close>取消</button><button class="on" data-purge>清理并刷新</button></div></section>`);
  }
  // Keep the catalogue independent of the current market and its filters.
  let catalogue=null,catalogueLoad=null,recipeGroup='',recipeLimit=36,recipeHits=[];
  const recipeGroups=[
    ['','全部'],['战士装备锻造','战士'],['魔法师装备锻造','魔法师'],['弓箭手装备锻造','弓箭手'],
    ['飞侠装备锻造','飞侠'],['海盗装备锻造','海盗'],['宝石/通用合成','宝石与通用'],
    ['ammo','飞镖与弹药'],['other','其他制作']
  ];
  function recipeEntries(book){
    const allIds=new Set([...book.original.keys(),...book.links.filter(r=>r.plans.length).map(r=>r.id)]);
    return [...allIds].map(id=>{
      const item=book.items[id],forge=book.original.get(id),info=book.guide.get(id),plans=info?.plans||[];
      const name=info?.name||item.name,group=forge?.category||(['飞镖','子弹','箭矢弩矢'].includes(info.category)?'ammo':'other');
      const names=unique([name,item.name,...(info?.aliases||[]),String(id)].map(norm));
      const product=[...names,norm(item.sub),norm(forge?.category),norm(info?.category)].join(' ');
      const ingredients=[];
      if(forge){
        for(const [k,n] of forge.materials)ingredients.push([k,book.items[k].name,n]);
        if(forge.extra)ingredients.push([forge.extra,book.items[forge.extra].name,null]);
      }
      const list=ingredients.slice();
      for(const p of plans)list.push(...p.ingredients);
      const material=norm(list.flatMap(([k,n])=>[n,k||'',book.items[k]?.name,...(book.guide.get(k)?.aliases||[])]).join(' '));
      const locations=unique(plans.flatMap(p=>p.locations.map(l=>l.npc+' '+l.map)));
      const search=[product,material,norm(locations.join(' '))].join(' ');
      return {id,name,item,group,forge,info,plans,names,product,material,search,locations,
        ingredients:forge?ingredients:plans[0].ingredients};
    });
  }
  function clearRecipeFilters(query=''){
    $('recipeQ').value=query;
    $('recipeScope').value='any';$('recipeMethod').value='';
    recipeGroup='';recipeLimit=36;
    $('recipeCategories').scrollLeft=0;
  }
  function recipeCard(r,prices){
    const {id,name,item,ingredients,plans,forge,info}=r;
    const quote=prices.get(id),label=forge?forge.category.replace('装备锻造','锻造'):info.category;
    const fee=forge?forge.fee:plans[0].fee;
    const required=ingredients.filter(v=>v[2]!=null);
    const materials=required.map(([,n,k])=>`<span>${esc(n)} <b>×${exact(k)}</b></span>`).join('');
    const source=forge?'角色 Lv.'+forge.level+' · 技能 Lv.'+forge.skill:esc(plans[0].locations[0]?.npc||'NPC 制作');
    const detail=forge?.outcomes?tag('随机产出','blue'):forge&&plans.length?tag('两种做法','gold'):'';
    const marketPrice=quote?'成品最低 '+money(quote.unit):market?'成品暂无报价':'暂无行情';
    return `<button class="box recipeCard" data-recipe="${id}" aria-haspopup="dialog">
      <span class="recipeHeading">${linkArt(item)}<span><strong>${esc(name)}</strong><small>${esc(label)} · ${id}</small></span>${detail}<b aria-hidden="true">›</b></span>
      <span class="recipeIngredients">${materials}</span>
      <span class="recipeBottom"><span>${source}</span><span>${fee==null?'制作费未注明':'制作费 '+money(fee)}</span></span>
      <span class="recipePrice">${marketPrice}<b>查看配方 ›</b></span>
    </button>`;
  }
  function paintRecipes(append=false){
    const list=$('recipeRows'),count=$('recipeCount'),more=$('recipeMore');
    const query=$('recipeQ').value.trim(),scope=$('recipeScope').value,method=$('recipeMethod').value;
    $('recipeClear').hidden=!$('recipeQ').value;
    $('recipeReset').hidden=!(query||recipeGroup||scope!=='any'||method);
    for(const node of els('[data-recipe-group]')){
      const selected=node.dataset.recipeGroup===recipeGroup;
      node.classList.toggle('on',selected);node.setAttribute('aria-pressed',String(selected));
    }
    if(!catalogue)return;
    if(!append){
      const tokens=words(query),whole=norm(query);
      recipeHits=catalogue.filter(r=>{
        if(recipeGroup&&recipeGroup!==r.group)return false;
        if(method==='forge'&&!r.forge||method==='npc'&&!r.plans.length||method==='random'&&!r.forge?.outcomes)return false;
        const hay=scope==='product'?r.product:scope==='ingredient'?r.material:r.search;
        return tokens.every(t=>hay.includes(t));
      });
      if(query&&scope!=='ingredient'){
        const score=r=>r.names.includes(whole)?0:tokens.every(t=>r.product.includes(t))?1:2;
        recipeHits.sort((a,b)=>score(a)-score(b));
      }
      list.replaceChildren();
    }
    count.textContent=`共 ${recipeHits.length} 种成品`;
    $('recipeCaption').textContent='点成品查看用量与估价，点材料查价';
    const start=append?list.childElementCount:0,prices=recipeQuotes();
    list.insertAdjacentHTML('beforeend',recipeHits.slice(start,recipeLimit).map(r=>recipeCard(r,prices)).join(''));
    if(!recipeHits.length)list.innerHTML='<div class="box empty"><b>没有匹配的配方</b>试试成品名、材料名或编号。<div><button data-reset-recipes>查看全部配方</button></div></div>';
    more.hidden=recipeLimit>=recipeHits.length;
    more.textContent='加载更多配方（剩余 '+Math.max(0,recipeHits.length-recipeLimit)+' 种）';
  }
  function filterRecipes(){
    recipeLimit=36;paintRecipes();window.scrollTo(0,0);
  }
  function showCatalogue(){
    if(!$('recipeCategories').childElementCount)$('recipeCategories').innerHTML=recipeGroups.map(([key,n])=>btn('recipe-group',key,n,recipeGroup===key)).join('');
    paintRecipes();
    if(catalogue||catalogueLoad)return;
    $('recipeIntro').hidden=false;
    $('recipeCount').textContent='加载中…';$('recipeCaption').textContent='正在读取制作资料…';
    $('recipeRows').innerHTML='';$('recipeMore').hidden=true;
    const pending=catalogueLoad=recipeBook();
    pending.then(book=>{
      if(catalogueLoad!==pending)return;
      catalogue=recipeEntries(book);
      if(tab==='recipes')paintRecipes();
    }).catch(()=>{
      if(catalogueLoad!==pending)return;
      $('recipeCount').textContent='暂未加载';
      $('recipeCaption').textContent='配方资料暂时无法读取';
      $('recipeRows').innerHTML='<div class="box empty"><b>配方加载失败，请检查网络。</b><button data-retry-recipes>重新加载配方</button></div>';
    }).finally(()=>{if(catalogueLoad===pending)catalogueLoad=null;});
  }
  function switchCatalogue(){
    const active=tab==='recipes';
    for(const id of ['recipeFind','recipePage','recipeTools'])$(id).hidden=!active;
    for(const id of ['search','itemGuide','boxes'])$(id).hidden=active;
    document.title=active?'制作配方 · 枫叶集市':'MapleSchool市场查价助手 · 枫叶集市';
    if(active)showCatalogue();
    return active;
  }
  $('recipeFind').onsubmit=e=>{e.preventDefault();filterRecipes();$('recipeQ').blur();};
  $('recipeClear').onclick=()=>{$('recipeQ').value='';filterRecipes();$('recipeQ').focus();};
  $('recipeQ').oninput=$('recipeMethod').onchange=$('recipeScope').onchange=filterRecipes;
  $('recipeReset').onclick=()=>{clearRecipeFilters();filterRecipes();};
  $('recipeMore').onclick=()=>{recipeLimit+=36;paintRecipes(true);};

  // The recipe index is independent of each market snapshot. Resolve prices afresh by ID.
  let recipeRequest=null;
  function recipeBook(){
    if(!recipeRequest)recipeRequest=fetch('./data/recipes.json?v=261227craft1',{credentials:'omit',signal:AbortSignal.timeout(45000)})
      .then(async response=>{
        if(!response.ok)throw Error('配方暂不可用');
        const {atlas,items,recipes,links=[],boxes={towns:[],prizes:[]},scrolls=[]}=await response.json();
        const byId=new Map(),uses=new Map(),outcomes=new Map();
        const add=(map,id,r)=>{if(!map.has(id))map.set(id,[]);map.get(id).push(r);};
        for(const r of recipes){
          byId.set(r.id,r);
          const ids=r.materials.map(([id])=>id);
          if(r.extra)ids.push(r.extra);
          for(const id of unique(ids))add(uses,id,r);
          for(const [id] of r.outcomes||[])if(id!==r.id)add(outcomes,id,r);
          r.product=norm([r.id,items[r.id].name,items[r.id].sub,r.category].join(' '));
          r.search=r.product+' '+norm(ids.map(id=>id+' '+items[id].name).join(' '));
        }
        const original=new Map(byId);
        const guide=new Map(links.map(r=>[r.id,r]));
        for(const r of links){
          r.product=norm([r.id,r.name,items[r.id].name,r.category,...r.aliases].join(' '));
          r.search=r.product+' '+norm(r.plans.flatMap(p=>[
            ...p.ingredients.map(([id,n])=>[id,n,items[id]?.name].join(' ')),
            ...p.locations.map(l=>l.npc+' '+l.map)
          ]).join(' '));
          byId.set(r.id,r);
        }
        const boxById=new Map();
        for(const r of boxes.prizes){
          r.search=norm([r.name,r.id,...r.towns].join(' '));
          if(r.id)boxById.set(r.id,r);
        }
        const scrollById=new Map();
        for(const r of scrolls){
          r.search=norm([r.id,r.name,items[r.id]?.name,r.info,...Object.keys(r.sources),...Object.values(r.sources).flat(),...r.quests,...r.extra].join(' '));
          if(r.id)scrollById.set(r.id,r);
        }
        return {atlas:indexMonsters(atlas,items),items,recipes,byId,uses,outcomes,links,original,guide,boxes,boxById,scrolls,scrollById};
      }).catch(err=>{recipeRequest=null;throw err;});
    return recipeRequest;
  }
  function linkMatches(book,query){
    const tokens=words(query);
    if(!tokens.length)return [];
    const score=r=>r.id===+query||[r.name,...r.aliases].some(n=>norm(n)===norm(query))?0:
      tokens.every(t=>r.product.includes(t))?1:2;
    return book.links.filter(r=>tokens.every(t=>r.search.includes(t))).sort((a,b)=>score(a)-score(b));
  }
  function linkArt(item){
    return validIcon(item.icon)?icon({meta:{src:png(item.icon)}},'small'):'';
  }
  function linkLabel(book,r){
    const p=r.plans[0],quote=book.quotes.get(r.id);
    const price=quote?'最低 '+money(quote.unit):'暂无报价';
    const hint=p?p.ingredients.length+' 种材料':r.usedBy.length?'可制 '+r.usedBy.length+' 种道具':'查看资料';
    return `<button data-recipe="${r.id}" class="usageBtn">${linkArt(book.items[r.id])}<span><strong>${esc(r.name)}</strong><small>${esc(r.category)} · ${price}</small></span><b>${hint} ›</b></button>`;
  }
  function boxMatches(book,query,town=''){
    const terms=words(query);
    return book.boxes.prizes.filter(r=>(!town||r.towns.includes(town))&&terms.every(t=>r.search.includes(t)));
  }
  function boxSource(r){
    if(!r)return '';
    return `<div class="craftRelated boxSource"><b>快乐百宝箱</b>${r.towns.map(t=>`<button data-town="${esc(t)}">${esc(t)} ›</button>`).join('')}</div>`;
  }
  async function openBoxes(town='',query=''){
    chart=null;historyView=null;activeGroup=null;
    dialogFrame('🎁 快乐百宝箱','','<section id="boxView">正在读取奖池…</section>');
    const root=$('boxView');
    let book;
    try{book=await recipeBook();}
    catch{
      if(root.isConnected){
        root.innerHTML='奖池读取失败。<button class="craftLink">重试</button>';
        el('button',root).onclick=()=>openBoxes(town,query);
      }
      return;
    }
    if(!root.isConnected||!dialog.open)return;
    const prices=recipeQuotes();
    const {towns,prizes}=book.boxes;
    root.innerHTML=`<div class="boxTools"><input id="boxQ" type="search" maxlength="100" aria-label="搜索奖品、地点或编号" placeholder="搜奖品、地点或编号">
      <select id="boxTown" aria-label="百宝箱地点"><option value="">全部地点</option>${towns.map(t=>`<option value="${esc(t)}">${esc(t)} · ${prizes.filter(r=>r.towns.includes(t)).length} 种</option>`).join('')}</select></div>
      <div class="wxScope"><span id="boxCount" role="status"></span><button id="boxLive" aria-pressed="false">只看在售</button></div>
      <small>来源为冒险助手 NPC 查询。同名奖品合并显示，未公布抽取概率和数量。卷轴百分比为使用成功率。</small>
      <div id="boxRows"></div><button id="boxMore">加载更多</button>`;
    const q=$('boxQ'),place=$('boxTown'),rows=$('boxRows'),more=$('boxMore'),sale=$('boxLive');
    q.value=query;place.value=town;
    let filtered=[],limit=0,inStock=false;
    function append(){
      const page=filtered.slice(limit,limit+36);
      rows.insertAdjacentHTML('beforeend',page.map(r=>{
        const quote=prices.get(r.id);
        const price=quote?'最低 '+money(quote.unit)+' · 库存 '+exact(quote.stock):r.id?'暂无报价':r.ambiguous?'多个同名编号':'未匹配编号';
        const art=r.id?linkArt(book.items[r.id]):'';
        return `<button class="boxRow" data-material="${esc(r.name)}" data-item-id="${r.id||''}">${art}<span><strong>${esc(r.name)}</strong><small>${r.towns.map(esc).join('、')}</small><b>${price} · ${r.id?'查价':'按名称查找'} ›</b></span></button>`;
      }).join(''));
      limit+=page.length;more.hidden=limit>=filtered.length;
    }
    function filter(){
      const matches=boxMatches(book,q.value,place.value);
      filtered=inStock?matches.filter(r=>prices.has(r.id)):matches;
      $('boxCount').textContent=(place.value||towns.length+' 个地点')+' · '+filtered.length+' 种奖品';
      rows.textContent=filtered.length?'':'没有符合条件的奖品，请调整筛选。';
      limit=0;append();
    }
    q.oninput=place.onchange=filter;more.onclick=append;
    sale.onclick=()=>{inStock=!inStock;sale.setAttribute('aria-pressed',String(inStock));filter();};
    filter();
  }
  const mobNorm=value=>norm(value).replace(/\s+/g,'').replaceAll('・','·').replaceAll('黃金法冠','黄金法冠');
  function indexMonsters(atlas,items){
    const {monsters,loot,cards}=atlas;
    const names=new Map(),sourceById=new Map(),byCard=new Map(),sourceByName=new Map();
    function add(map,key,row){
      if(!map.has(key))map.set(key,[]);
      const group=map.get(key);
      if(group.at(-1)!==row)group.push(row);
    }
    for(const d of loot){
      d.product=items[d.id]?.name||d.name;
      d.terms=unique([d.name,d.product,d.id].filter(Boolean).map(mobNorm));
    }
    monsters.forEach((m,i)=>{
      m.index=i;
      m.keys=[m.name,m.original||m.name];
      names.set(m.name,m);
      names.set((m.original||m.name)+' Lv.'+m.level+' '+m.type,m);
      for(const id of [...m.cards,...(m.candidates||[])]){
        const card=cards[id];
        m.keys.push(card.name,items[id].name,String(card.mob),String(id));
        add(byCard,id,m);
      }
      m.keys=unique(m.keys.map(mobNorm));
      m.areas=m.maps.map(mobNorm);
      m.info=[m.type,'Lv.'+m.level,m.weakness].filter(Boolean).map(mobNorm);
      m.drops=m.loot.map(id=>loot[id]);
      for(const item of m.drops){
        if(item.id)add(sourceById,item.id,m);
        add(sourceByName,item.name,m);
      }
    });
    return {...atlas,names,sourceById,sourceByName,byCard};
  }
  function monsterHits(book,query,mode='',type='',strict=false){
    const tokens=words(query).map(mobNorm),whole=mobNorm(query);
    const hit=values=>values.some(k=>k===whole);
    const matches=(values,t)=>values.some(k=>strict?k===whole:k.includes(t));
    const result=[];
    for(const m of book.atlas.monsters){
      if(type&&m.type!==type)continue;
      let reason='',rank=9,matched=true;
      if(whole){
        for(const t of strict?[whole]:tokens){
          if((!mode||mode==='name')&&matches(m.keys,t)){
            rank=Math.min(rank,mobNorm(m.name)===whole?0:hit(m.keys)?1:4);
            continue;
          }
          const place=(!mode||mode==='map')&&m.areas.findIndex(v=>strict?v===whole:v.includes(t));
          if(place!==false&&place>=0){
            if(!reason)reason='出没地 · '+m.maps[place];
            rank=Math.min(rank,m.areas[place]===whole?2:5);
            continue;
          }
          const item=(!mode||mode==='drop')&&m.drops.find(d=>matches(d.terms,t));
          if(item){
            if(!reason)reason='掉落 · '+item.name;
            rank=Math.min(rank,hit(item.terms)?3:6);
            continue;
          }
          if(!mode&&!strict&&m.info.some(x=>x.includes(t)))continue;
          matched=false;break;
        }
      }
      if(matched)result.push({m,rank,reason});
    }
    return result.sort((a,b)=>a.rank-b.rank||a.m.level-b.m.level||a.m.index-b.m.index);
  }
  function mobFace(book,m){
    const art=book.items[m.cards[0]];
    return art?.icon?linkArt(art):'<span class="mobBlank" aria-hidden="true">◆</span>';
  }
  function mobButton(m,label=m.name,cls='mobLink'){
    return '<button class="'+cls+'" data-mob="'+m.index+'">'+esc(label)+'</button>';
  }
  function mobOrigins(book,id){
    const a=book.atlas,ms=a.sourceById.get(id),profiles=a.byCard.get(id);
    const group=(label,rows)=>rows?.length?'<section class="mobOrigins"><strong>'+label+' · '+rows.length+'</strong><div>'+rows.map(m=>mobButton(m,m.name+' Lv.'+m.level)).join('')+'</div></section>':'';
    return group(profiles?.some(m=>m.candidates)?'皮亚奴斯 · 卡片编号与左右侧对应待确认':'冒险助手 · 对应怪物',profiles)+group('冒险助手 · 掉落怪物',ms);
  }

  async function openMonsters(query='',target=null,scope='',exactOnly=false){
    chart=null;historyView=null;activeGroup=null;
    dialogFrame('怪物图鉴','','<section id="monsterView">正在读取怪物图鉴…</section>');
    const root=$('monsterView'),body=$('dialogBody');
    let book;
    try{book=await recipeBook();}
    catch{
      if(root.isConnected){
        root.innerHTML='图鉴读取失败。<button class="craftLink">重试</button>';
        el('button',root).onclick=()=>openMonsters(query,target,scope,exactOnly);
      }
      return;
    }
    if(!root.isConnected||!dialog.open)return;
    const a=book.atlas,prices=recipeQuotes(),types=unique(a.monsters.map(m=>m.type));
    root.innerHTML=`<section id="mobList">
      <div class="mobTools">
        <input id="mobQ" type="search" autocomplete="off" maxlength="100" aria-label="查找怪物、出没地、掉落或编号" placeholder="搜怪物、出没地、掉落或编号">
        <select id="mobScope" aria-label="按字段查找"><option value="">全部字段</option><option value="name">怪物 / 卡片</option><option value="map">出没地</option><option value="drop">掉落物</option></select>
      </div>
      <div class="mobFilters"><span id="mobResults" role="status"></span>
        <select id="mobType" aria-label="怪物类型"><option value="">全部类型</option>${types.map(v=>'<option>'+esc(v)+'</option>').join('')}</select>
        <button id="mobExact" aria-pressed="false">精准匹配</button>
      </div>
      <div id="mobRows"></div><button id="mobMore" hidden>加载更多怪物</button>
    </section><section id="mobDetail" hidden></section>`;
    const q=$('mobQ'),field=$('mobScope'),type=$('mobType'),toggle=$('mobExact'),list=$('mobList'),rows=$('mobRows'),more=$('mobMore'),detail=$('mobDetail');
    let strict=exactOnly,filtered=[],shown=0,scroll=0;
    q.value=query;field.value=scope;
    function append(){
      const slice=filtered.slice(shown,shown+36);
      rows.insertAdjacentHTML('beforeend',slice.map(({m,reason})=>{
        const text=reason||m.maps[0]||'暂无出没地记录';
        return `<button class="mobRow" data-profile="${m.index}">
          ${mobFace(book,m)}<span><strong>${esc(m.name)}</strong>
          <small>${esc(text)}</small><small>${m.maps.length} 个出没地 · ${m.loot.length} 条掉落</small></span>
          <span class="mobLevel">Lv.${m.level}${m.type==='BOSS'?'<b>BOSS</b>':''}</span></button>`;
      }).join(''));
      shown+=slice.length;more.hidden=shown>=filtered.length;
    }
    function filter(){
      filtered=monsterHits(book,q.value,field.value,type.value,strict);
      toggle.setAttribute('aria-pressed',String(strict));
      $('mobResults').textContent=filtered.length+' 只怪物';
      rows.textContent='';
      if(!filtered.length)rows.innerHTML='<p class="mobNone">没有符合条件的怪物。<button data-unfilter>清空筛选</button></p>';
      shown=0;append();
    }
    function showList(){
      $('dialogTitle').textContent='怪物图鉴';
      detail.hidden=true;list.hidden=false;body.scrollTop=scroll;
    }
    function inspectMonster(m){
      if(!m)return;
      scroll=body.scrollTop;
      list.hidden=true;detail.hidden=false;
      $('dialogTitle').textContent=m.name+' · 怪物图鉴';
      paintMonster(book,m,prices,detail);
      body.scrollTop=0;
      el('[data-mob-back]',detail)?.focus({preventScroll:true});
    }
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b)return;
      const d=b.dataset;
      if('profile' in d)inspectMonster(a.monsters[+d.profile]);
      if('mobBack' in d){
        const selected=d.mobBack;
        showList();
        (el('[data-profile="'+selected+'"]',rows)||q).focus({preventScroll:true});
      }
      if('unfilter' in d||'mapQuery' in d||'dropQuery' in d){
        type.value='';strict=!('unfilter' in d);
        field.value='mapQuery' in d?'map':'dropQuery' in d?'drop':'';
        q.value=d.mapQuery??d.dropQuery??'';
        scroll=0;filter();showList();q.focus({preventScroll:true});
      }
    });
    q.oninput=field.onchange=type.onchange=filter;
    q.onkeydown=e=>{if(e.key==='Enter'&&filtered.length===1)inspectMonster(filtered[0].m);};
    toggle.onclick=()=>{strict=!strict;filter();};
    more.onclick=append;
    filter();
    if(target!=null)inspectMonster(a.monsters[target]);
  }

  function paintMonster(book,m,prices,detail){
    const maps=m.maps.map(place=>`<button data-map-query="${esc(place)}">${esc(place)}</button>`).join('');
    const phases=[];
    for(const cell of m.stages){
      if(!phases.length||cell.endsWith(':'))phases.push(esc(cell));
      else if(cell!=='\\')phases[phases.length-1]+=' · '+esc(cell);
    }
    const cards=[...m.cards,...(m.candidates||[])].map(id=>{
      const c=book.atlas.cards[id],item=book.items[id];
      return `<div class="mobCard"><button class="mobLink" data-material="${esc(item.name)}" data-item-id="${id}">${esc(item.name)} ›</button>
        ${esc(c.tab)} · 卡片 ${id} · 怪物 ${c.mob} · ${esc(c.name)} Lv.${c.level}
        ${c.maps.length?'<p>'+c.maps.map(esc).join('、')+'</p>':''}</div>`;
    }).join('');
    const stat=(key,value)=>'<span class="mobMetric">'+key+'<strong>'+esc(value)+'</strong></span>';
    const groups=['全部','装备','消耗品','其它'];
    detail.innerHTML=`<div class="mobNav"><button class="mobLink" data-mob-back="${m.index}">‹ 返回列表</button><small>来源 · 冒险助手</small></div>
      <div class="mobStats">${mobFace(book,m)}<div><strong>${esc(m.name)}</strong><small>Lv.${m.level} · ${esc(m.type)}${m.timing?.length?' · '+esc(m.timing.join(' ')):''}</small></div>
      ${stat('生命值',m.hp)}${stat('经验值',m.exp)}${stat('弱点',m.weakness||'未标注')}</div>
      <section><h3>出没地 <small>${m.maps.length} 处</small></h3><div class="mobAreas">${maps||'小程序未列出地点'}</div></section>
      ${m.stages.length?`<details class="mobExtra"><summary>BOSS 阶段</summary>${phases.map(s=>'<p>'+s+'</p>').join('')}</details>`:''}
      ${cards?`<details class="mobExtra"><summary>本地卡片库 · ${m.candidates?"左右侧编号待确认":"编号与地图"}</summary>${cards}</details>`:''}
      <section><div class="mobNav"><h3>战利品 <small id="mobDropN"></small></h3><button class="mobLink" id="mobOnSale" aria-pressed="false">只看在售</button></div>
        <div class="mobDropFilters">${groups.map((k,i)=>`<button data-loot-type="${k}" aria-pressed="${!i}">${k} ${!i?m.drops.length:m.drops.filter(d=>d.group===k).length}</button>`).join('')}</div>
        <div id="mobLoot"></div>
      </section>`;
    let group='全部',sale=false;
    function showLoot(){
      const drops=m.drops.filter(d=>(group==='全部'||d.group===group)&&(!sale||prices.has(d.id)));
      $('mobDropN').textContent=drops.length+' 条';
      $('mobOnSale').setAttribute('aria-pressed',String(sale));
      for(const b of els('[data-loot-type]',detail))b.setAttribute('aria-pressed',String(b.dataset.lootType===group));
      $('mobLoot').innerHTML=drops.map(d=>{
        const quote=prices.get(d.id),item=book.items[d.id];
        const label=quote?'最低 '+exact(quote.unit)+' · 库存 '+exact(quote.stock):d.id?'本轮暂无报价':'按名称查价';
        const alias=d.product!==d.name?' · '+esc(d.product):'';
        const count=book.atlas.sourceByName.get(d.name).length;
        const plan=book.byId.has(d.id)||book.uses.has(d.id)?'<button class="mobLink" '+(book.byId.has(d.id)?'data-recipe':'data-uses')+'="'+d.id+'">配方用途</button>':'';
        const source=count>1?`<button class="mobLink" data-drop-query="${esc(d.name)}">${count} 只掉落</button>`:'';
        return `<div class="mobLootRow">
          <button data-material="${esc(d.product)}" data-item-id="${d.id||''}">${item?.icon?linkArt(item):''}<span><strong>${esc(d.name)}</strong><small>${d.group}${alias}</small>
          <small class="${quote?'mobQuote':''}">${label} ›</small></span></button>${plan||source?'<div class="mobWays">'+plan+source+'</div>':''}</div>`;
      }).join('')||'<p class="mobNone">'+(sale?'本轮没有匹配的在售物品。':'小程序未列出这类掉落。')+'</p>';
    }
    for(const b of els('[data-loot-type]',detail))b.onclick=()=>{group=b.dataset.lootType;showLoot();};
    $('mobOnSale').onclick=()=>{sale=!sale;showLoot();};
    showLoot();
  }

  function scrollSources(book,r,full=false){
    const groups=Object.entries(r.sources);
    const lines=groups.map(([label,values])=>`<div><b>${esc(label)}</b> ${values.map(value=>{
      const mob=label==='掉落怪物'&&(book.atlas.names.get(value)||book.atlas.names.get(value.split(' Lv.')[0]));
      return mob?mobButton(mob,value):esc(value);
    }).join(label==='掉落怪物'?'、':'<br>')}</div>`).join('');
    const extra=[['任务奖励',r.quests],['其他掉落记录',r.extra]].filter(([,values])=>values.length)
      .map(([title,values])=>`<div><b>${title}</b> ${values.map(esc).join('、')}</div>`).join('');
    return `<div class="scrollSource"><strong>冒险助手 · ${esc(r.name)}${r.variant?'（同名第 '+r.variant+' 条）':''}</strong>
      <div class="rollInfo">${esc(r.info)}</div>${lines||'小程序暂无出处信息'}
      ${extra?`<details ${full?'open':''}><summary>道具包补充 · 以游戏内为准</summary>${extra}</details>`:''}</div>`;
  }
  function scrollMatches(book,query){
    const terms=words(query);
    return book.scrolls.filter(r=>terms.every(t=>r.search.includes(t)));
  }
  async function openScrolls(query=''){
    chart=null;historyView=null;activeGroup=null;
    dialogFrame('📜 卷轴出处','','<section id="scrollView">正在读取卷轴…</section>');
    const root=$('scrollView');
    let book;
    try{book=await recipeBook();}
    catch{
      if(root.isConnected){
        root.innerHTML='卷轴读取失败。<button class="craftLink">重试</button>';
        el('button',root).onclick=()=>openScrolls(query);
      }
      return;
    }
    if(!root.isConnected||!dialog.open)return;
    const prices=recipeQuotes(),types=unique(book.scrolls.flatMap(r=>Object.keys(r.sources)));
    root.innerHTML=`<div class="boxTools"><input id="scrollQ" type="search" maxlength="100" aria-label="卷轴或出处" placeholder="搜卷轴、怪物、NPC、地图">
      <select id="scrollType" aria-label="出处类型"><option value="">全部出处</option>${types.map(t=>`<option>${esc(t)}</option>`).join('')}<option>任务奖励</option><option>小程序未列出</option></select></div>
      <div class="wxScope"><span id="scrollCount" role="status"></span><button id="scrollSale" aria-pressed="false">只看在售</button></div>
      <small>按小程序原顺序收录。同名记录分开展示，市场编号唯一时显示报价。</small>
      <div id="scrollRows"></div><button id="scrollMore">加载更多</button>`;
    const q=$('scrollQ'),type=$('scrollType'),rows=$('scrollRows'),more=$('scrollMore'),sale=$('scrollSale');
    q.value=query;
    let filtered=[],limit=0,inStock=false;
    function append(){
      const page=filtered.slice(limit,limit+20);
      rows.insertAdjacentHTML('beforeend',page.map(r=>{
        const quote=prices.get(r.id),item=book.items[r.id];
        const price=quote?'最低 '+money(quote.unit)+' · 库存 '+exact(quote.stock):r.id?'暂无报价':'按名称查询';
        return `<article class="rollCard">${scrollSources(book,r,Boolean(q.value.trim()||type.value==='任务奖励'))}
          <button class="craftLink" data-material="${esc(item?.name||r.name)}" data-item-id="${r.id||''}">${price} · 查价 ›</button></article>`;
      }).join(''));
      limit+=page.length;more.hidden=limit>=filtered.length;
    }
    function filter(){
      filtered=scrollMatches(book,q.value).filter(r=>{
        if(inStock&&!prices.has(r.id))return false;
        if(type.value==='任务奖励')return r.quests.length||r.sources['任务奖励'];
        if(type.value==='小程序未列出')return !Object.keys(r.sources).length;
        return !type.value||r.sources[type.value];
      });
      $('scrollCount').textContent=filtered.length+' 条 · '+unique(filtered.map(r=>r.name)).length+' 个名称';
      rows.textContent=filtered.length?'':'没有找到符合条件的卷轴。';
      limit=0;append();
    }
    q.oninput=type.onchange=filter;more.onclick=append;
    sale.onclick=()=>{inStock=!inStock;sale.setAttribute('aria-pressed',String(inStock));filter();};
    filter();
  }
  function marketLinks(query){
    const box=$('marketLinks');
    box.hidden=true;box.replaceChildren();
    if(!query||tab!=='summary'||savedOnly||!['all','scroll','card'].includes(category))return;
    recipeBook().then(book=>{
      if(query!==$('q').value.trim()||tab!=='summary'||savedOnly||!['all','scroll','card'].includes(category))return;
      const matches=linkMatches(book,query),prizes=boxMatches(book,query);
      const rolls=category==='card'?[]:scrollMatches(book,query);
      const monsters=monsterHits(book,query,category==='card'?'name':'');
      if(!matches.length&&!prizes.length&&!rolls.length&&!monsters.length)return;
      book.quotes=recipeQuotes();
      const item=prizes.find(r=>norm(r.name)===norm(query)||r.id===+query);
      const hint=item?esc(item.name)+' · '+item.towns.map(esc).join('、'):prizes.length+' 种相关奖品';
      box.innerHTML=(matches.length?'<h3>冒险助手 · 道具与制作</h3>'+matches.slice(0,6).map(r=>linkLabel(book,r)).join('')+
        (matches.length>6?'<button class="craftLink" data-guide>查看全部 '+matches.length+' 件 ›</button>':''):'')+
        (prizes.length?`<button class="boxHint" data-box-query="${esc(query)}"><span><strong>🎁 快乐百宝箱 ›</strong><small>${hint}</small></span></button>`:'');
      if(rolls.length){
        const r=rolls.find(r=>norm(r.name)===norm(query)||r.id===+query);
        const label=r?esc(r.name)+' · '+(Object.keys(r.sources).map(esc).join('、')||'小程序未列出来源'):rolls.length+' 条相关记录';
        box.insertAdjacentHTML('afterbegin',`<button class="boxHint scrollHint" data-scroll-query="${esc(query)}"><span><strong>📜 卷轴出处 ›</strong><small>${label}</small></span></button>`);
      }
      if(monsters.length){
        const {m,rank}=monsters[0],one=(rank===0&&monsters.filter(({m})=>mobNorm(m.original||m.name)===mobNorm(query)).length===1)||monsters.length===1;
        const hint=one?esc(m.name)+' · Lv.'+m.level+' · '+m.maps.length+' 个出没地 · '+m.drops.length+' 条掉落':monsters.length+' 只相关怪物 · '+monsters.slice(0,3).map(v=>esc(v.m.name)).join('、');
        const data=one?'data-mob="'+m.index+'"':'data-monsters="'+esc(query)+'"';
        box.insertAdjacentHTML('afterbegin','<button class="boxHint mobHint" '+data+'><span><strong>👾 怪物图鉴 ›</strong><small>'+hint+'</small></span></button>');
      }
      box.hidden=false;
    }).catch(()=>{});
  }
  function assistantPlan(book,plan,prices){
    let total=plan.fee??0,missing=0;
    const rows=plan.ingredients.map(([id,name,n])=>{
      const q=id&&prices.get(id),item=book.items[id];
      if(q)total+=n*q.unit;else missing++;
      const hint=q?'单价 '+exact(q.unit)+' · 库存 '+exact(q.stock):id?'本轮暂无报价':'未匹配编号';
      const label=`<span><strong>${esc(name)}</strong> <b>× ${exact(n)}</b><small>${hint}</small></span>`;
      return `<div class="craftRow wxRow">
        ${id?`<button data-recipe="${id}" title="查看材料资料">${linkArt(item)}${label}</button>`:'<div class="wxPlain">'+label+'</div>'}
        <div>${q?'<b>'+exact(n*q.unit)+'</b>':''}<button data-material="${esc(item?.name||name)}" data-item-id="${id||''}">${id?'查价':'按名称搜索'} ›</button></div>
      </div>`;
    }).join('');
    const locations=plan.locations.map(l=>`<div><strong>${esc(l.npc)}</strong> · ${esc(l.map)}</div>`);
    const other=locations.length>1?`<details><summary>另有 ${locations.length-1} 处可制作</summary>${locations.slice(1).join('')}</details>`:'';
    const fee=plan.fee==null?'小程序未注明制作费':'制作费 '+money(plan.fee)+' 金币';
    const unknown=missing>0||plan.fee==null;
    return `<section class="craftPanel wxPlan">
      <div class="craftTop"><h3>制作材料</h3><span title="${exact(plan.fee)}">${fee}</span></div>
      <div class="craftReq">${locations[0]||''}${other}</div>
      ${rows}
      <div class="craftTotal"><div><strong>${unknown?'已知小计':'单次制作估价'} <b>${missing===plan.ingredients.length&&plan.fee==null?'—':exact(total)}</b> 金币</strong>
      ${missing?'<em>缺 '+missing+' 种材料报价</em>':''}</div>
      <small>按本轮最低单价 × 用量，${plan.fee==null?'未计制作费':'含制作费'}。缺价材料未计入，整组购买或库存不足时实际花费可能更高。</small></div>
    </section>`;
  }
  function linkPanel(book,r,prices){
    const lines=r.info.split('\n').slice(1).filter(t=>!['物品信息','制作','兑换','副本','抽奖','商店'].includes(t));
    const split=lines.indexOf('掉落怪物');
    const basics=(split<0?lines:lines.slice(0,split)).join(' · ');
    const mobs=split<0?[]:lines.slice(split+1).filter(x=>!['普通怪','BOSS'].includes(x)&&!x.startsWith('Lv.'));
    const details=mobs.length&&!book.atlas.sourceById.has(r.id)?`<details class="wxDrops"><summary>掉落怪物 · ${mobs.length} 种</summary>${esc(mobs.join('、'))}</details>`:'';
    const plans=r.plans.map(p=>assistantPlan(book,p,prices)).join('');
    const original=book.original.get(r.id);
    const pack=original?`<details class="wxDrops" open><summary>道具包锻造资料${original.outcomes?' · 随机产出':''}</summary>${recipePanel(book,original,prices)}</details>`:'';
    return `<div class="wxSource"><b>冒险助手 · ${esc(r.category)}</b><small>2026-12-26 采集</small></div>
      ${basics?'<div class="wxInfo">'+esc(basics)+'</div>':''}${plans}${details}${pack}`;
  }
  function recipeQuotes(){
    const prices=new Map();
    for(const row of live){
      if(!row.id||row.unit<=0)continue;
      const q=prices.get(row.id)||{unit:row.unit,stock:0};
      q.unit=Math.min(q.unit,row.unit);q.stock+=row.stock;
      prices.set(row.id,q);
    }
    return prices;
  }
  function recipePanel(book,r,prices){
    if(r.related)return linkPanel(book,r,prices);
    const {items,byId}=book;
    let total=r.fee,missing=0;
    function material(id,quantity){
      const item=items[id],quote=prices.get(id),optional=quantity==null;
      const art=validIcon(item.icon)?icon({meta:{src:png(item.icon)}},'small'):'';
      if(!optional){
        if(quote)total+=quote.unit*quantity;
        else missing++;
      }
      const info=quote?'最低单价 '+exact(quote.unit)+(quote.stock<quantity?' · 仅剩 '+exact(quote.stock):''):'本轮暂无报价';
      const price=quote&&!optional?'<b>'+exact(quote.unit*quantity)+'</b>':'';
      return `<div class="craftRow">
        <button data-material="${esc(item.name)}" data-item-id="${id}" title="查市场 · ${id}">${art}
          <span><strong>${esc(item.name)}</strong> ${optional?'<em>可选</em>':'<b>× '+exact(quantity)+'</b>'}<small>${info}</small></span>
        </button>
        <div>${price}<button data-material="${esc(item.name)}" data-item-id="${id}">查价 ›</button></div>
        ${byId.has(id)?`<button class="craftLink" data-recipe="${id}">${byId.get(id).related&&!byId.get(id).plans.length?'看资料':'看配方'}</button>`:''}
      </div>`;
    }
    const rows=r.materials.map(([id,n])=>material(id,n)).join('');
    const weights=r.outcomes?.reduce((sum,row)=>sum+row[2],0);
    const chances=weights?`<div class="craftChance"><strong>随机产出 · 每次获得其中一种</strong>${r.outcomes.map(([id,n,w])=>
      `<span>${esc(items[id].name)} × ${n} <b>${exact(w*100/weights)}%</b></span>`).join('')}</div>`:'';
    return `<section class="craftPanel">
      <div class="craftTop"><h3>🔨 制作配方</h3><span>${esc(r.category)} · ${r.outcomes?'随机产出':'每次产出 × '+r.yield}</span></div>
      <div class="craftReq">角色 Lv.${r.level} · 技能 Lv.${r.skill}${r.slots?' · '+r.slots+' 宝石槽':''} · 手续费 ${exact(r.fee)} 金币</div>
      ${chances}${rows}${r.extra?material(r.extra):''}
      <div class="craftTotal"><div><strong>${missing?'已知小计':'单次制作估价'} <b>${exact(total)}</b> 金币</strong>${missing?'<em>缺 '+missing+' 种材料报价</em>':''}</div>
      <small>按本轮最低单价 × 用量，含手续费${r.extra?'，不含可选辅助剂':''}。整组购买或低价库存不足时，实际花费可能更高。</small></div>
    </section>`;
  }
  function relatedRecipes(book,id){
    function links(list,label){
      if(!list?.length)return '';
      const buttons=list.slice(0,4).map(r=>btn('recipe',r.id,esc(book.items[r.id].name)+' ›')).join('');
      const more=list.length>4?btn('uses',id,'查看全部 '+list.length+' 件 ›'):'';
      return `<div class="craftRelated"><b>${label}</b>${buttons}${more}</div>`;
    }
    const relevant=(book.guide.get(id)?.usedBy||[]).map(k=>book.guide.get(k)).filter(Boolean);
    const linked=relevant.length?'<div class="usageLinks"><h3>关联成品</h3>'+relevant.map(r=>linkLabel(book,r)).join('')+'</div>':'';
    const scroll=book.scrollById.get(id);
    return mobOrigins(book,id)+(scroll?scrollSources(book,scroll):'')+boxSource(book.boxById.get(id))+linked+links(book.uses.get(id),'可用于制作')+links(book.outcomes.get(id),'也可能从这些配方获得');
  }
  async function attachRecipes(r){
    const box=$('itemCraft');
    if(!box||!r.id)return;
    try{
      const book=await recipeBook();
      if(!box.isConnected)return;
      book.quotes=recipeQuotes();
      const card=book.atlas.cards[r.id],summary=$('mobCardSummary');
      if(card&&summary){
        summary.outerHTML='<details class="mobExtra"><summary>本地卡片库 · '+esc(card.name)+' · Lv.'+card.level+' · '+esc(card.tab)+' · '+card.maps.length+' 个地点</summary><p>'+card.maps.map(esc).join('、')+'</p></details>';
      }
      const recipe=book.byId.get(r.id);
      const content=(recipe?recipePanel(book,recipe,book.quotes):'')+relatedRecipes(book,r.id);
      box.hidden=!content;
      box.innerHTML=content;
    }catch{
      // Keep the short recipe supplied by the market if the standalone index is offline.
      if(box.isConnected&&box.hidden===false)box.insertAdjacentHTML('beforeend','<small>完整配方暂时不可用，显示行情中的简表。</small>');
    }
  }
  let craftList=null;
  async function openRecipes(query='',target=0,usedBy=0,guideOnly=false){
    chart=null;historyView=null;activeGroup=null;
    dialogFrame('🔨 道具与配方','','<div id="craftView">正在读取配方…</div>');
    const root=$('craftView');
    let book;
    try{book=await recipeBook();}
    catch{
      if(root.isConnected){
        root.textContent='配方加载失败，请检查网络。';
        root.insertAdjacentHTML('beforeend','<button class="craftLink" id="retryCraft">重试</button>');
        $('retryCraft').onclick=()=>openRecipes(query,target,usedBy,guideOnly);
      }
      return;
    }
    if(!root.isConnected||!dialog.open)return;
    const {items,uses,byId}=book;
    book.quotes=recipeQuotes();
    if(tab==='recipes'&&target&&byId.has(target)){
      root.replaceChildren();
      craftList={root,book,scroll:0,stack:[],fromPage:true};
      return showRecipe(target);
    }
    const recipes=[...book.links,...book.recipes.filter(r=>!book.guide.has(r.id))];
    const categories=unique(recipes.map(r=>r.category));
    root.innerHTML=`<div id="craftSearch"><input id="craftQ" type="search" maxlength="100" placeholder="搜道具、材料、NPC 或编号" aria-label="搜索成品、材料或编号">
      <select id="craftType" aria-label="配方分类"><option value="">全部分类</option>${categories.map(c=>`<option>${esc(c)}</option>`).join('')}</select></div>
      <div class="wxScope"><button id="guideOnly" aria-pressed="${guideOnly}">冒险助手 · ${book.links.length} 件</button><div id="craftCount" role="status"></div></div><div id="craftResults"></div><button id="craftMore">加载更多</button>`;
    const q=$('craftQ'),type=$('craftType'),list=$('craftResults'),more=$('craftMore');
    q.value=usedBy?items[usedBy].name:query;
    const toggle=$('guideOnly');
    toggle.onclick=()=>{
      guideOnly=!guideOnly;usedBy=0;
      toggle.setAttribute('aria-pressed',String(guideOnly));
      if(guideOnly&&!book.links.some(r=>r.category===type.value))type.value='';
      filter();
    };
    let matches=[],limit=0;
    function append(){
      const page=matches.slice(limit,limit+36);
      list.insertAdjacentHTML('beforeend',page.map(r=>{
        const item=items[r.id];
        if(r.related)return linkLabel(book,r);
        const summary=r.materials.map(([id,n])=>esc(items[id].name)+' × '+n).join('、');
        return `<button data-recipe="${r.id}"><span><strong>${esc(item.name)}</strong> <small>${esc(r.category)} · ${r.id}${r.outcomes?' · 随机':''}</small></span><span>${summary}</span></button>`;
      }).join(''));
      limit+=page.length;more.hidden=limit>=matches.length;
    }
    function filter(){
      const tokens=words(q.value);
      matches=(usedBy?uses.get(usedBy)||[]:guideOnly?book.links:recipes).filter(r=>(!type.value||r.category===type.value)&&tokens.every(t=>r.search.includes(t)));
      const score=r=>norm(r.name||items[r.id].name)===norm(q.value.trim())||norm(items[r.id].name)===norm(q.value.trim())||String(r.id)===q.value.trim()?2:tokens.every(t=>r.product.includes(t))?1:0;
      if(tokens.length)matches.sort((a,b)=>score(b)-score(a));
      const n=matches.filter(r=>r.related).length;
      const counts=[n?n+' 件道具':'',matches.length>n?(matches.length-n)+' 条锻造配方':''].filter(Boolean);
      if(!tokens.length&&!type.value&&!guideOnly&&!usedBy)counts.splice(0,counts.length,'原有 '+book.recipes.length+' 条锻造配方 · 相同编号合并展示');
      $('craftCount').textContent=matches.length?(usedBy?'用该材料制作 · ':'')+counts.join(' · '):'没有匹配的道具或配方，试试更短的名称或切换分类。';
      list.replaceChildren();limit=0;append();
    }
    q.oninput=()=>{usedBy=0;filter();};
    type.onchange=()=>{
      if(type.value&&!book.links.some(r=>r.category===type.value)){
        guideOnly=false;toggle.setAttribute('aria-pressed','false');
      }
      filter();
    };more.onclick=append;
    filter();
    craftList={root,book,scroll:0,stack:[]};
    if(target&&byId.has(target))showRecipe(target);
    else if(query){q.focus();q.select();}
  }
  function showRecipe(id){
    if(!dialog.open||!craftList?.root.isConnected)return openRecipes(dialog.open?'':$('q').value.trim(),id);
    const {book,root}=craftList,r=book.byId.get(id);
    if(!r)return;
    const previous=$('craftDetail');
    if(previous){
      craftList.stack.push(+previous.dataset.target);
      previous.remove();
    }else craftList.scroll=$('dialogBody').scrollTop;
    root.hidden=true;
    const name=r.name||book.items[id].name,prices=recipeQuotes(),quote=prices.get(id);
    root.insertAdjacentHTML('afterend',`<section id="craftDetail" data-target="${id}">
      <button class="craftLink" id="craftBack">‹ ${craftList.stack.length?"返回上个配方":"返回配方列表"}</button>
      <div class="craftTop"><div class="usageName">${linkArt(book.items[id])}<div><h2>${esc(name)}</h2><small>${r.aliases?.length?'又称 '+esc(r.aliases[0])+' · ':''}物品编号 ${id}</small></div></div>
      <button class="craftLink" data-material="${esc(book.items[id].name)}" data-item-id="${id}">${quote?'在售最低 '+money(quote.unit):'查市场行情'} ›</button></div>
      ${recipePanel(book,r,prices)}${relatedRecipes(book,id)}</section>`);
    $('dialogBody').scrollTop=0;
    $('craftBack').onclick=()=>{
      $('craftDetail').remove();
      if(craftList.stack.length){
        const scroll=craftList.scroll;
        showRecipe(craftList.stack.pop());
        craftList.scroll=scroll;
        return;
      }
      if(craftList.fromPage){dialog.close();return;}
      $('dialogTitle').textContent='🔨 道具与配方';
      root.hidden=false;
      $('dialogBody').scrollTop=craftList.scroll;
      (el('[data-recipe="'+id+'"]',root)||$('craftQ')).focus({preventScroll:true});
    };
    $('dialogTitle').textContent=r.related&&!r.plans.length&&!book.original.has(id)?'冒险助手 · 道具资料':'制作配方';
    $('craftBack').focus({preventScroll:true});
  }
  function facts(r){
    const m=r.meta,recipe=r.id?m.recipe:null,props=[];
    const chip=(k,v)=>`<span>${k} <b>${esc(v)}</b></span>`;
    if(r.kind==='equip'){
      if(m.level!=null)props.push(chip('等级要求','Lv.'+m.level));
      if(r.subtype)props.push(chip('部位',r.subtype));
      if(m.jobs?.length)props.push(chip('职业',m.jobs.join('/')));
      if(m.speed!=null)props.push(chip('攻速',(['','','极快','极快','快','较快','普通','较慢','慢','极慢'][m.speed]||'')+'('+m.speed+')'));
      if(m.slots!=null)props.push(chip('默认可砸',m.slots+'次'));
      if(recipe)props.push(chip('🔨','可锻造'+(recipe.gems?'（'+recipe.gems+'宝石槽）':'')));
      if(Object.keys(m.req||{}).length)props.push(chip('佩戴要求',Object.entries(m.req).map(([k,v])=>k+v).join(' · ')));
    }
    const bounds=[];
    for(const k of Object.keys(statNames)){
      const range=rangesFor(r,k);if(!range)continue;
      const standout=primary.includes(k)||['攻击力','魔法力'].includes(k);
      const max=standout?range.drop:range.high;
      bounds.push(statNames[k]+' '+(range.fixed?range.min:`${standout&&recipe?'掉落 ':''}${range.min}~${max}${standout&&recipe?' / 锻造上限 '+range.max:''}`));
    }
    const parts=[];
    if(props.length)parts.push(`<div class="factTags">${props.join('')}</div>`);
    if(bounds.length)parts.push(`<div title="按图鉴基础值估算，实际属性请在游戏内核实">📐 <b>白板参考范围：</b>${esc(bounds.join(' · '))}</div>`);
    if(m.card){const [name,level,type,maps]=m.card;parts.push(`<div id="mobCardSummary">🃏 <b>本地卡片库</b> ${esc(name)} · Lv.${esc(level)} · ${esc(type)}${maps?.length?' · '+esc(maps.join(' / ')):''}</div>`);}
    if(m.desc)parts.push(`<div class="desc">${esc(m.desc)}</div>`);
    let fallback='';
    if(r.id&&recipe?.materials?.length){
      const materials=recipe.materials.map(([n,count])=>btn('material',n,esc(n)+'×'+exact(count))).join('');
      fallback=`<div class="mats"><b>🔨 锻造材料${recipe.cost?'（手续费 '+money(recipe.cost)+'）':''}</b>${materials}${recipe.extra?btn('material',recipe.extra,'可选：'+esc(recipe.extra)):''}</div>`;
    }
    if(m.drops?.length)parts.push(`<div class="drops"><span>👾 道具包掉落参考</span>${m.drops.map(n=>tag(n,'drop')).join('')}</div>`);
    if(!r.id&&r.meta.refId)parts.push('<small>存在同名道具，图标和说明仅供参考。</small>');
    const factsHtml=parts.length?`<section class="facts">${parts.join('')}</section>`:'';
    return factsHtml+`<div id="itemCraft" ${fallback?'':'hidden'}>${fallback}</div>`;
  }
  // Fetch earlier lots only when needed. The summary and live listings are usable offline.
  function unpackArchive(a,raw){
    if(a.at!==raw.meta.at||a.rounds.length!==raw.history.length||!Array.isArray(a.pool)||!Array.isArray(a.links))throw Error('明细版本不符');
    const refs=new Map(),names=new Map();
    for(const [round,index,prev,slot] of a.links){
      if(!(round>prev&&prev>=0&&round<=a.rounds.length))throw Error('明细顺序有误');
      refs.set(round+'/'+index,prev+'/'+slot);
    }
    const rounds=a.rounds.map(([start,at,points],n)=>{
      if(at!==raw.history[n].at||!Number.isSafeInteger(start)||start>at)throw Error('采集轮次不符');
      return points.map(([key,packs,offset])=>{
        const v=a.pool[key];
        if(!Array.isArray(v)||v.length!==13||offset<0||start+offset>at)throw Error('历史明细损坏');
        return [...v.slice(0,9),packs,packs*v[8],...v.slice(9,12),start+offset,v[12]];
      });
    });
    // Only cache earlier rounds. A price correction can replace current rows without changing history.json.
    rounds.forEach((rows,i)=>rows.forEach((r,j)=>{
      if(!names.has(r[0]))names.set(r[0],[]);
      names.get(r[0]).push([i,j,r]);
    }));
    return {hash:raw.archive,names,refs};
  }
  function loadArchive(force=false){
    const raw=market,hash=raw.archive;
    if(archiveData?.hash===hash&&!force)return Promise.resolve(archiveData);
    if(archiveRequest?.hash===hash&&!force)return archiveRequest.promise;
    archiveRequest?.controller.abort();
    const request=archiveRequest={hash,controller:new AbortController()};
    const fetchCopy=async text=>{
      await verifyHash(text,hash);
      if(archiveRequest!==request||market.archive!==hash)throw Error('版本已更换');
      return archiveData=unpackArchive(JSON.parse(text),raw);
    };
    request.promise=(async()=>{
      const t=setTimeout(()=>request.controller.abort(),35000);
      try{
        const cache=!force&&rawCache(historyKey);
        if(cache&&cache.startsWith(hash+'\n')){
          try{return await fetchCopy(cache.slice(65));}catch{ /* Replace damaged cache. */ }
        }
        const response=await fetch('./data/history.json?v='+hash,{cache:force?'reload':'default',credentials:'omit',signal:request.controller.signal});
        if(!response.ok)throw Error('无法取得历史明细');
        const text=await response.text(),result=await fetchCopy(text);
        putCache(historyKey,hash+'\n'+text);
        return result;
      }finally{
        clearTimeout(t);
        if(archiveRequest===request)archiveRequest=null;
      }
    })();
    return request.promise;
  }
  function collectSamples(g,archive){
    const asks=[],sold=[],uncertain=[],index=new Map();
    const latest=[...g.active,...g.sold].map(r=>[market.history.length,r.index,market.listings[r.index]]);
    for(const [round,i,values] of [...(archive.names.get(g.name)||[]),...latest]){
      const row=Object.fromEntries(market.columns.map((k,j)=>[k,values[j]]));
      row.round=round;
      row.meta=currentBook.get(row.id)||g.best.meta;
      row.text=gearText(row);
      const key=round+'/'+i,ref=archive.refs.get(key),prior=index.get(ref);
      if(ref&&!prior)throw Error('找不到对应记录');
      if(!row.sold){
        asks.push(row);index.set(key,row);continue;
      }
      if(!row.seller||row.seller==='摊主待核对'){uncertain.push(row);continue;}
      if(prior?.sold){
        // A later sighting extends the first record, even across a skipped room.
        prior.repeats.push(row);
        index.set(key,prior);continue;
      }
      row.before=prior;
      row.repeats=[];
      sold.push(row);index.set(key,row);
    }
    return {asks,sold,uncertain};
  }
  const seriesNames=['最低价','中位价','均价','总库存','最高价'];
  const seriesColors=['#0f766e','#d97706','#6366f1','#3b82f6','#dc5066'];
  function graphPanel(g,sold){
    historyView={g,mode:sold?'sold':'ask',days:0,seller:'',variant:'',gear:'',onlyChanges:false,limit:20,
      samples:null,error:false,enabled:[true,true,false,true,false],selected:null,opened:false};
    return '<section class="detailBlock chartBlock" id="historyPanel" aria-label="价格历史"></section>';
  }
  async function startHistory(view,force=false){
    if(!market.archive){view.legacy=true;return renderHistory(view);}
    view.error=false;
    if(!archiveData||force)renderHistory(view);
    try{
      const a=await loadArchive(force);
      if(view!==historyView||!dialog.open)return;
      view.samples=collectSamples(view.g,a);
      if(view.g.older.length&&!view.samples.asks.length&&view.samples.sold.length&&!view.touched)view.mode='sold';
    }catch{
      if(view!==historyView||!dialog.open)return;
      view.error=true;
    }
    renderHistory(view);
  }
  const itemStat=r=>r.text||(r.before?.text||'');
  function gearMatch(r){
    const stats=Object.keys(r.stats).length?r.stats:r.before?.stats||{};
    if(!Object.keys(stats).length)return '属性未知';
    const key=powerStat(r);
    return [stats['强化等级']!=null?'+'+stats['强化等级']:'强化未知',
      stats[key]!=null?statNames[key]+stats[key]:'',
      stats['可升级次数']!=null?'剩'+stats['可升级次数']+'次':''].filter(Boolean).join(' · ');
  }
  function sampleFilters(view){
    const {g,samples,days,mode,onlyChanges}=view,isSold=mode==='sold';
    const start=days?market.meta.at-days*86400:0;
    const byTime=r=>r.observed>=start;
    const pool=[...samples.asks,...samples.sold];
    const choices=(key,title,items,label=x=>x)=>{
      if(items.length<=1)return '';
      return `<select data-history-filter="${key}" aria-label="${title}"><option value="">${title}</option>${items.map(v=>`<option value="${esc(v)}" ${view[key]===v?'selected':''}>${esc(label(v))}</option>`).join('')}</select>`;
    };
    const sellers=unique(pool.map(r=>r.seller).filter(Boolean)).sort((a,b)=>a.localeCompare(b,'zh-CN'));
    const ids=unique(pool.map(r=>String(r.id)));
    const equipment=g.best.kind==='equip';
    const gear=equipment?unique(pool.map(gearMatch)).sort((a,b)=>a.localeCompare(b,'zh-CN',{numeric:true})):[];
    const accepts=r=>byTime(r)&&(!view.seller||r.seller===view.seller)&&(!view.variant||String(r.id)===view.variant)&&(!view.gear||gearMatch(r)===view.gear);
    const asks=samples.asks.filter(accepts),sold=samples.sold.filter(accepts),flips=sold.filter(r=>r.before);
    const rows=(isSold?(onlyChanges?flips:sold):asks).sort((a,b)=>b.observed-a.observed||byPrice(a,b));
    const uncertain=isSold&&!onlyChanges?samples.uncertain.filter(accepts):[];
    const filters=`<div class="timeTools"><div role="group" aria-label="按最近采集时间筛选">${[[0,'全部'],[1,'24小时'],[7,'7天'],[30,'30天']].map(([k,v])=>btn('days',k,v,days===k)).join('')}</div>
      ${choices('seller','全部摊主',sellers)}${choices('variant','全部编号',ids,v=>v==='0'?'编号待核对':'编号 '+v)}${choices('gear','强化与属性',gear)}
      ${isSold?btn('transitions',1,'仅在售转售空 ('+flips.length+')',onlyChanges):''}
      ${days||view.variant||view.seller||view.gear||isSold&&onlyChanges?'<button data-reset-history>重置</button>':''}</div>`;
    const points=g.history.flatMap((p,i)=>{
      if(p.at<start)return [];
      const matches=rows.filter(r=>r.round===i);
      const values=matches.length?analyze(matches):null;
      if(values){
        if(isSold)values[3]=matches.length;
        values.push(Math.max(...matches.map(r=>r.unit)));
      }
      return [{...p,values,round:i}];
    });
    return {points,rows,uncertain,filters,counts:[asks.length,sold.length],flips:flips.length};
  }
  function sampleLine(r,sold,uncertain=false){
    const status=uncertain?tag('摊主待核对'):sold?(r.before?tag('在售转售空','green'):tag('首次见售空','gold')):'';
    const seen=r.repeats||[];
    const trail=seen.length?`<details class="trail"><summary>另见 ${seen.length} 轮 · 最近 ${shortTime(seen.at(-1).observed)}</summary>${seen.map(v=>`<small>${precise(v.observed)} · 第 ${v.slot} 格${v.slot!==r.slot?'（格子变化，可能重复）':''}</small>`).join('')}</details>`:'';
    const previous=r.before?`<small class="before">上次在售 ${precise(r.before.observed)} · 剩 ${exact(r.before.stock)} 件</small>`:'';
    const attr=r.category==='equip'?`<small class="historicalGear">${r.text?'采集属性':r.before?.text?'上次在售时的属性（仅参考）':'属性未读到'}${itemStat(r)?' · '+esc(itemStat(r)):''}</small>`:'';
    return `<li class="pastRow" data-observed="${r.observed}">
      <div class="pastTime"><time>${precise(r.observed)}</time>${status}${previous}${trail}</div>
      <div class="pastPlace"><b>${esc(r.seller||'待核对')}</b><small>${r.room}洞 ${r.floor}层 · 第${r.slot}格</small><small>${r.id?'编号 '+r.id:'同名编号待核对'}</small></div>
      <div class="pastPrice"><strong>${exact(r.unit)} <em>/ 个</em></strong><small>${exact(r.price)} / 组 · ${exact(r.size)} 个</small>${sold?'':`<small>库存 ${exact(r.stock)} 件 · ${exact(r.packs)} 组</small>`}</div>${attr}</li>`;
  }
  function recordRows(view){
    const {rows,mode,limit}=view;
    return rows.slice(0,limit).map(r=>sampleLine(r,mode==='sold')).join('')+
      (limit<rows.length?`<li><button class="moreHistory" data-more-history>再看 ${Math.min(20,rows.length-limit)} 条 · 剩 ${rows.length-limit} 条</button></li>`:'');
  }
  function summaryRow(rows){
    const prices=rows.map(r=>r.unit);
    const vals=[Math.min(...prices),median(prices),avg(prices),Math.max(...prices)];
    return `<div class="rangeFigures">${['最低单价','中位单价','平均单价','最高单价'].map((title,i)=>`<div><small>${title}</small><strong>${exact(vals[i])}</strong></div>`).join('')}</div>`;
  }
  function historyPlot(points,sold,enabled,index,full){
    chart={points,sold,enabled,index};
    const names=seriesNames.slice(0,full?5:4);
    if(sold)names[3]='参考条数';
    const coverage=unique(points.map(h=>String(h.rooms)+'/'+JSON.stringify(h.unread||[]))).length>1;
    const columns=full?[0,1,2,5,3]:[0,1,2,3];
    return `<div class="chartTop"><h3>${sold?'售空标价走势':'售价与库存走势'}</h3>
      <div class="legend">${names.map((name,i)=>btn('series',i,'<i></i>'+name,enabled[i])).join('')}</div></div>
      <div id="reading" aria-live="polite"></div>
      <div id="plot" role="slider" tabindex="0" aria-label="选择采集轮次" aria-valuemin="1" aria-valuemax="${points.length}"></div>
      <details class="history"><summary>${points.length} 轮采集记录和洞号${coverage?' · 覆盖范围有变化':''}</summary>
      <div class="wide"><table><thead><tr><th>轮次结束 / 洞号</th><th>最低</th><th>中位</th><th>均价</th>${full?'<th>最高</th>':''}<th>${sold?'参考条数':'库存'}</th>${!sold?'<th>挂单数</th>':''}</tr></thead><tbody>
      ${points.slice().reverse().map(p=>`<tr><td>${date(p.at)}<small>${esc(ranges(p.rooms))} 洞 ${gapNote(p)}</small></td>${columns.map(i=>`<td>${exact(p.values?.[i])}</td>`).join('')}${!sold?'<td>'+exact(p.values?.[4])+'</td>':''}</tr>`).join('')}</tbody></table></div></details>`;
  }
  function renderHistory(view,focus=''){
    const box=$('historyPanel');if(!box||!dialog.open||view!==historyView)return;
    const {g,mode,samples,enabled}=view,sold=mode==='sold';
    const result=samples?sampleFilters(view):null;
    const tabs=`<div class="historyTabs" role="group" aria-label="历史价格类型">${[['ask','历史售价'],['sold','历史成交参考']].map(([k,v],i)=>btn('history-mode',k,v+(result?' <span>'+exact(result.counts[i])+'</span>':''),mode===k)).join('')}</div>`;
    const caption=sold?'按首次看到的售空标价去重。实付金额、成交件数和交易时间无法确认。':'按每轮每格的在售单价统计，含本轮。同一挂单每轮各记一次。';
    let html=tabs+`<p class="basis">${caption}</p>`;
    box.dataset.mode=mode;chart=null;
    if(!result){
      const status=view.legacy?'这份缓存只有每轮在售汇总，请刷新行情查看完整明细。':view.error?'历史明细未能加载。当前行情仍可查看。<button data-history-retry>重试</button>':'正在加载历史明细…';
      html+=`<div role="status" class="historyState">${status}</div>`;
      if(!sold&&g.history.some(h=>h.values))html+=historyPlot(g.history,false,enabled,g.history.length-1,false);
    }else{
      const {points,rows,uncertain,filters,flips}=result;
      view.rows=rows;
      const present=points.filter(p=>p.values),count=present.length;
      const repeats=rows.reduce((n,r)=>n+(r.repeats?.length||0),0);
      const idHint=rows.some(r=>!r.id)?'同名编号待核对':unique(rows.map(r=>r.id)).length>1?'含不同编号':'';
      html+=filters;
      if(rows.length){
        const note=sold?` · ${flips} 条在售转售空 · 合并 ${repeats} 次重复观察`:` · ${unique(rows.map(r=>r.seller).filter(v=>v&&v!=='摊主待核对')).length} 位摊主`;
        const first=shortTime(rows.at(-1).observed),last=shortTime(rows[0].observed);
        const when=first+(first!==last?' 至 '+last:'');
        html+=`<div class="sampleMeta"><b>${exact(rows.length)} 条${sold?'参考':'挂单'} · ${count} 轮${note}</b>
          <span>${idHint?tag(idHint,'gold'):''}${count<2?tag('仅一轮有样本，趋势待观察'):''}</span></div>
          ${summaryRow(rows)}<div class="dates">${sold?'首次见售空':'在售采集'} · ${when}（北京时间）</div>`;
        const selected=points.findIndex(p=>p.at===view.selected);
        html+=historyPlot(points,sold,enabled,selected<0?points.lastIndexOf(present.at(-1)):selected,true);
        html+=`<details id="records" ${view.opened?'open':''}><summary>逐摊明细 · ${exact(rows.length)} 条<span>${sold?'首次见售空时间':'采集时间'} ↓</span></summary>
          <ul id="historyRows">${recordRows(view)}</ul></details>`;
      }else{
        const empty=sold?(view.onlyChanges?'没有上轮同格在售、本轮售空的记录':'暂未观察到相符的售空记录'):'暂未观察到相符的在售挂单';
        html+=`<div class="historyState" role="status">${empty}<small>${sold?'下架、跳洞或本轮未见均不计入售空。':'试试切换时间范围或查看历史成交参考。'}</small></div>`;
      }
      if(uncertain.length)html+=`<details class="uncertain"><summary>摊主待核对 · ${uncertain.length} 条未计入统计</summary><ul>${uncertain.map(r=>sampleLine(r,true,true)).join('')}</ul></details>`;
    }
    const top=box.getBoundingClientRect().top;
    box.innerHTML=html;
    box.dataset.state=result?'ready':view.error?'error':view.legacy?'legacy':'loading';
    if($('records'))$('records').ontoggle=e=>{if(e.target.isConnected)view.opened=e.target.open;};
    if(focus)el(focus,box)?.focus({preventScroll:true});
    draw();
    if(focus&&top<$('dialogBody').getBoundingClientRect().top)$('dialogBody').scrollBy(0,box.getBoundingClientRect().top-$('dialogBody').getBoundingClientRect().top-6);
  }
  function updateHistory(changes,focus){
    const view=historyView;
    if(!view)return;
    Object.assign(view,{touched:true,selected:null,limit:20},changes);
    renderHistory(view,focus);
  }
  function chartReading(idx){
    const {points,sold,x}=chart;
    const i=chart.index=Math.max(0,Math.min(idx,points.length-1)),p=points[i],v=p.values;
    const label=shortTime(p.at);
    if(historyView.samples||document.activeElement===$('plot'))historyView.selected=p.at;
    const blank=sold?'该轮未见新的售空参考':'该轮未见在售记录';
    const n=v?(sold?`参考 <b>${exact(v[3])}</b> 条`:`${v[4]?'挂单 <b>'+exact(v[4])+'</b> 条 · ':''}库存 <b>${exact(v[3])}</b> 件`):'';
    $('reading').innerHTML=`<span>🕒 <b>${label}</b></span>`+(v?`<span>最低 <b>${exact(v[0])}</b></span><span>中位 <b>${exact(v[1])}</b></span><span>均价 <b>${exact(v[2])}</b></span>${v[5]!=null?'<span>最高 <b>'+exact(v[5])+'</b></span>':''}<span>${n}</span>`:'<span>'+blank+'</span>');
    if(p.unread)$('reading').insertAdjacentHTML('beforeend',gapNote(p));
    $('plot').setAttribute('aria-valuenow',i+1);$('plot').setAttribute('aria-valuetext',label+' '+(v?'最低价 '+exact(v[0]):blank)+(p.unread?' · '+gapRooms(p):''));
    const cursor=$('cursor');cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));
    els('[data-point]',$('plot')).forEach(node=>{node.setAttribute('r',Number(node.dataset.point)===i?4.6:3.6);});
  }
  function axisLabel(v,span){
    if(span>0&&v>0&&span/v<.02){
      if(v>=1e8)return +(v/1e8).toFixed(4)+'亿';
      if(v>=1e4)return +(v/1e4).toFixed(3)+'万';
      return String(+v.toFixed(3));
    }
    if(v>0&&v<10)return String(+v.toFixed(3));
    return money(v);
  }
  function draw(){
    const plot=$('plot');if(!plot||!chart||!dialog.open)return;
    const {points,enabled,sold}=chart,n=points.length;
    const w=Math.max(220,plot.clientWidth),h=w<500?145:200;
    const left=w<430?63:79,right=w-(enabled[3]?w<430?55:64:42),base=h-30,top=20;
    const prices=points.flatMap(p=>p.values?[0,1,2,5].filter(k=>enabled[k===5?4:k]&&p.values[k]!=null).map(k=>p.values[k]):[]);
    const min=prices.length?Math.min(...prices):0,max=prices.length?Math.max(...prices):1;
    const pad=max===min?Math.max(.0001,max*.1):(max-min)*.13,lo=Math.max(0,min-pad),hi=max+pad;
    const qty=Math.max(1,Math.ceil(Math.max(...points.map(p=>p.values?.[3]||0))*1.4));
    const x=chart.x=i=>n===1?(left+right)/2:left+(right-left)*i/(n-1);
    const y=v=>base-(v-lo)*(base-top)/(hi-lo);
    const txt=(x,y,t,align='start',style='')=>`<text x="${x}" y="${y}" class="${style}" text-anchor="${align}">${esc(t)}</text>`;
    let svg='';
    for(let j=0;j<4;j++){
      const yy=top+j*(base-top)/3;
      svg+=`<path d="M${left} ${yy}H${right}" class="gridline"/>`;
      if(prices.length)svg+=txt(left-7,yy+4,axisLabel(hi-j*(hi-lo)/3,hi-lo),'end');
    }
    if(enabled[3]){
      svg+=txt(right+5,top+4,money(qty)+(sold?'条':'件'),'start','stockAxis')+txt(right+5,base+4,'0','start','stockAxis');
      const bw=Math.min(18,(right-left)/Math.max(1,n)*.6);
      for(const [i,p] of points.entries())if(p.values){
        const height=(base-top)*p.values[3]/qty;
        svg+=`<rect class="column" x="${x(i)-bw/2}" y="${base-height}" width="${bw}" height="${height}" rx="3"/>`;
      }
    }
    for(const k of [4,2,1,0])if(enabled[k]){
      const field=k===4?5:k;
      let path='',markers='';
      points.forEach((p,i)=>{
        if(p.values?.[field]==null)return;
        const xx=x(i),yy=y(p.values[field]);
        path+=`${i&&points[i-1].values?'L':'M'}${xx} ${yy} `;
        markers+=`<circle data-point="${i}" stroke="${seriesColors[k]}" fill="white" stroke-width="2.2" cx="${xx}" cy="${yy}" r="3.6"/>`;
      });
      svg+=`<path d="${path}" stroke="${seriesColors[k]}" stroke-width="${k===0?2.7:2.3}" fill="none" stroke-linejoin="round" stroke-dasharray="${k===1?'6 4':k===2?'2 4':'none'}"/>${markers}`;
    }
    const ticks=Math.min(n,Math.max(2,Math.floor((right-left)/105)+1));
    for(let j=0;j<ticks;j++){
      const i=ticks===1?0:Math.round(j*(n-1)/(ticks-1));svg+=txt(x(i),base+25,shortTime(points[i].at),'middle');
    }
    plot.innerHTML=`<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${svg}<line id="cursor" y1="${top}" y2="${base}"/></svg>`;
    chartReading(chart.index);
    function inspect(e){const px=e.clientX-plot.getBoundingClientRect().left;chartReading(Math.round((px-left)/(right-left)*(n-1)));}
    plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);inspect(e);};
    plot.onpointermove=e=>{if(e.pointerType==='mouse'||plot.hasPointerCapture(e.pointerId))inspect(e);};
    plot.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();chartReading(chart.index+(e.key==='ArrowRight'?1:-1));}};
  }
  const powerLabel=r=>statNames[powerStat(r)]+' '+r.stats[powerStat(r)];
  function peerFilters(rows,selected){
    const sets=new Map();
    for(const row of rows){
      const key=peerKey(row);if(!key)continue;
      if(!sets.has(key))sets.set(key,[]);
      sets.get(key).push(row);
    }
    if(rows.length<2||!sets.size)return '';
    const choices=[...sets].sort((a,b)=>Number(a[0].split('-')[1])-Number(b[0].split('-')[1]));
    return '<div class="peer"><b>白板同攻比价</b>'+btn('peer','','全部挂单',!selected)+choices.map(([key,peers])=>
      btn('peer',key,powerLabel(peers[0])+' · '+peers.length+' 件 · '+money(Math.min(...peers.map(r=>r.unit)))+' 起',key===selected)).join('')+'</div>';
  }
  function lotTable(g,sold,focus,peer=''){
    const ranked=!sold&&isRank()&&tab!=='movers';
    const rows=(sold?g.sold:g.active).filter(r=>!peer||peerKey(r)===peer);if(!rows.length)return '';
    if(ranked)rows.sort(byStat);
    const eq=g.best.kind==='equip';
    const selected=new Set(matching);
    const narrowed=!sold&&rows.some(r=>selected.has(r))&&rows.some(r=>!selected.has(r));
    if(narrowed)rows.sort((a,b)=>Number(selected.has(b))-Number(selected.has(a)));
    const label=sold?`🏷️ 本轮售空标价（${rows.length} 条）`:`🏪 当前在售摊位（共 ${rows.length} 条，${narrowed?'匹配的挂单优先，':''}${ranked?'按'+sortLabels[getSort()]+'排序':'按单价从低到高'}）`;
    return `<section class="detailBlock" ${sold?'':'id="activeLots" data-focus="'+(focus?.index??'')+'"'}><h3>${label}</h3>${!sold&&eq?peerFilters(g.active,peer):''}<div class="wide"><table class="sellers ${eq?'equipLots':''}"><thead><tr><th>位置</th><th>商人</th><th>${sold?'售空标价':'单价'}</th>${sold?'':'<th>剩余</th>'}<th>${sold?'说明':'装备属性 / 说明'}</th></tr></thead><tbody>
      ${rows.map(r=>`<tr class="${focus===r?'marked':''}"><td><button data-copy="${r.index}" title="点击复制摊位位置">${r.room}洞 ${r.floor}层</button></td>
      <td><button class="seller" data-seller="${esc(r.seller)}" title="查看该商人的在售商品">${esc(r.seller||'待核对')}</button><small>第 ${r.slot} 格 · ${date(r.observed).slice(-5)}</small></td>
      <td><strong>${money(r.unit)}</strong><small>${exact(r.unit)}</small></td>${sold?'':`<td>${tag(exact(r.stock),'stock')}</td>`}
      <td>${r.text?`<span class="attrs">✨ ${esc(r.text)}</span> ${quality(r)}`:esc(packaging(r))}${narrowed&&selected.has(r)?tag('符合筛选','green'):''}</td></tr>`).join('')}
      </tbody></table></div></section>`;
  }
  function details(name,focus,fromDeal=false,soldView=false){
    const g=lookup.get(name);if(!g)return;
    const r=focus||g.best;remember(name);activeGroup=g;
    const chips=tag(categories[r.kind])+(g.count?delta(g):'')+(r.meta.level!=null?tag('Lv.'+r.meta.level,'orange'):'');
    const heading=`${icon(r,'large')}<div class="flexFill"><h2 id="dialogTitle">${esc(r.label)}</h2><div class="titleInfo">${chips}<span>${g.count?'最便宜：'+where(g.best):g.sold.length?'本轮仅见售空':'本轮未见 · 仅供历史查价'}</span></div></div>
      <button id="star" aria-label="收藏当前商品" aria-pressed="${saved.has(name)}" title="${saved.has(name)?'取消收藏':'收藏物品'}">${saved.has(name)?'★':'☆'}</button>`;
    const figures=['当前最低','当前中位','当前均价','在售总库存'].map((k,i)=>`<div><small>${k}</small><b title="${exact(g.current?.[i]??(i===3?0:null))}">${i===3?exact(g.stock)+'件':money(g.current?.[i])}</b></div>`).join('');
    const peer=fromDeal&&g.deal?.mode>=3?peerKey(r):'';
    dialogFrame(name,heading,`<div class="figures">${figures}</div>${facts(r)}${graphPanel(g,soldView||!g.count&&!!g.sold.length)}${lotTable(g,false,focus,peer)}${lotTable(g,true,focus)}
      <p class="footnote">${r.id?'物品编号 '+r.id+' · ':''}点击洞号复制位置，点击商人查看其他商品。${r.kind==='equip'?'属性以游戏内为准。':''}</p>`);
    attachRecipes(r);
    startHistory(historyView);
  }
  function warning(){
    const age=Date.now()/1000-market.meta.at;
    const messages=[];
    if(cacheUsed)messages.push('当前显示上次缓存，联网后可刷新。');
    if(age>=86400)messages.push('距上次采集已满 '+Math.floor(age/86400)+' 天，请在游戏内核实库存和价格。');
    $('notice').textContent=messages.join(' ');$('notice').hidden=!messages.length;
  }
  function acceptMarket({raw,text,force,purge}){
    const old=market?.meta.at;
    if(text!==marketText)install(raw,text,purge);
    else fillArt(purge||!$('artWarning').hidden);
    putCache(dataKey,text);cacheUsed=false;lastLoad=Date.now();warning();
    if(force)note(old===market.meta.at?'已核对最新一轮行情':'行情已更新');
  }
  function failedLoad(){
    $('notice').hidden=false;
    $('notice').textContent=market?'网络暂时不可用，仍显示上次成功读取的行情。':'暂时无法加载行情，请检查网络后重试。';
    if(!market){$('asof').textContent='暂时无法读取行情';$('results').innerHTML='<section class="box empty"><button data-retry>重新加载行情</button></section>';}
  }
  async function load(force=false,purge=false){
    if(loading&&!purge)return;
    if(purge){
      recipeRequest=null;catalogue=null;catalogueLoad=null;
      if(tab==='recipes')showCatalogue();
      loading?.abort();artRequest?.controller.abort();artRequest=null;loadedArt=null;pendingMarket=null;
      archiveRequest?.controller.abort();archiveRequest=null;archiveData=null;
      try{localStorage.removeItem(dataKey);localStorage.removeItem(artKey);localStorage.removeItem(historyKey);}catch{}
    }
    const controller=loading=new AbortController();$('refresh').disabled=true;
    if(!market&&!force){
      try{const text=rawCache(dataKey),local=JSON.parse(text);if(local?.book){install(local,text);cacheUsed=true;warning();}}catch{}
    }
    $('loadState').textContent=' · 同步中…';
    const timeout=setTimeout(()=>controller.abort(),30000);
    try{
      const old=market?.meta.at;
      const res=await fetch('./data/market.json?v='+Math.floor(Date.now()/(force?1000:60000)),{credentials:'omit',cache:'no-store',signal:controller.signal});
      if(!res.ok)throw Error('HTTP '+res.status);
      const text=await res.text();if(controller!==loading)return;
      const raw=JSON.parse(text);
      if(old&&old>raw.meta.at)throw Error('返回旧行情');
      const next={raw,text,force,purge};
      if(dialog.open&&market&&text!==marketText)pendingMarket=next;
      else acceptMarket(next);
    }catch{if(loading===controller)failedLoad();}
    finally{
      clearTimeout(timeout);
      if(loading===controller){loading=null;$('refresh').disabled=false;$('loadState').textContent='';}
    }
  }
  function bootstrap(){
    adaptLayout();
    for(const mq of [tallScreen,shortScreen])mq.addEventListener('change',adaptLayout);
    const compact=matchMedia('(max-width: 480px), (min-width: 768px) and (max-width: 880px)'),hint=$('q').placeholder;
    const updateHint=()=>{$('q').placeholder=compact.matches?'搜物品、商人或洞口':hint;};
    updateHint();compact.addEventListener('change',updateHint);
    $('requirements').innerHTML=statFields.map((k,i)=>`<label class="condition">${statNames[k]} ≥ <input id="f${i}" type="number" min="0" data-stat="${k}" placeholder="0" aria-label="${k}下限" inputmode="numeric"></label>`).join('')+
      `<div class="condition"><select id="extra" aria-label="其他属性">${extraFields.map(k=>`<option value="${k}">${statNames[k]} ≥</option>`).join('')}</select><input id="extraMin" type="number" aria-label="其他属性下限" min="0" placeholder="0" inputmode="numeric"></div>
      <label class="condition budget">单价 ≤ <input id="maxCost" type="number" aria-label="单价上限" min="0" placeholder="不限" inputmode="numeric"></label>`;
    setupCommunity();restore();load();
  }
  function changeCategory(next){
    category=next;
    if(!['all','equip'].includes(next)){clearGear(true);if(isRank())$('sort').value='popular';}
    if(next==='equip'&&tab!=='movers'&&!narrowTools.matches)$('gear').hidden=false;
    render();
    const b=el('[data-cat].on');if(b){const rail=$('categories');if(b.offsetLeft<rail.scrollLeft||b.offsetLeft+b.offsetWidth>rail.scrollLeft+rail.clientWidth)rail.scrollLeft=b.offsetLeft-12;}
  }
  function rememberSearch(){
    const q=$('q').value.trim();if(!q)return;
    if(lookup.has(q))remember(q);
    else if(shown.length===1&&tab==='summary')remember(shown[0].g.name);
  }
  function handleGear(e){
    if(e.target.tagName==='BUTTON')return;
    if($('job').value===''||$('job').value==='全职业')$('exclusive').checked=false;
    if(!['all','equip'].includes(category))category='all';
    render();
  }
  $('search').onsubmit=e=>{e.preventDefault();render();rememberSearch();$('q').blur();};
  $('q').oninput=()=>render();
  $('clear').onclick=()=>{$('q').value='';$('q').focus();render();};
  $('sort').onchange=()=>{if(isRank()&&!['all','equip'].includes(category))category='all';render();};
  $('room').onchange=$('floor').onchange=()=>render();
  $('gear').oninput=handleGear;
  $('gear').onchange=e=>{if(e.target.tagName==='SELECT')handleGear(e);};
  $('toggleGear').onclick=()=>{$('gear').hidden=!$('gear').hidden;render();};
  $('viewMatches').onclick=()=>{
    $('gear').hidden=true;
    $('toggleGear').setAttribute('aria-expanded','false');
    $('toggleGear').focus({preventScroll:true});
    const bar=el('.bar');
    window.scrollBy(0,$('results').getBoundingClientRect().top-(getComputedStyle(bar).position==='sticky'?bar.offsetHeight:0)-6);
  };
  $('resetGear').onclick=()=>{clearGear();render();};
  $('reset').onclick=()=>{clearAll();go(tab);};
  $('compare').onclick=()=>{if(narrowTools.matches)$('gear').hidden=true;go('listings');};
  $('home').onclick=e=>{e.preventDefault();go('summary',true);};
  $('more').onclick=()=>{limit+=60;paint(true);};
  $('top').onclick=()=>window.scrollTo(0,0);
  $('layouts').onclick=e=>{
    const button=e.target.closest('[data-layout]');if(button)chooseLayout(button.dataset.layout);
  };
  $('showSpotlight').onclick=()=>{
    highlightsOpen=$('spotlight').hidden;showHighlights();
  };
  $('coverage').onclick=$('readCoverage').onclick=about;$('updates').onclick=changelog;$('cache').onclick=clearCache;
  $('refresh').onclick=()=>load(true);
  $('retryArt').onclick=()=>fillArt(true);
  $('saveFilter').onclick=()=>{const next=!savedOnly;if(next)syncProfile();clearAll();savedOnly=next;go('summary');};
  const wishes=['🎄 祝你今天逛的第一个洞就有想找的装备！','🎁 愿你背包有空位，卷轴连连成功，枫叶币够花！','🍁 新的一年，祝你打怪出好货，摆摊遇知音！','✨ 双节快乐，愿每次进市场都能碰到好价！'];
  let lastWish=-1;
  $('festive').onclick=()=>{
    lastWish=(lastWish+1+Math.floor(Math.random()*(wishes.length-1)))%wishes.length;note(wishes[lastWish],true);
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    for(let i=0;i<30;i++){
      const dot=document.createElement('span');dot.className='snow';dot.textContent=['❄','✨','🍁','✦'][i%4];dot.setAttribute('aria-hidden','true');document.body.append(dot);
      const x=Math.random()*100;
      const motion=dot.animate([{transform:`translate(${x}vw,-40px)`,opacity:1},{transform:`translate(${x-10+20*Math.random()}vw,96vh) rotate(360deg)`,opacity:0}],{duration:2400+Math.random()*1800,delay:Math.random()*1200});motion.onfinish=()=>dot.remove();
    }
  };
  dialog.addEventListener('change',e=>{
    const field=e.target.dataset.historyFilter;
    if(['seller','gear','variant'].includes(field))updateHistory({[field]:e.target.value},'[data-history-filter="'+field+'"]');
  });
  document.addEventListener('click',async e=>{
    const node=e.target.closest('button,[data-open]');if(!node)return;
    const d=node.dataset;
    if('tab' in d)return go(d.tab);
    if('cat' in d)return changeCategory(d.cat);
    if('rank' in d){rank=d.rank;return render();}
    if('quick' in d)return quick(d.quick);
    if('find' in d)return find(d.find);
    if('open' in d)return details(d.open,d.idx!=null?all[Number(d.idx)]:null,'deal' in d,'soldHistory' in d);
    if('historyMode' in d)return updateHistory({mode:d.historyMode},'[data-history-mode].on');
    if('days' in d)return updateHistory({days:+d.days},'[data-days].on');
    if('transitions' in d)return updateHistory({onlyChanges:!historyView.onlyChanges},'[data-transitions]');
    if('resetHistory' in d)return updateHistory({days:0,seller:'',variant:'',gear:'',onlyChanges:false},'[data-days].on');
    if('historyRetry' in d)return startHistory(historyView,true);
    if('moreHistory' in d){
      const view=historyView,old=view.limit;
      view.limit+=20;$('historyRows').innerHTML=recordRows(view);
      const anchor=$('historyRows').children[old];
      if(anchor){anchor.tabIndex=-1;anchor.focus({preventScroll:true});}
      return;
    }
    if('peer' in d&&activeGroup){
      const panel=$('activeLots'),index=panel.dataset.focus;
      panel.outerHTML=lotTable(activeGroup,false,index===''?null:all[+index],d.peer);
      el('#activeLots [data-peer].on')?.focus({preventScroll:true});return;
    }
    if('recent' in d)return lookup.has(d.recent)?details(d.recent):find(d.recent);
    if('monsters' in d)return openMonsters(d.monsters);
    if('mob' in d)return openMonsters('',+d.mob);
    if('scrollQuery' in d)return openScrolls(d.scrollQuery);
    if('town' in d)return openBoxes(d.town);
    if('boxQuery' in d)return openBoxes('',d.boxQuery);
    if('guide' in d)return openRecipes($('q').value.trim(),0,0,true);
    if('recipes' in d){clearRecipeFilters($('q').value.trim());return go('recipes');}
    if('recipeGroup' in d){
      recipeGroup=d.recipeGroup;filterRecipes();
      const bar=$('recipeCategories');
      if(node.offsetLeft<bar.scrollLeft||node.offsetLeft+node.offsetWidth>bar.scrollLeft+bar.clientWidth)bar.scrollLeft=node.offsetLeft-8;
      return;
    }
    if('resetRecipes' in d){clearRecipeFilters();return filterRecipes();}
    if('retryRecipes' in d)return showCatalogue();
    if('uses' in d)return openRecipes('',0,+d.uses);
    if('recipe' in d)return showRecipe(+d.recipe);
    if('material' in d){
      if(!market){
        const tip=$('craftMarketMessage')||document.createElement('p');
        tip.id='craftMarketMessage';tip.setAttribute('role','status');
        tip.textContent='行情暂不可用，请稍后重试查价。';
        node.closest('.craftRow,.craftTop,.craftPanel')?.after(tip);
        return;
      }
      const id=+d.itemId;
      const ambiguous=id&&[...currentBook.values()].some(v=>v.name===d.material&&v.refId!==id);
      const precise=id&&groups.some(g=>g.name!==d.material&&norm(g.name).includes(norm(d.material)));
      return find(ambiguous||precise?String(id):d.material);
    }
    if('seller' in d)return find(d.seller,true);
    if('clearRecent' in d){recent=[];write(recentKey,recent);paintRecent();return;}
    if('all' in d)return go('summary',true);
    if('forget' in d)return setSaved(d.forget);
    if('close' in d)return dialog.close();
    if('about' in d)return about();
    if('retry' in d)return load(true);
    if('purge' in d){dialog.close();return load(true,true);}
    if(node.id==='star'&&activeGroup)return setSaved(activeGroup.name);
    if('series' in d&&chart){
      const i=Number(d.series);if(chart.enabled[i]&&chart.enabled.filter(Boolean).length===1)return;
      chart.enabled[i]=!chart.enabled[i];node.classList.toggle('on',chart.enabled[i]);node.setAttribute('aria-pressed',String(chart.enabled[i]));return draw();
    }
    if('copy' in d){
      const r=all[Number(d.copy)],old=node.textContent;
      const value=`1线 ${r.room}洞 ${r.floor}层 · ${r.seller} · 第${r.slot}格 · ${r.label} · 每组 ${exact(r.price)} 金币`;
      try{await navigator.clipboard.writeText(value);node.textContent='已复制';setTimeout(()=>node.textContent=old,1400);}catch{window.prompt('复制位置',value);}
    }
  });
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();});
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    if($('signIn')||$('profile')||$('boardView'))$('dialogBody').replaceChildren();
    chart=null;activeGroup=null;historyView=null;craftList=null;
    if(pendingMarket){
      const next=pendingMarket;pendingMarket=null;
      try{acceptMarket(next);}catch{failedLoad();}
    }else checkFresh();
  });
  document.addEventListener('keydown',e=>{
    if(e.target.matches('article[data-open]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click();}
    if(e.key==='/'&&!dialog.open&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.matches('input,select,textarea')){e.preventDefault();const q=$(tab==='recipes'?'recipeQ':'q');q.focus();q.select();}
  });
  function checkFresh(){if(!dialog.open&&!document.hidden&&Date.now()-lastLoad>=300000)load();}
  window.addEventListener('popstate',restore);
  window.addEventListener('resize',draw);
  window.addEventListener('scroll',()=>{$('top').hidden=window.scrollY<620;},{passive:true});
  document.addEventListener('visibilitychange',checkFresh);setInterval(checkFresh,300000);
  bootstrap();
})();
