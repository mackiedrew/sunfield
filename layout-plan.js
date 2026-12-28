// Buildings are drawn in metres in the approved blueprint coordinate system.
const HouseLayouts=(()=>{
  const presets={
    core:{glass:'none',porch:'none',tower:'original',target:'bay'},
    attached:{glass:'attached',porch:'close',tower:'original',target:'bay'},
    proposal:{glass:'offset',porch:'close',tower:'small',target:'bay'}
  };
  const labels={
    glass:{none:'No conservatory',attached:'Attached · full height',low:'Attached · lower roof',offset:'Lower roof · 1.8 m garden gap'},
    porch:{none:'No porch or gazebo',close:'Roofed porch · gazebo beside living room',garden:'Open porch · gazebo across side garden',drive:'Open porch · gazebo toward drive'},
    tower:{original:'Original depth',small:'Project 1 foot (0.30 m)',out:'Project 0.9 m farther',in:'Tuck in 0.45 m'},
    target:{bay:'Drive-facing study / tub bay',tur:'Octagonal sitting room / pink room'}
  };
  const clean=config=>Object.fromEntries(Object.keys(labels).map(k=>[k,Object.hasOwn(labels[k],config?.[k])?config[k]:presets.proposal[k]]));
  const storageKey='sunfield-house-layout-v2';
  function read(){
    try{
      const current=localStorage.getItem(storageKey);
      if(current)return clean(JSON.parse(current));
      const previous=JSON.parse(localStorage.getItem('sunfield-house-layout-v1'));
      return clean({...previous,porch:'close'});
    }catch{return {...presets.proposal};}
  }
  const rectangle=(x,y,width,depth)=>[[x,y],[x+width,y],[x+width,y+depth],[x,y+depth]];
  const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  function build(base,config){
    const p=JSON.parse(JSON.stringify(base)),c=clean(config),shape=p.outline;
    const extension={in:-.45,small:.3048,out:.9,original:0}[c.tower];
    // Extend the outer facets along the bay axis while fixing its full-width attachment.
    // Map shared vertices identically across floors, ceilings, walls and apertures.
    function move([x,y]){
      if(c.target==='bay'&&x>3.86&&x<7.36&&y>5.9284)
        return [x,y+extension*(y-5.92836)/(9.2964-5.92836)];
      if(c.target==='tur'&&x<-5.60&&y<-4.71){
        const depth=Math.max(0,-11.7348-x-y);
        const delta=extension*depth/(Math.SQRT2*5.5931);
        return [x-delta,y-delta];
      }
      return [x,y];
    }
    for(const level of ['MAIN','UPPER','BASE']){
      for(const w of p[level].walls){
        const old=distance(w.a,w.b),a=move(w.a),b=move(w.b),span=distance(a,b);
        if(Math.abs(span-old)>1e-6||a[0]!==w.a[0]||a[1]!==w.a[1]){
          const sign=Math.sign((w.b[1]-w.a[1])*w.normal[0]-(w.b[0]-w.a[0])*w.normal[1])||1;
          w.normal=[sign*(b[1]-a[1])/span,-sign*(b[0]-a[0])/span];
          for(const o of w.openings){
            const half=Math.min((o.hi-o.lo)/2,span*.485),mid=Math.max(half,Math.min(span-half,(o.hi+o.lo)*span/(2*old)));
            o.lo=mid-half;o.hi=mid+half;
          }
        }
        w.a=a;w.b=b;
      }
      for(const z of p[level].zones)z.poly=z.poly.map(move);
      for(const r of p[level].rooms){r.poly=r.poly.map(move);r.seed=move(r.seed);}
    }
    shape.bay=shape.bay.map(move);shape.tur=shape.tur.map(move);
    shape.bayPeak=move([(39.4-21)*.3048,(43.2-20)*.3048]);
    shape.turPeak=move([(-4.35-21)*.3048,(-2.2-20)*.3048]);
    // Estimated from the supplied overhead and drive-side photographs. All offsets follow the house pose.
    const x=10.6,y=12.1,depth=5.2,length=8.6,bayPitch=length/3;
    shape.garage={
      poly:rectangle(x,y,depth,length),roof:rectangle(x-.22,y-.22,depth+.44,length+.44),
      eave:2.75,ridge:3.95,doorHeight:2.13,
      doors:Array.from({length:3},(_,i)=>{const mid=y+(i+.5)*bayPitch;return [mid-1.20,mid+1.20];})
    };
    shape.decks=[];shape.pavilions=[];
    if(c.glass!=='none'){
      const gap=c.glass==='offset'?1.8:0,x=6.30936+gap,y=1.4,w=5.2,h=4.3;
      const poly=rectangle(x,y,w,h),height=c.glass==='attached'?3.048:2.4;
      p.MAIN.zones.push({kind:'conservatory',poly,height});
      p.MAIN.rooms.push({name:'Conservatory',poly,seed:[x+w/2,y+h/2]});
      poly.forEach((a,i)=>{
        const b=poly[(i+1)%4],span=distance(a,b);
        const op=i===3?[{kind:'D',id:'C-door',lo:.895,hi:1.795}]:
          [{kind:'W',id:'C0'+(i+1),lo:.2,hi:span-.2}];
        p.MAIN.walls.push({a,b,normal:[(b[1]-a[1])/span,(a[0]-b[0])/span],external:true,
          height,shared:!gap&&i===3,openings:op});
      });
      if(gap)shape.decks.push(rectangle(6.30936,3.7,gap,1.25));
    }
    if(c.porch!=='none'){
      const deck=rectangle(-8.25,3.75,1.8492,2.25);
      shape.decks.push(deck);
      if(c.porch==='close')shape.pavilions.push({poly:deck,roof:'flat'});
      const [x,y]={close:[-9.5,7.1],garden:[-15,4.8],drive:[-9.6,14]}[c.porch];
      const poly=Array.from({length:8},(_,i)=>[x+2.4*Math.cos((i+.5)*Math.PI/4),y+2.4*Math.sin((i+.5)*Math.PI/4)]);
      shape.decks.push(poly);shape.pavilions.push({poly,roof:'hip',peak:[x,y]});
      const start=[-8.14,4.9],length=distance(start,[x,y]),dx=(x-start[0])/length,dy=(y-start[1])/length;
      const end=[x-2.1*dx,y-2.1*dy],r=.55;
      shape.decks.push([[start[0]-r*dy,start[1]+r*dx],[end[0]-r*dy,end[1]+r*dx],
        [end[0]+r*dy,end[1]-r*dx],[start[0]+r*dy,start[1]-r*dx]]);
    }
    return p;
  }
  const roads=[["Aberdeen Road West",-1184,-145,-1299,-187],["Aberdeen Road West",2,288,-72,260],["Aberdeen Road West",-72,260,-775,1],["Aberdeen Road West",-775,1,-1299,-187],["Duval Road",642,-145,801,-594],["Duval Road",801,-594,1304,-1967],["Aberdeen Road West",1333,790,565,501],["Aberdeen Road West",565,501,429,451],["Aberdeen Road West",429,451,-72,260],["Aberdeen Road West",-72,260,-105,248],["Duval Road",429,451,441,422],["Duval Road",441,422,680,-252]];
  function frontage(){
    try{return localStorage.getItem('sunfield-layout-road')==='Duval Road'?'Duval Road':'Aberdeen Road West';}
    catch{return 'Aberdeen Road West';}
  }
  function roadHeading(point,name){
    let best={distance:Infinity,bearing:0};
    for(const [label,ax,ay,bx,by] of roads){
      if(label!==name)continue;
      const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((point.x-ax)*dx+(point.y-ay)*dy)/(dx*dx+dy*dy)));
      const x=ax+t*dx-point.x,y=ay+t*dy-point.y,d=Math.hypot(x,y);
      if(d<best.distance)best={distance:d,bearing:(360+Math.round(Math.atan2(x,-y)*180/Math.PI))%360};
    }
    return best;
  }
  function towardEast(bearing,amount){
    const turn=(90-bearing+540)%360-180;
    return (bearing+Math.sign(turn)*Math.min(Math.abs(turn),amount)+360)%360;
  }
  function placements(anchor,survey,grid,center){
    const origin=survey.toLocal(anchor),site=survey.toLocal(center),points=[];
    // A two-metre lattice matches the source LiDAR. Include the exact pin even if it is off-grid.
    for(let north=-4;north<=4;north+=2)for(let east=-4;east<=4;east+=2){
      const distance=Math.hypot(east,north);
      if(distance>4)continue;
      const point=distance===0?[...anchor]:survey.toLatLng(origin.x+east,origin.y-north);
      const home=survey.toLocal(point);
      if(distance>0&&Math.hypot(home.x-site.x,home.y-site.y)>survey.extent)continue;
      const base=grid.ground[survey.index(home.x,home.y)];
      if(!Number.isFinite(base))continue;
      points.push({id:east+','+north,home,base,distance,east,north,
        point});
    }
    return points.sort((a,b)=>a.distance-b.distance);
  }
  function towerArea(plan,target){
    const room=plan.MAIN.rooms.find(r=>r.name===(target==='bay'?'Study':'Turret sitting room')),poly=room.poly;
    const twice=poly.reduce((s,[x,y],i)=>{const q=poly[(i+1)%poly.length];return s+x*q[1]-y*q[0];},0);
    return Math.abs(twice)/2/.09290304;
  }
  // Largest axis-aligned rectangle of full 15 cm cells inside the selected convex room.
  function clearRectangle(poly){
    const step=.15,x0=Math.min(...poly.map(p=>p[0])),y0=Math.min(...poly.map(p=>p[1]));
    const cols=Math.ceil((Math.max(...poly.map(p=>p[0]))-x0)/step),rows=Math.ceil((Math.max(...poly.map(p=>p[1]))-y0)/step);
    const heights=new Array(cols+1).fill(0);
    let width=0,depth=0;
    function inside(x,y){
      let inPoly=false;
      for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const a=poly[i],b=poly[j];
        if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inPoly=!inPoly;
      }return inPoly;
    }
    for(let r=0;r<rows;r++){
      const stack=[];
      for(let c=0;c<=cols;c++){
        const x=x0+c*step,y=y0+r*step;
        heights[c]=c<cols&&[[.001,.001],[.999,.001],[.999,.999],[.001,.999]].every(([u,v])=>inside(x+u*step,y+v*step))?heights[c]+1:0;
        while(stack.length&&heights[stack.at(-1)]>heights[c]){
          const h=heights[stack.pop()],w=c-(stack.at(-1)??-1)-1;
          if(w*h>width*depth){width=w;depth=h;}
        }
        stack.push(c);
      }
    }
    return [width*step/.3048,depth*step/.3048];
  }
  return {presets,labels,storageKey,clean,read,build,frontage,roadHeading,towardEast,placements,towerArea,clearRectangle};
})();
const activeLayout=HouseLayouts.read();
const HousePlan=HouseLayouts.build(CoreHousePlan,activeLayout);
