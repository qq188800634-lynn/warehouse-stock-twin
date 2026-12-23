import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const colors={'生铁':0x52cbb7,'废钢':0xd7ab60,'铁屑':0x6aa9dc,'回炉料':0xa88ae5};
const cats=Object.keys(colors), num=(n,d=1)=>Number(n).toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d}), clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const calc=b=>Math.max(0,b.length*b.width*b.height*b.density*b.factor/1000+b.adjustment), capacity=b=>b.length*b.width*b.capacityHeight*b.density*b.factor/1000, ratio=b=>100*calc(b)/capacity(b);
const state=b=>b.height>b.wall+.00001?['超墙高','high']:ratio(b)>=b.high?['高库存','high']:calc(b)<=0?['空库','empty']:ratio(b)<b.low?['低库存','low']:['正常','normal'];
function structure(b){
 const ground=Number.isFinite(b.aboveWall)?b.aboveWall:(b.wall<=2?b.wall:2);
 const pit=Number.isFinite(b.pitDepth)?b.pitDepth:Math.max(0,b.wall-ground);
 return {ground,pit,datum:ground+pit,top:b.height-pit};
}
function normalize(b){const v=structure(b);b.aboveWall=v.ground;b.pitDepth=v.pit;b.wall=v.datum;if(!b.structureStatus)b.structureStatus=v.pit>0?'按测量基准暂定，需现场确认':'按 Excel 实测基准暂定为平地矮墙';return b}
const size=b=>b.rotate?[b.length,b.width]:[b.width,b.length];
const demo=()=>({version:1,title:'模拟料库',source:'随机示范值 · 非真实车间数据',snapshot:'模拟初始值',extras:[],platforms:[{zone:'V',name:'转运区',x:24,z:7,w:5,d:4},{zone:'H',name:'转运区',x:0,z:10,w:5,d:4}],bins:['V','H'].flatMap((zone,k)=>Array.from({length:k?10:12},(_,i)=>({id:zone+'-D'+(i+1).toString().padStart(2,'0'),zone,name:['生铁','废钢','铁屑','回炉料'][i%4]+'示例 '+(i+1),material:'DEMO-'+(i+1),category:cats[i%4],length:4.6,width:4.1,height:[2.2,.25,1.6,3.3,1.9,0,2.6,.9,3.5,1.2,3,1.6][(i+k*2)%12],wall:[2,1.7,3.5][i%3],aboveWall:[2,1.7,2][i%3],pitDepth:[0,0,1.5][i%3],capacityHeight:3.5,density:[3000,1600,1200,1700][i%4],factor:1,adjustment:0,x:(i%6)*4.6,z:Math.floor(i/6)*7.2,rotate:false,low:15,high:90,updated:'模拟初始值',note:''}))),demo:true});
const key='stocktwin-v1'; let cfg=demo();cfg.bins.forEach(normalize);try{const saved=localStorage.getItem(key);if(saved)cfg=validate(JSON.parse(saved))}catch{}
let zone='V',selected=cfg.bins.find(b=>b.zone===zone)?.id,sim=null,spin=false,timer,view='iso',cutaway=false;
function validate(v){if(v?.version!==1||!Array.isArray(v.bins)||!v.bins.length||v.bins.length>250)throw Error('配置格式错误或库位数量超过250');const ids=new Set;for(const b of v.bins){normalize(b);if(typeof b.id!=='string'||ids.has(b.id)||!['V','H'].includes(b.zone)||!cats.includes(b.category))throw Error('库位编号、所属车间或分类不合法');ids.add(b.id);for(const field of ['length','width','height','wall','capacityHeight','density','factor','adjustment','x','z','low','high'])if(!Number.isFinite(b[field]))throw Error(b.id+' 参数无效：'+field);if(b.length<=0||b.width<=0||b.length>100||b.width>100||b.height<0||b.height>20||b.wall<=0||b.wall>20||b.aboveWall<0||b.aboveWall>10||b.pitDepth<0||b.pitDepth>10||b.capacityHeight<=0||b.capacityHeight>20||b.density<=0||b.density>20000||b.factor<=0||b.factor>1||b.low<0||b.high>100||b.low>=b.high||Math.abs(b.x)>1000||Math.abs(b.z)>1000)throw Error(b.id+' 参数超出允许范围');b.rotate=!!b.rotate}v.extras=Array.isArray(v.extras)?v.extras.filter(e=>['V','H'].includes(e.zone)&&Number.isFinite(e.tons)&&e.tons>=0):[];v.platforms=Array.isArray(v.platforms)?v.platforms.filter(e=>['V','H'].includes(e.zone)&&[e.x,e.z,e.w,e.d].every(Number.isFinite)&&e.w>0&&e.d>0):[];return v}
function persist(){try{localStorage.setItem(key,JSON.stringify(cfg));return true}catch{toast('浏览器存储失败，请导出配置保留修改');return false}}
function toast(t){$('toast').textContent=t;$('toast').classList.remove('hidden');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.add('hidden'),4500)}
function bins(){return cfg.bins.filter(b=>b.zone===zone)}
function current(){return cfg.bins.find(b=>b.id===selected)}
// The marked plan is authoritative: V furnace on TOP, H furnace on BOTTOM.
// A camera changes viewpoint, not the stored coordinate system.
function sceneLayout(){return {bs:bins(),ps:cfg.platforms.filter(p=>p.zone===zone)}}
function furnaceSide(){return zone==='V'?-1:1}
function facilityGeom(minX,maxX,minZ,maxZ){const q=cfg.facility?.[zone]||{},w=Number.isFinite(q.platformWidth)?clamp(q.platformWidth,1,5):2.3,h=Number.isFinite(q.platformHeight)?clamp(q.platformHeight,0,4):2,rail=Number.isFinite(q.railHeight)?clamp(q.railHeight,.5,1.5):1.1;return {x:minX,z:furnaceSide()<0?minZ-w:maxZ,w:maxX-minX,d:w,h,rail,edge:furnaceSide()<0?minZ:maxZ}}
let currentTab='dashboard',formDirty=false,formBinId=null;
function allowLeave(){if(currentTab!=='admin'||!formDirty)return true;return confirm('当前库位有未保存修改，离开会丢弃本次录入。确定离开？')}
function setZone(z,force=false){if(!force&&!allowLeave())return;zone=z;selected=bins()[0]?.id;formDirty=false;formBinId=null;document.querySelectorAll('.zone').forEach(e=>e.classList.toggle('active',e.dataset.zone===z));buildScene();render();renderAdmin(true)}
function select(id,force=false){if(id===selected)return;if(!force&&!allowLeave())return;selected=id;formDirty=false;formBinId=null;render();renderAdmin(true);setHighlight()}
function stopSim(){if(sim){clearInterval(sim);sim=null;$('sim').textContent='开始模拟';$('sim').classList.remove('active');}}
function showTab(target,force=false){let next=typeof target==='boolean'?(target?'admin':'dashboard'):target;if(!['admin','dashboard','inventory'].includes(next))next='dashboard';if(!force&&next!==currentTab&&!allowLeave())return;if(next!=='dashboard')stopSim();currentTab=next;if(next!=='admin')formDirty=false;for(let k of ['dashboard','admin','inventory'])$(k).classList.toggle('hidden',k!==next);for(let [id,k] of [['dashTab','dashboard'],['adminTab','admin'],['inventoryTab','inventory']])$(id).classList.toggle('active',next===k);
 if(typeof history!=='undefined')try{history.replaceState(null,'',next==='dashboard'?location.pathname+location.search:'#'+next)}catch{}if(next==='admin')renderAdmin(true);else if(next==='dashboard'){resize();render()}else render();if(sharedEnabled)sendShared({active:next==='dashboard'&&view!=='plan',reset:next==='dashboard'});window.scrollTo?.(0,0)}
