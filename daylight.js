function createDaylightKernel(s,h){
  const {dot,cross,unit,advance}=h;
  const pose=h.pose(s.home,s.heading,s.base),survey=s.survey;
  const radians=Math.PI/180,alt=s.sun.elevation*radians,az=s.sun.azimuth*radians;
  const mu=Math.max(0,Math.sin(alt)),sun=pose.dir([Math.sin(az)*Math.cos(alt),-Math.cos(az)*Math.cos(alt),mu]);
  const ghi=mu?1098*mu*Math.exp(-.059/mu):0;
  const scale=1361*(1+.033*Math.cos(2*Math.PI*s.day/365));
  const kt=mu?Math.min(1,ghi/(scale*mu)):0;
  const df=kt<=.22?1-.09*kt:kt>.8?.165:.9511-.1604*kt+4.388*kt**2-16.638*kt**3+12.336*kt**4;
  const sky=ghi*df,beam=mu?(ghi-sky)/mu:0;
  function basis(n){const t=unit(cross(Math.abs(n[2])>.9?[0,1,0]:[0,0,1],n));return [t,cross(n,t)];}
  const [sa,sb]=basis(sun);
  const disk=Array.from({length:5},(_,i)=>{
    const theta=i*2.39996,r=Math.sqrt((i+.5)/5)*.00465;
    return unit(sun.map((v,k)=>v+r*(sa[k]*Math.cos(theta)+sb[k]*Math.sin(theta))));
  });
  function outside(p,d){
    const o=pose.world(p),v=pose.out(d);
    if(!survey)return v[2]>=0?'sky':'ground';
    const {n,step,half,ground,offset,roof,mask,highest}=survey;
    let x=Math.floor((o[0]+half)/step),y=Math.floor((o[1]+half)/step);
    const ix=Math.sign(v[0]),iy=Math.sign(v[1]),dx=ix?step/Math.abs(v[0]):Infinity,dy=iy?step/Math.abs(v[1]):Infinity;
    let tx=ix?((x+(ix>0))*step-half-o[0])/v[0]:Infinity,ty=iy?((y+(iy>0))*step-half-o[1])/v[1]:Infinity,t=0;
    const range=500/Math.max(.001,Math.hypot(v[0],v[1]));
    while(x>=0&&y>=0&&x<n&&y<n&&t<range){
      const cell=y*n+x,end=Math.min(tx,ty,range),height=o[2]+v[2]*(v[2]>=0?t:end);
      if(v[2]>0&&height>highest+.15)return 'sky';
      if(!mask[cell]){
        if(height<=ground[cell]+.015)return 'ground';
        if(offset[cell]>=3&&(roof[cell]?s.buildings:s.trees)&&height<=ground[cell]+offset[cell]/4)return 'surface';
      }
      const ax=tx<=ty,ay=ty<=tx;t=end;if(ax){x+=ix;tx+=dx;}if(ay){y+=iy;ty+=dy;}
    }
    return v[2]>=0?'sky':'ground';
  }
  function transmission(p,d){
    const ray=h.path(p,d);
    return ray.face||d[2]<=0||outside(p,d)!=='sky'?0:ray.through;
  }
  function hemisphere(i,n,phase,normal){
    const r=Math.sqrt((i+.5)/n),phi=i*2.39996323+phase,z=Math.sqrt(1-r*r);
    const x=r*Math.cos(phi),y=r*Math.sin(phi);
    if(!normal)return [x,y,z];
    const [t,b]=basis(normal);return normal.map((v,k)=>t[k]*x+b[k]*y+z*v);
  }
  function exteriorEnergy(type,d){
    if(type==='sky')return sky;
    // Distant ground and lidar surfaces have unresolved materials and orientations.
    return ghi*(type==='ground'?.17:.11);
  }
  function indirect(p,phase){
    let sum=0;const n=48;
    for(let i=0;i<n;i++){
      const d=hemisphere(i,n,phase),ray=h.path(p,d);
      if(!ray.through)continue;
      if(!ray.face){sum+=ray.through*exteriorEnergy(outside(p,d),d);continue;}
      const f=ray.face,normal=dot(f.n,d)<0?f.n:f.n.map(v=>-v);
      const q=advance(ray.point,normal,.00008),cos=Math.max(0,dot(normal,sun));
      let incoming=cos*beam*(cos?transmission(q,sun):0);
      for(let j=0;j<4;j++){
        const sample=hemisphere(j,4,phase+i*1.913,normal),r=h.path(q,sample);
        if(!r.face)incoming+=r.through*exteriorEnergy(outside(q,sample),sample)/4;
      }
      sum+=ray.through*h.reflectance[f.material]*incoming;
    }
    return sum/n;
  }
  return {outside,transmission,hemisphere,indirect,disk,mu,sky,beam,ghi,sun};
}
// Backward irradiance tracing with an explicit solar disk, uniform diffuse sky
// and one Lambertian surface bounce. All tracing uses physical model coordinates.
function roomDaylightWorker(){
  self.onmessage=({data:s})=>{
    const h=BlueprintHouse;
    h.rebuild(s.windows,s.closed);
    const {indirect,transmission,disk,mu,beam}=createDaylightKernel(s,h);
    const level=HousePlan[s.level],spacing=.48,z=h.levels[s.level].z+.76,cells=[];
    const outlines=level.rooms.flatMap(r=>r.poly),xs=outlines.map(v=>v[0]),ys=outlines.map(v=>v[1]);
    for(let y=Math.floor(Math.min(...ys)/spacing)*spacing;y<=Math.max(...ys);y+=spacing){
      for(let x=Math.floor(Math.min(...xs)/spacing)*spacing;x<=Math.max(...xs);x+=spacing){
        let room=-1,best=Infinity;
        level.rooms.forEach((r,i)=>{if(!h.inside(x,y,r.poly))return;const dist=Math.hypot(x-r.seed[0],y-r.seed[1]);if(dist<best){best=dist;room=i;}});
        if(room>=0)cells.push({x,y,room});
      }
    }
    const total=cells.length,batch=[];
    cells.forEach(({x,y,room},i)=>{
      const p=[x,y,z],phase=2*Math.PI*((Math.sin(x*17+y*71)*43758.5453)%1);
      let direct=0,lit=0,ind=0;
      if(mu>0){
        for(const d of disk){const t=transmission(p,d);direct+=beam*Math.max(0,d[2])*t/5;if(t>.001)lit+=.2;}
        ind=indirect(p,phase);
      }
      batch.push([x,y,room,direct,ind,lit]);
      if(batch.length===48||i+1===total){self.postMessage({cells:batch.splice(0),total,done:i+1===total,spacing});}
    });
  };
}
