// Bearings and ground elevations are in the same site-fixed frame as the lidar.
const EstateMesh=(()=>{
  const E=EstatePlan,S=SunfieldSurvey;
  const materials={barn:[159,76,59],stable:[169,135,93],foundation:[132,126,112],roof:[64,76,78],
    edge:[228,222,198],frame:[248,244,223],board:[255,250,233],rail:[221,222,202],
    opening:[56,55,46],door:[122,77,51],glass:[94,127,131],cedar:[144,111,77],gate:[118,158,138],
    hay:[193,169,107],metal:[116,135,133],water:[95,155,168]};
  const meshes=[],spans=[];
  let ground;
  function height(p){return ground[S.index(...E.world(p))];}
  function vertex([u,v,z]){return [...E.world([u,v]),z];}
  function face(group,a,b,c,material){
    a=vertex(a);b=vertex(b);c=vertex(c);
    const ab=BlueprintHouse.sub(b,a),ac=BlueprintHouse.sub(c,a);
    group.faces.push({a,b,c,n:BlueprintHouse.unit(BlueprintHouse.cross(ab,ac)),material});
  }
  function quad(g,a,b,c,d,m){face(g,a,b,c,m);face(g,a,c,d,m);}
  function group(){return {materials,dot:BlueprintHouse.dot,faces:[]};}
  function building(b){
    const g=group(),x=b.u-b.w/2,y=b.v-b.l/2,x1=x+b.w,y1=y+b.l,z=b.base,e=z+b.eave;
    const wall=b===E.barn?'barn':'stable';
    const corners=[[x,y],[x1,y],[x1,y1],[x,y1]];
    for(let i=0;i<4;i++){
      const p=corners[i],q=corners[(i+1)%4];
      quad(g,[...p,height(p)-.25],[...q,height(q)-.25],[...q,z+.15],[...p,z+.15],'foundation');
      quad(g,[...p,z+.15],[...q,z+.15],[...q,e],[...p,e],wall);
    }
    const contour=b===E.barn?[[x,e],[x+.70,e+.93],[b.u,z+b.ridge],[x1-.70,e+.93],[x1,e]]:
      [[x,e],[b.u,z+b.ridge],[x1,e]];
    for(let i=1;i<contour.length;i++){
      const [a,za]=contour[i-1],[c,zc]=contour[i];
      for(const end of [y,y1])quad(g,[a,end,e],[c,end,e],[c,end,zc],[a,end,za],wall);
      quad(g,[a,y-.28,za+.09],[c,y-.28,zc+.09],[c,y1+.28,zc+.09],[a,y1+.28,za+.09],'roof');
    }
    function panel(a,c,lo,hi,mat,d=.025){
      quad(g,[x1+d,a,z+lo],[x1+d,c,z+lo],[x1+d,c,z+hi],[x1+d,a,z+hi],mat);
    }
    function door(a,c){
      panel(a-.10,c+.10,.12,2.37,'frame');panel(a,c,.14,2.25,'opening',.045);
      panel(a+.035,c-.035,.16,1.34,'door',.065);
      const X=x1+.085;
      quad(g,[X,a+.05,z+.19],[X,a+.15,z+.19],[X,c-.05,z+1.27],[X,c-.15,z+1.27],'edge');
      quad(g,[X,c-.15,z+.19],[X,c-.05,z+.19],[X,a+.15,z+1.27],[X,a+.05,z+1.27],'edge');
    }
    for(const a of (b===E.barn?[b.v-1.15]:[b.v-5.8,b.v-.95,b.v+3.9]))door(a,a+(b===E.barn?2.3:1.9));
    for(const side of [y,y1]){
      const plane=side+(side===y?-.04:.04);
      quad(g,[b.u-.74,plane,z+1.45],[b.u+.74,plane,z+1.45],[b.u+.74,plane,z+2.42],[b.u-.74,plane,z+2.42],'frame');
      const d=plane+(side===y?-.015:.015);
      for(const shift of [-.64,.04])quad(g,[b.u+shift,d,z+1.55],[b.u+shift+.59,d,z+1.55],
        [b.u+shift+.59,d,z+2.32],[b.u+shift,d,z+2.32],'glass');
    }
    g.pick=S.index(...E.world([b.u,b.v]));
    return g;
  }
  function block(g,u,v,w,l,bottom,top,mat){
    const points=[[u-w/2,v-l/2],[u+w/2,v-l/2],[u+w/2,v+l/2],[u-w/2,v+l/2]];
    points.forEach((a,i)=>{const b=points[(i+1)%4];quad(g,[...a,bottom],[...b,bottom],[...b,top],[...a,top],mat);});
    quad(g,...points.map(p=>[...p,top]),mat);
  }
  function shelter(b){
    const g=group(),{u,v,w,l,base:z}=b,e=z+b.eave,r=z+b.ridge;
    for(const du of [-1,1])for(const dv of [-1,1]){
      const x=u+du*(w/2-.13),y=v+dv*(l/2-.13);
      block(g,x,y,.18,.18,height([x,y])-.1,e,'cedar');
    }
    block(g,u-w/2+.09,v,.16,l,z+.05,e,'stable');
    for(const du of [-1,1]){
      const x=u+du*(w/2+.25),y=v-l/2-.3,y1=v+l/2+.3;
      quad(g,[x,y,e],[u,y,r],[u,y1,r],[x,y1,e],'roof');
    }
    g.pick=S.index(...E.world([u,v]));return g;
  }
  function enrichment(f){
    const g=group(),[u,v]=f.p,z=height(f.p);
    if(f.kind==='trough'){
      block(g,u,v,f.w,f.l,z-.08,z+.62,'metal');
      block(g,u,v,f.w-.17,f.l-.17,z+.62,z+.64,'water');
    }else if(f.kind==='feeder'){
      for(const du of [-.94,.94])for(const dv of [-.78,.78])
        block(g,u+du,v+dv,.13,.13,z-.08,z+1.22,'cedar');
      block(g,u,v,f.w,f.l,z+.4,z+.88,'stable');
      block(g,u,v,f.w-.18,f.l-.18,z+.88,z+1.06,'hay');
    }else if(f.kind==='logs'||f.kind==='stumps'){
      const log=(a,b,r)=>{
        const axis=BlueprintHouse.unit(BlueprintHouse.sub(b,a)),ref=Math.abs(axis[2])>.9?[1,0,0]:[0,0,1];
        const p=BlueprintHouse.unit(BlueprintHouse.cross(axis,ref)),q=BlueprintHouse.cross(axis,p);
        const at=(end,i)=>end.map((n,k)=>n+r*(Math.cos(i*Math.PI/4)*p[k]+Math.sin(i*Math.PI/4)*q[k]));
        for(let i=0;i<8;i++){
          quad(g,at(a,i),at(a,i+1),at(b,i+1),at(b,i),'cedar');
          face(g,a,at(a,i+1),at(a,i),'hay');face(g,b,at(b,i),at(b,i+1),'hay');
        }
      };
      if(f.kind==='logs'){
        for(const dv of [-.65,.65])log([u-2,v+dv,z+.19],[u+2,v+dv+.45,z+.24],.19);
      }else for(let i=0;i<5;i++){
        const x=u-1.9+i*.95,y=v+.22*Math.sin(i),base=height([x,y]);
        log([x,y,base-.06],[x,y,base+.30+.10*(i%3)],.25);
      }
    }
    g.pick=S.index(...E.world(f.p));return g;
  }
  function makeSpan(a,b,h,gate,style){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),tx=dx/len,ty=dy/len;
    const za=height(a),zb=height(b);
    const p=(s,n,z)=>[a[0]+tx*s-ty*n,a[1]+ty*s+tx*n,za+(zb-za)*s/len+z];
    const rails=group();let pickets;
    function box(g,s0,s1,n0,n1,low,high,mat){
      const foot=[[s0,n0],[s1,n0],[s1,n1],[s0,n1]];
      for(let i=0;i<4;i++){const j=(i+1)%4;quad(g,p(...foot[i],low),p(...foot[j],low),p(...foot[j],high),p(...foot[i],high),mat);}
      quad(g,...foot.map(q=>p(...q,high)),mat);
    }
    const timber=style==='timber';
    box(rails,-.075,.075,-.075,.075,-.15,h+.07,timber?'cedar':'board');
    for(const z of (timber?[.26*h,.55*h,.86*h]:[.32*h,.75*h]))box(rails,0,len,-.05,.02,z,z+.11,gate?'gate':timber?'cedar':'rail');
    if(gate){
      box(rails,.08,len-.08,-.06,.045,h-.12,h,'frame');
      quad(rails,p(.13,.095,.25),p(.13,.095,.38),p(len-.13,.095,h-.13),p(len-.13,.095,h-.26),'frame');
    }
    function detail(){
      if(pickets)return pickets;
      pickets=group();pickets.pick=rails.pick;const count=Math.max(2,Math.round(len/.20));
      for(let i=0;i<count;i++){
        const s=(i+.5)*len/count,half=.047,high=h-(gate?.09:0);
        for(const n of [.03,.06]){
          quad(pickets,p(s-half,n,.10),p(s+half,n,.10),p(s+half,n,high-.11),p(s-half,n,high-.11),'board');
          face(pickets,p(s-half,n,high-.11),p(s+half,n,high-.11),p(s,n,high),'board');
        }
        quad(pickets,p(s+half,.03,.10),p(s+half,.06,.10),p(s+half,.06,high-.11),p(s+half,.03,high-.11),'rail');
      }
      return pickets;
    }
    const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    rails.pick=S.index(...E.world(mid));
    return {mid:[...E.world(mid),(za+zb+h)/2],rails,detail,len,timber};
  }
  function prepare(){
    if(ground)return;
    ground=S.model().ground;
    E.buildings.forEach(b=>meshes.push(b===E.shelter?shelter(b):building(b)));
    HorsePaddock.fixtures.filter(f=>!['wallow','shelter'].includes(f.kind)).forEach(f=>meshes.push(enrichment(f)));
    for(const run of E.runs){
      const {a,b,h,gate}=run,d=Math.hypot(b[0]-a[0],b[1]-a[1]),count=gate?1:Math.ceil(d/2.4);
      const at=i=>a.map((v,k)=>v+(b[k]-v)*i/count);
      for(let i=0;i<count;i++){
        const span=makeSpan(at(i),at(i+1),h,gate,run.style);
        if(run.grazing)span.open=makeSpan(a,E.openLeaf(run),h,gate,run.style);
        spans.push(span);
      }
    }
  }
  function paint(buffer,depth,w,h,project,pxm,exaggeration,options){
    prepare();
    function draw(model){paintHouseMesh(buffer,depth,w,h,project,{...options,model,pick:model.pick});}
    meshes.forEach(draw);
    for(const closed of spans){
      const span=closed.open&&E.gateOpen?closed.open:closed;
      const [x,y]=project(span.mid),pad=pxm*(span.len+2.4*exaggeration);
      if(x< -pad||x>w+pad||y< -pad||y>h+pad)continue;
      draw(span.rails);
      if(!span.timber&&pxm>=3.3)draw(span.detail());
    }
  }
  return {paint};
})();