const el=id=>document.getElementById(id);
const HOME=[SunfieldScan.lat,SunfieldScan.lon]; // Origin of the lidar and ortho grid.
function defaultPlacement(center){
  return SunfieldSurvey.covers(center)?EstatePlan.housePlacement:{point:center,heading:0};
}
const ICONS={
  book:'<path d="M3 4c3-1 6-1 9 2 3-3 6-3 9-2v14c-3-1-6-1-9 2-3-3-6-3-9-2zM12 6v14"/>',
  pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
  search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',go:'<path d="M19 5v9H5m4-4-4 4 4 4"/>',
  locate:'<path d="m3 11 18-8-8 18-2-8z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7 3v4m10-4v4"/>',
  layers:'<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  shade:'<path d="m3 17 9-10 9 10zM8 17l7-7m-3 7 5-5"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
  type:'<path d="M3 6V4h15v2M10.5 4v15m-4 0h8M15 10h7m-3.5 0v10"/>',
  crosshair:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
  sliders:'<path d="M3 7h5m4 0h9M3 17h10m4 0h4"/><circle cx="10" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  sunrise:'<path d="M2 18h20M5 21h14M7 17a5 5 0 0 1 10 0M12 10V3m-3 3 3-3 3 3M3 11l2 2m16-2-2 2"/>',
  sunset:'<path d="M2 18h20M5 21h14M7 17a5 5 0 0 1 10 0M12 3v7m-3-3 3 3 3-3M3 11l2 2m16-2-2 2"/>',
  play:'<path d="m7 4 13 8-13 8Z" fill="currentColor" stroke="none"/>',pause:'<path d="M7 4v16m10-16v16" stroke-width="4"/>',
  move:'<path d="m8 5 4-4 4 4m-4-3v20m-4-3 4 4 4-4M5 8l-4 4 4 4m-3-4h20m-3-4 4 4-4 4"/>',
  tree:'<path d="m12 2-6 7h3l-5 6h5l-3 4h12l-3-4h5l-5-6h3zM12 19v3"/>',
  house:'<path d="m2 11 10-8 10 8M5 9v12h14V9M10 21v-7h4v7"/>'
};
function icon(node,name){node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[name]+'</svg>';}
document.querySelectorAll('[data-icon]').forEach(n=>icon(n,n.dataset.icon));
const state={center:[...HOME],house:[...EstatePlan.housePlacement.point],probe:[HOME[0],HOME[1]+.00125],name:'House site',heading:EstatePlan.housePlacement.heading,trees:true,buildings:true,shadows:true,direction:true,labels:true,aerial:true,sun:null,zone:'America/Toronto',minute:810,date:null};
let upgradedPlacement=false;
state.placementDone=true;
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=85&&Math.abs(p[1])<=180;
function remember(){try{localStorage.setItem('sunfield-study-v1',JSON.stringify({placementRevision:3,layoutBearingSet:true,placementAnchor:state.placementAnchor,placementDone:state.placementDone,center:state.center,house:state.house,probe:state.probe,heading:state.heading,date:state.date,minute:state.minute,name:state.name}));}catch{}}
try{
  const saved=JSON.parse(localStorage.getItem('sunfield-study-v1'));
  if(saved&&validPoint(saved.center)&&validPoint(saved.house)&&validPoint(saved.probe)&&L.latLng(saved.center).distanceTo(saved.house)<=501){
    if(saved.placementRevision===2||saved.placementRevision===3){
      state.center=saved.center;state.house=saved.house;
      state.placementAnchor=validPoint(saved.placementAnchor)&&L.latLng(saved.center).distanceTo(saved.placementAnchor)<=501?saved.placementAnchor:[...state.house];
      state.placementDone=saved.placementDone===true;state.probe=saved.probe;state.name=String(saved.name||'Selected site').slice(0,120);
      const bearingValid=Number.isInteger(saved.heading)&&saved.heading>=0&&saved.heading<360;
      state.heading=bearingValid?saved.heading:defaultPlacement(state.center).heading;
      const oldPreset=saved.placementRevision===2&&SunfieldSurvey.covers(saved.center)&&
        L.latLng(saved.house).distanceTo(HOME)<.05&&(!bearingValid||saved.heading===185||!saved.layoutBearingSet);
      if(oldPreset){
        state.house=[...EstatePlan.housePlacement.point];state.heading=EstatePlan.housePlacement.heading;
        state.placementAnchor=[...state.house];state.placementDone=true;
      }
      upgradedPlacement=saved.placementRevision===2;
    }else if(L.latLng(saved.center).distanceTo(HOME)<1){state.probe=saved.probe;}
    if(typeof saved.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(saved.date)&&saved.date>='1901-01-01'&&saved.date<='2099-12-31'&&Number.isFinite(Date.parse(saved.date+'T12:00:00Z')))state.date=saved.date;
    if(Number.isInteger(saved.minute)&&saved.minute>=0&&saved.minute<1500)state.minute=saved.minute;
  }
}catch{}
state.placementAnchor||=[...state.house];
let lastHousePoint=[...state.house];
function recordHousePose(automatic=false){
  if(!automatic&&state.house.some((v,i)=>v!==lastHousePoint[i]))state.placementAnchor=[...state.house];
  lastHousePoint=[...state.house];state.placementDone=true;
  if(!automatic)el('map-placement-status').hidden=true;
  showSite();studyMap.moveMarker();remember();
}
function zoneAt(point){try{return tzlookup(...point);}catch{return 'UTC';}}
state.zone=zoneAt(state.center);state.date ||= SunfieldSolar.localDate(Date.now(),state.zone);
let privacyStudy=null;
let day, studyMap,playing=0,moving=false,searchSeq=0,wallFormatter,zoneFormatter;
const fmt=(instant)=>wallFormatter.format(instant);
const instant=()=>day.start+state.minute*60000;
const directional=d=>['N','NE','E','SE','S','SW','W','NW'][Math.round(d/45)%8];
function buildDay(wallMinutes){
  day=SunfieldSolar.day(state.date,state.zone,...state.center);
  wallFormatter=new Intl.DateTimeFormat('en-US',{timeZone:state.zone,hour:'numeric',minute:'2-digit'});
  zoneFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:state.zone,timeZoneName:'short'});
  if(wallMinutes!==undefined){
    // Preserve civil time when switching dates, including across daylight-saving changes.
    for(let n=0;n<day.length;n++){
      const p=SunfieldSolar.parts(day.start+n*60000,state.zone);
      if(+p.hour*60 + +p.minute>=wallMinutes){state.minute=n;break;}
    }
  }
  state.minute=Math.min(state.minute,day.length-1);
  el('date').value=state.date;el('time').max=day.length-1;
  el('rise').textContent=day.sunrise===null?'—':fmt(day.start+day.sunrise*60000);
  el('set').textContent=day.sunset===null?'—':fmt(day.start+day.sunset*60000);
  const gradient=[],samples=[];
  for(let n=0;n<=day.length;n+=5){
    const e=SunfieldSolar.position(day.start+n*60000,...state.center).elevation;
    samples.push({n,e});const color=e < -6?'#aab9bb':e<0?'#c9c8ad':e<10?'#e5ba79':'#efca83';
    gradient.push(color+' '+(100*n/day.length).toFixed(2)+'%');
  }
  day.samples=samples;el('time').style.background='linear-gradient(to right,'+gradient.join(',')+')';
  el('ticks').replaceChildren();
  for(const hour of [0,6,12,18,24]){
    const tick=document.createElement('span');let n=hour===24?day.length:0;
    if(hour>0&&hour<24)for(let i=hour*60-120;i<=Math.min(day.length-1,hour*60+120);i++){
      const p=SunfieldSolar.parts(day.start+i*60000,state.zone);if(+p.hour===hour&&+p.minute===0){n=i;break;}
    }
    tick.style.left=100*n/day.length+'%';tick.textContent=String(hour).padStart(2,'0')+':00';el('ticks').append(tick);
  }
}
function chart(){
  const c=el('sun-chart'),r=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;
  if(!w||!h)return;
  c.width=Math.round(w*r);c.height=Math.round(h*r);const g=c.getContext('2d');g.scale(r,r);
  const horizon=h-14,upper=Math.max(20,day.maxElevation*1.15),x=n=>6+(w-12)*n/day.length,y=e=>horizon-e/upper*(h-23);
  for(const fraction of [0,.5,1]){
    const yy=8+(horizon-8)*fraction;g.beginPath();g.setLineDash(fraction===1?[]:[2,4]);g.moveTo(4,yy);g.lineTo(w-4,yy);g.strokeStyle=fraction===1?'#91a191':'#526c5a';g.stroke();
  }
  g.setLineDash([]);g.save();g.beginPath();g.rect(0,0,w,horizon);g.clip();
  const p=new Path2D();day.samples.forEach(({n,e},i)=>i?p.lineTo(x(n),y(e)):p.moveTo(x(n),y(e)));
  g.lineWidth=2;g.strokeStyle='#efbc73';g.stroke(p);p.lineTo(w,horizon);p.lineTo(0,horizon);p.closePath();g.fillStyle='#eab56520';g.fill(p);g.restore();
  const sx=x(state.minute),sy=Math.min(horizon,y(state.sun.elevation));
  g.strokeStyle='#e9bb75aa';g.setLineDash([2,3]);g.beginPath();g.moveTo(sx,sy);g.lineTo(sx,horizon);g.stroke();g.setLineDash([]);
  g.beginPath();g.arc(sx,sy,4.3,0,Math.PI*2);g.fillStyle='#f8ca80';g.fill();g.strokeStyle='#334f3c';g.stroke();
  g.fillStyle='#c9d5c7';g.font='10px Segoe UI';g.fillText('00h',3,h-1);g.textAlign='right';g.fillText('24h',w-3,h-1);
}
function refresh(){
  state.sun=SunfieldSolar.position(instant(),...state.center);
  el('clock').textContent=fmt(instant());el('time').value=state.minute;el('time').setAttribute('aria-valuetext',el('clock').textContent+' '+state.zone);
  const zone=zoneFormatter.formatToParts(instant()).find(p=>p.type==='timeZoneName')?.value||state.zone;
  el('zone').textContent=zone;el('zone').title=state.zone;
  el('elevation').textContent=state.sun.elevation.toFixed(1)+'°';el('azimuth').textContent=state.sun.azimuth.toFixed(1)+'°';
  el('solar-state').textContent=state.sun.elevation>0?'Daylight':state.sun.elevation>-6?'Twilight':'Night';
  chart();studyMap?.schedule();
}
function showSite(){
  el('place-name').textContent=state.name;el('latlon').textContent=state.center.map(v=>v.toFixed(6)).join(', ');
  el('heading').value=state.heading;el('bearing').textContent=state.heading+'° '+directional(state.heading);
  el('auto-place-house').hidden=!SunfieldSurvey.covers(state.center);
  el('house-coords').textContent=state.house.map(v=>v.toFixed(6)).join(', ');
}
function closeSettings(){el('panel').classList.remove('open');el('mobile-settings').setAttribute('aria-expanded','false');}
function setMoving(value){moving=value;if(value)privacyStudy?.cancelPlacement();el('cancel-move').hidden=!value;el('move-house').setAttribute('aria-pressed',String(value));if(value)closeSettings();studyMap?.schedule();}
function stop(){clearInterval(playing);playing=0;icon(el('play').firstElementChild,'play');el('play').title='Play day';el('play').setAttribute('aria-label','Play day');}
function selectSite(point,name){
  if(!validPoint(point))return;
  if(L.latLng(point).distanceTo(EstatePlan.housePlacement.point)<.1)point=[...HOME];
  const placement=defaultPlacement(point);
  stop();setMoving(false);state.center=point;state.house=[...placement.point];state.heading=placement.heading;
  state.placementAnchor=[...state.house];lastHousePoint=[...state.house];state.placementDone=SunfieldSurvey.covers(point);el('map-placement-status').hidden=true;
  const probeXY=L.CRS.EPSG3857.latLngToPoint(L.latLng(point),16).add([45,0]);const probe=L.CRS.EPSG3857.pointToLatLng(probeXY,16).wrap();state.probe=[probe.lat,probe.lng];
  state.name=name;state.zone=zoneAt(point);buildDay(810);showSite();refresh();studyMap.moveMarker();studyMap.fit();remember();
  el('query').value='';el('results').hidden=true;el('search-status').textContent='';closeSettings();
}
if(upgradedPlacement)remember();
buildDay();showSite();refresh();
studyMap=createStudyMap(state,{
  click(point){
    if(moving){
      if(studyMap.map.distance(point,state.center)>500){el('cancel-move').textContent='Choose a spot inside the circle · Cancel';return;}
      state.house=point;recordHousePose();setMoving(false);
    }else if(privacyStudy?.click(point))return;
    else state.probe=point;
    remember();studyMap.schedule();
  },housePreview:showSite,houseMoved:()=>recordHousePose(),inPlacementMode:()=>moving||!!privacyStudy?.isPlacing()
});
privacyStudy=createPrivacyStudy(state,studyMap,{stop,stopMove:()=>setMoving(false),closeSettings});
el('date').onchange=()=>{if(!el('date').value||!el('date').validity.valid){el('date').value=state.date;return;}changeDate(el('date').value);};
function changeDate(date){stop();const p=SunfieldSolar.parts(instant(),state.zone);state.date=date;buildDay(+p.hour*60 + +p.minute);refresh();remember();}
el('today').onclick=()=>changeDate(SunfieldSolar.localDate(Date.now(),state.zone));
el('time').oninput=()=>{stop();state.minute=Number(el('time').value);refresh();};el('time').onchange=remember;
el('play').onclick=()=>{
  if(playing){stop();remember();return;}
  icon(el('play').firstElementChild,'pause');el('play').title='Pause day';el('play').setAttribute('aria-label','Pause day');
  playing=setInterval(()=>{state.minute=(state.minute+5)%day.length;refresh();},125);
};
for(const id of ['aerial','trees','buildings','shadows','direction','labels'])el(id).onchange=()=>{state[id]=el(id).checked;studyMap.schedule();};
el('heading').oninput=()=>{state.heading=Number(el('heading').value);showSite();studyMap.schedule();};el('heading').onchange=()=>recordHousePose();
el('grazing-gate').onchange=e=>{EstatePlan.setGateOpen(e.target.checked);studyMap.schedule();};
el('move-house').onclick=()=>{el('cancel-move').textContent='Click to place house · Cancel';setMoving(!moving);};
el('cancel-move').onclick=()=>setMoving(false);
el('reset-house').onclick=()=>{
  setMoving(false);
  const placement=defaultPlacement(state.center);
  state.house=[...placement.point];state.heading=placement.heading;state.placementAnchor=[...state.house];
  recordHousePose();studyMap.focusHouse(true,SunfieldSurvey.covers(state.center));
};
el('zoom-in').onclick=()=>studyMap.zoomBy(1);el('zoom-out').onclick=()=>studyMap.zoomBy(-1);
el('recenter').onclick=studyMap.fit;
el('focus-house').onclick=()=>{closeSettings();studyMap.focusHouse();};
el('guide').onclick=()=>el('help').showModal();el('close-help').onclick=()=>el('help').close();
el('mobile-settings').onclick=()=>{const open=el('panel').classList.toggle('open');el('mobile-settings').setAttribute('aria-expanded',String(open));if(open)requestAnimationFrame(chart);};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){setMoving(false);closeSettings();el('results').hidden=true;}});
new ResizeObserver(chart).observe(el('sun-chart'));
const results=el('results'),message=el('search-status');
function option(title,detail,action){
  const button=document.createElement('button'),small=document.createElement('small');
  button.type='button';button.textContent=title;small.textContent=detail;button.append(small);button.onclick=action;results.append(button);
}
function homeOption(){option('Original house site','45.504562, -74.684399',()=>selectSite([...HOME],'House site'));}
el('query').onfocus=()=>{if(!el('query').value){results.replaceChildren();homeOption();results.hidden=false;}};
el('query').oninput=()=>{searchSeq++;results.hidden=true;message.textContent='';};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.location-section'))results.hidden=true;});
el('search').onsubmit=async e=>{
  e.preventDefault();const seq=++searchSeq,q=el('query').value.trim();if(!q)return;
  results.hidden=true;message.textContent='';
  const coords=q.match(/^([+-]?\d+(?:\.\d+)?)\s*[,\s]\s*([+-]?\d+(?:\.\d+)?)$/);
  if(coords){const point=coords.slice(1).map(Number);if(!validPoint(point)){message.textContent='Enter a latitude within ±85° and longitude within ±180°.';return;}selectSite(point,'Selected site');return;}
  try{
    message.textContent='Searching…';
    const url=new URL('https://photon.komoot.io/api/');url.search=new URLSearchParams({q,limit:5,lat:state.center[0],lon:state.center[1]});
    const res=await fetch(url,{signal:AbortSignal.timeout(10000)});if(!res.ok)throw new Error();
    const data=await res.json();if(seq!==searchSeq)return;results.replaceChildren();message.textContent='';
    for(const item of data.features||[]){
      const [lon,lat]=item.geometry.coordinates,p=item.properties,title=p.name||[p.housenumber,p.street].filter(Boolean).join(' ')||'Selected site';
      if(validPoint([lat,lon]))option(title,[p.city,p.state,p.country].filter(Boolean).join(', '),()=>selectSite([lat,lon],title));
    }
    results.hidden=!results.childElementCount;if(results.hidden)message.textContent='No places found. Try coordinates.';
  }catch{if(seq===searchSeq)message.textContent='Place search is unavailable. Enter latitude, longitude.';}
};
el('locate').onclick=()=>{
  if(!navigator.geolocation){message.textContent='Device location is unavailable. Enter coordinates.';return;}
  message.textContent='Locating…';navigator.geolocation.getCurrentPosition(p=>selectSite([p.coords.latitude,p.coords.longitude],'Device location'),()=>{message.textContent='Device location is unavailable. Enter coordinates.';},{timeout:10000});
};
