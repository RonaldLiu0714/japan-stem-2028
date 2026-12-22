'use strict';
const {research,routes,syllabus,calendar,tuition=[],areas=[],langSchools=[],mapData={}}=JSON.parse(document.querySelector('#db').textContent);
const view=document.querySelector('#view'), nav=document.querySelector('nav');
const tabs={home:'升學首頁',overview:'院校總覽',details:'入試詳表',stats:'歷年人數',docs:'出願文件',schedule:'日程與時間軸',eju:'EJU 考綱',schools:'語言學校',map:'地圖',saved:'我的備考',sources:'官方來源'};
const NAV_GROUPS=[['總覽',['home','overview','details']],['備考工具',['stats','docs','schedule','eju']],['赴日生活',['schools','map']],['個人管理',['saved','sources']]];
const fields={unit:'招生單位與分流',route:'入試途徑',year:'入學年度',field:'專業方向',eligibility:'出願資格與預審',eju:'EJU 採認與場次',english:'英語成績與送分',selection:'選拔流程與校內考',quota:'名額、統計與併願',deadline:'出願與手續期限',match:'選科核對'};
const TAG_ORDER=['機械','電氣電子','情報','通信','半導體','材料','物理・應用物理','化學','控制・系統','航空','跨域・入學後分流','其他'];
const TAGS=TAG_ORDER.filter(t=>routes.some(r=>(r.tags||[]).includes(t)));
const TIERS={reach:'衝刺',main:'主攻',safe:'保底',applied:'已出願'};
const LEVELS=['未學','待加強','已熟練'];
const SCORE_FIELDS=[['jp','日本語 讀解＋聽解・聽讀解',400],['jpw','日本語 記述',50],['math','數學 Course 2',200],['phy','物理',100],['chem','化學',100]];
const PART_NAMES={jp:'日語讀聽',jpw:'記述',math:'數學',phy:'物理',chem:'化學'};
const WEIGHT_META=[['juku','離私塾距離'],['env','治安與安靜'],['intl','國際化程度'],['cost9m','9 個月性價比'],['flex','管理彈性'],['eju','EJU／面試輔導']];
const DEFAULT_WEIGHTS={juku:25,env:20,intl:20,cost9m:15,flex:10,eju:10};
const WEIGHT_PRESETS=[
 ['平衡推薦',{juku:25,env:20,intl:20,cost9m:15,flex:10,eju:10}],
 ['私塾刷題衝刺',{juku:35,env:10,intl:5,cost9m:15,flex:25,eju:10}],
 ['高國際化安靜派',{juku:10,env:30,intl:35,cost9m:10,flex:5,eju:10}],
 ['預算性價比',{juku:20,env:15,intl:10,cost9m:35,flex:10,eju:10}]
];
const NAT_PARTS=[['cn','中'],['twHk','台港'],['kr','韓'],['sea','東南亞'],['west','歐美']];
const schools=[...new Set(routes.map(r=>r.school))];
const byId=new Map(routes.map(r=>[r.id,r]));
const tuitionBy=new Map(tuition.map(t=>[t.school,t]));
const schoolById=new Map(langSchools.map(s=>[s.id,s]));
const areaByName=new Map(areas.map(a=>[a.name,a]));
const isClosed=r=>r.match==='停招'||r.match==='不適用';
// 搜尋只比對人看得到的文字欄位，避免輸入「http」「school」之類字串時誤中網址、ID 或欄位名。
const SEARCH_KEYS=['school','unit','route','year','status','field','eligibility','eju','english','selection','quota','deadline','match','applyWave'];
const searchText=new Map(routes.map(r=>[r.id,SEARCH_KEYS.map(k=>r[k]??'').concat(r.tags||[],(r.sources||[]).map(s=>s.title)).join(' ').toLowerCase()]));
const closed2028=new Map();
routes.filter(r=>r.year===2028&&isClosed(r)).forEach(r=>closed2028.set(r.school,[...(closed2028.get(r.school)||[]),r]));
const q=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(url,title)=>/^https?:\/\//.test(url||'')?'<a target="_blank" rel="noopener" href="'+esc(url)+'">'+esc(title)+'</a>':esc(title);
const options=(arr,value)=>arr.map(x=>'<option '+(x===value?'selected ':'')+'value="'+esc(x)+'">'+esc(x)+'</option>').join('');
const sel=(id,label,arr,value='')=>'<select id="'+id+'" aria-label="'+esc(label)+'"><option value="">'+esc(label)+'</option>'+options([...new Set(arr.filter(Boolean))],value)+'</select>';
const btn=(action,id,title,on=false,cls='')=>'<button '+(cls?'class="'+cls+'" ':'')+'data-action="'+action+'" data-id="'+esc(id)+'" aria-pressed="'+on+'">'+esc(title)+'</button>';
const badge=(status,label)=>'<span class="tag '+status+'">'+esc(label)+'</span>';
const tag=r=>badge(r.certainty,r.year+' 入學 · '+r.status.replace('2028 ',''));
const chips=r=>(r.tags||[]).map(t=>'<span class="chip">'+esc(t)+'</span>').join('');
const source=s=>link(s.url,s.title)+' <small>'+esc([s.section,s.checked].filter(Boolean).join(' · '))+'</small>';
const sourceList=r=>r.sources.map(source).join('<br>');
const section=(title,text='',extra='')=>'<div class="page-head"><div><h2>'+title+'</h2>'+(text?'<p class="muted">'+text+'</p>':'')+'</div>'+(extra?'<div>'+extra+'</div>':'')+'</div>';
const yen=n=>Number(n).toLocaleString('ja-JP')+' 日圓';
const fourYear=t=>t.entrance+t.annual*4;
const stars=n=>'★'.repeat(n)+'☆'.repeat(5-n);
const WAVES=['第1批：6–9月（夏秋早鳥）','第2批：10–11月（秋季先發）','第3批：12–1月（冬季主力）','第4批：1月底–2月（共通テスト後）','時期待公布'];
const waveCls=w=>!w?'w0':w.startsWith('第1批')?'w1':w.startsWith('第2批')?'w2':w.startsWith('第3批')?'w3':w.startsWith('第4批')?'w4':'w0';
const waveBadge=r=>r.applyWave&&!isClosed(r)?'<span class="wave '+waveCls(r.applyWave)+'">'+esc(r.applyWave)+'</span>':'';
let tab='',comp=[],mobileId='',focusId='',subject=syllabus[0]?.subject||'日本語',selTags=new Set(),hideClosed=true,overviewMode='cards',schoolComp=[],selectedArea='';

/* ---------- 個人狀態（localStorage + JSON 備份） ---------- */
const storageKey='jp-stem-2028.v1';
const isIsoDate=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s};
const blank=()=>({version:2,papers:[],favorites:[],syl:{},tiers:{},notes:{},scores:{},schoolFavs:[],schoolNotes:{},schoolWeights:{...DEFAULT_WEIGHTS},budgetPick:{school:'',uni:''},customEvents:[],doneEvents:[]});
function validState(data){
 if(!data||![1,2].includes(data.version)||!Array.isArray(data.favorites))throw Error('format');
 const known=new Set(syllabus.map(i=>i.id)),schoolSet=new Set(schools),s=blank();
 if(Array.isArray(data.papers))s.papers=data.papers.filter(k=>typeof k==='string'&&byId.has(k.split(':')[0]));
 s.favorites=[...new Set(data.favorites.filter(id=>byId.has(id)))];
 if(data.version===1){if(!Array.isArray(data.done))throw Error('format');data.done.forEach(id=>{if(known.has(id))s.syl[id]=2})}
 else for(const [id,v] of Object.entries(data.syl||{}))if(known.has(id)&&(v===1||v===2))s.syl[id]=v;
 for(const [id,v] of Object.entries(data.tiers||{}))if(byId.has(id)&&TIERS[v])s.tiers[id]=v;
 for(const [id,v] of Object.entries(data.notes||{}))if(byId.has(id)&&typeof v==='string'&&v.trim())s.notes[id]=v.slice(0,2000);
 for(const [k,max] of [...SCORE_FIELDS.map(f=>[f[0],f[2]]),['toefl',6]]){const raw=data.scores?.[k];const v=Number(raw);if(raw!==''&&raw!=null&&Number.isFinite(v)&&v>=0&&v<=max)s.scores[k]=v}
 if(Array.isArray(data.schoolFavs))s.schoolFavs=[...new Set(data.schoolFavs.filter(id=>schoolById.has(id)))];
 for(const [id,v] of Object.entries(data.schoolNotes||{}))if(schoolById.has(id)&&typeof v==='string'&&v.trim())s.schoolNotes[id]=v.slice(0,2000);
 for(const [k] of WEIGHT_META){const v=Number(data.schoolWeights?.[k]);if(Number.isFinite(v)&&v>=0&&v<=50)s.schoolWeights[k]=Math.round(v)}
 if(data.budgetPick){
  if(schoolById.has(data.budgetPick.school))s.budgetPick.school=data.budgetPick.school;
  if(tuitionBy.has(data.budgetPick.uni))s.budgetPick.uni=data.budgetPick.uni;
 }
 if(Array.isArray(data.customEvents)){
  const seenCe=new Set();
  for(const item of data.customEvents){
   if(!item||typeof item!=='object')continue;
   const id=typeof item.id==='string'?item.id.trim().slice(0,64):'';
   const title=typeof item.title==='string'?item.title.trim().slice(0,120):'';
   if(!id||seenCe.has(id)||!isIsoDate(item.date)||!title)continue;
   seenCe.add(id);
   const type=typeof item.type==='string'&&item.type.trim()?item.type.trim().slice(0,24):'其他';
   const school=typeof item.school==='string'&&schoolSet.has(item.school)?item.school:'個人行程';
   const note=typeof item.note==='string'?item.note.trim().slice(0,500):'';
   s.customEvents.push({id,date:item.date,type,school,title,note});
   if(s.customEvents.length>=500)break;
  }
  s.customEvents.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 }
 if(Array.isArray(data.doneEvents)){
  s.doneEvents=[...new Set(data.doneEvents.filter(k=>typeof k==='string'&&k.length>0&&k.length<=240))];
 }
 return s;
}
let state;
try{state=validState(JSON.parse(localStorage.getItem(storageKey)))}catch{state=blank()}
function notice(msg){q('#notice').textContent=msg;clearTimeout(notice.timer);notice.timer=setTimeout(()=>q('#notice').textContent='',3500)}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify(state))}catch{notice('瀏覽器未能儲存，請匯出備份。')}}

/* ---------- 分數門檻對照 ---------- */
const hasScores=()=>SCORE_FIELDS.some(([k])=>state.scores[k]!=null);
function judge(r){
 if(!r.thresholds||!hasScores())return null;
 const alts=r.thresholds.map(alt=>{const rows=alt.map(c=>{const missing=c.parts.filter(p=>state.scores[p]==null);const got=c.parts.reduce((a,p)=>a+(state.scores[p]||0),0);return {...c,got,missing,gap:Math.max(0,c.min-got)}});return {rows,ok:rows.every(x=>!x.gap&&!x.missing.length),gap:rows.reduce((a,x)=>a+x.gap,0)}});
 return alts.find(a=>a.ok)||alts.sort((a,b)=>a.gap-b.gap)[0];
}
function judgeBadge(r){
 if(!r.thresholds)return '';
 const j=judge(r);if(!j)return '<span class="badge">有分數門檻・到「我的備考」輸入分數</span>';
 if(j.ok)return '<span class="badge ok">EJU 門檻已達標'+(r.thresholdsPartial?'（部分條件需人工核對）':'')+'</span>';
 const gaps=j.rows.filter(x=>x.gap&&!x.missing.length);
 if(!gaps.length)return '<span class="badge">缺 '+esc([...new Set(j.rows.flatMap(x=>x.missing.map(p=>PART_NAMES[p])))].join('、'))+' 分數</span>';
 return '<span class="badge gap">尚差 '+gaps.map(x=>esc(x.label)+' '+x.gap+' 分').join('；')+'</span>';
}
function thresholdText(r){
 if(!r.thresholds)return '要項未列明數字門檻，或尚未結構化。';
 return r.thresholds.map(alt=>alt.map(c=>{const full=c.parts.every(p=>state.scores[p]!=null);const got=c.parts.reduce((a,p)=>a+(state.scores[p]||0),0);return esc(c.label)+' ≥ '+c.min+(full?'（你 '+got+(got>=c.min?' ✓':' ✗')+'）':'')}).join('，')).join('<br>或　');
}
function tuitionText(s){
 const t=tuitionBy.get(s);if(!t)return '官方資料待確認';
 return yen(t.annual)+'／年（'+esc(t.basis)+(t.applies?'，'+esc(t.applies):'')+'）；入學金 '+yen(t.entrance)+'；四年估算 '+yen(fourYear(t))+(t.note?'。'+esc(t.note):'')+(t.url?' '+link(t.url,'官方公告'):'');
}
function warn(r){
 if(r.year===2028)return (r.events.length||isClosed(r))?'':'<p class="meta">此預告尚未列完整出願日程，請另查 2028 年度募集要項。</p>';
 if(r.excludeProjection)return '<p class="warn">⚠ 此途徑在 2028 年度已有停招／變更預告，此 '+esc(r.year)+' 紀錄不再適用。</p>';
 if(!closed2028.has(r.school)||r.route.includes('一般選抜'))return '';
 const related=closed2028.get(r.school).filter(c=>c.unit==='全学部'||r.unit.startsWith(c.unit.split(' ')[0]));
 if(!related.length)return '';
 return '<p class="soft-warn">注意：'+esc(r.school)+' 另有 2028 停招／改制預告（'+esc(related.map(c=>c.unit).join('、'))+'），請核對適用範圍。</p>';
}