$('dashTab').onclick=()=>showTab('dashboard');$('inventoryTab').onclick=()=>showTab('inventory');$('inventoryAdmin').onclick=()=>showTab('admin');$('adminTab').onclick=()=>showTab('admin');$('back').onclick=()=>showTab('dashboard');
document.querySelectorAll('.zone').forEach(n=>n.onclick=()=>setZone(n.dataset.zone));
$('import').onclick=()=>{if(allowLeave())$('file').click()};$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>3e6)throw Error('配置超过3MB');const next=validate(JSON.parse(await f.text()));stopSim();cfg=next;setZone(cfg.bins.some(b=>b.zone==='V')?'V':'H',true);persist();toast('已导入 '+cfg.bins.length+' 个库位，数据仅保存在本机浏览器')}catch(err){toast('导入失败：'+err.message)}e.target.value=''};
$('export').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(cfg,null,2)],{type:'application/json'}));a.download='料库配置.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('demoReset').onclick=()=>{if(!confirm('恢复演示将替换当前浏览器配置。请先导出需要保留的配置。确定继续？'))return;stopSim();cfg=demo();cfg.bins.forEach(normalize);persist();setZone('V',true);toast('已恢复独立模拟数据')};
$('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else $('stage').requestFullscreen?.().catch(()=>toast('当前浏览器不支持全屏'))};
$('sim').onclick=()=>{if(sim){stopSim();render();return}if(!cfg.demo){toast('真实盘点快照不自动随机修改；请先导出并恢复演示数据');return}$('sim').textContent='停止模拟';$('sim').classList.add('active');sim=setInterval(()=>{const bs=bins();if(!bs.length)return;const b=bs[Math.floor(Math.random()*bs.length)];b.height=+clamp(b.height+(Math.random()-.45)*.7,0,b.wall*1.04).toFixed(2);b.updated='模拟 '+new Date().toLocaleTimeString('zh-CN');updatePile(b);render()},1800);render()};
function render(){let bs=bins();let t=bs.reduce((a,b)=>a+calc(b),0),cap=bs.reduce((a,b)=>a+capacity(b),0),ext=cfg.extras.filter(e=>e.zone===zone).reduce((a,e)=>a+e.tons,0);$('total').innerHTML=num(t,1)+'<em>t</em>';$('capacity').innerHTML=num(cap,1)+'<em>t</em>';$('percent').innerHTML=(cap?num(t/cap*100,1):'—')+'<em>%</em>';$('warning').innerHTML=bs.filter(b=>state(b)[1]!=='normal').length+'<em> / '+bs.length+' 库</em>';$('extra').innerHTML=num(ext,1)+'<em>t</em>';
 $('sourceTag').textContent=cfg.demo?(sim?'模拟流运行中':'演示数据'):'Excel 导入 · 非实时采集';$('sourceTag').style.color=cfg.demo?'#f7bc65':'#74dacf';$('timestamp').textContent='数据时间：'+(sim?'模拟 '+new Date().toLocaleTimeString('zh-CN'):cfg.snapshot);$('mapCaption').textContent=cfg.demo?'演示料库（非真实）':'共享车间3D · 原图拓扑及Excel尺寸 · 坑深逐库待核';
 $('binCount').textContent=bs.length+' 个计量库位';$('rows').innerHTML=bs.map(b=>{let [st,cl]=state(b);return '<tr data-id="'+esc(b.id)+'" class="'+(b.id===selected?'sel':'')+'"><td><b>'+esc(b.id)+'</b></td><td>'+esc(b.name)+'</td><td>'+num(b.height,2)+'</td><td>'+num(calc(b),2)+'</td><td>'+num(capacity(b),1)+'</td><td>'+num(ratio(b),1)+'%</td><td><span class="status '+cl+'">'+st+'</span></td></tr>'}).join('');$('rows').querySelectorAll('tr').forEach(tr=>tr.onclick=()=>select(tr.dataset.id));$('category').innerHTML=cats.map(c=>{let v=bs.filter(b=>b.category===c).reduce((a,b)=>a+calc(b),0),pct=t?v/t*100:0;return '<div class="catline"><div><span><i class="dot" style="background:#'+colors[c].toString(16)+'"></i>'+c+'</span><b>'+num(v,1)+' t · '+num(pct,1)+'%</b></div><div class="bar"><span style="background:#'+colors[c].toString(16)+';width:'+pct+'%"></span></div></div>'}).join('')+(ext?'<div class="notice">另计 '+num(ext,2)+' t，合计 '+num(t+ext,2)+' t。<br>'+cfg.extras.filter(e=>e.zone===zone).map(e=>esc(e.note)).join('<br>')+'</div>':'');
 $('foot').textContent=cfg.source+' ｜ 全部估算仅供盘点，非过磅值；后台参数保存仅在本浏览器。';
 let b=current();if(!b){$('detail').textContent='请选择库位';return}let [st,cl]=state(b),r=ratio(b);$('detail').innerHTML='<small>'+esc(b.id)+' · '+esc(b.category)+'</small><h3>'+esc(b.name)+'</h3><small>物料编号：'+esc(b.material||'未填写')+'</small><div class="statline"><div><small>当前估算库存</small><div class="big">'+num(calc(b),2)+' <small>t</small></div></div><span class="status '+cl+'">'+st+'</span></div><div class="bar"><span style="width:'+clamp(r,0,100)+'%;background:'+(cl==='high'?'#f68180':cl==='low'?'#f7bc65':'#45d4cf')+'"></span></div><div class="statline"><small>标准占用率 '+num(r,1)+'%</small><small>容量 '+num(capacity(b),2)+' t</small></div><div class="kv"><div><small>测得料高</small><b>'+num(b.height,2)+' m</b></div><div><small>地上墙高 / 下沉深度</small><b>'+num(b.aboveWall,2)+' / '+num(b.pitDepth,2)+' m</b></div><div><small>尺寸（长 × 宽）</small><b>'+num(b.length,2)+' × '+num(b.width,2)+'</b></div><div><small>堆积密度</small><b>'+num(b.density,0)+' kg/m³</b></div><div><small>满库标准高度</small><b>'+num(b.capacityHeight,2)+' m</b></div><div><small>修正吨数</small><b>'+num(b.adjustment,2)+' t</b></div></div>'+sectionDiagram(b)+'<div class="formula">'+num(b.length,2)+' × '+num(b.width,2)+' × '+num(b.height,2)+' × '+num(b.density,0)+' × '+num(b.factor,2)+' / 1000 '+(b.adjustment>=0?'+ ':'− ')+num(Math.abs(b.adjustment),2)+' = '+num(calc(b),2)+' t</div>'+(b.note?'<div class="notice">'+esc(b.note)+'</div>':'')+(planName(b)?'<div class="notice">原图标注：'+esc(planName(b))+'（盘点物料以实际台账为准）</div>':'')+'<p class="muted" style="margin-top:9px">更新时间：'+esc(b.updated)+'</p><button class="primary detailbutton" id="edit">调整该库位参数</button>';$('edit').onclick=()=>showTab(true);updateLabels();if(view==='plan')renderPlan();
}
const fields=[['name','物料名称','text'],['material','物料编号','text'],['category','材料分类','select'],['length','库长（m）',.01],['width','库宽（m）',.01],['height','测得平均料高（m）',.01],['aboveWall','地上挡墙高度（m）',.01],['pitDepth','地面以下深度（m）',.01],['capacityHeight','满库标准高度（m）',.01],['density','堆积密度（kg/m³）',1],['factor','形状系数（0–1）',.01],['adjustment','修正吨数（t，可负）',.01],['low','低库存阈值（%）',1],['high','高库存阈值（%）',1],['x','原平面图 X（m）',.01],['z','原平面图 Z（m）',.01],['rotate','方向','rotate'],['note','核对备注','text']];
const fieldHelp={height:'从库底测量至料面平均高度，不是地面以上高度。空库才填 0。',note:'选填：测量差异、结构待核、修正原因等。',name:'当前库位存放材料名称',material:'物料编码，可保留原值',category:'影响库存分类，不确定先保留',length:'原图库长，现场改造才修改',width:'原图库宽，现场改造才修改',aboveWall:'地面±0到挡墙顶部',pitDepth:'库底低于地面的深度，无坑填0',capacityHeight:'从库底到满库标准料面的高度',density:'材料堆积密度，非金属实体密度',factor:'填1代表规则体积；按核准形状系数',adjustment:'仅经核对需要额外修正时填，默认沿用',low:'低库存预警占用率',high:'高库存预警占用率',x:'原图横坐标，改变影响库位布局',z:'原图纵坐标，改变影响库位布局',rotate:'决定长宽方向，勿随意改变'};
const fieldGroups=[['物料基础信息','换料或主数据变更时',['name','material','category']],['库体结构','现场尺寸变化时',['length','width','aboveWall','pitDepth','capacityHeight']],['计量与预警','经核准后才调整',['density','factor','adjustment','low','high']],['布局坐标','非日常操作',['x','z','rotate']]];
function renderBinList(){let q=$('search').value.trim().toLowerCase(),matches=bins().filter(b=>(b.id+' '+b.name+' '+b.material).toLowerCase().includes(q));$('binListCount').textContent=matches.length+' / '+bins().length+' 个库位';$('binList').innerHTML=matches.map(b=>'<button data-id="'+esc(b.id)+'" class="'+(b.id===selected?'active':'')+'"><span><span class="bin-id">'+esc(b.id)+'</span><br><span class="bin-name">'+esc(b.name)+'</span></span><small>'+num(b.height,2)+' m</small></button>').join('')||'<p class="muted">无匹配库位</p>';$('binList').querySelectorAll('button').forEach(n=>n.onclick=()=>select(n.dataset.id))}
function renderField(b,k){let [,label,type]=fields.find(f=>f[0]===k),safe=esc(b[k]);let control=type==='select'?'<select name="'+k+'">'+cats.map(c=>'<option '+(b[k]===c?'selected':'')+'>'+c+'</option>').join('')+'</select>':type==='rotate'?'<select name="'+k+'"><option value="false" '+(!b.rotate?'selected':'')+'>纵向</option><option value="true" '+(b.rotate?'selected':'')+'>横向</option></select>':k==='note'?'<textarea name="note" maxlength="160" placeholder="没有特殊情况可留空">'+safe+'</textarea>':'<input name="'+k+'" type="'+(typeof type==='number'?'number':'text')+'" '+(typeof type==='number'?'required step="'+type+'" '+(k==='height'?'min="0" max="20" inputmode="decimal"':''):'maxlength="160"')+' value="'+safe+'">';
 return '<label class="field-label"><strong>'+label+(k==='height'?' · 日常必填':'')+'</strong>'+control+'<small>'+esc(fieldHelp[k]||'')+'</small></label>'}
function renderAdmin(force=false){renderBinList();let b=current();if(!b){$('fields').innerHTML='该车间暂无库位';return}if(!force&&formBinId===b.id)return;formBinId=b.id;formDirty=false;$('formTitle').textContent='2. '+b.id+' · '+b.name;$('binMeta').textContent=(b.zone==='V'?'垂直车间':'水平车间')+' / '+b.category+' / '+(b.material||'物料编码待填');$('formStatus').textContent='未修改';$('formStatus').classList.remove('dirty');
 $('fields').innerHTML='<div class="daily-panel"><h3>本次盘点（常用）</h3><p>核对现有数据，更新实际测量得到的料高即可。</p><div class="daily-grid">'+renderField(b,'height')+renderField(b,'note')+'</div><div class="daily-summary"><span>上次料高 '+num(b.height,2)+' m</span><span>库长宽 '+num(b.length,2)+' × '+num(b.width,2)+' m</span><span>当前估算 '+num(calc(b),2)+' t</span><span>更新时间 '+esc(b.updated)+'</span></div></div>'+fieldGroups.map(([title,sub,keys])=>'<details class="advanced"><summary>'+title+' <small>'+sub+'</small></summary><div class="fields">'+keys.map(k=>renderField(b,k)).join('')+'</div></details>').join('');previewForm()}
function formData(){let b={...current()},f=new FormData($('form'));for(let [k,l,type] of fields){const v=f.get(k);b[k]=typeof type==='number'?(String(v).trim()===''?NaN:Number(v)):type==='rotate'?v==='true':String(v)}b.wall=b.aboveWall+b.pitDepth;let original=current();if(original.aboveWall!==b.aboveWall||original.pitDepth!==b.pitDepth)b.structureStatus='已手工调整结构，待现场确认';return b}
function previewForm(){if(!current()||!$('form').elements.namedItem('height'))return;let b=formData(),val=(n,d=2)=>Number.isFinite(n)?num(n,d):'—';let st=structure(b);$('structureSummary').innerHTML='<span>库位：<strong>'+esc(b.id)+'</strong></span><span>原图：'+esc(planName(b)||'无标注，待核对')+'</span><span>地上墙高 <strong>+'+val(st.ground)+'m</strong></span><span>地下坑深 <strong>'+val(st.pit)+'m</strong></span><span class="unconfirmed">'+esc(b.structureStatus||'结构待现场核对')+'</span>';
 $('formPreview').innerHTML=[['预计库存',calc(b),'t'],['标准容量',capacity(b),'t'],['库存占用',ratio(b),'%'],['料面标高',b.height-b.pitDepth,'m']].map(([k,n,u])=>'<div><small>'+k+'</small><b>'+val(n)+' <em>'+u+'</em></b></div>').join('')+(b.height>b.wall?'<div class="warn">注意：测得料高超过挡墙测量基准，请现场复核。允许保存实际测量值。</div>':'')}
$('search').oninput=renderBinList;$('form').oninput=()=>{formDirty=true;$('formStatus').textContent='有未保存修改';$('formStatus').classList.add('dirty');previewForm()};
$('form').onsubmit=e=>{e.preventDefault();let b=formData();try{let original=current();let candidate={...cfg,bins:cfg.bins.map(old=>old.id===b.id?{...b,updated:new Date().toLocaleString('zh-CN')}:old)};validate(candidate);let shapeChanged=['x','z','length','width','rotate'].some(k=>b[k]!==original[k]);if(shapeChanged){let coll=candidate.bins.filter(o=>o.zone===b.zone&&o.id!==b.id).some(o=>{const [w,d]=size(b),[ow,od]=size(o);return b.x<o.x+ow-.001&&b.x+w>o.x+.001&&b.z<o.z+od-.001&&b.z+d>o.z+.001});if(coll)throw Error('库位与其他库位重叠，请调整 X / Z / 尺寸')}
 let oldCfg=cfg;cfg=candidate;cfg.snapshot='手工更新 '+new Date().toLocaleString('zh-CN');if(!persist()){cfg=oldCfg;throw Error('浏览器无法保存，请检查浏览器存储')}formDirty=false;formBinId=null;buildScene(false);render();renderAdmin(true);$('formStatus').textContent='已保存';toast('已保存 '+b.id+'，库存与3D联动更新');if(e.submitter?.value==='next'){let bs=bins(),i=bs.findIndex(o=>o.id===b.id);if(i>=0&&i+1<bs.length){select(bs[i+1].id,true);$('form').elements.namedItem('height')?.focus()}else toast('本车间最后一个库位已保存。')}
 }catch(err){toast('无法保存：'+err.message)}};
let sharedReady=false,sharedBoth=false,sharedAnimate=false,modalFrame=null,modalReady=false,modalCut=false;const stockOrigin=typeof location!=='undefined'?location.origin:'';
const sharedEnabled=!!$('sharedStockFrame');
function stockPayload(extra={}){return {type:'foundry-stock-view',zone:sharedBoth?'all':zone,view:view==='top'?'top':'iso',cutaway,selected,animate:sharedAnimate,spin,active:currentTab==='dashboard'&&view!=='plan',...extra}}
function sendShared(extra={}){if(!sharedEnabled||!sharedReady)return;let f=$('sharedStockFrame');try{f.contentWindow.postMessage(stockPayload(extra),stockOrigin)}catch(err){console.warn('stock preview unavailable',err.message)}}
function sendModal(){if(!modalFrame||!modalReady)return;modalFrame.contentWindow.postMessage(stockPayload({zone,view:'iso',cutaway:modalCut,selected,cfg,focusBin:true,reset:true,animate:false,spin:false,active:true}),stockOrigin)}
function showLayoutAlert(){let a=$('layoutAlert'),valid=!cfg.demo&&cfg.sceneVersion>=3&&cfg.plan?.V&&cfg.plan?.H;if(cfg.demo){a.textContent='当前是演示布局。要查看你提供的真实库位图与38个库位，请导入现场 V3 配置文件。';a.classList.remove('hidden')}else if(!valid){a.textContent='检测到旧版现场布局配置，先导出当前数据备份，再导入最新版现场 V3 配置；不要直接覆盖已有手工盘点数据。';a.classList.remove('hidden')}else a.classList.add('hidden')}
function setupShared(){if(!sharedEnabled)return;window.addEventListener('message',e=>{if(e.origin!==stockOrigin)return;let main=$('sharedStockFrame').contentWindow,modal=modalFrame?.contentWindow;if(e.source!==main&&e.source!==modal)return;let data=e.data;
 if(data?.type==='foundry-stock-ready'){if(e.source===main){sharedReady=true;sendShared({cfg,reset:true})}else{modalReady=true;sendModal()}}
 if(data?.type==='foundry-stock-selection'&&e.source===main){let b=cfg.bins.find(b=>b.id===data.id);if(!b)return;if(b.zone!==zone){zone=b.zone;document.querySelectorAll('.zone').forEach(x=>x.classList.toggle('active',x.dataset.zone===zone));formDirty=false;formBinId=null;}select(b.id,true);render();renderAdmin(true)}
 if(data?.type==='foundry-stock-error'){toast('3D配置无法加载：'+data.message)}
 });
 const ping=()=>{try{$('sharedStockFrame').contentWindow.postMessage({type:'foundry-stock-ping'},stockOrigin)}catch{}};
 $('sharedStockFrame').addEventListener('load',ping);ping();

 $('bothStock').onclick=()=>{sharedBoth=!sharedBoth;$('bothStock').classList.toggle('active',sharedBoth);if(view==='plan')resetCamera('iso');sendShared({reset:true})};
 $('stockAnimate').onclick=()=>{sharedAnimate=!sharedAnimate;$('stockAnimate').classList.toggle('active',sharedAnimate);$('stockAnimate').textContent=sharedAnimate?'停止上料演示':'上料动作演示';sendShared()};
 $('binPreview').onclick=()=>{let b=current();if(!b)return;modalReady=false;modalCut=false;$('binModelTitle').textContent=b.id+' · '+b.name;let q=structure(b);$('binModelFacts').innerHTML='<b>已保存结构：</b> 长 × 宽 '+num(b.length,2)+' × '+num(b.width,2)+' m ｜ 地上墙 +'+num(q.ground,2)+'m ｜ 下沉 '+num(q.pit,2)+'m ｜ 料面 '+num(q.top,2)+'m<br>'+esc(b.structureStatus||'结构未实测，待核对');modalFrame=document.createElement('iframe');modalFrame.title='当前料库三维结构';modalFrame.src='./factory.html?embed=stock&v=shared-v52b';modalFrame.setAttribute('allow','fullscreen');modalFrame.addEventListener('load',()=>{if(modalFrame)modalFrame.contentWindow.postMessage({type:'foundry-stock-ping'},stockOrigin)});$('binModelBody').replaceChildren(modalFrame);$('binModelDialog').showModal();};
 $('modelFullWall').onclick=()=>{modalCut=!modalCut;sendModal()};$('closeBinModel').onclick=()=>$('binModelDialog').close();$('binModelDialog').addEventListener('close',()=>{if(modalFrame)modalFrame.remove();modalFrame=null;modalReady=false;});
}

let renderer,scene,camera,controls,root,raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),objects=new Map,labels=new Map,center=new THREE.Vector3,extent=30,clickStart;
function setup(){try{renderer=new THREE.WebGLRenderer({canvas:$('scene'),antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0x0c1824,0);renderer.outputColorSpace=THREE.SRGBColorSpace;scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-20,20,20,-20,.1,2000);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;controls.maxPolarAngle=Math.PI/2.02;controls.minDistance=5;controls.maxZoom=5;controls.minZoom=.25;scene.add(new THREE.HemisphereLight(0xe7f5ff,0x526377,2.7));let sun=new THREE.DirectionalLight(0xffedde,2.6);sun.position.set(-30,55,35);scene.add(sun);root=new THREE.Group;scene.add(root);$('scene').addEventListener('pointerdown',e=>clickStart=[e.clientX,e.clientY]);$('scene').addEventListener('pointerup',e=>{if(!clickStart||Math.hypot(e.clientX-clickStart[0],e.clientY-clickStart[1])>5)return;const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(root.children,true).find(h=>h.object.userData.id);if(hit)select(hit.object.userData.id)});new ResizeObserver(resize).observe($('stage'));function tick(){requestAnimationFrame(tick);if(!renderer)return;controls.autoRotate=spin;controls.update();for(let [id,o] of objects){let b=cfg.bins.find(b=>b.id===id);let target=b.height;let h=o.pile.scale.y;let next=h+(Math.max(target,.001)-h)*.15;o.pile.scale.y=next;o.pile.position.y=-b.pitDepth+.04;o.pile.visible=target>0.001;}renderer.render(scene,camera);projectLabels()}tick();}catch(e){console.warn('WebGL unavailable; switching to software 3D');renderer=null;fallbackStart()}}
const mats={floor:new THREE.MeshStandardMaterial({color:0x273b48,roughness:.95}),concrete:new THREE.MeshStandardMaterial({color:0x758691,roughness:.9,transparent:true,opacity:.78}),edge:new THREE.MeshStandardMaterial({color:0xa6bdc8,roughness:.7}),platform:new THREE.MeshStandardMaterial({color:0x586c75,roughness:.9})};
function box(w,h,d,x,y,z,mat,id){let m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);if(id)m.userData.id=id;root.add(m);return m}
function clear(){if(!root)return;while(root.children.length){let o=root.children[0];root.remove(o);o.traverse(c=>{if(c.geometry)c.geometry.dispose();if(c.material&&!Object.values(mats).includes(c.material))c.material.dispose?.()})}objects.clear();labels.clear();$('labels').innerHTML=''}
// Top surface is an illustrative irregular height field around the measured mean.
const materialTones={'生铁':0x50575b,'废钢':0x69615a,'铁屑':0x41494e,'回炉料':0x5b5d61};
function roughGrid(b,n=7){
 let seed=Array.from(b.id).reduce((v,ch)=>(v*31+ch.charCodeAt(0))>>>0,123);
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 let g=Array.from({length:n+1},(_,i)=>Array.from({length:n+1},(_,j)=>{let edge=i===0||j===0||i===n||j===n;let hump=Math.sin(Math.PI*i/n)*Math.sin(Math.PI*j/n);return (edge?.66:.87)+.36*hump+(rand()-.5)*.35}));
 let sum=0;for(let i=0;i<n;i++)for(let j=0;j<n;j++)sum+=(2*g[i][j]+g[i+1][j]+g[i][j+1]+2*g[i+1][j+1])/6;
 let avg=sum/(n*n);return g.map(row=>row.map(v=>v/avg))
}
function roughGeometry(b,w,d){
 let n=12,g=roughGrid(b,n),positions=[],cols=[],base=new THREE.Color(materialTones[b.category]);function pt(i,j){return[-w/2+i*w/n,g[i][j],-d/2+j*d/n]}
 function tri(a,b,c,shade){positions.push(...a,...b,...c);let co=base.clone().multiplyScalar(shade);for(let i=0;i<3;i++)cols.push(co.r,co.g,co.b)}
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){let a=pt(i,j),v=pt(i+1,j),c=pt(i+1,j+1),d0=pt(i,j+1);let k=.78+((i*13+j*17)%11)/30;tri(a,c,v,k);tri(a,d0,c,k+.10)}
 function side(a,b){let v=[a[0],0,a[2]],w=[b[0],0,b[2]];tri(v,b,a,.61);tri(v,w,b,.70)}
 for(let i=0;i<n;i++){side(pt(i,0),pt(i+1,0));side(pt(i+1,n),pt(i,n));side(pt(0,i+1),pt(0,i));side(pt(n,i),pt(n,i+1))}
 let geo=new THREE.BufferGeometry;geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));geo.computeVertexNormals();return geo;
}
function buildScene(reset=true){
 if(sharedEnabled){sendShared({cfg,reset});showLayoutAlert();return}if(fb){fb.heights.clear();if(reset)fbReset(view);return}if(!root)return;clear();let {bs,ps}=sceneLayout();if(!bs.length)return;
 let minX=Math.min(...bs.map(b=>b.x),...ps.map(p=>p.x)),minZ=Math.min(...bs.map(b=>b.z),...ps.map(p=>p.z)),maxX=Math.max(...bs.map(b=>b.x+size(b)[0]),...ps.map(p=>p.x+p.w)),maxZ=Math.max(...bs.map(b=>b.z+size(b)[1]),...ps.map(p=>p.z+p.d));center.set((minX+maxX)/2,0,(minZ+maxZ)/2);extent=Math.max(maxX-minX,maxZ-minZ)*.64+4;
 // No solid slab across recessed openings. Cut the actual bin footprints out of the ground.
 let shape=new THREE.Shape();shape.moveTo(minX-2,minZ-2);shape.lineTo(maxX+2,minZ-2);shape.lineTo(maxX+2,maxZ+2);shape.lineTo(minX-2,maxZ+2);shape.closePath();
 for(let b of bs.filter(b=>b.pitDepth>.001)){let [w,d]=size(b),h=new THREE.Path;h.moveTo(b.x,b.z);h.lineTo(b.x,b.z+d);h.lineTo(b.x+w,b.z+d);h.lineTo(b.x+w,b.z);h.closePath();shape.holes.push(h)}
 let floor=new THREE.Mesh(new THREE.ShapeGeometry(shape),new THREE.MeshStandardMaterial({color:0x30414a,roughness:1,side:THREE.DoubleSide}));floor.rotation.x=Math.PI/2;root.add(floor);
 const below=new THREE.MeshStandardMaterial({color:0x63655f,roughness:1}),above=new THREE.MeshStandardMaterial({color:0xa9aaa6,roughness:1}),rim=new THREE.MeshStandardMaterial({color:0xb3bec0,roughness:.85});
 // Physical-looking continuous furnace operating deck; dimensions tentative.
 let f=facilityGeom(minX,maxX,minZ,maxZ),fx=f.x+f.w/2,fz=f.z+f.d/2;
 const deckMat=new THREE.MeshStandardMaterial({color:0x777a76,roughness:.95}),railMat=new THREE.MeshStandardMaterial({color:0xb79c58,roughness:.65,metalness:.25});
 box(f.w,.26,f.d,fx,f.h-.13,fz,deckMat);
 if(f.h>.2)for(let xx=f.x+.55;xx<f.x+f.w;xx+=5.6){box(.30,f.h,.30,xx,f.h/2,fz,deckMat)}
 for(let xx=f.x+.12;xx<=f.x+f.w;xx+=1.8)box(.075,f.rail,.075,xx,f.h+f.rail/2,f.edge,railMat);
 for(let h0 of [f.rail*.50,f.rail])box(f.w,.065,.065,fx,f.h+h0,f.edge,railMat);
 let fl=document.createElement('div');fl.className='binlabel facility';fl.textContent='炉台作业平台 · 位置已核，尺寸示意';$('labels').append(fl);labels.set('furnace',{el:fl,point:new THREE.Vector3(fx,f.h+f.rail+.25,fz)});
 if(zone==='H'){let al=document.createElement('div');al.className='binlabel facility';al.textContent='叉车通道';$('labels').append(al);labels.set('forklift',{el:al,point:new THREE.Vector3(minX-1.1,.12,center.z)})}
 for(let p of ps){box(p.w,.10,p.d,p.x+p.w/2,.05,p.z+p.d/2,mats.platform);let el=document.createElement('div');el.className='binlabel';el.textContent=p.name;$('labels').append(el);labels.set('p'+labels.size,{el,point:new THREE.Vector3(p.x+p.w/2,.15,p.z+p.d/2)})}
 for(let b of bs){let [w,d]=size(b),x=b.x+w/2,z=b.z+d/2,T=.18,base=-b.pitDepth,front=cutaway;
 let outline=box(w,.09,d,x,base-.045,z,new THREE.MeshStandardMaterial({color:0x36535f}),b.id);
 let wallSpecs=[[w,T,x,b.z+T/2,zone==='V'],[T,d,b.x+T/2,z,false],[T,d,b.x+w-T/2,z,true],[w,T,x,b.z+d-T/2,zone==='H']];
 for(let [ww,dd,xx,zz,near] of wallSpecs){let cut=front&&near,lowerH=cut?Math.min(b.pitDepth,.12):b.pitDepth,upperH=cut?(b.pitDepth>.01?0:Math.min(b.aboveWall,.22)):b.aboveWall;
 if(lowerH>.001)box(ww,lowerH,dd,xx,base+lowerH/2,zz,below,b.id);if(upperH>.001)box(ww,upperH,dd,xx,upperH/2,zz,above,b.id);if(!cut)box(ww,.045,dd,xx,b.aboveWall+.02,zz,rim,b.id)}
 let fill=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,metalness:.14,side:THREE.DoubleSide}),pile=new THREE.Mesh(roughGeometry(b,Math.max(.05,w-.40),Math.max(.05,d-.40)),fill);pile.userData.id=b.id;pile.scale.y=Math.max(b.height,.001);pile.position.set(x,base+.04,z);root.add(pile);
 let geo=new THREE.EdgesGeometry(new THREE.BoxGeometry(w,.03,d)),edges=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0x91bdc5,transparent:true,opacity:.65}));edges.position.set(x,.04,z);root.add(edges);
 const indicator=box(w,.05,.13,x,.07,b.z+d+.025,new THREE.MeshStandardMaterial({color:colors[b.category]}),b.id);
 let el=document.createElement('div');el.className='binlabel';el.title=b.name;$('labels').append(el);labels.set(b.id,{el,point:new THREE.Vector3(x,Math.max(b.height-base*-1,b.aboveWall)+.25,z)});objects.set(b.id,{pile,outline,indicator,edges});updatePile(b)
 }setHighlight();updateLabels();if(reset)resetCamera(view);else resize();
}
function updatePile(b){if(sharedEnabled){sendShared({cfg,reset:false});return}let o=objects.get(b.id);if(!o)return;let [st,cl]=state(b);o.indicator.material.color.setHex(cl==='high'?0xf68180:cl==='low'?0xf7bc65:cl==='empty'?0x8795a1:0x45d4cf);let l=labels.get(b.id);if(l)l.point.y=Math.max(b.aboveWall,b.height-b.pitDepth)+.25;}
function stockLabel(b){return b.id.replace(/^[VH]-/,'')+'#库 · '+num(calc(b),0)+'t'}
function updateLabels(){for(let b of bins()){let l=labels.get(b.id);if(l){l.el.innerHTML=esc(b.id.replace(/^[VH]-/,''))+'#库<br><span style=\"font-weight:400;color:#b9ced7\">'+esc(num(calc(b),0))+'t</span>';l.el.classList.toggle('on',selected===b.id)}}}
function setHighlight(){if(sharedEnabled){sendShared();return}for(let [id,o] of objects){o.outline.material.color.setHex(id===selected?0x277e7c:0x36535f);o.edges.material.color.setHex(id===selected?0x8dffee:0x9cb8c2);o.edges.material.opacity=id===selected?1:.48}}
function projectLabels(){if(!renderer||$('dashboard').classList.contains('hidden'))return;const r=renderer.domElement.getBoundingClientRect();for(let {el,point} of labels.values()){let p=point.clone().project(camera);el.style.left=(p.x*.5+.5)*r.width+'px';el.style.top=(-p.y*.5+.5)*r.height+'px';el.style.visibility=p.z<-1||p.z>1?'hidden':'visible'}}
function resize(){if(!renderer)return;let r=$('stage').getBoundingClientRect();if(r.width<1||r.height<1)return;let ar=r.width/r.height;let span=extent/Math.max(ar,1); camera.left=-span*ar;camera.right=span*ar;camera.top=span;camera.bottom=-span;camera.updateProjectionMatrix();renderer.setSize(r.width,r.height,false)}
function resetCamera(v){view=v;if(sharedEnabled){$('sharedStockFrame').classList.toggle('hidden',v==='plan');$('planLayer').classList.toggle('hidden',v!=='plan');$('planMode').classList.toggle('active',v==='plan');$('iso').classList.toggle('active',v==='iso');$('top').classList.toggle('active',v==='top');if(v==='plan'){renderPlan();sendShared({active:false})}else sendShared({reset:true});return}if($('planLayer')){$('planLayer').classList.toggle('hidden',v!=='plan');$('labels').classList.toggle('hidden',v==='plan');$('planMode').classList.toggle('active',v==='plan');if(v==='plan'){$('iso').classList.remove('active');$('top').classList.remove('active');renderPlan();return}}if(fb){fbReset(v);$('iso').classList.toggle('active',v==='iso');$('top').classList.toggle('active',v==='top');return}if(!camera)return;camera.zoom=1;camera.position.copy(center).add(v==='top'?new THREE.Vector3(0,extent*2,.001):new THREE.Vector3(extent*.40,extent*1.12,extent*1.42*furnaceSide()));controls.target.copy(center);controls.update();resize();$('iso').classList.toggle('active',v==='iso');$('top').classList.toggle('active',v==='top')}
$('iso').onclick=()=>resetCamera('iso');$('top').onclick=()=>{spin=false;$('spin').classList.remove('active');resetCamera('top')};$('spin').onclick=()=>{spin=!spin;if(spin&&view!=='iso')resetCamera('iso');$('spin').classList.toggle('active',spin);$('spin').textContent=spin?'停止巡航':'自动巡航';sendShared()};
// Software-rendered orthographic 3D fallback (no WebGL requirement).
let fb=null;
function fallbackStart(){
 const old=$('scene'),canvas=document.createElement('canvas');canvas.id='scene';old.replaceWith(canvas);
 const c=canvas.getContext('2d');if(!c){$('no3d').classList.remove('hidden');return}
 fb={canvas,c,yaw:-.28,pitch:.65,zoom:1,panX:0,panY:0,hit:[],heights:new Map(),last:0,drag:null};
 $('no3d').classList.add('hidden');
 canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);fb.drag={x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,pan:e.button===2||e.shiftKey};});
 canvas.addEventListener('pointermove',e=>{let p=fb.drag;if(!p)return;let dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(p.pan){fb.panX+=dx;fb.panY+=dy}else{if(view==='top'){view='iso';fb.pitch=.65;$('iso').classList.add('active');$('top').classList.remove('active')}fb.yaw+=dx*.009;fb.pitch=clamp(fb.pitch-dy*.006,.25,1.45)}});
 canvas.addEventListener('pointerup',e=>{let p=fb.drag;fb.drag=null;if(!p||Math.hypot(e.clientX-p.ox,e.clientY-p.oy)>5)return;let r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;for(let q of fb.hit.slice().reverse()){if(q.id&&pointIn(x,y,q.poly)){select(q.id);break}}});
 canvas.addEventListener('pointercancel',()=>fb.drag=null);canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('wheel',e=>{e.preventDefault();fb.zoom=clamp(fb.zoom*Math.exp(-e.deltaY*.001),.45,4)},{passive:false});
 function frame(now){requestAnimationFrame(frame);if(!fb||view==='plan'||$('dashboard').classList.contains('hidden')||now-fb.last<32)return;fb.last=now;if(spin)fb.yaw+=.008;fbDraw()}requestAnimationFrame(frame);
}
function pointIn(x,y,p){let yes=false;for(let i=0,j=p.length-1;i<p.length;j=i++){if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])yes=!yes}return yes}
function fbReset(v){if(!fb)return;fb.yaw=v==='top'?0:zone==='V'?Math.PI-.23:-.23;fb.pitch=v==='top'?Math.PI/2:.65;fb.zoom=1;fb.panX=fb.panY=0}
function fbDraw(){let {canvas,c,yaw,pitch,zoom,panX,panY}=fb,{bs,ps}=sceneLayout();if(!bs.length)return;let rr=canvas.getBoundingClientRect();if(rr.width<1||rr.height<1)return;let W=rr.width,H=rr.height,dp=Math.min(devicePixelRatio,2);if(canvas.width!==Math.round(W*dp)||canvas.height!==Math.round(H*dp)){canvas.width=Math.round(W*dp);canvas.height=Math.round(H*dp)}c.setTransform(dp,0,0,dp,0,0);c.clearRect(0,0,W,H);
 let minX=Math.min(...bs.map(b=>b.x),...ps.map(p=>p.x))-(zone==='H'?3.2:1.6),maxX=Math.max(...bs.map(b=>b.x+size(b)[0]),...ps.map(p=>p.x+p.w))+1.6,minZ=Math.min(...bs.map(b=>b.z),...ps.map(p=>p.z))-(zone==='V'?4.1:1.4),maxZ=Math.max(...bs.map(b=>b.z+size(b)[1]),...ps.map(p=>p.z+p.d))+(zone==='H'?4.1:1.4),cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;
 let cs=Math.cos(yaw),sn=Math.sin(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);function raw(x,y,z){x-=cx;z-=cz;let u=x*cs-z*sn,v=x*sn+z*cs;return[u,v*sp-y*cp,v*cp+y*sp]}
 let corners=[raw(minX,0,minZ),raw(maxX,0,minZ),raw(maxX,0,maxZ),raw(minX,0,maxZ)],height=Math.max(...bs.map(b=>Math.max(b.aboveWall,b.height-b.pitDepth)))+Math.max(...bs.map(b=>b.pitDepth));
 let sx=Math.max(...corners.map(p=>p[0]))-Math.min(...corners.map(p=>p[0])),sy=Math.max(...corners.map(p=>p[1]))-Math.min(...corners.map(p=>p[1]))+height*cp;
 let verticalShift=(Math.max(...bs.map(b=>Math.max(b.aboveWall,b.height-b.pitDepth)))-Math.max(...bs.map(b=>b.pitDepth)))*cp/2;let scale=Math.min((W-56)/Math.max(1,sx),(H-65)/Math.max(1,sy))*zoom;function proj(x,y,z){let p=raw(x,y,z);return[W/2+panX+p[0]*scale,H/2+panY+(p[1]+verticalShift)*scale,p[2]]}
 function poly(points,fill,stroke='#52707e',line=1){c.beginPath();points.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke()}}
 function line(a,b,color){c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.strokeStyle=color;c.lineWidth=.65;c.stroke()}
 let rect=(x,y,z,w,d)=>[proj(x,y,z),proj(x+w,y,z),proj(x+w,y,z+d),proj(x,y,z+d)];
 poly(rect(minX,0,minZ,maxX-minX,maxZ-minZ),'#203744','#70939d',1.5);
 for(let x=Math.ceil(minX);x<maxX;x++)line(proj(x,0,minZ),proj(x,0,maxZ),'#324c59');
 for(let z=Math.ceil(minZ);z<maxZ;z++)line(proj(minX,0,z),proj(maxX,0,z),'#324c59');
 c.font='11px system-ui';c.textAlign='center';for(let p of ps){let q=rect(p.x,.02,p.z,p.w,p.d);poly(q,'#4c6470','#80a5ad');let o=proj(p.x+p.w/2,.1,p.z+p.d/2);c.fillStyle='#cedbe2';c.fillText(p.name,o[0],o[1])}
 let faces=[],tagList=[];fb.hit=[];function face(id,pts,fill,stroke){faces.push({id,pts,fill,stroke,depth:pts.reduce((a,b)=>a+b[2],0)/pts.length})}
 function cuboid(id,x,y,z,w,d,h,col){if(h<.002)return;let bot=rect(x,y,z,w,d),top=rect(x,y+h,z,w,d),side1=shade(col,.78),side2=shade(col,.62);for(let i=0;i<4;i++){let j=(i+1)%4;face(id,[bot[i],bot[j],top[j],top[i]],i%2?side1:side2,'#263640')}face(id,top,col,'#a4b4b9')}
 let fx0=Math.min(...bs.map(b=>b.x),...ps.map(p=>p.x)),fx1=Math.max(...bs.map(b=>b.x+size(b)[0]),...ps.map(p=>p.x+p.w)),fz0=Math.min(...bs.map(b=>b.z),...ps.map(p=>p.z)),fz1=Math.max(...bs.map(b=>b.z+size(b)[1]),...ps.map(p=>p.z+p.d)),deck=facilityGeom(fx0,fx1,fz0,fz1);
 if(deck.h>.2)for(let xx=deck.x+.42;xx<deck.x+deck.w;xx+=5.6)cuboid(null,xx,0,deck.z+deck.d/2-.15,.30,.30,deck.h,'#686d6c');
 cuboid(null,deck.x,deck.h-.22,deck.z,deck.w,deck.d,.22,'#888c89');
 for(let xx=deck.x+.12;xx<=deck.x+deck.w;xx+=1.8)cuboid(null,xx,deck.h,deck.edge-.04,.08,.08,deck.rail,'#ba9d56');
 for(let h0 of [deck.rail*.50,deck.rail])cuboid(null,deck.x,deck.h+h0-.045,deck.edge-.035,deck.w,.07,.07,'#ba9d56');
 for(let b of bs){
 let [w,d]=size(b),bH=fb.heights.get(b.id)??b.height;bH+=.24*(b.height-bH);fb.heights.set(b.id,bH);
 let col='#'+materialTones[b.category].toString(16),sel=b.id===selected,T=.16,base=-b.pitDepth;
 let hole=rect(b.x,0,b.z,w,d);poly(hole,b.pitDepth>.01?'#111b23':'#3b4c54',sel?'#70e4d7':'#8eacb2',sel?2:1);fb.hit.push({id:b.id,poly:hole});
 let floor=rect(b.x,base+.015,b.z,w,d);face(b.id,floor,sel?'#2b6463':'#33454d','#536d77');
 const frontZ=cs>=0?b.z+d:b.z,frontX=sn>=0?b.x+w:b.x;
 for(let zz of [b.z,b.z+d-T]){let near=cutaway&&Math.abs(zz-frontZ)<.20;let lower=near?Math.min(b.pitDepth,.10):b.pitDepth,upper=near?(b.pitDepth>.01?0:Math.min(.22,b.aboveWall)):b.aboveWall;cuboid(b.id,b.x,base,zz,w,T,lower,'#59646b');cuboid(b.id,b.x,0,zz,w,T,upper,'#9ca4a6')}
 for(let xx of [b.x,b.x+w-T]){let near=cutaway&&Math.abs(xx-frontX)<.20;let lower=near?Math.min(b.pitDepth,.10):b.pitDepth,upper=near?(b.pitDepth>.01?0:Math.min(.22,b.aboveWall)):b.aboveWall;cuboid(b.id,xx,base,b.z,T,d,lower,'#59646b');cuboid(b.id,xx,0,b.z,T,d,upper,'#9ca4a6')}
 if(bH>.015){let n=10,g=roughGrid(b,n),ww=Math.max(.05,w-.40),dd=Math.max(.05,d-.40),px=b.x+.20,pz=b.z+.20;
  function pt(i,j){return proj(px+i*ww/n,base+.04+g[i][j]*bH,pz+j*dd/n)}
  function bot(i,j){return proj(px+i*ww/n,base+.04,pz+j*dd/n)}
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){let a=pt(i,j),v=pt(i+1,j),q=pt(i+1,j+1),r=pt(i,j+1);let k=.78+((i*13+j*17)%11)/24;
  face(b.id,[a,v,q],shade(col,k),null);face(b.id,[a,q,r],shade(col,k+.12),null)}
  for(let i=0;i<n;i++){for(let [a,v] of [[[i,0],[i+1,0]],[[i,n],[i+1,n]],[[0,i],[0,i+1]],[[n,i],[n,i+1]]])face(b.id,[bot(...a),bot(...v),pt(...v),pt(...a)],shade(col,.62+((i*7)%5)/18),'#343b3d')}
 }
 const st=state(b)[1],statusColor=st==='high'?'#ff7474':st==='low'?'#f7bc65':st==='empty'?'#9daab8':'#'+colors[b.category].toString(16);face(b.id,rect(b.x,.045,b.z+d-.10,w,.10),statusColor,null);
 let label=proj(b.x+w/2,Math.max(base+bH,b.aboveWall)+.23,b.z+d/2);tagList.push({b,label,hole})
 }
 faces.sort((a,b)=>a.depth-b.depth);for(let f of faces){poly(f.pts,f.fill,f.stroke,.55);fb.hit.push({id:f.id,poly:f.pts})}
 // Zero-elevation outline separates a sunken bin from the surrounding apron.
 for(let {b,hole} of tagList)if(b.pitDepth>.01){c.setLineDash([3,3]);poly(hole,null,'#d5a858',.9);c.setLineDash([])}
 // Furnace strip is physically on the annotated side, not merely an arrow.
 function facilityLabel(t,x,y){c.font='600 12px system-ui';let a=c.measureText(t).width+14;c.fillStyle='#102733ed';c.fillRect(x-a/2,y-16,a,20);c.strokeStyle='#e6be77';c.strokeRect(x-a/2,y-16,a,20);c.fillStyle='#f9dca1';c.textAlign='center';c.fillText(t,x,y-2)}
 let fpos=proj(deck.x+deck.w/2,deck.h+deck.rail+.15,deck.z+deck.d/2);facilityLabel('炉台作业平台 · 尺寸示意',fpos[0],fpos[1]);if(zone==='H'){let ax=fx0-1.8,az=(minZ+maxZ)/2;let apos=proj(ax,0,az);facilityLabel('叉车通道',apos[0],apos[1])}
 for(let {b,label} of tagList){let t=b.id.replace(/^[VH]-/,'')+'#库',t2=num(calc(b),0)+'t',fs=W<600?9:10;c.font='600 '+fs+'px system-ui';let wid=Math.max(c.measureText(t).width,c.measureText(t2).width)+7,x=label[0],y=label[1];c.fillStyle=b.id===selected?'#0e645f':'#0b1926ec';c.fillRect(x-wid/2,y-20,wid,25);c.strokeStyle=b.id===selected?'#78fbe4':'#66818e';c.strokeRect(x-wid/2,y-20,wid,25);c.fillStyle='#e7f3f5';c.fillText(t,x,y-9);c.fillStyle='#b9ced7';c.font='400 '+fs+'px system-ui';c.fillText(t2,x,y+2)}
 c.fillStyle='#9eb9c4';c.font='11px system-ui';c.textAlign='left';c.fillText('3D 软件渲染 · 无需 WebGL',12,18);
}
function shade(hex,m){let v=parseInt(hex.slice(1),16);return 'rgb('+[v>>16,(v>>8)&255,v&255].map(n=>Math.round(n*m)).join(',')+')'}

