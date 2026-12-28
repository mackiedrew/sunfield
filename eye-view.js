// Perspective section through the same 2 m cells used by the sightline checks.
// Each column stores the nearest terrain/surface hit before drawing the exact house box.
function renderWindowView(canvas,study,eye,selected,windows){
  const {grid,house,heading,trees,buildings,base}=study;
  const ctx=canvas.getContext('2d'),width=Math.min(900,Math.max(320,Math.round(canvas.clientWidth*1.3)));
  const height=Math.round(width*.40);canvas.width=width;canvas.height=height;
  const distance=Math.max(.1,Math.hypot(selected.x-eye.x,selected.y-eye.y));
  const fx=(selected.x-eye.x)/distance,fy=(selected.y-eye.y)/distance,rx=-fy,ry=fx;
  const halfFov=Math.min(.95,Math.max(.025,12/distance)),focal=width/(2*halfFov);
  const texture=study.aerial?SunfieldOrtho.sampler(focal/distance):null;
  const texel=[0,0,0];
  const horizon=height*.52+focal*(selected.z-eye.z)/distance;
  const frame=ctx.createImageData(width,height),pixels=frame.data,depth=new Float32Array(height),sceneDepth=new Float32Array(height*width);
  const a=heading*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
  const ox=(eye.x-house.x)*co+(eye.y-house.y)*si,oy=-(eye.x-house.x)*si+(eye.y-house.y)*co;
  sceneDepth.fill(-Infinity);const near=.04;
  for(let x=0;x<width;x++){
    const u=(x+.5-width/2)/focal,dx=fx+u*rx,dy=fy+u*ry;
    depth.fill(Infinity);
    for(let y=0;y<height;y++){
      const i=4*(y*width+x),t=y/height;pixels[i]=178+t*55;pixels[i+1]=204+t*32;pixels[i+2]=211+t*15;pixels[i+3]=255;
    }
    let skyline=height;
    WindowSight.traverse(grid,eye,dx,dy,2900,(i,left,right,ownRoof)=>{
      if(right<=near)return;
      const start=Math.max(near,left);
      const raised=!grid.houseMask[i]&&grid.offset[i]>=3&&(grid.roof[i]?buildings&&!ownRoof:trees);
      const z=grid.ground[i]+(raised?grid.offset[i]/4:0);
      const y0=horizon-focal*(z-eye.z)/start,y1=horizon-focal*(z-eye.z)/right;
      const top=Math.max(0,Math.ceil(Math.min(y0,y1)-.5));
      if(top>=skyline)return;
      let red,green,blue;
      if(raised&&grid.roof[i]){red=153;green=142;blue=127;}
      else if(raised){red=65;green=101;blue=70;}
      else{red=150;green=171;blue=125;}
      const tone=.68+.47*(grid.color[4*i+1]/180);
      for(let y=top;y<skyline;y++){
        const slope=(horizon-y-.5)/focal;
        const hit=slope<0&&eye.z+slope*start>z?(z-eye.z)/slope:start;
        const side=hit<=start+.001?.82:1;
        const haze=Math.min(.32,hit/2900);
        const p=4*(y*width+x);
        if(texture && hit>start+.001 && texture(eye.x+dx*hit,eye.y+dy*hit,texel)){
          pixels[p]=texel[0]*(1-haze)+206*haze;
          pixels[p+1]=texel[1]*(1-haze)+219*haze;
          pixels[p+2]=texel[2]*(1-haze)+211*haze;
        }else{
          pixels[p]=red*tone*side*(1-haze)+206*haze;pixels[p+1]=green*tone*side*(1-haze)+219*haze;pixels[p+2]=blue*tone*side*(1-haze)+211*haze;
        }
        depth[y]=hit;sceneDepth[y*width+x]=1/Math.max(near,hit);
      }
      skyline=top;
      if(skyline===0)return false;
    });
  }
  const transform=BlueprintHouse.pose(house,heading,base);
  const project=vertex=>{
    const [x,y,z]=transform.world(vertex),ox=x-eye.x,oy=y-eye.y,d=ox*fx+oy*fy;
    if(d<near)return null;
    return [width/2+focal*(ox*rx+oy*ry)/d,horizon-focal*(z-eye.z)/d,1/d];
  };
  paintHouseMesh(frame,sceneDepth,width,height,project,{selected:selected.id});
  ctx.putImageData(frame,0,0);
  return {distance,bearing:(Math.atan2(fx,-fy)*180/Math.PI+360)%360,fov:2*Math.atan(halfFov)*180/Math.PI};
}