/* ---------- 卡片、詳表、比較 ---------- */
function act(r,cls=''){return '<div class="actions">'+btn('fav',r.id,state.favorites.includes(r.id)?'已收藏':'收藏',state.favorites.includes(r.id),cls)+btn('compare',r.id,comp.includes(r.id)?'移出比較':'加入比較',comp.includes(r.id),cls)+'</div>'}
function spec(r){
 const extra=[['出願批次與節奏',(r.applyWave?waveBadge(r)+' ':'')+esc(r.applyHint||'')],['研究方向標籤',chips(r)],['EJU 場次（依文字推定）',esc(r.ejuSessions?.length?r.ejuSessions.join('／'):'要項文字未標明，請核對原文')],['分數門檻對照',thresholdText(r)],['留學生學費估算',tuitionText(r.school)]];
 return warn(r)+resources(r)+'<dl class="spec">'+Object.entries(fields).map(([k,title])=>'<dt>'+title+'</dt><dd>'+esc(r[k]||'官方資料待確認')+'</dd>').join('')+extra.map(([t,v])=>'<dt>'+t+'</dt><dd>'+v+'</dd>').join('')+'</dl><b>官方依據</b><div>'+sourceList(r)+'</div>';
}
function card(r){
 const t=tuitionBy.get(r.school);
 const accent=isClosed(r)?' closed':r.match==='科目吻合'?' match-ok':r.match==='需要追加準備'?' match-extra':'';
 const jb=judgeBadge(r);
 return '<article class="card'+accent+'"><div class="card-top">'+tag(r)+waveBadge(r)+'</div>'
 +'<h3>'+esc(r.school)+'</h3><div class="card-unit">'+esc(r.unit)+'</div><p class="card-route">'+esc(r.route)+'</p>'
 +'<div class="card-chips">'+chips(r)+'</div>'
 +'<div class="card-facts">'
 +'<div><span>選科核對</span><strong>'+esc(r.match)+'</strong></div>'
 +'<div><span>EJU 場次（推定）</span><strong>'+esc(r.ejuSessions?.length?r.ejuSessions.join('／'):'見詳表')+'</strong></div>'
 +(t?'<div><span>留學生年學費</span><strong>'+yen(t.annual)+'</strong></div>':'')
 +(r.applyHint&&!isClosed(r)?'<div><span>出願節奏</span><strong>'+esc(r.applyHint)+'</strong></div>':t?'<div><span>四年估算</span><strong>'+yen(fourYear(t))+'</strong></div>':'')
 +'</div>'
 +(jb?'<div class="card-badges">'+jb+'</div>':'')
 +warn(r)
 +'<div class="card-foot">'+btn('detail',r.id,'入試詳表',false,'btn-soft btn-sm')+act(r,'btn-sm')+'</div></article>';
}
function overviewTable(rs){
 return '<div class="scroll"><table class="mini"><thead><tr><th>院校與招生單位</th><th>入試途徑</th><th>年度／批次</th><th>選科與門檻</th><th>年學費</th><th>操作</th></tr></thead><tbody>'+rs.map(r=>{
  const t=tuitionBy.get(r.school),fav=state.favorites.includes(r.id);
  return '<tr class="'+(fav?'fav':'')+'"><td><b>'+esc(r.school)+'</b><br><small>'+esc(r.unit)+'</small></td><td>'+esc(r.route)+'<br>'+chips(r)+'</td><td>'+tag(r)+'<br>'+waveBadge(r)+'</td><td><span class="tag">'+esc(r.match)+'</span>'+(r.thresholds?'<br>'+judgeBadge(r):'')+'</td><td style="white-space:nowrap">'+(t?yen(t.annual):'—')+'</td><td><div class="actions">'+btn('detail',r.id,'詳表',false,'btn-soft btn-sm')+btn('fav',r.id,fav?'已收藏':'收藏',fav,'btn-sm')+btn('compare',r.id,comp.includes(r.id)?'移出':'比較',comp.includes(r.id),'btn-sm')+'</div></td></tr>';
 }).join('')+'</tbody></table></div>';
}
function comparison(){
 const rs=comp.map(id=>byId.get(id));
 if(!rs.length)return '<p class="note">從途徑卡片加入比較，最多可同時核對三條途徑。</p>';
 if(!comp.includes(mobileId))mobileId=comp[0];
 const table='<div class="scroll"><table class="mini"><thead><tr><th>途徑</th><th>出願批次／期限</th><th>年學費</th><th>四年估算（含入學金）</th><th>EJU 門檻</th></tr></thead><tbody>'+rs.map(r=>{const t=tuitionBy.get(r.school);return '<tr><td><b>'+esc(r.school)+'</b><br><small>'+esc(r.unit+' · '+r.year)+'</small></td><td>'+waveBadge(r)+'<br><small>'+esc(r.applyHint||r.deadline||'')+'</small></td><td style="white-space:nowrap">'+(t?yen(t.annual):'待確認')+'</td><td style="white-space:nowrap">'+(t?yen(fourYear(t)):'—')+'</td><td>'+(judgeBadge(r)||'未列門檻')+'</td></tr>'}).join('')+'</tbody></table></div>';
 return '<h3>途徑比較（'+rs.length+'/3）</h3>'+table+'<select class="mobile" id="mobileCompare" aria-label="選擇比較欄">'+rs.map(r=>'<option value="'+r.id+'" '+(r.id===mobileId?'selected':'')+'>'+esc(r.school+' · '+r.unit+' · '+r.year)+'</option>').join('')+'</select><div class="compare">'+rs.map(r=>'<article class="panel '+(r.id===mobileId?'':'inactive')+'"><div class="bar">'+tag(r)+btn('compare',r.id,'移出比較',true,'btn-sm')+'</div><h3>'+esc(r.school)+'</h3>'+spec(r)+'</article>').join('')+'</div>';
}

/* ---------- 院校總覽 ---------- */
function indexPage(){
 const alerts=routes.filter(r=>r.year===2028&&(r.match==='停招'||r.unit.includes('半導体システムプログラム')));
 const modeToggle='<div class="seg" role="group" aria-label="檢視模式">'+btn('viewmode','cards','卡片檢視',overviewMode==='cards')+btn('viewmode','table','精簡表',overviewMode==='table')+'</div>';
 view.innerHTML=(alerts.length?'<aside class="announcements"><strong>2028 招生變更</strong>'+alerts.map(r=>btn('detail',r.id,r.school+' · '+r.unit)).join('')+'</aside>':'')
 +section('院校總覽','依招生單位與入學年度查閱。先核對科目與出願批次，再確認資格、送分與期限。',modeToggle)
 +'<div class="filter-panel">'
 +'<div class="filter-head"><strong>篩選與排序</strong>'+btn('reset','','重設篩選',false,'btn-ghost btn-sm')+'</div>'
 +'<div class="filters"><input id="search" type="search" aria-label="搜尋途徑" placeholder="搜尋學校、學系或科目">'+sel('school','全部院校',schools)+sel('wave','全部出願批次',WAVES)+sel('status','全部狀態',routes.map(r=>r.status))+sel('kind','全部途徑',routes.map(r=>r.route))+'</div>'
 +'<div class="chips" role="group" aria-label="專業方向標籤，可複選"><span class="muted">專業方向</span>'+TAGS.map(t=>btn('tag',t,t,selTags.has(t),'chipbtn')).join('')+btn('cleartags','','清除',false,'chipbtn ghost')+'</div>'
 +'<div class="filters"><label><input type="checkbox" id="hideClosed" '+(hideClosed?'checked':'')+'> 隱藏 2028 停招／不適用</label><label><input type="checkbox" id="onlyPass"> 只看 EJU 門檻已達標</label>'+sel('session','EJU 場次（全部）',['含 11 月場','僅標明 6 月','未標明場次'])+sel('sort','排序：預設院校',['依出願時間（早→晚）','依年學費（低→高）'])+'</div>'
 +'<details class="adv-filter"><summary>進階關鍵字（專業方向・EJU・英語・校內考）</summary><div class="filters">'+[['field','專業方向'],['eju','EJU 條件'],['english','英語條件'],['selection','校內考']].map(([id,t])=>'<input id="'+id+'" type="search" aria-label="'+t+'" placeholder="'+t+'關鍵字">').join('')+'</div></details>'
 +'</div><div id="result"></div>';
 function filter(){
  hideClosed=q('#hideClosed').checked;
  const kw=q('#search').value.trim().toLowerCase(),ses=q('#session').value,pass=q('#onlyPass').checked,wv=q('#wave').value,srt=q('#sort').value;
  let rs=routes.filter(r=>(!hideClosed||!isClosed(r))&&(!q('#school').value||r.school===q('#school').value)&&(!wv||r.applyWave===wv)&&(!q('#kind').value||r.route===q('#kind').value)&&(!q('#status').value||r.status===q('#status').value)
   &&(!selTags.size||(r.tags||[]).some(t=>selTags.has(t)))
   &&(!ses||(ses==='含 11 月場'?r.ejuSessions.includes('11月'):ses==='僅標明 6 月'?r.ejuSessions.includes('6月')&&!r.ejuSessions.includes('11月'):!r.ejuSessions.length))
   &&(!pass||judge(r)?.ok)
   &&searchText.get(r.id).includes(kw)&&['field','eju','english','selection'].every(k=>String(r[k]).toLowerCase().includes(q('#'+k).value.trim().toLowerCase())));
  if(srt==='依出願時間（早→晚）')rs=[...rs].sort((a,b)=>(a.applyOrder??99)-(b.applyOrder??99));
  else if(srt==='依年學費（低→高）')rs=[...rs].sort((a,b)=>(tuitionBy.get(a.school)?.annual??9e9)-(tuitionBy.get(b.school)?.annual??9e9));
  q('#result').innerHTML='<div class="bar"><p class="muted">顯示 <b>'+rs.length+'</b> 條途徑'+(pass&&!hasScores()?'（尚未於「我的備考」輸入分數）':'')+'</p>'+btn('goto','details','查看比較（'+comp.length+'）',false,comp.length?'btn-primary btn-sm':'btn-sm')+'</div>'
   +(rs.length?(overviewMode==='table'?overviewTable(rs):'<div class="grid">'+rs.map(card).join('')+'</div>'):'<p class="note">沒有符合條件的入試途徑，請放寬篩選或點選「重設篩選」。</p>');
 }
 view.oninput=filter;filter();
}
function details(){view.innerHTML=section('各校入試詳表','點擊院校展開全部入試紀錄，或從總覽加入最多三條途徑並排核對。')+comparison()+schools.map(s=>{const rs=routes.filter(r=>r.school===s),t=tuitionBy.get(s);return '<details class="school-acc" '+(byId.get(focusId)?.school===s?'open':'')+'><summary><span>'+esc(s)+'</span><span class="acc-meta">'+rs.length+' 條紀錄'+(t?' · 年學費 '+yen(t.annual):'')+'</span></summary>'+rs.map(r=>'<details id="rec-'+r.id+'" '+(r.id===focusId?'open':'')+'><summary><span>'+tag(r)+' '+esc(r.unit+' ／ '+r.route)+'</span></summary>'+act(r,'btn-sm')+spec(r)+'</details>').join('')+'</details>'}).join('')}

