// Keep the source date immutable. The target date exists only in the planning view.
const calendarLabels = {
 official: '官方確定', notice: '官方預告', estimate: '往年推估', history: '往年原始日程'
};
const EXAM = /^(筆試|面試|考試|口試|試験)$/;
const day = date => Date.parse(date + 'T00:00:00Z') / 86400000;
function shiftYear(date, offset) {
 const year = Number(date.slice(0, 4)) + offset;
 const month = Number(date.slice(5, 7));
 const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
 return year + date.slice(4, 8) + String(Math.min(last, Number(date.slice(8)))).padStart(2, '0');
}

function groupCalendar(routes, national) {
 const entries = new Map();
 function add(event, route) {
  const school = route?.school || event.school;
  const year = route?.year || 2028;
  const mode = year < 2028 ? 'history' : event.certainty || route?.certainty || 'official';
  const key = JSON.stringify([school, year, mode, event.date, event.type, event.note]);
  if (!entries.has(key)) {
   entries.set(key, {...event, school, year, mode, key, routeIds: [], original: event.date});
  }
  const ids = entries.get(key).routeIds;
  if (route && !ids.includes(route.id)) ids.push(route.id);
 }
 national.forEach(event => add(event));
 for (const route of routes) {
  if (route.year <= 2028) for (const event of route.events || []) add(event, route);
 }
 return [...entries.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function selectEvents(entries, mode, ids = null, selected = new Set()) {
 const result = [];
 for (const event of entries) {
  if (event.mode !== (mode === 'estimate' ? 'history' : mode)) continue;
  const national = !event.routeIds.length;
  if (!national && selected.size && !selected.has(event.school)) continue;
  const routeIds = event.routeIds.filter(id => (!ids || ids.has(id)) &&
   (mode !== 'estimate' || !byId.get(id).excludeProjection));
  if (!national && !routeIds.length) continue;
  const date = mode === 'estimate' ? shiftYear(event.date, 2028 - event.year) : event.date;
  result.push({...event, mode, date, routeIds});
 }
 return result.sort((a,b) => a.date.localeCompare(b.date));
}

function foldLine(line) {
 let bytes = 0, out = '';
 const encoder = new TextEncoder();
 for (const char of line) {
  const size = encoder.encode(char).length;
  if (bytes + size > 75) { out += '\r\n '; bytes = 1; }
  out += char;
  bytes += size;
 }
 return out;
}
function makeIcs(items) {
 const clean = s => String(s).replace(/[\\;,]/g, m => '\\' + m).replace(/\r?\n|\r/g, '\\n');
 const ymd = s => s.replaceAll('-', '');
 const stamp = new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Japan STEM 2028//TW','CALSCALE:GREGORIAN'];
 for (const e of items) {
  const refs = e.routeIds.map(id => byId.get(id));
  const url = e.url || refs[0]?.sources[0].url;
  const planning = e.mode === 'estimate';
  const origin = planning ? '僅供規劃，依 '+e.year+' 年入學資料推估。原日程 '+e.original+'，以下時間及條件均屬往年。' : '';
  const desc = [origin,e.note,...refs.map(r => r.unit+' · '+r.route)].filter(Boolean).join('\n');
  const uid = encodeURIComponent(e.mode + '-' + e.key) + '@japan-stem-2028';
  const next = new Date((day(e.date)+1)*86400000).toISOString().slice(0,10);
  lines.push('BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+ymd(e.date),
   'DTEND;VALUE=DATE:'+ymd(next),'SUMMARY:'+clean('['+calendarLabels[e.mode]+'] '+e.school+'｜'+e.type),
   'DESCRIPTION:'+clean(desc), ...(url ? ['URL:'+url] : []),
   ...(planning || e.mode==='notice' ? ['STATUS:TENTATIVE','TRANSP:TRANSPARENT'] : []), 'END:VEVENT');
 }
 return lines.concat('END:VCALENDAR').map(foldLine).join('\r\n')+'\r\n';
}

const events = groupCalendar(routes, calendar);
let mode = 'official', favoritesOnly = false, visibleEvents = [];
const scheduleSchools = new Set();
function exportIcs() {
 const items = visibleEvents;
 if (!items.length) return notice('目前沒有可匯出的日期');
 const url = URL.createObjectURL(new Blob([makeIcs(items)], {type:'text/calendar;charset=utf-8'}));
 const a = document.createElement('a');
 a.href = url;
 a.download = '日本升學-'+calendarLabels[mode]+'.ics';
 a.click();
 setTimeout(() => URL.revokeObjectURL(url), 1000);
 notice('已匯出 '+items.length+' 筆'+calendarLabels[mode]);
}
function eventRow(e, index) {
 const refs = e.routeIds.map(id => byId.get(id));
 const links = refs.map(r => btn('detail',r.id,r.unit+'・'+r.route,false,'btn-sm')).join('');
 const origin = e.mode === 'estimate' ? '<p class="meta">依 '+e.year+' 入學推估 · 原日程 '+e.original+'，以下為往年條件</p>' : '';
 return '<article id="event-'+index+'" class="event"><div class="event-date"><b>'+e.date+'</b>'+badge(e.mode,calendarLabels[e.mode])+'</div><div><b>'+esc(e.school)+'　'+esc(e.type)+'</b>'+origin+'<p>'+esc(e.note)+'</p>'+
  (refs.length ? '<details class="references"><summary>適用途徑（'+refs.length+'）</summary><div class="actions">'+links+'</div></details>' : link(e.url,'官方日程'))+'</div></article>';
}
function timeline(items) {
 const months = [...new Set(items.map(e=>e.date.slice(0,7)))];
 if (!months.length) return '';
 const groups = new Map();
 items.forEach((e,i)=>{
  if (!groups.has(e.school)) groups.set(e.school,new Map());
  const row = groups.get(e.school), month = e.date.slice(0,7);
  if (!row.has(month)) row.set(month,[]);
  row.get(month).push([i,e]);
 });
 return '<div class="scroll timegrid"><table class="mini"><thead><tr><th>月份</th>'+
  months.map(m=>'<th>'+m+'</th>').join('')+'</tr></thead><tbody>'+
  [...groups].map(([s,row])=>'<tr><th>'+esc(s)+'</th>'+months.map(month=>'<td>'+
   (row.get(month)||[]).map(([i,e])=>'<button class="daylink '+(EXAM.test(e.type)?'exam':'')+'" data-action="day" data-id="'+i+'" title="'+esc(e.type)+'">'+e.date.slice(-2)+' 日 '+esc(e.type)+'</button>').join('')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function conflicts(items) {
 const exams = items.filter(e=>e.routeIds.length && EXAM.test(e.type));
 const pairs = new Set();
 for (const [i,a] of exams.entries()) for (const b of exams.slice(i+1)) {
  if (a.school===b.school) continue;
  const gap = day(b.date)-day(a.date);
  if (gap>1) break;
  pairs.add(a.date+' '+a.school+'、'+b.school+(gap?' 相隔一天':' 同日'));
 }
 const note = mode==='estimate'?'推估時段可能重疊，須等正式日程確認。':'僅比對目前篩選內的校別考試。';
 return '<details><summary>'+calendarLabels[mode]+' · 同日或相鄰考試（'+pairs.size+'）</summary><p class="muted">'+note+'</p>'+
  (pairs.size ? '<div class="conflict-list">'+[...pairs].map(pair=>'<p>'+esc(pair)+'</p>').join('')+'</div>' : '<p class="muted">目前篩選範圍內無同日或相鄰考試。</p>')+
  '<p class="muted">送件、繳費與入學手續請另按事件類型篩選。</p></details>';
}
function schedule() {
 const base = selectEvents(events,mode);
 const modeSwitcher = '<div class="seg" role="group" aria-label="日程模式">'+Object.entries(calendarLabels).map(([k,label])=>btn('mode',k,label,k===mode)).join('')+'</div>';
 view.innerHTML = section('日程與時間軸','日本時間（JST） · 每次只顯示及匯出一種日期。',modeSwitcher)+
  '<p class="note">'+({official:'收錄已確認的全國考試與校別日期。各校是否採認該場 EJU，請查對應年度要項。',
  notice:'校方公告的預定日期可能調整。尚未列日期的預告可在院校總覽查看。',
  estimate:'按原入學年度平移至 2028 學年，日期僅供規劃。已知停招或已有正式日程的途徑不作推估。',
  history:'顯示當年原始日期，供回查往年流程。'})[mode]+'</p>'+
  '<div class="filter-panel"><div class="filters">'+sel('month','全部月份',base.map(e=>e.date.slice(0,7)))+sel('eventtype','全部事件',base.map(e=>e.type))+
  '<label><input type="checkbox" id="favoritesOnly" '+(favoritesOnly?'checked':'')+'> 僅收藏途徑及全國考試</label></div>'+
  '<details class="adv-filter"><summary>篩選院校與檢查併願'+(scheduleSchools.size?'（已選 '+scheduleSchools.size+' 校）':'')+'</summary><div class="school-pick">'+schools.map(s=>'<label><input type="checkbox" data-school="'+esc(s)+'" '+(scheduleSchools.has(s)?'checked':'')+'>'+esc(s)+'</label>').join('')+'</div></details></div><div id="cal"></div>';
 function refresh() {
  favoritesOnly = q('#favoritesOnly').checked;
  const ids = favoritesOnly ? new Set(state.favorites) : null;
  visibleEvents = selectEvents(events,mode,ids,scheduleSchools).filter(e=>e.date.startsWith(q('#month').value) &&
   (!q('#eventtype').value || e.type===q('#eventtype').value));
  const count = visibleEvents.filter(e=>e.routeIds.length).length;
  q('#cal').innerHTML = '<div class="bar"><h3>校別 '+count+' 項 · 全國 '+(visibleEvents.length-count)+' 項</h3>'+
   (visibleEvents.length?btn('ics','','匯出'+calendarLabels[mode]+' .ics',false,'btn-soft btn-sm'):'')+'</div>'+
   (!count?'<p class="muted">目前選項下尚無校別日程。'+(mode==='official'?'2028 校別出願期限請待正式公告，可切換至「往年推估」參考規劃。':'')+'</p>':'')+
   timeline(visibleEvents)+conflicts(visibleEvents)+'<div class="event-list">'+visibleEvents.map(eventRow).join('')+'</div>';
 }
 view.oninput = e=>{
  const school = e.target.dataset.school;
  if (school) {
   e.target.checked ? scheduleSchools.add(school) : scheduleSchools.delete(school);
   const sum = q('.adv-filter > summary');
   if (sum) sum.textContent = '篩選院校與檢查併願'+(scheduleSchools.size?'（已選 '+scheduleSchools.size+' 校）':'');
  }
  refresh();
 };
 refresh();
}
