// Site-fixed metres. U runs across the frontage; V follows the shared boundary toward Aberdeen Road.
const EstatePlan=(()=>{
  const survey=SunfieldSurvey;
  const local=ll=>{const p=survey.toLocal(ll);return [p.x,p.y];};
  const parcel=EstateSurvey.boundary.map(local);
  const edge=[parcel[4][0]-parcel[5][0],parcel[4][1]-parcel[5][1]],length=Math.hypot(...edge);
  const vx=edge[0]/length,vy=edge[1]/length;
  const world=([u,v])=>[vy*u+vx*v,-vx*u+vy*v];
  const plot=([x,y])=>[vy*x-vx*y,vx*x+vy*y];
  const boundary=parcel.map(plot),pond=EstateSurvey.pond.map(ll=>plot(local(ll)));
  const rectangle=(u,v,w,h)=>[[u,v],[u+w,v],[u+w,v+h],[u,v+h]];
  const septic=rectangle(-53,-41,30,30);
  const septicFence=rectangle(-53.8,-41.8,31.6,31.6),sharedV=septicFence[2][1];
  const goats=[[-46,sharedV],[-29,sharedV],[-28,9],[-27,20],[-23,29],[-22,38],[-46,38]];
  const horses=[[-54,38],[2.4,38],[2.4,247],[-59,250],[-56,145]];
  // Registered against the clearing in the owner's 74-degree aerial view.
  const housePlacement={point:[45.504540,-74.684608],heading:189};
  const design=BlueprintHouse.pose(survey.toLocal(housePlacement.point),housePlacement.heading);
  const fromHouse=p=>plot(design.world(p));
  const center=fromHouse([0,19.4]),radius=7.8,driveWidth=4.2;
  // Project the drive to the surveyed road centreline beyond the parcel frontage.
  const roadA=plot([-72,260]),roadB=plot([-775,1]),laneU=7.6;
  const roadEnd=roadA[1]+(roadB[1]-roadA[1])*(laneU-roadA[0])/(roadB[0]-roadA[0]);
  const entry=[[laneU,roadEnd],[laneU,40],[laneU,32],[center[0]+5.4,center[1]+6]];
  const rearLane=[[6.0,16.0],[8,13],[8.8,10],[10.5,8.8],[14.8,8.5],[16.8,6],[16.8,-6],
    [13,-12],[7,-16]].map(fromHouse).concat([[-14,-13],[-15,-29],[-16,-40],[-29.6,-52.4]]);
  const apron=rectangle(5.5,12,5.1,8.7).map(fromHouse);
  const barn={name:'Goat barn',u:-40,v:22,w:6,l:8,eave:2.65,ridge:4.2};
  const stable={name:'Horse stable',u:-5.5,v:53,w:8,l:14,eave:3.05,ridge:4.6};
  const shade=HorsePaddock.fixtures.find(f=>f.kind==='shelter');
  const shelter={name:'Run-in shelter',u:shade.p[0],v:shade.p[1],w:shade.w,l:shade.l,eave:2.55,ridge:3.25};
  const buildings=[barn,stable,shelter];
  // Shared boundaries have one fence and one gate. The goat end walls are supplied
  // by the septic enclosure and the horse paddock; the dry lot shares the drive-side rail.
  const runs=[];
  const grazingGate={center:-37,width:3.2};
  function rail(a,b,h,style='picket',gate=null){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
    if(!gate){runs.push({a,b,h,style});return;}
    const mid=gate.at??len/2,side=gate.width/2;
    const at=t=>[a[0]+dx*t/len,a[1]+dy*t/len],start=at(mid-side),end=at(mid+side);
    runs.push({a,b:start,h,style},{a:start,b:end,h,style,gate:true,grazing:!!gate.grazing,trackAccess:!!gate.trackAccess},{a:end,b,h,style});
  }
  const edges=(points,fn)=>points.forEach((a,i)=>fn(a,points[(i+1)%points.length],i));
  edges(septicFence,(a,b,i)=>rail(a,b,1.35,'picket',i===2?{at:a[0]-grazingGate.center,width:grazingGate.width,grazing:true}:null));
  edges(goats,(a,b,i)=>{if(i!==0&&i!==5)rail(a,b,1.35);});
  edges(horses,(a,b,i)=>rail(a,b,1.5,'picket',i===0?{at:23.5,width:3.6,trackAccess:true}:i===1?{at:15,width:4}:null));
  edges(HorsePaddock.dryLot,(a,b,i)=>{if(i!==1)rail(a,b,1.4,'timber',i===4?{width:3.6,trackAccess:true}:null);});
  const sections=HorsePaddock.sections;
  sections.forEach(([v,l,r],i)=>{
    if(HorsePaddock.divides.includes(i))rail([l,v],[r,v],1.35,'timber');
    if(i+1===sections.length)return;
    const [next,left,right]=sections[i+1];
    rail([l,v],[left,next],1.35,'timber',[2,7,10,13].includes(i)?{width:3.6,trackAccess:true}:null);
    rail([r,v],[right,next],1.35,'timber');
  });
  const approaches=runs.filter(run=>run.trackAccess).map(({a,b})=>{
    const mid=a.map((n,k)=>(n+b[k])/2);
    const distance=p=>Math.hypot(p[0]-mid[0],p[1]-mid[1]);
    const trackPoint=HorsePaddock.track.reduce((best,p)=>distance(p)<distance(best)?p:best);
    return [mid,trackPoint];
  });
  const openLeaf=run=>[run.a[0],run.a[1]+grazingGate.width];
  let gateOpen=false;
  const canopyPath=new Path2D();
  function captureCanopy(offset,roof){
    const corners=septic.map(world),xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]),step=survey.step;
    for(let y=Math.floor(Math.min(...ys)/step)*step;y<=Math.max(...ys);y+=step){
      for(let x=Math.floor(Math.min(...xs)/step)*step;x<=Math.max(...xs);x+=step){
        const i=survey.index(x+step/2,y+step/2);
        if(roof[i]||offset[i]<8)continue;
        const cell=rectangle(x,y,step,step).map(plot);
        canopyPath.moveTo(...cell[0]);cell.slice(1).forEach(p=>canopyPath.lineTo(...p));canopyPath.closePath();
      }
    }
  }
  const features=[
    {name:'Proposed septic field · 30 × 30 m',p:[-38,-26],color:'#164f50',priority:0},
    ...HorsePaddock.plots.map(p=>({name:p.name,p:p.label,color:'#435436',priority:1})),
    {name:'Dry lot',p:[-5,66],color:'#705338',priority:2},
    {name:'Loop track',p:[-3.5,151],color:'#6c563a',priority:3},
    {name:'Grazing gate',p:[grazingGate.center,sharedV],leftOf:true,color:'#386457',priority:3},
    {name:'Goat field',p:[-38,8],color:'#414c36',priority:2},
    {name:'Goat barn',p:[barn.u,barn.v],color:'#633e36',height:barn.ridge,priority:3},
    {name:'Run-in shelter',p:shade.p,color:'#5c5643',height:shelter.ridge,priority:4},
    {name:'Horse stable',p:[stable.u,stable.v],color:'#594631',height:stable.ridge,priority:3},
    {name:'Driveway',p:[laneU,177],color:'#4e483b',priority:4},
    ...HorsePaddock.fixtures.filter(f=>f.kind!=='shelter').map(f=>({
      name:{feeder:'Hay feeder',trough:'Water trough',logs:'Ground logs',stumps:'Step stumps',wallow:'Dust wallow'}[f.kind],
      p:f.p,color:'#6b5a44',priority:5,minScale:6
    })),
    {name:'Pond',p:pond.reduce((sum,pt)=>sum.map((v,i)=>v+pt[i]/pond.length),[0,0]),color:'#2e555a',priority:5}
  ];
  const bounds={left:-70,top:-216,right:146,bottom:276},resolution=4;
  let texture,works;
  function path(ctx,points,close=true){
    ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);if(close)ctx.closePath();
  }
  function lane(ctx,points){
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(let i=1;i<points.length-1;i++){
      const p=points[i],q=points[i+1];ctx.quadraticCurveTo(...p,(p[0]+q[0])/2,(p[1]+q[1])/2);
    }ctx.lineTo(...points.at(-1));
  }
  function drawGround(ctx,mask=false,mpp=.25){
    ctx.lineCap='round';ctx.lineJoin='round';
    if(mask){
      ctx.fillStyle='white';ctx.strokeStyle='white';
      path(ctx,HorsePaddock.track);ctx.lineWidth=3.9;ctx.stroke();
      for(const ring of [HorsePaddock.dryLot,...buildings.map(footprint)]){
        path(ctx,ring);ctx.fill();
      }
    }else{
      for(const [ring,color] of [[horses,'rgba(137,157,94,.36)'],[goats,'rgba(162,167,103,.60)'],[septic,'rgba(67,181,176,.53)']]){
        path(ctx,ring);ctx.fillStyle=color;ctx.fill();
      }
      HorsePaddock.surfaces(ctx,path);
      ctx.save();path(ctx,septic);ctx.clip();ctx.fillStyle='#d79540bd';ctx.fill(canopyPath);ctx.restore();
      path(ctx,pond);ctx.fillStyle='rgba(67,143,154,.34)';ctx.fill();
      ctx.strokeStyle='#83c0c2';ctx.lineWidth=Math.max(.35,mpp*.9);ctx.stroke();
      path(ctx,septic);ctx.strokeStyle='#b1f0dd';ctx.lineWidth=Math.max(.37,mpp);ctx.setLineDash([2,.9]);ctx.stroke();ctx.setLineDash([]);
    }
    ctx.strokeStyle=mask?'white':'#c9af84';ctx.lineWidth=2.75;
    for(const route of approaches){path(ctx,route,false);ctx.stroke();}
    function drives(color,extra){
      ctx.fillStyle=color;ctx.strokeStyle=color;ctx.lineWidth=driveWidth+extra;
      lane(ctx,entry);ctx.stroke();ctx.beginPath();ctx.arc(...center,radius,0,2*Math.PI);ctx.stroke();
      ctx.lineWidth=3.2+extra;lane(ctx,rearLane);ctx.stroke();path(ctx,apron);ctx.fill();
      ctx.lineWidth=3.4+extra;path(ctx,[[laneU,53],[-1.5,53]],false);ctx.stroke();
    }
    if(!mask)drives('#938a76',.55);
    drives(mask?'white':'#d6c9af',0);
    if(!mask){
      path(ctx,boundary);ctx.strokeStyle='#654d26';ctx.lineWidth=Math.max(.8,2.8*mpp);ctx.stroke();
      ctx.strokeStyle='#ffdc86';ctx.lineWidth=Math.max(.4,1.5*mpp);ctx.stroke();
    }
  }
  function atlas(){
    if(texture)return;
    const c=document.createElement('canvas');c.width=(bounds.right-bounds.left)*resolution;c.height=(bounds.bottom-bounds.top)*resolution;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.setTransform(resolution,0,0,resolution,-bounds.left*resolution,-bounds.top*resolution);
    drawGround(ctx,true);works=ctx.getImageData(0,0,c.width,c.height).data;
    ctx.clearRect(bounds.left,bounds.top,c.width/resolution,c.height/resolution);
    drawGround(ctx);texture=ctx.getImageData(0,0,c.width,c.height).data;
  }
  function texel(x,y){
    const u=Math.floor((vy*x-vx*y-bounds.left)*resolution),v=Math.floor((vx*x+vy*y-bounds.top)*resolution);
    const w=(bounds.right-bounds.left)*resolution;
    return u>=0&&u<w&&v>=0&&v<(bounds.bottom-bounds.top)*resolution?4*(v*w+u):-1;
  }
  function groundColor(x,y,rgb){
    const i=texel(x,y);if(i<0||!texture[i+3])return false;
    const alpha=texture[i+3]/255;
    for(let k=0;k<3;k++)rgb[k]+=alpha*(texture[i+k]-rgb[k]);
    return true;
  }
  function footprint(b){return rectangle(b.u-b.w/2,b.v-b.l/2,b.w,b.l);}
  function prepare(ground,offset,roof){
    captureCanopy(offset,roof);atlas();const roofs=[],corner=b=>Math.max(...footprint(b).map(p=>ground[survey.index(...world(p))]));
    for(const b of buildings)b.base=corner(b)+.10;
    const pts=rectangle(bounds.left,bounds.top,bounds.right-bounds.left,bounds.bottom-bounds.top).map(world);
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),step=survey.step;
    for(let y=Math.floor(Math.min(...ys)/step)*step+step/2;y<=Math.max(...ys)+step;y+=step){
      for(let x=Math.floor(Math.min(...xs)/step)*step+step/2;x<=Math.max(...xs)+step;x+=step){
        const i=survey.index(x,y),t=texel(x,y);
        if(t>=0&&works[t+3]>127&&!roof[i])offset[i]=0;
        const [u,v]=plot([x,y]);
        for(const b of buildings){
          const across=Math.abs(u-b.u)/(b.w/2);
          if(across>1||Math.abs(v-b.v)>b.l/2)continue;
          const inward=(1-across)*b.w/2;
          const rise=b===barn?(inward<=.70?.93*inward/.70:.93+(b.ridge-b.eave-.93)*(inward-.70)/(b.w/2-.70)):(b.ridge-b.eave)*(1-across);
          const height=b.base+b.eave+rise+.09-ground[i];
          roof[i]=2;offset[i]=Math.max(1,Math.round(4*height));roofs.push(i);
        }
      }
    }return roofs;
  }
  function drawBoundary(ctx,project,pxm){
    if(pxm>6)return;
    ctx.save();ctx.strokeStyle='#efd185';ctx.lineWidth=1.6;ctx.beginPath();
    for(let i=0;i<boundary.length;i++){
      const a=boundary[i],b=boundary[(i+1)%boundary.length],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/4);
      for(let j=0;j<n;j++){
        const at=project([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n]);
        if(i===0&&j===0)ctx.moveTo(at.x,at.y);else ctx.lineTo(at.x,at.y);
      }
    }
    ctx.closePath();ctx.stroke();ctx.restore();
  }
  function drawLabels(ctx,project,pxm,w,h,show){
    if(!show||pxm<.6)return;
    const occupied=[];ctx.save();ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const f of features){
      if(pxm<(f.minScale??(f.priority>=3?2.3:0)))continue;
      const anchor=project(f.p,f.height||0),width=ctx.measureText(f.name).width+12;
      const x=f.leftOf?anchor.x-width/2-16:anchor.x,y=anchor.y-(f.height?14:0);
      const box={l:x-width/2,r:x+width/2,t:y-9,b:y+9};
      if(box.l<2||box.r>w-2||box.t<2||box.b>h-2||occupied.some(q=>q.r>box.l-2&&q.l<box.r+2&&q.b>box.t-2&&q.t<box.b+2))continue;
      occupied.push(box);
      if(f.leftOf){
        ctx.strokeStyle=f.color;ctx.lineWidth=1.25;ctx.beginPath();
        ctx.moveTo(box.r,y);ctx.lineTo(anchor.x-5,anchor.y);ctx.stroke();
      }
      ctx.fillStyle=f.color;ctx.beginPath();ctx.roundRect(box.l,box.t,width,18,4);ctx.fill();
      ctx.fillStyle='#fff9e9';ctx.fillText(f.name,x,y+.3);
    }ctx.restore();
  }
  function paintPlan(ctx,project,mpp,w,h,showLabels){
    const o=project([0,0]),u=project([100,0]),v=project([0,100]);
    ctx.save();ctx.transform((u.x-o.x)/100,(u.y-o.y)/100,(v.x-o.x)/100,(v.y-o.y)/100,o.x,o.y);
    drawGround(ctx,false,mpp);
    for(const run of runs){
      const end=run.grazing&&gateOpen?openLeaf(run):run.b;
      path(ctx,[run.a,end],false);ctx.strokeStyle=run.style==='timber'?'#514734':'#5a6351';
      ctx.lineWidth=Math.max(.45,2*mpp);ctx.stroke();
      ctx.strokeStyle=run.gate?'#4e9988':run.style==='timber'?'#b09771':'#fffdf1';
      ctx.lineWidth=Math.max(run.gate?.45:.22,1.1*mpp);ctx.stroke();
    }
    for(const b of buildings){
      path(ctx,footprint(b));ctx.fillStyle=b===barn?'#934f40':'#856c4c';ctx.fill();
      ctx.lineWidth=Math.max(.18,.8*mpp);ctx.strokeStyle='#453d33';ctx.stroke();
      path(ctx,[[b.u,b.v-b.l/2],[b.u,b.v+b.l/2]],false);ctx.stroke();
    }
    ctx.restore();drawLabels(ctx,project,1/mpp,w,h,showLabels);
  }
  return {housePlacement,boundary,pond,septic,septicFence,goats,horses,buildings,barn,stable,shelter,runs,world,plot,center,entry,rearLane,apron,approaches,
    openLeaf,get gateOpen(){return gateOpen;},setGateOpen(open){gateOpen=open;},
    insideSeptic(x,y){const [u,v]=plot([x,y]);return u>=septic[0][0]&&u<=septic[2][0]&&v>=septic[0][1]&&v<=septic[2][1];},
    groundColor,prepare,drawBoundary,drawLabels,paintPlan,footprint};
})();