// Local map notebook. No user data enters the embedded admissions dataset.
const ATLAS_KEY='jp-stem-2028.atlas.v1', roles=['住所','語校','私塾','考場','其他'];
const atlas={mode:'探索',radius:2000,compare:[],pick:null,clusters:[],lines:[],group:'',filter:'',panel:'browse',travel:'TRANSIT',kmlGroup:'type',importMode:'merge'};
const KML_MAX_FOLDERS=10, KML_TYPE_ORDER=['住所','語校','私塾','大學校區','考場','車站・生活圈','其他'];
const KML_STYLES={home:'https://maps.google.com/mapfiles/kml/paddle/blu-circle.png',lang:'https://maps.google.com/mapfiles/kml/paddle/grn-circle.png',juku:'https://maps.google.com/mapfiles/kml/paddle/ylw-circle.png',uni:'https://maps.google.com/mapfiles/kml/paddle/purple-circle.png',exam:'https://maps.google.com/mapfiles/kml/paddle/red-circle.png',life:'https://maps.google.com/mapfiles/kml/paddle/ltblu-circle.png',other:'https://maps.google.com/mapfiles/kml/paddle/wht-circle.png'};
const xmlEsc=v=>String(v??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const xmlUnesc=s=>String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(parseInt(d,10))).replace(/&(amp|lt|gt|quot|apos);/g,(_,e)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[e]));
const newMineKey=()=>'mine:'+(typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8));
const normTitle=s=>String(s||'').replace(/^★\s*/,'').trim().toLowerCase();
const modes={探索:'lang uni juku station shopping area mine nearby',升學:'uni station mine',備考:'lang juku station mine nearby',居住:'area dorm shopping station mine nearby',通勤:'lang uni juku station mine',赴考:'exam station mine nearby',收藏:'lang uni juku station shopping area mine exam dorm'};
let nearRequest=0;
const located=p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
const distance=(a,b)=>distMeters(a.lat,a.lng,b.lat,b.lng);
function cleanBook(x){
 if(x?.version!==1||!Array.isArray(x.places)||!x.stars||typeof x.stars!=='object'||Array.isArray(x.stars))throw Error('格式不符');
 const keys=new Set(),stars=Object.create(null);
 const places=x.places.map(p=>{
  if(typeof p.key!=='string'||!/^mine:[\w-]+$/.test(p.key)||keys.has(p.key)||!roles.includes(p.role)||typeof p.title!=='string'||!p.title.trim()||typeof p.address!=='string'||(!located(p)&&(p.lat!==null||p.lng!==null||!p.address.trim())))throw Error('地點格式不符');
  keys.add(p.key);
  return {key:p.key,role:p.role,title:p.title.slice(0,100),address:p.address.slice(0,240),lat:p.lat,lng:p.lng,note:String(p.note||'').slice(0,500)};
 });
 for(const [k,v] of Object.entries(x.stars)){
  if(!/^[a-z]+:[\w-]+$/.test(k)||!v||typeof v.group!=='string'||typeof v.note!=='string')throw Error('收藏格式不符');
  stars[k]={group:v.group.slice(0,40)||'常用',note:v.note.slice(0,500),pin:!!v.pin};
 }
 return {version:1,places,stars};
}
let book=(()=>{try{const raw=localStorage.getItem(ATLAS_KEY);if(raw)return cleanBook(JSON.parse(raw))}catch{}return cleanBook({version:1,places:[],stars:{}})})();
function writeBook(next){
 try{const clean=cleanBook(next);localStorage.setItem(ATLAS_KEY,JSON.stringify(clean));book=clean;return true}
 catch{alert('未能儲存。請檢查資料格式及瀏覽器儲存空間。');return false}
}
function extraPoints(){
 const pts=book.places.map(p=>({...p,kind:'mine',sub:'我的'+p.role,raw:p}));
 for(const kind of ['exam','dorm'])for(const x of mapData[kind]||[]){
  pts.push({key:kind+':'+x.id,kind,title:x.name,sub:kind==='exam'?x.year+' '+x.session+' · 歷年參考':x.school+' · 月費 '+yen(x.fee),lat:x.lat,lng:x.lng,address:x.address,note:x.note,raw:x});
 }
 return pts.map(p=>({...p,...temporaryCoords.get(p.key)}));
}
const point=k=>allMapPoints().find(p=>p.key===k);
const layerName=p=>MAP_LAYERS.find(l=>l[0]===p.kind)?.[1];
const atlasOpt=(v,t,current)=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(t)+'</option>';
const sourceLink=(link,name)=>'<a href="'+esc(link)+'" rel="noopener" target="_blank">'+esc(name)+'</a>';
const panel=(title,html)=>'<div class="map-card"><h3>'+esc(title)+'</h3>'+html+'</div>';
const rowPoint=(p,hint)=>'<button class="atlasRow" data-action="focuspoint" data-id="'+esc(p.key)+'"><span>'+(isPointFav(p)?'★ ':'')+esc(p.title)+'</span><small>'+esc(hint||p.sub||layerName(p))+'</small></button>';
const atlasList=pts=>pts.map(p=>rowPoint(p)).join('')||'<p>沒有符合條件的地點。</p>';
function starsList(){
 return allMapPoints().filter(isPointFav).sort((a,b)=>Number(book.stars[b.key].pin)-Number(book.stars[a.key].pin)||a.title.localeCompare(b.title,'zh-Hant'));
}
function inLayer(p){
 if(!mapState.layers[p.kind])return false;
 if(atlas.mode==='收藏')return isPointFav(p)&&(!atlas.group||book.stars[p.key].group===atlas.group);
 if(atlas.mode==='升學'&&atlas.filter)return p.kind==='uni'&&campusRoutes(p).some(r=>r.tags?.includes(atlas.filter));
 return true;
}
function fallbackList(){
 const el=q('#fallbackList');if(el)el.innerHTML=atlasList(allMapPoints().filter(inLayer));
}
function rebuildPins(){
 if(!gmap){fallbackList();return}
 mapMarkers.forEach(m=>m.setMap(null));mapMarkers.clear();
 for(const p of allMapPoints().filter(located)){
  const mk=new google.maps.Marker({position:{lat:p.lat,lng:p.lng},title:p.title});
  mk.addListener('click',()=>focusMapPoint(p.key));
  mapMarkers.set(p.key,mk);
 }
 refreshMarkerIcons();syncMarkerVisibility();
}
function clusterPoints(z){
 atlas.clusters.forEach(m=>m.setMap(null));atlas.clusters=[];
 if(!gmap)return;
 const cells=new Map(),projection=gmap.getProjection?.();
 for(const p of allMapPoints()){
  const mk=mapMarkers.get(p.key);if(!mk)continue;
  const selected=p.key===mapState.selectedKey,fav=isPointFav(p);
  const visible=inLayer(p)&&(selected||fav||z>=(LAYER_MIN_ZOOM[p.kind]||0));
  mk.setMap(visible?gmap:null);
  if(!visible||selected||fav||!projection||z>=16)continue;
  const w=projection.fromLatLngToPoint(mk.getPosition()),scale=2**z/46;
  const key=Math.floor(w.x*scale)+','+Math.floor(w.y*scale);
  if(!cells.has(key))cells.set(key,[]);
  cells.get(key).push(mk);
 }
 for(const pins of cells.values()){
  if(pins.length<2)continue;
  const bounds=new google.maps.LatLngBounds();
  pins.forEach(m=>{bounds.extend(m.getPosition());m.setMap(null)});
  const mk=new google.maps.Marker({map:gmap,position:bounds.getCenter(),title:'放大查看 '+pins.length+' 個地點',label:{text:String(pins.length),color:'white',fontWeight:'700'},icon:{path:google.maps.SymbolPath.CIRCLE,fillColor:'#193b5d',fillOpacity:.94,strokeColor:'white',strokeWeight:2,scale:17}});
  mk.addListener('click',()=>{gmap.panTo(bounds.getCenter());gmap.setZoom(Math.min(17,z+2))});
  atlas.clusters.push(mk);
 }
}
function updateModes(){
 document.querySelectorAll('[data-action="atlasMode"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===atlas.mode));
 document.querySelectorAll('[data-action="maplayer"]').forEach(b=>b.setAttribute('aria-pressed',mapState.layers[b.dataset.id]));
 q('#atlasCount').textContent='★ 收藏 '+starsList().length;
 q('#atlasCompare').textContent='比較 '+atlas.compare.length+'/4';
}
function changeMode(name){
 atlas.mode=name;atlas.group='';atlas.filter='';
 for(const [k] of MAP_LAYERS)mapState.layers[k]=modes[name].split(' ').includes(k);
 updateModes();renderMapSide(null);syncMarkerVisibility();fallbackList();
}
function showSide(html){
 atlas.pick=null;
 nearRequest++;clearNearbyMarkers();gmapInfo?.close();
 atlas.lines.forEach(l=>l.setMap(null));atlas.lines=[];
 const side=q('#mapSide');side.innerHTML=html;side.scrollTop=0;
 q('.map-shell').classList.remove('folded');
 q('[data-action=atlasFold]').textContent='收合面板';
 if(q('#budgetArea'))calcBudget();
}
function focusMapPoint(key){
 const p=point(key);if(!p)return;
 if(atlas.pick&&q('#atlasForm')&&located(p)){finishPick({lat:p.lat,lng:p.lng});return}
 if(!inLayer(p)){atlas.mode='探索';mapState.layers[p.kind]=true;updateModes();fallbackList()}
 renderMapSide(p);
 if(gmap&&located(p)){
  gmap.panTo({lat:p.lat,lng:p.lng});if(gmap.getZoom()<14)gmap.setZoom(14);
  syncMarkerVisibility();
 }
 if(matchMedia('(max-width: 960px)').matches)q('#mapSide').scrollIntoView({block:'nearest'});
}
function mapPage(){
 gmap=null;gmapInfo=null;gmapCircle=null;mapMarkers.clear();
 view.innerHTML=section('東京・日本升學地圖','搜尋校區和生活設施，或加入自己的住所、語校和私塾。')+'<div id="atlas"><div class="atlasTop map-bar"><input type="search" id="atlasFind" aria-label="搜尋地點" placeholder="搜尋校名、學科、車站或地址">'+
 btn('atlasMine','','我的地點')+'<button id="atlasCount" data-action="atlasMode" data-id="收藏"></button><button id="atlasCompare" data-action="atlasCompare"></button></div>'+
 '<div class="atlasTabs">'+Object.keys(modes).slice(0,-1).map(k=>btn('atlasMode',k,k,k===atlas.mode)).join('')+'<span></span>'+btn('mapregion','tokyo','東京',mapState.region==='tokyo')+btn('mapregion','japan','全國',mapState.region==='japan')+btn('atlasLayers','','圖層設定')+btn('atlasFold','','收合面板')+'</div>'+
 '<div id="atlasLayers" hidden><div class="map-layers">'+MAP_LAYERS.map(([k,label,c,ch])=>'<button class="layer-btn" data-action="maplayer" data-id="'+k+'">'+layerBadgeHtml(k,c,ch)+label+'</button>').join('')+btn('mapstyle','paper','和紙',mapState.style==='paper')+btn('mapstyle','default','原生',mapState.style==='default')+'<small id="zoomHint"></small></div></div>'+
 '<div class="map-shell"><div class="map-stage"><div id="gmap"><div class="map-fallback">正在載入地圖…</div></div></div><aside id="mapSide" class="map-side"></aside></div>'+
 '<details class="map-keybox"><summary>底圖與查詢設定</summary><p>線上版使用 Google Maps。查詢路線、地址與周邊會把所選位置送交 Google，可能產生 API 費用。自訂金鑰僅存於此瀏覽器。</p><div class="map-keyrow"><input id="gmapKeyInput" type="password" placeholder="自訂 Google Maps API Key">'+btn('savekey','','套用')+btn('resetkey','','恢復預設')+'</div></details></div>';
 q('#atlasFind').oninput=e=>{
  const terms=e.target.value.trim().toLowerCase().split(/\s+/);
  if(!terms[0])return renderMapSide(null);
  const matches=allMapPoints().filter(p=>{
   const hay=[p.title,p.sub,p.address,p.note,p.raw.jaName,p.kind==='uni'?campusRoutes(p).map(r=>r.field+' '+r.unit+' '+(r.tags||[]).join(' ')).join(' '):'',book.stars[p.key]?.note,book.stars[p.key]?.group].join(' ').toLowerCase();
   return terms.every(t=>hay.includes(t));
  });
  showSide(panel('全部圖層 · '+matches.length+' 個結果',atlasList(matches)+btn('atlasNew','其他','新增此地址')));
 };
 changeMode(atlas.mode);initGoogleMap();
}
function quickNavHtml(pts=extraPoints().filter(p=>p.kind==='mine')){
 const order=['住所','語校','私塾','考場'];
 const list=pts.filter(p=>order.includes(p.role)&&gmapsDirLink(p)).sort((a,b)=>order.indexOf(a.role)-order.indexOf(b.role));
 if(!list.length)return '';
 return '<div class="atlasQuick"><small>從目前位置一鍵導航（Google 地圖・公共交通）</small><div class="actions">'+
  list.map(p=>'<a class="atlasNavLink soft" href="'+esc(gmapsDirLink(p))+'" target="_blank" rel="noopener">導航→'+esc(p.role)+'：'+esc(p.title.slice(0,14))+'</a>').join('')+
  '</div></div>';
}
function kmlMetaFor(p){
 if(p.role==='住所'||p.kind==='dorm')return {folder:'住所',style:'home'};
 if(p.role==='語校'||p.kind==='lang')return {folder:'語校',style:'lang'};
 if(p.role==='私塾'||p.kind==='juku')return {folder:'私塾',style:'juku'};
 if(p.kind==='uni')return {folder:'大學校區',style:'uni'};
 if(p.role==='考場'||p.kind==='exam')return {folder:'考場',style:'exam'};
 if(['station','shopping','area'].includes(p.kind))return {folder:'車站・生活圈',style:'life'};
 return {folder:'其他',style:'other'};
}
function collectExportPoints(){
 const byKey=new Map();
 for(const p of extraPoints().filter(x=>x.kind==='mine'))byKey.set(p.key,p);
 for(const p of starsList())byKey.set(p.key,p);
 return [...byKey.values()].sort((a,b)=>Number(!!book.stars[b.key]?.pin)-Number(!!book.stars[a.key]?.pin)||Number(b.kind==='mine')-Number(a.kind==='mine')||a.title.localeCompare(b.title,'zh-Hant'));
}
function buildAtlasKml(groupBy='type'){
 const pts=collectExportPoints();
 const buckets=new Map();
 let unlocated=0;
 for(const p of pts){
  if(!located(p))unlocated++;
  const star=book.stars[p.key],meta=kmlMetaFor(p);
  const rawFolder=groupBy==='group'?(star?.group||('我的'+(p.role||'其他'))):meta.folder;
  if(!buckets.has(rawFolder))buckets.set(rawFolder,[]);
  buckets.get(rawFolder).push({p,star,meta,rawFolder});
 }
 let folders=[...buckets.entries()];
 if(groupBy==='type'){
  folders.sort((a,b)=>KML_TYPE_ORDER.indexOf(a[0])-KML_TYPE_ORDER.indexOf(b[0]));
 }else{
  folders.sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'zh-Hant'));
  if(folders.length>KML_MAX_FOLDERS){
   const kept=folders.slice(0,KML_MAX_FOLDERS-1).map(([n,items])=>[n,[...items]]);
   const merged=folders.slice(KML_MAX_FOLDERS-1).flatMap(([,items])=>items.map(it=>({...it,merged:true})));
   const other=kept.find(([n])=>n==='其他地點');
   if(other){other[1].push(...merged);folders=kept}
   else folders=[...kept,['其他地點',merged]];
  }
 }
 const styles=Object.entries(KML_STYLES).map(([id,href])=>'<Style id="style-'+id+'"><IconStyle><scale>1.0</scale><Icon><href>'+href+'</href></Icon></IconStyle></Style>').join('');
 const folderXml=folders.map(([name,items])=>'<Folder><name>'+xmlEsc(name)+'</name>'+items.map(({p,star,meta,rawFolder,merged})=>{
  const catLine='分類：'+meta.folder+(star?.group?' · 收藏分組：'+star.group:'')+(merged&&!star?.group?' · 原分類：'+rawFolder:'');
  const nav=gmapsDirLink(p);
  const lines=[catLine,p.sub&&p.sub!=='我的'+p.role?'資訊：'+p.sub:'',p.address?'地址：'+p.address:'',p.note?'備註：'+p.note:'',star?.note&&star.note!==p.note?'收藏筆記：'+star.note:'',nav?'導航：'+nav:''].filter(Boolean);
  const ext='<ExtendedData><Data name="category"><value>'+xmlEsc(meta.folder)+'</value></Data>'+(p.role?'<Data name="role"><value>'+xmlEsc(p.role)+'</value></Data>':'')+(star?.group?'<Data name="group"><value>'+xmlEsc(star.group)+'</value></Data>':'')+'</ExtendedData>';
  const ptXml=located(p)?'<Point><coordinates>'+p.lng+','+p.lat+',0</coordinates></Point>':'';
  return '<Placemark><name>'+xmlEsc((star?.pin?'★ ':'')+p.title)+'</name><styleUrl>#style-'+meta.style+'</styleUrl>'+(p.address?'<address>'+xmlEsc(p.address)+'</address>':'')+'<description>'+xmlEsc(lines.join('\n'))+'</description>'+ext+ptXml+'</Placemark>';
 }).join('')+'</Folder>').join('');
 const kml='<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>日本升學 2028 地點清單</name><description>'+xmlEsc('由日本大學升學手帖匯出（共 '+pts.length+' 筆，'+folders.length+' 個分類圖層）')+'</description>'+styles+folderXml+'</Document></kml>';
 return {kml,total:pts.length,unlocated,folderCount:folders.length};
}
function parseGoogleMapsUrl(raw){
 const text=String(raw||'').trim();if(!text)return null;
 if(/(?:^|\/\/)(?:maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(text))return {short:true};
 const m=text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)||text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/)||text.match(/[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i);
 if(!m)return null;
 const lat=Number(m[1]),lng=Number(m[2]);
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return null;
 let title='';
 const pm=text.match(/\/maps\/place\/([^/@?#]+)/);
 if(pm){try{const decoded=decodeURIComponent(pm[1].replace(/\+/g,' ')).trim();if(decoded&&!/^-?\d+[°.]/.test(decoded))title=decoded}catch{}}
 return {lat,lng,title};
}
function inferRole(text){
 const s=String(text||'');
 if(/住所|宿舍|自宅|住家|租屋|寮|マンション|アパート/.test(s))return '住所';
 if(/語校|語言學校|日本語学校|日本語学院/.test(s))return '語校';
 if(/私塾|塾|予備校|學園/.test(s))return '私塾';
 if(/考場|試験場|EJU/.test(s))return '考場';
 return '其他';
}
function samePlace(a,b){
 if(a.key&&b.key&&a.key===b.key)return true;
 if(normTitle(a.title)!==normTitle(b.title))return false;
 if(located(a)&&located(b))return distance(a,b)<=80;
 return (a.address||'').trim()===(b.address||'').trim();
}
function mergeBooks(base,incoming){
 const places=base.places.map(p=>({...p}));
 const stars={...base.stars};
 const keyMap=new Map();
 let addedPlaces=0,addedStars=0,skippedPlaces=0;
 for(const p of incoming.places){
  const match=places.find(x=>samePlace(x,p));
  if(match){keyMap.set(p.key,match.key);skippedPlaces++;continue}
  const key=places.some(x=>x.key===p.key)?newMineKey():p.key;
  keyMap.set(p.key,key);places.push({...p,key});addedPlaces++;
 }
 for(const [k,v] of Object.entries(incoming.stars)){
  const mapped=keyMap.get(k)||k;
  if(!stars[mapped]){stars[mapped]=v;addedStars++}
 }
 return {book:cleanBook({version:1,places,stars}),addedPlaces,addedStars,skippedPlaces};
}
function parseTakeoutGeoJson(data){
 if(data?.type!=='FeatureCollection'||!Array.isArray(data.features))throw Error('非 GeoJSON');
 const out=[];
 for(const f of data.features){
  if(f?.geometry?.type!=='Point'||!Array.isArray(f.geometry.coordinates))continue;
  const props=f.properties||{},loc=props.location||{};
  const title=String(loc.name||props.Title||props.name||'').trim().slice(0,100);
  const address=String(loc.address||props.Address||'').trim().slice(0,240);
  let lng=Number(f.geometry.coordinates[0]),lat=Number(f.geometry.coordinates[1]);
  const validCoord=Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&!(lat===0&&lng===0);
  if(!validCoord){lat=null;lng=null}
  if(!title||(!validCoord&&!address))continue;
  const note=[props.Comment||props.note||'',props['Google Maps URL']||props.google_maps_url||''].filter(Boolean).join(' ').trim().slice(0,500);
  out.push({role:inferRole(title+' '+note),title,address,lat,lng,note});
 }
 return out;
}
function parseKmlPlaces(xmlText){
 const out=[];
 const tag=(block,name)=>{const m=block.match(new RegExp('<'+name+'\\b[^>]*>([\\s\\S]*?)<\\/'+name+'>','i'));return m?xmlUnesc(m[1]).trim():''};
 const parsePlacemarks=(block,folderName)=>{
  for(const m of block.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi)){
   const pm=m[1];
   const title=tag(pm,'name').replace(/^★\s*/,'').trim().slice(0,100);
   const address=tag(pm,'address').slice(0,240);
   const desc=tag(pm,'description').slice(0,500);
   const roleMatch=pm.match(/<Data\s+name=["']role["'][^>]*>\s*<value>([\s\S]*?)<\/value>/i);
   const rawRole=roleMatch?xmlUnesc(roleMatch[1]).trim():'';
   const role=roles.includes(rawRole)?rawRole:inferRole(folderName+' '+title);
   const coordText=tag(pm,'coordinates');
   let lat=null,lng=null;
   if(coordText){
    const parts=coordText.split(/\s+/)[0].split(',');
    const cLng=Number(parts[0]),cLat=Number(parts[1]);
    if(Number.isFinite(cLat)&&Number.isFinite(cLng)&&Math.abs(cLat)<=90&&Math.abs(cLng)<=180){lat=cLat;lng=cLng}
   }
   if(!title||(lat===null&&!address))continue;
   out.push({role,title,address,lat,lng,note:desc});
  }
 };
 let rest=String(xmlText||'');
 for(const fm of rest.matchAll(/<Folder\b[^>]*>([\s\S]*?)<\/Folder>/gi)){
  parsePlacemarks(fm[1],tag(fm[1],'name'));
 }
 rest=rest.replace(/<Folder\b[^>]*>[\s\S]*?<\/Folder>/gi,'');
 parsePlacemarks(rest,'');
 return out;
}
function importExternalPlaces(rawList){
 const existing=allMapPoints();
 const added=[];let skipped=0;
 for(const item of rawList){
  if(existing.some(x=>samePlace(x,item))||added.some(x=>samePlace(x,item))){skipped++;continue}
  added.push({...item,key:newMineKey()});
 }
 return {book:cleanBook({version:1,places:[...added,...book.places],stars:book.stars}),addedCount:added.length,skippedCount:skipped};
}
function minePanel(){
 const pts=extraPoints().filter(p=>p.kind==='mine');
 return panel('我的地點','<p>可儲存多個候選住所、語校、私塾。可先填地址，之後再補座標。</p><div class="actions">'+roles.map(r=>btn('atlasNew',r,'＋ '+r)).join('')+'</div>'+quickNavHtml(pts)+pts.map(p=>rowPoint(p,p.sub+' · '+(located(p)?'已定位':'待定位'))).join(''))+
 panel('本機資料與 Google 地圖同步','<p>地點與收藏只存於此網站的本機瀏覽器。清除網站資料會一併移除，備份檔含私人地址，請妥善保管。</p>'+
  '<label>Google 地圖分類方式<select id="atlasKmlGroup">'+atlasOpt('type','按地點類型分層（住所／語校／私塾／大學／考場）',atlas.kmlGroup)+atlasOpt('group','按收藏分組分層',atlas.kmlGroup)+'</select></label>'+
  '<div class="actions">'+btn('atlasExportKml','','匯出 Google 地圖 (KML)',true)+btn('atlasExport','','匯出備份 (JSON)')+'</div>'+
  '<details><summary>如何匯入 iPhone Google 地圖？</summary><ol class="atlasSteps"><li>點上方「匯出 Google 地圖 (KML)」。</li><li>電腦開啟 '+sourceLink('https://www.google.com/mymaps','Google 我的地圖')+' → 建立新地圖 → 匯入此 .kml 檔（自動分層與著色，最多 10 圖層）。</li><li>在 iPhone 打開 Google 地圖 App → 下方「你／已儲存」→ 最下方「地圖」→ 選取剛剛建立的地圖即可瀏覽與導航。</li></ol></details>'+
  '<label>匯入方式（JSON 備份）<select id="atlasImportMode">'+atlasOpt('merge','合併至現有資料（保留兩邊）',atlas.importMode)+atlasOpt('replace','完整取代現有資料',atlas.importMode)+'</select></label>'+
  '<label>匯入檔案（支援網站備份 .json、Google 地圖 .kml、Takeout .json）<input type="file" id="atlasImport" accept=".json,.kml,application/json,application/vnd.google-earth.kml+xml"></label>');
}
function editPlace(p){
 showSide(panel(p.key?'編輯地點':'新增地點','<form id="atlasForm"><label>貼上 Google 地圖網址（選填，自動擷取座標）<input type="url" id="atlasGmapUrl" placeholder="貼上 google.com/maps/... 網址"></label><small id="atlasUrlHint"></small>'+
 '<label>分類<select name="role">'+roles.map(r=>atlasOpt(r,r,p.role)).join('')+'</select></label>'+
 '<label>地點名稱<input name="title" required maxlength="100" value="'+esc(p.title)+'" placeholder="例如 我的語校"></label><label>地址<input name="address" maxlength="240" value="'+esc(p.address)+'" placeholder="可先填地址，或只填座標"></label>'+
 '<div class="atlasPair">'+['lat','lng'].map((k,i)=>'<label>'+(i?'經度':'緯度')+'<input type="number" step="any" name="'+k+'" min="-'+(i?180:90)+'" max="'+(i?180:90)+'" value="'+esc(p[k])+'"></label>').join('')+'</div>'+
 '<button type="button" id="atlasPick">在地圖選點</button><label>備註<textarea maxlength="500" name="note">'+esc(p.note)+'</textarea></label><p>地址與座標分開儲存。搬家後請重新選點。</p><button type="submit" aria-pressed="true">儲存地點</button> <button type="button" data-action="atlasMine">取消</button></form>'));
 const f=q('#atlasForm'),values=()=>({...Object.fromEntries(new FormData(f)),key:p.key});
 const urlInput=q('#atlasGmapUrl'),urlHint=q('#atlasUrlHint');
 if(urlInput)urlInput.oninput=()=>{
  const res=parseGoogleMapsUrl(urlInput.value);
  if(!urlInput.value.trim()){urlHint.textContent='';return}
  if(!res){urlHint.textContent='未在網址中偵測到座標，請確認為完整 Google 地圖網址，或改填地址。';return}
  if(res.short){urlHint.textContent='短網址受瀏覽器安全限制無法展開。請在 iPhone Google 地圖點「複製地址」貼到下方地址欄，儲存後按「查詢地址位置」定位。';return}
  f.elements.lat.value=res.lat;f.elements.lng.value=res.lng;
  if(res.title&&!f.elements.title.value.trim())f.elements.title.value=res.title.slice(0,100);
  urlHint.textContent='已擷取座標：'+res.lat.toFixed(6)+', '+res.lng.toFixed(6);
 };
 f.elements.address.oninput=()=>{f.elements.lat.value='';f.elements.lng.value=''};
 q('#atlasPick').onclick=()=>{
  if(!gmap)return notice('請在線上底圖選點，或手動填入座標');
  atlas.pick=values();q('#atlasPick').textContent='請點選底圖上的位置';q('#gmap').scrollIntoView({block:'nearest'});
 };
 f.onsubmit=e=>{
  e.preventDefault();const v=values();v.title=v.title.trim();v.address=v.address.trim();
  if(!v.title||(!v.address&&!v.lat)||(!!v.lat!==!!v.lng))return notice('請填名稱，並填地址或一組完整座標');
  for(const k of ['lat','lng'])v[k]=v[k]===''?null:Number(v[k]);
  v.key=v.key||newMineKey();
  if(!writeBook({...book,places:[v,...book.places.filter(x=>x.key!==v.key)]}))return;
  atlas.pick=null;temporaryCoords.delete(v.key);rebuildPins();focusMapPoint(v.key);notice('已存至本機');
 };
}
function finishPick(coords){
 const draft={...atlas.pick,...Object.fromEntries(new FormData(q('#atlasForm')))};atlas.pick=null;editPlace({...draft,...coords});q('#atlasForm').scrollIntoView({block:'nearest'});
}
function editStar(p){
 const star=book.stars[p.key]||{group:p.role||layerName(p),note:''};
 showSide(panel(p.title,'<label>收藏分組<input id="starGroup" list="groups" maxlength="40" value="'+esc(star.group)+'"></label><datalist id="groups">'+[...new Set(['目標大學','保底院校','候選住所','常用',...Object.values(book.stars).map(s=>s.group)])].map(g=>atlasOpt(g,g)).join('')+'</datalist><label>收藏筆記<textarea id="starNote" maxlength="500">'+esc(star.note)+'</textarea></label><label><input type="checkbox" id="starPin" '+(star.pin?'checked':'')+'> 置頂顯示</label><div class="actions">'+btn('atlasSaveStar',p.key,'儲存收藏',true)+btn('focuspoint',p.key,'取消')+(isPointFav(p)?btn('atlasRemoveStar',p.key,'移除收藏'):'')+'</div>'));
}
function favoritesPanel(){
 const pts=starsList(),groups=[...new Set(pts.map(p=>book.stars[p.key].group))];
 const saved=allMapPoints().filter(schoolSaved).filter(p=>!isPointFav(p));
 return panel('收藏地點 · '+pts.length,'<select id="groupFilter" aria-label="收藏分組">'+atlasOpt('','全部分組',atlas.group)+groups.map(g=>atlasOpt(g,g,atlas.group)).join('')+'</select>'+
 (pts.length?pts.filter(inLayer).map(p=>{const s=book.stars[p.key];return rowPoint(p,(s.pin?'置頂 · ':'')+s.group+' · '+s.note)+btn('atlasStar',p.key,'編輯收藏')}).join(''):'<p>選取地點後按「☆ 收藏地點」，可自訂分組、筆記與置頂。</p>'))+
 (saved.length?panel('備考清單中的學校','<p>可另行收藏特定校區。</p>'+atlasList(saved)):'')+minePanel();
}
function campusRoutes(p){return routes.filter(r=>r.school===p.raw.school)}
function admissionsPanel(p){
 const rows=campusRoutes(p),t=tuitionBy.get(p.raw.school);
 return panel('全校招生途徑 · '+rows.length,(t?'<p>年學費 '+yen(t.annual)+'</p>':'')+
 '<p>按院校列出。上課校區見上方，考場須另查受驗票。</p>'+rows.map(r=>'<details><summary>'+esc(r.year+' · '+r.status+' ｜ '+r.unit+' · '+r.route)+'</summary><p>'+esc(r.field)+'</p>'+btn('detail',r.id,'入試詳表')+resources(r)+'</details>').join(''));
}
function renderMapSide(p){
 atlas.pick=null;mapState.selectedKey=p?.key||'';updateCircle(p);
 if(!p)return showSide(modePanel());
 const s=book.stars[p.key],mine=p.kind==='mine',has=located(p),dirUrl=gmapsDirLink(p);
 const links=[p.raw.url?sourceLink(p.raw.url,(p.kind==='uni'?'官方交通':'官方資料')+' · '+(p.raw.accessChecked||p.raw.checked)):'',has?sourceLink(gmapsLink(p.lat,p.lng),'Google 地圖'):'',has?sourceLink(streetViewLink(p.lat,p.lng),'街景'):''].filter(Boolean);
 const card=panel(p.title,'<p>'+esc(p.sub)+'</p><p>'+esc(p.address)+'</p><small>'+esc(p.note)+'</small><p>'+links.join('　')+'</p>'+
 (!has?'<p>只有地址。查詢會將地址送交 Google，結果只在此頁暫用。</p>'+btn('atlasLocate',p.key,'查詢地址位置'):'')+
 (s?'<p class="atlasNote">★ '+esc(s.group)+'　'+esc(s.note)+'</p>':'')+
 '<div class="actions">'+(dirUrl?'<a class="atlasNavLink" href="'+esc(dirUrl)+'" target="_blank" rel="noopener">Google 地圖導航</a>':'')+btn('atlasStar',p.key,s?'★ 編輯收藏':'☆ 收藏地點',!!s)+btn('atlasAdd',p.key,atlas.compare.includes(p.key)?'移出比較':'加入比較')+
 btn('atlasTo',p.key,'到這裡')+btn('atlasFrom',p.key,'從這裡出發')+
 (mine?btn('atlasEdit',p.key,'編輯')+btn('atlasDelete',p.key,'刪除'):btn('atlasCopy',p.key,'加入我的地點'))+
 (p.kind==='lang'?btn('sfav',p.raw.id,schoolSaved(p)?'已收藏語校':'收藏語校',schoolSaved(p))+btn('goto','schools','語校評比'):'')+
 btn('atlasMode',atlas.mode,'返回清單')+'</div>');
 const near=has?allMapPoints().filter(x=>x.key!==p.key&&located(x)).map(x=>({...x,d:distance(p,x)})).filter(x=>x.d<=atlas.radius).sort((a,b)=>a.d-b.d):[];
 const neighborhood=has?panel('直線範圍 · '+near.length+' 處','<div class="actions">'+[500,1000,2000,3000,5000].map(n=>btn('atlasRange',n,fmtDist(n),atlas.radius===n)).join('')+btn('mapcircle','',mapState.circleOn?'隱藏範圍':'顯示範圍')+'</div><small>直線距離，不含道路繞行。只計有座標的地點。</small><div class="atlasScroll">'+near.map(x=>rowPoint(x,fmtDist(x.d))).join('')+'</div>')+
 panel('Google 周邊 · '+fmtDist(atlas.radius),'<p>點選類別才將中心座標送交 Google，依直線距離排列，最多 20 筆。</p><div class="actions">'+NEARBY_CATS.map(([k,label])=>btn('atlasNearby',k,label)).join('')+'</div><small id="nearbyStatus"></small><div id="nearbyList"></div>'):'';
 showSide(card+(p.kind==='uni'?admissionsPanel(p):'')+neighborhood);
}
function budgetPanel(){
 return panel('每月生活預算','<label>地區<select id="budgetArea">'+mapData.costs.map(x=>atlasOpt(x.region,x.region,'東京')).join('')+'</select></label>'+
 ['房租','飲食','交通','水電、通訊及其他','一次性入住費'].map((k,i)=>'<label>'+k+'（日圓）<input class="budgetItem" type="number" min="0" placeholder="未填"></label>').join('')+'<div id="budgetResult"></div>')+
 panel('學生宿舍 · 月基本費','<input id="dormCap" type="number" min="0" aria-label="宿費上限" placeholder="每月宿費上限（日圓）"><div id="dormList">'+atlasList(extraPoints().filter(p=>p.kind==='dorm'))+'</div>')+panel('東京生活圈 · 參考估算',atlasList(allMapPoints().filter(p=>p.kind==='area')));
}
function calcBudget(){
 const x=mapData.costs.find(c=>c.region===q('#budgetArea').value);
 const [rent,food,travel,other,initial]=[...document.querySelectorAll('.budgetItem')].map(i=>i.value===''?null:Math.max(0,+i.value));
 const rest=[food,travel,other],partial=rest.some(v=>v!==null)&&rest.includes(null);
 const monthly=(rent??x.rent)+(rest.includes(null)?x.monthly-x.rent:food+travel+other);
 q('#budgetResult').innerHTML='<p>'+x.year+' 年平均 '+yen(x.monthly)+'／月，含住居費 '+yen(x.rent)+'</p><small>'+esc(x.note)+' '+sourceLink(x.url,'JASSO')+'</small><p>'+(partial?'請填完飲食、交通及其他，或全部留空採用調查平均。':'預估每月 <b>'+yen(monthly)+'</b>，首年含入住費 '+yen(monthly*12+(initial||0)))+'</p>';
}
function regionPanel(){
 const regions={'北海道':/^北海道/,'東北':/^宮城/,'東京':/^東京/,'關東':/^(神奈川|千葉|茨城)/,'中部':/^(石川|愛知)/,'近畿':/^(大阪|京都|兵庫)/,'中國':/^(広島|岡山)/,'九州':/^福岡/};
 const unis=allMapPoints().filter(p=>p.kind==='uni');
 return panel('全國校區與生活費','<small>JASSO 2023 年私費留學生月均支出，已含住宿。關東數值包含東京。'+sourceLink(mapData.costs[0].url,'調查來源')+'</small>'+mapData.costs.filter(x=>regions[x.region]).map(x=>{
  const list=unis.filter(p=>regions[x.region].test(p.address));
  return '<details><summary>'+esc(x.region)+' · '+list.length+' 校區 · '+yen(x.monthly)+'</summary>'+atlasList(list)+'</details>';
 }).join(''));
}
function modePanel(){
 const pts=allMapPoints();
 switch(atlas.mode){
 case '收藏':return favoritesPanel();
 case '居住':return budgetPanel();
 case '通勤':return routePanel();
 case '赴考':return examPanel();
 case '升學':return panel('按全校招生方向篩選','<select id="atlasTag" aria-label="專業方向">'+atlasOpt('','全部方向')+TAGS.map(k=>atlasOpt(k,k,atlas.filter)).join('')+'</select><p>校區卡片列出各年級及學部資訊。</p>'+atlasList(pts.filter(p=>p.kind==='uni'&&inLayer(p))))+regionPanel();
 case '備考':return panel('語校與私塾',atlasList(pts.filter(p=>['lang','juku'].includes(p.kind))));
 default:return panel('我的地點','<div class="actions">'+roles.slice(0,3).map(r=>btn('atlasNew',r,'＋ '+r)).join('')+'</div>'+quickNavHtml(pts.filter(p=>p.kind==='mine'))+pts.filter(p=>p.kind==='mine').map(p=>rowPoint(p)).join(''))+
 (starsList().length?panel('常用收藏',atlasList(starsList().slice(0,4))):'')+
 (mapState.region==='japan'?regionPanel():'')+panel('東京生活圈',atlasList(pts.filter(p=>p.kind==='area')))+panel('地點索引',atlasList(pts.filter(p=>p.kind!=='area'&&p.kind!=='mine')));
 }
}
function layerBadgeHtml(k,c,ch){
 if(k==='nearby')return '<i class="layer-dot" style="background:'+c+'"></i>';
 if(k==='juku'||k==='station')return '<i class="layer-badge sq" style="background:'+c+'">'+ch+'</i>';
 if(k==='shopping')return '<i class="layer-badge dia" style="background:'+c+'"><b>'+ch+'</b></i>';
 return '<i class="layer-badge" style="background:'+c+'">'+ch+'</i>';
}
function placeOptions(selected){
 const pts=allMapPoints().sort((a,b)=>Number(isPointFav(b))-Number(isPointFav(a)));
 return atlasOpt('','選擇地點',selected)+pts.map(p=>atlasOpt(p.key,(p.role?'我的'+p.role+' · ':'')+p.title+(p.kind==='exam'?' '+p.raw.session:''),selected)).join('');
}
function routeLinksHtml(fromKey,toKey,mode){
 const from=point(fromKey),to=point(toKey),items=[];
 const fromHere=to?gmapsDirLink(to,{mode}):'';
 if(fromHere)items.push('<a class="atlasNavLink" href="'+esc(fromHere)+'" target="_blank" rel="noopener">從目前位置導航至目的地</a>');
 const full=from&&to&&from.key!==to.key?gmapsDirLink(to,{origin:from,mode}):'';
 if(full)items.push('<a class="atlasNavLink soft" href="'+esc(full)+'" target="_blank" rel="noopener">依上方起終點在 Google 地圖開啟</a>');
 return items.join('');
}
function routePanel(){
 const home=book.places.find(p=>p.role==='住所'),school=book.places.find(p=>p.role==='語校');
 const fromKey=atlas.from||home?.key||'',toKey=atlas.to||school?.key||'',travelMode=atlas.travel||'TRANSIT';
 return panel('通勤規劃',quickNavHtml()+'<label>出發地<select id="aFrom">'+placeOptions(fromKey)+'</select></label>'+btn('atlasSwap','','互換起終點')+
 '<label>目的地<select id="aTo">'+placeOptions(toKey)+'</select></label>'+
 '<label>交通方式<select id="aTravel">'+[['TRANSIT','公共交通'],['WALKING','步行'],['BICYCLING','自行車'],['DRIVING','汽車']].map(([v,t])=>atlasOpt(v,t,travelMode)).join('')+'</select></label>'+
 '<label>路線偏好<select id="aPriority"><option value="duration">較快到達</option><option value="rides">較少轉乘</option><option value="fare">較低票價</option></select></label><label>希望到達時間（日本時間，公共交通）<input type="datetime-local" id="aArrival"></label>'+
 '<small>僅排序 Google 回傳的候選路線，缺少票價時依時間排序。按查詢才將起終點座標或地址送交 Google。實際可用方式依當地服務及 Routes API 權限而定。</small><div class="actions">'+btn('atlasRoute','','查詢路線',true)+'</div><div id="aGmapsLinks" class="actions">'+routeLinksHtml(fromKey,toKey,travelMode)+'</div><div id="aResult" role="status"></div>')+
 panel('通勤費試算','<label>單程票價（¥）<input type="number" id="aFare" min="0"></label><label>每月往返天數<input type="number" min="0" max="31" value="20" id="aDays"></label><output id="fareTotal"></output>')+
 panel('時間生活圈','<p>按所選交通方式查詢出發地至比較清單的路程，最多 4 次查詢。只計實際選點，不推算整片街區。</p><select id="aMinutes" aria-label="通勤時間上限">'+[5,10,15,20,30,45,60].map(n=>atlasOpt(n,n+' 分鐘內',30)).join('')+'</select>'+btn('atlasReach','','查詢比較清單')+'<div id="aReach"></div>');
}
const waypoint=p=>located(p)?{lat:p.lat,lng:p.lng}:p.address;
function countRides(path){return (path.legs||[]).flatMap(l=>l.steps||[]).filter(s=>s.transitDetails).length}
function chooseTrip(paths,priority){
 const score=p=>priority==='rides'?countRides(p):priority==='fare'?(p.travelAdvisory?.transitFare?.units??Infinity):p.durationMillis;
 return [...paths].sort((l,r)=>score(l)-score(r)||l.durationMillis-r.durationMillis)[0];
}
async function getTrip(a,b,travelMode,arrival,priority){
 if(!gmap)throw Error('底圖尚未就緒');
 const {Route}=await google.maps.importLibrary('routes');
 const request={origin:waypoint(a),destination:waypoint(b),travelMode,computeAlternativeRoutes:true,fields:['localizedValues','travelAdvisory','distanceMeters','durationMillis','path','warnings','legs','viewport'],language:'zh-TW'};
 if(travelMode==='TRANSIT'&&priority==='rides')request.transitPreference={routingPreference:'FEWER_TRANSFERS'};
 if(arrival&&travelMode==='TRANSIT')request.arrivalTime=new Date(arrival+':00+09:00');
 const {routes:paths}=await Route.computeRoutes(request);
 const path=chooseTrip(paths||[],priority);
 if(!Number.isFinite(path?.durationMillis))throw Error('ZERO_RESULTS');
 return path;
}
function stationHint(p){
 if(p.kind==='station')return p.title;
 if(p.raw.station)return p.raw.station;
 if(!located(p))return '';
 const stations=allMapPoints().filter(x=>x.kind==='station'&&distance(x,p)<=2000).sort((x,y)=>distance(x,p)-distance(y,p));
 const st=stations[0];
 return st?st.title+'（已收錄車站中直線最近，'+fmtDist(distance(st,p))+'）':'';
}
function transitHelp(a,b){
 const info=[['出發',stationHint(a)],['抵達',stationHint(b)]].filter(([,hint])=>hint);
 return '<div class="atlasNote">'+info.map(([label,hint])=>'<p>'+label+' · '+esc(hint)+'</p>').join('')+
 '<small>可在鐵路官網另查班次與票價，連結不帶入私人地址。</small>'+mapData.transit.map(s=>sourceLink(s.url,s.name)).join('<br>')+'</div>';
}
async function travel(many){
 const a=point(q('#aFrom').value),b=point(q('#aTo').value),mode=q('#aTravel').value,when=q('#aArrival').value;
 const result=q(many?'#aReach':'#aResult'),minutes=+q('#aMinutes').value;
 const targets=(many?atlas.compare.map(point):[b]).filter(x=>x&&x.key!==a?.key);
 if(!a||!targets.length)return notice('請選擇不同起終點，時間生活圈需先加入比較地點');
 atlas.lines.forEach(l=>l.setMap(null));atlas.lines=[];
 const token=++nearRequest;
 result.textContent='查詢中…';
 const reports=await Promise.all(targets.map(async t=>{
  const d=located(t)&&located(a)?'直線 '+fmtDist(distance(t,a)):'';
  try{
   const path=await getTrip(a,t,mode,when,q('#aPriority').value);
   if(!result.isConnected||token!==nearRequest)return '';
   const mins=Math.ceil(path.durationMillis/60000);
   const steps=path.legs?.flatMap(l=>l.steps||[])||[];
   const rides=steps.filter(s=>s.transitDetails);
   const summary=rides.map(s=>s.transitDetails.transitLine?.name||s.transitDetails.transitLine?.nameShort||'乘車').join(' · ');
   if(!many||mins<=minutes){
    try{
     for(const line of path.createPolylines()){line.setMap(gmap);atlas.lines.push(line)}
    }catch{ /* Keep valid travel times readable when the renderer fails. */ }
    if(!many&&path.viewport)gmap.fitBounds(path.viewport);
   }
   return '<p><b>'+esc(t.title)+' · '+mins+' 分鐘</b> '+(many?(mins<=minutes?'可達':'超時'):'')+'<br>'+fmtDist(path.distanceMeters)+' '+(rides.length?'轉乘 '+(rides.length-1)+' 次 '+esc(summary):'')+' '+esc(path.localizedValues?.transitFare||(mode==='TRANSIT'?'票價未提供':''))+'</p><small>'+esc((path.warnings||[]).join(' '))+'</small>';
  }catch(error){
   const code=String(error?.code||error?.message||'').match(/ZERO_RESULTS|NOT_FOUND|REQUEST_DENIED|PERMISSION_DENIED|INVALID_ARGUMENT|OVER_QUERY_LIMIT|UNAVAILABLE/)?.[0];
   const reason=code==='ZERO_RESULTS'?'此時段或區間未回傳路線，可改選其他時間或交通方式。':'未取得路線，請核對地址、交通方式與服務權限。';
   return '<p>'+esc(t.title)+' '+d+'<br>'+reason+(code?' ('+code+')':'')+'</p>'+(mode==='TRANSIT'?transitHelp(a,t):'');
  }
 }));
 if(result.isConnected&&token===nearRequest)result.innerHTML=reports.join('');
}
function examPanel(){
 const personal=book.places.filter(p=>p.role==='考場');
 const eventsHere=state.customEvents.filter(e=>e.title.startsWith('赴考 · ')).sort((a,b)=>a.date.localeCompare(b.date));
 return panel('我的赴考行程',btn('atlasNew','考場','＋ 我的考場')+btn('goto','schedule','查看日程')+
 (personal.length?'<label>受驗票上的考場<select id="examSite">'+personal.map(p=>atlasOpt(p.key,p.title)).join('')+'</select></label><label>日期<input type="date" id="examDate"></label><label>交通及住宿合計（¥）<input type="number" min="0" id="examFee"></label>'+btn('atlasTrip','','加入個人日程'):'<p>先按受驗票新增考場，再安排日期和交通費。</p>')+
 eventsHere.map((e,i)=>'<p>'+esc(e.date+' '+e.title+' '+e.note)+(i&&e.date===eventsHere[i-1].date?' · 同日行程請核對':'')+'</p>').join('')+
 (eventsHere.length?'已列預算合計 '+yen(eventsHere.reduce((n,e)=>n+Number(e.note?.match(/^¥(\d+)/)?.[1]||0),0)):'') )+
 panel('歷年 EJU 日本考場','<p>只供參考，實際安排以當次受驗票為準。有座標者僅標示校區，無座標者可點開查詢。</p>'+atlasList(extraPoints().filter(p=>p.kind==='exam')));
}
function comparePanel(){
 const pts=atlas.compare.map(point).filter(Boolean),home=book.places.find(p=>p.role==='住所');
 const common=pts.length>1&&pts.every(located)?allMapPoints().filter(x=>located(x)&&!atlas.compare.includes(x.key)&&pts.every(p=>distance(x,p)<=atlas.radius)):[];
 showSide(panel('地點比較 · '+pts.length+'/4','<p>在地點卡片按「加入比較」，可比較最多四處。</p>'+btn('atlasClear','','清空比較')+btn('atlasMode','通勤','比較通勤時間'))+
 pts.map(p=>{
  const t=tuitionBy.get(p.raw.school);
  return panel(p.title,'<p>'+esc(p.sub)+'</p><p>'+esc(p.raw.station||p.address)+'</p>'+
   (p.kind==='uni'&&t?'年學費 '+yen(t.annual):p.kind==='lang'?'9 個月約 '+yen(p.raw.tuition.nineMonthEst):'')+
   (located(home)&&located(p)?'<p>住所直線 '+fmtDist(distance(home,p))+'</p>':'')+
   '<div class="actions">'+btn('focuspoint',p.key,'詳情')+btn('atlasDrop',p.key,'移除')+'</div>');
 }).join('')+(pts.length>1?panel('直線 '+fmtDist(atlas.radius)+' 共同範圍',pts.every(located)?atlasList(common):'請先定位全部比較地點。'):''));
}
const temporaryCoords=new Map();
async function locateAddress(p){
 if(!gmap)return notice('需在線上版使用地址定位');
 try{
  const {Geocoder}=await google.maps.importLibrary('geocoding');
  const {results}=await new Geocoder().geocode({address:p.address,region:'JP'});
  if(!results.length)throw Error();
  if(tab!=='map'||p.key!==mapState.selectedKey)return;
  if(!confirm('請核對 Google 的地址結果，僅暫用於本頁：\n'+results[0].formatted_address))return;
  temporaryCoords.set(p.key,results[0].geometry.location.toJSON());rebuildPins();focusMapPoint(p.key);
 }catch{notice('查無位置或 Geocoding API 未啟用，可在我的地點手動選點')}
}
function atlasEvents(e){
 if(tab!=='map')return;
 const b=e.target.closest('[data-action]');if(!b)return;
 const {action,id}=b.dataset;if(action==='mapregion'&&atlas.mode==='探索'&&!q('#atlasForm')&&!q('#starGroup')){mapState.region=id;renderMapSide(null)}
 if(!action.startsWith('atlas'))return;
 const p=point(id);
 if(action!=='atlasFold')atlas.pick=null;
 switch(action){
  case 'atlasMode':q('#atlasFind').value='';changeMode(id);break;
  case 'atlasMine':showSide(minePanel());break;
  case 'atlasFold':b.textContent=q('.map-shell').classList.toggle('folded')?'展開面板':'收合面板';break;
  case 'atlasLayers':q('#atlasLayers').hidden=!q('#atlasLayers').hidden;break;
  case 'atlasNew':editPlace({role:id,address:q('#atlasFind').value});break;
  case 'atlasEdit':editPlace(p.raw);break;
  case 'atlasCopy':editPlace({title:p.title,address:p.address,lat:p.raw.lat??p.coord?.lat,lng:p.raw.lng??p.coord?.lng,role:({lang:'語校',juku:'私塾',exam:'考場',dorm:'住所'})[p.kind]||'其他'});break;
  case 'atlasLocate':locateAddress(p);break;
  case 'atlasDelete':{
   if(!confirm('刪除「'+p.title+'」和對應收藏？已加入的個人日程將保留。'))break;
   const stars={...book.stars};delete stars[id];
   if(!writeBook({...book,stars,places:book.places.filter(x=>x.key!==id)}))break;
   atlas.compare=atlas.compare.filter(k=>k!==id);temporaryCoords.delete(id);updateModes();rebuildPins();renderMapSide(null);break;
  }
  case 'atlasStar':editStar(p);break;
  case 'atlasSaveStar':
  case 'atlasRemoveStar':{
   const stars={...book.stars};
   if(action==='atlasRemoveStar'){
    if(!confirm('移除此收藏和筆記？原地點將保留。'))break;
    delete stars[id];
   }else stars[id]={group:q('#starGroup').value.trim()||'常用',note:q('#starNote').value.trim(),pin:q('#starPin').checked};
   if(!writeBook({...book,stars}))break;
   atlas.group='';updateModes();rebuildPins();if(atlas.mode==='收藏')renderMapSide(null);else focusMapPoint(id);break;
  }
  case 'atlasExport':{
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(book,null,2)],{type:'application/json'}));
   a.download='私人地點與收藏.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);break;
  }
  case 'atlasExportKml':{
   const res=buildAtlasKml(atlas.kmlGroup);
   if(!res.total){notice('目前沒有可匯出的私人地點或收藏，請先新增或收藏地點');break}
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([res.kml],{type:'application/vnd.google-earth.kml+xml;charset=utf-8'}));
   a.download='日本升學地點-Google地圖.kml';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
   notice('已匯出 '+res.total+' 筆（'+res.folderCount+' 個分類圖層）'+(res.unlocated?'；其中 '+res.unlocated+' 筆無座標，匯入 My Maps 時將依地址定位':''));
   break;
  }
  case 'atlasRange':atlas.radius=+id;renderMapSide(point(mapState.selectedKey));break;
  case 'atlasNearby':mapState.layers.nearby=true;updateModes();mapState.nearbyCat=id;clearNearbyMarkers();queryNearbyPlaces(point(mapState.selectedKey));break;
  case 'atlasCompare':comparePanel();break;
  case 'atlasClear':atlas.compare=[];updateModes();comparePanel();break;
  case 'atlasDrop':
  case 'atlasAdd':
   if(atlas.compare.includes(id))atlas.compare=atlas.compare.filter(k=>k!==id);
   else if(atlas.compare.length<4)atlas.compare.push(id);else return notice('最多比較四處');
   updateModes();if(action==='atlasDrop')comparePanel();else renderMapSide(p);break;
  case 'atlasTo':atlas.to=id;changeMode('通勤');break;
  case 'atlasFrom':atlas.from=id;changeMode('通勤');break;
  case 'atlasSwap':{
   const a=q('#aFrom'),d=q('#aTo');[a.value,d.value]=[d.value,a.value];atlas.from=a.value;atlas.to=d.value;resetTravel();
   const gl=q('#aGmapsLinks');if(gl)gl.innerHTML=routeLinksHtml(atlas.from,atlas.to,q('#aTravel')?.value||atlas.travel);break;
  }
  case 'atlasRoute':travel(false);break;
  case 'atlasReach':travel(true);break;
  case 'atlasTrip':{
   const date=q('#examDate').value,site=point(q('#examSite').value),fee=q('#examFee').value;
   if(state.customEvents.length>=500)return notice('個人日程已達 500 筆上限');
   if(!isIsoDate(date)||!site||!q('#examFee').checkValidity())return notice('請檢查日期、考場及費用');
   const title='赴考 · '+site.title;
   if(state.customEvents.some(e=>e.date===date&&e.title===title))return notice('此行程已存在');
   if(state.customEvents.some(e=>e.date===date)&&!confirm('當天另有個人行程，仍要新增？'))return;
   state.customEvents.push({id:'ce-'+crypto.randomUUID(),date,title,school:'個人行程',type:'其他',note:fee?'¥'+fee:'未填費用'});
   persist();renderMapSide(null);break;
  }
 }
}
function resetTravel(){
 nearRequest++;atlas.lines.forEach(l=>l.setMap(null));atlas.lines=[];
 q('#aResult').textContent='';q('#aReach').textContent='';
}
document.addEventListener('click',atlasEvents);
document.addEventListener('input',e=>{
 if(tab!=='map')return;
 const t=e.target;
 if(t.classList.contains('budgetItem')||t.id==='budgetArea')calcBudget();
 if(t.id==='dormCap')q('#dormList').innerHTML=atlasList(extraPoints().filter(p=>p.kind==='dorm'&&(!t.value||p.raw.fee<=+t.value)));
 if(t.id==='aFare'||t.id==='aDays')q('#fareTotal').textContent='每月往返 '+yen(2*Math.max(0,+q('#aFare').value)*Math.min(31,Math.max(0,+q('#aDays').value)));
});
document.addEventListener('change',async e=>{
 if(tab!=='map')return;
 const t=e.target;
 if(['aFrom','aTo','aTravel','aPriority','aMinutes','aArrival'].includes(t.id)){
  atlas.from=q('#aFrom').value;atlas.to=q('#aTo').value;atlas.travel=q('#aTravel').value;resetTravel();
  const gl=q('#aGmapsLinks');if(gl)gl.innerHTML=routeLinksHtml(atlas.from,atlas.to,atlas.travel);
 }
 if(t.id==='atlasKmlGroup'){atlas.kmlGroup=t.value}
 if(t.id==='atlasImportMode'){atlas.importMode=t.value}
 if(t.id==='groupFilter'||t.id==='atlasTag'){
  atlas[t.id==='groupFilter'?'group':'filter']=t.value;renderMapSide(null);syncMarkerVisibility();fallbackList();
 }
 if(t.id==='atlasImport'&&t.files.length){
  try{
   const file=t.files[0],text=await file.text();
   if(/^\s*</.test(text)||/\.kml$/i.test(file.name)){
    const parsed=parseKmlPlaces(text);
    if(!parsed.length)throw Error('無有效地點');
    const res=importExternalPlaces(parsed);
    if(!res.addedCount){notice('檔案中 '+parsed.length+' 筆皆為既有或內建地點，未新增');t.value='';return}
    if(!confirm('從 KML 新增 '+res.addedCount+' 筆地點'+(res.skippedCount?'（略過 '+res.skippedCount+' 筆重複或內建地點）':'')+'？')){t.value='';return}
    if(writeBook(res.book)){temporaryCoords.clear();updateModes();rebuildPins();changeMode('收藏');notice('已從 KML 匯入 '+res.addedCount+' 筆地點')}
   }else{
    const json=JSON.parse(text);
    if(json?.type==='FeatureCollection'&&Array.isArray(json.features)){
     const parsed=parseTakeoutGeoJson(json);
     if(!parsed.length)throw Error('無有效地點');
     const res=importExternalPlaces(parsed);
     if(!res.addedCount){notice('檔案中 '+parsed.length+' 筆皆為既有地點，未新增');t.value='';return}
     if(!confirm('從 Google Takeout 新增 '+res.addedCount+' 筆地點'+(res.skippedCount?'（略過 '+res.skippedCount+' 筆重複地點）':'')+'？')){t.value='';return}
     if(writeBook(res.book)){temporaryCoords.clear();updateModes();rebuildPins();changeMode('收藏');notice('已從 Takeout 匯入 '+res.addedCount+' 筆地點')}
    }else{
     const incoming=cleanBook(json);
     if(atlas.importMode==='merge'){
      const res=mergeBooks(book,incoming);
      if(!res.addedPlaces&&!res.addedStars){notice('備份內所有地點與收藏皆已存在，無需合併');t.value='';return}
      if(!confirm('合併新增 '+res.addedPlaces+' 筆地點、'+res.addedStars+' 筆收藏'+(res.skippedPlaces?'（略過 '+res.skippedPlaces+' 筆重複地點）':'')+'？')){t.value='';return}
      if(writeBook(res.book)){temporaryCoords.clear();updateModes();rebuildPins();changeMode('收藏');notice('已合併 '+res.addedPlaces+' 筆地點、'+res.addedStars+' 筆收藏')}
     }else{
      if(!confirm('以 '+incoming.places.length+' 筆地點、'+Object.keys(incoming.stars).length+' 筆收藏取代目前的地圖資料？')){t.value='';return}
      if(writeBook(incoming)){temporaryCoords.clear();atlas.compare=[];updateModes();rebuildPins();changeMode('收藏');notice('已取代地圖資料')}
     }
    }
   }
  }catch{notice('無法匯入，請確認是網站備份 (.json)、Google 地圖 (.kml) 或 Takeout (.json)')}
  t.value='';
 }
});
