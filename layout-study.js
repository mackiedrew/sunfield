(() => {
  const L=HouseLayouts,S=OrientationStudy,dlg=el('layout-dialog'),form=el('layout-form');
  const fields=['glass','porch','target','tower'];
  const names={glass:{none:'No conservatory',attached:'Full-height attached',low:'Low attached',offset:'Set-back conservatory'},
    porch:{none:'No gazebo',close:'Porch-side gazebo',garden:'Garden gazebo',drive:'Drive-side gazebo'},
    tower:{original:'Original tower',small:'Tower +1 ft',in:'Tower −0.45 m',out:'Tower +0.90 m'}};
  const body=[createBlueprintHouse.toString(),adaptLayoutWindows.toString(),createDaylightKernel.toString(),'('+orientationWorker.toString()+')()'].join(';\n');
  const url=URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
  let generation=0,worker,rows=[],chosen,frames,weights,mapSearching=false;
  const references=new Map();
  for(const k of fields)for(const [v,name] of Object.entries(L.labels[k]))el('layout-'+k).add(new Option(name,v));
  function options(){return Object.fromEntries(fields.map(k=>[k,el('layout-'+k).value]));}
  function road(){
    const along=SunfieldSurvey.toLocal(state.placementAnchor);
    return L.roadHeading(along,el('layout-road').value);
  }
  function bearings(){
    const direct=road().bearing;
    return [...new Set([direct,L.towardEast(direct,15),L.towardEast(direct,30)])];
  }
  function draw(plan,c,title){
    const svg=el('layout-plan'),NS='http://www.w3.org/2000/svg';svg.replaceChildren();
    function polygon(p,color,stroke='#536c60'){
      const a=document.createElementNS(NS,'polygon');a.setAttribute('points',p.map(v=>v.join(',')).join(' '));
      a.setAttribute('fill',color);a.setAttribute('stroke',stroke);a.setAttribute('stroke-width','.11');svg.append(a);
    }
    plan.outline.decks.forEach(p=>polygon(p,'#c6ab86'));
    plan.outline.pavilions.forEach(p=>polygon(p.poly,'#8a9679'));
    const garage=plan.outline.garage;
    polygon(garage.poly,'#718389');
    for(const [start,end] of garage.doors){
      const x=garage.poly[0][0],mark=document.createElementNS(NS,'line');
      for(const [k,v] of Object.entries({x1:x,y1:start,x2:x,y2:end,stroke:'#ecf4e5','stroke-width':.36}))mark.setAttribute(k,v);
      svg.append(mark);
    }
    plan.MAIN.zones.forEach(z=>polygon(z.poly,z.kind==='core'?'#f6f0de':'#94c9c6'));
    const target=plan.MAIN.rooms.find(r=>r.name===(c.target==='tur'?'Turret sitting room':'Study'));
    polygon(target.poly,'#eac782');for(const w of plan.MAIN.walls){
      if(w.shared)continue;const l=document.createElementNS(NS,'line');
      for(const [k,v] of Object.entries({x1:w.a[0],y1:w.a[1],x2:w.b[0],y2:w.b[1],stroke:'#5e7064','stroke-width':w.external?.13:.075}))l.setAttribute(k,v);svg.append(l);
    }
    const dims=L.clearRectangle(target.poly),area=L.towerArea(plan,c.target);
    el('layout-area').textContent=target.name+' · '+Math.round(area)+' ft² · clear rectangle ≈ '+dims[0].toFixed(1)+' × '+dims[1].toFixed(1)+' ft';
    el('layout-preview-title').textContent=title;
    svg.setAttribute('aria-label',['Detached three-bay garage on the drive side',L.labels.glass[c.glass],L.labels.porch[c.porch],L.labels.target[c.target],L.labels.tower[c.tower]].join(', '));
  }
  function candidates(c){
    const list=[],seen=new Set();
    function add(name,v,reference=false){
      const id=fields.map(k=>v[k]).join('/');
      if(!seen.has(id)){seen.add(id);list.push({name,config:{...v},reference});}
    }
    add('Original tower · no conservatory',{...L.presets.core,porch:c.porch,target:c.target},true);
    add('Selected layout',c);
    add('Compact layout',{...L.presets.attached,porch:c.porch,target:c.target});
    for(const k of ['glass','tower']){
      for(const v of Object.keys(names[k]))if(v!==c[k]&&v!=='none')add(names[k][v],{...c,[k]:v});
    }
    for(const entry of list)entry.selected=fields.every(k=>c[k]===entry.config[k]);
    return list;
  }
  function halt(){
    generation++;worker?.terminate();worker=null;el('layout-progress').hidden=true;
    if(mapSearching){mapSearching=false;mapStatus('');}
  }
  function mapStatus(text){
    const status=el('map-placement-status');status.textContent=text;status.hidden=!text;
  }
  function invalidate(){
    halt();chosen=null;rows=[];references.clear();el('layout-output').hidden=true;
    const c=options(),r=road(),covered=SunfieldSurvey.covers(state.center);
    draw(L.build(CoreHousePlan,c),c,'Proposed main floor');
    el('layout-location').textContent=covered?el('layout-road').value+' · '+Math.round(r.distance)+' m from proposed pin · '+bearings().map(b=>b+'°').join(' / ')+' true · search radius 4 m':'Road comparisons are available at the original survey site.';
    form.querySelector('button').disabled=!covered;
    el('layout-status').textContent=covered?'Compare layouts and nearby positions.':'Choose Original house site under Study location.';
  }
  function comparisonPrefs(){
    try{const p=JSON.parse(localStorage.getItem('sunfield-orientation-preferences-v1'));return {roles:p?.roles||{},share:Number.isFinite(p?.share)?Math.max(0,Math.min(1,p.share/100)):.25};}
    catch{return {roles:{},share:.25};}
  }
  function offsetText(p){
    if(!p.distance)return 'at the proposed pin';
    return p.distance.toFixed(1)+' m '+directional((Math.atan2(p.east,p.north)*180/Math.PI+360)%360)+' of the proposed pin';
  }
  const coordinates=p=>p.map(v=>v.toFixed(6)).join(', ');
  const refKey=(b,id)=>b+'/'+id;
  function selectResult(row){
    chosen=row;const c=row.config,plan=L.build(CoreHousePlan,c);
    draw(plan,c,names.glass[c.glass]+' · '+names.porch[c.porch]+' · '+names.tower[c.tower]);
    const base=references.get(refKey(row.bearing,row.placement.id));
    const gain=row.summary.total-row.pinEnergy;
    el('layout-placement').textContent=coordinates(row.placement.point)+' · '+row.bearing+'° true · '+offsetText(row.placement)+'.';
    el('layout-metrics').textContent=row.summary.total.toFixed(2)+' kWh/day across all rooms · '+gain.toFixed(2)+' kWh/day gained over the proposed pin at this bearing. Original rooms average '+Math.round(row.mean)+' Wh/m² per day.';
    const tbody=el('layout-rooms');tbody.replaceChildren();
    for(const name of ['Living room','Dining room','Kitchen','Study','Turret sitting room','Pink turret room','Tub bay','Conservatory']){
      const index=row.rooms.findIndex(r=>r.name===name);if(index<0)continue;
      const v=row.summary.roomRows[index],other=base?.summary.roomRows[base.rooms.findIndex(r=>r.name===name)];
      const d=other?Math.round(v.direct+v.indirect-other.direct-other.indirect):null;
      const tr=document.createElement('tr');
      for(const value of [name,Math.round(v.direct),Math.round(v.indirect),d===null?'New room':(d>0?'+':'')+d]){
        const td=document.createElement('td');td.textContent=value;tr.append(td);
      }tbody.append(tr);
    }
  }
  function brightest(a,b){
    const diff=b.summary.total-a.summary.total;
    return Math.abs(diff)>1e-8?diff:a.placement.distance-b.placement.distance;
  }
  function place(row,focus){
    state.house=[...row.placement.point];state.heading=row.bearing;
    recordHousePose(true);
    if(focus)studyMap.focusHouse(true);
    mapStatus('Placed '+offsetText(row.placement)+' · '+row.bearing+'° true · '+coordinates(state.house));
  }
  function finish(tested,date,initial){
    const fitRank=el('layout-rank').value==='fit';
    const max=Math.max(...rows.filter(r=>!r.reference||r.selected).map(r=>r.mean),.001);
    for(const r of rows)r.score=r.fit===null?100*r.mean/max:(1-weights.share)*r.fit+weights.share*100*r.mean/max;
    rows.sort((a,b)=>Number(a.reference&&!a.selected)-Number(b.reference&&!b.selected)||(fitRank?b.score-a.score:0)||brightest(a,b));
    const best=rows[0];
    el('layout-status').textContent=tested+' layout, bearing and position combinations tested · '+date;
    el('layout-best').textContent='Best tested · '+best.bearing+'° true';
    el('layout-bearing').textContent=names.glass[best.config.glass]+', '+names.porch[best.config.porch].toLowerCase()+', '+names.tower[best.config.tower].toLowerCase()+'.';
    el('layout-choice').replaceChildren(...rows.map((r,i)=>new Option(r.name+' · '+r.bearing+'° · '+(fitRank?r.score.toFixed(1)+'/100':r.summary.total.toFixed(2)+' kWh/day'),i)));
    el('layout-output').hidden=false;el('layout-progress').hidden=true;selectResult(best);
    if(initial){
      const current=rows.filter(r=>fields.every(k=>r.config[k]===activeLayout[k])).sort(brightest)[0];
      if(current)place(current,false);
    }
  }
  async function run(mapOnly=false){
    const survey=SunfieldSurvey;
    if(!survey.covers(state.center)||(!mapOnly&&!form.reportValidity()))return;
    if(mapOnly){halt();mapSearching=true;mapStatus('Finding the brightest placement within 4 m…');}
    else invalidate();
    const gen=generation,date=mapOnly?state.date:el('layout-date').value;
    const anchor=[...state.placementAnchor],originalPose=[...state.house,state.heading,state.date,state.trees,state.buildings,BlueprintHouse.revision].join('/');
    const isCurrent=()=>originalPose===[...state.house,state.heading,state.date,state.trees,state.buildings,BlueprintHouse.revision].join('/')&&anchor.every((v,i)=>v===state.placementAnchor[i]);
    const initial=!state.placementDone&&date===state.date,roadName=mapOnly?L.frontage():el('layout-road').value;
    const direct=L.roadHeading(survey.toLocal(anchor),roadName).bearing;
    const headings=[...new Set([direct,L.towardEast(direct,15),L.towardEast(direct,30)])];
    const optionsList=mapOnly?[{name:'Current layout',config:activeLayout,selected:true}]:candidates(options());
    const progress=el('layout-progress');
    function failed(){
      if(gen!==generation)return;halt();const msg='Placement search interrupted. Run it again to retry.';
      if(mapOnly)mapStatus(msg);else el('layout-status').textContent=msg;
    }
    try{
      await survey.load();if(gen!==generation)return;
      const m=survey.model(),grid={ground:m.ground,offset:m.offset,roof:m.roof,n:survey.n,step:survey.step,half:survey.half};
      const positions=L.placements(anchor,survey,grid,state.center);
      if(!positions.length)throw Error('No surveyed positions');
      const positionById=new Map(positions.map(p=>[p.id,p]));
      const expected=headings.length*positions.length*optionsList.length;
      if(!mapOnly){progress.max=expected;progress.value=0;progress.hidden=false;el('layout-status').textContent='Tracing daylight across '+positions.length+' positions…';}
      weights=comparisonPrefs();frames=S.hours(date,state.zone,...anchor);
      const data={blocks:frames,bearings:headings,positions,survey:grid,home:positions[0].home,base:positions[0].base,trees:state.trees,buildings:state.buildings,
        closed:BlueprintHouse.closed,windows:BlueprintHouse.windows,previousDefaults:BlueprintHouse.defaults,day:1+(Date.parse(date)-Date.parse(date.slice(0,4)+'-01-01'))/86400000};
      worker=new Worker(url);let index=0,tested=0,descriptor,rooms,bestByBearing,pinEnergy;const winners=[];
      function next(){
        descriptor=optionsList[index++];const plan=L.build(CoreHousePlan,descriptor.config);
        rooms=S.rooms(plan).sort((a,b)=>(a.name==='Conservatory')-(b.name==='Conservatory'));
        bestByBearing=new Map();pinEnergy=new Map();worker.postMessage({...data,rooms,plan});
      }
      worker.onerror=failed;
      worker.onmessage=({data:result})=>{
        if(gen!==generation)return;
        if(mapOnly&&!isCurrent()){halt();return;}
        if(result.done){
          for(const r of bestByBearing.values()){r.pinEnergy=pinEnergy.get(r.bearing);winners.push(r);}
          if(index<optionsList.length){next();return;}
          worker.terminate();worker=null;
          if(mapOnly){mapSearching=false;place(winners.sort(brightest)[0],true);}
          else{rows=winners;finish(tested,date,initial&&!state.placementDone&&isCurrent());}
          return;
        }
        const summary=S.summarize(result,rooms,frames,weights.roles),placement=positionById.get(result.position);
        let area=0,energy=0,fit=0,sum=0;
        rooms.forEach((r,i)=>{
          if(r.name==='Conservatory')return;
          const v=summary.roomRows[i],a=result.areas[i],w=(S.uses[weights.roles[r.id]]||S.uses[r.role]).weight;
          area+=a;energy+=(v.direct+v.indirect)*a;if(v.fit!==null){fit+=w*v.fit;sum+=w;}
        });
        const row={...descriptor,bearing:result.bearing,summary,rooms,placement,mean:energy/area,fit:sum?fit/sum:null};
        if(!placement.distance)pinEnergy.set(row.bearing,summary.total);
        if(descriptor.reference)references.set(refKey(row.bearing,placement.id),row);
        const previous=bestByBearing.get(row.bearing);
        if(!previous||brightest(row,previous)<0)bestByBearing.set(row.bearing,row);
        tested++;
        if(!mapOnly){progress.value=tested;el('layout-status').textContent='Tracing daylight · '+tested+' of '+expected;}
      };next();
    }catch{failed();}
  }
  function open(){
    stop();closeSettings();for(const k of fields)el('layout-'+k).value=activeLayout[k];
    el('layout-road').value=L.frontage();el('layout-date').value=state.date;dlg.showModal();run();
  }
  function apply(roomView){
    if(!chosen)return;
    const row=chosen,date=el('layout-date').value;
    const changed=fields.some(k=>row.config[k]!==activeLayout[k]);
    try{
      localStorage.setItem(L.storageKey,JSON.stringify(row.config));
      localStorage.setItem('sunfield-layout-road',el('layout-road').value);
      if(changed)sessionStorage.setItem('sunfield-layout-view',JSON.stringify({trees:state.trees,buildings:state.buildings,doors:BlueprintHouse.closed}));
    }catch{el('layout-status').textContent='Enable browser storage to apply this layout.';return;}
    if(date!==state.date)changeDate(date);
    place(row,true);dlg.close();
    history.replaceState(null,'',roomView?'#room-light':'#house-placement');
    if(changed)location.reload();
    else if(roomView)el('mode-rooms').click();
  }
  form.oninput=invalidate;form.onsubmit=e=>{e.preventDefault();run();};
  el('layout-choice').onchange=e=>selectResult(rows[+e.target.value]);
  el('layout-apply').onclick=()=>apply(false);el('layout-apply-room').onclick=()=>apply(true);
  el('layout-nav').onclick=open;el('mode-layout').onclick=open;el('layout-close').onclick=()=>dlg.close();dlg.addEventListener('close',halt);
  el('auto-place-house').onclick=()=>{stop();run(true);};
  if(location.hash==='#layouts')open();
  else if(['#estate','#fields','#paddock'].includes(location.hash)&&SunfieldSurvey.covers(state.center))studyMap.focusEstate(location.hash.slice(1));
  else if(location.hash==='#house-placement'){
    studyMap.focusHouse(true,SunfieldSurvey.covers(state.center));
    mapStatus('House placement · '+state.heading+'° true · '+coordinates(state.house));
  }
  else if(!location.hash&&SunfieldSurvey.covers(state.center)){
    if(state.placementDone)studyMap.focusHouse(true,true);
    else run(true);
  }
})();
