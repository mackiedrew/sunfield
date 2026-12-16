const SunfieldTerrain = (() => {
  const {left,top,width,data}=SunfieldElevationData;
  const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  const grid=new DataView(raw.buffer), step=40075016.686*Math.cos(45.504562*Math.PI/180)/2**21;
  const at=(x,y)=>grid.getInt16(2*(y*width+x),true)/10;
  function height(x,y) {
    const i=Math.floor(x),j=Math.floor(y);
    if (i<0||j<0||i+1>=width||j+1>=width) return null;
    const fx=x-i,fy=y-j;
    return (at(i,j)*(1-fx)+at(i+1,j)*fx)*(1-fy)+(at(i,j+1)*(1-fx)+at(i+1,j+1)*fx)*fy;
  }
  function blocked(x,y,sun) {
    const h=height(x,y);
    if (h===null) return null;
    if (sun.elevation<=0) return true;
    const angle=sun.azimuth*Math.PI/180,dx=Math.sin(angle),dy=-Math.cos(angle);
    const rise=Math.tan(sun.elevation*Math.PI/180)*step;
    for(let n=1;n*step<=500;n++){
      const next=height(x+dx*n,y+dy*n);
      if(next===null) break;
      if(next>h+n*rise) return true;
    }
    return false;
  }
  // Store contour segments once in grid coordinates. Each cell edge is linearly interpolated.
  const contours=new Path2D(), major=new Path2D();
  for(let y=0;y<width-1;y++) for(let x=0;x<width-1;x++){
    const v=[at(x,y),at(x+1,y),at(x+1,y+1),at(x,y+1)], corners=[[0,0],[1,0],[1,1],[0,1]];
    for(let z=Math.ceil(Math.min(...v)/2)*2;z<=Math.max(...v);z+=2){
      const hits=[];
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        if((v[i]<z)===(v[j]<z)) continue;
        const t=(z-v[i])/(v[j]-v[i]);
        hits.push([x+corners[i][0]+t*(corners[j][0]-corners[i][0]),y+corners[i][1]+t*(corners[j][1]-corners[i][1])]);
      }
      for(let i=1;i<hits.length;i+=2){
        const path=z%10===0?major:contours;
        path.moveTo(...hits[i-1]);path.lineTo(...hits[i]);
      }
    }
  }
  let shadowKey='',shadowMap;
  function shadowRaster(sun,center) {
    const key=[sun.azimuth,sun.elevation,center.x,center.y].join(',');
    if(key===shadowKey) return shadowMap;
    const radius=Math.ceil(500/step), cx=Math.round(center.x-left),cy=Math.round(center.y-top);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=2*radius+1;
    const ctx=canvas.getContext('2d'), pixels=ctx.createImageData(canvas.width,canvas.height);
    for(let y=-radius;y<=radius;y++) for(let x=-radius;x<=radius;x++){
      if(Math.hypot(x,y)*step>500 || !blocked(cx+x,cy+y,sun)) continue;
      const i=4*((y+radius)*canvas.width+x+radius);
      pixels.data[i]=29;pixels.data[i+1]=48;pixels.data[i+2]=71;pixels.data[i+3]=140;
    }
    ctx.putImageData(pixels,0,0);
    shadowKey=key;shadowMap={canvas,x:left+cx-radius-.5,y:top+cy-radius-.5};
    return shadowMap;
  }
  return {left,top,width,step,blocked,height,contours,major,shadowRaster};
})();
