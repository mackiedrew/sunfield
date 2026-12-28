// Local coordinates are metres east, south and up. Window geometry follows the house.
const WindowSight = (() => {
  const {walls,targets:layout,valid:validWindow}=BlueprintHouse;
  function insideHouse(p,home,heading){
    const [x,y]=BlueprintHouse.pose(home,heading).local([p.x,p.y]);return BlueprintHouse.covers(x,y);
  }
  // Visit every crossed cell in distance order, including narrow crossings at grid corners.
  function traverse(grid,origin,dx,dy,end,visit){
    const step=grid.step,n=grid.n,half=grid.half;
    let col=Math.floor((origin.x+half)/step),row=Math.floor((origin.y+half)/step);
    const ix=Math.sign(dx),iy=Math.sign(dy);
    const stepX=ix?step/Math.abs(dx):Infinity,stepY=iy?step/Math.abs(dy):Infinity;
    let nextX=ix?((col+(ix>0?1:0))*step-half-origin.x)/dx:Infinity;
    let nextY=iy?((row+(iy>0?1:0))*step-half-origin.y)/dy:Infinity;
    let d=0,ownRoof=!!grid.roof[row*n+col];
    while(d<end&&col>=0&&row>=0&&col<n&&row<n){
      const id=row*n+col,exit=Math.min(end,nextX,nextY);
      if(!grid.roof[id])ownRoof=false;
      if(exit>d&&visit(id,d,exit,ownRoof)===false)break;
      if(exit>=end)break;
      const crossX=nextX<=nextY,crossY=nextY<=nextX;
      if(crossX){col+=ix;nextX+=stepX;}
      if(crossY){row+=iy;nextY+=stepY;}
      d=exit;
    }
  }
  function trace(grid,eye,target,trees,buildings){
    const vx=target.x-eye.x,vy=target.y-eye.y,length=Math.hypot(vx,vy);
    const dz=(target.z-eye.z)/length;let hard='',vegetation=false;
    traverse(grid,eye,vx/length,vy/length,length,(i,d0,d1,ownRoof)=>{
      const beam=eye.z+dz*(dz<0?d1:d0), ground=grid.ground[i];
      if(ground>=beam){hard='Terrain';return false;}
      if(grid.houseMask?.[i]||grid.offset[i]<3||ground+grid.offset[i]/4<beam)return;
      if(grid.roof[i]){
        if(buildings&&!ownRoof){hard='Building';return false;}
      }else if(trees)vegetation=true;
    });
    return hard||(vegetation?'Canopy':'Clear');
  }
  function check(grid,eye,w,trees,buildings){
    if((eye.x-w.x)*w.nx+(eye.y-w.y)*w.ny<=.001)return {status:'Faces away',clear:0,canopy:0,counts:{}};
    const counts={Clear:0,Canopy:0,Terrain:0,Building:0,House:0};
    for(const u of [-.45,0,.45])for(const v of [-.45,0,.45]){
      const target={x:w.x+w.tx*w.width*u,y:w.y+w.ty*w.width*u,z:w.z+w.height*v};
      const start=grid.pose.local([eye.x,eye.y,eye.z]),end=grid.pose.local([target.x,target.y,target.z]);
      const vector=BlueprintHouse.sub(end,start),len=Math.hypot(...vector);
      const self=BlueprintHouse.path(start,BlueprintHouse.unit(vector),len-.015);
      counts[self.face?'House':trace(grid,eye,target,trees,buildings)]++;
    }
    const clear=counts.Clear,canopy=counts.Canopy;
    return {status:clear===9?'Visible':clear?'Partial':canopy?'Canopy-screened':'Blocked',clear,canopy,counts};
  }
  const swatches={'Visible':'#b34c22','Partial':'#ae681a','Canopy-screened':'#427452','Blocked':'#63717b','Faces away':'#738080'};
  return {walls,layout,validWindow,insideHouse,traverse,trace,check,swatches};
})();