/* ---------- 日程、時間軸、.ics ---------- */
/*calendar*/
/*research*/
function eju(){
 const subjects=[...new Set(syllabus.map(i=>i.subject))];
 view.innerHTML=section('EJU 考綱','日本語 125 分鐘，讀解與聽解・聽讀解合計 0–400 分，記述另計 0–50 分。數學 80 分鐘，理科兩科合計 80 分鐘，各計 0–200 分。理科三選二，與綜合科目不能併選。試題日語或英語依校方指定，日本語科限日語。 '+link((calendar.find(e=>e.school==='JASSO・EJU')||calendar[0])?.url,'JASSO 實施要項'))
 +'<div class="seg" role="group" aria-label="考綱科目">'+subjects.map(s=>{const all=syllabus.filter(i=>i.subject===s),m=all.filter(i=>state.syl[i.id]===2).length;return btn('subject',s,s+'（'+m+'/'+all.length+'）',subject===s)}).join('')+'</div>'
 +'<div class="filter-panel" style="margin-top:12px"><div class="filters"><input type="search" id="keyword" aria-label="搜尋考綱" placeholder="輸入日文或中文細目"><select id="level" aria-label="掌握程度"><option value="">全部程度</option>'+LEVELS.map((l,i)=>'<option value="'+i+'">只看'+l+'</option>').join('')+'</select><label><input type="checkbox" id="changed"> 只看已核改版</label></div></div><div id="sylSummary"></div><div id="checklist"></div>';
 const lv=i=>state.syl[i.id]||0;
 function updateSummary(){
  const all=syllabus.filter(i=>i.subject===subject),m=all.filter(i=>lv(i)===2).length,w=all.filter(i=>lv(i)===1).length;
  const subBtn=[...document.querySelectorAll('button[data-action="subject"]')].find(b=>b.dataset.id===subject);
  if(subBtn)subBtn.textContent=subject+'（'+m+'/'+all.length+'）';
  q('#sylSummary').innerHTML='<div class="syl-summary"><div><span class="badge ok">已熟練 '+m+'</span> <span class="tag old">待加強 '+w+'</span> <span class="tag history">未學 '+(all.length-m-w)+'</span></div><progress value="'+m+'" max="'+all.length+'"></progress></div>';
 }
 function refresh(){
  updateSummary();
  const all=syllabus.filter(i=>i.subject===subject),L=q('#level').value;
  const rs=all.filter(i=>(!q('#changed').checked||i.change)&&(L===''||lv(i)===+L)&&(i.ja+' '+i.zh).toLowerCase().includes(q('#keyword').value.trim().toLowerCase()));
  q('#checklist').innerHTML=rs.map(i=>'<div class="item"><select class="lv lv'+lv(i)+'" data-syl="'+i.id+'" aria-label="掌握程度：'+esc(i.zh)+'">'+LEVELS.map((l,n)=>'<option value="'+n+'" '+(lv(i)===n?'selected':'')+'>'+l+'</option>').join('')+'</select><details><summary><span>'+esc(i.zh)+'<small lang="ja">'+esc(i.ja)+'</small></span></summary><p class="meta">'+esc(i.version)+' · PDF 第 '+esc(i.page)+' 頁</p>'+(i.note?'<p>'+esc(i.note)+'</p>':'')+(i.change?'<p class="note">'+esc(i.change)+'</p>':'')+'<div class="actions">'+link(i.url,'正式考綱')+(i.change&&i.revisionSource?link(i.revisionSource,'修訂依據'):'')+(i.sample?link(i.sample,'官方題目'):'')+'</div></details></div>').join('')+(rs.length?'':'<p class="note">沒有符合的細目。</p>');
 }
 view.oninput=e=>{
  if(e.target.dataset.syl){
   const id=e.target.dataset.syl,v=+e.target.value;
   if(v)state.syl[id]=v;else delete state.syl[id];
   persist();
   e.target.className='lv lv'+v;
   if(q('#level').value==='')updateSummary();
   else refresh();
   return;
  }
  refresh();
 };
 refresh();
}