function sectionDiagram(b){
 let {ground,pit,datum,top}=structure(b),hi=Math.max(ground,top,0)+.25,lo=-pit-.22,scale=98/Math.max(1,hi-lo),y=n=> Math.round(12+(hi-n)*scale);
 const g=y(0),bottom=y(-pit),wallY=y(ground),materialY=y(top);
 return '<div style="margin:12px 0 9px;padding:10px 8px;background:#0b1824;border-radius:7px"><div style="display:flex;justify-content:space-between;align-items:center"><b>库位实物剖面</b><span class="status '+(pit?'low':'normal')+'">'+(pit?'下沉式料库':'地面料库')+'</span></div>'+
 '<svg viewBox="0 0 300 132" width="100%" role="img" aria-label="地上墙高、库底深度、料面标高剖面"><defs><pattern id="earth" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0" stroke="#4d626e" stroke-width=".8"/></pattern></defs>'+
 '<path d="M3 '+g+'H52V'+bottom+'H220V'+g+'H297V128H3Z" fill="url(#earth)" stroke="#536b78"/>'+
 '<path d="M5 '+g+'H50 M222 '+g+'H297" stroke="#f4cc8a" stroke-width="1.5" stroke-dasharray="4 2"/>'+
 '<rect x="48" y="'+wallY+'" width="8" height="'+Math.max(1,bottom-wallY)+'" fill="#9da5a8"/><rect x="216" y="'+wallY+'" width="8" height="'+Math.max(1,bottom-wallY)+'" fill="#9da5a8"/>'+
 '<rect x="48" y="'+bottom+'" width="176" height="4" fill="#9da5a8"/>'+
 (b.height>0?'<path d="M56 '+bottom+'V'+materialY+'L76 '+(materialY-4)+'L101 '+(materialY+1)+'L133 '+(materialY-5)+'L162 '+(materialY+2)+'L190 '+(materialY-3)+'L216 '+materialY+'V'+bottom+'Z" fill="#'+materialTones[b.category].toString(16)+'" stroke="#bcbbad"/><path d="M56 '+materialY+'H216" stroke="#e2dccb" stroke-dasharray="3 2"/>':'')+
 '<text x="5" y="'+Math.max(10,g-4)+'" fill="#f7d69d" font-size="10">±0 地面</text><text x="235" y="'+Math.max(10,wallY+5)+'" fill="#dce8ec" font-size="10">+'+num(ground,2)+'</text>'+
 '<text x="233" y="'+Math.min(126,bottom+4)+'" fill="#dce8ec" font-size="10">'+(pit>0?'−':'')+num(pit,2)+'</text>'+
 '<text x="135" y="'+Math.max(10,materialY-8)+'" fill="#ffffff" text-anchor="middle" font-size="10">平均料面 '+(top>=0?'+':'')+num(top,2)+'m</text></svg>'+
 '<div class="muted">基准高 '+num(datum,2)+'m · 测得平均料高 '+num(b.height,2)+'m · 地面以下 '+num(pit,2)+'m</div><p style="color:#f1c88d;font-size:11px;margin-top:5px">'+esc(b.structureStatus)+'</p></div>';
}
$('cutaway').onclick=()=>{cutaway=!cutaway;$('cutaway').classList.toggle('active',cutaway);$('cutaway').textContent=cutaway?'恢复完整挡墙':'剖切挡墙';buildScene(false)};

