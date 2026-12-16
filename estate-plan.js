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
  const septic=rectangle(-51,-36,30,30);
  const goats=[[-46,-4],[-29,-4],[-28,9],[-27,20],[-23,29],[-22,35],[-46,35]];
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
  const buildings=[barn,stable];
  const gates=[
    {area:goats,edge:0,offset:10,width:3.2},
    {area:goats,edge:5,offset:8.5,width:3.2},
    {area:horses,edge:0,offset:23.5,width:3.6},
    {area:horses,edge:1,offset:15,width:4}
  ];
  const runs=[];
  for(const area of [goats,horses])area.forEach((a,i)=>{
    const b=area[(i+1)%area.length],dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
    const at=t=>[a[0]+dx*t/d,a[1]+dy*t/d],gate=gates.find(g=>g.area===area&&g.edge===i);
    const split=gate?[0,gate.offset-gate.width/2,gate.offset+gate.width/2,d]:[0,d];
    for(let k=1;k<split.length;k++)runs.push({a:at(split[k-1]),b:at(split[k]),gate:k===2,h:area===goats?1.35:1.50});
  });
  const features=[
    {name:'Proposed septic field · 30 × 30 m',p:[-36,-21],color:'#164f50',priority:0},
    {name:'Horse paddock',p:[-27,130],color:'#474735',priority:1},
    {name:'Goat field',p:[-38,8],color:'#414c36',priority:2},
    {name:'Goat barn',p:[barn.u,barn.v],color:'#633e36',height:barn.ridge,priority:3},
    {name:'Horse stable',p:[stable.u,stable.v],color:'#594631',height:stable.ridge,priority:3},
    {name:'Driveway',p:[laneU,177],color:'#4e483b',priority:4},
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
    for(const [ring,color] of [[horses,'rgba(137,157,94,.55)'],[goats,'rgba(162,167,103,.60)'],[septic,'rgba(67,181,176,.53)']]){
      path(ctx,ring);ctx.fillStyle=mask?'white':color;ctx.fill();
    }
    if(!mask){
      path(ctx,pond);ctx.fillStyle='rgba(67,143,154,.34)';ctx.fill();
      ctx.strokeStyle='#83c0c2';ctx.lineWidth=Math.max(.35,mpp*.9);ctx.stroke();
      path(ctx,septic);ctx.strokeStyle='#b1f0dd';ctx.lineWidth=Math.max(.37,mpp);ctx.setLineDash([2,.9]);ctx.stroke();ctx.setLineDash([]);
    }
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
    atlas();const roofs=[],corner=b=>Math.max(...footprint(b).map(p=>ground[survey.index(...world(p))]));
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
      if(f.priority>=3&&pxm<2.3)continue;
      const anchor=project(f.p,f.height||0),x=anchor.x,y=anchor.y-(f.height?14:0);
      const width=ctx.measureText(f.name).width+12;
      const box={l:x-width/2,r:x+width/2,t:y-9,b:y+9};
      if(box.l<2||box.r>w-2||box.t<2||box.b>h-2||occupied.some(q=>q.r>box.l-2&&q.l<box.r+2&&q.b>box.t-2&&q.t<box.b+2))continue;
      occupied.push(box);ctx.fillStyle=f.color;ctx.beginPath();ctx.roundRect(box.l,box.t,width,18,4);ctx.fill();
      ctx.fillStyle='#fff9e9';ctx.fillText(f.name,x,y+.3);
    }ctx.restore();
  }
  function paintPlan(ctx,project,mpp,w,h,showLabels){
    const o=project([0,0]),u=project([100,0]),v=project([0,100]);
    ctx.save();ctx.transform((u.x-o.x)/100,(u.y-o.y)/100,(v.x-o.x)/100,(v.y-o.y)/100,o.x,o.y);
    drawGround(ctx,false,mpp);
    for(const run of runs){
      path(ctx,[run.a,run.b],false);ctx.strokeStyle='#5a6351';ctx.lineWidth=Math.max(.45,2.2*mpp);ctx.stroke();
      ctx.strokeStyle=run.gate?'#a7c985':'#fffdf1';ctx.lineWidth=Math.max(.22,1.2*mpp);ctx.stroke();
    }
    for(const b of buildings){
      path(ctx,footprint(b));ctx.fillStyle=b===barn?'#934f40':'#856c4c';ctx.fill();
      ctx.lineWidth=Math.max(.18,.8*mpp);ctx.strokeStyle='#453d33';ctx.stroke();
      path(ctx,[[b.u,b.v-b.l/2],[b.u,b.v+b.l/2]],false);ctx.stroke();
    }
    ctx.restore();drawLabels(ctx,project,1/mpp,w,h,showLabels);
  }
  return {housePlacement,boundary,pond,septic,goats,horses,buildings,barn,stable,runs,world,plot,center,entry,rearLane,apron,
    groundColor,prepare,drawBoundary,drawLabels,paintPlan,footprint};
})();