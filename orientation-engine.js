// Daily solar energy on the interior workplane and room-use suitability are
// distinct quantities. Keep hourly transport results so preferences can be changed locally.
const OrientationStudy = (() => {
  const uses={
    living:{label:'Living & dining',hours:[[7,10],[12,14],[16,21]],target:45,avoid:.18,weight:3},
    kitchen:{label:'Kitchen',hours:[[6,10],[11,14],[16,20]],target:65,avoid:.15,weight:3},
    bedroom:{label:'Bedroom',hours:[[6,10]],target:35,avoid:.20,weight:2},
    work:{label:'Study / work',hours:[[8,18]],target:55,avoid:.75,weight:3},
    media:{label:'Media room',hours:[[12,22]],target:10,avoid:.85,weight:2,dark:true},
    active:{label:'Recreation',hours:[[9,19]],target:45,avoid:.20,weight:2},
    bath:{label:'Bath / dressing',hours:[[6,10],[17,21]],target:30,avoid:.18,weight:1},
    service:{label:'Service / circulation',hours:[[8,18]],target:20,avoid:.10,weight:.5},
    ignore:{label:'Ignore for room fit',hours:[],target:1,avoid:0,weight:0}
  };
  function defaultUse(name){
    if(/living|dining room|sitting room|front room/i.test(name))return 'living';
    if(/kitchen/i.test(name))return 'kitchen';
    if(/bedroom|pink turret/i.test(name)&&!name.includes('lobby'))return 'bedroom';
    if(/study/i.test(name))return 'work';
    if(/media/i.test(name))return 'media';
    if(/conservatory|playroom|gym/i.test(name))return 'active';
    if(/bath|dressing|tub bay|^WC$|sink room/i.test(name))return 'bath';
    return 'service';
  }
  function rooms(plan){
    return ['MAIN','UPPER','BASE'].flatMap(level=>plan[level].rooms.map((r,index)=>({level,index,name:r.name,role:defaultUse(r.name),id:level+'-'+index})));
  }
  function hours(date,zone,lat,lon){
    const day=SunfieldSolar.day(date,zone,lat,lon);
    const clock=new Intl.DateTimeFormat('en-CA',{timeZone:zone,hour:'numeric',minute:'2-digit',hour12:true});
    const blocks=[];
    for(let m=0;m<day.length;m+=60){
      const duration=Math.min(60,day.length-m),time=day.start+(m+duration/2)*60000;
      const local=SunfieldSolar.parts(time,zone);
      blocks.push({sun:SunfieldSolar.position(time,lat,lon),duration:duration/60,hour:+local.hour+(+local.minute)/60,label:clock.format(time)});
    }
    return blocks;
  }
  function bearings(current,test,scan){
    return [...new Set([current,test,...(scan?Array.from({length:24},(_,i)=>i*15):[])])];
  }
  function summarize(run,rooms,blocks,roles){
    const hourly=blocks.map(()=>({energy:0,fit:0,weight:0}));
    let total=0,fitSum=0,weightSum=0;
    const roomRows=rooms.map((room,i)=>{
      const use=uses[roles[room.id]||room.role],area=run.areas[i];
      let direct=0,indirect=0,sum=0,time=0,best=-1,bestValue=-1;
      blocks.forEach((b,j)=>{
        const [d,v,lit]=run.hours[j][i],light=d+v;
        direct+=d*b.duration;indirect+=v*b.duration;
        hourly[j].energy+=light*area/1000;
        if(b.sun.elevation<=0||!use.hours.some(([start,end])=>start<=b.hour&&b.hour<end))return;
        const enough=use.dark?1/(1+light/use.target):Math.min(1,light/use.target);
        const value=100*enough*(1-use.avoid*lit);
        sum+=value*b.duration;time+=b.duration;
        if(value>bestValue){bestValue=value;best=j;}
        hourly[j].fit+=value*use.weight;hourly[j].weight+=use.weight;
      });
      const fit=time?sum/time:null;
      if(fit!==null){fitSum+=fit*use.weight;weightSum+=use.weight;}
      total+=(direct+indirect)*area/1000;
      return {direct,indirect,fit,best};
    });
    let peak=-1,peakEnergy=0,best=-1,bestFit=-1;
    hourly.forEach((r,j)=>{
      r.fit=r.weight?r.fit/r.weight:null;
      if(r.energy>peakEnergy){peakEnergy=r.energy;peak=j;}
      if(r.fit!==null&&r.fit>bestFit){bestFit=r.fit;best=j;}
    });
    return {bearing:run.bearing,total,fit:weightSum?fitSum/weightSum:null,roomRows,hourly,peak,best};
  }
  function rank(results,reference,lightShare){
    const maximum=Math.max(0,...results.map(r=>r.total));
    const distance=b=>Math.abs((b-reference+540)%360-180);
    for(const r of results){
      const energy=maximum?100*r.total/maximum:0;
      r.score=r.fit===null?energy:(1-lightShare)*r.fit+lightShare*energy;
    }
    return results.sort((a,b)=>b.score-a.score||distance(a.bearing)-distance(b.bearing)||a.bearing-b.bearing);
  }
  return {uses,defaultUse,rooms,hours,bearings,summarize,rank};
})();

