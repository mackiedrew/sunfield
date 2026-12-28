// Interpolate sunlight transmission on a triangle in model coordinates. The cache
// follows the sun and house pose and can be reused when only the camera moves.
function surfaceSunlight(face,trace){
  const length=Math.max(Math.hypot(...face.e),Math.hypot(...face.f),
    Math.hypot(...face.e.map((v,k)=>v-face.f[k])));
  const divisions=Math.min(24,Math.max(1,Math.ceil(length/.65))),stride=divisions+1;
  const samples=new Float32Array(stride*stride).fill(-1);
  function sample(i,j){
    const index=i*stride+j;
    if(samples[index]<0){
      // Sample just inside each face to avoid ambiguous hits at shared edges.
      const u=.9997*i/divisions+.0001,v=.9997*j/divisions+.0001;
      const point=face.a.map((a,k)=>a+u*face.e[k]+v*face.f[k]);
      samples[index]=trace(point);
    }
    return samples[index];
  }
  return (u,v)=>{
    const x=Math.max(0,Math.min(1,u))*divisions,y=Math.max(0,Math.min(1-u,v))*divisions;
    const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j;
    if(i+j>=divisions)return sample(i,j);
    if(fx+fy<=1||i+j+1===divisions)
      return (1-fx-fy)*sample(i,j)+fx*sample(i+1,j)+fy*sample(i,j+1);
    return (fx+fy-1)*sample(i+1,j+1)+(1-fy)*sample(i+1,j)+(1-fx)*sample(i,j+1);
  };
}
// Rasterize the same triangles used by the daylight and sightline intersection routines.
// Projection returns screen coordinates and depth. A positive, larger depth is closer.
function paintHouseMesh(buffer,depth,width,height,project,options={}){
  const pixels=buffer.data,house=BlueprintHouse,light=options.light||[-.35,-.35,.86];
  for(const f of house.faces){
    if(f.level==='BASE'&&!options.basement)continue;
    const verts=[project(f.a),project(f.b),project(f.c)];
    if(verts.some(p=>!p))continue;
    const [a,b,c]=verts;
    const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(width-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(height-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx;
    if(x0>x1||y0>y1||Math.abs(det)<.001)continue;
    let rgb=house.materials[f.material];
    if(options.selected&&f.id===options.selected)rgb=[248,185,72];
    const ambient=options.night?.42:.66;
    const direct=options.night?0:.40*Math.abs(house.dot(light,f.n));
    let sunlight=null;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const ux=x+.5-a[0],uy=y+.5-a[1],v=(ux*cy-uy*cx)/det,w=(bx*uy-by*ux)/det;
      if(v<0||w<0||v+w>1)continue;
      const z=a[2]+v*(b[2]-a[2])+w*(c[2]-a[2]),i=y*width+x;
      if(z<depth[i]-.000001)continue;
      if(options.sunlight&&!sunlight)sunlight=options.sunlight(f);
      const lit=ambient+direct*(sunlight?sunlight(v,w):1);
      depth[i]=z;pixels[i*4]=rgb[0]*lit;pixels[i*4+1]=rgb[1]*lit;pixels[i*4+2]=rgb[2]*lit;pixels[i*4+3]=255;
      if(options.picks)options.picks[i]=options.pick;
    }
  }
}