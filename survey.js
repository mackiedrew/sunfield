// Ground, first-return surface and aerial imagery share a north-up 2 m local grid.
const SunfieldSurvey = (() => {
  const data=SunfieldScan, n=data.width, step=data.step, half=n*step/2;
  const rad=Math.PI/180, R=6378137, cosLat=Math.cos(data.lat*rad), mercY=Math.asinh(Math.tan(data.lat*rad));
  const toLocal=([lat,lon])=>({x:R*cosLat*(lon-data.lon)*rad,y:R*cosLat*(mercY-Math.asinh(Math.tan(lat*rad)))});
  const toLatLng=(x,y)=>[Math.atan(Math.sinh(mercY-y/(R*cosLat)))/rad,data.lon+x/(R*cosLat*rad)];
  const index=(x,y)=>Math.floor((y+half)/step)*n+Math.floor((x+half)/step);
  const covers=point=>{const p=toLocal(point);return Math.hypot(p.x,p.y)<1;};
  const extent=500, spacing=step, width=extent*2/spacing;
  const display=createSurveySurface(n,step,half);
  // A normalized [1,4,1] filter keeps the transition to either side of a shadow narrow.
  const rawCast=new Uint8Array(width*width),rawPlan=new Uint8Array(width*width);
  const softPlan=new Uint8Array(width*width),work=new Uint16Array(width*width);
  function soften(input,output){
    for(let y=0;y<width;y++)for(let x=0;x<width;x++){
      const i=y*width+x;
      work[i]=input[x?i-1:i]+4*input[i]+input[x+1<width?i+1:i];
    }
    for(let y=0;y<width;y++)for(let x=0;x<width;x++){
      const i=y*width+x;
      output[i]=Math.round((work[y?i-width:i]+4*work[i]+work[y+1<width?i+width:i])/36);
    }
  }
  function shadeAt(x,y){
    const u=Math.max(0,Math.min(width-1,(x+extent)/spacing-.5));
    const v=Math.max(0,Math.min(width-1,(y+extent)/spacing-.5));
    const col=Math.floor(u),row=Math.floor(v),fx=u-col,fy=v-row,i=row*width+col;
    const right=col+1<width?1:0,down=row+1<width?width:0;
    return ((1-fy)*((1-fx)*cast[i]+fx*cast[i+right])+fy*((1-fx)*cast[i+down]+fx*cast[i+down+right]))/255;
  }
  let ready=false,ground,offset,roof,color,top,kind,highest,cacheKey='',sunKey='';
  let housePoint,base,loadPromise,layerKey=null;
  const houseCells=[];let houseMask,estateRoofCells=[];
  const plan=document.createElement('canvas');plan.width=plan.height=width;
  const planContext=plan.getContext('2d'),planPixels=planContext.createImageData(width,width);
  const cover=document.createElement('canvas');cover.width=cover.height=width;
  const coverContext=cover.getContext('2d');
  const cast=new Uint8Array(width*width), dxCache=new Float64Array(251),dyCache=new Float64Array(251);
  async function decode(mime,bits){
    const image=new Image();image.src='data:image/'+mime+';base64,'+bits;await image.decode();
    if(image.width!==n||image.height!==n)throw Error('Invalid survey dimensions');
    const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');
    g.drawImage(image,0,0);return g.getImageData(0,0,n,n).data;
  }
  function load(){
    if(!loadPromise)loadPromise=Promise.all([decode('png',data.heights),decode('jpeg',data.color)]).then(([pixels,ortho])=>{
      const len=n*n;houseMask=new Uint8Array(len);ground=new Float32Array(len);offset=new Uint8Array(len);roof=new Uint8Array(len);color=ortho;
      top=new Float32Array(len);kind=new Uint8Array(len);
      for(let i=0;i<len;i++){
        ground[i]=((pixels[4*i]&127)*256+pixels[4*i+1])/10;
        roof[i]=pixels[4*i]>>7;offset[i]=pixels[4*i+2];
      }
      estateRoofCells=EstatePlan.prepare(ground,offset,roof);
      ready=true;
    }).catch(e=>{loadPromise=null;throw e;});
    return loadPromise;
  }
  function geometry(state){
    const key=[...state.house,state.heading,state.trees,state.buildings].join(',');
    if(cacheKey===key)return;
    for(const cell of houseCells)houseMask[cell.i]=0;
    cacheKey=key;sunKey='';highest=-Infinity;
    const layers=Number(state.trees)+2*Number(state.buildings);
    if(layerKey!==layers){
      for(let i=0;i<top.length;i++){
        const raised=roof[i]!==2&&(roof[i]?state.buildings:state.trees)&&offset[i]>=3;
        kind[i]=raised?(roof[i]?2:1):0;
        top[i]=ground[i]+(raised?offset[i]/4:0);
      }
      display.rebuild(top,kind);
      for(const i of estateRoofCells){top[i]=ground[i]+offset[i]/4;kind[i]=4;}
      layerKey=layers;
    }else{
      // Moving one building only changes the cells that held its old footprint.
      for(const cell of houseCells){top[cell.i]=cell.z;kind[cell.i]=cell.kind;}
    }
    houseCells.length=0;
    housePoint=toLocal(state.house);const h=housePoint,a=state.heading*rad,co=Math.cos(a),si=Math.sin(a);
    base=ground[index(h.x,h.y)];
    const pose=BlueprintHouse.pose(h,state.heading,base);
    const centerX=Math.floor((h.x+half)/step),centerY=Math.floor((h.y+half)/step);
    for(let row=centerY-18;row<=centerY+18;row++)for(let col=centerX-18;col<=centerX+18;col++){
      const x=(col+.5)*step-half,y=(row+.5)*step-half,i=row*n+col;
      const [lx,ly]=pose.local([x,y]);
      if(!BlueprintHouse.underStructure(lx,ly))continue;
      const roofHit=BlueprintHouse.hit([lx,ly,20],[0,0,-1]);
      if(!roofHit)continue;
      houseCells.push({i,z:top[i],kind:kind[i]});houseMask[i]=1;
      top[i]=base+20-roofHit.t;kind[i]=3;
    }
    const layer=coverContext.createImageData(width,width);
    for(let row=0;row<width;row++)for(let col=0;col<width;col++){
      const x=(col+.5)*spacing-extent,y=(row+.5)*spacing-extent;
      if(x*x+y*y>extent*extent)continue;
      const i=index(x,y),k=kind[i],p=4*(row*width+col);
      if(k===1)layer.data.set([80,119,81,126],p);
      else if(k===2)layer.data.set([153,126,96,215],p);
    }
    coverContext.putImageData(layer,0,0);
    for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
      const i=y*n+x;
      if(top[i]>highest)highest=top[i];
    }
  }
  // March toward the sun at 2 m intervals. The downloaded buffer covers 500 m beyond every study point.
  let climb=0,limit=0,sx=0,sy=0,sz=0;
  function ray(x,y,receiver){
    const gx=(x+half)/step,gy=(y+half)/step;
    const max=Math.min(limit,Math.ceil((highest-receiver)/climb));
    for(let k=1;k<=max;k++){
      const i=Math.floor(gy+dyCache[k])*n+Math.floor(gx+dxCache[k]);
      const beam=receiver+.25+k*climb;
      if(ground[i]>beam)return 1;
      if(top[i]>beam)return kind[i]+1;
    }
    return 0;
  }
  function lighting(state){
    geometry(state);
    const {azimuth,elevation}=state.sun,key=azimuth+','+elevation;
    if(key===sunKey)return;
    sunKey=key;
    const az=azimuth*rad,el=elevation*rad,cosEl=Math.cos(el);
    sx=Math.sin(az)*cosEl;sy=-Math.cos(az)*cosEl;sz=Math.sin(el);
    climb=step*Math.tan(el);limit=elevation>0?Math.floor(500/step):0;
    for(let k=1;k<=limit;k++){dxCache[k]=k*Math.sin(az);dyCache[k]=-k*Math.cos(az);}
    const pixels=planPixels.data;
    for(let row=0;row<width;row++)for(let col=0;col<width;col++){
      const x=(col+.5)*spacing-extent,y=(row+.5)*spacing-extent,p=row*width+col,i=index(x,y);
      if(x*x+y*y>extent*extent || !limit){rawCast[p]=0;rawPlan[p]=0;continue;}
      rawCast[p]=ray(x,y,top[i])?255:0;
      rawPlan[p]=kind[i]!==0?255:rawCast[p];
    }
    soften(rawCast,cast);soften(rawPlan,softPlan);
    for(let row=0;row<width;row++)for(let col=0;col<width;col++){
      const p=row*width+col,x=(col+.5)*spacing-extent,y=(row+.5)*spacing-extent;
      pixels[4*p]=29;pixels[4*p+1]=46;pixels[4*p+2]=68;
      pixels[4*p+3]=x*x+y*y<=extent*extent?Math.round(softPlan[p]*129/255):0;
    }
    planContext.putImageData(planPixels,0,0);
  }
  function sample(point,sun){
    const {x,y}=toLocal(point);
    if(Math.hypot(x,y)>extent || !ready)return null;
    const i=index(x,y),k=kind[i],above=top[i]-ground[i];
    let light='Sun below horizon';
    if(sun.elevation>0){
      if(k>=2)light='Building footprint';
      else if(k===1)light='Canopy / surface shade';
      else light=['Direct sun','Terrain shadow','Canopy / surface shadow','Building shadow','House shadow','Barn / stable shadow'][ray(x,y,ground[i])];
    }
    return {light,elevation:ground[i],above,kind:k};
  }
  function model(){
    return {ground,top,kind,display,color,cast,sx,sy,sz,housePoint,base,roof,offset,houseMask,highest};
  }
  return {load,ready:()=>ready,covers,toLocal,toLatLng,index,shadeAt,lighting,sample,model,plan,cover,n,step,half,extent};
})();
