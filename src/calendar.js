// Keep the source date immutable. The target date exists only in the planning view.
const calendarLabels = {
 official: '官方確定', notice: '官方預告', estimate: '往年推估', custom: '個人行程', history: '往年原始日程'
};
const CAL_LAYER_ORDER = ['official', 'notice', 'estimate', 'custom', 'history'];
const CUSTOM_TYPES = ['語校申請', '英語檢定', '文件公證', '私塾／模考', '簽證／赴日', '出願提醒', '其他'];
const CAL_WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const CAL_PRESETS_2027 = [
 {id: 'preset-2027-01-lang', date: '2027-01-20', type: '語校申請', school: '個人行程', title: '2027.7 語言學校報名截止確認', note: '確認優良校在留資格申請書、經費支付書與銀行存款證明齊全（多數學校額滿即止）。'},
 {id: 'preset-2027-04-toefl1', date: '2027-04-15', type: '英語檢定', school: '個人行程', title: 'TOEFL iBT 第 1 次應試', note: '預留足夠時間取得成績，供 2027 年 6–9 月早鳥批次校內送分參考。'},
 {id: 'preset-2027-05-docs', date: '2027-05-20', type: '文件公證', school: '個人行程', title: '成績單與畢業證明申請密封', note: '準備中英文／日文成績單、畢業證書與在學期間出缺席證明；留意多份密封需求。'},
 {id: 'preset-2027-05-coe', date: '2027-05-28', type: '簽證／赴日', school: '個人行程', title: 'COE 下發追蹤與語校學費匯款', note: '核對半年繳／退費規定，收到在留資格認定證明書後儘速辦理匯款與領件。'},
 {id: 'preset-2027-06-sop', date: '2027-06-05', type: '出願提醒', school: '個人行程', title: '夏秋早鳥校志望理由書定稿', note: '配合 2027 年 6–9 月早鳥批次（例如早稻田外國學生入試），先完成理由書與教授檢查。'},
 {id: 'preset-2027-06-visa', date: '2027-06-28', type: '簽證／赴日', school: '個人行程', title: '留學簽證領取與赴日行前準備', note: '確認機票、租屋／宿舍入住日、在留卡與 SIM 卡／開戶文件。'},
 {id: 'preset-2027-09-toefl2', date: '2027-09-10', type: '英語檢定', school: '個人行程', title: 'TOEFL iBT 第 2 次衝分應試', note: '針對 2027 年 11–2028 年 2 月冬季主力批次，確認成績寄送時程（Official Score）。'},
 {id: 'preset-2027-10-check', date: '2027-10-15', type: '出願提醒', school: '個人行程', title: '冬季主力校正式要項與資格預審總複查', note: '逐校核對 2028 正式要項是否採認第 2 回 EJU、預審期限與紙本必着日。'}
];
const EXAM = /^(筆試|面試|考試|口試|試験)$/;
const APPLY_TYPE = /^(網路出願|出願截止|文件送件|資格預審|英語送分|檢定費|繳費|出願提醒)$/;
const RESULT_TYPE = /放榜|成績公布/;
const ENROLL_TYPE = /入學手續/;
const day = date => Date.parse(date + 'T00:00:00Z') / 86400000;
function shiftYear(date, offset) {
 const year = Number(date.slice(0, 4)) + offset;
 const month = Number(date.slice(5, 7));
 const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
 return year + date.slice(4, 8) + String(Math.min(last, Number(date.slice(8)))).padStart(2, '0');
}
function shiftMonth(ym, delta) {
 const y = Number(ym.slice(0, 4));
 const m = Number(ym.slice(5, 7)) - 1 + delta;
 const d = new Date(Date.UTC(y, m, 1));
 return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}
function weekdayZh(dateStr) {
 const w = new Date(dateStr + 'T00:00:00Z').getUTCDay();
 return CAL_WEEKDAYS[w];
}
function jstToday() {
 return new Date().toLocaleDateString('sv-SE', {timeZone: 'Asia/Tokyo'});
}
function doneKey(e) {
 return (e.isCustom || e.mode === 'custom') ? 'custom:' + e.customId : e.mode + ':' + e.key;
}
function eventCategory(e) {
 if (EXAM.test(e.type)) return 'cat-exam';
 if (APPLY_TYPE.test(e.type)) return 'cat-apply';
 if (RESULT_TYPE.test(e.type)) return 'cat-result';
 if (ENROLL_TYPE.test(e.type)) return 'cat-enroll';
 if (e.isCustom || e.mode === 'custom') return 'cat-custom';
 return 'cat-other';
}
function normalizeCustomEvent(c) {
 return {
  customId: c.id,
  date: c.date,
  type: c.type || '其他',
  title: c.title,
  note: c.note || '',
  school: c.school || '個人行程',
  mode: 'custom',
  key: 'custom:' + c.id,
  routeIds: [],
  isCustom: true
 };
}
function buildMonthGrid(ym) {
 const y = Number(ym.slice(0, 4));
 const m = Number(ym.slice(5, 7));
 const firstDay = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
 const totalDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
 const cells = [];
 for (let i = 0; i < firstDay; i++) cells.push({date: null, dayNum: null});
 for (let d = 1; d <= totalDays; d++) {
  cells.push({date: ym + '-' + String(d).padStart(2, '0'), dayNum: d});
 }
 while (cells.length % 7 !== 0) cells.push({date: null, dayNum: null});
 return cells;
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
 return result.sort((a, b) => a.date.localeCompare(b.date));
}

