// Orthographic height-field renderer. Each screen column walks a ray from the near
// edge to the far edge. The running skyline hides surfaces behind hills and trees.
function createReliefView(canvas,state,onPick,inPlacementMode,onPose){
  const survey=SunfieldSurvey,ctx=canvas.getContext('2d'),rad=Math.PI/180;
  let yaw=-23,tilt=34,zoom=1,exaggeration=1,focus={x:0,y:0},projection=null;
  const houseBit=1<<22,house=createHouseControls(canvas,state,inPlacementMode,onPose);
  let meshDepth,buffer,picks,activePointer=null,start=null,dragging=false,request=0;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  function schedule(){if(!canvas.hidden&&!request)request=requestAnimationFrame(()=>{request=0;draw();});}
  function fit(){focus={x:0,y:0};zoom=1;schedule();}
  function zoomBy(factor){zoom=clamp(zoom*factor,.65,160);schedule();}
  function focusHouse(referenceView=false){
    focus=survey.toLocal(state.house);zoom=30;
    if(referenceView){
      yaw=19.5;tilt=74;exaggeration=1;
      document.getElementById('height-scale').value='1';
      const w=canvas.parentElement.clientWidth||640,h=canvas.parentElement.clientHeight||600;
      const base=Math.min(w*.91/1000,h*.63/(Math.sin(tilt*rad)*1000+100));
      zoom=clamp(Math.min(w/124,h/136)/base,.65,160);
    }
    schedule();
  }
  function focusEstate(view='estate'){
    const detail=view==='fields',paddock=view==='paddock';
    const w=canvas.parentElement.clientWidth||640,h=canvas.parentElement.clientHeight||600;
    tilt=detail?48:64;
    const [ux,uy]=EstatePlan.world([1,0]);
    yaw=Math.atan2(uy,ux)/rad-(detail?16:0);
    const up=Math.sin(tilt*rad),baseScale=Math.min(w*.91/1000,h*.63/(up*1000+100));
    const usableHeight=h-Math.min(200,h*.25)-Math.min(135,h*.20);
    const span=detail?[102,120]:paddock?[83,225]:[216,480];
    const fitScale=Math.min((w-48)/span[0],usableHeight/(span[1]*up));
    zoom=clamp(fitScale/baseScale,.65,160);
    const [x,y]=EstatePlan.world(detail?[-18,14]:paddock?[-27,139]:[37,17]);focus={x,y};schedule();
  }
  function pointAt(e){
    if(!projection)return null;
    const bounds=canvas.getBoundingClientRect();
    const pixel=pickPixel(e.clientX-bounds.left,e.clientY-bounds.top);
    if(pixel<0)return null;
    const value=pixel&~houseBit;
    return {x:(value%survey.n+.5)*survey.step-survey.half,y:(Math.floor(value/survey.n)+.5)*survey.step-survey.half};
  }
  function pickPixel(x,y){
    const col=Math.floor(x*canvas.width/canvas.clientWidth),row=Math.floor(y*canvas.height/canvas.clientHeight);
    if(!picks||col<0||row<0||col>=canvas.width||row>=canvas.height)return -1;
    return picks[row*canvas.width+col];
  }
  function hitHouse(p){
    const value=pickPixel(p.x,p.y);
    return value>=0&&(value&houseBit)!==0;
  }
  let shadowKey='',faceShadows=new WeakMap();
  function draw(){
    if(canvas.hidden||!survey.ready()||!state.sun)return;
    survey.lighting(state);
    const cssW=canvas.clientWidth,cssH=canvas.clientHeight;if(!cssW||!cssH)return;
    const cap=house.editing()?820:1250;
    const density=Math.min(1.5,devicePixelRatio||1,cap/cssW,Math.min(cap,1100)/cssH);
    const w=Math.round(cssW*density),h=Math.round(cssH*density);
    if(!buffer||w!==canvas.width||h!==canvas.height){
      canvas.width=w;canvas.height=h;buffer=ctx.createImageData(w,h);picks=new Int32Array(w*h);meshDepth=new Float32Array(w*h);
    }
    const pixels=buffer.data;pixels.fill(0);picks.fill(-1);meshDepth.fill(-Infinity);
    const {ground,top,display,houseMask,color,sx,sy,sz,housePoint,base}=survey.model();
    const co=Math.cos(yaw*rad),si=Math.sin(yaw*rad),up=Math.sin(tilt*rad),lift=Math.cos(tilt*rad);
    const scale=Math.min(w*.91/1000,h*.63/(up*1000+100))*zoom;
    const centerY=(h-Math.min(192*density,h*.25))*.53+24*density;
    const reference=ground[survey.index(focus.x,focus.y)];
    const proj=(x,y,z)=>{
      const dx=x-focus.x,dy=y-focus.y;
      return {x:w/2+(co*dx+si*dy)*scale,y:centerY-((si*dx-co*dy)*up+(z-reference)*lift*exaggeration)*scale};
    };
    projection={scale,density,co,si,up};
    const screenFocus=co*focus.x+si*focus.y,depthFocus=si*focus.x-co*focus.y;
    const delta=clamp(.68/(scale*up),.12,1.6);
    const night=state.sun.elevation<=0,photo=state.aerial;
    const texture=photo?SunfieldOrtho.sampler(scale):null;
    const texel=[0,0,0],surface={i:0,kind:0,z:0,nx:0,ny:0};
    for(let u=0;u<w;u++){
      const across=(u+.5-w/2)/scale+screenFocus;
      if(Math.abs(across)>=500)continue;
      const edge=Math.sqrt(250000-across*across);
      // Only the depth interval that can project into the canvas can contribute.
      const low=Math.max(-edge,depthFocus+((centerY-h)/scale-90*lift*exaggeration)/up);
      const high=Math.min(edge,depthFocus+(centerY/scale+90*lift*exaggeration)/up);
      if(low>high)continue;
      let skyline=h;
      if(low===-edge){
        const nearX=co*across+si*low,nearY=si*across-co*low;
        const i=survey.index(nearX,nearY),z=ground[i];
        const surfaceY=Math.floor(centerY-((low-depthFocus)*up+(z-reference)*lift*exaggeration)*scale);
        const baseY=Math.min(h,Math.ceil(centerY-((low-depthFocus)*up+(80-reference)*lift*exaggeration)*scale));
        const edgeTone=.86+.16*(nearX*sx+nearY*sy)/500;
        for(let v=Math.max(0,surfaceY);v<baseY;v++){
          const depth=(v-surfaceY)/Math.max(1,baseY-surfaceY);
          const k=(v*w+u)*4,band=depth<.08?.81:depth<.63?1:.90;
          pixels[k]=153*edgeTone*band;pixels[k+1]=145*edgeTone*band;pixels[k+2]=119*edgeTone*band;pixels[k+3]=255;
        }
        skyline=clamp(surfaceY,0,h);
      }
      for(let d=low+.001;d<=high&&skyline>0;d+=delta){
        const x=co*across+si*d,y=si*across-co*d;
        const {i,nx,ny}=display.sample(x,y,surface);
        const z=houseMask[i]?ground[i]:surface.z,k=houseMask[i]?0:surface.kind;
        const syPixel=Math.max(0,Math.floor(centerY-((d-depthFocus)*up+(z-reference)*lift*exaggeration)*scale));
        if(syPixel>=skyline)continue;
        const rise=z-ground[i];let r,g,b;
        if(k===3){r=247;g=178;b=83;}
        else if(texture&&texture(x,y,texel)){
          r=texel[0]*1.07+8;g=texel[1]*1.07+8;b=texel[2]*1.07+8;
        }else if(photo){
          r=color[4*i]*1.11+12;g=color[4*i+1]*1.11+12;b=color[4*i+2]*1.11+12;
        }else if(k===2){r=190;g=167;b=136;}
        else if(k===1){r=85+rise*.4;g=124+rise*.42;b=87+rise*.24;}
        else{
          const level=clamp((z-85)/38,0,1);
          const contour=Math.min(z%5,5-z%5)<Math.min(.24,Math.hypot(nx,ny)*.85);
          const ink=contour?.82:1;
          r=(155+65*level)*ink;g=(181+39*level)*ink;b=(152+36*level)*ink;
        }
        if(k===0){
          texel[0]=r;texel[1]=g;texel[2]=b;
          if(EstatePlan.groundColor(x,y,texel))[r,g,b]=texel;
        }
        if(k===1&&rise>=2&&EstatePlan.insideSeptic(x,y)){
          r=.50*r+104;g=.64*g+50;b=.64*b+14;
        }
        const diffuse=(sz-nx*sx-ny*sy)/Math.sqrt(1+nx*nx+ny*ny);
        const shade=state.shadows&&!night?survey.shadeAt(x,y):0;
        const light=night?.42:(.80+.34*Math.max(0,diffuse))*(1-.37*shade);
        const end=skyline;skyline=syPixel;
        for(let v=syPixel;v<end;v++){
          const p=v*w+u,off=p*4;
          pixels[off]=r*light;pixels[off+1]=g*light;pixels[off+2]=b*light;pixels[off+3]=255;picks[p]=i;meshDepth[p]=-d*lift+(z-reference)*exaggeration*up;
        }
      }
    }
    const pose=BlueprintHouse.pose(housePoint,state.heading,base);
    const worldProject=([x,y,z])=>{
      const p=proj(x,y,z);
      return [p.x,p.y,-(si*x-co*y)*lift+(z-reference)*exaggeration*up];
    };
    const meshProject=vertex=>worldProject(pose.world(vertex));
    EstateMesh.paint(buffer,meshDepth,w,h,worldProject,scale,exaggeration,{night,light:[sx,sy,sz],picks});
    const sun=pose.dir([sx,sy,sz]),shadowState=[...state.house,state.heading,sx,sy,sz,state.trees,state.buildings,BlueprintHouse.revision].join(',');
    if(shadowKey!==shadowState){shadowKey=shadowState;faceShadows=new WeakMap();}
    let kernel;
    function sunlight(face){
      if(!faceShadows.has(face)){
        if(!kernel){
          const m=survey.model();
          kernel=createDaylightKernel({home:housePoint,heading:state.heading,base,sun:state.sun,
            day:1+(Date.parse(state.date)-Date.parse(state.date.slice(0,4)+'-01-01'))/86400000,
            trees:state.trees,buildings:state.buildings,survey:{...m,mask:houseMask,n:survey.n,half:survey.half,step:survey.step}},BlueprintHouse);
        }
        faceShadows.set(face,surfaceSunlight(face,p=>kernel.transmission(BlueprintHouse.advance(p,sun,.001),sun)));
      }
      return faceShadows.get(face);
    }
    paintHouseMesh(buffer,meshDepth,w,h,meshProject,{night,light:sun,sunlight:state.shadows&&!night?sunlight:null,picks,pick:survey.index(housePoint.x,housePoint.y)|houseBit});
    ctx.putImageData(buffer,0,0);
    ctx.save();ctx.scale(density,density);
    const scaled=(x,y,z)=>{const p=proj(x,y,z);return {x:p.x/density,y:p.y/density};};
    const estatePoint=(p,rise=0)=>{
      const [x,y]=EstatePlan.world(p);
      return scaled(x,y,ground[survey.index(x,y)]+rise+.15);
    };
    EstatePlan.drawBoundary(ctx,estatePoint,scale/density);
    EstatePlan.drawLabels(ctx,estatePoint,scale/density,cssW,cssH,state.labels);
    const hp=scaled(housePoint.x,housePoint.y,base+8);
    const probe=survey.toLocal(state.probe);
    if(!state.privacy&&Math.hypot(probe.x,probe.y)<=500){
      const pi=survey.index(probe.x,probe.y),p=scaled(probe.x,probe.y,top[pi]);
      if(state.direction&&!night){
        const az=state.sun.azimuth*rad,dist=clamp(75*density/scale,10,115);
        const end=scaled(probe.x+dist*Math.sin(az),probe.y-dist*Math.cos(az),top[pi]+dist*Math.tan(Math.min(70,state.sun.elevation)*rad));
        ctx.strokeStyle='#f6c064';ctx.setLineDash([5,3]);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(end.x,end.y);ctx.stroke();ctx.setLineDash([]);
        ctx.fillStyle='#efb458';ctx.beginPath();ctx.arc(end.x,end.y,5,0,2*Math.PI);ctx.fill();
      }
      ctx.fillStyle='#253e32';ctx.strokeStyle='white';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,4.5,0,2*Math.PI);ctx.fill();ctx.stroke();
    }
    if(state.privacy)privacyStudy?.overlay(ctx,scaled);
    house.paint(ctx,{co,si,up,lift,exaggeration,pxm:scale/density},hp,housePoint,base,hitHouse);
    ctx.restore();
    const compass=document.querySelector('.compass svg');compass.style.transform='rotate('+Math.atan2(-si,co*up)/rad+'deg)';
    document.querySelector('.compass').setAttribute('aria-label','View bearing '+Math.round((yaw+360)%360)+' degrees');
    const scaleBar=document.getElementById('scale'),mpp=density/scale;
    const meters=[1,2,5,10,20,50,100,200,500].filter(n=>n/mpp<=90).pop()||1;
    scaleBar.style.width=meters/mpp+'px';scaleBar.textContent=meters+' m';
    document.getElementById('zoom-in').disabled=zoom>=160;document.getElementById('zoom-out').disabled=zoom<=.65;
    document.getElementById('tilt').value=Math.round(tilt);
    document.getElementById('tilt-read').textContent=Math.round(tilt)+'°';
  }
  let dragMode='pan';
  const panButton=document.getElementById('camera-pan'),orbitButton=document.getElementById('camera-orbit');
  function setDragMode(mode){
    cancelDrag();
    dragMode=mode;
    panButton.setAttribute('aria-pressed',String(mode==='pan'));
    orbitButton.setAttribute('aria-pressed',String(mode==='orbit'));
    document.getElementById('orbit-tip').textContent=mode==='pan'?'Drag to pan the view':'Drag terrain to orbit · Shift-drag to pan';
  }
  panButton.onclick=()=>setDragMode('pan');
  orbitButton.onclick=()=>setDragMode('orbit');

  function panFrom(origin,dx,dy){
    if(!projection)return;
    const {co,si,scale,density,up}=projection,k=density/scale;
    const x=origin.x-dx*k*co+dy*k*si/up,y=origin.y-dx*k*si-dy*k*co/up;
    const bound=Math.min(1,490/(Math.hypot(x,y)||1));
    focus={x:x*bound,y:y*bound};
  }
  function pointerDown(e){
    if(activePointer!==null||e.button!==0)return;
    const element=e.currentTarget;
    activePointer=e.pointerId;
    const pan=dragMode==='pan'||e.shiftKey;
    const editing=(!pan||element!==canvas)&&house.begin(e);
    start={x:e.clientX,y:e.clientY,yaw,tilt,focus:{...focus},pan,element,editing};dragging=false;
    element.setPointerCapture(e.pointerId);element.focus({preventScroll:true});e.preventDefault();
  }
  function pointerMove(e){
    if(activePointer!==e.pointerId||!start){
      if(e.pointerType==='mouse'&&e.currentTarget===canvas)canvas.style.cursor=dragMode==='orbit'&&house.target(e)?'move':'';
      return;
    }
    if(start.editing){house.drag(e);return;}
    const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.hypot(dx,dy)>4)dragging=true;
    if(!dragging)return;
    if(start.pan)panFrom(start.focus,dx,dy);
    else{yaw=start.yaw-dx*.42;tilt=clamp(start.tilt+dy*.22,12,85);}
    schedule();
  }
  function finish(e,cancel){
    if(!start||(e&&activePointer!==e.pointerId))return;
    const {element,editing}=start,id=activePointer;
    if(editing){
      if(!cancel)house.drag(e);
      const moved=house.editing();
      house.end(cancel);
      if(!cancel&&!moved&&element===canvas){const p=pointAt(e);if(p)onPick(survey.toLatLng(p.x,p.y));}
    }else if(!cancel&&!dragging){
      const p=pointAt(e);if(p)onPick(survey.toLatLng(p.x,p.y));
    }
    activePointer=null;start=null;dragging=false;canvas.style.cursor='';
    if(element.hasPointerCapture(id))element.releasePointerCapture(id);
  }
  function cancelDrag(){finish(null,true);}
  for(const element of [canvas,...house.handles]){
    element.addEventListener('pointerdown',pointerDown);
    element.addEventListener('pointermove',pointerMove);
    element.addEventListener('pointerup',e=>finish(e,false));
    element.addEventListener('pointercancel',e=>finish(e,true));
    element.addEventListener('lostpointercapture',e=>finish(e,true));
    element.addEventListener('keydown',e=>{if(e.key==='Escape'&&start){e.preventDefault();cancelDrag();}});
  }
  window.addEventListener('blur',cancelDrag);
  canvas.addEventListener('dblclick',e=>{const p=pointAt(e);if(p&&!inPlacementMode()){focus=p;zoomBy(1.8);}});
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(-clamp(e.deltaY,-120,120)*.0025));},{passive:false});
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(e.key))return;
    e.preventDefault();
    if(e.key.startsWith('Arrow')){
      if(dragMode==='pan'||e.shiftKey){
        const dx=48*((e.key==='ArrowLeft')-(e.key==='ArrowRight'));
        const dy=48*((e.key==='ArrowUp')-(e.key==='ArrowDown'));
        panFrom(focus,dx,dy);
      }else{
        if(e.key==='ArrowLeft')yaw-=10;
        if(e.key==='ArrowRight')yaw+=10;
        if(e.key==='ArrowUp')tilt=clamp(tilt+5,12,85);
        if(e.key==='ArrowDown')tilt=clamp(tilt-5,12,85);
      }
    }
    if(e.key==='+'||e.key==='=')zoomBy(1.3);if(e.key==='-')zoomBy(1/1.3);if(e.key==='Home')fit();
    schedule();
  });
  document.getElementById('tilt').oninput=e=>{tilt=Number(e.target.value);schedule();};
  document.getElementById('height-scale').onchange=e=>{exaggeration=Number(e.target.value);schedule();};
  new ResizeObserver(schedule).observe(canvas);
  return {draw,schedule,zoomBy,fit,focusHouse,focusEstate,cancelDrag};
}
