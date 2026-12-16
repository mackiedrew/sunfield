// Bearings and ground elevations are in the same site-fixed frame as the lidar.
const EstateMesh=(()=>{
  const E=EstatePlan,S=SunfieldSurvey;
  const materials={barn:[159,76,59],stable:[169,135,93],foundation:[132,126,112],roof:[64,76,78],
    edge:[228,222,198],frame:[248,244,223],board:[255,250,233],rail:[221,222,202],
    opening:[56,55,46],door:[122,77,51],glass:[94,127,131]};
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
  function makeSpan(a,b,h,gate){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),tx=dx/len,ty=dy/len;
    const za=height(a),zb=height(b);
    const p=(s,n,z)=>[a[0]+tx*s-ty*n,a[1]+ty*s+tx*n,za+(zb-za)*s/len+z];
    const rails=group();let pickets;
    function box(g,s0,s1,n0,n1,low,high,mat){
      const foot=[[s0,n0],[s1,n0],[s1,n1],[s0,n1]];
      for(let i=0;i<4;i++){const j=(i+1)%4;quad(g,p(...foot[i],low),p(...foot[j],low),p(...foot[j],high),p(...foot[i],high),mat);}
      quad(g,...foot.map(q=>p(...q,high)),mat);
    }
    box(rails,-.075,.075,-.075,.075,-.15,h+.07,'board');
    for(const z of [.32*h,.75*h])box(rails,0,len,-.05,.02,z,z+.11,'rail');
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
    return {mid:[...E.world(mid),(za+zb+h)/2],rails,detail,len};
  }
  function prepare(){
    if(ground)return;
    ground=S.model().ground;
    E.buildings.forEach(b=>meshes.push(building(b)));
    for(const run of E.runs){
      const {a,b,h,gate}=run,d=Math.hypot(b[0]-a[0],b[1]-a[1]),count=gate?1:Math.ceil(d/2.4);
      const at=i=>a.map((v,k)=>v+(b[k]-v)*i/count);
      for(let i=0;i<count;i++)spans.push(makeSpan(at(i),at(i+1),h,gate));
    }
  }
  function paint(buffer,depth,w,h,project,pxm,exaggeration,options){
    prepare();
    function draw(model){paintHouseMesh(buffer,depth,w,h,project,{...options,model,pick:model.pick});}
    meshes.forEach(draw);
    for(const span of spans){
      const [x,y]=project(span.mid),pad=pxm*(span.len+2.4*exaggeration);
      if(x< -pad||x>w+pad||y< -pad||y>h+pad)continue;
      draw(span.rails);
      if(pxm>=3.3)draw(span.detail());
    }
  }
  return {paint};
})();