/* ---------- 東京語言學校（方案 2：權重評分 + 生活圈決策台） ---------- */
function weightedScore(s){
 const w=state.schoolWeights,keys=WEIGHT_META.map(x=>x[0]),sum=keys.reduce((a,k)=>a+(w[k]||0),0);
 if(!sum)return Math.round(keys.reduce((a,k)=>a+s.ratings[k],0)/(keys.length*5)*100);
 return Math.round(keys.reduce((a,k)=>a+(s.ratings[k]/5)*(w[k]||0),0)/sum*100);
}
function natBar(n){
 return '<div class="natbar" title="'+esc(n.summary)+'">'+NAT_PARTS.map(([k,l])=>'<i class="n-'+k+'" style="width:'+n[k]+'%" title="'+l+' '+n[k]+'%"></i>').join('')+'</div><div class="nat-legend">'+NAT_PARTS.map(([k,l])=>'<span><i class="n-'+k+'"></i>'+l+' '+n[k]+'%</span>').join('')+'</div>';
}
function schoolCompareHtml(){
 const rs=schoolComp.map(id=>schoolById.get(id)).filter(Boolean);
 if(!rs.length)return '';
 const rows=[
  ['加權總分',s=>'<b class="score-pill">'+weightedScore(s)+' 分</b>'],
  ['生活圈／車站',s=>esc(s.area)+' · '+esc(s.station)],
  ['離私塾距離',s=>esc(s.location.juku)],
  ['治安與噪音',s=>esc(s.location.safety)+' / '+esc(s.location.noise)],
  ['國籍比例',s=>natBar(s.nationality)+'<small>'+esc(s.nationality.summary)+'</small>'],
  ['首年學費',s=>yen(s.tuition.firstYear)],
  ['9 個月實付估算',s=>'<b>'+yen(s.tuition.nineMonthEst)+'</b>'],
  ['半年繳／退費',s=>(s.tuition.semiAnnual?'<span class="badge ok">支援半年繳／分期</span> ':'<span class="badge">多為年繳／課程繳</span> ')+esc(s.tuition.refundRule)],
  ['獎學金',s=>esc(s.scholarships)],
  ['管理風格',s=>'<b>'+esc(s.management.level)+'</b> · '+esc(s.management.note)],
  ['EJU／面試輔導',s=>esc(s.ejuSupport.note)],
  ['優點',s=>esc(s.reputation.pros)],
  ['缺點／注意',s=>esc(s.reputation.cons)]
 ];
 return '<h3>語言學校並排比較（'+rs.length+'/3）</h3><div class="scroll"><table class="mini"><tr><th>項目</th>'+rs.map(s=>'<th>'+esc(s.name)+'<br>'+btn('scompare',s.id,'移出比較',true)+'</th>').join('')+'</tr>'+rows.map(([k,fn])=>'<tr><td><b>'+k+'</b></td>'+rs.map(s=>'<td>'+fn(s)+'</td>').join('')+'</tr>').join('')+'</table></div>';
}
function schoolCard(s){
 const fav=state.schoolFavs.includes(s.id),cmp=schoolComp.includes(s.id),sc=weightedScore(s);
 return '<article class="card"><div class="card-top"><span class="score-pill">加權 '+sc+' 分</span><div class="actions"><span class="tag">'+esc(s.area)+'</span><span class="tag old">管理：'+esc(s.management.level)+'</span></div></div>'
 +'<h3>'+esc(s.name)+'</h3><p class="card-route">'+esc(s.jaName)+' · '+esc(s.certified)+'</p>'
 +'<div class="card-facts"><div><span>9 個月實付估算</span><strong>'+yen(s.tuition.nineMonthEst)+'</strong></div><div><span>首年／入學金</span><strong>'+yen(s.tuition.firstYear)+'／'+yen(s.tuition.entrance)+'</strong></div><div style="grid-column:1/-1"><span>交通位置</span><strong>'+esc(s.station)+'</strong></div></div>'
 +natBar(s.nationality)+'<p class="meta">'+esc(s.nationality.summary)+'</p>'
 +'<div class="card-badges">'+(s.tuition.semiAnnual?'<span class="badge ok">半年繳／9 個月友善</span>':'<span class="badge">需確認分期與退費</span>')
 +(s.ejuSupport.hasEju?'<span class="badge ok">有 EJU 對策</span>':'<span class="badge">非 EJU 應試導向</span>')
 +(s.ejuSupport.hasScience?'<span class="badge ok">含理科講座</span>':'')
 +(s.ejuSupport.hasInterview?'<span class="badge">面試／理由書指導</span>':'')+'</div>'
 +'<p>'+esc(s.reputation.summary)+'</p>'
 +'<details><summary>完整評測、地點、退費與個人筆記</summary>'
 +'<dl class="spec">'
 +'<dt>私塾距離與通勤</dt><dd>'+esc(s.location.juku)+' '+esc(s.location.commute)+'</dd>'
 +'<dt>住房、治安與噪音</dt><dd>'+esc(s.location.housing)+' 治安：'+esc(s.location.safety)+' 噪音：'+esc(s.location.noise)+'</dd>'
 +'<dt>學費、半年繳與升學退費</dt><dd>'+esc(s.tuition.note)+' '+esc(s.tuition.refundRule)+'</dd>'
 +'<dt>獎學金</dt><dd>'+esc(s.scholarships)+'</dd>'
 +'<dt>授課品質與管理</dt><dd>'+esc(s.teaching)+'（管理：'+esc(s.management.level)+' — '+esc(s.management.note)+'）</dd>'
 +'<dt>EJU 與面試輔導</dt><dd>'+esc(s.ejuSupport.note)+'</dd>'
 +'<dt>優點 ／ 注意點</dt><dd>＋ '+esc(s.reputation.pros)+'<br>－ '+esc(s.reputation.cons)+'</dd>'
 +'</dl><p>'+s.sources.map(x=>link(x.url,x.title)+' <small>'+esc(x.checked)+'</small>').join('　')+'</p>'
 +'<label class="muted">個人筆記<textarea data-schoolnote="'+s.id+'" rows="2" placeholder="記錄代辦確認結果、獎學金條件、報名截止日…">'+esc(state.schoolNotes[s.id]||'')+'</textarea></label>'
 +'</details>'
 +'<div class="card-foot">'+btn('sfav',s.id,fav?'已收藏':'收藏',fav,'btn-sm')+btn('scompare',s.id,cmp?'移出比較':'加入比較',cmp,'btn-sm')+'</div></article>';
}
function schoolsPage(){
 view.innerHTML='<aside class="announcements"><strong>2027.7 入學批次提醒</strong><span>校內書類截止多落在 2026/12–2027/02（額滿即止）；考上 2028/04 大學實際僅讀 9 個月，優先核對半年繳與升學退費規定。若計畫併願早稻田外國學生入試（2027/06 出願），須於赴日前先報考 2027/06 EJU 並完成 6 月線上出願，9–10 月抵日後直接赴西早稻田面試。</span></aside>'
 +section('東京語言學校研究','依地理位置、私塾密度、國際化、9 個月實付成本、管理彈性與 EJU 輔導做加權評比，全部為東京入管優良校。')
 +'<div class="weights"><div class="bar" style="margin:0 0 8px"><h3>自訂權重評分器</h3><div class="actions"><span class="muted">一鍵情境：</span>'+WEIGHT_PRESETS.map(([name])=>btn('preset',name,name,false,'chipbtn')).join('')+'</div></div>'
 +'<div class="wgrid">'+WEIGHT_META.map(([k,label])=>'<label><span>'+label+'<b data-wval="'+k+'">'+(state.schoolWeights[k]??0)+'</b></span><input type="range" min="0" max="50" step="5" data-weight="'+k+'" value="'+(state.schoolWeights[k]??0)+'"></label>').join('')+'</div></div>'
 +'<details open><summary>東京 7 大生活圈速查（點擊卡片篩選該區域）</summary><div class="areas">'+areas.map(a=>'<button type="button" class="area-card" data-action="pickarea" data-id="'+esc(a.name)+'" aria-pressed="'+(selectedArea===a.name)+'"><b>'+esc(a.name)+'</b><small>私塾 '+stars(a.jukuDensity)+' · 治安 '+stars(a.safety)+' · 安靜 '+stars(a.noise)+'</small><span>月租：'+esc(a.rent)+'</span><span>通勤：'+esc(a.commute)+'</span><span class="muted">'+esc(a.summary)+'</span></button>').join('')+'</div></details>'
 +'<div class="filter-panel"><div class="filters"><input id="sSearch" type="search" aria-label="搜尋語言學校" placeholder="搜尋校名、車站、私塾或特色">'+sel('sArea','全部生活圈',areas.map(a=>a.name),selectedArea)+sel('sMgmt','全部管理風格',['寬鬆','適中','偏嚴','嚴格'])+'</div>'
 +'<div class="filters"><label><input type="checkbox" id="sSemi"> 半年繳／9 個月友善</label><label><input type="checkbox" id="sIntl"> 高國際化（陸生 ≤ 50%）</label><label><input type="checkbox" id="sSci"> 含理科 EJU 講座</label><label><input type="checkbox" id="sFav"> 只看已收藏</label></div></div>'
 +'<div id="schoolCompare"></div><div id="schoolList"></div>';
 function refresh(){
  selectedArea=q('#sArea').value;
  document.querySelectorAll('button[data-action="pickarea"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===selectedArea));
  const kw=q('#sSearch').value.trim().toLowerCase(),mg=q('#sMgmt').value,semi=q('#sSemi').checked,intl=q('#sIntl').checked,sci=q('#sSci').checked,fav=q('#sFav').checked;
  const list=langSchools.filter(s=>(!selectedArea||s.area===selectedArea)&&(!mg||s.management.level===mg)&&(!semi||s.tuition.semiAnnual)&&(!intl||s.nationality.cn<=50)&&(!sci||s.ejuSupport.hasScience)&&(!fav||state.schoolFavs.includes(s.id))&&(!kw||JSON.stringify(s).toLowerCase().includes(kw)))
   .sort((a,b)=>weightedScore(b)-weightedScore(a));
  q('#schoolCompare').innerHTML=schoolCompareHtml();
  q('#schoolList').innerHTML='<div class="bar"><p class="muted">顯示 <b>'+list.length+'</b>／'+langSchools.length+' 所（依目前權重由高至低排序）</p></div>'+(list.length?'<div class="grid">'+list.map(schoolCard).join('')+'</div>':'<p class="note">沒有符合條件的語言學校。</p>');
 }
 view.oninput=e=>{
  if(e.target.dataset.schoolnote){
   const v=e.target.value.trim();
   if(v)state.schoolNotes[e.target.dataset.schoolnote]=v.slice(0,2000);
   else delete state.schoolNotes[e.target.dataset.schoolnote];
   persist();
   return;
  }
  const w=e.target.dataset.weight;
  if(w){state.schoolWeights[w]=+e.target.value;const lbl=q('[data-wval="'+w+'"]');if(lbl)lbl.textContent=e.target.value;persist()}
  refresh();
 };
 refresh();
}

/* ---------- 我的備考：分數、志願漏斗、學費 ---------- */
function scoreSummary(){
 if(!hasScores())return '<p class="muted">尚未輸入分數。</p>';
 const rs=routes.filter(r=>r.thresholds&&!isClosed(r)),pass=rs.filter(r=>judge(r)?.ok);
 const group=list=>[...list.reduce((m,r)=>m.set(r.school,(m.get(r.school)||0)+1),new Map())].map(([s,n])=>esc(s)+'（'+n+'）').join('、')||'無';
 return '<p class="note">有數字門檻的 '+rs.length+' 條途徑中，已達標 '+pass.length+' 條：'+group(pass)+'<br>未達標或缺分：'+group(rs.filter(r=>!judge(r)?.ok))+'</p>';
}
function funnel(rs){
 const cols=[...Object.entries(TIERS),['','未分類']];
 return '<div class="funnel">'+cols.map(([k,name])=>{const items=rs.filter(r=>(state.tiers[r.id]||'')===k);return '<div class="col" data-tier-col="'+esc(k||'none')+'"><h4>'+name+'（'+items.length+'）</h4>'+items.map(r=>'<div class="fitem"><b>'+esc(r.school)+'</b><div>'+esc(r.unit)+'</div>'+tag(r)+judgeBadge(r)+'<select data-tier="'+r.id+'" aria-label="志願層級">'+cols.map(([v,n])=>'<option value="'+v+'" '+((state.tiers[r.id]||'')===v?'selected':'')+'>'+n+'</option>').join('')+'</select><textarea data-note="'+r.id+'" rows="3" aria-label="個人筆記" placeholder="過去問進度、志望理由書、TOEFL 送分紀錄…">'+esc(state.notes[r.id]||'')+'</textarea><div class="actions">'+btn('detail',r.id,'詳表',false,'btn-soft')+btn('fav',r.id,'移除收藏',true)+'</div></div>').join('')+'</div>'}).join('')+'</div>';
}
function tuitionTable(rs){
 const favSchools=new Set(rs.map(r=>r.school));
 const list=[...tuition].sort((a,b)=>fourYear(a)-fourYear(b));
 return '<div class="scroll"><table class="mini"><thead><tr><th>院校</th><th>年學費</th><th>依據／適用</th><th>四年估算（含入學金）</th></tr></thead><tbody>'+list.map(t=>'<tr class="'+(favSchools.has(t.school)?'fav':'')+'"><td>'+(favSchools.has(t.school)?'★ ':'')+esc(t.school)+'</td><td style="white-space:nowrap">'+yen(t.annual)+'</td><td>'+esc(t.basis)+(t.applies?'<br><small>'+esc(t.applies)+'</small>':'')+(t.url?'<br>'+link(t.url,'來源'):'')+'</td><td style="white-space:nowrap"><b>'+yen(fourYear(t))+'</b></td></tr>').join('')+'</tbody></table></div><p class="muted">估算＝入學金＋年學費×4，未含減免、獎學金與在學期間調整。★ 為已收藏院校。</p>';
}
function budgetHtml(){
 const favUni=state.favorites.map(id=>byId.get(id)?.school).find(s=>tuitionBy.has(s));
 const defSchool=schoolById.has(state.budgetPick.school)?state.budgetPick.school:(state.schoolFavs[0]||langSchools[0]?.id||'');
 const defUni=tuitionBy.has(state.budgetPick.uni)?state.budgetPick.uni:(favUni||tuition[0]?.school||'');
 const ls=schoolById.get(defSchool), ut=tuitionBy.get(defUni);
 if(!ls||!ut)return '';
 const total=ls.tuition.nineMonthEst+fourYear(ut);
 return '<div class="budget-box"><div class="filters"><label>東京語言學校（9 個月）<select id="budgetSchool">'+langSchools.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===defSchool?'selected':'')+'>'+esc(s.name)+'（9 個月約 '+yen(s.tuition.nineMonthEst)+'）</option>').join('')+'</select></label><label>目標大學（4 年）<select id="budgetUni">'+tuition.map(t=>'<option value="'+esc(t.school)+'" '+(t.school===defUni?'selected':'')+'>'+esc(t.school)+'（年 '+yen(t.annual)+'）</option>').join('')+'</select></label></div><div id="budgetResult" class="budget-total"><span>語校 9 個月 <b>'+yen(ls.tuition.nineMonthEst)+'</b> ＋ 入學金 <b>'+yen(ut.entrance)+'</b> ＋ 4 年學費 <b>'+yen(ut.annual*4)+'</b></span><b class="score-pill">總計 '+yen(total)+'</b></div><p class="muted" style="margin:8px 0 0">僅計校方學雜與入學金，未含東京生活費、私塾學費與獎學金減免。</p></div>';
}
function saved(){
 const rs=state.favorites.map(id=>byId.get(id)), sFavs=state.schoolFavs.map(id=>schoolById.get(id)).filter(Boolean);
 const backupActs='<div class="actions">'+btn('export','','匯出備考資料',false,'btn-soft btn-sm')+'<label class="btn btn-sm">匯入備份 <input type="file" id="restore" accept=".json" hidden></label></div>';
 view.innerHTML=section('我的備考與志願','備考組合：EJU 日本語、數學 Course 2、物理、化學及 TOEFL。所有資料只存在此瀏覽器，可隨時匯出備份。',backupActs)
 +'<div class="panel"><h3 style="margin-top:0">個人分數（模考或目標）</h3><div class="scores">'+SCORE_FIELDS.map(([k,l,max])=>'<label>'+l+'<input type="number" inputmode="numeric" min="0" max="'+max+'" step="1" data-score="'+k+'" value="'+(state.scores[k]??'')+'"><small>/ '+max+'</small></label>').join('')+'<label>TOEFL iBT（2026 新制 1–6）<input type="number" inputmode="decimal" min="1" max="6" step="0.5" data-score="toefl" value="'+(state.scores.toefl??'')+'"><small>/ 6</small></label></div>'
 +'<p class="muted">門檻只涵蓋要項列明數字的途徑；TOEFL 目前僅作紀錄（各校英語要求見詳表，新制分數勿自行換算）。</p><div id="scoreSummary">'+scoreSummary()+'</div></div>'
 +'<div class="panel"><div class="bar" style="margin:0 0 6px"><h3 style="margin:0">個人日程與待辦進度</h3>'+btn('goto','schedule','開啟個人日程表',false,'btn-soft btn-sm')+'</div><p class="muted" style="margin:0">已建立 <b>'+state.customEvents.length+'</b> 筆個人行程 · 已勾選完成 <b>'+state.doneEvents.length+'</b> 項日程（會隨 JSON 備份一併匯出與合併）。</p></div>'
 +'<div class="panel"><h3 style="margin-top:0">志願漏斗（'+rs.length+'）</h3>'+(rs.length?funnel(rs):'<p class="muted">在院校總覽點選「收藏」，即可在此分層為衝刺／主攻／保底並寫筆記。</p>')+'</div>'
 +'<div class="panel"><h3 style="margin-top:0">已收藏東京語言學校（'+sFavs.length+'）</h3>'+(sFavs.length?'<div class="grid">'+sFavs.map(s=>'<article class="card"><div class="card-top"><span class="score-pill">加權 '+weightedScore(s)+' 分</span><span class="tag">'+esc(s.area)+'</span></div><h3>'+esc(s.name)+'</h3><p>9 個月實付估算：<b>'+yen(s.tuition.nineMonthEst)+'</b></p><textarea data-schoolnote="'+s.id+'" rows="2" placeholder="語校備註…">'+esc(state.schoolNotes[s.id]||'')+'</textarea><div class="card-foot">'+btn('goto','schools','前往語校專欄',false,'btn-soft btn-sm')+btn('sfav',s.id,'移除收藏',true,'btn-sm')+'</div></article>').join('')+'</div>':'<p class="muted">在「語言學校」分頁點選「收藏」，即可在此對照預算與個人備註。</p>')+'</div>'
 +'<h3>留學總預算試算（語校 9 個月 ＋ 大學 4 年）</h3>'+budgetHtml()
 +'<div class="panel"><h3 style="margin-top:0">四年學費估算</h3>'+tuitionTable(rs)+'</div>'
 +'<div style="margin-top:20px">'+section('依研究方向探索','以下依不同院校已收錄的專業方向列出探索起點。申請前請核對各卡片的年度、出願批次與選科條件。')+'<div class="grid">'+['早稻田大學','慶應義塾大學','東京科學大學','東京大學','東北大學','廣島大學'].map(s=>(routes.find(r=>r.school===s&&r.year===2028&&r.match==='科目吻合')||routes.find(r=>r.school===s&&r.match==='科目吻合'))).filter(Boolean).map(card).join('')+'</div></div>';
 view.oninput=e=>{const k=e.target.dataset.score;if(!k)return;const v=e.target.value,max=+e.target.max;if(v==='')delete state.scores[k];else{const n=Number(v);if(Number.isFinite(n)&&n>=0&&n<=max)state.scores[k]=n;else return}persist();q('#scoreSummary').innerHTML=scoreSummary()};
 q('#restore').onchange=async e=>{try{const v=validState(JSON.parse(await e.target.files[0].text()));state.favorites=[...new Set([...state.favorites,...v.favorites])];state.papers=[...new Set([...state.papers,...v.papers])];state.schoolFavs=[...new Set([...state.schoolFavs,...v.schoolFavs])];for(const [id,lv] of Object.entries(v.syl))state.syl[id]=Math.max(state.syl[id]||0,lv);Object.assign(state.tiers,v.tiers);Object.assign(state.notes,v.notes);Object.assign(state.schoolNotes,v.schoolNotes);if(!hasScores())state.scores=v.scores;if(!state.budgetPick.school&&v.budgetPick.school)state.budgetPick.school=v.budgetPick.school;if(!state.budgetPick.uni&&v.budgetPick.uni)state.budgetPick.uni=v.budgetPick.uni;if(JSON.stringify(state.schoolWeights)===JSON.stringify(DEFAULT_WEIGHTS))state.schoolWeights=v.schoolWeights;const ceMap=new Map(state.customEvents.map(x=>[x.id,x]));for(const x of v.customEvents)ceMap.set(x.id,x);state.customEvents=[...ceMap.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)).slice(0,500);state.doneEvents=[...new Set([...state.doneEvents,...v.doneEvents])];persist();renderNav();saved();notice('已合併收藏、志願、筆記、語校、考綱與個人日程')}catch{notice('無法讀取此備份，請檢查格式。')}finally{e.target.value=''}};
}
function sources(){view.innerHTML=section('待追蹤與官方來源','最近增補於 /*CHECKED_ZH*/，各項查證日見原始紀錄。建議每季複查入試變更預告，2027 年夏季起每月複查募集要項，報名前再確認正式期限。')+'<p class="note">資格自查：國籍、在留資格、是否就讀過日本學校、海外學制及畢業年月。未滿十二年學制須核對指定課程或個別資格審查。 '+link('https://www.mext.go.jp/a_menu/koutou/shikaku/20260525-mxt_daigakuc01-0000_1.pdf','文部科学省・大学入学資格ガイド')+'</p>'+schools.map(s=>{const rs=routes.filter(r=>r.school===s),t=tuitionBy.get(s);return '<details class="school-acc"><summary><span>'+esc(s)+'</span><span class="acc-meta">'+rs.length+' 條紀錄</span></summary><p class="muted">追蹤令和10年度募集要項、EJU 採認場次、新版 TOEFL 與文件必着日。</p><div style="line-height:1.9">'+[...new Set(rs.flatMap(r=>r.sources.map(source)))].join('<br>')+'</div>'+(t?'<p style="margin-top:10px"><b>學費</b>　'+tuitionText(s)+'</p>':'')+'</details>'}).join('')}

