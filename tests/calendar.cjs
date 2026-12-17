const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('dist/index.html','utf8');
const {routes,calendar} = JSON.parse(html.match(/id="db">([\s\S]*?)<\/script>/)[1]);
const byId = new Map(routes.map(r=>[r.id,r]));
const runtime = {routes,calendar,byId,TextEncoder};
new vm.Script(html.split('<script>')[1].split('</script>')[0]);
vm.runInNewContext(fs.readFileSync('src/calendar.js','utf8')+'\nthis.grouped=events;',runtime);
const {grouped,selectEvents,makeIcs,shiftYear} = runtime;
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
console.log(original.length,links.length,historical.length,plan(both).length);
