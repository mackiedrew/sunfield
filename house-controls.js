// Direct manipulation of the house in the orthographic site view.
function createHouseControls(canvas,state,inPlacementMode,onPose) {
  const survey=SunfieldSurvey,rad=Math.PI/180;
  const tools=document.getElementById('house-handles'),move=document.getElementById('house-grip'),turn=document.getElementById('house-turn');
  let view=null,gesture=null;
  function local(e){
    const bounds=canvas.getBoundingClientRect();
    return {x:e.clientX-bounds.left,y:e.clientY-bounds.top};
  }
  function position(node,x,y){
    node.style.left=x+'px';node.style.top=y+'px';
  }
  function paint(ctx,projection,roof,point,base,hitHouse){
    view={...projection,roof,point,base,hitHouse};
    tools.hidden=inPlacementMode();
    if(tools.hidden)return;
    const {co,si,up,pxm}=view,a=state.heading*rad;
    const frontX=Math.sin(a),frontY=-Math.cos(a);
    const dx=frontX*co+frontY*si,dy=(-frontX*si+frontY*co)*up;
    const norm=Math.hypot(dx,dy),radius=Math.max(50,4*pxm*norm+34);
    const hx=roof.x+radius*dx/norm,hy=roof.y+radius*dy/norm;
    ctx.strokeStyle='#213c30';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(roof.x,roof.y);ctx.lineTo(hx,hy);ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='#ffcc75';ctx.stroke();
    ctx.beginPath();ctx.arc(roof.x,roof.y,5,0,Math.PI*2);ctx.fillStyle='#f7b65a';ctx.fill();ctx.strokeStyle='#263f31';ctx.stroke();
    position(turn,hx,hy);
    turn.setAttribute('aria-valuenow',String(state.heading));
    turn.setAttribute('aria-valuetext',state.heading+' degrees clockwise from north');
    const labelSide=hy>roof.y+10?-1:1;
    const bodyDrop=6*pxm*view.lift*view.exaggeration;
    position(move,roof.x,roof.y+labelSide*(Math.max(12,7.22*pxm*up)+18+(labelSide>0?bodyDrop:0)));
    move.hidden=!state.labels;
  }
  function target(e){
    if(!view||tools.hidden||inPlacementMode())return null;
    if(e.currentTarget===turn)return 'rotate';
    if(e.currentTarget===move)return 'move';
    if(e.shiftKey)return null;
    const p=local(e);
    return Math.hypot(p.x-view.roof.x,p.y-view.roof.y)<=13||view.hitHouse(p)?'move':null;
  }
  function bearing(p,v){
    const across=p.x-v.roof.x,deep=(p.y-v.roof.y)/v.up;
    return Math.atan2(v.co*across-v.si*deep,-v.si*across-v.co*deep)/rad;
  }
  function begin(e){
    const mode=target(e);
    if(!mode)return false;
    const p=local(e);
    gesture={mode,view,origin:p,heading:state.heading,house:[...state.house],angle:bearing(p,view),dragged:false};
    return true;
  }
  function bounded(x,y){
    const k=Math.min(1,(survey.extent-.001)/(Math.hypot(x,y)||1));
    return {x:x*k,y:y*k};
  }
  function drag(e){
    if(!gesture)return false;
    const s=gesture,v=s.view,p=local(e),dx=p.x-s.origin.x,dy=p.y-s.origin.y;
    if(!s.dragged&&Math.hypot(dx,dy)<3)return true;
    s.dragged=true;
    if(s.mode==='rotate'){
      if(Math.hypot(p.x-v.roof.x,p.y-v.roof.y)<7)return true;
      state.heading=(Math.round(s.heading+bearing(p,v)-s.angle)%360+360)%360;
    }else{
      // Invert the camera projection at the grabbed elevation. Correct the depth
      // against bare ground so crossing a hill keeps the roof under the pointer.
      const ground=survey.model().ground,across=dx/v.pxm;
      let dz=0,next=v.point;
      for(let pass=0;pass<6;pass++){
        const deep=(dy/v.pxm+dz*v.lift*v.exaggeration)/v.up;
        next=bounded(v.point.x+v.co*across-v.si*deep,v.point.y+v.si*across+v.co*deep);
        const height=ground[survey.index(next.x,next.y)]-v.base;
        if(Math.abs(height-dz)<.05)break;
        dz+=(height-dz)*.7;
      }
      state.house=survey.toLatLng(next.x,next.y);
    }
    onPose(false);return true;
  }
  function end(cancel){
    if(!gesture)return false;
    const s=gesture;gesture=null;
    if(s.dragged){
      if(cancel){state.house=s.house;state.heading=s.heading;}
      onPose(true);
    }
    return true;
  }
  function key(e){
    if(!view||inPlacementMode()||gesture||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    const positive=e.key==='ArrowRight'||e.key==='ArrowUp';
    if(e.currentTarget===turn){
      state.heading=(state.heading+(positive?1:-1)*(e.shiftKey?15:1)+360)%360;
    }else{
      const h=survey.toLocal(state.house),step=e.shiftKey?10:1;
      const p=bounded(h.x+step*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),h.y+step*((e.key==='ArrowDown')-(e.key==='ArrowUp')));
      state.house=survey.toLatLng(p.x,p.y);
    }
    onPose(true);
  }
  for(const grip of [move,turn])grip.addEventListener('keydown',key);
  return {paint,target,begin,drag,end,handles:[move,turn],editing:()=>!!gesture?.dragged};
}
