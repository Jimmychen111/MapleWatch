(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = id => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const pixel = id => `<span aria-hidden="true" class="pixel p${id}"></span>`;
  const numFormat = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:4});
  const num = n => Number.isFinite(n) ? numFormat.format(n) : '—';
  const date = (t, full = false) => {
    const iso = new Date((t + 28800) * 1000).toISOString();
    return iso.slice(full ? 0 : 5,10).replaceAll('-','/') + ' ' + iso.slice(11,full ? 19 : 16);
  };
  const ranges = list => {
    const sets = [];
    for (let i=0; i<list.length; i++) {
      const start=list[i];
      while (list[i+1] === list[i]+1) i++;
      sets.push(start===list[i] ? start : start+'–'+list[i]);
    }
    return sets.join('、') || '无';
  };
  const storageKey = 'maplewatch:saved:v1';
  const categories = [['all','全部',null],['equip','装备',21],['consume','消耗',0],['etc','材料',5],['install','装饰',23],['scroll','卷轴',15],['card','卡片',18]];
  const modes = [['summary','查价汇总'],['live','在售明细'],['sold','售空记录']];
  const attrs = ['攻击力','魔法力','力量','敏捷','智力','运气','防御力','魔法防御力','回避率','命中率','移动速度','跳跃力','HP','MP'];
  const norm = s => String(s).normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  const collator = new Intl.Collator('zh-CN', {numeric:true});
  const names = (a,b) => collator.compare(a.name,b.name);
  const locate = (a,b) => a.room-b.room || a.floor-b.floor || collator.compare(a.seller,b.seller) || a.slot-b.slot;
  const byPrice = (a,b) => a.unit-b.unit || a.price-b.price || locate(a,b);
  const sumStock = entries => entries.reduce((total, r) => total + r.stock, 0);
  const previous = name => {
    const prices = market.history.at(-1)?.prices;
    return prices && Object.hasOwn(prices,name) ? prices[name][0] : null;
  };
  const grouped = entries => {
    const map = new Map();
    for (const r of entries) {
      if (!map.has(r.name)) map.set(r.name,[]);
      map.get(r.name).push(r);
    }
    return Array.from(map, ([name,items]) => {
      items.sort(byPrice);
      const count=items.length, best=items[0], mid=Math.floor(count/2), last=previous(name);
      const median=(items[mid].unit+items[Math.floor((count-1)/2)].unit)/2;
      const mean=items.reduce((s,r)=>s+r.unit,0)/count;
      const delta=last>0 ? (best.unit-last)/last*100 : null;
      return {...best,items,count,median,mean,last,delta,stock:sumStock(items)};
    });
  };
  const matchesCategory = (r,c) => c==='all' || r.category===c || (c==='scroll' && /卷轴/.test(r.subtype)) || (c==='card' && r.subtype==='怪物卡片');
  function sprite(r) {
    const {name:n,subtype:s,category:c} = r;
    let hash=0;
    for(const char of n) hash=(hash*31+char.codePointAt(0))>>>0;
    if (c==='equip') {
      if (s==='盾牌') return 11+hash%4;
      if (/衣|服|手套|鞋|帽|披风/.test(s)) return 22;
      if (/耳环|项链|眼饰|脸饰/.test(s)) return 5+hash%4;
      return 21;
    }
    if (c==='install') return 23;
    if (/卷轴/.test(s)) return 15+hash%3;
    if (/卡片|手册/.test(s)) return 18+hash%3;
    if (/结晶|矿|宝石|水晶/.test(s+n)) return 5+hash%4;
    if (/螃蟹/.test(n)) return 9;
    if (/火腿|鱼|肉|蛋糕|食物/.test(n)) return 10;
    if (/粉末/.test(n)) return /紫/.test(n) ? 24 : /红/.test(n) ? 25 : 26;
    if (c==='consume') return /特殊药水/.test(n) ? 0 : hash%5;
    return 24+hash%3;
  }
  let saved = new Set();
  try {
    const arr=JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(arr)) saved=new Set(arr.filter(s=>typeof s==='string' && s.length<=100));
  } catch { /* Browser storage is optional. */ }
  let market, all=[], live=[], groups=[], byName=new Map(), results=[], pageSize=40;
  let tab='market', mode='summary', cat='all', sorting='popular', lastLoad=0, loading=false;
  let toastTimer, activeName='', modalRecords=[], modalMode='live', modalSort='low';
  const dlg=$('detail');
  const tabId=()=> ['market','deals','saved'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'market';
  function toast(text) {
    clearTimeout(toastTimer);
    $('toast').textContent=text; $('toast').hidden=false;
    toastTimer=setTimeout(()=>$('toast').hidden=true,2600);
  }
  function setOptions(node, pairs, keep=node.value) {
    node.replaceChildren(...pairs.map(([value,label])=>new Option(label,value)));
    if (pairs.some(([v])=>String(v)===keep)) node.value=keep;
  }
  const optionButton = (key,value,label,on) => `<button data-${key}="${esc(value)}" aria-pressed="${on}" class="${on?'active':''}">${label}</button>`;
  const star = name => `<button class="star ${saved.has(name)?'on':''}" data-save="${esc(name)}" title="${saved.has(name)?'取消收藏':'收藏物品'}" aria-pressed="${saved.has(name)}" aria-label="${saved.has(name)?'取消收藏':'收藏'}${esc(name)}">${icon('star')}</button>`;
  function toggleSaved(name) {
    if(saved.has(name)) saved.delete(name); else saved.add(name);
    let ok=true;
    try {localStorage.setItem(storageKey,JSON.stringify([...saved]));} catch {ok=false;}
    toast(!ok ? '浏览器未允许保存，收藏仅在本页有效' : saved.has(name)?'已加入我的收藏':'已取消收藏');
    $('savedN').textContent=saved.size||'';
    document.querySelectorAll('[data-save]').forEach(b=>{if(b.dataset.save===name)b.outerHTML=star(name);});
    if(tab==='saved') render(false);
  }
  function deltaCell(g) {
    if(g.delta===null) return '<span class="neutral">上轮未见</span>';
    if(g.delta===0) return '<span class="neutral">持平</span>';
    const size=Math.abs(g.delta);
    const amount=size<.1?'&lt;0.1':num(Number(size.toFixed(1)));
    return `<span class="change ${g.delta<0?'down':'up'}" title="上轮最低单价 ${num(g.last)}">${g.delta<0?'↓':'↑'} ${amount}%</span>`;
  }
  function locationText(r) {return `${r.room} 洞 · ${r.floor} 层`;}
  function position(r) {
    return `<span class="location">${icon('pin')}${locationText(r)}</span><small class="seller">${esc(r.seller||'摊主待核对')}</small>`;
  }
  function attributes(r) {
    const stats=Object.entries(r.stats).map(([k,v])=>`<span>${esc(k)} ${k!=='可升级次数'&&v>0?'+':''}${num(v)}</span>`);
    return stats.length ? `<div class="stats">${stats.join('')}</div>` : '';
  }
  function nameBlock(r,summary) {
    return `<div class="item">${star(r.name)}<span class="art">${pixel(sprite(r))}</span><div class="name">
      <button class="item-link" data-open="${esc(r.name)}">${esc(r.name)}</button>
      <small>${esc(r.subtype||'其他')}${summary?`<span class="mobile"> · ${r.count} 条在售</span>`:''}</small>
    </div></div>`;
  }
  const batchGap=()=>market.history.length && String(market.history.at(-1).rooms)!==String(market.meta.rooms);
  function metric(i,label,value,extra='') {
    return `<div class="metric"><span class="badge">${pixel(i)}</span><div><small>${label}</small><strong>${num(value)}</strong>${extra}</div></div>`;
  }
  function overview() {
    const m=market.meta;
    $('updated').innerHTML=`${icon('clock')}<span>采集于 ${date(m.at)}</span>`;
    $('updated').title='北京时间 '+date(m.at,true);
    $('numbers').innerHTML=metric(28,'在售品种',groups.length)+metric(29,'在售挂单',live.length)+metric(27,'已读摊位',m.shops)+
      `<button class="scope" data-scope>${metric(31,'已采洞口',m.rooms.length,'<span class="total"> / 22</span>')}${icon('right')}</button>`;
    const common=['特殊药水','混沌卷轴60%','枫叶盾','高等怪物结晶C',...groups.slice().sort((a,b)=>b.count-a.count).map(g=>g.name)];
    $('quick').innerHTML='<span>快捷查价</span>'+[...new Set(common)].filter(n=>byName.has(n)).slice(0,4).map(n=>`<button data-find="${esc(n)}">${esc(n)}</button>`).join('');
    setOptions($('room'),[['','全部洞口'],...m.rooms.map(n=>[n,n+' 洞'])]);
    $('savedN').textContent=saved.size||'';
    const hours=Math.floor((Date.now()/1000-m.at)/3600);
    $('notice').hidden=hours<24;
    $('notice').textContent=hours>=24 ? `上次采集于 ${date(m.at,true)}（北京时间），距今已超过 ${Math.floor(hours/24)} 天。请在游戏内核对当前库存和价格。` : '';
  }
  function switchCategory(next) {
    cat=next;
    $('kind').value='';
    if(next!=='equip') closeGear();
    render();
  }
  function closeGear() {
    $('gear').hidden=true; $('gearBtn').setAttribute('aria-expanded','false');
    $('stat').value=''; $('minStat').value=1; $('minStat').disabled=true; $('upgrades').value=''; $('maxCost').value='';
  }
  function resetFilters() {
    for(const id of ['kind','room','floor','q']) $(id).value='';
    cat='all'; closeGear();
  }
  function changeTab(next) {
    tab=next; mode='summary'; sorting=tab==='deals'?'drop':'popular';
    resetFilters();
    if (dlg.open) dlg.close();
    document.querySelectorAll('[data-tab]').forEach(b=>{
      b.classList.toggle('active',b.dataset.tab===tab);
      if(b.dataset.tab===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    });
    $('board').setAttribute('aria-label',tab==='saved'?'我的收藏':tab==='deals'?'捡漏异动':'市场行情查询结果');
    render();
  }
  function goTab(next) {
    if(location.hash!=='#'+next) history.pushState(null,'','#'+next);
    changeTab(next);
  }
  function chooseMode(next) {
    mode=next; sorting=tab==='deals'?'drop':mode==='summary'?'popular':'low';
    if(mode==='sold')closeGear();
    render();
  }
  const sortOptions=()=>[
    ...(mode==='summary'?[['popular','挂单最多']]:[]),['low','单价从低到高'],['high','单价从高到低'],
    ...(mode==='summary'?[['median','中位价最低'],['drop','降幅最大'],['rise','涨幅最大']]:[['pack','整组价最低']]),
    ...(mode!=='sold'?[['stock','库存最多']]:[]),['place','洞号顺序'],['name','名称顺序'],['recent','最近采集']
  ];
  function comparator(key) {
    return ({popular:(a,b)=>b.count-a.count||b.stock-a.stock, low:byPrice, high:(a,b)=>b.unit-a.unit,
      median:(a,b)=>a.median-b.median,stock:(a,b)=>b.stock-a.stock,place:locate,pack:(a,b)=>a.price-b.price,
      drop:(a,b)=>(a.delta??Infinity)-(b.delta??Infinity),rise:(a,b)=>(b.delta??-Infinity)-(a.delta??-Infinity),
      recent:(a,b)=>b.observed-a.observed,name:names})[key]||byPrice;
  }
  const priceFiltered=()=>Boolean($('room').value||$('floor').value||$('stat').value||$('upgrades').value||$('maxCost').value);
  function filtered() {
    const q=norm($('q').value), room=+$('room').value, floor=+$('floor').value, kind=$('kind').value;
    const stat=$('stat').value, min=Number($('minStat').value), up=$('upgrades').value, max=$('maxCost').value;
    return (mode==='sold'?all:live).filter(r=>{
      if(mode==='sold'&&!r.sold) return false;
      if(tab==='saved'&&!saved.has(r.name)) return false;
      if(tab==='deals'&&!(byName.get(r.name)?.delta<0)) return false;
      if(!matchesCategory(r,cat) || (kind && kind!==r.subtype) || (room && room!==r.room) || (floor && floor!==r.floor)) return false;
      if(q&&!r.search.some(v=>v.includes(q)))return false;
      if(stat&&!(r.stats[stat]>=min))return false;
      if(up!==''&&!(r.stats['可升级次数']>=Number(up)))return false;
      return max==='' || r.unit<=Number(max);
    });
  }
  function render(reset=true) {
    if(!market)return;
    if(reset)pageSize=40;
    const summary=mode==='summary';
    $('cats').innerHTML=categories.map(([c,title,i])=>optionButton('cat',c,(i===null?'':pixel(i))+title,cat===c)).join('');
    $('modes').innerHTML=(tab==='deals'?[]:modes).map(([m,title])=>optionButton('mode',m,title,m===mode)).join('');
    $('modes').hidden=tab==='deals';
    const kinds=Array.from(new Set(all.filter(r=>matchesCategory(r,cat)).map(r=>r.subtype).filter(Boolean))).sort(collator.compare);
    setOptions($('kind'),[['','全部类型'],...kinds.map(k=>[k,k])]);
    setOptions($('sort'),sortOptions(),sorting); sorting=$('sort').value;
    const list=filtered();
    results=summary?grouped(list):list;
    if(summary)for(const g of results) {
      const full=byName.get(g.name);
      g.partial=g.count!==full.count;
      if(g.partial)g.delta=full.delta;
    }
    const compare=comparator(sorting);
    results.sort((a,b)=>compare(a,b)||names(a,b)||locate(a,b));
    $('count').textContent=`共 ${num(results.length)} ${summary?'种物品':'条记录'}`;
    $('gearBtn').hidden=mode==='sold';
    $('clear').hidden=cat==='all'&&!$('q').value&&!$('kind').value&&!priceFiltered();
    const notes=[];
    if(tab==='deals') notes.push('仅显示本轮最低单价低于上轮的物品，按降幅排序可优先看大幅降价的挂单。');
    if(tab==='saved')notes.push('收藏只保存在当前浏览器中。');
    if(summary&&results.some(g=>g.partial))notes.push('价格和库存按筛选结果汇总，涨跌按两轮各自采集范围内的最低单价计算。');
    if(tab==='deals'&&batchGap())notes.push('两轮覆盖洞号不同，价格变化仅供参考。');
    if(mode==='sold')notes.push('此处显示本轮已售空商品的原标价，不代表实际成交价。');
    if(summary&&cat==='equip')notes.push('同名装备按名称合并，点击物品可比较各条挂单的属性。');
    $('hint').innerHTML=notes.map(esc).join(' ');
    if(tab==='saved'&&summary) {
      const absent=[...saved].filter(n=>!byName.has(n));
      if(absent.length)$('hint').innerHTML+=`<div class="absent">本轮未见在售 ${absent.map(n=>`<span>${star(n)}${esc(n)}</span>`).join('')}</div>`;
    }
    $('hint').hidden=!$('hint').textContent;
    paintRows();
  }
  function heading(label,key,other='',cls='') {
    const current=sorting===key||sorting===other;
    const selected=sorting===key&&other?other:key;
    const arrow=current ? (['popular','high','stock','rise','recent'].includes(sorting)?' ↓':' ↑') : '';
    return `<th class="${cls}">${key?`<button class="${current?'ordered':''}" data-sort="${selected}">${label}${arrow}</button>`:label}</th>`;
  }
  function paintRows() {
    if(!results.length){
      const favoritesEmpty=tab==='saved'&&!saved.size;
      const text=favoritesEmpty?'点击商品旁的星标，就能在这里跟踪它的价格。':tab==='deals'&&!market.history.length?'等下一轮采集完成后，就能对比最低单价。':'试试其他名称、摊主或洞号，也可以切换到售空记录。';
      $('rows').innerHTML=`<div class="empty">${pixel(favoritesEmpty?27:28)}<h3>${favoritesEmpty?'还没有收藏物品':'没有符合条件的记录'}</h3><p>${text}</p><button class="primary" data-back>查看全部行情</button></div>`;
      $('more').hidden=true;return;
    }
    const summary=mode==='summary', sold=mode==='sold';
    const headers=heading('物品名称','name','','colName')+heading(summary?'最低单价':sold?'原单价':'折算单价','low','high','priceCol')+
      (summary?heading('较上轮','drop','rise','deltaCol')+heading('中位单价','median','','medianCol')+heading('库存件数','stock','','stockCol')+heading('挂单','popular','','qtyCol'):
      heading('整组标价','pack','','packCol')+heading('每组件数','','','sizeCol')+(sold?heading('采集时间','recent','','timeCol'):heading('库存件数','stock','','stockCol')))+
      heading(summary?'最低价摊位':'摊位位置','place','','placeCol')+'<th class="end"></th>';
    const rows=results.slice(0,pageSize).map((r,i)=>`<tr data-row="${i}">
      <td class="colName">${nameBlock(r,summary)}${summary?'':attributes(r)}</td>
      <td class="priceCol"><strong>${num(r.unit)}</strong>${summary?'':`<small class="mobile">${num(r.price)} / ${num(r.size)} 件</small>`}</td>
      ${summary?`<td class="deltaCol">${deltaCell(r)}</td><td class="medianCol">${num(r.median)}</td><td class="stockCol">${num(r.stock)}</td><td class="qtyCol">${num(r.count)}</td>`:
        `<td class="packCol">${num(r.price)}</td><td class="sizeCol">${num(r.size)}</td>${sold?`<td class="timeCol">${date(r.observed).slice(-5)}</td>`:`<td class="stockCol">${num(r.stock)}<small>${num(r.packs)} 组</small></td>`}`}
      <td class="placeCol">${position(r)}</td><td class="end">${icon('right')}</td></tr>`).join('');
    $('rows').innerHTML=`<table class="${summary?'summary':'lots'}"><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table>`;
    $('more').hidden=pageSize>=results.length;
    $('more').innerHTML=`加载更多 <span>${num(Math.min(pageSize,results.length))} / ${num(results.length)}</span>${icon('down')}`;
  }
  const closeButton=`<button class="close" data-close aria-label="关闭">${icon('close')}</button>`;
  function showDialog(html) {
    dlg.innerHTML=html;
    if(!dlg.open)dlg.showModal();
    dlg.scrollTop=0;
  }
  function coverage() {
    if(!market)return;
    activeName='';
    const m=market.meta;
    showDialog(`<div class="dialogHead"><h2 id="dialogTitle">采集范围与说明</h2>${closeButton}</div>
      <div class="dialogBody coverage"><h3>1 线自由市场 · 北京时间</h3><p>${date(m.start,true)} 至 ${date(m.at,true)}</p>
      <div class="rooms">${Array.from({length:22},(_,i)=>`<span class="${m.rooms.includes(i+1)?'visited':''}">${i+1}</span>`).join('')}</div>
      <p><b>已采集</b>　${ranges(m.rooms)} 洞，共 ${num(m.shops)} 个摊位。<br>${m.skipped.length?`<b>已跳过</b>　${ranges(m.skipped)} 洞，本轮没有进入，无法判断是否有货。`:'本轮已进入全部 22 个洞。'}</p>
      <h3>价格怎么读</h3><p>每条挂单的单价等于整组标价除以每组件数，最多显示 4 位小数。库存按剩余件数合计。中位价和均价按挂单计算，每条挂单权重相同。售空记录不计入行情。</p>
      <p>涨跌对比本轮和上轮同名物品的最低单价。${market.history.length?`上轮于 ${date(market.history.at(-1).at,true)} 采集了 ${ranges(market.history.at(-1).rooms)} 洞。`:'目前只有一轮数据。'}装备属性和采集范围都可能影响比较结果。</p>
      <h3>数据来源</h3><p>数据来自游戏窗口采集，每轮完成后更新。商品可能已售出，图标仅用于区分类型，识别结果请在游戏内核实。${m.review?`另有 ${m.review} 条待核对记录未展示。`:''}</p></div>`);
  }
  function historyBlock(name,group) {
    const points=market.history.map(h=>({at:h.at,rooms:h.rooms,v:Object.hasOwn(h.prices,name)?h.prices[name]:null}));
    points.push({at:market.meta.at,rooms:market.meta.rooms,v:group?[group.unit,group.median,group.mean,group.stock]:null});
    const values=points.filter(p=>p.v).map(p=>p.v[0]);
    if(!values.length)return '';
    const min=Math.min(...values), max=Math.max(...values);
    const x=i=>points.length===1?240:8+i*464/(points.length-1);
    const y=value=>max===min?38:66-56*(value-min)/(max-min);
    const path=points.map((p,i)=>p.v?`${i&&points[i-1].v?'L':'M'} ${x(i)} ${y(p.v[0])}`:'').join(' ');
    const dots=points.map((p,i)=>p.v?`<circle cx="${x(i)}" cy="${y(p.v[0])}" r="3.6"><title>${date(p.at)}　${num(p.v[0])}</title></circle>`:'').join('');
    const graph=values.length>=2?`<div class="chart"><div><span>${num(max)}</span><span>${max===min?'':num(min)}</span></div><svg viewBox="0 0 480 76" preserveAspectRatio="none" aria-label="最低单价按采集轮次排列" role="img"><path class="axis" d="M0 10H480 M0 38H480 M0 66H480"/><path d="${path}"/>${dots}</svg></div><div class="dates"><span>${date(points[0].at)}</span><span>${date(points.at(-1).at)}</span></div>`:'';
    return `<section class="past"><div class="sectionTitle"><h3>最低单价走势</h3>${group?deltaCell(group):'本轮未见在售'}</div>${graph}
      <details><summary>查看 ${points.length} 轮价格与采集范围${batchGap()?' · 近期覆盖洞号有变化':''}</summary><div class="historyScroll"><table class="history"><thead><tr><th>采集时间</th><th>最低价</th><th>中位价</th><th>库存</th></tr></thead><tbody>
      ${points.reverse().map(p=>`<tr><td>${date(p.at)}<small>${ranges(p.rooms)} 洞</small></td><td>${num(p.v?.[0])}</td><td>${num(p.v?.[1])}</td><td>${num(p.v?.[3])}</td></tr>`).join('')}</tbody></table></div></details></section>`;
  }
  function detailList() {
    const subset=modalRecords.filter(r=>Boolean(r.sold)===(modalMode==='sold')).sort(comparator(modalSort));
    $('detailLots').innerHTML=subset.map((r,i)=>`<article class="oneLot">
      <div><div class="sellerName"><button data-seller="${esc(r.seller)}" title="查看这位摊主的其他商品">${esc(r.seller||'摊主待核对')}</button>${i===0&&modalMode==='live'&&modalSort==='low'?'<span class="lowTag">最低价</span>':''}</div>
      <div class="where">${icon('pin')}${locationText(r)} <span>· 第 ${r.slot} 格</span></div></div>
      <div class="lotPrice"><strong>${num(r.unit)}</strong><small>${num(r.price)} / 组 · ${num(r.size)} 件 / 组</small></div>
      <div class="leftStock">${r.sold?'已售空':num(r.stock)+' 件'}<small>${r.sold?'':num(r.packs)+' 组 · '}${date(r.observed).slice(-5)}</small></div>
      <button class="copy" data-copy="${esc('1 线 · '+locationText(r)+' · '+r.seller+' · '+r.name+' · 每组 '+num(r.price)+' 冒险币')}" aria-label="复制${esc(r.seller)}的位置">复制位置</button>
      ${attributes(r)}</article>`).join('')||'<div class="empty">没有符合条件的挂单</div>';
    dlg.querySelectorAll('[data-lots]').forEach(b=>{
      b.classList.toggle('active',b.dataset.lots===modalMode);
      b.setAttribute('aria-pressed',String(b.dataset.lots===modalMode));
    });
  }
  function detail(name,unfiltered=false) {
    const records=all.filter(r=>r.name===name);
    if (!records.length)return;
    activeName=name;
    const matches=filtered().filter(r=>r.name===name);
    const restricted=!unfiltered&&matches.length>0&&matches.length<records.filter(r=>Boolean(r.sold)===(mode==='sold')).length;
    modalRecords=restricted?matches:records;
    const count=modalRecords.filter(r=>!r.sold).length;
    modalMode=(mode==='sold'&&modalRecords.length>count)||!count?'sold':'live'; modalSort='low';
    const g=byName.get(name),r=g||records[0];
    const kpi=(k,v)=>`<div><small>${k}</small><strong>${num(v)}</strong></div>`;
    showDialog(`<div class="dialogHead"><span class="art">${pixel(sprite(r))}</span><div><h2 id="dialogTitle">${esc(name)}</h2><small>${esc(r.subtype||'其他')}${r.id?' · ID '+r.id:''} · 1 线</small></div>${star(name)}${closeButton}</div>
      <div class="dialogBody">${g?`<div class="kpis">${kpi('本轮最低单价',g.unit)}${kpi('中位单价',g.median)}${kpi('平均单价',g.mean)}${kpi('总库存',g.stock)}</div>`:'<p>本轮采集范围内只见售空记录。</p>'}
      ${historyBlock(name,g)}
      ${restricted?'<div class="restricted">上方为本轮行情，下方仅列符合筛选条件的挂单。<button data-all-lots>查看全部挂单</button></div>':''}
      <div class="lotTools"><div>${count?optionButton('lots','live',`在售 ${count}`,modalMode==='live'):''}${modalRecords.length>count?optionButton('lots','sold',`售空 ${modalRecords.length-count}`,modalMode==='sold'):''}</div>
      <select aria-label="明细排序" id="lotSort"><option value="low">单价最低</option><option value="pack">组价最低</option><option value="stock">库存最多</option><option value="place">洞号顺序</option></select></div>
      <div id="detailLots"></div><p class="afterword">${r.category==='equip'?'同名装备的属性可能不同，请在购买前核对。':'整组标价为购买一组所需的冒险币。'}点击摊主名可查看其他商品。</p></div>`);
    detailList();
    $('lotSort').onchange=e=>{modalSort=e.target.value;detailList();};
  }
  function unpack(data) {
    if(data.schema!=='maplewatch/1'||data.channel!==1||!data.listings?.length||!Array.isArray(data.history)||!Array.isArray(data.meta?.rooms)||!Array.isArray(data.meta.skipped))throw Error('格式无效');
    if(data.columns.join(' ')!=='name id category subtype room floor seller price size packs stock unit sold stats observed slot')throw Error('字段不匹配');
    return data.listings.map(values=>{
      const r=Object.fromEntries(data.columns.map((key,i)=>[key,values[i]]));
      if(![r.name,r.seller,r.subtype,r.category].every(v=>typeof v==='string')||![r.id,r.room,r.floor,r.unit,r.price,r.packs,r.size,r.stock,r.slot,r.observed].every(Number.isFinite)||!r.stats||typeof r.stats!=='object')throw Error('挂单无效');
      r.search=[r.name,r.seller,r.id||''].map(norm);return r;
    });
  }
  async function load(explicit=false) {
    if(loading)return;
    loading=true; $('sync').disabled=true;
    try {
      const res=await fetch('./data/market.json?v='+Math.floor(Date.now()/(explicit?1000:60000)),{cache:'no-store',credentials:'omit'});
      if(!res.ok)throw Error('请求失败');
      const data=await res.json(), rows=unpack(data);
      if(market&&market.meta.at>data.meta.at)throw Error('返回旧数据');
      const prev=market?.meta.at;
      market=data;all=rows;live=all.filter(r=>!r.sold);groups=grouped(live);byName=new Map(groups.map(g=>[g.name,g]));
      lastLoad=Date.now();overview();render(!prev||prev!==data.meta.at);
      if(explicit)toast(prev===data.meta.at?'已是最新一轮行情':'行情已刷新');
      if(prev&&prev!==data.meta.at&&!explicit)toast('已载入新一轮行情');
    } catch {
      $('notice').hidden=false;
      $('notice').textContent=market?'刷新失败，仍显示上一次成功读取的行情。':'暂时无法读取行情，请检查网络后点击刷新。';
      if(!market) $('numbers').innerHTML='<div class="loading">行情暂时不可用 <button class="primary" data-retry>重新加载</button></div>';
    } finally {loading=false;$('sync').disabled=false;}
  }
  setOptions($('stat'),[['','不限属性'],...attrs.map(k=>[k,k])]);
  $('search').onsubmit=e=>{e.preventDefault();render();$('q').blur();$('board').scrollIntoView({block:'start'});};
  $('q').oninput=()=>render();
  $('home').onclick=e=>{e.preventDefault();goTab('market');window.scrollTo(0,0);};
  $('sync').onclick=()=>load(true);
  $('clear').onclick=()=>{resetFilters();render();};
  $('gearBtn').onclick=()=>{
    if(!$('gear').hidden)closeGear();
    else {
      if(cat!=='equip')$('kind').value='';
      cat='equip';$('gear').hidden=false;$('gearBtn').setAttribute('aria-expanded','true');
      if(mode==='summary'&&tab!=='deals'){mode='live';sorting='low';}
    }
    render();
  };
  $('gearOff').onclick=()=>{closeGear();render();};
  $('stat').onchange=()=>{$('minStat').disabled=!$('stat').value;render();};
  for(const id of ['room','floor','kind'])$(id).onchange=()=>render();
  for(const id of ['minStat','upgrades','maxCost'])$(id).oninput=()=>render();
  $('sort').onchange=e=>{sorting=e.target.value;render();};
  $('more').onclick=()=>{pageSize+=60;paintRows();};
  $('coverage').onclick=coverage;
  window.onpopstate=()=>changeTab(tabId());
  window.addEventListener('keydown',e=>{
    if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!dlg.open&&!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){
      e.preventDefault();$('q').focus();$('q').select();
    }
  });
  dlg.addEventListener('click',e=>{
    if(e.target!==dlg)return;
    const rect=dlg.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dlg.close();
  });
  dlg.addEventListener('close',()=>{activeName='';modalRecords=[];});
  document.addEventListener('click',async e=>{
    const target=e.target.closest('button,[data-row]');if(!target)return;
    const d=target.dataset;
    if('retry' in d)return load(true);
    if('tab' in d)return goTab(d.tab);
    if(!market)return;
    if('find' in d||'seller' in d){
      goTab('market');$('q').value=d.find??d.seller;
      if('seller' in d){mode='live';sorting='low';}
      render();window.scrollTo(0,0);return;
    }
    if('save' in d)return toggleSaved(d.save);
    if('back' in d)return goTab('market');
    if('scope' in d)return coverage();
    if('cat' in d)return switchCategory(d.cat);
    if('mode' in d)return chooseMode(d.mode);
    if('sort' in d){sorting=d.sort;return render();}
    if('row' in d)return detail(results[Number(d.row)].name);
    if('open' in d)return detail(d.open);
    if('lots' in d){modalMode=d.lots;return detailList();}
    if('allLots' in d)return detail(activeName,true);
    if('close' in d)return dlg.close();
    if('copy' in d){
      try {await navigator.clipboard.writeText(d.copy);target.textContent='已复制';setTimeout(()=>target.textContent='复制位置',1800);}
      catch {window.prompt('选择并复制位置',d.copy);}
    }
  });
  function checkUpdate(){if(!document.hidden&&!dlg.open&&Date.now()-lastLoad>=300000)load();}
  document.addEventListener('visibilitychange',checkUpdate);
  setInterval(checkUpdate,300000);
  changeTab(tabId());load();
})();
