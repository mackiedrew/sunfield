(() => {
  const dialog=el('orientation-study'), form=el('orient-form'), inspector=el('orient-inspect');
  const study=OrientationStudy,rooms=study.rooms(HousePlan),roles={};
  const floorNames={BASE:'Basement',MAIN:'Main',UPPER:'Upper'};
  const storageKey='sunfield-orientation-preferences-v1';
  const workerBody=['const HousePlan='+JSON.stringify(HousePlan),createBlueprintHouse.toString(),'const BlueprintHouse=createBlueprintHouse()',createDaylightKernel.toString(),'('+orientationWorker.toString()+')()'].join(';\n');
  const url=URL.createObjectURL(new Blob([workerBody],{type:'text/javascript'}));
  let worker=null,generation=0,blocks=[],runs=[],ranked=[],baseBearing=0,selected=null,expected=0,complete=false,manual=false;
  const bearingLabel=n=>n+'° '+directional(n);
  const delta=n=>(n>0?'+':'')+n.toFixed(1);
  const add=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
  try{
    const p=JSON.parse(localStorage.getItem(storageKey));
    if(p){
      for(const r of rooms)if(Object.hasOwn(study.uses,p.roles?.[r.id]))roles[r.id]=p.roles[r.id];
      if(Number.isFinite(p.share)&&p.share>=0&&p.share<=100)el('orient-share').value=p.share;
    }
  }catch{}
  function save(){try{localStorage.setItem(storageKey,JSON.stringify({roles,share:+el('orient-share').value}));}catch{}}
  function weights(){
    el('orient-share-label').textContent=el('orient-share').value+'%';
    save();if(runs.length)render();
  }
  for(const r of rooms){
    const label=document.createElement('label'),name=add('div',r.name+' '),select=document.createElement('select');
    name.append(add('span',floorNames[r.level]));select.setAttribute('aria-label',r.name+' function, '+floorNames[r.level]);
    for(const [id,p] of Object.entries(study.uses))select.add(new Option(p.label,id));
    select.value=roles[r.id]||r.role;select.onchange=()=>{roles[r.id]=select.value;weights();};
    label.append(name,select);el('orient-roles').append(label);
  }
  for(const profile of Object.values(study.uses)){
    const tr=document.createElement('tr');
    for(const v of [profile.label,profile.hours.map(([a,b])=>a+'–'+b).join(', ')||'—',profile.target,Math.round(profile.avoid*100)+'%',profile.weight])tr.append(add('td',v));
    el('orient-profile-table').append(tr);
  }
  el('orient-share').oninput=weights;
  el('orient-share-label').textContent=el('orient-share').value+'%';
  function halt(){
    generation++;worker?.terminate();worker=null;
    el('orient-progress').hidden=true;
  }
  function invalidate(){
    halt();complete=false;runs=[];ranked=[];selected=null;
    el('orient-output').hidden=true;el('orient-status').textContent='Run the comparison for these settings.';
  }
  for(const id of ['orient-date','orient-range','orient-bearing'])el(id).addEventListener('input',invalidate);
  function progress(){
    const bar=el('orient-progress');bar.max=expected;bar.value=runs.length;bar.hidden=complete;
    el('orient-status').textContent=complete?expected+' '+(expected===1?'bearing':'bearings')+' tested · '+el('orient-date').value:
      'Tracing daylight · '+runs.length+' of '+expected+' bearings';
  }
  function render(){
    if(!runs.length)return;
    ranked=study.rank(runs.map(run=>study.summarize(run,rooms,blocks,roles)),baseBearing,+el('orient-share').value/100);
    if(!manual)selected=complete?ranked[0].bearing:(runs.some(r=>r.bearing===+el('orient-bearing').value)?+el('orient-bearing').value:baseBearing);
    const view=ranked.find(r=>r.bearing===selected)||ranked[0],reference=ranked.find(r=>r.bearing===baseBearing);
    if(!reference)return;
    selected=view.bearing;
    const winner=ranked[0],spread=Math.abs(winner.score-ranked[ranked.length-1].score);
    el('orient-output').hidden=false;
    el('orient-recommend-label').textContent=complete?(expected===1?'Tested bearing':spread<.05?'Tested bearings score alike':'Best tested bearing'):'Leading bearing so far';
    el('orient-winner').textContent=bearingLabel(winner.bearing)+' · '+winner.score.toFixed(1)+'/100';
    el('orient-change').textContent=expected===1?'Single-bearing assessment.':delta(winner.score-reference.score)+' points versus the starting '+baseBearing+'°. '+(winner.total-reference.total>=0?'+':'')+(winner.total-reference.total).toFixed(2)+' kWh/day.';
    inspector.replaceChildren(...ranked.map(r=>new Option(bearingLabel(r.bearing)+' · '+r.score.toFixed(1)+(r.bearing===baseBearing?' · starting':''),r.bearing)));
    inspector.value=String(selected);
    el('orient-energy').textContent=view.total.toFixed(2);
    el('orient-fit').textContent=view.fit===null?'—':view.fit.toFixed(1)+'/100';
    el('orient-best-time').textContent=view.best<0?'—':blocks[view.best].label;
    el('orient-peak').textContent=view.peak<0?'No daylight sampled':'Peak total light at '+blocks[view.peak].label;
    const chart=el('orient-chart'),max=Math.max(.000001,...view.hourly.map(v=>v.energy));
    chart.replaceChildren(...view.hourly.map((v,i)=>{
      const bar=document.createElement('i');bar.style.height=(100*v.energy/max)+'%';bar.title=blocks[i].label+' · '+v.energy.toFixed(2)+' kW';return bar;
    }));
    chart.setAttribute('aria-label','Hourly total light at '+selected+' degrees. '+el('orient-peak').textContent);
    el('orient-hours').replaceChildren(...[0,Math.floor(blocks.length/2),blocks.length-1].map(i=>add('span',blocks[i].label)));
    el('orient-table-note').textContent=bearingLabel(selected)+' · Daily direct and indirect light in Wh/m². Fit change is measured against '+baseBearing+'°.';
    const order=rooms.map((r,i)=>i).sort((a,b)=>study.uses[roles[rooms[b].id]||rooms[b].role].weight-study.uses[roles[rooms[a].id]||rooms[a].role].weight);
    el('orient-rooms').replaceChildren(...order.map(i=>{
      const r=rooms[i],m=view.roomRows[i],base=reference.roomRows[i],row=document.createElement('tr'),name=add('td',r.name);
      name.append(add('small',floorNames[r.level]+' · '+study.uses[roles[r.id]||r.role].label));
      row.append(name,add('td',Math.round(m.direct)),add('td',Math.round(m.indirect)),add('td',m.fit===null?'—':m.fit.toFixed(1)));
      const change=add('td',m.fit===null?'—':delta(m.fit-base.fit));
      if(m.fit!==null)change.className=m.fit>=base.fit?'gain':'loss';
      row.append(change,add('td',m.best<0?'—':blocks[m.best].label));return row;
    }));
    el('orient-apply').disabled=!complete||selected===state.heading;
  }
  inspector.onchange=()=>{manual=true;selected=Number(inspector.value);render();};
  el('orient-apply').onclick=()=>{
    if(!complete||selected===null)return;
    el('heading').value=selected;el('heading').dispatchEvent(new Event('input'));el('heading').dispatchEvent(new Event('change'));
    dialog.close();studyMap.focusHouse();
  };
  async function calculate(){
    if(!form.reportValidity())return;
    halt();const id=generation;complete=false;manual=false;selected=null;runs=[];
    baseBearing=state.heading;
    const date=el('orient-date').value,test=Number(el('orient-bearing').value);
    const list=study.bearings(baseBearing,test,el('orient-range').value==='all');
    expected=list.length;el('orient-output').hidden=true;progress();
    try{
      const survey=SunfieldSurvey,here=survey.covers(state.center);
      if(here&&!survey.ready())await survey.load();
      if(id!==generation||!dialog.open)return;
      let grid=null,base=0;
      const home=here?survey.toLocal(state.house):{x:0,y:0};
      if(here){
        survey.lighting(state);const m=survey.model();
        grid={ground:m.ground,offset:m.offset,roof:m.roof,n:survey.n,half:survey.half,step:survey.step};base=m.base;
      }
      blocks=study.hours(date,state.zone,...state.house);
      const dayOfYear=1+(Date.parse(date)-Date.parse(date.slice(0,4)+'-01-01'))/86400000;
      worker=new Worker(url);
      const fail=()=>{if(id!==generation)return;invalidate();el('orient-status').textContent='The comparison stopped. Choose Compare bearings to retry.';};
      worker.onerror=fail;
      worker.onmessage=({data})=>{
        if(id!==generation||!dialog.open)return;
        if(data.done){complete=true;worker.terminate();worker=null;}
        else runs.push(data);
        progress();render();
      };
      worker.postMessage({windows:BlueprintHouse.windows,closed:BlueprintHouse.closed,rooms,blocks,bearings:list,day:dayOfYear,home,base,survey:grid,trees:state.trees,buildings:state.buildings});
    }catch{if(id===generation){invalidate();el('orient-status').textContent='Could not start the comparison. Choose Compare bearings to retry.';}}
  }
  function open(){
    stop();closeSettings();el('orient-date').value=state.date;el('orient-bearing').value=state.heading;
    el('orient-site').textContent=state.house.map(n=>n.toFixed(6)).join(', ')+' · '+state.zone+' · '+(SunfieldSurvey.covers(state.center)?'Site lidar':'Open surroundings estimate');
    dialog.showModal();calculate();
  }
  form.onsubmit=e=>{e.preventDefault();calculate();};
  el('mode-orientation').onclick=open;el('orient-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',halt);
  if(location.hash==='#orientation')open();
})();