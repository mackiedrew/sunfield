function createPrivacyStudy(state,mapApi,actions){
  const survey=SunfieldSurvey,$=id=>document.getElementById(id),key='sunfield-window-study-v2';
  const defaults=BlueprintHouse.defaults;
  let windows=defaults,point=null,heights=[1.6,4.6,7.6],custom=false,placing=false,selection=0,level=0;
  let study=null,signature='',message='',draft=null;
  const validEye=h=>Number.isFinite(h)&&h>=.1&&h<=100;
  const within=p=>Math.abs(p.x)<survey.half-1 && Math.abs(p.y)<survey.half-1;
  try{
    const saved=JSON.parse(localStorage.getItem(key)),old=JSON.parse(localStorage.getItem('sunfield-window-study-v1'));
    if(Array.isArray(saved?.windows)&&saved.windows.length){
      // Exterior wall keys on the retained house stay stable across footprint revisions.
      const oldDefaults=saved.defaultWindows||defaults.filter(w=>!/^C0/.test(w.id));
      const retained=saved.custom?adaptLayoutWindows(BlueprintHouse,saved.windows,oldDefaults):defaults;
      if(retained.length){windows=retained;custom=!!saved.custom;}
    }else if(old?.custom&&Array.isArray(old.windows)){
      // Keep the explicit legacy openings as additional windows on matching facade segments if they fit.
      const representative={Front:'M18',Rear:'M05',Left:'M07',Right:'M09'};
      for(const [i,w] of old.windows.entries()){
        const dest=defaults.find(d=>d.id===representative[w.wall]);if(!dest)continue;
        const item={...w,id:'legacy-'+i,wall:dest.wall,offset:dest.offset+w.offset};
        if(WindowSight.validWindow(item)&&!overlaps(item,windows)){windows=[...windows,item];custom=true;}
      }
    }
    const prefs=saved||old;
    if(prefs?.heights?.length===3&&prefs.heights.every(validEye))heights=prefs.heights;
    if(Array.isArray(prefs?.point)&&prefs.point.length===2&&prefs.point.every(Number.isFinite)&&within(survey.toLocal(prefs.point)))point=prefs.point;
  }catch{}
  function overlaps(w,others){
    const wall=BlueprintHouse.walls[w.wall];if(!wall)return true;
    const center=wall.span/2+w.offset,left=center-w.width/2,right=center+w.width/2;
    return others.some(o=>o!==w&&o.wall===w.wall&&Math.abs(w.offset-o.offset)<(w.width+o.width)/2-.001)||
      wall.openings.some(o=>o.kind!=='W'&&o.hi>left+.001&&o.lo<right-.001);
  }
  BlueprintHouse.rebuild(windows);
  function save(){try{localStorage.setItem(key,JSON.stringify({point,windows,heights,custom,defaultWindows:defaults}));}catch{}}
  function build(){
    study=null;
    if(!point||!survey.ready()||!survey.covers(state.center))return;
    const origin=survey.toLocal(point),house=survey.toLocal(state.house);
    if(!within(origin)||WindowSight.insideHouse(origin,house,state.heading))return;
    const model=survey.model(),grid={...model,pose:BlueprintHouse.pose(house,state.heading,model.base),n:survey.n,step:survey.step,half:survey.half};
    const targets=WindowSight.layout(windows,house,state.heading,model.base);
    const cell=survey.index(origin.x,origin.y);
    const eyes=heights.map(h=>({...origin,z:model.ground[cell]+h}));
    const rows=targets.map(w=>eyes.map(eye=>WindowSight.check(grid,eye,w,state.trees,state.buildings)));
    study={grid,house,aerial:state.aerial,heading:state.heading,base:model.base,trees:state.trees,buildings:state.buildings,origin,eyes,targets,rows,ownRoof:!!model.roof[cell]};
  }
  function sync(){
    if(!state.privacy)return;
    const covered=survey.covers(state.center),ready=covered&&survey.ready();
    const next=JSON.stringify([ready,state.center,state.house,state.heading,state.aerial,SunfieldOrtho.ready(),state.trees,state.buildings,BlueprintHouse.revision,point,windows,heights]);
    if(next!==signature){signature=next;build();if($('sight-report').open&&study)report();}
    const count=study?.rows.filter(row=>row.some(c=>c.clear>0)).length||0;
    const seasonal=study?.rows.filter(row=>!row.some(c=>c.clear)&&row.some(c=>c.canopy)).length||0;
    $('privacy-head').textContent=!covered?'Survey unavailable':!ready?'Loading site survey…':placing?'Choose the observer point':!point?'Place an observer':!study?'Choose a point outside your house':count+' of '+windows.length+' windows have a sightline';
    const layoutName=custom?'Your window layout.':'Blueprint windows on both above-ground floors.';
    $('privacy-hint').textContent=message||(!covered?'Select Original house site to use the bundled lidar.':
      !ready?'The privacy study uses the site lidar.':placing?'Click the neighbor’s house-facing window position or the ground just outside it.':
      !point?'Choose a point at the neighboring house to compare views at three eye heights.':
      !study?'The observer overlaps the proposed house. Move the observer or the house.':
      layoutName+(seasonal?' '+seasonal+' screened only by canopy at one or more heights.':''));
    $('observer-place').disabled=!ready;$('observer-place').textContent=placing?'Cancel placement':point?'Move observer':'Place observer';
    $('window-report').disabled=!study||placing;
    $('observer-status').textContent=point&&ready?point.map(v=>v.toFixed(5)).join(', '):'No point placed';
  }
  function switchMode(active){
    state.privacy=active;actions.stop();actions.stopMove();actions.closeSettings();
    placing=active&&!point;message='';document.body.classList.toggle('privacy-mode',active);
    $('mode-sun').setAttribute('aria-pressed',String(!active));$('mode-privacy').setAttribute('aria-pressed',String(active));
    $('privacy-card').hidden=!active;sync();mapApi.schedule();
  }
  function click(p){
    if(!state.privacy)return false;
    if(!placing||!survey.covers(state.center)||!survey.ready())return true;
    const local=survey.toLocal(p);
    if(!within(local)){message='That point is outside the bundled 2 km lidar grid. Choose a closer point.';sync();return true;}
    if(WindowSight.insideHouse(local,survey.toLocal(state.house),state.heading)){message='Choose an observer outside the proposed house.';sync();return true;}
    point=[...p];placing=false;message='';signature='';save();sync();
    const first=study?.rows.findIndex(row=>row.some(c=>c.clear));
    selection=first>=0?first:0;level=0;mapApi.schedule();return true;
  }
  function overlay(ctx,project){
    if(!state.privacy||!point||!survey.ready()||!survey.covers(state.center))return;
    const org=survey.toLocal(point),model=survey.model();
    const observer=project(org.x,org.y,model.ground[survey.index(org.x,org.y)]+heights[level]);
    ctx.save();
    if(study){
      const target=study.targets[selection],end=project(target.x,target.y,target.z),cell=study.rows[selection][level];
      ctx.beginPath();ctx.moveTo(observer.x,observer.y);ctx.lineTo(end.x,end.y);
      ctx.strokeStyle='#faf6e6';ctx.lineWidth=4;ctx.stroke();
      ctx.strokeStyle=WindowSight.swatches[cell.status];ctx.lineWidth=2;ctx.setLineDash(cell.clear?[]:[6,4]);ctx.stroke();ctx.setLineDash([]);
      ctx.beginPath();ctx.arc(end.x,end.y,3,0,2*Math.PI);ctx.fillStyle='#ffc56d';ctx.fill();ctx.strokeStyle='#614b2a';ctx.lineWidth=1;ctx.stroke();
    }
    ctx.beginPath();ctx.arc(observer.x,observer.y,6,0,2*Math.PI);ctx.fillStyle='#365a75';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
    if(state.labels){ctx.font='600 12px Segoe UI, sans-serif';ctx.textAlign='center';ctx.fillStyle='#29485f';ctx.fillRect(observer.x-32,observer.y-28,64,18);ctx.fillStyle='white';ctx.fillText('Observer',observer.x,observer.y-15);}
    ctx.restore();
  }
  const make=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
  function report(){
    if(!study)return;
    const table=make('table'),head=make('tr'),thead=make('thead'),tbody=make('tbody');
    head.append(make('th','Window'));heights.forEach(h=>head.append(make('th',h+' m')));thead.append(head);table.append(thead,tbody);
    study.targets.forEach((w,wi)=>{
      const row=make('tr'),label=make('th',w.name);label.scope='row';row.append(label);
      study.rows[wi].forEach((c,ei)=>{
        const td=make('td'),button=make('button',c.status);button.type='button';
        button.className='sight-cell';button.style.setProperty('--sight-color',WindowSight.swatches[c.status]);
        button.setAttribute('aria-label',w.name+', '+heights[ei]+' metres, '+c.status);
        button.setAttribute('aria-pressed',String(wi===selection&&ei===level));
        button.onclick=()=>{selection=wi;level=ei;table.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');button.setAttribute('aria-pressed','true');preview();mapApi.schedule();};
        td.append(button);row.append(td);
      });tbody.append(row);
    });
    $('sight-matrix').replaceChildren(table);
    $('sight-summary').textContent=(custom?'Your window layout. ':'Blueprint window layout. ')+'Select a result to look toward that window from the same observer point.';
    $('origin-assumption').textContent=(study.ownRoof?'The point lies on a mapped roof. The model assumes a house-facing opening at each chosen eye height and skips the starting roof until the ray exits it. ':'')+
      'Screening layers in this comparison: canopy '+(state.trees?'on':'off')+', buildings '+(state.buildings?'on':'off')+'.';
    preview();
  }
  function preview(){
    if(!$('sight-report').open||!study)return;
    const w=study.targets[selection],eye=study.eyes[level],c=study.rows[selection][level];
    const camera=renderWindowView($('eye-view'),study,eye,w,study.targets);
    $('sight-title').textContent=w.name+' · '+heights[level]+' m eye height';
    $('sight-result').textContent=c.status;$('sight-result').style.color=WindowSight.swatches[c.status];
    $('sight-caption').textContent=Math.round(camera.distance)+' m to window · Bearing '+Math.round(camera.bearing)+'° · '+camera.fov.toFixed(1)+'° horizontal field of view';
    const evidence=Object.entries(c.counts).filter(([k,n])=>k!=='Clear'&&n).map(([k,n])=>n+' screened by '+k.toLowerCase()).join(', ');
    $('sight-explain').textContent=c.status==='Faces away'?'The house wall faces away from this observer.':
      c.clear+' of 9 window samples have a clear sightline.'+(evidence?' '+evidence+'.':'')+(c.canopy?' Canopy-only screening may change with leaf loss.':'');
  }
  $('mode-sun').onclick=()=>switchMode(false);$('mode-privacy').onclick=()=>switchMode(true);
  $('observer-place').onclick=()=>{
    if(placing){placing=false;message='';}else{placing=true;message='';actions.stopMove();actions.closeSettings();}
    sync();mapApi.schedule();
  };
  $('window-report').onclick=()=>{
    if(!study)return;selection=Math.min(selection,windows.length-1);
    $('sight-report').showModal();fillHeights();report();
  };
  document.querySelectorAll('[data-close]').forEach(button=>{button.onclick=()=>$(button.dataset.close).close();});
  function fillHeights(){
    const nodes=heights.map((h,i)=>{const label=make('label','View '+(i+1)+' (m)'),input=make('input');input.type='number';input.required=true;input.min='.1';input.max='100';input.step='any';input.value=h;label.append(input);return label;});
    $('height-inputs').replaceChildren(...nodes);
  }
  $('eye-heights-form').onsubmit=e=>{
    e.preventDefault();const vals=[...$('height-inputs').querySelectorAll('input')].map(i=>i.valueAsNumber);
    if(vals.every(validEye)){heights=vals;signature='';save();sync();mapApi.schedule();}
  };
  const fields=[['offset','Center offset (m)'],['sill','Sill above floor (m)'],['width','Width (m)'],['height','Height (m)']];
  function renderEditor(){
    const fragment=document.createDocumentFragment();
    draft.forEach((w,i)=>{
      const box=make('fieldset'),legend=make('legend','Window '+(i+1));box.append(legend);
      function bind(key,title,input){
        const label=make('label',title);input.value=w[key];input.required=true;
        input.oninput=()=>{w[key]=input.type==='number'?input.valueAsNumber:input.value;$('window-validation').textContent='';};
        label.append(input);box.append(label);
      }
      const name=make('input');name.maxLength=50;bind('name','Window name',name);
      const wall=make('select');Object.entries(WindowSight.walls).forEach(([id,f])=>wall.append(new Option(f.label,id)));bind('wall','Wall',wall);
      for(const [key,title] of fields){const input=make('input');input.type='number';input.step='any';if(key==='sill')input.min=0;if(key==='width'||key==='height')input.min=.01;bind(key,title,input);}
      const remove=make('button','Remove window');remove.type='button';remove.className='remove-window';remove.disabled=draft.length===1;
      remove.onclick=()=>{draft.splice(i,1);renderEditor();};box.append(remove);fragment.append(box);
    });
    $('window-rows').replaceChildren(fragment);
  }
  $('window-layout').onclick=()=>{draft=windows.map(w=>({...w}));$('window-validation').textContent='';renderEditor();$('window-editor').showModal();};
  $('add-window').onclick=()=>{draft.push({...defaults[0],id:'custom-'+Date.now(),name:'Window '+(draft.length+1),width:.75});renderEditor();$('window-rows').lastElementChild.querySelector('input').focus();};
  $('window-form').onsubmit=e=>{
    e.preventDefault();
    const bad=draft.findIndex(w=>!WindowSight.validWindow(w)||overlaps(w,draft));
    if(bad>=0){$('window-validation').textContent='Window '+(bad+1)+' must fit its wall and ceiling and clear other openings. Check its size, offset and sill.';return;}
    windows=draft.map(w=>({...w,name:w.name.trim()}));BlueprintHouse.rebuild(windows);custom=true;selection=Math.min(selection,windows.length-1);signature='';message='';save();$('window-editor').close();sync();mapApi.schedule();
  };
  new ResizeObserver(()=>{if($('sight-report').open)preview();}).observe($('sight-preview-wrap'));
  function observer(){
    if(!point||!survey.ready()||!survey.covers(state.center))return null;
    const origin=survey.toLocal(point),model=survey.model(),cell=survey.index(origin.x,origin.y);
    if(WindowSight.insideHouse(origin,survey.toLocal(state.house),state.heading))return null;
    return {eyes:heights.map(h=>({...origin,z:model.ground[cell]+h})),heights:[...heights],level,selected:windows[selection]};
  }
  return {sync,click,overlay,observer,isPlacing:()=>state.privacy&&placing,cancelPlacement:()=>{placing=false;message='';sync();}};
}
