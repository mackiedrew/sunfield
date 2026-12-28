// Exterior main-floor wall-line intersections, in the blueprint's local metres.
// The short return beside the study and the rear turret interrupt two of these wall lines.
function makePlacementRecord(point,heading,siteCenter){
  const pose=BlueprintHouse.pose({x:0,y:0},heading);
  const surveyed=SunfieldSurvey.covers(siteCenter);
  const origin=surveyed?SunfieldSurvey.toLocal(point):null;
  const project=surveyed?null:L.CRS.EPSG3857.project(L.latLng(point));
  const scale=Math.cos(point[0]*Math.PI/180);
  const walls=[
    ['Front left',-6.4008,5.92836],['Front right',6.30936,5.92836],
    ['Rear right',7.0104,-6.096],['Rear left',-7.0104,-6.096]
  ];
  const corners=walls.map(([name,x,y])=>{
    const [east,south]=pose.world([x,y]);
    if(surveyed)return {name,point:SunfieldSurvey.toLatLng(origin.x+east,origin.y+south)};
    const ll=L.CRS.EPSG3857.unproject(L.point(project.x+east/scale,project.y-south/scale)).wrap();
    return {name,point:[ll.lat,ll.lng]};
  });
  return {version:1,house:[...point],frontBearing:heading,corners};
}
(()=>{
  const dialog=el('placement-record-dialog'),status=el('record-status'),dataEl=el('record-data');
  const key='sunfield-placement-record-v1',format=p=>p.map(v=>v.toFixed(7)).join(', ');
  let shown,backup;
  function valid(r){return r?.version===1&&validPoint(r.house)&&Number.isInteger(r.frontBearing)&&r.frontBearing>=0&&r.frontBearing<360&&r.corners?.length===4&&r.corners.every(c=>validPoint(c.point));}
  function read(){try{const saved=JSON.parse(localStorage.getItem(key));return valid(saved)?saved:null;}catch{return null;}}
  function display(record,message){
    shown=record;status.textContent=message;dataEl.hidden=!record;el('record-export').hidden=!record;
    if(!record)return;
    el('record-heading').textContent=record.frontBearing+'° true';
    el('record-center').textContent=format(record.house);
    const rows=record.corners.map(c=>{
      const tr=document.createElement('tr'),label=document.createElement('th'),coords=document.createElement('td');
      label.scope='row';label.textContent=c.name;coords.textContent=format(c.point);tr.append(label,coords);return tr;
    });
    el('record-corners').replaceChildren(...rows);
  }
  function capture(){
    const record=makePlacementRecord(state.house,state.heading,state.center);
    record.savedAt=new Date().toISOString();record.layout={...activeLayout};record.studyCenter=[...state.center];
    try{localStorage.setItem(key,JSON.stringify(record));backup=record;display(record,'Saved in this browser.');}
    catch{display(record,'Browser storage is unavailable. Download the record to keep a copy.');}
  }
  function openRecord(){
    stop();closeSettings();backup=read();
    if(state.placementDone||backup){
      const current=makePlacementRecord(state.house,state.heading,state.center);
      const same=backup&&current.frontBearing===backup.frontBearing&&current.house.every((v,i)=>v===backup.house[i]);
      if(backup){display(backup,same?'Saved in this browser.':'Showing the saved placement. Saving the current map placement will replace this record.');}
      else capture();
    }else display(null,'This browser has no completed house placement. Open this record on the device where you positioned the house.');
    el('record-save').hidden=!state.placementDone;dialog.showModal();
  }
  el('open-placement-record').onclick=openRecord;
  el('record-close').onclick=()=>dialog.close();
  el('record-save').onclick=capture;
  el('record-export').onclick=()=>{
    if(!shown)return;
    const lines=['Sunfield | House placement','Saved '+shown.savedAt,'Front bearing  '+shown.frontBearing+'° true','House pin  '+format(shown.house),'',
      'Main-floor wall corners (latitude, longitude)',...shown.corners.map(c=>c.name+'  '+format(c.point)),'',
      el('record-definition').textContent];
    const url=URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='Sunfield house placement.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  };
  function openLinked(){if(location.hash==='#placement-record'&&!dialog.open)openRecord();}
  window.addEventListener('hashchange',openLinked);openLinked();
})();
