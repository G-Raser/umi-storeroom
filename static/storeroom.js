'use strict';
(() => {
  const KEY='umi.storeroom.v1', PHOTO_API='/tools/storeroom/api/photo', STATE_API='/tools/storeroom/api/state';
  const TYPES=[['all','全部'],['food','食物'],['medicine','药品'],['supply','日用品'],['other','其他']];
  const MODES=[['fresh','保鲜 / 冷藏'],['stock','储备 / 定期盘点'],['medicine','药品 / 有效期'],['general','普通收纳']];
  const BASE_PLACES=[
    {id:'fridge',name:'冰箱',mode:'fresh',checkDays:0},
    {id:'pantry',name:'储物柜',mode:'stock',checkDays:60},
    {id:'meds',name:'药品收纳',mode:'medicine',checkDays:0},
    {id:'other',name:'其他位置',mode:'general',checkDays:0}
  ];
  const BASE_SITES=[{id:'home',name:'Home'}];
  const LEGACY={'冷藏区':['fridge','chilled'],'冷冻区':['fridge','frozen'],'常温食品柜':['pantry','room'],'药品抽屉':['meds','room'],'日用品柜':['pantry','room'],'其他':['other','room']};
  const $=id=>document.getElementById(id);
  const ICON_URL=document.getElementById('room')?.dataset.icons||'';
  const ICON_WORDS=[
    ['lotion-bottle','乳液 护肤 面霜 洗面 精华 防晒 lotion skincare cream serum sunscreen'],['bubbles','洗衣 洗发 沐浴 洗洁 消毒 清洁 洗手 detergent shampoo conditioner bodywash cleaner disinfectant'],['soap','皂 soap'],['toothbrush','牙刷 牙膏 牙线 toothbrush toothpaste floss'],
    ['sponge','海绵 抹布 百洁 sponge cloth'],['broom','扫把 拖把 broom mop'],['battery','电池 battery batteries'],['light-bulb','灯泡 bulb lightbulb'],['candle','蜡烛 香薰 candle candles'],['socks','袜 socks sock'],
    ['scissors','剪刀 scissors'],['lipstick','口红 唇 lipstick'],['wastebasket','垃圾 trash rubbish waste'],['roll-of-paper','纸巾 卷纸 抽纸 湿巾 tissue tissues paper-towel wipes'],
    ['package','卫生巾 棉条 tampon sanitary-pad'],['adhesive-bandage','创可贴 绷带 纱布 bandage plaster gauze'],['thermometer','体温 thermometer'],['syringe','注射 syringe injection'],['pill','药 胶囊 维生素 冲剂 片剂 medicine pill pills tablet tablets capsule capsules caplet caplets'],
    ['egg','蛋 egg eggs'],['cut-of-meat','牛肉 猪肉 羊肉 牛排 排骨 肉馅 五花 里脊 肉 beef pork lamb steak meat'],['poultry-leg','鸡腿 鸡翅 鸡 鸭 鹅 chicken duck poultry'],['bacon','培根 火腿 香肠 腊肠 bacon ham sausage'],
    ['shrimp','虾 shrimp prawn'],['crab','蟹 crab'],['fish','鱼 三文 鳕 fish salmon cod'],['beverage-box','牛奶 奶 豆浆 milk soy-milk milk-beverage milk-drink'],['cheese-wedge','奶酪 芝士 cheese'],['butter','黄油 butter'],
    ['croissant','可颂 牛角 croissant'],['bread','面包 吐司 馒头 饼 bread toast bun'],['rice-ball','饭团 onigiri'],['bento-box','便当 盒饭 bento'],['dumpling','饺 馄饨 包子 汤圆 dumpling dumplings wonton'],
    ['salt','盐 调料 酱油 醋 胡椒 味精 鸡精 香料 油 salt seasoning sauce vinegar pepper spice oil'],['honey-pot','蜂蜜 果酱 酱 膏 honey jam spread'],['steaming-bowl','面 粉 粥 汤 螺蛳 酸辣 noodle noodles porridge soup'],['cooked-rice','米 饭 rice'],
    ['canned-food','罐头 罐 canned'],['hot-pepper','辣椒 辣 椒 chili chilli'],['onion','洋葱 葱 onion'],['garlic','蒜 garlic'],['carrot','胡萝卜 萝卜 carrot'],
    ['broccoli','西兰花 花菜 broccoli cauliflower'],['leafy-green','菜 生菜 菠菜 白菜 lettuce spinach cabbage'],['tomato','番茄 西红柿 tomato'],['potato','土豆 马铃薯 红薯 potato sweet-potato'],['mushroom','菇 蘑 菌 mushroom'],
    ['ear-of-corn','玉米 corn'],['cucumber','黄瓜 青瓜 cucumber'],['strawberry','草莓 strawberry'],['red-apple','苹果 apple'],['banana','香蕉 banana'],['grapes','葡萄 提子 grape grapes'],['lemon','柠檬 lemon'],
    ['tangerine','橘 橙 柑 orange tangerine mandarin'],['watermelon','西瓜 watermelon'],['cherries','樱桃 车厘子 cherry cherries'],['peach','桃 peach'],['ice-cream','冰淇淋 雪糕 冰激凌 icecream ice-cream gelato'],['shortcake','蛋糕 cake shortcake cheesecake'],
    ['cookie','饼干 曲奇 cookie cookies biscuit biscuits'],['chocolate-bar','巧克力 chocolate choc'],['candy','糖果 软糖 糖 candy gummy gummies'],['bubble-tea','奶茶 boba milk-tea bubble-tea'],['hot-beverage','咖啡 coffee latte espresso mocha'],['teacup-without-handle','茶 tea'],
    ['beer-mug','啤酒 beer'],['wine-glass','酒 wine'],['cup-with-straw','饮料 果汁 可乐 汽水 矿泉水 瓶装水 drink juice cola soda water tea-drink iced-tea bottled-water'],['ice','冰块 ice'],['takeout-box','外卖 剩菜 takeaway takeout leftovers'],
    ['basket','篮 筐 basket'],['roll-of-paper','纸 paper']
  ].map(([id,w])=>[id,w.split(' ')]);
  const ICON_IDS=[...new Set(ICON_WORDS.map(([id])=>id).concat(['bowl-with-spoon','package']))];
  // the picker shows food first, then medicine, then household things
  const PICK_ORDER=[...ICON_IDS.slice(ICON_IDS.indexOf('egg')),...ICON_IDS.slice(ICON_IDS.indexOf('adhesive-bandage'),ICON_IDS.indexOf('egg')),...ICON_IDS.slice(0,ICON_IDS.indexOf('adhesive-bandage'))].filter((v,i,a)=>a.indexOf(v)===i);
  const TYPE_ICON={food:'bowl-with-spoon',medicine:'pill',supply:'package',other:'package'};
  const iconWordMatchIndex=(text,word)=>{
    const w=String(word||'').toLowerCase();
    if(!w)return -1;
    if(!/[a-z0-9]/.test(w))return text.lastIndexOf(w);
    const escaped=w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/[-_]+/g,'[-_\\s]+');
    const re=new RegExp(`(^|[^a-z0-9])(${escaped})(?=$|[^a-z0-9])`,'ig');
    let match,last=-1;
    while((match=re.exec(text))){last=match.index+match[1].length;if(!match[0].length)re.lastIndex++;}
    return last;
  };
  const iconFor=x=>{
    if(x.icon&&ICON_IDS.includes(x.icon))return x.icon;
    const text=[x.name,x.spec].filter(Boolean).join(' ').toLowerCase();
    let best=null;
    for(const [id,words] of ICON_WORDS)for(const word of words){
      const index=iconWordMatchIndex(text,word);
      if(index<0)continue;
      const specificity=String(word).replace(/[-_\s]+/g,'').length;
      const score=specificity*10000+index;
      if(!best||score>best.score)best={id,score};
    }
    return best?.id||TYPE_ICON[x.type]||'package';
  };
  const icon=(id,cls='ico')=>`<svg class="${cls}" aria-hidden="true"><use href="${ICON_URL}#i-${id}"/></svg>`;
  let viewMode='icon';try{if(localStorage.getItem('umi-storeroom-view')==='text')viewMode='text';}catch(e){}
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const opt=(list,val)=>list.map(([v,l])=>`<option value="${esc(v)}" ${v===val?'selected':''}>${esc(l)}</option>`).join('');
  const uid=()=>crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
  const today=()=>{let d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  const diff=s=>{if(!s)return null;let t=new Date(s+'T12:00:00');return Number.isFinite(t.getTime())?Math.round((t-new Date(today()+'T12:00:00'))/86400000):null;};
  const dateOnly=v=>{if(!v)return '';let d=new Date(v);return Number.isFinite(d.getTime())?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:'';};
  const fromFridgeDate=v=>typeof v==='number'?dateOnly(v*1000+978307200000):dateOnly(v);
  const plusDays=n=>{let d=new Date();d.setDate(d.getDate()+n);return dateOnly(d);};
  const demo=()=>normalize({schema:4,demo:true,sites:structuredClone(BASE_SITES),places:structuredClone(BASE_PLACES),items:[
    {id:'demo1',type:'food',name:'草莓',quantity:2,unit:'盒',placeId:'fridge',storage:'chilled',useBy:plusDays(2),asset:'strawberry',emoji:'',minQty:0,notes:'演示物品'},
    {id:'demo2',type:'food',name:'牛奶',quantity:1,unit:'瓶',placeId:'fridge',storage:'chilled',useBy:plusDays(1),asset:'milk',emoji:'',minQty:0,notes:''},
    {id:'demo3',type:'food',name:'水饺',quantity:2,unit:'袋',placeId:'fridge',storage:'frozen',useBy:plusDays(40),asset:'frozen_dumplings',emoji:'',minQty:0},
    {id:'demo4',type:'food',name:'大米',quantity:1,unit:'袋',placeId:'pantry',storage:'room',lastCheckedAt:plusDays(-71),emoji:'',minQty:1},
    {id:'demo5',type:'food',name:'罐头',quantity:3,unit:'罐',placeId:'pantry',storage:'room',lastCheckedAt:plusDays(-69),emoji:'',minQty:1},
    {id:'demo6',type:'medicine',name:'备用药品',quantity:8,unit:'片',placeId:'meds',storage:'room',expiresAt:plusDays(70),emoji:'',minQty:4},
    {id:'demo7',type:'supply',name:'纸巾',quantity:2,unit:'包',placeId:'pantry',storage:'room',emoji:'',minQty:3},
    {id:'demo8',type:'supply',name:'洗衣液',quantity:1,unit:'瓶',placeId:'pantry',storage:'room',emoji:'',minQty:1}
  ]});
  const normalizeSites=s=>Array.isArray(s)&&s.length?s.slice(0,80).filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&x.name.trim()).map(x=>({id:x.id,name:x.name.trim().slice(0,48)})):structuredClone(BASE_SITES);
  const normalizePlaces=p=>{
    const raw=Array.isArray(p)&&p.length?p:BASE_PLACES;
    const places=raw.slice(0,40).filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&x.name.trim()&&x.id!=='daily').map(x=>({id:x.id,name:x.name.trim().slice(0,32),mode:MODES.some(m=>m[0]===x.mode)?x.mode:'general',checkDays:Math.min(365,Math.max(0,Number(x.checkDays)||0))}));
    if(!places.some(x=>x.id==='pantry'))places.push(structuredClone(BASE_PLACES.find(x=>x.id==='pantry')));
    return places;
  };
  const convertItem=(x,places,sites)=>{
    const legacy=LEGACY[x.location]||['other','room'];
    const requestedPlace=x.placeId==='daily'?'pantry':x.placeId;
    const placeId=places.some(p=>p.id===requestedPlace)?requestedPlace:(places.some(p=>p.id===legacy[0])?legacy[0]:places[0].id);
    const storage=['chilled','frozen','room'].includes(x.storage)?x.storage:legacy[1];
    const siteId=sites.some(s=>s.id===x.siteId)?x.siteId:(sites.some(s=>s.id==='home')?'home':sites[0].id);
    return {...x,siteId,placeId,storage,lastCheckedAt:x.lastCheckedAt||'',photo:x.photo||''};
  };
  const normalize=p=>{const sites=normalizeSites(p.sites),places=normalizePlaces(p.places);if(!sites.some(s=>s.id==='home'))sites.unshift(...structuredClone(BASE_SITES));return {schema:4,demo:!!p.demo,sites,places,items:p.items.map(x=>convertItem(x,places,sites)),notes:Array.isArray(p.notes)?p.notes.slice(0,1000).filter(n=>n&&typeof n.id==='string'&&typeof n.text==='string').map(n=>({id:n.id,text:n.text.slice(0,3000),itemId:typeof n.itemId==='string'?n.itemId:'',createdAt:n.createdAt||today()})):[]};};
  let storedRaw=null;
  const restore=()=>{
    try{
      const raw=localStorage.getItem(KEY);storedRaw=raw;
      if(raw){const p=JSON.parse(raw);if(p&&Array.isArray(p.items)){
        if((p.schema||1)<2&&!localStorage.getItem(KEY+'.pre-v2'))localStorage.setItem(KEY+'.pre-v2',raw);
        return normalize(p);
      }throw Error('Invalid inventory');}
    }catch(e){console.warn('Storeroom local cache restore:',e);}
    return demo();
  };
  let state=restore(),active='all',typeFilter='all',query='',order='manual',tooltip=null,toastTimer=null,dragId=null;
  let activeSite='home';try{activeSite=localStorage.getItem('umi-storeroom-site')||'home';}catch(e){}
  if(!state.sites.some(s=>s.id===activeSite))activeSite=state.sites[0].id;
  let serverRevision=0,serverReady=false,writing=false;
  if(!Array.isArray(state.notes))state.notes=[];
  const site=id=>state.sites.find(s=>s.id===id)||state.sites[0];
  const place=id=>state.places.find(p=>p.id===id)||state.places[0];
  const placeText=x=>place(x.placeId)?.name||'其他位置';
  const locationText=x=>`${site(x.siteId)?.name||'未知地点'} · ${placeText(x)}`;
  const niceNum=n=>Number.isInteger(Number(n))?String(Number(n)):String(Number(n).toFixed(2));
  const cacheLocal=next=>{
    try{
      const raw=JSON.stringify(next);
      localStorage.setItem(KEY,raw);
      storedRaw=raw;
    }catch(e){console.warn('Storeroom local cache write:',e);}
  };
  const applyServer=result=>{
    if(!result?.exists||!result.state)return false;
    state=normalize(result.state);
    if(!Array.isArray(state.notes))state.notes=[];
    serverRevision=Number(result.revision)||0;
    serverReady=true;
    cacheLocal(state);
    if(active!=='all'&&!state.places.some(p=>p.id===active))active='all';
    if(!state.sites.some(s=>s.id===activeSite))activeSite=state.sites[0].id;
    render();
    return true;
  };
  const storageConflict=()=>{
    const message='另一个窗口或设备已更新储藏间。当前填写内容仍保留，请核对后重试。';
    const node=$('overlay').querySelector('.sheet');
    if(node&&!node.querySelector('[data-storage-conflict]')){
      const warning=document.createElement('p');
      warning.className='demo-note';warning.dataset.storageConflict='';warning.setAttribute('role','alert');
      warning.textContent=message;node.querySelector('.sheet-head').after(warning);
      warning.scrollIntoView({block:'nearest'});
    }
    toast(message);
  };
  const fetchServer=async()=>{
    const res=await fetch(STATE_API,{cache:'no-store',headers:{Accept:'application/json'}});
    const result=await res.json();
    if(!res.ok||!result.ok)throw Error(result.error||'服务器库存暂时无法读取');
    return result;
  };
  const syncStorage=async()=>{
    if(writing||!$('overlay').hidden)return;
    try{
      const result=await fetchServer();
      if(result.exists&&Number(result.revision)!==serverRevision)applyServer(result);
      else if(!result.exists){serverRevision=0;serverReady=true;}
    }catch(e){serverReady=false;console.warn('Storeroom server sync:',e);}
  };
  const bootstrap=async()=>{
    try{
      const result=await fetchServer();
      if(result.exists){applyServer(result);return;}
      serverRevision=0;serverReady=true;
      if(state.demo)return;
      const res=await fetch(STATE_API,{method:'PUT',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({state,expected_revision:0,seed:true})});
      const seeded=await res.json();
      if(!res.ok||!seeded.ok)throw Error(seeded.error||'本地库存迁移失败');
      applyServer(seeded);
      toast('储藏间已同步到服务器');
    }catch(e){
      serverReady=false;
      console.warn('Storeroom bootstrap:',e);
      toast('服务器库存暂时无法读取；当前只显示本地缓存');
    }
  };
  const mutate=async change=>{
    if(writing)return false;
    if(!serverReady){toast('服务器库存暂时不可用，当前修改没有保存');return false;}
    const node=$('overlay').querySelector('.sheet');
    const draft=structuredClone(state),updated=change(draft)||draft;
    updated.schema=4;
    writing=true;
    const commit=async()=>{
      if(node&&!node.isConnected)return false;
      const res=await fetch(STATE_API,{method:'PUT',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({state:updated,expected_revision:serverRevision})});
      const result=await res.json();
      if(res.status===409){
        if(result.exists)applyServer(result);
        storageConflict();
        return false;
      }
      if(!res.ok||!result.ok)throw Error(result.error||'服务器保存失败');
      applyServer(result);
      return true;
    };
    try{
      return navigator.locks?await navigator.locks.request(KEY+':write',commit):await commit();
    }catch(e){toast(e.message||'服务器保存失败，请重试');return false;}
    finally{writing=false;if($('overlay').hidden)syncStorage();}
  };
  addEventListener('storage',e=>{if(e.key===KEY||e.key===null)syncStorage();});
  addEventListener('pageshow',syncStorage);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncStorage();});
  const selectedView=()=>['box','notes','attention'].includes(location.hash.slice(1))?location.hash.slice(1):'hub';
  const showView=()=>{
    const view=selectedView();
    $('storeHub').hidden=view!=='hub';
    $('boxView').hidden=view!=='box';
    $('notesView').hidden=view!=='notes';
    $('attentionView').hidden=view!=='attention';
    document.body.dataset.storeroomView=view;
  };
  const goTo=v=>{const next=v==='hub'?'':v;if(location.hash.slice(1)!==next){location.hash=next;showView();}else showView();window.scrollTo({top:0,behavior:'instant'});};
  const itemById=id=>state.items.find(x=>x.id===id);
  const due=x=>{
    const values=[diff(x.expiresAt),x.type==='food'?diff(x.useBy):null].filter(v=>v!==null);
    if(!values.length)return null;
    const days=Math.min(...values);
    const threshold=x.type==='medicine'?30:x.storage==='frozen'?7:2;
    return {days,kind:days<=0?'error':days<=threshold?'warning':'normal',text:days<0?`已过期 ${Math.abs(days)} 天`:days===0?'今天到期':`${days} 天后到期`};
  };
  const low=x=>Number(x.minQty)>0&&Number(x.quantity)<=Number(x.minQty);
  const check=x=>{
    const p=place(x.placeId),d=diff(x.lastCheckedAt);
    return p.mode==='stock'&&p.checkDays>0&&d!==null&&d<=-p.checkDays?`${Math.abs(d)} 天未盘点，确认一下`:null;
  };
  const alerts=()=>state.items.filter(x=>x.siteId===activeSite).flatMap(x=>{
    let out=[],d=due(x);if(d&&d.kind!=='normal')out.push({item:x,kind:d.kind,group:d.days<0?'expired':'soon',text:d.text});
    if(low(x))out.push({item:x,kind:'warning',group:'low',text:Number(x.quantity)===0?'已经用完':`剩 ${niceNum(x.quantity)} ${x.unit||'件'}`});
    const checkText=check(x);if(checkText)out.push({item:x,kind:'warning',group:'check',text:checkText});
    return out;
  });
  const shown=()=>{
    let list=state.items.filter(x=>x.siteId===activeSite&&(active==='all'||x.placeId===active)&&(typeFilter==='all'||x.type===typeFilter)&&(!query||[x.name,locationText(x),x.spec,x.notes].some(v=>String(v||'').toLowerCase().includes(query))));
    if(order==='due')list=list.slice().sort((a,b)=>(due(a)?.days??1e9)-(due(b)?.days??1e9));
    if(order==='type')list=list.slice().sort((a,b)=>a.type.localeCompare(b.type));
    return list;
  };
  const photoURL=x=>x.photo&&/^[0-9a-f]{32}\.jpg$/.test(x.photo)?PHOTO_API+'/'+x.photo:'';
  function iconMarkup(x){
    const fallback=`<span class="item-glyph">${icon(iconFor(x))}<span class="item-name">${esc(x.name||'物品')}</span></span>`;
    const photo=photoURL(x);
    if(photo)return `<span class="item-photo-stack"><img class="item-photo" loading="lazy" src="${photo}" alt="" onerror="this.hidden=true;this.nextElementSibling.hidden=false;this.parentElement.querySelector('.item-photo-name').hidden=true"><span class="item-fallback" hidden>${fallback}</span><span class="item-name item-photo-name">${esc(x.name||'物品')}</span></span>`;
    return `<span class="item-fallback">${fallback}</span>`;
  }
  function textRowMarkup(x){return `<span class="item-row-copy"><span class="item-row-name">${esc(x.name||'物品')}</span><span class="item-row-meta">${esc(locationText(x))}</span></span>`;}
  function toast(msg){const n=$('toast');n.textContent=msg;n.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.classList.remove('visible'),2700);}
  function render(){
    const list=shown(),siteItems=state.items.filter(x=>x.siteId===activeSite),total=siteItems.length,warnings=alerts();
    const groupedWarnings=new Map();
    warnings.forEach(w=>{
      if(!groupedWarnings.has(w.item.id))groupedWarnings.set(w.item.id,{item:w.item,kind:w.kind,messages:[]});
      const group=groupedWarnings.get(w.item.id);
      if(w.kind==='error')group.kind='error';
      group.messages.push(w.text);
    });
    const attentionEntries=[...groupedWarnings.values()];
    $('boxDoorCount').textContent=total;
    $('noteDoorCount').textContent=state.notes.length;
    $('alertDoorCount').textContent=attentionEntries.length||'';
    renderHub(attentionEntries);
    $('sites').innerHTML=state.sites.map(s=>`<button class="site-tab" type="button" data-site="${esc(s.id)}" aria-current="${activeSite===s.id}">${esc(s.name)} <small>${state.items.filter(i=>i.siteId===s.id).length}</small></button>`).join('');
    $('sites').querySelectorAll('button').forEach(b=>b.onclick=()=>{activeSite=b.dataset.site;active='all';try{localStorage.setItem('umi-storeroom-site',activeSite);}catch(e){}render();});
    $('places').innerHTML=[{id:'all',name:'全部'},...state.places].map(p=>`<button class="place-tab" type="button" data-place="${esc(p.id)}" aria-current="${active===p.id}">${esc(p.name)} <small>${p.id==='all'?total:siteItems.filter(i=>i.placeId===p.id).length}</small></button>`).join('');
    $('places').querySelectorAll('button').forEach(b=>b.onclick=()=>{active=b.dataset.place;render();});
    $('types').innerHTML=TYPES.map(([id,label])=>`<button type="button" class="type-chip" data-type="${id}" aria-pressed="${typeFilter===id}">${label}</button>`).join('');
    $('types').querySelectorAll('button').forEach(b=>b.onclick=()=>{typeFilter=b.dataset.type;render();});
    document.querySelectorAll('.view-switch button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===viewMode)));
    $('chestTitle').textContent=`${active==='all'?'全部':place(active).name} · ${list.length} 件`+(state.demo?' · 演示':'');
    const grid=$('grid');grid.replaceChildren();grid.dataset.mode=viewMode;
    const appendItem=x=>{
      const el=document.createElement('button');
      el.className='slot filled';
      const d=due(x);if(d&&d.kind!=='normal')el.classList.add('urgent');else if(low(x)||check(x))el.classList.add('low');
      el.type='button';el.setAttribute('aria-label',`${x.name}，${niceNum(x.quantity)} ${x.unit||'件'}，${locationText(x)}`);
      el.innerHTML=(viewMode==='text'?textRowMarkup(x):iconMarkup(x))+`<span class="qty">${niceNum(x.quantity)}${viewMode==='text'?' '+esc(x.unit||'件'):''}</span>`;
      el.onclick=()=>details(x.id);
      el.onmouseenter=e=>showTip(x,e);el.onmousemove=moveTip;el.onmouseleave=hideTip;
      el.draggable=active==='all'&&typeFilter==='all'&&!query&&order==='manual';
      el.ondragstart=e=>{dragId=x.id;e.dataTransfer.setData('text/plain',dragId);hideTip();};
      el.ondragover=e=>{if(dragId)e.preventDefault();};
      el.ondrop=async e=>{e.preventDefault();if(dragId&&dragId!==x.id){const a=state.items.findIndex(y=>y.id===dragId),b=state.items.findIndex(y=>y.id===x.id);if(a>=0&&b>=0)mutate(draft=>{[draft.items[a],draft.items[b]]=[draft.items[b],draft.items[a]];});}dragId=null;};
      el.ondragend=()=>dragId=null;
      grid.appendChild(el);
    };
    if(viewMode==='text'){
      list.forEach(appendItem);
      if(!list.length){const empty=document.createElement('p');empty.className='inventory-empty';empty.textContent='这一栏还没有物品。';grid.appendChild(empty);}
    }else{
      const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length||8;
      const cap=Math.max(cols*2,Math.ceil((list.length+1)/cols)*cols);
      for(let i=0;i<cap;i++){
        const x=list[i];
        if(x){appendItem(x);continue;}
        const empty=document.createElement('div');empty.className='slot';empty.setAttribute('aria-hidden','true');grid.appendChild(empty);
      }
    }
    renderAttention(warnings);
    renderNotes();showView();hideTip();
  }
  function showTip(x,e){if(matchMedia('(hover:none)').matches)return;hideTip();tooltip=document.createElement('div');tooltip.className='tooltip';tooltip.innerHTML=`<strong>${esc(x.name)} · ${niceNum(x.quantity)} ${esc(x.unit||'件')}</strong><p>${esc(locationText(x))} · ${TYPES.find(t=>t[0]===x.type)?.[1]||'其他'}</p><div class="detail">${esc(due(x)?.text||check(x)||'点击查看详情')}</div>`;document.body.appendChild(tooltip);moveTip(e);}
  function moveTip(e){if(!tooltip)return;let r=tooltip.getBoundingClientRect();tooltip.style.left=Math.max(12,Math.min(innerWidth-r.width-12,e.clientX+15))+'px';tooltip.style.top=Math.max(12,Math.min(innerHeight-r.height-12,e.clientY+15))+'px';}
  function hideTip(){tooltip?.remove();tooltip=null;}
  function sheet(html,init){
    const box=$('overlay');box.querySelector('.sheet')?.dispatchEvent(new Event('storeroom:close'));box.hidden=false;box.innerHTML=`<section class="sheet cattea-tool-modal" role="dialog" aria-modal="true" aria-label="储藏间操作">${html}</section>`;
    box.onclick=e=>{if(e.target===box)closeSheet();};
    box.querySelectorAll('[data-close]').forEach(b=>b.onclick=closeSheet);
    document.addEventListener('keydown',escapeSheet);
    init?.(box.querySelector('.sheet'));box.querySelector('button,input,select')?.focus();
  }
  function escapeSheet(e){if(e.key==='Escape')closeSheet();}
  function closeSheet(){const o=$('overlay');o.querySelector('.sheet')?.dispatchEvent(new Event('storeroom:close'));o.hidden=true;o.innerHTML='';document.removeEventListener('keydown',escapeSheet);syncStorage();}
  const header=(title,kicker='INVENTORY')=>`<div class="sheet-head"><div><p class="kicker">${kicker}</p><h3>${esc(title)}</h3></div><button class="close" data-close aria-label="关闭">×</button></div>`;
  const property=(k,v)=>`<div class="property"><label>${esc(k)}</label><b>${esc(v)}</b></div>`;
  function details(id){
    const x=itemById(id);if(!x)return;
    const fields=[['类别',TYPES.find(t=>t[0]===x.type)?.[1]||'其他'],['地点',site(x.siteId).name],['储存位置',placeText(x)],...(x.storage==='frozen'?[['保存条件','冷冻']]:x.storage==='chilled'?[['保存条件','冷藏']]:[]),['数量',`${niceNum(x.quantity)} ${x.unit||'件'}`],...(x.spec?[['规格',x.spec]]:[]),...(x.useBy?[['建议食用',x.useBy]]:[]),...(x.expiresAt?[['包装有效期',x.expiresAt]]:[]),...(x.lastCheckedAt?[['上次盘点',x.lastCheckedAt]]:[]),...(x.notes?[['备注',x.notes]]:[])];
    sheet(header(x.name,'ITEM DETAILS')+`<p class="muted">${esc(due(x)?.text||check(x)||'保存中')}</p><div class="item-big">${iconMarkup(x,'icon')}</div>${photoURL(x)?'<button type="button" id="viewPhoto" class="plain-action storeroom-photo-open">查看大图</button>':''}`+fields.map(f=>property(...f)).join('')+`<div class="actions"><button id="takeOne">取出 1</button><button id="restockOne" class="secondary">补入 1</button><button id="editItem" class="secondary">编辑</button>${place(x.placeId).mode==='stock'?'<button class="secondary" id="checkedNow">确认盘点</button>':''}<button id="removeItem" class="secondary danger">移除记录</button></div>`,node=>{
      const viewPhoto=node.querySelector('#viewPhoto');
      if(viewPhoto)viewPhoto.onclick=()=>showPhoto(x);
      node.querySelector('#takeOne').disabled=Number(x.quantity)<=0;
      node.querySelector('#takeOne').onclick=async()=>{if(!await mutate(draft=>{const item=draft.items.find(y=>y.id===id);item.quantity=Math.max(0,Number(item.quantity)-1);}))return;closeSheet();toast('已取出');};
      node.querySelector('#restockOne').onclick=async()=>{if(!await mutate(draft=>{const item=draft.items.find(y=>y.id===id);item.quantity=Number(item.quantity)+1;}))return;closeSheet();toast('已补入');};
      node.querySelector('#editItem').onclick=()=>{closeSheet();editor(id);};
      if(node.querySelector('#checkedNow'))node.querySelector('#checkedNow').onclick=async()=>{if(!await mutate(draft=>{draft.items.find(y=>y.id===id).lastCheckedAt=today();}))return;closeSheet();toast('已记下本次盘点');};
      let armed=false;node.querySelector('#removeItem').onclick=async e=>{if(!armed){armed=true;e.target.textContent='再次点击确认移除';return;}if(!await mutate(draft=>{draft.items=draft.items.filter(y=>y.id!==id);}))return;closeSheet();};
    });
  }
  function showPhoto(x){
    const url=photoURL(x);
    if(!url)return;
    sheet(header(x.name,'ITEM PHOTO')+`<div class="storeroom-photo-view" tabindex="0" aria-label="物品照片">
      <span role="status">正在打开照片…</span>
      <img hidden alt="${esc(x.name)}的照片">
    </div><div class="actions">
      <button type="button" id="zoomPhoto" class="secondary" aria-pressed="false" disabled>放大看</button>
      <button type="button" id="photoBack" class="secondary">返回物品</button>
    </div>`,node=>{
      const view=node.querySelector('.storeroom-photo-view'),image=view.querySelector('img');
      const status=view.querySelector('[role=status]'),zoom=node.querySelector('#zoomPhoto');
      image.onload=()=>{status.hidden=true;image.hidden=false;zoom.disabled=image.naturalWidth<=view.clientWidth&&image.naturalHeight<=view.clientHeight;};
      image.onerror=()=>{status.textContent='照片暂时无法打开';};
      image.src=url+'/original';
      zoom.onclick=()=>{
        const enlarged=view.classList.toggle('is-zoomed');
        zoom.setAttribute('aria-pressed',String(enlarged));
        zoom.textContent=enlarged?'适合屏幕':'放大看';
        if(!enlarged)view.scrollTo(0,0);
      };
      node.querySelector('#photoBack').onclick=()=>details(x.id);
    });
  }
  function editor(id){
    const defaultPlace=active==='all'?(state.places.find(p=>p.id==='fridge')||state.places[0]).id:active;
    const original=id?itemById(id):null,x=original?{...original}:{id:uid(),name:'',quantity:1,unit:'件',type:typeFilter==='all'?'food':typeFilter,siteId:activeSite,placeId:defaultPlace,storage:defaultPlace==='fridge'?'chilled':'room',useBy:'',expiresAt:'',minQty:0,emoji:'',photo:'',spec:'',notes:'',lastCheckedAt:''};
    const html=header(original?'编辑物品':'添加物品',original?'EDIT ITEM':'ADD ITEM')+`<form id="itemForm">
      <div class="field full photo-picker"><label>拍一下，自动填写</label><div class="photo-preview" id="photoPreview">${photoURL(x)?`<img src="${photoURL(x)}" alt="已上传的物品照片">`:'<span class="photo-empty">暂无照片</span>'}</div>
        <div class="photo-controls"><button id="choosePhoto" type="button" class="plain-action">选照片识别</button><button id="shootPhoto" type="button" class="plain-action">拍照识别</button><button id="dropPhoto" type="button" class="plain-action">只用图标</button></div>
        <input id="photoFile" type="file" accept="image/jpeg,image/png,image/webp" hidden>
        <input id="cameraFile" type="file" accept="image/*" capture="environment" hidden>
        <small id="recognizeStatus" role="status" aria-live="polite">拍包装正面，名称和规格会自动填写；保存前可以修改。</small></div>
      <div class="field full"><label for="name">物品名称</label><input id="name" required maxlength="80" value="${esc(x.name)}" placeholder="比如牛奶、药片、罐头"></div>
      <div class="field"><label for="siteId">地点</label><select id="siteId" required>${opt(state.sites.map(s=>[s.id,s.name]),x.siteId)}</select></div>
      <div class="field"><label for="placeId">储存位置</label><select id="placeId" required>${opt(state.places.map(p=>[p.id,p.name]),x.placeId)}</select></div>
      <div class="field"><label for="type">类别（用于筛选）</label><select id="type">${opt(TYPES.filter(t=>t[0]!=='all'),x.type)}</select></div>
      <div class="field" id="storageField"><label for="storage">保存条件（选填）</label><select id="storage">${opt([['room','常温 / 普通'],['chilled','冷藏'],['frozen','冷冻']],x.storage||'room')}</select></div>
      <div class="field"><label for="quantity">数量</label><input id="quantity" type="number" required min="0" max="99999" step="0.5" value="${esc(x.quantity)}"></div>
      <div class="field"><label for="unit">单位</label><input id="unit" required maxlength="12" value="${esc(x.unit||'件')}"></div>
      <div class="field full"><label for="spec">规格 / 包装（选填）</label><input id="spec" maxlength="120" value="${esc(x.spec||'')}"></div>
      <div class="field"><label for="expiresAt">包装有效期（选填）</label><input id="expiresAt" type="date" value="${esc(x.expiresAt||'')}"></div>
      <div class="field" id="useByField"><label for="useBy">建议吃完日期（选填）</label><input id="useBy" type="date" value="${esc(x.useBy||'')}"></div>
      <div class="field"><label for="minQty">低库存提醒（0 关闭）</label><input id="minQty" type="number" min="0" step=".5" value="${esc(x.minQty||0)}"></div>
      <div class="field full icon-pick"><label>图标</label><div class="icon-pick-row"><span class="icon-pick-now" id="iconNow"></span><button type="button" id="iconOpen" class="plain-action">换一个</button></div>
        <div class="icon-grid" id="iconGrid" hidden><button type="button" class="icon-auto" data-pick="">自动</button>${PICK_ORDER.map(id=>`<button type="button" data-pick="${id}" aria-label="${id}">${icon(id)}</button>`).join('')}</div></div>
      <div class="field full"><label for="notes">备注（选填）</label><textarea id="notes" maxlength="1000">${esc(x.notes||'')}</textarea></div>
      ${!original&&state.demo?'<p class="demo-note field full">首次添加真实物品会清除演示物品。</p>':''}
      <div class="actions"><button type="submit" id="submitItem">${original?'保存修改':'放进储藏间'}</button><button type="button" class="secondary" data-close>取消</button></div></form>`;
    sheet(html,node=>{
      let pending=null,uploadKey=null,photo=x.photo||'',previewUrl='';
      const $f=id=>node.querySelector('#'+id);
      const refreshPhoto=()=>{
        if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}
        if(pending)previewUrl=URL.createObjectURL(pending);
        const url=previewUrl||(photo&&/^[0-9a-f]{32}\.jpg$/.test(photo)?PHOTO_API+'/'+photo:'');
        $f('photoPreview').innerHTML=url?`<img src="${url}" alt="物品照片预览">`:'<span class="photo-empty">暂无照片</span>';
      };
      $f('choosePhoto').onclick=()=>$f('photoFile').click();
      $f('shootPhoto').onclick=()=>$f('cameraFile').click();
      let scanId=0,scanController=null,uploadController=null;
      const scanFields=['name','type','quantity','unit','spec','storage','expiresAt','notes'];
      const cancelScan=()=>{scanId++;scanController?.abort();scanController=null;$f('submitItem').disabled=false;};
      const cleanup=()=>{cancelScan();uploadController?.abort();if(previewUrl)URL.revokeObjectURL(previewUrl);};
      node.addEventListener('storeroom:close',cleanup,{once:true});
      const recognizePhoto=async f=>{
        cancelScan();
        const current=scanId,before=Object.fromEntries(scanFields.map(k=>[k,$f(k).value]));
        scanController=new AbortController();
        const controller=scanController,timeout=setTimeout(()=>controller.abort(),50000);
        $f('submitItem').disabled=true;
        $f('recognizeStatus').textContent='正在看包装…';
        const data=new FormData();data.append('photo',f);data.append('draft_only','1');
        try{
          const res=await fetch('/tools/storeroom/api/recognize',{method:'POST',body:data,signal:scanController.signal});
          const result=await res.json();
          if(current!==scanId||!node.isConnected)return;
          if(!res.ok||!result.ok)throw Error(result.error||'照片识别失败');
          let filled=0;
          for(const k of scanFields){
            const value=result.draft?.[k];
            if(value===undefined||value===null||$f(k).value!==before[k])continue;
            if(original&&before[k]!==''&&before[k]!==undefined)continue;
            $f(k).value=String(value);filled++;
          }
          changeType();
          $f('recognizeStatus').textContent=result.warning||(filled?'已填好可识别的信息，确认后保存。':'照片已保留，没看清的部分可以补拍或填写。');
        }catch(err){
          if(current===scanId&&node.isConnected)$f('recognizeStatus').textContent=err.name==='AbortError'?'识别超时，照片仍可保存；也可以重新拍照。':err.message;
        }finally{
          clearTimeout(timeout);
          if(current===scanId&&node.isConnected){scanController=null;$f('submitItem').disabled=false;}
        }
      };
      for(const name of ['photoFile','cameraFile'])$f(name).onchange=e=>{
        const f=e.target.files?.[0];e.target.value='';if(!f)return;
        if(f.size>8*1024*1024){toast('照片超过 8 MB，换一张或缩小后再传');return;}
        pending=f;uploadKey=null;refreshPhoto();recognizePhoto(f);
      };
      $f('dropPhoto').onclick=()=>{cancelScan();pending=null;uploadKey=null;photo='';refreshPhoto();$f('recognizeStatus').textContent='可以直接填写后保存。';};
      let chosenIcon=ICON_IDS.includes(x.icon)?x.icon:'';
      const drawIcon=()=>{const id=chosenIcon||iconFor({name:$f('name').value,type:$f('type').value});$f('iconNow').innerHTML=icon(id)+`<small>${chosenIcon?'':'自动'}</small>`;
        $f('iconGrid').querySelectorAll('[data-pick]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pick===chosenIcon)));};
      $f('iconOpen').onclick=()=>{$f('iconGrid').hidden=!$f('iconGrid').hidden;$f('iconOpen').textContent=$f('iconGrid').hidden?'换一个':'收起';};
      $f('iconGrid').querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{chosenIcon=b.dataset.pick;drawIcon();});
      $f('name').addEventListener('input',drawIcon);
      const changeType=()=>{$f('useByField').hidden=$f('type').value!=='food';drawIcon();};
      changeType();$f('type').onchange=changeType;
      const changePlace=()=>{if(!original)$f('storage').value=$f('placeId').value==='fridge'?'chilled':'room';};
      $f('placeId').onchange=changePlace;
      $f('itemForm').onsubmit=async e=>{
        e.preventDefault();
        if($f('submitItem').disabled||!$f('itemForm').reportValidity())return;
        const v=id=>$f(id).value;
        if(!v('name').trim()){toast('请填写物品名称');return;}
        if(!serverReady){toast('服务器库存暂时不可用，当前修改没有保存');return;}
        const btn=$f('submitItem'),photoControls=['choosePhoto','shootPhoto','dropPhoto','photoFile','cameraFile'].map($f);
        photoControls.forEach(control=>control.disabled=true);
        btn.disabled=true;btn.textContent=pending?'正在整理照片…':'保存中…';
        try{
          let uploaded=photo;
          if(pending){
            if(!uploadKey){
              uploadKey=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
            }
            const data=new FormData();data.append('photo',pending);data.append('upload_key',uploadKey);
            const controller=new AbortController();uploadController=controller;
            const timeout=setTimeout(()=>controller.abort(),60000);
            let res,result;
            try{
              res=await fetch(PHOTO_API,{method:'POST',body:data,signal:controller.signal});
              result=await res.json();
            }finally{clearTimeout(timeout);if(uploadController===controller)uploadController=null;}
            if(!res.ok||!result.ok)throw Error(result.error||'照片上传失败');
            if(!node.isConnected)return;
            uploaded=photo=result.photo;pending=null;uploadKey=null;refreshPhoto();
          }
          if(!node.isConnected||!$f('itemForm').reportValidity())return;
          const obj={...x,name:v('name').trim(),siteId:v('siteId'),placeId:v('placeId'),type:v('type'),storage:v('storage'),quantity:Number(v('quantity')),unit:v('unit').trim(),spec:v('spec').trim(),expiresAt:v('expiresAt'),useBy:v('type')==='food'?v('useBy'):'',minQty:Number(v('minQty'))||0,icon:chosenIcon,photo:uploaded,notes:v('notes').trim()};
          if(!original&&place(obj.placeId).mode==='stock'&&!obj.lastCheckedAt)obj.lastCheckedAt=today();
          if(!obj.name||!Number.isFinite(obj.quantity)||!Number.isFinite(obj.minQty)||obj.quantity<0||obj.minQty<0)throw Error('请检查物品名称与数量');
          if(!await mutate(draft=>{if(original){const idx=draft.items.findIndex(y=>y.id===id);if(idx>=0)draft.items[idx]=obj;}else{if(draft.demo){draft.items=[];draft.demo=false;}draft.items.push(obj);}}))return;
          if(previewUrl)URL.revokeObjectURL(previewUrl);
          closeSheet();toast(original?'修改已保存':'放进储藏间啦');
        }catch(err){if(node.isConnected)toast(err.name==='AbortError'?'照片上传超时，填写内容和照片仍保留，可以重试。':err.message||'保存失败');}
        finally{
          btn.disabled=false;btn.textContent=original?'保存修改':'放进储藏间';
          photoControls.forEach(control=>control.disabled=false);
        }
      };
    });
  }
  // hub: what needs you first, then every place with a peek at what's inside, then the latest notes
  function renderHub(entries){
    $('hubAlertBlock').hidden=!entries.length;
    $('hubAlerts').innerHTML=entries.slice(0,3).map(a=>`<button type="button" class="hub-alert ${a.kind}" data-item="${esc(a.item.id)}">${icon(iconFor(a.item))}<span>${esc(a.item.name)}</span><small>${esc(a.messages[0])}</small></button>`).join('')+(entries.length>3?`<button type="button" class="hub-more" data-view-go="attention">还有 ${entries.length-3} 件</button>`:'');
    $('hubPlaces').innerHTML=state.places.map(p=>{
      const inside=state.items.filter(i=>i.siteId===activeSite&&i.placeId===p.id);
      return `<button type="button" class="hub-place" data-place-go="${esc(p.id)}"><span class="hub-place-name">${esc(p.name)}</span><span class="hub-place-count">${inside.length||''}</span><span class="hub-place-peek">${inside.length?inside.slice(0,4).map(i=>icon(iconFor(i))).join(''):'<em>空着</em>'}</span></button>`;
    }).join('');
    const latest=state.notes.slice(-3).reverse();
    $('hubNotes').innerHTML=latest.map(n=>`<button type="button" class="hub-note" data-note="${esc(n.id)}">${esc(n.text)}</button>`).join('')+'<button type="button" class="hub-note hub-note-new" data-note-new>＋ 写一张</button>';
    $('hubAlerts').querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>details(b.dataset.item));
    $('storeHub').querySelectorAll('[data-view-go]').forEach(b=>b.onclick=()=>goTo(b.dataset.viewGo));
    $('hubPlaces').querySelectorAll('[data-place-go]').forEach(b=>b.onclick=()=>{active=b.dataset.placeGo;typeFilter='all';goTo('box');render();});
    $('hubNotes').querySelectorAll('[data-note]').forEach(b=>b.onclick=()=>editNote(b.dataset.note));
    $('hubNotes').querySelector('[data-note-new]').onclick=()=>editNote();
  }
  // reminders, grouped by what to do about them
  const GROUPS=[['expired','已过期'],['soon','快到期'],['low','快用完'],['check','该盘点了']];
  function renderAttention(warnings){
    const box=$('attention');
    if(!warnings.length){box.innerHTML='<p class="store-quiet">都还好，没有要处理的东西。</p>';return;}
    box.innerHTML=GROUPS.map(([g,label])=>{
      const rows=warnings.filter(w=>w.group===g);
      if(!rows.length)return '';
      return `<section class="remind-group ${g}"><h3>${label}<small>${rows.length}</small></h3>${rows.map(w=>`<button type="button" class="remind-row" data-item="${esc(w.item.id)}">${icon(iconFor(w.item))}<span class="remind-name">${esc(w.item.name)}<small>${esc(locationText(w.item))}</small></span><span class="remind-state">${esc(w.text)}</span></button>`).join('')}</section>`;
    }).join('');
    box.querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>details(b.dataset.item));
  }
  // notes: slips of smoked vellum pinned to the wall; tap one to edit it
  function renderNotes(){
    const wall=$('noteWall');
    if(!state.notes.length){wall.innerHTML='<p class="store-quiet">还没有便签。</p>';return;}
    wall.innerHTML=state.notes.slice().reverse().map((n,i)=>{
      const linked=itemById(n.itemId);
      return `<button type="button" class="slip" data-note="${esc(n.id)}" style="--tilt:${[-1.2,.8,-.4,1.1,-.9,.5][i%6]}deg"><span class="slip-text">${esc(n.text)}</span><span class="slip-foot">${linked?`<span class="slip-item">${icon(iconFor(linked))}${esc(linked.name)}</span>`:'<span></span>'}<span>${esc(String(n.createdAt||'').slice(5).replace('-','.'))}</span></span></button>`;
    }).join('');
    wall.querySelectorAll('[data-note]').forEach(b=>b.onclick=()=>editNote(b.dataset.note));
  }
  function editNote(id=null,itemId=''){
    const existing=id?state.notes.find(n=>n.id===id):null;
    const note=existing||{id:uid(),text:'',itemId:itemId||'',createdAt:today()};
    const items=state.items.filter(i=>!state.demo||!i.id.startsWith('demo'));
    const html=header(existing?'编辑便签':'写便签','NOTES')+`<form id="noteForm" class="note-form">
      <label class="note-field-label" for="noteText">写下来</label>
      <textarea id="noteText" required maxlength="3000" rows="6" placeholder="想记住什么，就写什么。">${esc(note.text)}</textarea>
      <label class="note-field-label" for="noteItem">关联物品（可选）</label>
      <select id="noteItem"><option value="">不关联物品</option>${items.map(i=>`<option value="${esc(i.id)}" ${note.itemId===i.id?'selected':''}>${esc(i.name)}</option>`).join('')}</select>
      <div class="actions"><button type="submit">保存便签</button><button type="button" class="secondary" data-close>取消</button>${existing?'<button type="button" class="secondary danger" id="noteRemove">移除</button>':''}</div>
    </form>`;
    sheet(html,node=>{
      const form=node.querySelector('#noteForm');
      const rm=node.querySelector('#noteRemove');
      if(rm){let armed=false;rm.onclick=async()=>{if(!armed){armed=true;rm.textContent='再点一次移除';return;}if(!await mutate(draft=>{draft.notes=draft.notes.filter(n=>n.id!==note.id);}))return;closeSheet();toast('便签已移除');};}
      form.onsubmit=async e=>{
        e.preventDefault();const text=node.querySelector('#noteText').value.trim();
        if(!text)return;
        if(!await mutate(draft=>{
          const obj={...note,text,itemId:node.querySelector('#noteItem').value};
          if(existing){const i=draft.notes.findIndex(n=>n.id===note.id);if(i>=0)draft.notes[i]=obj;}
          else draft.notes.push(obj);
        }))return;
        closeSheet();toast('便签已收好');
      };
    });
  }
  function manageSites(){
    sheet(header('管理地点','LOCATIONS')+`<p class="demo-note">地点是一套独立的物理落脚点；柜子、冰箱等储存位置单独管理。</p><div id="siteRows"></div><form id="newSite" class="place-form"><div class="field full"><label for="newSiteName">增加地点</label><input id="newSiteName" placeholder="例如武汉家里、墨尔本短住" maxlength="48" required></div><div class="actions"><button type="submit">添加地点</button></div></form>`,node=>{
      const draw=()=>{
        node.querySelector('#siteRows').innerHTML=state.sites.map(s=>`<div class="place-row" data-id="${esc(s.id)}"><input class="site-name" aria-label="地点名称" maxlength="48" value="${esc(s.name)}"><button type="button" class="plain-action" data-save>保存</button><button type="button" class="plain-action" data-delete ${s.id==='home'||state.items.some(x=>x.siteId===s.id)?'disabled title="默认地点或有物品时不能删除"':''}>移除</button></div>`).join('');
        node.querySelectorAll('.place-row').forEach(row=>{
          const id=row.dataset.id;
          row.querySelector('[data-save]').onclick=async()=>{const name=row.querySelector('.site-name').value.trim();if(!name){toast('地点名称不能为空');return;}if(!await mutate(draft=>{draft.sites.find(x=>x.id===id).name=name;}))return;toast('地点已更新');draw();};
          row.querySelector('[data-delete]').onclick=async()=>{if(id==='home'||state.items.some(x=>x.siteId===id)){toast('请先移走这个地点的物品');return;}if(!await mutate(draft=>{draft.sites=draft.sites.filter(s=>s.id!==id);}))return;if(activeSite===id)activeSite='home';draw();render();};
        });
      };
      draw();
      node.querySelector('#newSite').onsubmit=async e=>{e.preventDefault();if(state.sites.length>=80){toast('地点数量已达到上限');return;}const name=node.querySelector('#newSiteName').value.trim();if(!name)return;if(!await mutate(draft=>{draft.sites.push({id:uid(),name});}))return;node.querySelector('#newSiteName').value='';draw();toast('已添加地点');};
    });
  }
  function managePlaces(){
    sheet(header('管理位置','PLACES')+`<p class="demo-note">只记住东西属于哪个柜子或容器，不必维护具体层数和格子。</p><div id="placeRows"></div><form id="newPlace" class="place-form"><div class="field full"><label for="newName">增加一个实际位置</label><input id="newName" placeholder="例如床底收纳箱" maxlength="32" required></div><div class="field full"><label for="newMode">管理重点</label><select id="newMode">${opt(MODES,'general')}</select></div><div class="actions"><button type="submit">添加位置</button></div></form>`,node=>{
      const draw=()=>{
        node.querySelector('#placeRows').innerHTML=state.places.map(p=>`<div class="place-row" data-id="${esc(p.id)}"><input class="place-name" aria-label="位置名称" maxlength="32" value="${esc(p.name)}"><select class="place-mode" aria-label="管理重点">${opt(MODES,p.mode)}</select><button type="button" class="plain-action" data-save>保存</button><button type="button" class="plain-action" data-delete ${state.items.some(x=>x.placeId===p.id)?'disabled title="有物品时不能删除"':''}>移除</button></div>`).join('');
        node.querySelectorAll('.place-row').forEach(row=>{
          const id=row.dataset.id;
          row.querySelector('[data-save]').onclick=async()=>{
            const name=row.querySelector('.place-name').value.trim();
            if(!name){toast('位置名称不能为空');return;}
            if(!await mutate(draft=>{const p=draft.places.find(x=>x.id===id);p.name=name;p.mode=row.querySelector('.place-mode').value;p.checkDays=p.mode==='stock'?(p.checkDays||60):0;}))return;
            toast('位置已更新');draw();
          };
          row.querySelector('[data-delete]').onclick=async()=>{if(state.places.length<=1||state.items.some(x=>x.placeId===id)){toast('请先移走这个位置的物品');return;}if(!await mutate(draft=>{draft.places=draft.places.filter(p=>p.id!==id);}))return;if(active===id){active='all';render();}draw();};
        });
      };
      draw();
      node.querySelector('#newPlace').onsubmit=async e=>{
        e.preventDefault();if(state.places.length>=40){toast('位置数量已达到上限');return;}
        const name=node.querySelector('#newName').value.trim(),mode=node.querySelector('#newMode').value;
        if(!name)return;
        if(!await mutate(draft=>{draft.places.push({id:uid(),name,mode,checkDays:mode==='stock'?60:0});}))return;node.querySelector('#newName').value='';draw();toast('已添加位置');
      };
    });
  }
  function manage(){
    sheet(header('备份')+`<p class="demo-note">物品清单保存在服务器，并在当前浏览器保留本地缓存；照片和列表缩略图也保存在这台服务器。JSON 备份会保留照片引用，在其他服务器恢复时请重新上传照片。</p><div class="actions"><button id="backup">导出 JSON</button><button id="restore" class="secondary">导入备份</button>${state.demo?'<button id="clearDemo" class="secondary">清除演示</button>':''}<button id="clearAll" class="secondary danger">清空储藏间</button></div><input id="backupFile" type="file" accept=".json,application/json" hidden>`,node=>{
      node.querySelector('#backup').onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='umi-storeroom-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);};
      node.querySelector('#restore').onclick=()=>node.querySelector('#backupFile').click();
      node.querySelector('#backupFile').onchange=async e=>{
        try{const p=JSON.parse(await e.target.files[0].text());if(!Array.isArray(p.items)||p.items.length>10000||p.items.some(x=>!x.id||!x.name||!TYPES.some(t=>t[0]===x.type)))throw Error();
          if(!confirm(`用备份替换当前 ${state.items.length} 件记录？建议先导出当前备份。`))return;
          if(!await mutate(()=>normalize({...p,demo:false})))return;active='all';typeFilter='all';render();closeSheet();toast('备份已恢复');
        }catch(err){toast('备份文件格式无法识别');}
      };
      if(node.querySelector('#clearDemo'))node.querySelector('#clearDemo').onclick=async()=>{if(await mutate(draft=>({...draft,demo:false,items:[]})))closeSheet();};
      let armed=false;node.querySelector('#clearAll').onclick=async e=>{if(!armed){armed=true;e.target.textContent='再次点击确认清空';return;}if(await mutate(draft=>({...draft,demo:false,items:[],notes:[]})))closeSheet();};
    });
  }
  function importFridge(){
    let old;try{old=JSON.parse(localStorage.getItem('fridge.web.v1')||'null');}catch(e){}
    if(!old||!Array.isArray(old.items)){toast('这个浏览器没有找到原冰箱数据');return;}
    const incoming=old.items.filter(x=>!state.items.some(y=>y.importId==='fridge:'+x.id));
    sheet(header('从旧冰箱导入')+`<p class="demo-note">发现 ${old.items.length} 件旧物品，${incoming.length} 件尚未导入。只复制记录，不修改原冰箱。</p><div class="actions"><button id="importNow" ${incoming.length?'':'disabled'}>导入 ${incoming.length} 件</button></div>`,node=>{
      node.querySelector('#importNow').onclick=async()=>{if(!await mutate(draft=>{if(draft.demo)draft.items=[];for(const x of incoming){const frozen=String(x.zone||'').startsWith('freezer');draft.items.push({id:uid(),importId:'fridge:'+x.id,name:x.name||'食物',type:'food',siteId:activeSite,placeId:'fridge',storage:frozen?'frozen':'chilled',quantity:Number(x.quantity)||0,unit:x.unit||'件',useBy:fromFridgeDate(x.eatBy),expiresAt:fromFridgeDate(x.expiresAt),asset:x.stickerAsset||'',emoji:'',minQty:0,photo:'',notes:x.notes||''});}draft.demo=false;}))return;closeSheet();toast('原冰箱物品已导入');};
    });
  }
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>goTo(b.dataset.view));
  document.querySelectorAll('[data-home]').forEach(b=>b.onclick=()=>goTo('hub'));
  addEventListener('hashchange',()=>{showView();window.scrollTo(0,0);});
  $('newNoteBtn').onclick=()=>editNote();
  $('addBtn').onclick=()=>editor();
  $('placesBtn').onclick=managePlaces;
  $('sitesBtn').onclick=manageSites;
  $('exportBtn').onclick=manage;
  $('importBtn').onclick=importFridge;
  document.querySelectorAll('.view-switch button').forEach(b=>b.onclick=()=>{viewMode=b.dataset.mode;try{localStorage.setItem('umi-storeroom-view',viewMode);}catch(e){}render();});
  $('searchBtn').onclick=()=>{const row=$('searchRow'),open=row.hidden;row.hidden=!open;$('searchBtn').setAttribute('aria-expanded',String(open));if(open)$('search').focus();else if(query){$('search').value='';query='';render();}};
  document.querySelectorAll('use[data-icon]').forEach(u=>u.setAttribute('href',`${ICON_URL}#i-${u.dataset.icon}`));
  let lastCols=0;addEventListener('resize',()=>{const c=getComputedStyle($('grid')).gridTemplateColumns.split(' ').length;if(c!==lastCols){lastCols=c;render();}});
  $('search').oninput=e=>{query=e.target.value.trim().toLowerCase();render();};
  $('sortBtn').onclick=()=>{order=order==='manual'?'due':order==='due'?'type':'manual';$('sortBtn').textContent='排序 · '+(order==='due'?'到期':order==='type'?'类别':'自定');render();};
  render();bootstrap();
})();