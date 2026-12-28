// Model coordinates are metres, x toward the study bay and y toward the circular drive.
function createBlueprintHouse(plan=HousePlan){
  const ft=.3048, origin=(x,y)=>[(x-21)*ft,(y-20)*ft];
  const levels={BASE:{z:-2.30,h:8*ft}, MAIN:{z:.42,h:10*ft}, UPPER:{z:.42+10*ft+.27,h:9*ft}};
  const materials={wall:[216,204,177],partition:[228,221,202],roof:[58,75,88],trim:[240,232,211],glass:[88,143,152],door:[123,92,64],floor:[187,155,116],deck:[194,179,149],water:[84,169,178],garage:[91,103,106],garageDoor:[63,83,66]};
  const reflectance={wall:.55,partition:.62,roof:.22,trim:.65,door:.35,floor:.32,deck:.36,garage:.3,garageDoor:.21,water:.08};
  const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const m=Math.hypot(...a)||1;return a.map(x=>x/m);};
  function inside(x,y,poly){let inPoly=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inPoly=!inPoly;
  }return inPoly;}
  function pose(center,heading,base=0){
    const a=heading*Math.PI/180,c=-Math.cos(a),s=-Math.sin(a);
    return {world:([x,y,z=0])=>[center.x+c*x-s*y,center.y+s*x+c*y,base+z],
      local:([x,y,z=base])=>[c*(x-center.x)+s*(y-center.y),-s*(x-center.x)+c*(y-center.y),z-base],
      dir:([x,y,z])=>[c*x+s*y,-s*x+c*y,z],out:([x,y,z])=>[c*x-s*y,s*x+c*y,z]};
  }
  const walls={},defaults=[];
  for(const level of ['MAIN','UPPER'])plan[level].walls.forEach((w,i)=>{
    if(!w.external||w.shared)return;
    const key=level+'-'+i,dx=w.b[0]-w.a[0],dy=w.b[1]-w.a[1],span=Math.hypot(dx,dy);
    const room=plan[level].rooms.find(r=>inside((w.a[0]+w.b[0])/2-.13*w.normal[0],(w.a[1]+w.b[1])/2-.13*w.normal[1],r.poly));
    walls[key]={...w,level,span,t:[dx/span,dy/span],label:(level==='MAIN'?'Main':'Upper')+' · '+(room?.name||'Wing')+' · wall '+(i+1)};
    for(const o of w.openings.filter(o=>o.kind==='W')){
      const lower=level==='MAIN',wet=['M06','M07','U07','U17','U18'].includes(o.id);
      const sill=w.height?.32:(wet?3:lower?1:1.6)*ft,head=w.height?w.height-.18:(lower?8.5:7.8)*ft;
      const loc=(o.lo+o.hi)/2;
      const r=plan[level].rooms.find(r=>inside(w.a[0]+dx*loc/span-.16*w.normal[0],w.a[1]+dy*loc/span-.16*w.normal[1],r.poly));
      defaults.push({id:o.id,name:o.id+' · '+(r?.name||room?.name||'Window'),wall:key,offset:loc-span/2,sill,width:o.hi-o.lo,height:head-sill});
    }
  });
  defaults.sort((a,b)=>a.id.localeCompare(b.id));
  const valid=w=>{const f=walls[w?.wall];return !!f&&typeof w.name==='string'&&w.name.trim()&&[w.sill,w.height,w.width,w.offset].every(Number.isFinite)&&w.sill>=0&&w.height>.06&&w.width>.06&&w.sill+w.height<=(f.height||levels[f.level].h)+.0001&&Math.abs(w.offset)+w.width/2<=f.span/2+.0001;};
  let faces=[],tree,windows=[],closed=false,revision=0;
  function tri(a,b,c,material,level,id=''){
    const e=sub(b,a),f=sub(c,a),n=cross(e,f);if(Math.hypot(...n)<1e-7)return;
    const bounds=[0,1,2].map(i=>[Math.min(a[i],b[i],c[i]),Math.max(a[i],b[i],c[i])]);
    faces.push({a,b,c,e,f,n:unit(n),material,level,id,bounds});
  }
  function quad(a,b,c,d,m,l,id){tri(a,b,c,m,l,id);tri(a,c,d,m,l,id);}
  function slab(rings,z,m,l){
    // Horizontal strips triangulate concave outlines and stairwell holes using even–odd fill.
    const ys=[...new Set(rings.flat().map(p=>p[1]))].sort((a,b)=>a-b);
    for(let i=1;i<ys.length;i++){
      const lo=ys[i-1],hi=ys[i],mid=(lo+hi)/2;if(hi-lo<.0001)continue;
      const edges=[];
      for(const ring of rings)for(let j=0;j<ring.length;j++){
        const a=ring[j],b=ring[(j+1)%ring.length];if((a[1]>mid)===(b[1]>mid))continue;
        const at=y=>a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);edges.push([at(mid),at(lo),at(hi)]);
      }
      edges.sort((a,b)=>a[0]-b[0]);for(let j=0;j+1<edges.length;j+=2){
        const a=edges[j],b=edges[j+1];quad([a[1],lo,z],[b[1],lo,z],[b[2],hi,z],[a[2],hi,z],m,l);
      }
    }
  }
  function makeWall(w,level,i){
    if(w.shared)return;
    const {z}=levels[level],h=w.height||levels[level].h,key=level+'-'+i,dx=w.b[0]-w.a[0],dy=w.b[1]-w.a[1],span=Math.hypot(dx,dy);
    const p=(u,v)=>[w.a[0]+dx*u/span,w.a[1]+dy*u/span,z+v];
    const panel=(a,b,lo,hi,m,id)=>{if(b>a&&hi>lo)quad(p(a,lo),p(b,lo),p(b,hi),p(a,hi),m,level,id);};
    const base=w.external?'wall':'partition';
    const apertures=w.openings.filter(o=>o.kind!=='W').map(o=>({...o,bottom:0,top:o.kind==='pass'?h:o.kind==='G'?2.55:o.kind==='A'?2.5:2.1}));
    for(const win of windows.filter(x=>x.wall===key)){
      const center=span/2+win.offset;
      apertures.push({id:win.id,kind:'W',lo:center-win.width/2,hi:center+win.width/2,bottom:win.sill,top:win.sill+win.height});
    }
    apertures.sort((a,b)=>a.lo-b.lo);let end=0;
    for(const o of apertures){
      panel(end,o.lo,0,h,base);panel(o.lo,o.hi,0,o.bottom,base);panel(o.lo,o.hi,o.top,h,base);
      if(o.kind==='W'){
        // Frames cut real holes in the glazing, so their shadows follow the sun.
        const a=o.lo,b=o.hi,v=o.bottom,t=o.top,k=.042,mid=(a+b)/2;
        panel(a,a+k,v,t,'trim');panel(b-k,b,v,t,'trim');panel(a+k,b-k,v,v+k,'trim');panel(a+k,b-k,t-k,t,'trim');
        panel(mid-.019,mid+.019,v+k,t-k,'trim');
        for(const [x,y] of [[a+k,mid-.019],[mid+.019,b-k]]){
          const bar=(v+t)/2;panel(x,y,v+k,bar-.018,'glass',o.id);panel(x,y,bar-.018,bar+.018,'trim');panel(x,y,bar+.018,t-k,'glass',o.id);
        }
      }else if(o.kind==='G')panel(o.lo,o.hi,0,o.top,'garage');
      else if(o.kind==='D'&&(w.external||o.id||closed)){
        if(['E1','E2','E6','C-door'].includes(o.id)){
          const inset=.14;panel(o.lo,o.hi,0,.65,'door');panel(o.lo,o.hi,1.94,o.top,'door');panel(o.lo,o.lo+inset,.65,1.94,'door');panel(o.hi-inset,o.hi,.65,1.94,'door');panel(o.lo+inset,o.hi-inset,.65,1.94,'glass',o.id);
        }else panel(o.lo,o.hi,0,o.top,'door');
      }
      end=Math.max(end,o.hi);
    }
    panel(end,span,0,h,base);
  }
  const poly=pts=>pts.map(([x,y])=>origin(x,y));
  const stair=poly([[-.75,16.2],[6.9,16.2],[6.9,22.6],[-.75,22.6]]);
  const {tur,bay,balcony}=plan.outline;
  const mainRoof=poly([[-3,-.9],[45,-.9],[45,40.2],[-3,40.2]]);
  const entry=poly([[16,39.45],[26,39.45],[26,43.1],[16,43.1]]);
  const top=levels.UPPER.z+levels.UPPER.h;
  function tent(ring,z,apex,rise){
    for(let i=0;i<ring.length;i++)tri([...ring[i],z],[...ring[(i+1)%ring.length],z],[...apex,z+rise],'roof','ROOF');
  }
  function hip(ring,z,rise,along){
    const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    const q=along?[ring[1],ring[2],ring[3],ring[0]]:ring,a=mid(q[0],q[1]),b=mid(q[2],q[3]);
    const r=[...mix(a,b,.2),z+rise],s=[...mix(b,a,.2),z+rise],v=q.map(p=>[...p,z]);
    tri(v[0],v[1],r,'roof','ROOF');quad(v[1],v[2],s,r,'roof','ROOF');tri(v[2],v[3],s,'roof','ROOF');quad(v[3],v[0],r,s,'roof','ROOF');
  }
  function rebuild(layout=defaults,shut=closed){
    windows=layout;closed=shut;faces=[];revision++;
    for(const level of ['BASE','MAIN','UPPER']){
      const data=plan[level],{z,h}=levels[level];
      data.walls.forEach((w,i)=>makeWall(w,level,i));
      for(const zone of data.zones){
        const hole=zone.kind==='core';
        slab(hole&&level!=='BASE'?[zone.poly,stair]:[zone.poly],z,'floor',level);
        if(zone.kind==='conservatory')slab([zone.poly],z+zone.height,'roof','ROOF');
        else slab(hole&&level!=='UPPER'?[zone.poly,stair]:[zone.poly],z+h,'partition',level);
      }
      if(level!=='UPPER'){
        const center=origin(3.1,19.4),r=.89,inner=.16,base=levels[level].z,delta=(level==='BASE'?levels.MAIN.z:levels.UPPER.z)-base;
        for(let i=0;i<17;i++){
          const p=(n,r)=>[center[0]+r*Math.cos(n*Math.PI/12),center[1]+r*Math.sin(n*Math.PI/12),base+(i+1)*delta/18];
          quad(p(i,inner),p(i,r),p(i+1,r),p(i+1,inner),'floor',level);
        }
      }
    }
    slab([balcony],levels.UPPER.z-.04,'deck','MAIN');
    hip(mainRoof,top+.04,2.65,true);
    tent(tur,top+.05,plan.outline.turPeak,3.9);tent(bay,top+.05,plan.outline.bayPeak,1.3);
    // The central entrance balcony and its posts cast shadows on the front facade.
    function post(p,r,z,high,mat='trim'){
      const foot=[[p[0]-r,p[1]-r],[p[0]+r,p[1]-r],[p[0]+r,p[1]+r],[p[0]-r,p[1]+r]];
      for(let i=0;i<4;i++){const a=foot[i],b=foot[(i+1)%4];quad([...a,z],[...b,z],[...b,high],[...a,high],mat,'MAIN');}
    }
    function band(ring,z,high,mat,level){
      for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];quad([...a,z],[...b,z],[...b,high],[...a,high],mat,level);}
    }
    const garage=plan.outline.garage,foot=garage.poly;
    const [doorFace,firstBay]=foot[0],lastBay=foot[3][1];
    // Build the three closed doors directly into the drive-facing wall so all views trace the same surface.
    const panel=(start,end,low,high,mat)=>quad([doorFace,start,low],[doorFace,end,low],
      [doorFace,end,high],[doorFace,start,high],mat,'MAIN');
    let jamb=firstBay;
    for(const [start,end] of garage.doors){
      panel(jamb,start,0,garage.eave,'wall');
      panel(start,end,0,garage.doorHeight,'garageDoor');
      panel(start,end,garage.doorHeight,garage.eave,'wall');
      jamb=end;
    }
    panel(jamb,lastBay,0,garage.eave,'wall');
    for(let i=0;i<3;i++){
      const a=foot[i],b=foot[i+1];
      quad([...a,0],[...b,0],[...b,garage.eave],[...a,garage.eave],'wall','MAIN');
    }
    slab([foot],.02,'floor','MAIN');
    hip(garage.roof,garage.eave,garage.ridge-garage.eave,false);
    slab([garage.roof],garage.eave,'trim','ROOF');
    for(const deck of plan.outline.decks)slab([deck],levels.MAIN.z-.045,'deck','MAIN');
    for(const pavilion of plan.outline.pavilions){
      const {poly,peak}=pavilion,eave=levels.MAIN.z+2.45;
      if(peak)tent(poly,eave,peak,1.05);
      else slab([poly],eave,'roof','ROOF');
      for(const corner of poly)post(corner,.075,levels.MAIN.z,eave);
    }
    for(const zone of plan.MAIN.zones)band(zone.poly,0,levels.MAIN.z,'wall','MAIN');
    band(plan.MAIN.zones[0].poly,levels.MAIN.z+levels.MAIN.h,levels.UPPER.z,'wall','MAIN');
    band(plan.BASE.zones[0].poly,levels.BASE.z+levels.BASE.h,levels.MAIN.z,'wall','BASE');
    band(tur,top-.10,top+.05,'trim','ROOF');band(bay,top-.10,top+.05,'trim','ROOF');
    for(const p of balcony.slice(2))post(p,.15,.42,levels.UPPER.z);
    for(const [a,b] of [[balcony[1],balcony[2]],[balcony[2],balcony[3]],[balcony[3],balcony[0]]]){
      const z=levels.UPPER.z;quad([...a,z+.9],[...b,z+.9],[...b,z+.96],[...a,z+.96],'garage','UPPER');
      const count=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.26);
      for(let i=0;i<=count;i++)post(a.map((v,k)=>v+(b[k]-v)*i/count),.016,z,z+.94,'garage');
    }
    const e=top+.08,peak=e+1.22,r1=[...origin(21,39.45),peak],r2=[...origin(21,43.1),peak];
    tri([...entry[2],e],[...entry[3],e],r2,'wall','ROOF');
    quad([...entry[0],e],r1,r2,[...entry[3],e],'roof','ROOF');quad(r1,[...entry[1],e],[...entry[2],e],r2,'roof','ROOF');
    slab([entry],e,'trim','ROOF');
    for(const xy of [[16.5,42.7],[25.6,42.7]])post(origin(...xy),.105,levels.UPPER.z,e);
    for(let i=0;i<3;i++){
      const step=poly([[17.3,42.7],[24.8,42.7],[24.8,43.3+i*.73],[17.3,43.3+i*.73]]);
      slab([step],levels.MAIN.z-.08-i*.13,'deck','MAIN');
    }
    tree=buildTree(faces);
  }
  function buildTree(items){
    const box=[0,1,2].map(i=>[Math.min(...items.map(t=>t.bounds[i][0]))-.00001,Math.max(...items.map(t=>t.bounds[i][1]))+.00001]);
    if(items.length<=8)return {box,items};
    const dims=box.map(v=>v[1]-v[0]),axis=dims.indexOf(Math.max(...dims)),mid=items.length>>1;
    const sorted=items.slice().sort((a,b)=>(a.bounds[axis][0]+a.bounds[axis][1])-(b.bounds[axis][0]+b.bounds[axis][1]));
    return {box,left:buildTree(sorted.slice(0,mid)),right:buildTree(sorted.slice(mid))};
  }
  function hit(o,d,far=Infinity){
    let best=null,near=far;
    function visit(node){
      let t0=.00001,t1=near;
      for(let i=0;i<3;i++){
        const a=node.box[i][0]-o[i],b=node.box[i][1]-o[i];
        if(Math.abs(d[i])<1e-10){if(a>0||b<0)return;continue;}
        const u=a/d[i],v=b/d[i];t0=Math.max(t0,Math.min(u,v));t1=Math.min(t1,Math.max(u,v));if(t1<t0)return;
      }
      if(!node.items){visit(node.left);visit(node.right);return;}
      for(const f of node.items){
        const dx=d[1]*f.f[2]-d[2]*f.f[1],dy=d[2]*f.f[0]-d[0]*f.f[2],dz=d[0]*f.f[1]-d[1]*f.f[0];
        const det=dx*f.e[0]+dy*f.e[1]+dz*f.e[2];if(Math.abs(det)<1e-9)continue;
        const x=o[0]-f.a[0],y=o[1]-f.a[1],z=o[2]-f.a[2],u=(x*dx+y*dy+z*dz)/det;if(u<-.000001||u>1.000001)continue;
        const qx=y*f.e[2]-z*f.e[1],qy=z*f.e[0]-x*f.e[2],qz=x*f.e[1]-y*f.e[0],v=(d[0]*qx+d[1]*qy+d[2]*qz)/det;
        if(v<-.000001||u+v>1.000001)continue;
        const t=(f.f[0]*qx+f.f[1]*qy+f.f[2]*qz)/det;if(t>.00001&&t<near){near=t;best=f;}
      }
    }
    visit(tree);return best?{face:best,t:near}:null;
  }
  const advance=(p,d,t)=>p.map((v,i)=>v+d[i]*t);
  function path(o,d,far=Infinity){
    let through=1,travel=0;
    for(let i=0;i<14;i++){
      const h=hit(o,d,far-travel);if(!h)return {through,t:far};
      travel+=h.t;if(h.face.material!=='glass')return {through,t:travel,face:h.face,point:advance(o,d,h.t)};
      through*=.68;o=advance(o,d,h.t+.00004);travel+=.00004;
    }
    return {through:0,t:travel};
  }
  function targets(layout,home,heading,base){
    const p=pose(home,heading,base);
    return layout.map(w=>{const f=walls[w.wall],u=w.offset+f.span/2,pt=p.world([f.a[0]+f.t[0]*u,f.a[1]+f.t[1]*u,levels[f.level].z+w.sill+w.height/2]);
      const n=p.out([...f.normal,0]),t=p.out([...f.t,0]);return {...w,x:pt[0],y:pt[1],z:pt[2],nx:n[0],ny:n[1],tx:t[0],ty:t[1]};});
  }
  const covers=(x,y)=>plan.MAIN.zones.some(z=>inside(x,y,z.poly))||inside(x,y,plan.outline.garage.poly);
  const underStructure=(x,y)=>covers(x,y)||inside(x,y,plan.outline.garage.roof)||inside(x,y,mainRoof)||inside(x,y,entry)||inside(x,y,balcony)||plan.outline.decks.some(ring=>inside(x,y,ring));
  rebuild();
  return {levels,materials,reflectance,pose,inside,sub,dot,cross,unit,advance,defaults,walls,valid,rebuild,hit,path,targets,covers,underStructure,
    get faces(){return faces;},get windows(){return windows;},get revision(){return revision;},get closed(){return closed;}};
}
const BlueprintHouse=createBlueprintHouse();
// Carry deliberate edits forward while letting unedited windows follow a resized wall.
function adaptLayoutWindows(model,windows,previousDefaults){
  const previous=new Map(previousDefaults.map(w=>[w.id,w]));
  const fresh=new Map(model.defaults.map(w=>[w.id,w]));
  const result=[];
  for(const w of windows){
    const old=previous.get(w.id),next=fresh.get(w.id);
    if(old&&!next)continue;
    let item={...w};
    if(next&&old){
      for(const key of ['name','wall','offset','width','height','sill'])
        if(w[key]===old[key])item[key]=next[key];
    }
    if(model.valid(item))result.push(item);
    else if(next)result.push({...next});
  }
  for(const w of model.defaults)if(!previous.has(w.id)&&!result.some(v=>v.id===w.id))result.push({...w});
  return result;
}