/* ---------- 地圖探索（方案 C2：核心座標自整＋Google 即時周邊） ---------- */
const GM_KEY_STORE='jp-stem-2028.gmapsKey';
const GM_STYLE_STORE='jp-stem-2028.mapStyle';
const PLACES_CACHE_STORE='jp-stem-2028.places.v1';
const PLACES_TTL=7*864e5;
const MAP_LAYERS=[
 ['lang','語言學校','#2563eb','語'],
 ['uni','大學理工校區','#0f766e','大'],
 ['juku','主流私塾','#7c3aed','塾'],
 ['station','車站','#d97706','駅'],
 ['shopping','商業街','#db2777','商'],
 ['area','7 大生活圈','#475569','圈'],
 ['nearby','Google 即時周邊','#dc2626','•']
];
const LAYER_MIN_ZOOM={station:13,shopping:13,juku:10,area:10};
const PAPER_MAP_STYLES=[
 {elementType:'geometry',stylers:[{color:'#f4f2ea'}]},
 {elementType:'labels.text.fill',stylers:[{color:'#33444f'}]},
 {elementType:'labels.text.stroke',stylers:[{color:'#fbfaf5'},{weight:2.5}]},
 {featureType:'poi',elementType:'labels.icon',stylers:[{visibility:'off'}]},
 {featureType:'poi.business',stylers:[{visibility:'off'}]},
 {featureType:'poi.attraction',stylers:[{visibility:'off'}]},
 {featureType:'poi.government',stylers:[{visibility:'off'}]},
 {featureType:'poi.medical',stylers:[{visibility:'off'}]},
 {featureType:'poi.place_of_worship',stylers:[{visibility:'off'}]},
 {featureType:'poi.sports_complex',stylers:[{visibility:'off'}]},
 {featureType:'poi.school',elementType:'labels',stylers:[{visibility:'off'}]},
 {featureType:'poi.park',elementType:'geometry',stylers:[{color:'#dce8de'}]},
 {featureType:'poi.park',elementType:'labels.text.fill',stylers:[{color:'#4e6b5c'}]},
 {featureType:'water',elementType:'geometry',stylers:[{color:'#c8d8e0'}]},
 {featureType:'water',elementType:'labels.text.fill',stylers:[{color:'#4d6b7a'}]},
 {featureType:'road',elementType:'geometry',stylers:[{color:'#ffffff'}]},
 {featureType:'road',elementType:'geometry.stroke',stylers:[{color:'#e1dfd5'}]},
 {featureType:'road',elementType:'labels.icon',stylers:[{visibility:'off'}]},
 {featureType:'road.arterial',elementType:'geometry',stylers:[{color:'#f9f8f3'}]},
 {featureType:'road.highway',elementType:'geometry',stylers:[{color:'#ece6d4'}]},
 {featureType:'road.highway',elementType:'geometry.stroke',stylers:[{color:'#d9cfb6'}]},
 {featureType:'road.local',elementType:'labels.text.fill',stylers:[{color:'#7c888d'}]},
 {featureType:'transit.line',elementType:'geometry',stylers:[{color:'#9aaeb8'},{weight:1.6}]},
 {featureType:'transit.station',elementType:'labels.icon',stylers:[{visibility:'on'}]},
 {featureType:'transit.station',elementType:'labels.text.fill',stylers:[{color:'#182f49'}]},
 {featureType:'administrative.neighborhood',elementType:'labels.text.fill',stylers:[{color:'#576870'}]}
];
const NEARBY_CATS=[
 ['supermarket','超市',['supermarket']],
 ['convenience_store','便利店',['convenience_store']],
 ['drugstore','藥妝',['drugstore','pharmacy']],
 ['restaurant','餐廳',['restaurant']],
 ['attraction','景點／公園',['tourist_attraction','park']]
];
const savedMapStyle=(()=>{try{return localStorage.getItem(GM_STYLE_STORE)==='default'?'default':'paper'}catch{return 'paper'}})();
const mapState={region:'tokyo',style:savedMapStyle,layers:Object.fromEntries(MAP_LAYERS.map(([k])=>[k,true])),selectedKey:'',nearbyCat:'supermarket',circleOn:true};
let gmap=null,gmapInfo=null,gmapCircle=null,gmapLoadPromise=null,gmapLoadedKey='',gmapAuthError=false;
const mapMarkers=new Map(),nearbyMarkers=[];

