const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('dist/index.html','utf8');
const {routes,calendar} = JSON.parse(html.match(/id="db">([\s\S]*?)<\/script>/)[1]);
const byId = new Map(routes.map(r=>[r.id,r]));
const runtime = {routes,calendar,byId,TextEncoder};
new vm.Script(html.split('<script>')[1].split('</script>')[0]);
vm.runInNewContext(fs.readFileSync('src/calendar.js','utf8')+'\nthis.grouped=events;\nthis.presets=CAL_PRESETS_2027;',runtime);
const {grouped,selectEvents,collectLayeredEvents,doneKey,buildMonthGrid,makeIcs,shiftYear,presets} = runtime;

// --- 原有核心邏輯測試 ---
const original = routes.filter(r=>r.year<2028 && r.events.length);
const historical = selectEvents(grouped,'history');
const links = historical.flatMap(e=>e.routeIds);
assert.equal(new Set(links).size,original.length);
assert.equal(links.length,original.flatMap(r=>r.events).length);
for (const r of original) {
 const selected = selectEvents(grouped,'history',new Set([r.id]));
 assert.equal(selected.length,r.events.length);
 assert.equal(makeIcs(selected).split('BEGIN:VEVENT').length-1,r.events.length);
}
const both=original.slice(0,2).map(r=>r.id);
const plan=ids=>selectEvents(grouped,'estimate',new Set(ids));
assert.equal(plan(both).length,9);
assert.equal(plan(both)[0].routeIds.length,2);
const uid=items=>makeIcs(items).replaceAll('\r\n ','').match(/UID:.+/g);
assert.deepEqual(uid(plan(both)),uid(plan(both.slice(1))));
assert.equal(shiftYear('2024-02-29',1),'2025-02-28');
assert(!makeIcs(selectEvents(grouped,'official')).includes('推估'));

// --- 方案 C：多圖層疊加、個人行程、月曆格、備份相容測試 ---
const sampleCustom = [
 {id:'ce-1',date:'2027-06-10',type:'英語檢定',school:'個人行程',title:'TOEFL 模考',note:'計時模擬'},
 {id:'ce-2',date:'2027-10-05',type:'出願提醒',school:routes[0].school,title:'檢查募集要項',note:'核對 EJU 場次'}
];
const officialCount = selectEvents(grouped,'official').length;
const estimateCount = selectEvents(grouped,'estimate').length;
const layered = collectLayeredEvents(grouped, new Set(['official','estimate','custom']), sampleCustom);
assert.equal(layered.length, officialCount + estimateCount + sampleCustom.length);
for (let i = 1; i < layered.length; i++) {
 assert(layered[i-1].date <= layered[i].date, 'layered events must be sorted by date');
}

// 院校篩選與收藏篩選下的多圖層行為
const filterSchool = routes[0].school;
const filteredBySchool = collectLayeredEvents(grouped, new Set(['official','estimate','custom']), sampleCustom, null, new Set([filterSchool]));
assert(filteredBySchool.some(e => e.isCustom && e.customId === 'ce-1'), 'generic custom event stays visible');
assert(filteredBySchool.some(e => e.isCustom && e.customId === 'ce-2'), 'matching school custom event stays visible');
const otherSchoolCustom = [{id:'ce-other',date:'2027-05-01',type:'其他',school:'不存在的學校',title:'應被過濾',note:''}];
const filteredOut = collectLayeredEvents(grouped, new Set(['custom']), otherSchoolCustom, null, new Set([filterSchool]));
assert.equal(filteredOut.length, 0);
const favLayered = collectLayeredEvents(grouped, new Set(['official','custom']), sampleCustom, new Set([routes[0].id]));
assert(favLayered.some(e => !e.routeIds.length && e.mode === 'official'), 'national events stay visible in fav filter');
assert(favLayered.some(e => e.isCustom && e.customId === 'ce-1'), 'custom events stay visible in fav filter');

// doneKey 穩定性
assert.equal(doneKey(plan(both)[0]), doneKey(plan(both.slice(1))[0]));
assert.equal(doneKey({isCustom:true,mode:'custom',customId:'ce-1'}), 'custom:ce-1');

