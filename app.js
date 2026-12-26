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
  const ranges=rooms=>{
    const groups=[];for(let i=0;i<rooms.length;i++){
      const first=rooms[i];while(rooms[i+1]===rooms[i]+1)i++;
      groups.push(first===rooms[i]?first:first+'～'+rooms[i]);
    }return groups.join('，');
  };
  const unique=a=>[...new Set(a)];
  const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replaceAll('能手册','技能手册').replaceAll('商人','摊主');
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
  const tabs={summary:['📊','查价汇总'],listings:['📋','在售明细'],movers:['🔥','捡漏与异动']};
  const ranks={bargain:'🔥 抄底捡漏',down:'📉 近期降价',up:'📈 近期涨价',sold:'🏷️ 热门已售空'};
  const sortLabels={atk:'最高攻',matk:'最高魔攻',plus:'最高强化',stat:'最高主属性',level:'最高等级'};
  const primary=['力量','敏捷','智力','运气'];
  const statNames={'攻击力':'攻击','魔法力':'魔攻','力量':'力量','敏捷':'敏捷','智力':'智力','运气':'运气','HP':'HP','MP':'MP','命中率':'命中','回避率':'回避','移动速度':'移速','跳跃力':'跳跃','防御力':'防御','魔法防御力':'魔防'};
  const statFields=Object.keys(statNames).slice(0,6);
  const extraFields=['防御力','魔法防御力','HP','MP','命中率','回避率','移动速度','跳跃力'];
  const btn=(key,value,label,active=false)=>`<button data-${key}="${esc(value)}" class="${active?'on':''}" aria-pressed="${active}">${label}</button>`;
  const saveKey='maplewatch:saved:v1',recentKey='maplewatch:recent:v2',heatKey='maplewatch:queries:v2',dataKey='maplewatch:market:v2';
  function read(key,defaultValue){try{return JSON.parse(localStorage.getItem(key))??defaultValue;}catch{return defaultValue;}}
  function write(key,v){try{localStorage.setItem(key,JSON.stringify(v));return true;}catch{return false;}}
  function list(key){const a=read(key,[]);return Array.isArray(a)?a.filter(x=>typeof x==='string'&&x.length<=100):[];}
  const saved=new Set(list(saveKey));let recent=list(recentKey).slice(0,10),heat=new Map();
  for(const pair of readPairs())heat.set(pair[0],pair[1]);
  function readPairs(){const a=read(heatKey,[]);return Array.isArray(a)?a.filter(v=>Array.isArray(v)&&typeof v[0]==='string'&&Number.isSafeInteger(v[1])):[];}
  let market,all=[],live=[],groups=[],lookup=new Map(),changed={},shown=[],matching=[],activeGroup=null;
  let tab='summary',category='all',rank='bargain',savedOnly=false,limit=60,chart=null,loading=false,toastTimer,lastLoad=0,cacheUsed=false;
  const dialog=$('dialog');
  const getSort=()=>$('sort').value;
  const isRank=()=>Object.hasOwn(sortLabels,getSort());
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
  function icon(row,size=''){
    const image=row?.meta?.src;
    return `<span class="art ${size}">${image?`<img alt="" src="${image}" decoding="async">`:'🍁'}</span>`;
  }
  function gearText(r){
    const s=r.stats;const a=[];
    if(s['强化等级']>0)a.push('+'+s['强化等级']);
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
  function summarize(name,rows){
    const active=rows.filter(r=>!r.sold).sort(byPrice),sold=rows.filter(r=>r.sold).sort(byPrice);
    const best=active[0]||sold[0],current=active.length?analyze(active):null;
    const past=market.history.map(h=>({at:h.at,rooms:h.rooms,values:proper(h.prices,name)||null}));
    const prev=past.at(-1)?.values?.[0]||null;
    const reference=median(past.map(h=>h.values?.[1]).filter(n=>n>0));
    const unit=current?.[0]??null;
    const change=unit&&prev?(unit-prev)/prev*100:null;
    const history=[...past,{at:market.meta.at,rooms:market.meta.rooms,values:current}];
    return {name,active,sold,best,current,unit,prev,change,history,reference,
      count:active.length,stock:current?.[3]||0,med:current?.[1],mean:current?.[2],max:active.at(-1)?.unit,
      sellers:unique(active.map(r=>r.seller)).length,soldMedian:median(sold.map(r=>r.unit)),
      discount:reference&&unit?(1-unit/reference)*100:0,
      record:past.some(p=>p.values)&&!!unit&&past.every(p=>!p.values||unit<p.values[0])};
  }
  function parseData(raw){
    if(raw?.schema!=='maplewatch/1'||raw.channel!==1||raw.columns?.join(' ')!=='name id category subtype room floor seller price size packs stock unit sold stats observed slot'||!raw.listings?.length||!raw.meta?.rooms?.length||!raw.meta.rooms.every(n=>Number.isInteger(n)&&n>=1&&n<=22)||!Array.isArray(raw.history)||!Number.isFinite(raw.meta.at))throw Error('无法识别数据格式');
    const byName=new Map(),info=new Map();
    for(const [k,entry] of Object.entries(raw.book||{})){
      if(!/^\d+$/.test(k)||typeof entry.name!=='string'||!entry.icon?.startsWith('iVBORw0KGgo')||!/^[\w+/]+=*$/.test(entry.icon))continue;
      const e={...entry,src:'data:image/png;base64,'+entry.icon,refId:Number(k)};
      if(!byName.has(e.name))byName.set(e.name,e);
      info.set(+k,e);
    }
    const rows=raw.listings.map((values,index)=>{
      const r=Object.fromEntries(raw.columns.map((key,i)=>[key,values[i]]));
      if(![r.name,r.category,r.seller,r.subtype].every(x=>typeof x==='string')||![r.id,r.unit,r.price,r.stock,r.size,r.packs,r.room,r.floor,r.slot,r.observed].every(Number.isFinite)||!r.stats||typeof r.stats!=='object')throw Error('明细不完整');
      r.index=index;r.meta=info.get(r.id)||byName.get(r.name)||{};
      r.kind=kind(r);r.label=displayName(r);
      r.text=gearText(r);
      const alias=[r.text.includes('攻击')?'物理攻击力 物攻':'',r.text.includes('魔攻')?'魔法攻击力 魔法力 魔力':'',r.stats['强化等级']>0?'强化':'',...Object.keys(r.stats).filter(k=>k!=='强化等级')];
      r.search=norm([r.name,r.label,r.seller,r.id||r.meta.refId||'',r.subtype,categories[r.kind],r.room+'洞',r.floor+'层',r.text,...alias,...(r.meta.jobs||[])].join(' '));
      return r;
    });
    return rows;
  }
  function install(raw){
    const rows=parseData(raw),byName=new Map();
    market=raw;all=rows;live=rows.filter(r=>!r.sold);
    for(const r of all){if(!byName.has(r.name))byName.set(r.name,[]);byName.get(r.name).push(r);}
    groups=Array.from(byName,([name,entries])=>summarize(name,entries));
    lookup=new Map(groups.map(g=>[g.name,g]));
    // Compare the same item over time. Omit atypical high-priced outliers from the
    // reference median by taking medians within each market round first.
    changed={
      bargain:groups.filter(g=>g.unit&&g.best.kind!=='equip'&&g.discount>=20&&(g.count>=2||g.record)).sort((a,b)=>b.discount-a.discount||b.count-a.count),
      down:groups.filter(g=>g.change<=-.5).sort((a,b)=>a.change-b.change),
      up:groups.filter(g=>g.change>=.5).sort((a,b)=>b.change-a.change),
      sold:groups.filter(g=>g.sold.length).sort((a,b)=>b.sold.length-a.sold.length||b.count-a.count)
    };
    const m=raw.meta;
    $('asof').textContent=`更新时间：${date(m.at)} · 覆盖 ${ranges(m.rooms)}洞`;
    $('asof').title='北京时间 · 1 线 · '+m.shops+' 个摊位';
    options('room','全部洞口',m.rooms.map(n=>[n,n+'洞']));
    options('equipType','全部装备部位',unique(live.filter(r=>r.kind==='equip').map(r=>r.subtype).filter(Boolean)).sort((a,b)=>a.localeCompare(b,'zh-CN')).map(n=>[n,n]));
    render();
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
    $('categories').innerHTML=Object.entries(categories).map(([k,label])=>btn('cat',k,label,k===category)).join('');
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
    $('spotlight').innerHTML=`<section class="box discovery">
      <div class="sectionTitle"><strong>✨ 热搜风向</strong><small title="根据本浏览器查价次数和本轮在售商人数排列">点击一键查价</small></div>
      <div class="hot">${hotRows()}</div>
      <div class="shortcuts"><div class="sectionTitle"><strong>⚡ 快捷筛选直达</strong><small>高频查价入口</small></div>
      <div class="quick">${[['atk','⚔️ 高攻装备排行'],['matk','🪄 法师魔攻排行'],['scroll','📜 全部卷轴行情'],['down','📉 近期降价榜']].map(([key,v])=>btn('quick',key,v)).join('')}</div></div>
    </section><section class="box picks">
      <div class="sectionTitle"><strong>🔥 精选捡漏</strong><button data-quick="bargain">查看全部 (${changed.bargain.length}) ›</button></div>
      <div class="featured">${deals.map(g=>`<button data-open="${esc(g.name)}">${icon(g.best,'small')}<span class="flexFill"><span class="featuredName"><b>${esc(g.best.label)}</b>${g.record?tag('破历史低','green'):''}</span><span class="spot">🧭 ${where(g.best)}</span></span><span class="cost"><b>${money(g.unit)}</b>${tag('-'+percent(g.discount),'green')}</span></button>`).join('')||'<div class="empty">本轮暂未发现符合条件的低价挂单</div>'}</div>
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
    const out=[];
    for(const k of ['攻击力','魔法力',...primary]){
      const range=rangesFor(r,k),v=r.stats[k];if(!range||range.fixed||!v||v>range.max)continue;
      const base=r.meta.base[k],threshold=Math.max(base+1,range.max-Math.max(1,Math.round((range.max-range.min)/4)));
      if(v>=threshold)out.push(tag('高'+({'攻击力':'攻','魔法力':'魔攻'}[k]||k[0])+' (上限'+range.max+')','quality'));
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
    const pts=values.map((v,i)=>[3+52*i/(values.length-1),lo===hi?11:19-15*(v-lo)/(hi-lo)]);
    const color=values.at(-1)>values[0]?'#dc2626':values.at(-1)<values[0]?'#059669':'#0f766e';
    return `<svg class="spark" viewBox="0 0 58 22" role="img" aria-label="近期最低价走势"><polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="55" cy="${pts.at(-1)[1]}" r="2.4" fill="${color}"/></svg>`;
  }
  function insight(g){
    const sold=g.sold.length;
    if(g.best.kind==='equip')return `⚔️ 同名装备属性有差异，共 ${g.count} 件可对比`;
    if(g.max<=g.unit*1.06&&g.count>1)return '⚖️ 各摊标价接近，价格较稳定'+(sold?`（已售空 ${sold} 条）`:'');
    if(g.count===1)return '📌 仅剩一条挂单，建议对照历史价格';
    if(g.discount>=20)return `🔥 比历史参考价低 ${percent(g.discount)}，留意每组数量`;
    if(sold>=3)return `⚡ 已有 ${sold} 条售空，可优先查看低价摊位`;
    return `👍 货源${g.count>=6?'充足':'有限'}，共 ${g.count} 条挂单，可逐摊比价`;
  }
  function itemCard({g,lots,best,med,stock},filter){
    const ranked=isRank()&&best.kind==='equip'&&score(best)>0;
    const sub=ranked?sortLabels[getSort()]+' · 最低 '+money(g.unit):filter.count?`匹配${lots.length}件 · 全服最低 ${money(g.unit)}`:'中位 '+money(med);
    const gear=(best.text&&(filter.count||ranked||category==='equip'||$('q').value.trim()||savedOnly));
    const brief=insight(g);
    return `<article class="box card" role="button" tabindex="0" data-open="${esc(g.name)}">
    <div class="firstLine">${icon(best)}<div class="flexFill"><div class="name">${esc(best.label)}</div>
      <div class="chips">${metaTags(best,ranked)}${delta(g)}${tag(`在售 ${lots.length} 条 · 剩 ${exact(stock)}`,'stock')}${g.sold.length?tag('已售空 '+g.sold.length,'gold'):''}</div>
      ${gear?`<div class="attrs">✨ ${esc(best.text)}${lots.length>1?' · 共'+lots.length+'件':''}</div><div class="qualities">${quality(best)}</div>`:''}
    </div><div class="cost"><b title="${exact(best.unit)} 金币">${money(best.unit)}</b><small>${sub}</small></div></div>
    <div class="middle"><span class="spot">🧭 ${where(best)}</span>${spark(g)}</div>
    <div class="tail"><span title="${esc(brief)}">${esc(brief)}</span><strong>走势 &amp; 比价 ›</strong></div></article>`;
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
    const label=sold?tag(g.sold.length+' 条已售空','gold'):deal?tag('低于历史价 '+percent(g.discount),'green')+(g.record?tag('📉 破历史低'):''):delta(g);
    const desc=sold?`售空标价区间：${money(r.unit)} ~ ${money(g.sold.at(-1).unit)}（中位 ${money(g.soldMedian)}）`:deal?
      `历史参考价 ${money(g.reference)} · 当前 ${g.sellers} 位卖家在售 · 总库存 ${exact(g.stock)}`:`上期最低 ${money(g.prev)} → 当前 ${money(g.unit)} · 总库存 ${exact(g.stock)}`;
    return `<article class="box line" role="button" tabindex="0" data-open="${esc(g.name)}">${icon(r,'small')}
      <div class="flexFill"><div class="rowTitle"><b>${esc(r.label)}</b>${label}</div><div class="spot">${sold?'参考摊位：':'🧭 '}${where(r)}</div><small>${desc}</small></div>
      <div class="cost ${sold?'soldPrice':''}"><b>${money(sold?g.soldMedian:g.unit)}</b><small>${sold?'售空中位价':deal?exact(g.unit)+' 金币':'原 '+money(g.prev)}</small></div></article>`;
  }
  function paint(append=false){
    const list=$('results');
    list.className=tab==='summary'?'cards':'lines';
    if(!shown.length){
      list.className='';
      const title=savedOnly&&!saved.size?'还没有收藏，打开物品详情可点击星标收藏':tab==='movers'?'当前筛选下暂无该类异动记录':'没有匹配的在售商品';
      const absent=savedOnly?[...saved].filter(n=>!lookup.get(n)?.count):[];
      const emptySales=tab==='summary'&&$('q').value.trim()?groups.filter(g=>!g.count&&g.sold.some(predicate(gearFilters()))).map(g=>g.name):[];
      list.innerHTML=`<section class="box empty"><b>${title}</b>${unique([...absent,...emptySales]).map(n=>`<div>${esc(n)}　${lookup.has(n)?btn('open',n,'查看售空记录'):'本轮未见'}${saved.has(n)?btn('forget',n,'取消收藏'):''}</div>`).join('')}<button data-all>查看全部行情</button></section>`;
    }else{
      const filter=gearFilters();
      const cards=shown.slice(append?list.childElementCount:0,limit).map(r=>tab==='summary'?itemCard(r,filter):tab==='listings'?rowLine(r):movement(r)).join('');
      if(append)list.insertAdjacentHTML('beforeend',cards);else list.innerHTML=cards;
    }
    $('more').hidden=limit>=shown.length;
    $('more').textContent=`加载更多（剩余 ${Math.max(0,shown.length-limit)} ${tab==='listings'?'条':'种'}）`;
  }
  function render(reset=true){
    if(reset)limit=60;
    setTabs();savedLabel();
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
      for(const [key,items] of Object.entries(changed))sets[key]=items.filter(g=>(key==='sold'?g.sold:g.active).some(accepts));
      $('ranks').innerHTML=Object.entries(ranks).map(([k,label])=>btn('rank',k,`${label} (${sets[k].length})`,rank===k)).join('');
      shown=sets[rank];
      $('count').textContent=rank==='sold'?'参考基准：本轮已售空标价':rank==='bargain'?'参考基准：历史各轮中位价的中位数':'对比基准：上一轮最低单价';
    }else{
      if(isRank())matching=matching.filter(r=>r.kind==='equip'&&score(r)>=0&&(getSort()!=='stat'||score(r)>0));
      shown=rankRows(matching.slice());
      $('count').textContent=(savedOnly?'⭐ 收藏 · ':'')+`共 ${exact(shown.length)} ${isList?'条挂单':'种物品'}`;
    }
    $('metrics').hidden=isMoving||!(scoped||isRank())||!matching.length;
    if(!$('metrics').hidden)metrics();
    $('spotlight').hidden=tab!=='summary'||!!scoped||getSort()!=='popular';
    if(!$('spotlight').hidden)spotlight();
    paint();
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
    const target=savedOnly?'saved':({summary:'market',listings:'listings',movers:'deals'})[next];
    if(saveHistory&&location.hash!=='#'+target)history.pushState(null,'','#'+target);
    render();window.scrollTo(0,0);
  }
  function restore(){clearAll();savedOnly=location.hash==='#saved';go(location.hash==='#deals'?'movers':location.hash==='#listings'?'listings':'summary',false,false);}
  function find(value,seller=false){clearAll();$('q').value=value;go(seller?'listings':'summary');}
  function quick(k){
    clearAll();if(k==='down'||k==='bargain'){rank=k;go('movers');return;}
    if(k==='scroll')category='scroll';else{category='equip';$('sort').value=k;$('gear').hidden=false;}
    go('summary');
  }
  function setSaved(name){
    if(saved.has(name))saved.delete(name);else saved.add(name);
    const ok=write(saveKey,[...saved]);
    if($('star')){const active=saved.has(name);$('star').textContent=active?'★':'☆';$('star').setAttribute('aria-pressed',String(active));$('star').title=active?'取消收藏':'收藏物品';}
    savedLabel();if(savedOnly)render(false);
    if(!ok)note('当前浏览器仅支持本次访问期间收藏');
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
    const m=market.meta;
    dialogFrame('🧭 1 线采集范围','',`<section class="explain"><h3>${date(m.start)} 至 ${date(m.at)}（北京时间）</h3>
      <div class="map">${Array.from({length:22},(_,i)=>`<span class="${m.rooms.includes(i+1)?'visited':''}">${i+1}</span>`).join('')}</div>
      <p>已进入 ${ranges(m.rooms)} 洞，共 ${m.shops} 个摊位，${exact(live.length)} 条在售，${exact(all.length-live.length)} 条售空。${m.review?'另有 '+m.review+' 条待核对，未公开。':''}</p>
      <p>${m.skipped.length?'灰色洞号本轮未进入，无法判断有无商品。':'本轮已进入全部洞口。'}</p>
      <h3>如何对比价格</h3><p>所有价格以冒险币为单位。每组标价除以每组件数得到单价，统计中每条挂单权重相同。物品名称相同的装备可能有不同的属性。售空记录不参与在售行情统计。</p>
      <p>近两轮最低单价的变化用于涨跌榜。捡漏榜选取本轮单价低于历史各轮中位价的中位数至少 20% 的非装备商品，要求至少两条在售或创出新低。两轮覆盖洞口不同也可能导致价格变化。</p>
      <h3>图标与属性</h3><p>图标和说明来自本地道具库。同名且无法区分编号的商品使用同名参考图。强化等级来自装备名称旁的加号数字，白板区间和属性评价为估算，实际以游戏内为准。</p>
      <p>搜索记录和收藏仅保存在当前浏览器。热搜按本机浏览次数排列，热门物品按本轮在售商人数补充。</p>
      <h3>近期采集记录</h3>${[...market.history,m].reverse().map(h=>`<p>${date(h.at)}　${ranges(h.rooms)} 洞</p>`).join('')}</section>`);
  }
  function changelog(){
    dialogFrame('📝 枫叶集市更新日志','',`<section class="explain"><h3>2026 年 12 月 26 日 · 查价与装备对比</h3>
      <p>支持按多个关键词、洞号、商人和编号查找。手机底部可直接切换汇总、明细和异动榜。点击物品打开详情，点击星标收藏，点击位置复制路线。</p>
      <p>新增攻击、魔攻、职业、强化等级和剩余卷数的组合筛选。道具图鉴可查看掉落怪物、怪物卡片资料和配方，点击锻造材料可以直接查价。</p>
      <p>价格曲线可切换最低价、中位价、均价和库存。点击或拖动图表可比较采集记录。在售挂单和售空标价分开展示。</p>
      <h3>2026 年 12 月 26 日 · 首次上线</h3><p>自由市场 1 线采集完成后自动更新。公开行情展示摊主名，隐藏店名。</p>
      <button data-about>查看采集范围与计算方式 ›</button></section>`);
  }
  function clearCache(){
    let size='';try{const amount=localStorage.getItem(dataKey)?.length||0;size=amount?'约 '+(amount/1048576).toFixed(1)+' MB ':'';}catch{}
    dialogFrame('🧹 清理缓存','',`<section class="explain"><p>清除当前浏览器中${size}行情与图标缓存并重新加载。保留收藏和最近查看，不影响已发布的市场数据。</p><div class="actions"><button data-close>取消</button><button class="on" data-purge>清理并刷新</button></div></section>`);
  }
  function facts(r){
    const m=r.meta,recipe=m.recipe,props=[];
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
    if(m.card){const [name,level,type,maps]=m.card;parts.push(`<div>🃏 <b>怪物档案：</b>${esc(name)} · Lv.${esc(level)} · ${esc(type)}${maps?.length?' · '+esc(maps.join(' / ')):''}</div>`);}
    if(m.desc)parts.push(`<div class="desc">${esc(m.desc)}</div>`);
    if(recipe?.materials?.length){
      const materials=recipe.materials.map(([n,count])=>btn('material',n,esc(n)+'×'+exact(count))).join('');
      parts.push(`<div class="mats"><b>🔨 锻造材料${recipe.cost?'（手续费 '+money(recipe.cost)+'）':''}</b>${materials}${recipe.extra?btn('material',recipe.extra,'可选：'+esc(recipe.extra)):''}</div>`);
    }
    if(m.drops?.length)parts.push(`<div class="drops"><span>👾 图鉴掉落：</span>${m.drops.map(n=>tag(n,'drop')).join('')}</div>`);
    if(!r.id&&r.meta.refId)parts.push('<small>存在同名道具，图标和说明仅供参考。</small>');
    return parts.length?`<section class="facts">${parts.join('')}</section>`:'';
  }
  const seriesNames=['最低价','中位价','均价','总库存'];
  const seriesColors=['#0f766e','#d97706','#6366f1','#3b82f6'];
  function graphPanel(g){
    chart={g,enabled:[true,true,false,true],index:g.history.length-1};
    return `<section class="detailBlock chartBlock"><div class="chartTop"><h3>📈 近期价格与库存走势（点击/滑动查看各时段）</h3>
      <div class="legend">${seriesNames.map((name,i)=>btn('series',i,'<i></i>'+name,chart.enabled[i])).join('')}</div></div>
      <div id="reading" aria-live="polite"></div>
      <div id="plot" role="slider" tabindex="0" aria-label="选择采集轮次" aria-valuemin="1" aria-valuemax="${g.history.length}"></div>
      <details class="history"><summary>${g.history.length} 轮采集记录和洞号${unique(g.history.map(h=>String(h.rooms))).length>1?' · 覆盖范围有变化':''}</summary>
      <div class="wide"><table><thead><tr><th>时间 / 洞号</th><th>最低</th><th>中位</th><th>均价</th><th>库存</th></tr></thead><tbody>
      ${g.history.slice().reverse().map(p=>`<tr><td>${shortTime(p.at)}<small>${esc(ranges(p.rooms))} 洞</small></td>${seriesNames.map((_,i)=>`<td>${exact(p.values?.[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></section>`;
  }
  function chartReading(idx){
    const {g,x}=chart;
    const i=chart.index=Math.max(0,Math.min(idx,g.history.length-1)),p=g.history[i],v=p.values;
    const label=shortTime(p.at);
    $('reading').innerHTML=`<span>🕒 <b>${label}</b></span>`+(v?`<span>最低 <b>${money(v[0])}</b> (${exact(v[0])})</span><span>中位 <b>${money(v[1])}</b></span><span>均价 <b>${money(v[2])}</b></span><span>${v[4]?'挂单 <b>'+exact(v[4])+'</b> 条 · ':''}库存 <b>${exact(v[3])}</b> 件</span>`:'<span>该轮未见在售记录</span>');
    $('plot').setAttribute('aria-valuenow',i+1);$('plot').setAttribute('aria-valuetext',label+' '+(v?'最低价 '+exact(v[0]):'未见在售'));
    const cursor=$('cursor');cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));
    els('[data-point]',$('plot')).forEach(node=>{node.setAttribute('r',Number(node.dataset.point)===i?4.6:3.6);});
  }
  function draw(){
    const plot=$('plot');if(!plot||!chart||!dialog.open)return;
    const {g,enabled}=chart,points=g.history,n=points.length;
    const w=Math.max(220,plot.clientWidth),h=w<500?145:246;
    const left=w<430?55:68,right=w-(enabled[3]?w<430?45:54:16),base=h-30,top=20;
    const prices=points.flatMap(p=>p.values?p.values.slice(0,3).filter((_,k)=>enabled[k]):[]);
    const min=prices.length?Math.min(...prices):0,max=prices.length?Math.max(...prices):1;
    const pad=max===min?Math.max(1,max*.1):(max-min)*.13,lo=Math.max(0,min-pad),hi=max+pad;
    const qty=Math.max(1,Math.ceil(Math.max(...points.map(p=>p.values?.[3]||0))*1.4));
    const x=chart.x=i=>n===1?(left+right)/2:left+(right-left)*i/(n-1);
    const y=v=>base-(v-lo)*(base-top)/(hi-lo);
    const txt=(x,y,t,align='start',style='')=>`<text x="${x}" y="${y}" class="${style}" text-anchor="${align}">${esc(t)}</text>`;
    let svg='';
    for(let j=0;j<4;j++){
      const yy=top+j*(base-top)/3;
      svg+=`<path d="M${left} ${yy}H${right}" class="gridline"/>`;
      if(prices.length)svg+=txt(left-7,yy+4,money(hi-j*(hi-lo)/3),'end');
    }
    if(enabled[3]){
      svg+=txt(right+5,top+4,money(qty)+'件','start','stockAxis')+txt(right+5,base+4,'0','start','stockAxis');
      const bw=Math.min(18,(right-left)/Math.max(1,n)*.6);
      for(const [i,p] of points.entries())if(p.values){
        const height=(base-top)*p.values[3]/qty;
        svg+=`<rect class="column" x="${x(i)-bw/2}" y="${base-height}" width="${bw}" height="${height}" rx="3"/>`;
      }
    }
    for(const k of [2,1,0])if(enabled[k]){
      let path='',markers='';
      points.forEach((p,i)=>{
        if(!p.values)return;
        const xx=x(i),yy=y(p.values[k]);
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
  function lotTable(g,sold,focus){
    const ranked=!sold&&isRank()&&tab!=='movers';
    const rows=(sold?g.sold:g.active).slice();if(!rows.length)return '';
    if(ranked)rows.sort(byStat);
    const eq=g.best.kind==='equip';
    const selected=new Set(matching);
    const narrowed=!sold&&rows.some(r=>selected.has(r))&&rows.some(r=>!selected.has(r));
    if(narrowed)rows.sort((a,b)=>Number(selected.has(b))-Number(selected.has(a)));
    const label=sold?`🏷️ 近期已售空标价参考（${rows.length} 条）`:`🏪 当前在售摊位（共 ${rows.length} 条，${narrowed?'匹配的挂单优先，':''}${ranked?'按'+sortLabels[getSort()]+'排序':'按单价从低到高'}）`;
    return `<section class="detailBlock"><h3>${label}</h3><div class="wide"><table class="sellers ${eq?'equipLots':''}"><thead><tr><th>位置</th><th>商人</th><th>${sold?'售空标价':'单价'}</th>${sold?'':'<th>剩余</th>'}<th>${sold?'说明':'装备属性 / 说明'}</th></tr></thead><tbody>
      ${rows.map(r=>`<tr class="${focus===r?'marked':''}"><td><button data-copy="${r.index}" title="点击复制摊位位置">${r.room}洞 ${r.floor}层</button></td>
      <td><button class="seller" data-seller="${esc(r.seller)}" title="查看该商人的在售商品">${esc(r.seller||'待核对')}</button><small>第 ${r.slot} 格 · ${date(r.observed).slice(-5)}</small></td>
      <td><strong>${money(r.unit)}</strong><small>${exact(r.unit)}</small></td>${sold?'':`<td>${tag(exact(r.stock),'stock')}</td>`}
      <td>${r.text?`<span class="attrs">✨ ${esc(r.text)}</span> ${quality(r)}`:esc(packaging(r))}${narrowed&&selected.has(r)?tag('符合筛选','green'):''}</td></tr>`).join('')}
      </tbody></table></div></section>`;
  }
  function details(name,focus){
    const g=lookup.get(name);if(!g)return;
    const r=focus||g.best;remember(name);activeGroup=g;
    const chips=tag(categories[r.kind])+delta(g)+(r.meta.level!=null?tag('Lv.'+r.meta.level,'orange'):'');
    const heading=`${icon(r,'large')}<div class="flexFill"><h2 id="dialogTitle">${esc(r.label)}</h2><div class="titleInfo">${chips}<span>${g.count?'最便宜：'+where(g.best):'本轮已售空'}</span></div></div>
      <button id="star" aria-label="收藏当前商品" aria-pressed="${saved.has(name)}" title="${saved.has(name)?'取消收藏':'收藏物品'}">${saved.has(name)?'★':'☆'}</button>`;
    const figures=['当前最低','当前中位','当前均价','在售总库存'].map((k,i)=>`<div><small>${k}</small><b title="${exact(g.current?.[i]??(i===3?0:null))}">${i===3?exact(g.stock)+'件':money(g.current?.[i])}</b></div>`).join('');
    dialogFrame(name,heading,`<div class="figures">${figures}</div>${facts(r)}${graphPanel(g)}${lotTable(g,false,focus)}${lotTable(g,true,focus)}
      <p class="footnote">${r.id?'物品编号 '+r.id+' · ':''}点击洞号复制位置，点击商人查看其他商品。${r.kind==='equip'?'属性以游戏内为准。':''}</p>`);
    draw();
  }
  function warning(){
    const age=Date.now()/1000-market.meta.at;
    const messages=[];
    if(cacheUsed)messages.push('当前显示上次缓存，联网后可刷新。');
    if(age>=86400)messages.push('距上次采集已满 '+Math.floor(age/86400)+' 天，请在游戏内核实库存和价格。');
    $('notice').textContent=messages.join(' ');$('notice').hidden=!messages.length;
  }
  async function load(force=false){
    if(loading)return;
    loading=true;$('refresh').disabled=true;
    if(!market&&!force){
      try{const local=read(dataKey,null);if(local?.book){install(local);cacheUsed=true;warning();}}catch{}
    }
    $('loadState').textContent=' · 同步中…';
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),19000);
    try{
      const old=market?.meta.at;
      const res=await fetch('./data/market.json?v='+Math.floor(Date.now()/(force?1000:60000)),{credentials:'omit',cache:'no-store',signal:controller.signal});
      if(!res.ok)throw Error('HTTP '+res.status);
      const raw=await res.json();
      if(old&&old>raw.meta.at)throw Error('返回旧行情');
      if(!dialog.open){
        if(!market||cacheUsed||force||old!==raw.meta.at)install(raw);
        write(dataKey,raw);cacheUsed=false;lastLoad=Date.now();warning();
        if(force)note(old===market.meta.at?'已核对最新一轮行情':'行情已更新');
      }else{lastLoad=0;}
    }catch{
      $('notice').hidden=false;
      $('notice').textContent=market?'网络暂时不可用，仍显示上次成功读取的行情。':'暂时无法加载行情，请检查网络后重试。';
      if(!market){$('asof').textContent='暂时无法读取行情';$('results').innerHTML='<section class="box empty"><button data-retry>重新加载行情</button></section>';}
    }finally{clearTimeout(timeout);loading=false;$('refresh').disabled=false;$('loadState').textContent='';}
  }
  function bootstrap(){
    $('requirements').innerHTML=statFields.map((k,i)=>`<label class="condition">${statNames[k]} ≥ <input id="f${i}" type="number" min="0" data-stat="${k}" placeholder="0" aria-label="${k}下限" inputmode="numeric"></label>`).join('')+
      `<div class="condition"><select id="extra" aria-label="其他属性">${extraFields.map(k=>`<option value="${k}">${statNames[k]} ≥</option>`).join('')}</select><input id="extraMin" type="number" aria-label="其他属性下限" min="0" placeholder="0" inputmode="numeric"></div>
      <label class="condition budget">单价 ≤ <input id="maxCost" type="number" aria-label="单价上限" min="0" placeholder="不限" inputmode="numeric"></label>`;
    restore();load();
  }
  function changeCategory(next){
    category=next;
    if(!['all','equip'].includes(next)){clearGear(true);if(isRank())$('sort').value='popular';}
    if(next==='equip'&&tab!=='movers')$('gear').hidden=false;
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
  $('resetGear').onclick=()=>{clearGear();render();};
  $('reset').onclick=()=>{clearAll();go(tab);};
  $('compare').onclick=()=>go('listings');
  $('home').onclick=e=>{e.preventDefault();go('summary',true);};
  $('more').onclick=()=>{limit+=60;paint(true);};
  $('top').onclick=()=>window.scrollTo(0,0);
  $('coverage').onclick=about;$('updates').onclick=changelog;$('cache').onclick=clearCache;
  $('refresh').onclick=()=>load(true);
  $('saveFilter').onclick=()=>{const next=!savedOnly;clearAll();savedOnly=next;go('summary');};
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
  document.addEventListener('click',async e=>{
    const node=e.target.closest('button,[data-open]');if(!node)return;
    const d=node.dataset;
    if('tab' in d)return go(d.tab);
    if('cat' in d)return changeCategory(d.cat);
    if('rank' in d){rank=d.rank;return render();}
    if('quick' in d)return quick(d.quick);
    if('find' in d)return find(d.find);
    if('open' in d)return details(d.open,d.idx!=null?all[Number(d.idx)]:null);
    if('recent' in d)return lookup.has(d.recent)?details(d.recent):find(d.recent);
    if('material' in d)return find(d.material);
    if('seller' in d)return find(d.seller,true);
    if('clearRecent' in d){recent=[];write(recentKey,recent);paintRecent();return;}
    if('all' in d)return go('summary',true);
    if('forget' in d)return setSaved(d.forget);
    if('close' in d)return dialog.close();
    if('about' in d)return about();
    if('retry' in d)return load(true);
    if('purge' in d){try{localStorage.removeItem(dataKey);}catch{}dialog.close();return load(true);}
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
  dialog.addEventListener('close',()=>{chart=null;activeGroup=null;checkFresh();});
  document.addEventListener('keydown',e=>{
    if(e.target.matches('article[data-open]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click();}
    if(e.key==='/'&&!dialog.open&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.matches('input,select,textarea')){e.preventDefault();$('q').focus();$('q').select();}
  });
  function checkFresh(){if(!dialog.open&&!document.hidden&&Date.now()-lastLoad>=300000)load();}
  window.addEventListener('popstate',restore);
  window.addEventListener('resize',draw);
  window.addEventListener('scroll',()=>{$('top').hidden=window.scrollY<620;},{passive:true});
  document.addEventListener('visibilitychange',checkFresh);setInterval(checkFresh,300000);
  bootstrap();
})();