function collectLayeredEvents(entries, activeLayerSet, customList = [], ids = null, selected = new Set()) {
 const out = [];
 const order = new Map(CAL_LAYER_ORDER.map((k, i) => [k, i]));
 for (const layer of CAL_LAYER_ORDER) {
  if (!activeLayerSet.has(layer)) continue;
  if (layer === 'custom') {
   for (const raw of customList) {
    const ce = normalizeCustomEvent(raw);
    if (selected.size && ce.school !== '個人行程' && !selected.has(ce.school)) continue;
    out.push(ce);
   }
  } else {
   out.push(...selectEvents(entries, layer, ids, selected));
  }
 }
 return out.sort((a, b) => a.date.localeCompare(b.date) || (order.get(a.mode) ?? 9) - (order.get(b.mode) ?? 9) || a.school.localeCompare(b.school));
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
 const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
 const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Japan STEM 2028//TW', 'CALSCALE:GREGORIAN'];
 for (const e of items) {
  const isCustom = !!(e.isCustom || e.mode === 'custom');
  const next = new Date((day(e.date) + 1) * 86400000).toISOString().slice(0, 10);
  if (isCustom) {
   const uid = encodeURIComponent('custom-' + e.customId) + '@japan-stem-2028';
   const prefix = e.school && e.school !== '個人行程' ? e.school + '｜' : '';
   const summary = '[個人行程] ' + prefix + (e.title || e.type);
   const desc = [e.type ? '類別：' + e.type : '', e.note].filter(Boolean).join('\n');
   lines.push('BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + ymd(e.date),
    'DTEND;VALUE=DATE:' + ymd(next), 'SUMMARY:' + clean(summary),
    'DESCRIPTION:' + clean(desc), 'END:VEVENT');
   continue;
  }
  const refs = e.routeIds.map(id => byId.get(id)).filter(Boolean);
  const url = e.url || refs[0]?.sources?.[0]?.url;
  const planning = e.mode === 'estimate';
  const origin = planning ? '僅供規劃，依 ' + e.year + ' 年入學資料推估。原日程 ' + e.original + '，以下時間及條件均屬往年。' : '';
  const desc = [origin, e.note, ...refs.map(r => r.unit + ' · ' + r.route)].filter(Boolean).join('\n');
  const uid = encodeURIComponent(e.mode + '-' + e.key) + '@japan-stem-2028';
  lines.push('BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + ymd(e.date),
   'DTEND;VALUE=DATE:' + ymd(next), 'SUMMARY:' + clean('[' + calendarLabels[e.mode] + '] ' + e.school + '｜' + e.type),
   'DESCRIPTION:' + clean(desc), ...(url ? ['URL:' + url] : []),
   ...(planning || e.mode === 'notice' ? ['STATUS:TENTATIVE', 'TRANSP:TRANSPARENT'] : []), 'END:VEVENT');
 }
 return lines.concat('END:VCALENDAR').map(foldLine).join('\r\n') + '\r\n';
}

const events = groupCalendar(routes, calendar);
let mode = 'official', favoritesOnly = false, visibleEvents = [];
const scheduleSchools = new Set();
const activeLayers = new Set(['official', 'notice', 'estimate', 'custom']);
let calView = 'month', calMonth = '', calSelectedDate = '', calFormOpen = false, calEditingId = '', calDoneFilter = '', calMatrixIndex = -1, calLastMonthFilter = '', calLastTypeFilter = '';