// 混合 .ics 匯出
const mixed = [
 selectEvents(grouped,'official')[0],
 plan(both)[0],
 ...layered.filter(e => e.isCustom)
];
const mixedIcs = makeIcs(mixed).replaceAll('\r\n ','');
assert.equal(mixedIcs.split('BEGIN:VEVENT').length-1, mixed.length);
assert(mixedIcs.includes('[個人行程] TOEFL 模考'));
assert(mixedIcs.includes('UID:custom-ce-1@japan-stem-2028'));
assert(mixedIcs.includes('STATUS:TENTATIVE'));
assert(!mixedIcs.includes('undefined'));

// buildMonthGrid 月曆計算（含平年／閏年）
const g2028Feb = buildMonthGrid('2028-02');
assert.equal(g2028Feb.length % 7, 0);
const days2028Feb = g2028Feb.filter(c => c.date);
assert.equal(days2028Feb.length, 29);
assert.equal(g2028Feb.findIndex(c => c.date === '2028-02-01'), new Date('2028-02-01T00:00:00Z').getUTCDay());
const days2027Feb = buildMonthGrid('2027-02').filter(c => c.date);
assert.equal(days2027Feb.length, 28);

// CAL_PRESETS_2027 結構檢查
assert(Array.isArray(presets) && presets.length >= 6);
const presetIds = new Set();
for (const p of presets) {
 assert(p.id && !presetIds.has(p.id), 'preset id must be unique');
 presetIds.add(p.id);
 assert(/^\d{4}-\d{2}-\d{2}$/.test(p.date), 'preset date format');
 assert(p.title && p.type && p.school);
}

// dist/index.html 內嵌 validState 與向下相容測試
const dbJson = html.match(/id="db">([\s\S]*?)<\/script>/)[1];
const fullScript = html.split('<script>')[1].split('</script>')[0];
const stubEl = () => ({textContent:'',innerHTML:'',value:'',checked:false,className:'',scrollIntoView(){},setAttribute(){},getAttribute(){return ''},closest(){return null},querySelector(){return null},querySelectorAll(){return []},addEventListener(){},focus(){},getContext(){return {fillStyle:'',beginPath(){},arc(){},fill(){},lineTo(){},closePath(){}}}});
const domStub = {
 querySelector: s => s === '#db' ? {textContent: dbJson} : stubEl(),
 querySelectorAll: () => [],
 addEventListener: () => {},
 createElement: () => stubEl()
};
const appCtx = {
 document: domStub,
 window: {addEventListener(){}, scrollTo(){}},
 location: {hash:'', protocol:'file:'},
 localStorage: {getItem(){return null}, setItem(){}, removeItem(){}},
 URL: {createObjectURL(){return ''}, revokeObjectURL(){}},
 TextEncoder, Date, Math, JSON, Map, Set, Number, String, Array, Object, Error, RegExp, encodeURIComponent, setTimeout, clearTimeout
};
vm.runInNewContext(fullScript + '\nthis._validState=validState;\nthis._isIsoDate=isIsoDate;', appCtx);
assert.equal(appCtx._isIsoDate('2028-02-29'), true);
assert.equal(appCtx._isIsoDate('2027-02-29'), false);
assert.equal(appCtx._isIsoDate('2027-13-01'), false);
const v1 = appCtx._validState({version:1,favorites:[],done:[]});
assert.deepEqual(Array.from(v1.customEvents), []);
assert.deepEqual(Array.from(v1.doneEvents), []);
const v2Dirty = appCtx._validState({
 version:2, favorites:[],
 customEvents:[
  {id:'ok1',date:'2027-06-15',type:'語校申請',school:'個人行程',title:'A'.repeat(200),note:'備註'},
  {id:'ok1',date:'2027-06-16',type:'重複ID',school:'個人行程',title:'重複'},
  {id:'badDate',date:'2027-02-31',type:'其他',school:'個人行程',title:'非法日期'},
  {id:'badTitle',date:'2027-06-15',type:'其他',school:'個人行程',title:'   '}
 ],
 doneEvents:['custom:ok1','custom:ok1','',123,'x'.repeat(300)]
});
assert.equal(v2Dirty.customEvents.length, 1);
assert.equal(v2Dirty.customEvents[0].title.length, 120);
assert.deepEqual(Array.from(v2Dirty.doneEvents), ['custom:ok1']);

console.log(original.length, links.length, historical.length, plan(both).length, 'planC-ok');