function orientationWorker(){
  self.onmessage=({data:s})=>{
    const plan=s.plan||HousePlan,house=s.plan?createBlueprintHouse(plan):BlueprintHouse;
    house.rebuild(s.plan?adaptLayoutWindows(house,s.windows,s.previousDefaults):s.windows,s.closed);
    const grid=s.survey;
    if(grid){
      grid.mask=new Uint8Array(grid.n*grid.n);
      let highest=-Infinity;
      for(let i=0;i<grid.ground.length;i++)highest=Math.max(highest,grid.ground[i]+grid.offset[i]/4);
      grid.highest=highest;
    }
    const points=[],areas=[],seedKernel=createDaylightKernel({...s,heading:0,sun:{azimuth:0,elevation:45}},house);
    function sampleRoom(room,index){
      const poly=plan[room.level].rooms[room.index].poly;
      const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]),step=.48,list=[];
      const height=house.levels[room.level].z+.76;
      // Match the detailed room study's grid. Serpentine stratification also samples deep corners.
      for(let iy=Math.floor(Math.min(...ys)/step);iy<=Math.ceil(Math.max(...ys)/step);iy++){
        const y=iy*step,row=[];
        for(let ix=Math.floor(Math.min(...xs)/step);ix<=Math.ceil(Math.max(...xs)/step);ix++){
          const x=ix*step;if(house.inside(x,y,poly))row.push([x,y,height]);
        }
        list.push(...(iy%2?row.reverse():row));
      }
      if(!list.length)list.push([...plan[room.level].rooms[room.index].seed,height]);
      const count=Math.min(list.length,Math.max(6,Math.min(24,Math.ceil(list.length/6))));
      areas.push(list.length*step*step);
      for(let i=0;i<count;i++){
        const p=list[Math.floor((i+.5)*list.length/count)],phase=(i*.618034+index*.381966)*Math.PI*2;
        const exits=[],bounces=[];
        const paths=20;
        function exit(q,d,weight){exits.push({q,d,weight});}
        for(let j=0;j<paths;j++){
          const d=seedKernel.hemisphere(j,paths,phase),ray=house.path(p,d);
          if(!ray.face){exit(p,d,ray.through/paths);continue;}
          const f=ray.face,n=house.dot(f.n,d)<0?f.n:f.n.map(v=>-v);
          const q=house.advance(ray.point,n,.00008),rho=ray.through*house.reflectance[f.material]/paths;
          bounces.push({q,n,weight:rho});
          for(let k=0;k<3;k++){
            const l=seedKernel.hemisphere(k,3,phase+j*1.913,n),r=house.path(q,l);
            if(!r.face)exit(q,l,rho*r.through/3);
          }
        }
        points.push({p,index,weight:1/count,exits,bounces});
      }
    }
    s.rooms.forEach(sampleRoom);
    const maskedCells=[];
    function setMask(home,bearing,base){
      if(!grid)return;
      for(const i of maskedCells)grid.mask[i]=0;
      maskedCells.length=0;
      const pose=house.pose(home,bearing,base),col=Math.floor((home.x+grid.half)/grid.step),row=Math.floor((home.y+grid.half)/grid.step);
      for(let j=row-18;j<=row+18;j++)for(let i=col-18;i<=col+18;i++){
        if(i<0||j<0||i>=grid.n||j>=grid.n)continue;
        const [x,y]=pose.local([(i+.5)*grid.step-grid.half,(j+.5)*grid.step-grid.half]);
        if(house.underStructure(x,y)){const idx=j*grid.n+i;grid.mask[idx]=1;maskedCells.push(idx);}
      }
    }
    // Moving the house changes exterior obstructions. Its internal paths at a given bearing can be reused.
    function hourlyPaths(bearing){
      return s.blocks.map(block=>{
        if(block.sun.elevation<=0)return null;
        const k=createDaylightKernel({...s,heading:bearing,sun:block.sun},house),rays=[];
        function add(p,d,index,direct,indirect,lit){
          const ray=house.path(p,d);
          if(!ray.face&&ray.through>0&&d[2]>0)
            rays.push({p,d,index,direct:direct*ray.through,indirect:indirect*ray.through,lit:ray.through>.001?lit:0});
        }
        for(const r of points){
          for(const d of k.disk)add(r.p,d,r.index,k.beam*d[2]*r.weight/k.disk.length,0,r.weight/k.disk.length);
          for(const b of r.bounces){
            const cos=house.dot(b.n,k.sun);
            if(cos>0)add(b.q,k.sun,r.index,0,b.weight*cos*k.beam*r.weight,0);
          }
        }
        return {rays,sky:k.sky,ghi:k.ghi};
      });
    }
    for(const bearing of s.bearings){
      const paths=hourlyPaths(bearing);
      for(const placement of s.positions||[{home:s.home,base:s.base}]){
        const {home,base}=placement;
        setMask(home,bearing,base);
        const env=createDaylightKernel({...s,home,base,heading:bearing,sun:{azimuth:0,elevation:45}},house);
        const factors=s.rooms.map(()=>[0,0]);
        for(const point of points)for(const e of point.exits){
          const type=env.outside(e.q,e.d),weight=e.weight*point.weight;
          if(type==='sky')factors[point.index][0]+=weight;
          else factors[point.index][1]+=weight*(type==='ground'?.17:.11);
        }
        const hours=paths.map(block=>{
          const rows=factors.map(([sky,ground])=>[0,block?sky*block.sky+ground*block.ghi:0,0]);
          if(block)for(const ray of block.rays){
            if(env.outside(ray.p,ray.d)!=='sky')continue;
            const row=rows[ray.index];row[0]+=ray.direct;row[1]+=ray.indirect;row[2]+=ray.lit;
          }
          return rows;
        });
        self.postMessage({bearing,hours,areas,position:placement.id});
      }
    }
    self.postMessage({done:true});
  };
}
