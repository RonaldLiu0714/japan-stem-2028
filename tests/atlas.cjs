const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('dist/index.html','utf8');
const db=html.match(/id="db">([\s\S]*?)<\/script>/)[1];
const script=html.split('<script>')[1].split('</script>')[0].split("window.addEventListener('hashchange'")[0];
const store=new Map();
const env={document:{querySelector:s=>s==='#db'?{textContent:db}:{},addEventListener(){}},
 window:{addEventListener(){}},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},TextEncoder};
vm.createContext(env);
const run=s=>vm.runInContext(s,env);
run(script);
const pts=run('allMapPoints()');
assert.equal(pts.length,new Set(pts.map(p=>p.key)).size);
assert.equal(pts.filter(x=>x.kind==='exam').length,61);
assert.equal(pts.filter(x=>x.kind==='dorm').length,17);
assert(pts.filter(x=>x.kind==='uni').every(p=>p.raw.url&&run('campusRoutes(point('+JSON.stringify(p.key)+')).length')));
assert(run('routePanel().includes("aPriority")'));
for(const mode of run('Object.keys(modes)'))assert(run('atlas.mode='+JSON.stringify(mode)+'; modePanel().length>50'));
assert.equal(run('located({lat:null,lng:null})'),false);
assert.equal(run('distMeters(35,139,35,139)'),0);
assert.equal(run('chooseTrip([{durationMillis:1},{durationMillis:9,travelAdvisory:{transitFare:{units:180}}}],"fare").durationMillis'),9);
run(`const sample={key:"mine:test",role:"住所",title:"<test>",address:"a",lat:null,lng:null,note:"n"};
 const backup={version:1,places:[sample],stars:{"mine:test":{group:"候選",note:"ok",pin:true}}};`);
assert(run('writeBook(backup)'));
assert.equal(run('cleanBook(JSON.parse(localStorage.getItem(ATLAS_KEY))).stars["mine:test"].note'),'ok');
assert(run('favoritesPanel().includes("&lt;test&gt;")'));
assert(!run('favoritesPanel().includes("<test>")'));
assert.throws(()=>run('cleanBook({...backup,places:[sample,sample]})'));
assert.throws(()=>run('cleanBook({...backup,places:[{...sample,lat:100,lng:20}]})'));
assert.throws(()=>run('cleanBook({...backup,stars:{"__bad__":{}}})'));
assert.equal(run('JSON.stringify(state).includes("mine:test")'),false);
console.log('atlas-ok',pts.length,'places');

assert(run('transitHelp(point("lang:isi-baba"),point("uni:utokyo-komaba")).includes("tokyometro.jp")'));
assert(!run('transitHelp(point("mine:test"),point("uni:utokyo-komaba")).includes("&lt;test&gt;")'));

// Google Maps navigation links (default origin omitted = current location)
const navCoord=run('gmapsDirLink(point("lang:isi-baba"))');
assert(navCoord.startsWith('https://www.google.com/maps/dir/?'));
assert(navCoord.includes('travelmode=transit'));
assert(!navCoord.includes('origin='));
assert(navCoord.includes('destination=35.71347'));
const navAddr=run('gmapsDirLink(point("mine:test"),{mode:"WALKING"})');
assert(navAddr.includes('destination=a')&&navAddr.includes('travelmode=walking')&&!navAddr.includes('origin='));
const navBoth=run('gmapsDirLink(point("uni:utokyo-komaba"),{origin:point("lang:isi-baba"),mode:"TRANSIT"})');
assert(navBoth.includes('origin=35.71347')&&navBoth.includes('destination=35.660641'));
assert(!run('routePanel().includes("從目前位置導航至目的地")'));
assert(run('atlas.to="uni:utokyo-komaba";routePanel().includes("從目前位置導航至目的地")&&routePanel().includes("依上方起終點在 Google 地圖開啟")'));
assert(run('minePanel().includes("匯出 Google 地圖 (KML)")'));
assert(run('quickNavHtml().includes("導航→住所")'));

