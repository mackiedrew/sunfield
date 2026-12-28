// A display mesh independent of the measured grid used by solar and privacy rays.
function createSurveySurface(n,step,half) {
  const count=n*n, surface=new Float32Array(count), type=new Uint8Array(count);
  const normalX=new Float32Array(count),normalY=new Float32Array(count);
  function rebuild(raw,kinds) {
    type.set(kinds);surface.set(raw);
    // Filter within the same material. A steep height change gets less weight,
    // so isolated canopy peaks and the outlines of roofs survive the filter.
    for (let y=1;y<n-1;y++) for (let x=1;x<n-1;x++) {
      const i=y*n+x, kind=type[i], z=raw[i];
      const tolerance=kind===1?3:kind===2?.8:1.2;
      let sum=z*4, weight=4;
      for (let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
        if (!dx && !dy) continue;
        const j=i+dy*n+dx;
        if (type[j]!==kind) continue;
        const diff=(raw[j]-z)/tolerance, w=(dx&&dy?.5:1)/(1+diff*diff);
        sum+=w*raw[j];weight+=w;
      }
      surface[i]=sum/weight;
    }
    for (let y=1;y<n-1;y++) for (let x=1;x<n-1;x++) {
      const i=y*n+x,roof=type[i]===2;
      const at=j=>(type[j]===2)===roof?surface[j]:surface[i];
      normalX[i]=(at(i+1)-at(i-1))/(2*step);
      normalY[i]=(at(i+n)-at(i-n))/(2*step);
    }
  }
  function sample(x,y,out) {
    const gx=(x+half)/step-.5,gy=(y+half)/step-.5;
    const col=Math.floor(gx),row=Math.floor(gy),fx=gx-col,fy=gy-row;
    const a=row*n+col,b=a+1,c=a+n,d=c+1,i=a+(fx>=.5?1:0)+(fy>=.5?n:0);
    let wa=(1-fx)*(1-fy),wb=fx*(1-fy),wc=(1-fx)*fy,wd=fx*fy;
    const roof=type[i]===2;
    if ((type[a]===2)!==roof || (type[b]===2)!==roof || (type[c]===2)!==roof || (type[d]===2)!==roof) {
      // Re-normalize on the selected side of a roof outline to retain vertical walls.
      if ((type[a]===2)!==roof) wa=0;
      if ((type[b]===2)!==roof) wb=0;
      if ((type[c]===2)!==roof) wc=0;
      if ((type[d]===2)!==roof) wd=0;
      const inv=1/(wa+wb+wc+wd);
      wa*=inv;wb*=inv;wc*=inv;wd*=inv;
    }
    out.i=i;out.kind=type[i];
    out.z=wa*surface[a]+wb*surface[b]+wc*surface[c]+wd*surface[d];
    out.nx=wa*normalX[a]+wb*normalX[b]+wc*normalX[c]+wd*normalX[d];
    out.ny=wa*normalY[a]+wb*normalY[b]+wc*normalY[c]+wd*normalY[d];
    return out;
  }
  return {rebuild,sample};
}