const gmapsLink=(lat,lng)=>'https://www.google.com/maps/search/?api=1&query='+lat+','+lng;
const streetViewLink=(lat,lng)=>'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+lat+','+lng;
const getApiKey=()=>{try{return localStorage.getItem(GM_KEY_STORE)||mapData.config?.googleMapsApiKey||''}catch{return mapData.config?.googleMapsApiKey||''}};
const primaryUniRoute=schoolName=>routes.find(r=>r.school===schoolName&&r.year===2028&&!isClosed(r))||routes.find(r=>r.school===schoolName&&!isClosed(r))||routes.find(r=>r.school===schoolName);
const isPointFav=pt=>pt.kind==='lang'?state.schoolFavs.includes(pt.raw.id):pt.kind==='uni'?routes.some(r=>r.school===pt.raw.school&&state.favorites.includes(r.id)):false;
function distMeters(lat1,lng1,lat2,lng2){
 const R=6371000,rad=d=>d*Math.PI/180,dLat=rad(lat2-lat1),dLng=rad(lng2-lng1);
 const a=Math.sin(dLat/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(dLng/2)**2;
 return Math.round(2*R*Math.asin(Math.sqrt(a)));
}
const fmtDist=m=>m<1000?(m+' m · 步行約 '+Math.max(1,Math.round(m/80))+' 分'):((m/1000).toFixed(1)+' km');
function allMapPoints(){
 const pts=[];
 const scById=new Map((mapData.schoolCoords||[]).map(x=>[x.id,x]));
 for(const s of langSchools){const c=scById.get(s.id);if(c)pts.push({key:'lang:'+s.id,kind:'lang',title:s.name,sub:s.area+' · '+s.station,lat:c.lat,lng:c.lng,address:c.address,note:c.note,raw:s,coord:c})}
 for(const cp of (mapData.campuses||[]))pts.push({key:'uni:'+cp.id,kind:'uni',title:cp.school+'（'+cp.campus+'）',sub:cp.units,lat:cp.lat,lng:cp.lng,address:cp.address,note:cp.station+'。'+cp.note,raw:cp});
 for(const j of (mapData.juku||[]))pts.push({key:'juku:'+j.id,kind:'juku',title:j.name,sub:j.area+' · '+j.station,lat:j.lat,lng:j.lng,address:j.address,note:j.note,raw:j});
 for(const st of (mapData.stations||[]))pts.push({key:'station:'+st.id,kind:'station',title:st.name,sub:st.lines,lat:st.lat,lng:st.lng,address:'',note:st.lines,raw:st});
 for(const sp of (mapData.shopping||[]))pts.push({key:'shopping:'+sp.id,kind:'shopping',title:sp.name,sub:sp.area,lat:sp.lat,lng:sp.lng,address:'',note:sp.note,raw:sp});
 for(const ac of (mapData.areaCoords||[])){const ar=areaByName.get(areas.find(x=>x.id===ac.id)?.name);if(ar)pts.push({key:'area:'+ac.id,kind:'area',title:'生活圈：'+ar.name,sub:'私塾 '+stars(ar.jukuDensity)+' · 治安 '+stars(ar.safety)+' · 月租 '+ar.rent,lat:ac.lat,lng:ac.lng,address:'',note:ar.summary+' '+ar.commute,raw:ar})}
 return pts;
}
const LANG_SHORT={
 'isi-baba':'ISI 高田馬場','human-tokyo':'修曼東京','sendagaya':'千駄谷',
 'unitas-tokyo':'優尼塔斯','arc-tokyo':'ARC 東京','abk-college':'ABK 學館',
 'akamonkai':'赤門會','tokyo-galaxy':'東京銀河','naganuma':'長沼學校',
 'kai-tokyo':'KAI 新宿','kla-shinjuku':'京進 KLA','tcc-nakano':'TCC 中野'
};
const UNI_SHORT={
 '東京大學':'東大','東京科學大學':'東科大','東京農工大學':'東農工',
 '電氣通信大學':'電通大','橫濱國立大學':'橫國大','千葉大學':'千葉大',
 '筑波大學':'筑波大','京都大學':'京大','大阪大學':'阪大',
 '東北大學':'東北大','名古屋大學':'名大','名古屋工業大學':'名工大',
 '北海道大學':'北大','九州大學':'九大','神戶大學':'神戶大',
 '廣島大學':'廣島大','岡山大學':'岡山大','金澤大學':'金澤大',
 '慶應義塾大學':'慶應','早稻田大學':'早大'
};
function shortPointName(pt){
 if(pt.kind==='lang')return LANG_SHORT[pt.raw.id]||pt.raw.name.replace(/日本語學校.*|語言學院.*/,'').trim();
 if(pt.kind==='uni'){const s=UNI_SHORT[pt.raw.school]||pt.raw.school,c=pt.raw.campus.replace(/校區$/,'');return s==='筑波大'?s:(s+'・'+c)}
 return pt.title;
}
function markerSvg(color,fav,kind,labelText=''){
 if(fav){
  const text=esc(labelText),w=Math.max(70,text.length*12+20),h=52,cx=w/2;
  const ch=kind==='lang'?'語':kind==='uni'?'大':'★';
  const badge=ch==='★'
   ?'<path d="M'+cx+' 7l2.4 5 5.4.8-3.9 3.8.9 5.4L'+cx+' 19.4l-4.8 2.6.9-5.4L'+(cx-7.8)+' 12.8l5.4-.8z" fill="#fff"/>'
   :'<text x="'+cx+'" y="20.5" text-anchor="middle" fill="#fff" font-size="12" font-weight="700" font-family="-apple-system,BlinkMacSystemFont,\'PingFang TC\',sans-serif">'+ch+'</text>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'
   +'<circle cx="'+cx+'" cy="16" r="13" fill="'+color+'" stroke="#f59e0b" stroke-width="3"/>'+badge
   +'<circle cx="'+(cx+9)+'" cy="7" r="5" fill="#f59e0b" stroke="#fff" stroke-width="1.2"/>'
   +'<rect x="2" y="32" width="'+(w-4)+'" height="18" rx="6" fill="#fffefa" stroke="#f59e0b" stroke-width="1.5"/>'
   +'<text x="'+cx+'" y="44.5" text-anchor="middle" fill="#182f49" font-size="11" font-weight="700" font-family="-apple-system,BlinkMacSystemFont,\'PingFang TC\',sans-serif">'+text+'</text></svg>';
  return {url:'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg),scaledSize:new google.maps.Size(w,h),anchor:new google.maps.Point(cx,16)};
 }
 if(kind==='juku'||kind==='station'){
  const s=kind==='juku'?24:22,r=kind==='juku'?6:4,ch=kind==='juku'?'塾':'駅';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+s+'" height="'+s+'" viewBox="0 0 '+s+' '+s+'"><rect x="2" y="2" width="'+(s-4)+'" height="'+(s-4)+'" rx="'+r+'" fill="'+color+'" stroke="#fff" stroke-width="2"/><text x="'+(s/2)+'" y="'+(s/2+4)+'" text-anchor="middle" fill="#fff" font-size="11" font-weight="700" font-family="-apple-system,BlinkMacSystemFont,\'PingFang TC\',sans-serif">'+ch+'</text></svg>';
  return {url:'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg),scaledSize:new google.maps.Size(s,s),anchor:new google.maps.Point(s/2,s/2)};
 }
 if(kind==='shopping'){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26"><rect x="5" y="5" width="16" height="16" rx="3" transform="rotate(45 13 13)" fill="'+color+'" stroke="#fff" stroke-width="2"/><text x="13" y="17" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="700" font-family="-apple-system,BlinkMacSystemFont,\'PingFang TC\',sans-serif">商</text></svg>';
  return {url:'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg),scaledSize:new google.maps.Size(26,26),anchor:new google.maps.Point(13,13)};
 }
 if(kind==='nearby'){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18"><circle cx="9" cy="9" r="7" fill="'+color+'" stroke="#fff" stroke-width="2"/><circle cx="9" cy="9" r="2.2" fill="#fff"/></svg>';
  return {url:'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg),scaledSize:new google.maps.Size(18,18),anchor:new google.maps.Point(9,9)};
 }
 const r=kind==='uni'?12:11,size=r*2+6,c=size/2;
 const ch=kind==='lang'?'語':kind==='uni'?'大':kind==='area'?'圈':'';
 const ring=kind==='uni'?'<circle cx="'+c+'" cy="'+c+'" r="'+(r-2.5)+'" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.2"/>':kind==='area'?'<circle cx="'+c+'" cy="'+c+'" r="'+(r-2.5)+'" fill="none" stroke="#fff" stroke-width="1.3" stroke-dasharray="2 2"/>':'';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'"><circle cx="'+c+'" cy="'+c+'" r="'+r+'" fill="'+color+'" stroke="#fff" stroke-width="2.2"/>'+ring+'<text x="'+c+'" y="'+(c+4)+'" text-anchor="middle" fill="#fff" font-size="11.5" font-weight="700" font-family="-apple-system,BlinkMacSystemFont,\'PingFang TC\',sans-serif">'+ch+'</text></svg>';
 return {url:'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg),scaledSize:new google.maps.Size(size,size),anchor:new google.maps.Point(c,c)};
}
function loadGoogleMaps(key){
 if(window.google?.maps?.importLibrary&&gmapLoadedKey===key)return Promise.resolve();
 if(gmapLoadPromise&&gmapLoadedKey===key)return gmapLoadPromise;
 gmapLoadedKey=key;gmapAuthError=false;
 window.gm_authFailure=()=>{gmapAuthError=true;renderMapError('Google Maps API 金鑰驗證失敗（請確認允許網址含 '+esc(location.origin)+'/* 且已啟用 Maps JavaScript API）。')};
 gmapLoadPromise=new Promise((resolve,reject)=>{
  window.__initJpStemMap=()=>resolve();
  const prev=document.querySelector('script[data-gmaps]');if(prev)prev.remove();
  const s=document.createElement('script');s.dataset.gmaps='1';s.async=true;
  s.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(key)+'&v=weekly&language=zh-TW&region=JP&loading=async&callback=__initJpStemMap';
  s.onerror=()=>reject(new Error('無法載入 Google 地圖腳本'));
  document.head.appendChild(s);
 });
 return gmapLoadPromise;
}
function renderMapError(msg){
 const stage=q('#gmap');if(!stage)return;
 stage.innerHTML='<div class="map-fallback"><p class="warn">'+msg+'</p><p>下方仍可瀏覽所有語言學校、大學理工校區、私塾與車站清單並直接開啟 Google 地圖。</p></div>';
}
function pointInfoHtml(pt){
 const layerColor=Object.fromEntries(MAP_LAYERS.map(([k,l])=>[k,l]));
 const acts=[`<a target="_blank" rel="noopener" href="${gmapsLink(pt.lat,pt.lng)}">Google 地圖</a>`,`<a target="_blank" rel="noopener" href="${streetViewLink(pt.lat,pt.lng)}">街景</a>`];
 let body='<p>'+esc(pt.sub)+'</p>';
 if(pt.kind==='lang'){
  const s=pt.raw,fav=state.schoolFavs.includes(s.id),cmp=schoolComp.includes(s.id);
  body+='<p>加權 '+weightedScore(s)+' 分 · 9 個月約 '+yen(s.tuition.nineMonthEst)+'</p>'+(pt.address?'<p><small>'+esc(pt.address)+'</small></p>':'')+'<p><small>'+esc(pt.note)+'</small></p>';
  acts.unshift(btn('sfav',s.id,fav?'已收藏':'收藏',fav),btn('scompare',s.id,cmp?'移出比較':'加入比較',cmp),btn('goto','schools','語校評比'));
 }else if(pt.kind==='uni'){
  const r=primaryUniRoute(pt.raw.school),fav=isPointFav(pt),t=tuitionBy.get(pt.raw.school);
  body+=(t?'<p>學費 '+yen(t.annual)+'／年 · 四年約 '+yen(fourYear(t))+'</p>':'')+'<p><small>'+esc(pt.address)+'</small></p><p><small>'+esc(pt.note)+'</small></p>';
  if(r)acts.unshift(btn('fav',r.id,fav?'已收藏主途徑':'收藏主途徑',fav),btn('detail',r.id,'入試詳表'));
 }else{
  body+=(pt.address?'<p><small>'+esc(pt.address)+'</small></p>':'')+'<p><small>'+esc(pt.note)+'</small></p>';
 }
 return '<div class="iw"><h4>'+esc(pt.title)+'</h4><p><small>'+esc(layerColor[pt.kind]||'')+'</small></p>'+body+'<div class="iw-acts">'+acts.join('')+'</div></div>';
}
function updateCircle(pt){
 if(!gmap||!window.google?.maps)return;
 if(!pt||(pt.kind!=='lang'&&pt.kind!=='uni')||!mapState.circleOn){if(gmapCircle)gmapCircle.setMap(null);return}
 if(!gmapCircle)gmapCircle=new google.maps.Circle({strokeColor:'#182f49',strokeOpacity:0.85,strokeWeight:2,fillColor:'#5086a6',fillOpacity:0.12,clickable:false});
 gmapCircle.setCenter({lat:pt.lat,lng:pt.lng});
 gmapCircle.setRadius(2000);
 gmapCircle.setMap(gmap);
}
function refreshMarkerIcons(){
 const colorBy=Object.fromEntries(MAP_LAYERS.map(([k,,c])=>[k,c]));
 for(const pt of allMapPoints()){
  const mk=mapMarkers.get(pt.key);if(!mk)continue;
  const fav=isPointFav(pt);
  mk.setIcon(markerSvg(colorBy[pt.kind],fav,pt.kind,fav?shortPointName(pt):''));
  mk.setZIndex(fav?400:pt.kind==='uni'||pt.kind==='lang'?200:100);
 }
}
function syncMarkerVisibility(){
 const z=gmap?.getZoom()??12;
 for(const pt of allMapPoints()){
  const mk=mapMarkers.get(pt.key);if(!mk)continue;
  const on=mapState.layers[pt.kind]&&(z>=(LAYER_MIN_ZOOM[pt.kind]||0)||mapState.selectedKey===pt.key);
  mk.setMap(gmap&&on?gmap:null);
 }
 document.querySelectorAll('button[data-action="maplayer"]').forEach(b=>{
  const k=b.dataset.id,minZ=LAYER_MIN_ZOOM[k]||0;
  b.classList.toggle('auto-dim',Boolean(mapState.layers[k]&&z<minZ));
 });
 const hint=q('#zoomHint');
 if(hint)hint.textContent=z<10?'（大範圍視角：放大後自動展開私塾・車站・商業街）':z<13?'（放大至街區層級自動顯示車站・商業街）':'';
}
function setMapStyle(style){
 mapState.style=style==='default'?'default':'paper';
 try{localStorage.setItem(GM_STYLE_STORE,mapState.style)}catch{}
 document.querySelectorAll('button[data-action="mapstyle"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===mapState.style));
 if(gmap)gmap.setOptions({styles:mapState.style==='paper'?PAPER_MAP_STYLES:null});
}
function readPlacesCache(cacheKey){
 try{
  const db=JSON.parse(localStorage.getItem(PLACES_CACHE_STORE)||'{}'),hit=db[cacheKey];
  if(hit&&Date.now()-hit.ts<PLACES_TTL)return hit.items;
 }catch{}
 return null;
}
function writePlacesCache(cacheKey,items){
 try{
  const db=JSON.parse(localStorage.getItem(PLACES_CACHE_STORE)||'{}');
  db[cacheKey]={ts:Date.now(),items};
  const keys=Object.keys(db);
  if(keys.length>60)keys.sort((a,b)=>db[a].ts-db[b].ts).slice(0,keys.length-60).forEach(k=>delete db[k]);
  localStorage.setItem(PLACES_CACHE_STORE,JSON.stringify(db));
 }catch{}
}
function clearNearbyMarkers(){while(nearbyMarkers.length)nearbyMarkers.pop().setMap(null)}
function plotNearby(items,pt){
 clearNearbyMarkers();
 const listEl=q('#nearbyList');if(!listEl)return;
 if(!items.length){listEl.innerHTML='<p class="muted">此類別 2 km 內未查到結果。</p>';return}
 listEl.innerHTML=items.map((x,i)=>'<button type="button" class="nearby-item" data-nearby="'+i+'"><b>'+esc(x.name)+'</b><small>'+(x.rating?'★ '+x.rating+(x.count?' ('+x.count+')':''):'尚無評分')+' · '+fmtDist(distMeters(pt.lat,pt.lng,x.lat,x.lng))+'</small><small>'+esc(x.hours||x.address||'')+'</small></button>').join('');
 if(!gmap||!window.google?.maps)return;
 items.forEach((x,i)=>{
  const mk=new google.maps.Marker({
   position:{lat:x.lat,lng:x.lng},
   map:mapState.layers.nearby?gmap:null,
   title:x.name,
   icon:markerSvg('#dc2626',false,'nearby'),
   zIndex:150
  });
  mk.addListener('click',()=>{
   const html='<div class="iw"><h4>'+esc(x.name)+'</h4>'+(x.rating?'<p>★ '+x.rating+(x.count?'（'+x.count+' 則評價）':'')+'</p>':'')+(x.hours?'<p><small>'+esc(x.hours)+'</small></p>':'')+(x.address?'<p><small>'+esc(x.address)+'</small></p>':'')+'<div class="iw-acts"><a target="_blank" rel="noopener" href="'+esc(x.url||gmapsLink(x.lat,x.lng))+'">Google 地圖</a><a target="_blank" rel="noopener" href="'+streetViewLink(x.lat,x.lng)+'">街景</a></div></div>';
   gmapInfo.setContent(html);gmapInfo.open(gmap,mk);
  });
  nearbyMarkers.push(mk);
 });
}
async function queryNearbyPlaces(pt){
 const listEl=q('#nearbyList'),statEl=q('#nearbyStatus');
 if(!listEl||!pt)return;
 const cat=NEARBY_CATS.find(c=>c[0]===mapState.nearbyCat)||NEARBY_CATS[0];
 const cacheKey=pt.key+':'+cat[0];
 const cached=readPlacesCache(cacheKey);
 if(cached){
  if(statEl)statEl.textContent='已載入瀏覽器快取（不重複耗費額度）';
  plotNearby(cached,pt);
  return;
 }
 if(!gmap||!window.google?.maps?.importLibrary){
  listEl.innerHTML='<p class="muted">地圖載入後即可即時查詢 2 km 內的'+esc(cat[1])+'。</p>';
  return;
 }
 if(statEl)statEl.textContent='正在向 Google 查詢 2 km 內的'+cat[1]+'…';
 listEl.innerHTML='';
 try{
  const {Place}=await google.maps.importLibrary('places');
  const {places}=await Place.searchNearby({
   fields:['displayName','location','rating','userRatingCount','regularOpeningHours','formattedAddress','googleMapsURI'],
   locationRestriction:{center:{lat:pt.lat,lng:pt.lng},radius:2000},
   includedPrimaryTypes:cat[2],
   maxResultCount:12,
   language:'zh-TW'
  });
  const dayIdx=(new Date().getDay()+6)%7;
  const items=(places||[]).filter(p=>p.location).map(p=>{
   const loc=p.location,lat=typeof loc.lat==='function'?loc.lat():loc.lat,lng=typeof loc.lng==='function'?loc.lng():loc.lng;
   const hours=p.regularOpeningHours?.weekdayDescriptions?.[dayIdx]||'';
   return {name:p.displayName||'未命名地點',lat,lng,rating:p.rating||null,count:p.userRatingCount||0,hours,address:p.formattedAddress||'',url:p.googleMapsURI||gmapsLink(lat,lng)};
  }).sort((a,b)=>distMeters(pt.lat,pt.lng,a.lat,a.lng)-distMeters(pt.lat,pt.lng,b.lat,b.lng));
  writePlacesCache(cacheKey,items);
  if(statEl)statEl.textContent='Google 即時回傳 '+items.length+' 筆（已暫存 7 天）';
  plotNearby(items,pt);
 }catch(err){
  clearNearbyMarkers();
  const msg=String(err?.message||err||'');
  if(statEl)statEl.textContent='即時查詢失敗';
  listEl.innerHTML='<p class="warn">無法向 Google 查詢周邊店家：'+esc(msg||'權限不足')+'<br>請確認 Google Cloud 主控台已啟用「<b>Places API (New)</b>」，且此金鑰的「API 限制」已勾選「<b>Places API (New)</b>」。</p>';
 }
}
function renderMapSide(pt){
 const side=q('#mapSide');if(!side)return;
 if(!pt){
  side.innerHTML='<div class="map-card"><h3>點選語校或大學校區</h3><p class="muted">點擊地圖上的語言學校或大學理工校區，即可畫出 <b>2 km 步行圈</b>（約 25 分鐘），查看周邊私塾・車站・商業街，並向 Google 即時查詢 2 km 內的超市、便利店、藥妝、餐廳與景點。</p></div>';
  return;
 }
 const pts=allMapPoints();
 const curated=pts.filter(x=>x.kind==='juku'||x.kind==='station'||x.kind==='shopping').map(x=>({...x,d:distMeters(pt.lat,pt.lng,x.lat,x.lng)})).filter(x=>x.d<=2500).sort((a,b)=>a.d-b.d);
 const fav=isPointFav(pt),r=pt.kind==='uni'?primaryUniRoute(pt.raw.school):null;
 const circleCtrl=(pt.kind==='lang'||pt.kind==='uni')?btn('mapcircle','',mapState.circleOn?'隱藏 2 km 步行圈':'顯示 2 km 步行圈',mapState.circleOn):'';
 const cardActs=[
  pt.kind==='lang'?btn('sfav',pt.raw.id,fav?'已收藏':'收藏',fav):r?btn('fav',r.id,fav?'已收藏主途徑':'收藏主途徑',fav):'',
  pt.kind==='lang'?btn('scompare',pt.raw.id,schoolComp.includes(pt.raw.id)?'移出比較':'加入比較',schoolComp.includes(pt.raw.id)):r?btn('detail',r.id,'入試詳表'):'',
  circleCtrl,
  '<a class="btn" target="_blank" rel="noopener" href="'+gmapsLink(pt.lat,pt.lng)+'">Google 地圖</a>',
  '<a class="btn" target="_blank" rel="noopener" href="'+streetViewLink(pt.lat,pt.lng)+'">街景</a>'
 ].filter(Boolean).join('');
 const curatedHtml=curated.length?'<div class="curated-mini">'+curated.map(x=>'<button type="button" class="curated-row" data-action="focuspoint" data-id="'+esc(x.key)+'"><span>'+esc(x.title)+'</span><small>'+fmtDist(x.d)+'</small></button>').join('')+'</div>':'<p class="muted">2.5 km 內無自整核心設施（可能位於東京圈外）。</p>';
 const nearbyBlock=(pt.kind==='lang'||pt.kind==='uni')?('<div class="map-card"><h3>Google 即時查 2 km 生活圈</h3><div class="nearby-cats">'+NEARBY_CATS.map(([k,label])=>btn('nearbycat',k,label,mapState.nearbyCat===k)).join('')+'</div><small id="nearbyStatus" class="muted"></small><div id="nearbyList" class="nearby-list"></div></div>'):'';
 side.innerHTML='<div class="map-card"><h3>'+esc(pt.title)+'</h3><p>'+esc(pt.sub)+'</p>'+(pt.address?'<p><small>'+esc(pt.address)+'</small></p>':'')+'<p><small>'+esc(pt.note)+'</small></p><div class="actions">'+cardActs+'</div></div>'
 +'<div class="map-card"><h3>已整理私塾・車站・商業街（2.5 km 內）</h3>'+curatedHtml+'</div>'
 +nearbyBlock;
 if(pt.kind==='lang'||pt.kind==='uni')queryNearbyPlaces(pt);
}
function focusMapPoint(ptKey){
 const pt=allMapPoints().find(x=>x.key===ptKey);if(!pt)return;
 mapState.selectedKey=ptKey;
 const selEl=q('#mapFocus');if(selEl)selEl.value=ptKey;
 if(gmap){
  const mk=mapMarkers.get(ptKey);
  if(mk&&!mapState.layers[pt.kind]){mapState.layers[pt.kind]=true;mk.setMap(gmap);document.querySelector('button[data-action="maplayer"][data-id="'+pt.kind+'"]')?.setAttribute('aria-pressed','true')}
  gmap.panTo({lat:pt.lat,lng:pt.lng});
  if((gmap.getZoom()||0)<13)gmap.setZoom(14);
  syncMarkerVisibility();
  if(mk){gmapInfo.setContent(pointInfoHtml(pt));gmapInfo.open(gmap,mk)}
  updateCircle(pt);
 }
 renderMapSide(pt);
}
function setMapRegion(region){
 mapState.region=region;
 document.querySelectorAll('button[data-action="mapregion"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===region));
 if(!gmap||!window.google?.maps)return;
 if(region==='tokyo'){gmap.setCenter({lat:35.706,lng:139.718});gmap.setZoom(12)}
 else{
  const b=new google.maps.LatLngBounds();
  for(const cp of (mapData.campuses||[]))b.extend({lat:cp.lat,lng:cp.lng});
  gmap.fitBounds(b,36);
 }
}
async function initGoogleMap(){
 const stage=q('#gmap');if(!stage)return;
 if(location.protocol==='file:'){
  const url=mapData.config?.onlineUrl||'https://ronaldliu0714.github.io/japan-stem-2028/#map';
  stage.innerHTML='<div class="map-fallback"><h3>請到線上版查看互動地圖</h3><p>下載的離線 HTML 沒有網址來源，Google API 金鑰安全限制會拒絕載入地圖與即時查詢。</p><p><a class="btn" target="_blank" rel="noopener" href="'+esc(url)+'">前往 GitHub Pages 線上版地圖 →</a></p><p class="muted">離線環境仍可瀏覽下方所有 '+langSchools.length+' 所語校、'+(mapData.campuses||[]).length+' 個大學理工校區、私塾與車站的 Google 地圖連結。</p></div>';
  return;
 }
 const key=getApiKey();
 if(!key){renderMapError('尚未設定 Google Maps API 金鑰，請在上方展開「API 金鑰設定」輸入。');return}
 try{
  await loadGoogleMaps(key);
  if(gmapAuthError)return;
  const {Map}=await google.maps.importLibrary('maps');
  stage.innerHTML='';
  gmap=new Map(stage,{center:{lat:35.706,lng:139.718},zoom:12,mapTypeControl:false,streetViewControl:true,fullscreenControl:true,styles:mapState.style==='paper'?PAPER_MAP_STYLES:null});
  gmapInfo=new google.maps.InfoWindow();
  mapMarkers.clear();nearbyMarkers.length=0;gmapCircle=null;
  const colorBy=Object.fromEntries(MAP_LAYERS.map(([k,,c])=>[k,c]));
  for(const pt of allMapPoints()){
   const fav=isPointFav(pt);
   const mk=new google.maps.Marker({
    position:{lat:pt.lat,lng:pt.lng},
    map:null,
    title:pt.title,
    icon:markerSvg(colorBy[pt.kind],fav,pt.kind,fav?shortPointName(pt):''),
    zIndex:fav?400:pt.kind==='uni'||pt.kind==='lang'?200:100
   });
   mk.addListener('click',()=>{
    mapState.selectedKey=pt.key;
    const selEl=q('#mapFocus');if(selEl&&(pt.kind==='lang'||pt.kind==='uni'))selEl.value=pt.key;
    gmapInfo.setContent(pointInfoHtml(pt));
    gmapInfo.open(gmap,mk);
    if(pt.kind==='lang'||pt.kind==='uni'){updateCircle(pt);renderMapSide(pt)}
    else renderMapSide(pt);
   });
   mapMarkers.set(pt.key,mk);
  }
  gmap.addListener('zoom_changed',syncMarkerVisibility);
  if(mapState.region==='japan')setMapRegion('japan');
  syncMarkerVisibility();
  if(mapState.selectedKey)focusMapPoint(mapState.selectedKey);
 }catch(err){
  renderMapError('Google 地圖載入失敗：'+esc(err?.message||String(err)));
 }
}
function mapDirectoryHtml(){
 const pts=allMapPoints();
 const row=pt=>'<div class="event"><b>'+esc(pt.kind==='uni'?pt.raw.school:pt.kind==='lang'?pt.raw.area:pt.sub)+'</b><div><b>'+esc(pt.title)+'</b>'+(pt.address?'<br><small>'+esc(pt.address)+'</small>':'')+'<br><small>'+esc(pt.note)+'</small><div class="actions">'+(location.protocol!=='file:'?btn('focuspoint',pt.key,'地圖定位'):'')+'<a class="btn" target="_blank" rel="noopener" href="'+gmapsLink(pt.lat,pt.lng)+'">Google 地圖</a><a class="btn" target="_blank" rel="noopener" href="'+streetViewLink(pt.lat,pt.lng)+'">街景</a></div></div></div>';
 const langs=pts.filter(p=>p.kind==='lang'),unis=pts.filter(p=>p.kind==='uni'),jukus=pts.filter(p=>p.kind==='juku'),stShops=pts.filter(p=>p.kind==='station'||p.kind==='shopping');
 const groups=[
  ['東京語言學校（'+langs.length+' 所）',langs],
  ['大學理工校區（'+schools.length+' 校 · '+unis.length+' 個校區）',unis],
  ['主流理科私塾（'+jukus.length+' 處）',jukus],
  ['重點車站與商業街（'+stShops.length+' 處）',stShops]
 ];
 return '<div class="map-directory">'+groups.map(([title,list],idx)=>'<details '+(idx===0?'open':'')+'><summary>'+title+'</summary>'+list.map(row).join('')+'</details>').join('')+'</div>';
}
function layerBadgeHtml(k,c,ch){
 if(k==='nearby')return '<i class="layer-dot" style="background:'+c+'"></i>';
 if(k==='juku'||k==='station')return '<i class="layer-badge sq" style="background:'+c+'">'+ch+'</i>';
 if(k==='shopping')return '<i class="layer-badge dia" style="background:'+c+'"><b>'+ch+'</b></i>';
 return '<i class="layer-badge" style="background:'+c+'">'+ch+'</i>';
}
function mapPage(){
 const pts=allMapPoints(),langs=pts.filter(p=>p.kind==='lang'),unis=pts.filter(p=>p.kind==='uni');
 const key=getApiKey(),masked=key?(key.slice(0,8)+'…'+key.slice(-4)):'未設定';
 view.innerHTML=section('東京・日本升學地圖（方案 C2）','語校、大學理工校區、主流私塾與車站由專案實測座標整理；點選語校或大學即可畫出 2 km 步行圈（約 25 分鐘），並即時向 Google 查詢周邊生活設施。')
 +'<div class="map-bar"><div class="map-group"><div class="actions">'+btn('mapregion','tokyo','東京視角',mapState.region==='tokyo')+btn('mapregion','japan','全國視角',mapState.region==='japan')+'</div><span class="map-sep" aria-hidden="true"></span><div class="actions">'+btn('mapstyle','paper','和紙手帖風',mapState.style==='paper')+btn('mapstyle','default','Google 原生',mapState.style==='default')+'</div></div>'
 +'<select id="mapFocus" aria-label="快速定位學校或校區"><option value="">快速定位語校或大學校區…</option><optgroup label="東京語言學校 ('+langs.length+')">'+langs.map(p=>'<option value="'+esc(p.key)+'" '+(mapState.selectedKey===p.key?'selected':'')+'>'+esc(p.title)+'</option>').join('')+'</optgroup><optgroup label="大學理工校區 ('+unis.length+')">'+unis.map(p=>'<option value="'+esc(p.key)+'" '+(mapState.selectedKey===p.key?'selected':'')+'>'+esc(p.title)+'</option>').join('')+'</optgroup></select></div>'
 +'<div class="map-layers" role="group" aria-label="地圖圖層開關">'+MAP_LAYERS.map(([k,label,c,ch])=>'<button type="button" class="layer-btn" data-action="maplayer" data-id="'+k+'" aria-pressed="'+mapState.layers[k]+'">'+layerBadgeHtml(k,c,ch)+label+'</button>').join('')+'<span class="layer-btn"><i class="layer-dot star"></i>外框星號＋校名＝已收藏</span><span id="zoomHint"></span></div>'
 +'<div class="map-shell"><div class="map-stage"><div id="gmap"><div class="map-fallback">載入地圖中…</div></div></div><aside id="mapSide" class="map-side"></aside></div>'
 +'<details class="map-keybox"><summary>Google Maps API 金鑰設定（目前使用：'+esc(masked)+'）</summary><p>此金鑰受限於你的 GitHub Pages 網域；如要在本機測試或更換金鑰，可在此暫時覆寫（僅存於此瀏覽器）。</p><div class="map-keyrow"><input id="gmapKeyInput" type="text" placeholder="輸入自訂 Google Maps API Key" value=""><button type="button" data-action="savekey">套用並重載地圖</button><button type="button" data-action="resetkey">恢復預設金鑰</button></div></details>'
 +mapDirectoryHtml();
 renderMapSide(pts.find(p=>p.key===mapState.selectedKey)||null);
 initGoogleMap();
}

/* ---------- 路由與事件 ---------- */
function renderNav(){
 const countFor=id=>id==='saved'?state.favorites.length:id==='details'?comp.length:0;
 nav.innerHTML=NAV_GROUPS.map(([label,ids])=>'<span class="nav-label">'+label+'</span>'+ids.map(id=>{const c=countFor(id);return '<button data-action="goto" data-id="'+id+'" aria-pressed="'+(id===tab)+'"><span>'+esc(tabs[id])+'</span>'+(c?'<span class="nav-badge">'+c+'</span>':'')+'</button>'}).join('')).join('');
}
function newsPage(){view.innerHTML=section('2028 招生動態','彙整目前官方已公告或預告之 2028 年 4 月入學資訊。')+'<div class="grid">'+routes.filter(r=>r.year===2028).map(card).join('')+'</div>'}
function render(){tab=location.hash==='#news'?'news':Object.hasOwn(tabs,location.hash.slice(1))?location.hash.slice(1):'home';window.scrollTo(0,0);renderNav();view.oninput=null;if(tab!=='map'){gmap=null;gmapCircle=null}({news:newsPage,home:dashboard,stats:statsPage,docs:docsPage,overview:indexPage,details,schedule,eju,schools:schoolsPage,map:mapPage,saved,sources})[tab]();if(tab==='details'&&focusId)q('#rec-'+focusId)?.scrollIntoView({block:'start'})}
function go(next){if(tab===next)render();else location.hash=next}
function syncTagButtons(){document.querySelectorAll('button[data-action="tag"]').forEach(b=>b.setAttribute('aria-pressed',selTags.has(b.dataset.id)));view.oninput?.()}
document.addEventListener('click',e=>{
 const nb=e.target.closest('button[data-nearby]');
 if(nb&&nearbyMarkers[+nb.dataset.nearby]){google.maps.event.trigger(nearbyMarkers[+nb.dataset.nearby],'click');return}
 const b=e.target.closest('button[data-action]');if(!b)return;const id=b.dataset.id;
 switch(b.dataset.action){
 case 'goto':
  if(id==='stats')focusId='';
  go(id);break;
 case 'detail':focusId=id;go('details');break;
 case 'subject':subject=id;eju();break;
 case 'tag':selTags.has(id)?selTags.delete(id):selTags.add(id);syncTagButtons();break;
 case 'cleartags':selTags.clear();syncTagButtons();break;
 case 'viewmode':overviewMode=id;document.querySelectorAll('button[data-action="viewmode"]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.id===overviewMode));view.oninput?.();break;
 case 'mode':mode=id;schedule();break;
 case 'day':{const el=q('#event-'+id);if(el){document.querySelectorAll('.event.highlight').forEach(x=>x.classList.remove('highlight'));el.classList.add('highlight');el.scrollIntoView({behavior:'smooth',block:'center'})}break}
 case 'reset':selTags.clear();hideClosed=true;indexPage();break;
 case 'resource':focusId=id;go(b.dataset.page);break;
 case 'ics':exportIcs();break;
 case 'mapregion':setMapRegion(id);break;
 case 'mapstyle':setMapStyle(id);break;
 case 'maplayer':{mapState.layers[id]=!mapState.layers[id];const on=mapState.layers[id];b.setAttribute('aria-pressed',on);if(id==='nearby')nearbyMarkers.forEach(m=>m.setMap(on?gmap:null));else syncMarkerVisibility();break}
 case 'focuspoint':focusMapPoint(id);q('#gmap')?.scrollIntoView({behavior:'smooth',block:'nearest'});break;
 case 'mapcircle':{mapState.circleOn=!mapState.circleOn;const pt=allMapPoints().find(x=>x.key===mapState.selectedKey);updateCircle(pt);renderMapSide(pt);break}
 case 'nearbycat':{mapState.nearbyCat=id;const pt=allMapPoints().find(x=>x.key===mapState.selectedKey);renderMapSide(pt);break}
 case 'savekey':{const v=q('#gmapKeyInput')?.value.trim();if(!v){notice('請輸入 API Key');break}try{localStorage.setItem(GM_KEY_STORE,v)}catch{}gmapLoadPromise=null;gmapLoadedKey='';mapPage();notice('已套用自訂金鑰');break}
 case 'resetkey':{try{localStorage.removeItem(GM_KEY_STORE)}catch{}gmapLoadPromise=null;gmapLoadedKey='';mapPage();notice('已恢復預設金鑰');break}
 case 'preset':{const p=WEIGHT_PRESETS.find(x=>x[0]===id);if(!p)break;state.schoolWeights={...p[1]};persist();for(const [k,v] of Object.entries(state.schoolWeights)){const inp=q('[data-weight="'+k+'"]'),lbl=q('[data-wval="'+k+'"]');if(inp)inp.value=v;if(lbl)lbl.textContent=v}view.oninput?.();break}
 case 'pickarea':{selectedArea=selectedArea===id?'':id;const s=q('#sArea');if(s)s.value=selectedArea;view.oninput?.();break}
 case 'sfav':state.schoolFavs=state.schoolFavs.includes(id)?state.schoolFavs.filter(x=>x!==id):[...state.schoolFavs,id];persist();if(tab==='saved')saved();else{document.querySelectorAll('button[data-action="sfav"][data-id="'+id+'"]').forEach(el=>{el.textContent=state.schoolFavs.includes(id)?'已收藏':'收藏';el.setAttribute('aria-pressed',state.schoolFavs.includes(id))});if(tab==='map'){refreshMarkerIcons();const pt=allMapPoints().find(x=>x.key==='lang:'+id);if(pt&&gmapInfo?.getAnchor())gmapInfo.setContent(pointInfoHtml(pt));if(mapState.selectedKey==='lang:'+id)renderMapSide(pt)}}break;
 case 'scompare':if(schoolComp.includes(id))schoolComp=schoolComp.filter(x=>x!==id);else if(schoolComp.length<3)schoolComp.push(id);else{notice('最多可比較三所語言學校');break}if(tab==='map'){const pt=allMapPoints().find(x=>x.key==='lang:'+id);if(pt&&gmapInfo?.getAnchor())gmapInfo.setContent(pointInfoHtml(pt));if(mapState.selectedKey==='lang:'+id)renderMapSide(pt);notice(schoolComp.includes(id)?'已加入語校比較（'+schoolComp.length+'/3）':'已移出語校比較')}else view.oninput?.();break;
 case 'fav':state.favorites=state.favorites.includes(id)?state.favorites.filter(x=>x!==id):[...state.favorites,id];if(!state.favorites.includes(id)){delete state.tiers[id]}persist();renderNav();if(tab==='saved')saved();else{const on=state.favorites.includes(id);document.querySelectorAll('button[data-action="fav"][data-id="'+id+'"]').forEach(el=>{const isMain=el.textContent.includes('主途徑');el.textContent=on?(isMain?'已收藏主途徑':'已收藏'):(isMain?'收藏主途徑':'收藏');el.setAttribute('aria-pressed',on)});if(tab==='overview'&&overviewMode==='table')view.oninput?.();if(tab==='map'){refreshMarkerIcons();const pt=allMapPoints().find(x=>x.key===mapState.selectedKey);if(pt&&pt.kind==='uni'){if(gmapInfo?.getAnchor())gmapInfo.setContent(pointInfoHtml(pt));renderMapSide(pt)}}}break;
 case 'compare':if(comp.includes(id))comp=comp.filter(x=>x!==id);else if(comp.length<3)comp.push(id);else{notice('最多可比較三條途徑');break}renderNav();if(tab==='overview')view.oninput();else render();break;
 case 'export':{const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='升學手帖-備份.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);break}
 default:if(b.dataset.action.startsWith('cal-'))handleCalendarAction(b.dataset.action,id,b);break;
 }});
document.addEventListener('change',e=>{const t=e.target;
 if(t.id==='mobileCompare'){mobileId=t.value;details()}
 else if(t.id==='mapFocus'&&t.value){focusMapPoint(t.value)}
 else if(t.id==='budgetSchool'||t.id==='budgetUni'){state.budgetPick={school:q('#budgetSchool').value,uni:q('#budgetUni').value};persist();const box=q('#budgetSchool')?.closest('.budget-box');if(box)box.outerHTML=budgetHtml()}
 else if(t.dataset.calDone){toggleEventDone(t.dataset.calDone,t.checked)}
 else if(t.id==='calJumpMonth'&&t.value){handleCalendarAction('cal-month',t.value)}
 else if(t.dataset.tier){if(t.value)state.tiers[t.dataset.tier]=t.value;else delete state.tiers[t.dataset.tier];persist();saved()}
 else if(t.dataset.note){const v=t.value.trim();if(v)state.notes[t.dataset.note]=v.slice(0,2000);else delete state.notes[t.dataset.note];persist();notice('筆記已儲存')}
 else if(t.dataset.schoolnote){const v=t.value.trim();if(v)state.schoolNotes[t.dataset.schoolnote]=v.slice(0,2000);else delete state.schoolNotes[t.dataset.schoolnote];persist();notice('語校筆記已儲存')}});
window.addEventListener('hashchange',render);
q('#counts').textContent=schools.length+' 所大學　／　'+routes.length+' 條入試紀錄　／　'+langSchools.length+' 所東京語校　／　4 科 EJU';
render();