// KML categorized export: XML escaping, coordinate order (lng,lat,0), deduplication & 10-folder cap
run(`writeBook({
 version:1,
 places:[
  {key:"mine:home1",role:"住所",title:"高田馬場 <家> & 室",address:"東京都新宿区高田馬場1-1-1",lat:35.712,lng:139.704,note:"靠車站"},
  {key:"mine:juku1",role:"私塾",title:"自選私塾",address:"東京都新宿区高田馬場2-2-2",lat:null,lng:null,note:"待定位"}
 ],
 stars:{
  "mine:home1":{group:"候選住所",note:"首選",pin:true},
  "uni:utokyo-komaba":{group:"目標大學",note:"理一",pin:true},
  "lang:isi-baba":{group:"語校清單",note:"近私塾",pin:false}
 }
});`);
const kmlType=run('buildAtlasKml("type")');
assert.equal(kmlType.total,4);
assert.equal(kmlType.unlocated,1);
assert.equal(kmlType.folderCount,4);
assert(kmlType.kml.includes('<coordinates>139.704,35.712,0</coordinates>'));
assert(kmlType.kml.includes('★ 高田馬場 &lt;家&gt; &amp; 室'));
assert(!kmlType.kml.includes('<家>'));
assert.equal((kmlType.kml.match(/<Placemark>/g)||[]).length,4);

// Test 10-folder cap in 'group' mode
run(`const manyStars={}; const unis=allMapPoints().filter(p=>p.kind==="uni").slice(0,12);
 unis.forEach((p,i)=>{manyStars[p.key]={group:"分組"+(i+1),note:"",pin:false}});
 writeBook({version:1,places:book.places,stars:manyStars});`);
const kmlCap=run('buildAtlasKml("group")');
assert(kmlCap.folderCount<=10,'KML folder count must be <= 10 for Google My Maps');
assert.equal((kmlCap.kml.match(/<Folder>/g)||[]).length,kmlCap.folderCount);
assert(kmlCap.kml.includes('<name>其他地點</name>'));

// Google Maps URL parser
const u1=run('parseGoogleMapsUrl("https://www.google.com/maps/place/%E6%9D%B1%E4%BA%AC%E5%A4%A7%E5%AD%B8/@35.661,139.684,17z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d35.660641!4d139.683151")');
assert.equal(u1.lat,35.660641);
assert.equal(u1.lng,139.683151);
assert.equal(u1.title,'東京大學');
assert.equal(run('parseGoogleMapsUrl("https://maps.app.goo.gl/abc123").short'),true);
assert.equal(run('parseGoogleMapsUrl("https://example.com")'),null);

// JSON merge, KML round-trip & Takeout GeoJSON import
const merged=run(`mergeBooks(
 {version:1,places:[{key:"mine:a",role:"住所",title:"家",address:"addr1",lat:35.71,lng:139.70,note:""}],stars:{"uni:utokyo-komaba":{group:"目標",note:"",pin:false}}},
 {version:1,places:[
  {key:"mine:dup",role:"住所",title:"家",address:"addr1",lat:35.71001,lng:139.70001,note:""},
  {key:"mine:b",role:"私塾",title:"新私塾",address:"addr2",lat:35.715,lng:139.705,note:""}
 ],stars:{"mine:dup":{group:"住處",note:"merged",pin:true},"lang:isi-baba":{group:"語校",note:"",pin:false}}}
)`);
assert.equal(merged.addedPlaces,1);
assert.equal(merged.skippedPlaces,1);
assert.equal(merged.addedStars,2);
assert.equal(merged.book.stars['mine:a'].note,'merged');
assert(!merged.book.stars['mine:dup']);

const parsedKml=run(`parseKmlPlaces(${JSON.stringify(kmlType.kml)})`);
assert.equal(parsedKml.length,4);
const kmlImp=run(`importExternalPlaces(${JSON.stringify(parsedKml)})`);
assert.equal(kmlImp.addedCount,0,'Re-importing own KML should skip existing private and built-in points');

const takeout=run(`parseTakeoutGeoJson({type:"FeatureCollection",features:[
 {type:"Feature",geometry:{type:"Point",coordinates:[139.708,35.714]},properties:{location:{name:"早稻田圖書館",address:"東京都新宿区"},Comment:"自習"}},
 {type:"Feature",geometry:{type:"Point",coordinates:[0,0]},properties:{location:{name:"無座標點",address:"東京都文京区"}}}
]})`);
assert.equal(takeout.length,2);
assert.equal(takeout[0].lat,35.714);
assert.equal(takeout[1].lat,null);
const impTakeout=run(`importExternalPlaces(${JSON.stringify(takeout)})`);
assert.equal(impTakeout.addedCount,2);
console.log('atlas-sync-ok');