function planName(b){return cfg.plan?.[b.zone]?.bins?.find(a=>a.id===b.id)?.name||''}
function renderPlan(){
 let layer=$('planLayer');if(!layer)return;let plan=cfg.plan?.[zone];if(!plan||!Array.isArray(plan.bins)||!Array.isArray(plan.areas)||!Number.isFinite(plan.width)||!Number.isFinite(plan.height)){
   const bs=bins(),z0=Math.min(...bs.map(b=>b.z)),x0=Math.min(...bs.map(b=>b.x)),mx=Math.max(...bs.map(b=>b.x+size(b)[0])),mz=Math.max(...bs.map(b=>b.z+size(b)[1])),f=22,k=900/Math.max(1,mx-x0);
   plan={width:960,height:(mz-z0)*k+95,version:'尺寸示意（导入现场V3配置查看原图）',bins:bs.map(b=>({id:b.id,name:b.name,x:30+(b.x-x0)*k,y:45+(b.z-z0)*k,w:size(b)[0]*k,h:size(b)[1]*k})),areas:[{id:'furnace',name:'炉台作业平台',x:30,y:zone==='V'?8:45+(mz-z0)*k+3,w:900,h:f}]}
 }
 const validRect=a=>a&&[a.x,a.y,a.w,a.h].every(Number.isFinite)&&a.w>0&&a.h>0;
 let body=plan.areas.filter(validRect).map(a=>'<g><rect x="'+a.x+'" y="'+a.y+'" width="'+a.w+'" height="'+a.h+'" fill="'+(a.id==='furnace'?'#c5d8df':a.id==='forklift'?'#dce5e7':'#e5e8e7')+'" stroke="#53666a" stroke-width="1.5"/><text x="'+(a.x+a.w/2)+'" y="'+(a.y+a.h/2+5)+'" font-size="'+(a.id==='furnace'?17:13)+'" fill="#193c44" text-anchor="middle" font-weight="700">'+esc(a.name)+'</text></g>').join('');
 for(let a of plan.bins.filter(validRect)){const b=cfg.bins.find(b=>b.id===a.id);if(!b)continue;let width=a.w,fs=Math.min(16,Math.max(10,width/6)),lines=[],word=String(a.name||b.name),per=Math.max(3,Math.floor((width-8)/(fs*.92)));for(let i=0;i<word.length;i+=per)lines.push(word.slice(i,i+per));lines=lines.slice(0,5);
  let middle=a.y+a.h/2,dy=fs+2,first=middle-(lines.length+1)*dy/2;
  body+='<g class="plan-bin" tabindex="0" data-bin="'+esc(b.id)+'" role="button" aria-label="'+esc(b.id+' '+word)+'"><title>'+esc(b.id+' '+word+' · '+num(calc(b),2)+'t')+'</title><rect x="'+a.x+'" y="'+a.y+'" width="'+a.w+'" height="'+a.h+'" fill="'+(selected===b.id?'#cce4d7':'#fcfcfa')+'" stroke="'+(selected===b.id?'#087861':'#333e40')+'" stroke-width="'+(selected===b.id?3:1.6)+'"/><text x="'+(a.x+width/2)+'" y="'+first+'" text-anchor="middle" font-size="'+(fs+2)+'" font-weight="750" fill="#163f45">'+esc(b.id.replace(/^[VH]-/,''))+'#</text>'+lines.map((l,i)=>'<text x="'+(a.x+width/2)+'" y="'+(first+(i+1)*dy)+'" text-anchor="middle" font-size="'+fs+'" fill="#293b3c">'+esc(l)+'</text>').join('')+'<text x="'+(a.x+width/2)+'" y="'+(first+(lines.length+1)*dy)+'" text-anchor="middle" font-size="'+fs+'" fill="#087861">'+num(calc(b),1)+'t</text></g>';
 }
 layer.innerHTML='<svg role="img" aria-label="炉料堆放平面核对图" viewBox="0 0 '+plan.width+' '+plan.height+'" preserveAspectRatio="xMidYMid meet">'+body+'</svg>';
 layer.querySelectorAll('[data-bin]').forEach(el=>{el.onclick=()=>select(el.dataset.bin);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(el.dataset.bin)}}});
 $('mapCaption').textContent='原图核对 · '+(zone==='V'?'炉台位于图上方':'炉台位于图下方')+' · '+(plan.version||'');
}
$('planMode').onclick=()=>{spin=false;$('spin').classList.remove('active');resetCamera('plan')};

if(sharedEnabled)setupShared();else setup();setZone(zone,true);renderAdmin(true);showLayoutAlert();if(typeof location!=='undefined'&&['#admin','#inventory'].includes(location.hash))showTab(location.hash.slice(1),true);

