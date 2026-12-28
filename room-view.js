(() => {
  const el=id=>document.getElementById(id),dialog=el('room-study'),canvas=el('room-canvas'),ctx=canvas.getContext('2d');
  const house=BlueprintHouse, floor=el('room-floor'),choice=el('room-choice'),layer=el('room-layer'),camera=el('room-camera');
  const survey=SunfieldSurvey;
  let cells=[],spacing=.48,tally=[],total=0,worker=null,timer=0,frame=0,zoomed=false,project,pick,inFlight=0;
  const workerCode='const HousePlan='+JSON.stringify(HousePlan)+';\n'+createBlueprintHouse.toString()+'\nconst BlueprintHouse=createBlueprintHouse();\n'+createDaylightKernel.toString()+'\n;('+roomDaylightWorker.toString()+')()';
  const workerURL=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}));
  function rooms(){return HousePlan[floor.value].rooms;}
  function options(){
    choice.replaceChildren(...rooms().map((r,i)=>new Option(r.name,i)));choice.selectedIndex=Math.max(0,rooms().findIndex(r=>r.name==='Living room'));
  }
  function schedule(){if(!frame&&dialog.open)frame=requestAnimationFrame(()=>{frame=0;draw();});}
  const colors=[[38,57,77],[53,96,112],[99,157,148],[200,204,148],[244,190,97],[239,128,61]];
  const stops=[0,5,25,80,250,600];
  function tone(value){
    let i=0;while(i<stops.length-2&&value>stops[i+1])i++;
    const t=Math.min(1,Math.max(0,(value-stops[i])/(stops[i+1]-stops[i])));
    return 'rgb('+colors[i].map((c,k)=>Math.round(c+t*(colors[i+1][k]-c))).join(',')+')';
  }
  function shape(poly,z=0){
    ctx.beginPath();poly.forEach((v,i)=>{const p=project(v[0],v[1],z);if(!i)ctx.moveTo(...p);else ctx.lineTo(...p);});ctx.closePath();
  }
  let visibility=[],observer=null,eyeSignature='';
  function configureEye(){
    observer=privacyStudy.observer();
    const select=el('room-eye'),prev=select.value;
    select.replaceChildren(...(observer?.heights||[]).map((v,i)=>new Option(v+' m',i)));
    if(observer)select.value=prev||String(observer.level);
    eyeSignature='';visibility=[];
  }
  function updateVisibility(){
    if(layer.value!=='sight'||!observer)return;
    const eyeIndex=Number(el('room-eye').value),eye=observer.eyes[eyeIndex],s=SunfieldSurvey,m=s.model();
    const pose=house.pose(s.toLocal(state.house),state.heading,m.base),grid={...m,n:s.n,step:s.step,half:s.half};
    const current=[eyeIndex,floor.value,house.revision].join(',');
    if(current!==eyeSignature){visibility=[];eyeSignature=current;}
    const src=pose.local([eye.x,eye.y,eye.z]);
    for(let i=visibility.length;i<cells.length;i++){
      const c=cells[i],end=[c[0],c[1],house.levels[floor.value].z+.76],d=house.sub(end,src),dist=Math.hypot(...d);
      const ray=house.path(src,house.unit(d),dist-.002),[x,y,z]=pose.world(end);
      const block=ray.face?'House':WindowSight.trace(grid,eye,{x,y,z},state.trees,state.buildings);
      visibility[i]=block==='Clear'?2:block==='Canopy'?1:0;
    }
  }
  function metrics(){
    const n=choice.selectedIndex,r=rooms()[n],v=tally[n];el('room-name').textContent=r.name;
    for(const [id,j] of [['room-direct',1],['room-indirect',2],['room-shadow',3]]){
      el(id).textContent=v?.[0]?(j===3?Math.round(100*(1-v[3]/v[0]))+'%':(v[j]/v[0]<1&&v[j]>0?'<1':Math.round(v[j]/v[0]))+' W/m²'):'—';
    }
    el('room-fit').textContent=zoomed?'Show whole floor':'Zoom to room';
    const sight=layer.value==='sight';el('room-eye-row').hidden=!sight||!observer;el('room-visible').hidden=!sight;
    el('room-legend').classList.toggle('sight-key',sight);
    if(sight){
      const roomCells=cells.map((c,i)=>c[2]===n?visibility[i]:undefined).filter(v=>v!==undefined);
      el('room-visible').textContent=!observer?'Place a neighbor point in Window privacy to see into the rooms.':!roomCells.length?'Tracing room sightlines…':Math.round(100*roomCells.filter(v=>v===2).length/roomCells.length)+'% of the sampled room area is visible at '+observer.heights[Number(el('room-eye').value)]+' m eye height.';
    }
    const shadow=layer.value==='shadow';
    el('room-legend').classList.toggle('shadow-key',shadow);
    el('room-legend').textContent=sight?'Blocked · Canopy · Visible':shadow?'Shade · Partial sun · Sun': '0 · 5 · 25 · 80 · 250 · 600+ W/m²';
  }
  function draw(){
    if(!dialog.open)return;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const section=HousePlan[floor.value],sel=rooms()[choice.selectedIndex],cut=camera.value==='cut';
    const raw=(x,y,z=0)=>cut?[.92*x-.39*y,.29*x+.68*y-.76*z]:[x,y];
    const poly=zoomed?sel.poly:section.zones.flatMap(v=>v.poly);
    const points=poly.map(v=>raw(...v)),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),loX=Math.min(...xs),hiX=Math.max(...xs),loY=Math.min(...ys),hiY=Math.max(...ys);
    const scale=Math.min((w-34)/(hiX-loX+1),(h-36)/(hiY-loY+1));
    const cx=(loX+hiX)/2,cy=(loY+hiY)/2;
    project=(x,y,z=0)=>{const p=raw(x,y,z);return [w/2+(p[0]-cx)*scale,h/2+(p[1]-cy)*scale];};
    pick=(px,py)=>{const a=cx+(px-w/2)/scale,b=cy+(py-h/2)/scale;return cut?[(.68*a+.39*b)/.7387,(-.29*a+.92*b)/.7387]:[a,b];};
    ctx.fillStyle='#edf0e8';ctx.fillRect(0,0,w,h);
    for(const z of section.zones){shape(z.poly);ctx.fillStyle='#bcc6be';ctx.fill();}
    ctx.save();ctx.beginPath();
    for(const r of section.zones){r.poly.forEach((v,i)=>{const p=project(...v);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);});ctx.closePath();}
    ctx.clip();
    const half=spacing*.507;
    updateVisibility();
    for(const [index,[x,y,idx,d,b,lit]] of cells.entries()){
      const color=layer.value==='sight'?(['#354b63','#6c9468','#e89b61'][visibility[index]]||'#a5b2ac'):layer.value==='shadow'?(lit<.01?'#354b63':lit>.99?'#edbd6b':'#8ca99e'):tone(layer.value==='direct'?d:layer.value==='indirect'?b:d+b);
      ctx.fillStyle=color;shape([[x-half,y-half],[x+half,y-half],[x+half,y+half],[x-half,y+half]]);ctx.fill();
    }
    ctx.restore();
    const segments=[];
    section.walls.forEach((wall,i)=>{
      if(wall.shared)return;
      const dx=wall.b[0]-wall.a[0],dy=wall.b[1]-wall.a[1],len=Math.hypot(dx,dy),key=floor.value+'-'+i;
      const openings=[...wall.openings.filter(o=>o.kind!=='W'),...house.windows.filter(w=>w.wall===key).map(w=>({kind:'W',lo:len/2+w.offset-w.width/2,hi:len/2+w.offset+w.width/2}))].sort((a,b)=>a.lo-b.lo);
      const add=(u,v,type)=>{if(v-u>.005)segments.push({a:[wall.a[0]+dx*u/len,wall.a[1]+dy*u/len],b:[wall.a[0]+dx*v/len,wall.a[1]+dy*v/len],type,outer:wall.external});};
      let pos=0;for(const o of openings){add(pos,o.lo,'wall');add(o.lo,o.hi,o.kind);pos=o.hi;}add(pos,len,'wall');
    });
    segments.sort((a,b)=>(a.a[1]+a.b[1]+.42*(a.a[0]+a.b[0]))-(b.a[1]+b.b[1]+.42*(b.a[0]+b.b[0])));
    ctx.lineCap='butt';
    for(const {a,b,type,outer} of segments){
      if(type==='A'||type==='pass'||(type==='D'&&!house.closed&&!outer))continue;
      const raised=cut?(type==='W'?.35:.85):0,A=project(...a),B=project(...b),C=project(...b,raised),D=project(...a,raised);
      if(cut){ctx.beginPath();ctx.moveTo(...A);ctx.lineTo(...B);ctx.lineTo(...C);ctx.lineTo(...D);ctx.closePath();ctx.fillStyle=type==='W'?'#b4e2df':outer?'#d4c9ad':'#d7d6c7';ctx.fill();}
      ctx.beginPath();ctx.moveTo(...D);ctx.lineTo(...C);ctx.strokeStyle=type==='W'?'#77e1e0':type==='wall'?'#293f3e':'#956a42';
      ctx.lineWidth=type==='W'?2.5:outer?2.1:1.35;ctx.stroke();
    }
    ctx.save();shape(sel.poly);ctx.setLineDash([4,3]);ctx.lineWidth=1.5;ctx.strokeStyle='#fff6cc';ctx.stroke();ctx.restore();
    const [sx,sy]=project(...sel.seed);ctx.font='600 13px Segoe UI, sans-serif';ctx.textAlign='center';const tw=ctx.measureText(sel.name).width+18;
    ctx.fillStyle='#20392eda';ctx.beginPath();ctx.roundRect(sx-tw/2,sy-10,tw,21,5);ctx.fill();ctx.fillStyle='white';ctx.fillText(sel.name,sx,sy+4);
    metrics();
  }
  function reset(){
    inFlight++;worker?.terminate();worker=null;clearTimeout(timer);
    cells=[];visibility=[];tally=rooms().map(()=>[0,0,0,0]);total=0;
    el('room-progress').textContent='Tracing daylight…';schedule();
    el('room-date').value=state.date;el('room-time').max=day.length-1;el('room-time').value=state.minute;el('room-clock').textContent=el('clock').textContent+' '+el('zone').textContent;
    timer=setTimeout(run,120);
  }
  async function run(){
    if(!dialog.open)return;
    const id=inFlight,here=survey.covers(state.center);
    try{
      if(here&&!survey.ready())await survey.load();
      if(id!==inFlight||!dialog.open)return;
      let grid=null,base=0;const home=here?survey.toLocal(state.house):{x:0,y:0};
      if(here){survey.lighting(state);const m=survey.model();base=m.base;grid={ground:m.ground,offset:m.offset,roof:m.roof,mask:m.houseMask,n:survey.n,step:survey.step,half:survey.half,highest:m.highest};}
      el('room-site-note').textContent=here?'Site shadows use enabled lidar layers within 500 m.':'This site uses unobstructed terrain outside the house. Survey coverage is available at the original house location.';
      worker=new Worker(workerURL);
      worker.onerror=()=>{el('room-progress').textContent='Simulation interrupted. Reopen Room light to retry.';};
      worker.onmessage=({data:r})=>{
        if(id!==inFlight||!dialog.open)return;
        cells.push(...r.cells);total=r.total;spacing=r.spacing;
        for(const c of r.cells){const t=tally[c[2]];t[0]++;t[1]+=c[3];t[2]+=c[4];t[3]+=c[5];}
        el('room-progress').textContent=r.done?'Clear-sky estimate · '+total+' points':'Tracing '+Math.round(100*cells.length/total)+'%';
        if(r.done){worker?.terminate();worker=null;}schedule();
      };
      worker.postMessage({level:floor.value,windows:house.windows,closed:house.closed,home,base,heading:state.heading,sun:state.sun,day:1+(Date.parse(state.date)-Date.parse(state.date.slice(0,4)+'-01-01'))/86400000,survey:grid,trees:state.trees,buildings:state.buildings});
    }catch{if(id===inFlight)el('room-progress').textContent='Could not load the room study. Reopen to retry.';}
  }
  try{
    const restore=JSON.parse(sessionStorage.getItem('sunfield-layout-view'));
    if(restore){
      sessionStorage.removeItem('sunfield-layout-view');
      for(const k of ['trees','buildings']){state[k]=restore[k];el(k).checked=restore[k];}
      house.rebuild(house.windows,!!restore.doors);el('room-doors').value=restore.doors?'closed':'open';studyMap.schedule();
    }
  }catch{}
  options();
  function openStudy(){stop();closeSettings();configureEye();dialog.showModal();reset();}
  el('mode-rooms').onclick=openStudy;
  if(location.hash==='#room-light')openStudy();
  el('map-house-focus').onclick=()=>studyMap.focusHouse();
  el('room-eye').onchange=schedule;
  el('sight-room-link').onclick=()=>{
    el('sight-report').close();layer.value='sight';openStudy();
    if(observer){
      el('room-eye').value=String(observer.level);
      const target=observer.selected,wall=house.walls[target?.wall];
      if(wall){
        floor.value=wall.level;options();
        const u=wall.span/2+target.offset,x=wall.a[0]+wall.t[0]*u-wall.normal[0]*.14,y=wall.a[1]+wall.t[1]*u-wall.normal[1]*.14;
        const room=rooms().findIndex(r=>house.inside(x,y,r.poly));if(room>=0)choice.selectedIndex=room;
        zoomed=false;reset();
      }
    }
  };
  dialog.addEventListener('close',()=>{inFlight++;worker?.terminate();worker=null;clearTimeout(timer);});
  floor.onchange=()=>{options();zoomed=false;reset();};choice.onchange=schedule;camera.onchange=schedule;layer.onchange=schedule;
  el('room-fit').onclick=()=>{zoomed=!zoomed;schedule();};
  canvas.addEventListener('click',e=>{if(!pick)return;const bounds=canvas.getBoundingClientRect(),p=pick(e.clientX-bounds.left,e.clientY-bounds.top);
    let idx=-1,best=Infinity;rooms().forEach((r,i)=>{const d=Math.hypot(p[0]-r.seed[0],p[1]-r.seed[1]);if(d<best&&house.inside(...p,r.poly)){best=d;idx=i;}});
    if(idx>=0){choice.selectedIndex=idx;schedule();}});
  el('room-date').onchange=e=>{if(!e.target.value||!e.target.validity.valid)return;el('date').value=e.target.value;el('date').dispatchEvent(new Event('change'));reset();};
  el('room-time').oninput=e=>{el('time').value=e.target.value;el('time').dispatchEvent(new Event('input'));reset();};el('room-time').onchange=remember;
  el('room-doors').onchange=e=>{house.rebuild(house.windows,e.target.value==='closed');reset();studyMap.schedule();};
  new ResizeObserver(schedule).observe(canvas);
})();