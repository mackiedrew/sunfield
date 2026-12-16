// Dimensions in estate metres. The surveyed outer paddock fixes the size of the reference layout.
const HorsePaddock=(()=>{
  const dryLot=[[-15,44],[2.4,44],[2.4,85],[-12,85],[-15,76],[-17,64],[-16,52]];
  // Each cross-section describes the two sides of the pasture inside the loop track.
  const sections=[[46,-43,-29],[50,-47,-24],[60,-46,-25],[72,-48,-24],[82,-48,-21],[92,-46,-14],
    [104,-47,-6],[123,-49,-5],[137,-48,-8],[147,-49,-7],[163,-48,-5.5],[181,-51,-7],
    [197,-50,-6],[214,-51,-5],[230,-50,-6],[238,-47,-9]];
  const divides=[0,5,9,12,15];
  const plots=[
    {name:'Scenic meadow',color:'#7b995a',label:[-35,71]},
    {name:'Pasture B',color:'#8ba660',label:[-28,120]},
    {name:'Pasture C',color:'#789751',label:[-29,173]},
    {name:'Pasture D',color:'#99aa69',label:[-28,218]}
  ];
  plots.forEach((p,i)=>{
    const rows=sections.slice(divides[i],divides[i+1]+1);
    p.poly=[...rows.map(([v,l])=>[l,v]),...rows.reverse().map(([v,l,r])=>[r,v])];
  });
  const bends=[[-39,42],[-24,42],[-20,46],[-19.6,52],[-21,62],[-20,74],[-17,82],[-13,88],
    [-8,94],[-2,103],[-1.4,124],[-3,136],[-2.7,149],[-1.2,164],[-2.5,181],[-1.8,197],
    [-1.2,214],[-2,231],[-4,242],[-15,243],[-42,244],[-53.5,243],[-54,232],[-54,215],
    [-54,196],[-54,181],[-52,163],[-52.5,148],[-52,136],[-52,124],[-51,104],
    [-50.5,92],[-51.5,81],[-51.5,71],[-50.5,60],[-50.5,50],[-48,42]];
  const track=[];
  bends.forEach((b,i)=>{
    const a=bends[(i+bends.length-1)%bends.length],c=bends[(i+1)%bends.length];
    for(let j=0;j<10;j++){
      const t=j/10,q=1-t;
      track.push(b.map((v,k)=>q*q*(a[k]+v)/2+2*q*t*v+t*t*(v+c[k])/2));
    }
  });
  const fixtures=[
    {kind:'shelter',p:[-6,73],w:4,l:6},{kind:'trough',p:[-9,62],w:1.25,l:3},
    {kind:'feeder',p:[-7.5,80],w:2.6,l:2.1},{kind:'logs',p:[-34,125],w:4,l:2},
    {kind:'stumps',p:[-27,177],w:4.2,l:1},{kind:'wallow',p:[-33,222],w:7,l:4}
  ];
  function surfaces(ctx,path){
    function fill(poly,color){path(ctx,poly);ctx.fillStyle=color;ctx.fill();}
    for(const p of plots){
      ctx.globalAlpha=.58;fill(p.poly,p.color);
      ctx.strokeStyle='#657347';ctx.lineWidth=.38;ctx.stroke();
    }
    ctx.globalAlpha=.88;fill(dryLot,'#c2a376');
    ctx.globalAlpha=1;path(ctx,track);ctx.lineJoin='round';
    ctx.strokeStyle='#897b5c';ctx.lineWidth=3.9;ctx.stroke();
    ctx.strokeStyle='#d0b68b';ctx.lineWidth=3.4;ctx.stroke();
    for(const {kind,p:[u,v],w,l} of fixtures){
      if(kind==='wallow'||kind==='stumps'||kind==='logs'){
        ctx.fillStyle=kind==='wallow'?'#cbb38b':'#937859';
        ctx.beginPath();ctx.ellipse(u,v,w/2,l/2,0,0,2*Math.PI);ctx.fill();
      }else{
        ctx.fillStyle={shelter:'#697b71',feeder:'#987654',trough:'#6e9ea1'}[kind];
        ctx.fillRect(u-w/2,v-l/2,w,l);
      }
    }
  }
  return {sections,divides,plots,track,dryLot,fixtures,surfaces};
})();