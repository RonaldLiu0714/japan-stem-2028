function matchingStats(r) {
 return research.stats.filter(x=>x.school===r.school && x.route===r.route &&
  (x.unit===r.unit || r.unit.startsWith(x.unit+' ')));
}
function resources(r) {
 const linkTo = (page,title)=>'<button data-action="resource" data-page="'+page+'" data-id="'+r.id+'">'+title+'</button>';
 return '<div class="actions resource">'+linkTo('docs','出願文件與預審')+
  (matchingStats(r).length?linkTo('stats','歷年人數'):'')+'</div>';
}
function statsPage() {
 const data = research.stats;
 const current = byId.get(focusId);
 const initial = current && matchingStats(current).length ? current : null;
 view.innerHTML=section('歷年入試人數','依入學年度與官方統計單位列示。破折號表示該表未列人數，0 表示校方明列零人。')+
  '<div class="filters">'+sel('statsSchool','所有已收錄院校',data.map(x=>x.school),initial?.school)+
  '<select id="statsUnit" aria-label="統計單位"></select>'+sel('statsYear','所有年度',data.map(x=>String(x.year)).sort().reverse())+'</div><div id="resultsTable"></div>';
 const unitName=x=>x.unit+' ／ '+x.route;
 function refresh(reset) {
  const rows=data.filter(x=>!q('#statsSchool').value||x.school===q('#statsSchool').value);
  if(reset) q('#statsUnit').innerHTML='<option value="">全部招生單位與途徑</option>'+options([...new Set(rows.map(unitName))],reset===1&&initial?unitName(matchingStats(initial)[0]):'');
  const selected=rows.filter(x=>(!q('#statsUnit').value||unitName(x)===q('#statsUnit').value)&&(!q('#statsYear').value||String(x.year)===q('#statsYear').value));
  const groups=new Map();
  for(const x of selected) {
   const key=x.school+' · '+x.unit+' ／ '+x.route;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(x);
  }
  q('#resultsTable').innerHTML='<p>'+selected.length+' 筆年度統計</p>'+[...groups].map(([label,group])=>{
   const rows=group.sort((a,b)=>b.year-a.year);
   return '<article class="panel"><h3>'+esc(label)+'</h3><div class="scroll"><table class="mini numbers"><thead><tr><th>入學年度</th><th>志願者</th><th>受驗者</th><th>合格者</th><th>依據</th></tr></thead><tbody>'+
    rows.map(x=>'<tr><td>'+x.year+'</td><td>'+(x.applicants??'—')+'</td><td>'+(x.examinees??'—')+'</td><td>'+(x.admitted??'—')+'</td><td>'+link(x.url,'原表')+'</td></tr>').join('')+
    '</tbody></table></div><small>'+esc([...new Set(rows.map(x=>x.section))].join(' '))+' 查核於 '+rows[0].checked+'</small></article>';
  }).join('');
 }
 view.oninput=e=>refresh(e.target.id==='statsSchool');
 refresh(1);
}
function docsPage() {
 let r=byId.get(focusId)||byId.get(state.favorites[0])||routes[0];
 view.innerHTML=section('出願文件與資格預審','按學科和年度保存備件進度。清單節錄要項重點，送件前請核對原文及個人適用條款。')+
  '<div class="filters"><select id="docSchool" aria-label="院校">'+options(schools,r.school)+'</select><select id="docRoute" aria-label="入試途徑"></select></div><div id="docView"></div>';
 function refresh(reset) {
  const choices=routes.filter(x=>x.school===q('#docSchool').value);
  if(reset)q('#docRoute').innerHTML=choices.map(x=>'<option value="'+x.id+'" '+(r.id===x.id?'selected':'')+'>'+esc(x.year+' · '+x.unit+' ／ '+x.route)+'</option>').join('');
  r=byId.get(q('#docRoute').value);
  focusId=r.id;
  const guide=research.guides.find(x=>x.school===r.school&&x.route===r.route&&x.year===r.year);
  const pre=r.events.filter(e=>e.type==='資格預審');
  const tasks=guide?.documents||[];
  const paperKey=i=>r.id+':'+tasks[i];
  q('#docView').innerHTML='<article class="panel">'+tag(r)+'<h3>'+esc(r.school+' · '+r.unit)+'</h3>'+warn(r)+
   '<h3>資格與預審</h3><p>'+esc(r.eligibility)+'</p>'+pre.map(e=>'<p class="note">'+e.date+'　'+esc(e.note)+'</p>').join('')+
   (guide?'<p>'+esc(guide.screening)+'</p>':'<p class="muted">預審適用對象與期限如未列明，請回查該年度出願資格條款。</p>')+
   '<h3>出願文件</h3>'+(tasks.length?tasks.map((t,i)=>'<label class="paper"><input type="checkbox" data-paper="'+esc(paperKey(i))+'" '+(state.papers.includes(paperKey(i))?'checked':'')+'> '+esc(t)+'</label>').join('')+
   '<p>'+link(guide.url,guide.section)+' · '+guide.checked+'</p>':'<p>逐件清單尚待核對。請查下方要項的「出願書類」與「提出方法」。</p>')+
   '<h3>英語送分</h3><p>'+esc(r.english)+'</p><h3>送件與期限</h3><p>'+esc(r.deadline)+'</p>'+sourceList(r)+'</article>';
 }
 view.oninput=e=>{
  if(e.target.dataset.paper){
   const key=e.target.dataset.paper;
   state.papers=e.target.checked?[...new Set([...state.papers,key])]:state.papers.filter(k=>k!==key);
   persist();
  }else refresh(e.target.id==='docSchool');
 };
 refresh(true);
}
function dashboard(){
 const done=Object.values(state.syl).filter(v=>v===2).length;
 const items=events.filter(e=>e.mode==='official'&&e.date>=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'})).slice(0,4);
 const news=routes.filter(r=>r.year===2028);
 const metrics=[['overview','收錄大學',schools.length,'所'],['saved','收藏途徑',state.favorites.length,'條'],['eju','EJU 已熟練',done,'／ '+syllabus.length],['stats','歷年統計',research.stats.length,'筆']];
 view.innerHTML='<div class="cover"><div><small>2028 年 4 月入學</small><h1>我的升學計畫</h1><p>日本理工學部　／　日語授課</p>'+btn('goto','overview','探索院校')+'</div><canvas width="1050" height="460" aria-hidden="true"></canvas></div>'+
  '<div class="metrics">'+metrics.map(([page,name,n,unit])=>'<button data-action="goto" data-id="'+page+'">'+name+'<br><b>'+n+'</b> '+unit+'</button>').join('')+'</div>'+
  '<div class="grid"><article class="panel"><div class="bar"><h3>近期正式日程</h3>'+btn('goto','schedule','全部日程')+'</div>'+
  items.map(e=>'<a class="upcoming" href="'+esc(e.url||byId.get(e.routeIds[0]).sources[0].url)+'" target="_blank" rel="noopener"><b>'+e.date.slice(5).replace('-',' / ')+'<small>'+e.date.slice(0,4)+'</small></b><span>'+esc(e.note)+'<small>'+esc(e.school)+'</small></span></a>').join('')+
  '<p class="muted">校別出願日尚待公告，往年推估請在日程頁另選。</p></article>'+
  '<article class="panel"><div class="bar"><h3>2028 招生動態</h3>'+btn('goto','news','全部 '+news.length+' 筆')+'</div>'+
  ['廣島大學','名古屋大學','東京科學大學','北海道大學'].map(s=>news.find(r=>r.school===s)).filter(Boolean).map(r=>'<button class="news" data-action="detail" data-id="'+r.id+'">'+badge(r.certainty,isClosed(r)?'停招預告':'官方預告')+'<b>'+esc(r.school)+'</b><small>'+esc(r.unit+' · '+r.route)+'</small></button>').join('')+'</article></div>';
 drawLandscape(q('.cover canvas'));
}
function drawLandscape(canvas){
 const c=canvas.getContext('2d');
 c.fillStyle='#eb986e';c.beginPath();c.arc(747,137,79,0,Math.PI*2);c.fill();
 function ridge(points,color) {
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
  c.lineTo(1050,460);c.lineTo(0,460);c.closePath();c.fillStyle=color;c.fill();
 }
 ridge([[0,395],[245,293],[362,227],[426,170],[493,104],[510,113],[551,109],[582,137],[652,213],[795,289],[1050,357]],'#6387ae');
 ridge([[0,410],[402,193],[493,104],[512,114],[551,109],[645,205],[734,267],[590,218],[543,180],[568,232],[513,168],[453,225],[478,168],[402,245]],'#f7fafc');
 ridge([[0,420],[310,319],[435,223],[407,272],[510,194],[610,254],[588,220],[750,277],[1050,352]],'#476d94');
 for(let j=0;j<4;j++){
  const pts=[];
  for(let x=0;x<=1050;x+=5)pts.push([x,320+j*43+Math.sin(x/100+j*4)*25+Math.sin(x/39)*6+Math.cos(x*4)*3-(x>750?(x-750)*.29:0)]);
  ridge(pts,['#88a4b5','#4c7588','#2c536b','#173a53'][j]);
 }
}
