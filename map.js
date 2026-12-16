function createStudyMap(state,hooks) {
  const map=L.map('map',{zoomControl:false,attributionControl:false,zoomSnap:.25,minZoom:14,maxZoom:21,zoomAnimation:false,fadeAnimation:false,keyboard:true,doubleClickZoom:false});
  const canvas=document.getElementById('map-paint'),ctx=canvas.getContext('2d');
  const mask=document.createElement('canvas'),shade=mask.getContext('2d',{willReadFrequently:true});
  const aerial=new Image();aerial.src='assets/site-aerial.jpg';aerial.onload=schedule;
  const cache=new Map();let frame=0,active=[];
  const survey=SunfieldSurvey,reliefCanvas=document.getElementById('relief');
  const relief=createReliefView(reliefCanvas,state,hooks.click,hooks.inPlacementMode,committed=>{
    marker.setLatLng(state.house);
    if(committed)hooks.houseMoved();else hooks.housePreview();
    schedule();
  });
  let prefer3D=true,surveyFailed=false;
  SunfieldOrtho.load().then(schedule).catch(e=>console.warn('Using the bundled overview imagery.',e));
  function loadSurvey(){
    surveyFailed=false;survey.load().then(schedule).catch(()=>{surveyFailed=true;schedule();});
  }
  document.getElementById('retry-survey').onclick=loadSurvey;
  document.getElementById('view-plan').onclick=()=>{relief.cancelDrag();prefer3D=false;schedule();};
  document.getElementById('view-relief').onclick=()=>{prefer3D=true;schedule();};
  const marker=L.marker(state.house,{draggable:true,autoPan:true,keyboard:false,title:'Drag house model',
    icon:L.divIcon({className:'house-hitbox',iconSize:[32,32],iconAnchor:[16,16],html:''})});
  map.setView(state.center,16);marker.addTo(map);
  marker.on('drag',()=>{const point=marker.getLatLng();if(map.distance(point,state.center)<=500){state.house=[point.lat,point.lng];schedule();}});
  marker.on('dragend',()=>{marker.setLatLng(state.house);hooks.houseMoved();});
  const sizes=()=>map.getSize();
  const screen=ll=>map.latLngToContainerPoint(ll);
  function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});}
  function fit(){
    relief.fit();
    const s=sizes(), b=L.latLng(state.center).toBounds(1000);
    map.fitBounds(b,{paddingTopLeft:[Math.min(55,s.x*.06),55],paddingBottomRight:[Math.min(70,s.x*.08),Math.min(210,s.y*.31)],maxZoom:20,animate:false});
    schedule();
  }
  function loadTile(x,y){
    const n=16384,k=((x%n)+n)%n,key=k+'-'+y;
    let rec=cache.get(key);
    if(!rec){
      rec={state:'loading',last:performance.now()};cache.set(key,rec);
      SunfieldTiles.load(14,k,y).then(data=>{
        rec.data=data;rec.state='ready';schedule();
      }).catch(()=>{rec.state='error';schedule();});
    }
    rec.last=performance.now();return rec;
  }
  function updateTiles(origin,ts,mpp,size){
    const pad=500/mpp;
    active=[];
    for(let x=Math.floor((origin.x-pad)/ts);x<=Math.floor((origin.x+size.x+pad)/ts);x++)
      for(let y=Math.max(0,Math.floor((origin.y-pad)/ts));y<=Math.min(16383,Math.floor((origin.y+size.y+pad)/ts));y++)
        active.push({x:x*ts-origin.x,y:y*ts-origin.y,rec:loadTile(x,y)});
    if(cache.size>48) for(const [key,rec] of cache){
      if(rec.state!=='loading' && performance.now()-rec.last>3000) cache.delete(key);
    }
  }
  function visible(layer,ts,width,height,pad,callback){
    for(const tile of active){
      const data=tile.rec.data?.[layer];if(!data)continue;
      const s=ts/data.extent;
      for(const f of data.features){
        const b=f.box;
        if(tile.x+b[2]*s < -pad || tile.x+b[0]*s > width+pad || tile.y+b[3]*s < -pad || tile.y+b[1]*s > height+pad) continue;
        callback(f,s,tile.x,tile.y);
      }
    }
  }
  function trace(context,paths,close,dx=0,dy=0){
    context.beginPath();
    for(const ring of paths){
      if(!ring.length)continue;
      context.moveTo(ring[0][0]+dx,ring[0][1]+dy);
      for(let i=1;i<ring.length;i++)context.lineTo(ring[i][0]+dx,ring[i][1]+dy);
      if(close)context.closePath();
    }
  }
  function fill(context,paths,color,stroke,width=1){
    trace(context,paths,true);context.fillStyle=color;context.fill('evenodd');
    if(stroke){context.lineWidth=width;context.strokeStyle=stroke;context.stroke();}
  }
  const landColors={forest:'#b6cba9',wood:'#b6cba9',grass:'#c9d9b7',park:'#c4d6b5',farmland:'#e2e6cb',farm:'#e2e6cb',meadow:'#d0ddb9',wetland:'#b2cbc0',residential:'#e5e6d8',retail:'#e5e3d7',industrial:'#dcded4',cemetery:'#c1d3b6',scrub:'#ccd7b7',sand:'#e8e2c7'};
  function transformed(context,s,x,y,fn){context.save();context.translate(x,y);context.scale(s,s);fn();context.restore();}
  function drawBase(ts,w,h,mpp,photo){
    ctx.fillStyle='#e7eada';ctx.fillRect(0,0,w,h);
    for(const layer of ['landuse','park','landcover','water']){
      visible(layer,ts,w,h,0,(f,s,x,y)=>{
        const color=layer==='water'?'#a9c8ce':landColors[f.p.class]||landColors[f.p.subclass]||(layer==='park'?'#c4d6b5':null);
        if(color&&f.type===3)transformed(ctx,s,x,y,()=>fill(ctx,f.paths,color));
      });
    }
    visible('transportation',ts,w,h,0,(f,s,x,y)=>{
      if(f.p.brunnel==='tunnel')return;
      const road=f.p.class,meters=({motorway:17,trunk:15,primary:12,secondary:10,tertiary:9,minor:6,service:4,path:2,track:3})[road]||3;
      transformed(ctx,s,x,y,()=>{
        trace(ctx,f.paths,f.type===3);ctx.lineJoin='round';ctx.lineCap='round';
        if(f.type===3){ctx.fillStyle='#f7f6e9';ctx.fill();return;}
        ctx.strokeStyle='#bdc4b4';ctx.lineWidth=(Math.max(1,meters/mpp)+1.3)/s;ctx.stroke();
        ctx.strokeStyle=road==='rail'?'#b4b5a6':'#fbfaef';ctx.lineWidth=Math.max(1,meters/mpp)/s;ctx.stroke();
      });
    });
    if(photo){
      const a=SunfieldAerial, k=2**(map.getZoom()-a.zoom),origin=currentOrigin();
      ctx.drawImage(aerial,a.x*k-origin.x,a.y*k-origin.y,a.size*k,a.size*k);
      if(SunfieldOrtho.ready()){
        const o=SunfieldOrthoData,s=2**(map.getZoom()-o.zoom);
        ctx.drawImage(SunfieldOrtho.image,o.x*s-origin.x,o.y*s-origin.y,o.size*s,o.size*s);
      }
    }
  }
  function currentOrigin(){return map.project(map.containerPointToLatLng([0,0]),map.getZoom());}
  function terrainFrame(){
    const k=2**(map.getZoom()-13),o=currentOrigin();
    return {k,x:SunfieldTerrain.left*k-o.x,y:SunfieldTerrain.top*k-o.y,origin:o};
  }
  function drawTerrain(photo,center,homeCoverage) {
    if(!homeCoverage)return;
    const t=terrainFrame(),data=SunfieldTerrain;
    if(!photo)transformed(ctx,t.k,t.x,t.y,()=>{
      ctx.strokeStyle='#7e8e6d55';ctx.lineWidth=.65/t.k;ctx.stroke(data.contours);
      ctx.strokeStyle='#72806388';ctx.lineWidth=1/t.k;ctx.stroke(data.major);
    });
    if(survey.ready()&&survey.covers(state.center)){
      survey.lighting(state);
      const nw=screen(survey.toLatLng(-500,-500)),se=screen(survey.toLatLng(500,500));
      if(!photo)ctx.drawImage(survey.cover,nw.x,nw.y,se.x-nw.x,se.y-nw.y);
      if(state.shadows&&state.sun.elevation>0)ctx.drawImage(survey.plan,nw.x,nw.y,se.x-nw.x,se.y-nw.y);
      return;
    }
    if(state.shadows && state.sun.elevation>0){
      const m=data.shadowRaster(state.sun,center);
      ctx.drawImage(m.canvas,m.x*t.k-t.origin.x,m.y*t.k-t.origin.y,m.canvas.width*t.k,m.canvas.height*t.k);
    }
  }
  function projectShadow(paths,h,base,mpp){
    const vector=SunfieldSolar.shadowVector(state.sun.azimuth,state.sun.elevation,1);
    if(!vector)return;
    const length=Math.hypot(vector.east,vector.north);
    const displace=z=>Math.min(500/length,z)/mpp;
    const top=displace(h),bot=displace(base);
    const dx=vector.east*top,dy=-vector.north*top,bx=vector.east*bot,by=-vector.north*bot;
    trace(shade,paths,true,dx,dy);shade.fill('evenodd');
    for(const ring of paths){
      if(!ring.length)continue;
      for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const a=ring[j],b=ring[i];shade.beginPath();
        shade.moveTo(a[0]+bx,a[1]+by);shade.lineTo(b[0]+bx,b[1]+by);shade.lineTo(b[0]+dx,b[1]+dy);shade.lineTo(a[0]+dx,a[1]+dy);shade.closePath();shade.fill();
      }
    }
  }
  function houseShape(mpp){
    const pt=screen(state.house),p=BlueprintHouse.pose({x:0,y:0},state.heading);
    return [...HousePlan.MAIN.zones.map(z=>z.poly),...HousePlan.outline.decks,HousePlan.outline.garage.poly].map(ring=>ring.map(v=>{
      const [x,y]=p.world(v);return [pt.x+x/mpp,pt.y+y/mpp];
    }));
  }
  function contains(paths,x,y){
    let inside=false;
    for(const ring of paths) for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [ax,ay]=ring[i],[bx,by]=ring[j];
      if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
    }
    return inside;
  }
  function drawBuildings(ts,w,h,mpp,ratio,house,point,photo){
    const sunUp=state.sun.elevation>0;
    let inside=house.some(r=>contains([r],point.x,point.y));
    shade.clearRect(0,0,w,h);shade.fillStyle='#243a4a';
    if(sunUp){
      visible('building',ts,w,h,500/mpp,(f,s,x,y)=>{
        transformed(shade,s,x,y,()=>projectShadow(f.paths,f.p.render_height??6,f.p.render_min_height||0,mpp*s));
      });
      house.forEach((r,i)=>projectShadow([r],i===0?8.8:i===house.length-1?HousePlan.outline.garage.ridge:4,0,mpp));
    }
    const onScreen=point.x>=0&&point.x<w&&point.y>=0&&point.y<h;
    const blocked=onScreen&&shade.getImageData(Math.floor(point.x*ratio),Math.floor(point.y*ratio),1,1).data[3]>64;
    if(sunUp&&state.shadows){
      ctx.save();
      if(survey.ready()&&survey.covers(state.center)){
        const c=screen(state.center);ctx.beginPath();ctx.rect(0,0,w,h);ctx.arc(c.x,c.y,500/mpp,0,Math.PI*2,true);ctx.clip('evenodd');
      }
      ctx.globalAlpha=photo?.7:.37;ctx.drawImage(mask,0,0,w,h);ctx.restore();
    }
    visible('building',ts,w,h,0,(f,s,x,y)=>{
      if(!inside)inside=contains(f.paths,(point.x-x)/s,(point.y-y)/s);
      if(!photo)transformed(ctx,s,x,y,()=>fill(ctx,f.paths,'#d1d2c2','#a5ad9d',.8/s));
    });
    return {inside,blocked,onScreen};
  }
  function labels(ts,w,h,photo){
    if(!state.labels)return;
    const used=[],names=new Set();
    visible('transportation_name',ts,w,h,0,(f,s,x,y)=>{
      const name=f.p['name:en']||f.p.name;
      if(!name||names.has(name)||f.p.class==='path')return;
      for(const path of f.paths){
        let best=0,seg;
        for(let i=1;i<path.length;i++){
          const a=path[i-1],b=path[i],len=Math.hypot(a[0]-b[0],a[1]-b[1])*s;
          if(len>best){best=len;seg=[a,b];}
        }
        if(!seg || best<65)continue;
        const [a,b]=seg,px=Math.max(60,Math.min(w-60,(a[0]+b[0])/2*s+x)),py=(a[1]+b[1])/2*s+y;
        if(py<15||py>h-12||used.some(k=>Math.hypot(k[0]-px,k[1]-py)<100))continue;
        let ang=Math.atan2(b[1]-a[1],b[0]-a[0]);if(Math.abs(ang)>Math.PI/2)ang+=Math.PI;
        ctx.save();ctx.translate(px,py);ctx.rotate(ang);ctx.textAlign='center';ctx.font='500 12px Segoe UI, sans-serif';
        ctx.strokeStyle=photo?'#263d32':'#f9faed';ctx.lineWidth=3;ctx.strokeText(name,0,0);ctx.fillStyle=photo?'#f8f5e7':'#56674f';ctx.fillText(name,0,0);ctx.restore();
        used.push([px,py]);names.add(name);break;
      }
    });
  }
  function pill(x,y,label,background,color){
    ctx.font='600 12px Segoe UI, sans-serif';const width=ctx.measureText(label).width+16;
    ctx.fillStyle=background;ctx.beginPath();ctx.roundRect(x-width/2,y-10,width,21,5);ctx.fill();
    ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(label,x,y+4);ctx.textAlign='left';
  }
  function annotations(center,radius,house,point,mpp,w,h,photo){
    const pos=screen(state.house);
    ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.arc(center.x,center.y,radius,0,Math.PI*2,true);
    ctx.fillStyle=photo?'#142b2c3f':'#52694f14';ctx.fill('evenodd');ctx.restore();
    ctx.beginPath();ctx.arc(center.x,center.y,radius,0,Math.PI*2);
    ctx.strokeStyle=photo?'#1b302c9c':'#f6faec';ctx.lineWidth=3;ctx.stroke();
    ctx.setLineDash([7,5]);ctx.lineWidth=1.6;ctx.strokeStyle=photo?'#f7e9b5':'#657e58';ctx.stroke();ctx.setLineDash([]);
    if(radius<1200) pill(center.x,center.y-radius,'500 m radius',photo?'#293c30e8':'#edf1e5','#'+(photo?'fff1cd':'435c44'));
    if(!state.privacy&&state.direction&&state.sun.elevation>0){
      const a=state.sun.azimuth*Math.PI/180,len=Math.min(110,Math.max(65,radius*.4)),x=point.x+Math.sin(a)*len,y=point.y-Math.cos(a)*len;
      ctx.beginPath();ctx.moveTo(point.x,point.y);ctx.lineTo(x,y);ctx.strokeStyle=photo?'#493d2466':'#79552c55';ctx.lineWidth=4;ctx.stroke();
      ctx.strokeStyle='#ffd078';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.stroke();ctx.setLineDash([]);
      ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fillStyle='#ffd078';ctx.fill();ctx.strokeStyle='#76592f';ctx.lineWidth=1;ctx.stroke();
      for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.beginPath();ctx.moveTo(x+9*Math.cos(a),y+9*Math.sin(a));ctx.lineTo(x+12*Math.cos(a),y+12*Math.sin(a));ctx.strokeStyle=photo?'#ffdc8d':'#b67d33';ctx.lineWidth=2;ctx.stroke();}
    }
    for(const ring of house)fill(ctx,[ring],'#edbc79','#483a28',1.25);
    const a=state.heading*Math.PI/180,front=[pos.x+6*Math.sin(a)/mpp,pos.y-6*Math.cos(a)/mpp];
    ctx.beginPath();ctx.moveTo(pos.x,pos.y);ctx.lineTo(...front);ctx.lineWidth=2;ctx.strokeStyle='#8a5422';ctx.stroke();
    ctx.beginPath();ctx.arc(pos.x,pos.y,Math.max(13,7.6/mpp),0,Math.PI*2);ctx.strokeStyle='#ffcf7f';ctx.lineWidth=1.5;ctx.stroke();
    pill(pos.x,pos.y+Math.max(13,7.6/mpp)+14,'House','#283c30f2','#fff2d4');
    if(state.privacy){privacyStudy?.overlay(ctx,(x,y)=>screen(survey.toLatLng(x,y)));return;}
    ctx.beginPath();ctx.arc(point.x,point.y,5,0,Math.PI*2);ctx.fillStyle='#233f36';ctx.fill();ctx.lineWidth=2.5;ctx.strokeStyle='#fafcf4';ctx.stroke();
  }
  function draw(){
    if(!state.sun)return;
    const atSite=survey.covers(state.center),hasSurvey=atSite&&survey.ready(),is3D=hasSurvey&&prefer3D;
    document.getElementById('estate-views').hidden=!atSite;
    document.getElementById('septic-canopy-key').hidden=!hasSurvey;
    const show3D=document.getElementById('view-relief');
    document.getElementById('camera-modes').hidden=!is3D;
    show3D.disabled=!hasSurvey;show3D.title=atSite?'Orbit the lidar survey':'3D survey covers the original house site';
    show3D.setAttribute('aria-pressed',String(is3D));document.getElementById('view-plan').setAttribute('aria-pressed',String(!is3D));
    reliefCanvas.hidden=!is3D;canvas.hidden=is3D;
    document.getElementById('map').style.visibility=is3D?'hidden':'visible';
    document.getElementById('relief-tools').hidden=!is3D;document.getElementById('orbit-tip').hidden=!is3D;
    document.getElementById('survey-layers').hidden=!hasSurvey;document.getElementById('survey-error').hidden=!(atSite&&surveyFailed);
    if(hasSurvey)survey.lighting(state);
    if(state.privacy)privacyStudy?.sync();
    const reading=hasSurvey?survey.sample(state.probe,state.sun):null;
    document.getElementById('pin-height').textContent=reading?'Ground '+Math.round(reading.elevation)+' m · Surface +'+reading.above.toFixed(1)+' m':'';
    if(is3D){
      document.getElementById('aerial').disabled=false;document.getElementById('aerial').checked=state.aerial;
      document.getElementById('map-error').hidden=true;
      document.getElementById('pin-light').textContent=reading?.light||'Pin outside study';
      relief.draw();return;
    }
    document.querySelector('.compass svg').style.transform='';
    document.querySelector('.compass').setAttribute('aria-label','North is up');
    const {x:w,y:h}=sizes();if(!w||!h)return;
    const ratio=Math.min(2,devicePixelRatio||1);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=mask.width=Math.round(w*ratio);canvas.height=mask.height=Math.round(h*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);shade.setTransform(ratio,0,0,ratio,0,0);
    const z=map.getZoom(),mpp=156543.033928*Math.cos(state.center[0]*Math.PI/180)/2**z,ts=256*2**(z-14);
    updateTiles(currentOrigin(),ts,mpp,{x:w,y:h});
    const g=map.project(state.center,13),terrain=SunfieldTerrain;
    const covered=g.x>terrain.left+78&&g.x<terrain.left+terrain.width-78&&g.y>terrain.top+78&&g.y<terrain.top+terrain.width-78;
    const input=document.getElementById('aerial');input.disabled=!covered;input.checked=state.aerial&&covered;
    const photo=state.aerial&&aerial.complete&&aerial.naturalWidth&&covered;
    drawBase(ts,w,h,mpp,photo);drawTerrain(photo,g,covered);
    const house=houseShape(mpp),point=screen(state.probe);
    const result=drawBuildings(ts,w,h,mpp,ratio,house,point,photo);
    if(atSite)EstatePlan.paintPlan(ctx,p=>screen(survey.toLatLng(...EstatePlan.world(p))),mpp,w,h,state.labels);
    labels(ts,w,h,photo);
    if(state.sun.elevation<=0){ctx.fillStyle='#24345177';ctx.fillRect(0,0,w,h);}
    annotations(screen(state.center),500/mpp,house,point,mpp,w,h,photo);
    const pg=map.project(state.probe,13),inRadius=map.distance(state.center,state.probe)<=500;
    const groundShade=!reading&&covered&&inRadius&&terrain.blocked(pg.x-terrain.left,pg.y-terrain.top,state.sun);
    const relevant=active.filter(tile=>point.x>=tile.x-500/mpp&&point.x<=tile.x+ts+500/mpp&&point.y>=tile.y-500/mpp&&point.y<=tile.y+ts+500/mpp);
    const status=state.sun.elevation<=0?'Sun below horizon':!result.onScreen?'Pin off screen':result.inside?'Building footprint':groundShade?'Terrain shadow':result.blocked?'Building shadow':relevant.some(t=>t.rec.state==='error')?'Map data incomplete':relevant.some(t=>t.rec.state==='loading')?'Loading map…':'Direct sun';
    document.getElementById('pin-light').textContent=reading&&result.onScreen?reading.light:status;
    const error=document.getElementById('map-error');error.hidden=!active.some(t=>t.rec.state==='error');
    if(!error.hidden)error.querySelector('span').textContent='Some map tiles are unavailable.';
    const scale=document.getElementById('scale'),length=[1,2,5,10,20,50,100,200,500].filter(n=>n/mpp<90).pop()||1;
    scale.textContent=length+' m';scale.style.width=length/mpp+'px';
    document.getElementById('zoom-in').disabled=z>=21;document.getElementById('zoom-out').disabled=z<=14;
  }
  map.on('move zoom resize',schedule);
  map.on('click',e=>hooks.click([e.latlng.lat,e.latlng.wrap().lng]));
  document.getElementById('retry').onclick=()=>{for(const [key,r] of cache)if(r.state==='error')cache.delete(key);schedule();};
  new ResizeObserver(()=>{map.invalidateSize();schedule();}).observe(document.getElementById('map'));
  fit();loadSurvey();
  function zoomBy(direction){
    if(reliefCanvas.hidden)map.setZoom(map.getZoom()+direction,{animate:false});
    else relief.zoomBy(direction>0?1.5:1/1.5);
  }
  function focusHouse(both=false,referenceView=false){
    if(both||reliefCanvas.hidden)map.setView(state.house,20,{animate:false});
    if(both||!reliefCanvas.hidden)relief.focusHouse(referenceView);
  }
  function focusEstate(view='estate'){
    const h=map.getSize().y;
    const fieldBounds=[...EstatePlan.septic,...EstatePlan.goats,...EstatePlan.footprint(EstatePlan.stable),[24,-20],[24,66]];
    const localBounds=view==='paddock'?EstatePlan.horses:fieldBounds;
    const corners=view==='estate'?EstateSurvey.boundary:localBounds.map(p=>survey.toLatLng(...EstatePlan.world(p)));
    map.fitBounds(L.latLngBounds(corners),{
      paddingTopLeft:[26,Math.min(145,h*.20)],paddingBottomRight:[26,Math.min(185,h*.25)],maxZoom:19,animate:false
    });
    relief.focusEstate(view);schedule();
  }
  document.getElementById('estate-focus').onclick=()=>focusEstate();
  document.getElementById('fields-focus').onclick=()=>focusEstate('fields');
  document.getElementById('paddock-focus').onclick=()=>focusEstate('paddock');
  return {map,schedule,fit,zoomBy,focusHouse,focusEstate,moveMarker:()=>{marker.setLatLng(state.house);schedule();}};
}