function calDoneSet() {
 return new Set(state.doneEvents || []);
}
function calIsDone(e) {
 return calDoneSet().has(doneKey(e));
}
function calEventLabel(e) {
 return e.isCustom ? e.title : (e.school + ' ' + e.type);
}
function calPillLabel(e) {
 if (e.isCustom) return e.title;
 const shortSchool = e.school.replace('大學', '').replace('JASSO・', '');
 return shortSchool + '・' + e.type;
}
function exportIcs() {
 const items = visibleEvents;
 if (!items.length) return notice('目前沒有可匯出的日期');
 const activeList = [...activeLayers];
 const name = activeList.length === 1 ? calendarLabels[activeList[0]] : '個人備考日程';
 const url = URL.createObjectURL(new Blob([makeIcs(items)], {type: 'text/calendar;charset=utf-8'}));
 const a = document.createElement('a');
 a.href = url;
 a.download = '日本升學-' + name + '.ics';
 a.click();
 setTimeout(() => URL.revokeObjectURL(url), 1000);
 notice('已匯出 ' + items.length + ' 筆日程（' + name + '）');
}
function eventRow(e, index, compact = false) {
 const dk = doneKey(e), isDone = calIsDone(e);
 const refs = (e.routeIds || []).map(id => byId.get(id)).filter(Boolean);
 const links = refs.map(r => btn('detail', r.id, r.unit + '・' + r.route, false, 'btn-sm')).join('');
 const origin = e.mode === 'estimate' ? '<p class="meta">依 ' + e.year + ' 入學推估 · 原日程 ' + e.original + '，以下為往年條件</p>' : '';
 const titleHtml = e.isCustom
  ? '<b>' + esc(e.title) + '</b> <span class="badge">' + esc(e.type) + '</span>' + (e.school && e.school !== '個人行程' ? ' <small class="muted">· ' + esc(e.school) + '</small>' : '')
  : '<b>' + esc(e.school) + '　' + esc(e.type) + '</b>';
 const customActs = e.isCustom
  ? '<div class="actions" style="margin-top:6px">' + btn('cal-edit', e.customId, '編輯', false, 'btn-sm btn-soft') + btn('cal-del', e.customId, '刪除', false, 'btn-sm btn-ghost') + '</div>'
  : '';
 const refHtml = e.isCustom
  ? customActs
  : (refs.length ? '<details class="references"><summary>適用途徑（' + refs.length + '）</summary><div class="actions">' + links + '</div></details>' : (e.url ? link(e.url, '官方日程') : ''));
 const cls = 'event' + (e.mode === 'estimate' ? ' is-estimate' : '') + (isDone ? ' is-done' : '') + (compact ? ' is-compact' : '');
 return '<article id="event-' + index + '" class="' + cls + '">'
  + '<div class="event-date">'
  + (compact ? '' : '<b>' + e.date + '</b>')
  + '<div class="event-meta-row">' + badge(e.mode, calendarLabels[e.mode]) + '</div>'
  + '<label class="cal-check"><input type="checkbox" data-cal-done="' + esc(dk) + '" ' + (isDone ? 'checked' : '') + '><span>' + (isDone ? '已完成' : '標記完成') + '</span></label>'
  + '</div>'
  + '<div class="event-body"><div class="event-title">' + titleHtml + '</div>' + origin
  + (e.note ? '<p>' + esc(e.note) + '</p>' : '')
  + refHtml + '</div></article>';
}
function timeline(items) {
 const months = [...new Set(items.map(e => e.date.slice(0, 7)))];
 if (!months.length) return '';
 const groups = new Map();
 const ds = calDoneSet();
 items.forEach((e, i) => {
  const rowKey = e.isCustom ? '個人行程' : e.school;
  if (!groups.has(rowKey)) groups.set(rowKey, new Map());
  const row = groups.get(rowKey), month = e.date.slice(0, 7);
  if (!row.has(month)) row.set(month, []);
  row.get(month).push([i, e]);
 });
 return '<div class="scroll timegrid"><table class="mini"><thead><tr><th>院校／類別</th>'
  + months.map(m => '<th>' + m + '</th>').join('') + '</tr></thead><tbody>'
  + [...groups].map(([s, row]) => '<tr><th>' + esc(s) + '</th>' + months.map(month => '<td>'
   + (row.get(month) || []).map(([i, e]) => {
    const isDone = ds.has(doneKey(e));
    const cls = 'daylink ' + eventCategory(e) + (e.mode === 'estimate' ? ' is-estimate' : '') + (isDone ? ' is-done' : '');
    const lbl = e.isCustom ? e.date.slice(-2) + ' 日 ' + e.title : e.date.slice(-2) + ' 日 ' + e.type;
    return '<button class="' + cls + '" data-action="cal-matrix-pick" data-id="' + i + '" title="' + esc(calEventLabel(e) + '（' + calendarLabels[e.mode] + '）') + '">' + (isDone ? '✓ ' : '') + esc(lbl) + '</button>';
   }).join('') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>'
  + (calMatrixIndex >= 0 && items[calMatrixIndex] ? '<div class="cal-matrix-detail"><h4>已選項目</h4>' + eventRow(items[calMatrixIndex], calMatrixIndex, false) + '</div>' : '');
}
function conflicts(items) {
 const exams = items.filter(e => e.routeIds.length && EXAM.test(e.type));
 const pairs = new Set();
 for (const [i, a] of exams.entries()) for (const b of exams.slice(i + 1)) {
  if (a.school === b.school) continue;
  const gap = day(b.date) - day(a.date);
  if (gap > 1) break;
  const tagA = a.mode === 'estimate' ? '[推估]' : '';
  const tagB = b.mode === 'estimate' ? '[推估]' : '';
  pairs.add(a.date + ' ' + a.school + tagA + '、' + b.school + tagB + (gap ? ' 相隔一天' : ' 同日'));
 }
 const note = activeLayers.has('estimate') ? '已跨圖層比對；含 [推估] 之項目可能重疊，須等正式日程確認。' : '僅比對目前篩選內的校別考試。';
 return '<details class="cal-conflicts"><summary>跨圖層撞期檢查 · 同日或相鄰考試（' + pairs.size + '）</summary><p class="muted">' + note + '</p>'
  + (pairs.size ? '<div class="conflict-list">' + [...pairs].map(pair => '<p>' + esc(pair) + '</p>').join('') + '</div>' : '<p class="muted">目前篩選範圍內無同日或相鄰考試。</p>')
  + '<p class="muted">送件、繳費與入學手續請另按事件類型篩選或切換月曆檢視。</p></details>';
}
function calBoardHtml(allLayered, filtered) {
 const today = jstToday();
 const ds = calDoneSet();
 const favSet = new Set(state.favorites);
 // Key countdown items: official national exams + upcoming undone personal/favorite events
 const nationalUp = events.filter(e => e.mode === 'official' && !e.routeIds.length && e.date >= today && !ds.has(doneKey(e)))
  .map(e => ({date: e.date, title: e.note, sub: e.school, mode: e.mode, dk: doneKey(e)}));
 const keyCustom = (state.customEvents || []).filter(c => c.date >= today && !ds.has('custom:' + c.id))
  .map(c => ({date: c.date, title: c.title, sub: (c.school && c.school !== '個人行程' ? c.school + ' · ' : '') + c.type, mode: 'custom', dk: 'custom:' + c.id}));
 const keyFav = allLayered.filter(e => !e.isCustom && e.mode !== 'history' && e.routeIds.some(id => favSet.has(id)) && e.date >= today && !ds.has(doneKey(e)))
  .map(e => ({date: e.date, title: e.school + ' ' + e.type, sub: calendarLabels[e.mode], mode: e.mode, dk: doneKey(e)}));
 const countdownPool = [...nationalUp, ...keyCustom, ...keyFav];
 const seenKey = new Set();
 const countdowns = countdownPool.filter(x => { if (seenKey.has(x.dk)) return false; seenKey.add(x.dk); return true; })
  .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);

 const doneCount = filtered.filter(e => ds.has(doneKey(e))).length;
 const totalCount = filtered.length;
 const pct = totalCount ? Math.round(doneCount / totalCount * 100) : 0;
 const limitDay = day(today) + 30;
 const upcomingUndone = allLayered.filter(e => e.mode !== 'history' && e.date >= today && !ds.has(doneKey(e)));
 const soon30 = upcomingUndone.filter(e => day(e.date) <= limitDay);
 const todoShow = (soon30.length ? soon30 : upcomingUndone).slice(0, 4);
 const todoEmptyNote = soon30.length ? '' : '<p class="muted cal-board-note">未來 30 天內暫無待辦，以下顯示最近即將到來的未完成項目：</p>';

 const daysLeft = d => { const n = day(d) - day(today); return n > 0 ? '還有 ' + n + ' 天' : '今天'; };
 return '<div class="cal-board">'
  + '<article class="panel cal-board-card"><div class="bar" style="margin:0 0 8px"><h3 style="margin:0">關鍵節點倒數</h3><span class="muted">' + esc(today) + ' (JST)</span></div>'
  + (countdowns.length ? '<div class="cal-mini-list">' + countdowns.map(x =>
   '<button type="button" class="cal-mini-item" data-action="cal-jump-date" data-id="' + esc(x.date) + '">'
   + '<span class="cal-mini-date"><b>' + x.date.slice(5).replace('-', '/') + '</b><small>' + x.date.slice(0, 4) + '</small></span>'
   + '<span class="cal-mini-body"><strong>' + esc(x.title) + '</strong><small>' + badge(x.mode, calendarLabels[x.mode]) + ' ' + esc(x.sub) + '</small></span>'
   + '<span class="cal-days">' + daysLeft(x.date) + '</span></button>').join('') + '</div>'
   : '<p class="muted">目前沒有尚未到期的關鍵節點。</p>')
  + '</article>'
  + '<article class="panel cal-board-card"><div class="bar" style="margin:0 0 8px"><h3 style="margin:0">近期 30 天待辦</h3><span class="score-pill">' + doneCount + ' / ' + totalCount + ' 完成（' + pct + '%）</span></div>'
  + '<progress value="' + doneCount + '" max="' + Math.max(totalCount, 1) + '" style="width:100%;margin-bottom:8px"></progress>'
  + (todoShow.length ? todoEmptyNote + '<div class="cal-mini-list">' + todoShow.map(e => {
   const dk = doneKey(e);
   return '<div class="cal-todo-row">'
    + '<label class="cal-todo-check"><input type="checkbox" data-cal-done="' + esc(dk) + '" aria-label="標記完成：' + esc(calEventLabel(e)) + '"></label>'
    + '<button type="button" class="cal-mini-item is-inline" data-action="cal-jump-date" data-id="' + esc(e.date) + '">'
    + '<span class="cal-mini-body"><strong>' + esc(calEventLabel(e)) + '</strong><small>' + e.date + ' · ' + badge(e.mode, calendarLabels[e.mode]) + '</small></span>'
    + '<span class="cal-days">' + daysLeft(e.date) + '</span></button></div>';
  }).join('') + '</div>'
   : '<p class="muted">目前圖層中沒有未完成的未來待辦。</p>')
  + '</article></div>';
}
function calFormHtml() {
 if (!calFormOpen) return '';
 const editing = calEditingId ? (state.customEvents || []).find(x => x.id === calEditingId) : null;
 const defDate = editing ? editing.date : (calSelectedDate || jstToday());
 const defType = editing ? editing.type : CUSTOM_TYPES[0];
 const defSchool = editing ? editing.school : '個人行程';
 const defTitle = editing ? editing.title : '';
 const defNote = editing ? editing.note : '';
 return '<div class="panel cal-form-panel"><div class="bar" style="margin:0 0 10px"><h3 style="margin:0">' + (editing ? '編輯個人行程' : '新增個人行程') + '</h3>' + btn('cal-cancel', '', '關閉', false, 'btn-ghost btn-sm') + '</div>'
  + '<div class="cal-form">'
  + '<label>日期<input type="date" id="ceDate" value="' + esc(defDate) + '" required></label>'
  + '<label>類別<select id="ceType">' + options(CUSTOM_TYPES, defType) + '</select></label>'
  + '<label>關聯院校<select id="ceSchool">' + options(['個人行程', ...schools], defSchool) + '</select></label>'
  + '<label class="cal-form-wide">標題（必填）<input type="text" id="ceTitle" maxlength="120" value="' + esc(defTitle) + '" placeholder="例如：早稻田外國學生入試理由書定稿、語校學費匯款…"></label>'
  + '<label class="cal-form-wide">備註（選填）<textarea id="ceNote" rows="2" maxlength="500" placeholder="補件提醒、郵寄方式、相關網址或注意事項…">' + esc(defNote) + '</textarea></label>'
  + '</div>'
  + '<div class="actions" style="margin-top:10px">' + btn('cal-save', '', editing ? '儲存變更' : '新增行程', false, 'btn-primary btn-sm') + btn('cal-cancel', '', '取消', false, 'btn-sm') + '</div></div>';
}
function calEnsurePeriod(items) {
 const today = jstToday();
 if (!calMonth || !/^\d{4}-\d{2}$/.test(calMonth)) {
  const future = items.find(e => e.date >= today);
  calMonth = (future ? future.date : (items[0]?.date || today)).slice(0, 7);
 }
 if (!calSelectedDate || !calSelectedDate.startsWith(calMonth)) {
  const inMonth = items.find(e => e.date.startsWith(calMonth));
  calSelectedDate = inMonth ? inMonth.date : (today.startsWith(calMonth) ? today : calMonth + '-01');
 }
}
function calMonthHtml(items) {
 calEnsurePeriod(items);
 const today = jstToday();
 const byDate = new Map();
 const monthCounts = new Map();
 items.forEach((e, idx) => {
  const ym = e.date.slice(0, 7);
  monthCounts.set(ym, (monthCounts.get(ym) || 0) + 1);
  if (!byDate.has(e.date)) byDate.set(e.date, []);
  byDate.get(e.date).push([idx, e]);
 });
 const eventMonths = [...monthCounts.keys()].sort();
 const prevEvMonth = [...eventMonths].reverse().find(m => m < calMonth) || '';
 const nextEvMonth = eventMonths.find(m => m > calMonth) || '';
 const jumpMonths = [...new Set([calMonth, today.slice(0, 7), ...eventMonths])].sort();
 const gridCells = buildMonthGrid(calMonth);
 const dayItems = byDate.get(calSelectedDate) || [];
 const ymLabel = calMonth.slice(0, 4) + ' 年 ' + Number(calMonth.slice(5, 7)) + ' 月';

 const navBar = '<div class="cal-nav">'
  + '<div class="actions">'
  + btn('cal-month', shiftMonth(calMonth, -1), '‹ 上月', false, 'btn-sm')
  + '<button type="button" class="btn-sm btn-ghost" data-action="cal-month" data-id="' + esc(prevEvMonth) + '"' + (prevEvMonth ? '' : ' disabled') + '>‹ 上個有事件月</button>'
  + '</div>'
  + '<div class="cal-nav-center"><strong>' + ymLabel + '</strong>'
  + '<select id="calJumpMonth" aria-label="快速跳轉月份">'
  + jumpMonths.map(m => '<option value="' + m + '" ' + (m === calMonth ? 'selected' : '') + '>' + m + '（' + (monthCounts.get(m) || 0) + '）</option>').join('')
  + '</select></div>'
  + '<div class="actions">'
  + btn('cal-month', today.slice(0, 7), '今天', false, 'btn-sm btn-soft')
  + '<button type="button" class="btn-sm btn-ghost" data-action="cal-month" data-id="' + esc(nextEvMonth) + '"' + (nextEvMonth ? '' : ' disabled') + '>下個有事件月 ›</button>'
  + btn('cal-month', shiftMonth(calMonth, 1), '下月 ›', false, 'btn-sm')
  + '</div></div>';

 const headRow = '<div class="cal-grid cal-weekdays">' + CAL_WEEKDAYS.map((w, i) => '<div class="' + (i === 0 ? 'is-sun' : i === 6 ? 'is-sat' : '') + '">' + w + '</div>').join('') + '</div>';
 const ds = calDoneSet();
 const bodyCells = '<div class="cal-grid cal-days-grid">' + gridCells.map(cell => {
  if (!cell.date) return '<div class="cal-cell is-empty" aria-hidden="true"></div>';
  const list = byDate.get(cell.date) || [];
  const dow = new Date(cell.date + 'T00:00:00Z').getUTCDay();
  const isToday = cell.date === today;
  const isSel = cell.date === calSelectedDate;
  const pills = list.slice(0, 3).map(([, e]) => {
   const isDone = ds.has(doneKey(e));
   return '<span class="cal-pill ' + eventCategory(e) + (e.mode === 'estimate' ? ' is-estimate' : '') + (isDone ? ' is-done' : '') + '" title="' + esc(calEventLabel(e)) + '">' + (isDone ? '✓ ' : '') + esc(calPillLabel(e)) + '</span>';
  }).join('');
  const dots = list.length ? '<span class="cal-dots" aria-hidden="true">' + list.slice(0, 5).map(([, e]) => '<i class="' + eventCategory(e) + (e.mode === 'estimate' ? ' is-estimate' : '') + (ds.has(doneKey(e)) ? ' is-done' : '') + '"></i>').join('') + '</span>' : '';
  const more = list.length > 3 ? '<span class="cal-more">+' + (list.length - 3) + ' 項</span>' : '';
  const cls = 'cal-cell' + (isToday ? ' is-today' : '') + (isSel ? ' is-selected' : '') + (list.length ? ' has-events' : '') + (dow === 0 ? ' is-sun' : dow === 6 ? ' is-sat' : '');
  return '<button type="button" class="' + cls + '" data-action="cal-pickday" data-id="' + cell.date + '" aria-pressed="' + isSel + '" aria-label="' + cell.date + '（' + list.length + ' 項日程）">'
   + '<span class="cal-num">' + cell.dayNum + (isToday ? '<small class="cal-today-tag">今</small>' : '') + '</span>'
   + '<span class="cal-pills">' + pills + more + '</span>' + dots + '</button>';
 }).join('') + '</div>';

 const sideHtml = '<aside class="cal-side panel"><div class="bar" style="margin:0 0 8px"><div><h3 style="margin:0">' + esc(calSelectedDate) + '</h3><small class="muted">星期' + weekdayZh(calSelectedDate) + ' · ' + dayItems.length + ' 項日程</small></div>'
  + btn('cal-add-on-day', calSelectedDate, '+ 新增', false, 'btn-soft btn-sm') + '</div>'
  + (dayItems.length ? '<div class="cal-side-list">' + dayItems.map(([idx, e]) => eventRow(e, idx, true)).join('') + '</div>'
   : '<p class="muted" style="margin:12px 0">此日目前沒有符合篩選條件的日程。</p>' + btn('cal-add-on-day', calSelectedDate, '+ 在此日新增個人行程', false, 'btn-sm'))
  + '<div class="cal-legend"><span><i class="cat-exam"></i>考試／面試</span><span><i class="cat-apply"></i>出願／送件</span><span><i class="cat-result"></i>放榜</span><span><i class="cat-enroll"></i>手續</span><span><i class="cat-custom"></i>個人行程</span><span class="leg-est">虛線＝推估</span></div>'
  + '</aside>';

 return '<div class="cal-shell"><div class="cal-main panel">' + navBar + headRow + bodyCells + '</div>' + sideHtml + '</div>';
}
function calListHtml(items) {
 if (!items.length) return '<p class="note">目前篩選條件下沒有任何日程，請開啟上方圖層或調整篩選條件。</p>';
 const groups = new Map();
 items.forEach((e, idx) => {
  const ym = e.date.slice(0, 7);
  if (!groups.has(ym)) groups.set(ym, []);
  groups.get(ym).push([idx, e]);
 });
 return '<div class="cal-timeline-groups">' + [...groups].map(([ym, list]) =>
  '<section class="cal-month-group"><h3 class="cal-month-heading">' + ym.slice(0, 4) + ' 年 ' + Number(ym.slice(5, 7)) + ' 月 <span class="muted">（' + list.length + ' 項）</span></h3>'
  + '<div class="event-list">' + list.map(([idx, e]) => eventRow(e, idx, false)).join('') + '</div></section>'
 ).join('') + '</div>';
}
function calLayerCounts() {
 const counts = {};
 for (const k of CAL_LAYER_ORDER) {
  if (k === 'custom') counts[k] = (state.customEvents || []).length;
  else counts[k] = selectEvents(events, k).length;
 }
 return counts;
}
function calSyncControls() {
 document.querySelectorAll('button[data-action="cal-view"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === calView));
 document.querySelectorAll('button[data-action="cal-layer"]').forEach(b => b.setAttribute('aria-pressed', activeLayers.has(b.dataset.id)));
 const counts = calLayerCounts();
 document.querySelectorAll('[data-layer-count]').forEach(el => {
  el.textContent = counts[el.dataset.layerCount] ?? 0;
 });
 const sum = q('.adv-filter > summary');
 if (sum) sum.textContent = '篩選院校與檢查併願' + (scheduleSchools.size ? '（已選 ' + scheduleSchools.size + ' 校）' : '');
}
function calRefreshView() {
 if (tab !== 'schedule' || !q('#cal')) return;
 const ids = favoritesOnly ? new Set(state.favorites) : null;
 const allLayered = collectLayeredEvents(events, activeLayers, state.customEvents || [], ids, scheduleSchools);
 const monthVal = q('#month')?.value || '';
 const typeVal = q('#eventtype')?.value || '';
 const doneVal = q('#donestatus')?.value || calDoneFilter;
 calDoneFilter = doneVal;
 const ds = calDoneSet();
 visibleEvents = allLayered.filter(e =>
  (!monthVal || e.date.startsWith(monthVal)) &&
  (!typeVal || e.type === typeVal) &&
  (!doneVal || (doneVal === 'done' ? ds.has(doneKey(e)) : !ds.has(doneKey(e))))
 );
 if (monthVal && monthVal !== calLastMonthFilter && calView === 'month') {
  calMonth = monthVal;
  const firstInM = visibleEvents.find(e => e.date.startsWith(calMonth));
  calSelectedDate = firstInM ? firstInM.date : calMonth + '-01';
 }
 calLastMonthFilter = monthVal;
 calLastTypeFilter = typeVal;

 const boardEl = q('#calBoard');
 if (boardEl) boardEl.innerHTML = calBoardHtml(allLayered, visibleEvents);

 const schoolCount = visibleEvents.filter(e => e.routeIds.length).length;
 const customCount = visibleEvents.filter(e => e.isCustom).length;
 const nationalCount = visibleEvents.length - schoolCount - customCount;
 const summaryBar = '<div class="bar cal-summary-bar"><span class="muted">目前顯示 <b>' + visibleEvents.length + '</b> 項（校別 ' + schoolCount + ' · 全國 ' + nationalCount + ' · 個人 ' + customCount + '）</span>'
  + '<div class="actions">' + (visibleEvents.length ? btn('ics', '', '匯出目前 .ics', false, 'btn-soft btn-sm') : '') + '</div></div>';
 let body = '';
 if (calView === 'month') body = calMonthHtml(visibleEvents);
 else if (calView === 'matrix') body = (visibleEvents.length ? timeline(visibleEvents) : '<p class="note">目前篩選條件下沒有可顯示於矩陣的日程。</p>');
 else body = calListHtml(visibleEvents);
 q('#cal').innerHTML = summaryBar + conflicts(visibleEvents) + body;
 calSyncControls();
}
function calUpdateFilterOptions() {
 const base = collectLayeredEvents(events, activeLayers, state.customEvents || []);
 const mSel = q('#month'), tSel = q('#eventtype');
 if (mSel) {
  const prev = mSel.value;
  const months = [...new Set(base.map(e => e.date.slice(0, 7)))].sort();
  mSel.innerHTML = '<option value="">全部月份</option>' + options(months, months.includes(prev) ? prev : '');
 }
 if (tSel) {
  const prev = tSel.value;
  const types = [...new Set(base.map(e => e.type))];
  tSel.innerHTML = '<option value="">全部事件</option>' + options(types, types.includes(prev) ? prev : '');
 }
}
function calRenderForm() {
 const wrap = q('#calFormWrap');
 if (wrap) wrap.innerHTML = calFormHtml();
 if (calFormOpen) q('#ceTitle')?.focus();
}
function toggleEventDone(dk, checked) {
 const s = new Set(state.doneEvents || []);
 if (checked) s.add(dk); else s.delete(dk);
 state.doneEvents = [...s];
 persist();
 if (tab === 'schedule') calRefreshView();
}
function handleCalendarAction(action, id) {
 switch (action) {
 case 'cal-view':
  calView = id;
  calMatrixIndex = -1;
  calRefreshView();
  break;
 case 'cal-layer':
  if (activeLayers.has(id)) activeLayers.delete(id); else activeLayers.add(id);
  calMatrixIndex = -1;
  calUpdateFilterOptions();
  calRefreshView();
  break;
 case 'cal-month':
  if (!id) break;
  calMonth = id;
  if (q('#month')) q('#month').value = '';
  calLastMonthFilter = '';
  {
   const inM = visibleEvents.find(e => e.date.startsWith(calMonth));
   const today = jstToday();
   calSelectedDate = inM ? inM.date : (today.startsWith(calMonth) ? today : calMonth + '-01');
  }
  calRefreshView();
  break;
 case 'cal-pickday':
  calSelectedDate = id;
  calRefreshView();
  break;
 case 'cal-jump-date':
  if (!id) break;
  calSelectedDate = id;
  calMonth = id.slice(0, 7);
  calView = 'month';
  if (q('#month')) q('#month').value = '';
  calLastMonthFilter = '';
  calRefreshView();
  q('.cal-shell')?.scrollIntoView({behavior: 'smooth', block: 'start'});
  break;
 case 'cal-matrix-pick':
  calMatrixIndex = Number(id);
  calRefreshView();
  break;
 case 'cal-toggleform':
  calFormOpen = !calFormOpen;
  calEditingId = '';
  calRenderForm();
  break;
 case 'cal-add-on-day':
  calSelectedDate = id || calSelectedDate || jstToday();
  calEditingId = '';
  calFormOpen = true;
  calRenderForm();
  q('#calFormWrap')?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  break;
 case 'cal-edit':
  calEditingId = id;
  calFormOpen = true;
  calRenderForm();
  q('#calFormWrap')?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  break;
 case 'cal-cancel':
  calFormOpen = false;
  calEditingId = '';
  calRenderForm();
  break;
 case 'cal-save': {
  const dateVal = (q('#ceDate')?.value || '').trim();
  const typeVal = (q('#ceType')?.value || '其他').trim();
  const schoolVal = (q('#ceSchool')?.value || '個人行程').trim();
  const titleVal = (q('#ceTitle')?.value || '').trim().slice(0, 120);
  const noteVal = (q('#ceNote')?.value || '').trim().slice(0, 500);
  if (!isIsoDate(dateVal)) { notice('請輸入有效日期（YYYY-MM-DD）'); return; }
  if (!titleVal) { notice('請輸入行程標題'); q('#ceTitle')?.focus(); return; }
  if (!Array.isArray(state.customEvents)) state.customEvents = [];
  if (calEditingId) {
   const idx = state.customEvents.findIndex(x => x.id === calEditingId);
   if (idx >= 0) state.customEvents[idx] = {id: calEditingId, date: dateVal, type: typeVal, school: schoolVal, title: titleVal, note: noteVal};
   notice('已更新個人行程');
  } else {
   const newId = 'ce-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
   state.customEvents.push({id: newId, date: dateVal, type: typeVal, school: schoolVal, title: titleVal, note: noteVal});
   notice('已新增個人行程');
  }
  state.customEvents.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  persist();
  activeLayers.add('custom');
  if (q('#month') && q('#month').value && !dateVal.startsWith(q('#month').value)) {
   q('#month').value = '';
   calLastMonthFilter = '';
  }
  calMonth = dateVal.slice(0, 7);
  calSelectedDate = dateVal;
  calFormOpen = false;
  calEditingId = '';
  calRenderForm();
  calUpdateFilterOptions();
  calRefreshView();
  break;
 }
 case 'cal-del': {
  const target = (state.customEvents || []).find(x => x.id === id);
  if (!target) break;
  state.customEvents = state.customEvents.filter(x => x.id !== id);
  state.doneEvents = (state.doneEvents || []).filter(k => k !== 'custom:' + id);
  if (calEditingId === id) { calEditingId = ''; calFormOpen = false; calRenderForm(); }
  persist();
  calMatrixIndex = -1;
  calUpdateFilterOptions();
  calRefreshView();
  notice('已刪除「' + target.title + '」');
  break;
 }
 case 'cal-presets': {
  if (!Array.isArray(state.customEvents)) state.customEvents = [];
  const existing = new Set(state.customEvents.map(x => x.id));
  let added = 0;
  for (const p of CAL_PRESETS_2027) {
   if (existing.has(p.id)) continue;
   state.customEvents.push({...p});
   added++;
  }
  if (added) {
   state.customEvents.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
   persist();
   activeLayers.add('custom');
   calUpdateFilterOptions();
   calRefreshView();
   notice('已加入 ' + added + ' 項 2027.7 赴日備考建議節點');
  } else {
   notice('所有建議節點皆已在個人行程中');
  }
  break;
 }
 case 'cal-school-quick': {
  scheduleSchools.clear();
  if (id === 'fav') {
   for (const rid of state.favorites) {
    const r = byId.get(rid);
    if (r) scheduleSchools.add(r.school);
   }
   notice(scheduleSchools.size ? '已勾選 ' + scheduleSchools.size + ' 所收藏院校' : '目前尚未收藏任何途徑');
  }
  document.querySelectorAll('input[data-school]').forEach(inp => { inp.checked = scheduleSchools.has(inp.dataset.school); });
  calRefreshView();
  break;
 }
 }
}
function schedule() {
 calMatrixIndex = -1;
 const counts = calLayerCounts();
 const allInit = collectLayeredEvents(events, activeLayers, state.customEvents || []);
 calEnsurePeriod(allInit);
 const viewSwitcher = '<div class="seg" role="group" aria-label="檢視模式">'
  + [['month', '月曆視圖'], ['list', '時間軸清單'], ['matrix', '院校矩陣']].map(([k, label]) => btn('cal-view', k, label, k === calView)).join('')
  + '</div>';
 const layerBtns = CAL_LAYER_ORDER.map(k =>
  '<button type="button" class="layer-btn cal-layer-' + k + '" data-action="cal-layer" data-id="' + k + '" aria-pressed="' + activeLayers.has(k) + '">'
  + '<i class="cal-layer-dot"></i><span>' + calendarLabels[k] + (k === 'estimate' ? '（2028）' : '') + '</span><b class="cal-layer-num" data-layer-count="' + k + '">' + (counts[k] ?? 0) + '</b></button>'
 ).join('');
 const months = [...new Set(allInit.map(e => e.date.slice(0, 7)))].sort();
 const types = [...new Set(allInit.map(e => e.type))];
 view.innerHTML = section('個人備考日程表', '日本時間（JST） · 支援疊加官方日程、2028 往年推估與個人里程碑，勾選與自訂行程自動保存並可備份。', viewSwitcher)
  + '<div id="calBoard"></div>'
  + '<div class="cal-toolbar actions">'
  + btn('cal-toggleform', '', '+ 新增個人行程', false, 'btn-primary btn-sm')
  + btn('cal-presets', '', '✦ 一鍵加入 2027.7 赴日備考建議節點', false, 'btn-soft btn-sm')
  + btn('ics', '', '匯出目前日程 .ics', false, 'btn-sm')
  + '</div>'
  + '<div id="calFormWrap">' + calFormHtml() + '</div>'
  + '<div class="filter-panel">'
  + '<div class="cal-layers" role="group" aria-label="日程圖層開關"><span class="muted">顯示圖層</span>' + layerBtns + '</div>'
  + '<div class="filters">'
  + sel('month', '全部月份', months, calLastMonthFilter)
  + sel('eventtype', '全部事件', types, calLastTypeFilter)
  + '<select id="donestatus" aria-label="完成狀態"><option value="">全部狀態</option><option value="todo"' + (calDoneFilter === 'todo' ? ' selected' : '') + '>僅未完成</option><option value="done"' + (calDoneFilter === 'done' ? ' selected' : '') + '>僅已完成</option></select>'
  + '<label><input type="checkbox" id="favoritesOnly" ' + (favoritesOnly ? 'checked' : '') + '> 僅收藏途徑、全國考試與個人行程</label>'
  + '</div>'
  + '<details class="adv-filter"><summary>篩選院校與檢查併願' + (scheduleSchools.size ? '（已選 ' + scheduleSchools.size + ' 校）' : '') + '</summary>'
  + '<div class="actions" style="margin-bottom:8px">' + btn('cal-school-quick', 'fav', '只勾收藏院校', false, 'btn-soft btn-sm') + btn('cal-school-quick', 'clear', '清除院校篩選', false, 'btn-ghost btn-sm') + '</div>'
  + '<div class="school-pick">' + schools.map(s => '<label><input type="checkbox" data-school="' + esc(s) + '" ' + (scheduleSchools.has(s) ? 'checked' : '') + '>' + esc(s) + '</label>').join('') + '</div></details>'
  + '</div><div id="cal"></div>';
 view.oninput = e => {
  if (e.target.closest('#calFormWrap') || e.target.dataset.calDone || e.target.id === 'calJumpMonth') return;
  if (e.target.id === 'favoritesOnly') favoritesOnly = e.target.checked;
  const school = e.target.dataset.school;
  if (school) {
   e.target.checked ? scheduleSchools.add(school) : scheduleSchools.delete(school);
  }
  calMatrixIndex = -1;
  calRefreshView();
 };
 calRefreshView();
}
