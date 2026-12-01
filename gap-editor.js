function installGapEditor(map,showProperties,getStyle) {
  const $ = id => document.getElementById(id);
  const panel = $('gapLocation').parentElement;
  const select = $('gapLocation'), toggle = $('gapToggle');
  const controls = document.createElement('div');
  controls.innerHTML = '<button type="button" id="gapDraw">선 그리기</button><div id="gapDraft" hidden><label>구간명 <input id="gapName" maxlength="80"></label><br><button id="gapUndo">마지막 점 취소</button> <button id="gapSave">저장</button> <button id="gapCancel">취소</button></div><small id="gapStatus" role="status"></small>';
  panel.append(controls);
  const key='gunsan.manual.gaps.v1';
  let local=[], shared=[], drawings=[], points=[], draft=null, active=false;
  const msg = value => $('gapStatus').textContent=value;
  try {local=JSON.parse(localStorage.getItem(key)||'[]');} catch {msg('이 기기의 저장 자료를 읽을 수 없습니다.');}
  const coord = ([lng,lat])=> new kakao.maps.LatLng(lat,lng);
  const pathOf = f=>f.geometry.coordinates.map(coord);
  const collection=()=>Array.from(new Map([...shared,...local].map(f=>[f.id,f])).values());
  let editing=null, selected=null, markers=[], busy=false;
  const visible=()=>toggle.getAttribute("aria-pressed")==="true" && getStyle().visible;
  function lineStyle(){
    const {strokeColor,strokeWeight,strokeOpacity}=getStyle();
    return {strokeColor,strokeWeight,strokeOpacity,zIndex:150};
  }
  window.refreshGapLineStyle=()=>{
    drawings.forEach(line=>{
      if(line!==selected)line.setOptions(lineStyle());
      line.setMap(visible()?map:null);
    });
  };
  window.clearGapHighlight=()=>{
    selected?.setOptions(lineStyle());
    selected=null;
    window.gapToolActions=null;
    window.refreshBikeToolButtons?.();
  };
  function choose(f,line){
    if(active||busy)return;
    showProperties(f,line,{'수정':()=>begin(f),'삭제':()=>erase(f)});
    line.setOptions({strokeColor:'#ff7500',strokeWeight:10,zIndex:300});
    selected=line;
    window.gapToolActions={vertex:()=>begin(f),delete:()=>erase(f)};
    window.refreshBikeToolButtons?.();
  }
  function paint(){
    drawings.forEach(l=>l.setMap(null));drawings=[];
    select.replaceChildren();
    if(!collection().length)select.textContent='등록된 단절구간이 없습니다.';
    for(const f of collection()){
      const row=document.createElement('button');row.type='button';row.textContent=f.properties.name;
      const line=new kakao.maps.Polyline({map:visible()?map:null,path:pathOf(f),...lineStyle(),clickable:true});drawings.push(line);
      kakao.maps.event.addListener(line,'click',()=>{if(active||busy)return;kakao.maps.event.preventMap();choose(f,line);});
      row.onclick=()=>{window.selectBikeLayer(1);window.refreshGapLineStyle();const bounds=new kakao.maps.LatLngBounds();pathOf(f).forEach(p=>bounds.extend(p));map.setBounds(bounds);choose(f,line);};select.append(row);
    }
  }
  const surface=$('map');
  let start=null;
  surface.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY];},true);
  surface.addEventListener('click',e=>{
    if(active||busy||!visible()||panel.hidden||!start)return;
    if(Math.hypot(e.clientX-start[0],e.clientY-start[1])>6)return;
    const bounds=surface.getBoundingClientRect(), x=e.clientX-bounds.left,y=e.clientY-bounds.top;
    if(pickNear(x,y))e.stopImmediatePropagation();
  },true);
  window.pickGapAt=position=>{
    if(active||busy||!visible()||panel.hidden)return false;
    const point=map.getProjection().containerPointFromCoords(position);
    return pickNear(point.x,point.y);
  };
  function pickNear(x,y){
    const projection=map.getProjection();
    let nearest=null, distance=12;
    for(const [index,f] of collection().entries()){
      const path=pathOf(f).map(p=>projection.containerPointFromCoords(p));
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y;
        const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
        const d=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
        if(d<distance){distance=d;nearest=[f,drawings[index]];}
      }
    }
    if(!nearest)return false;
    choose(...nearest);return true;
  }
  toggle.onchange=paint;
  function refresh(){draft.setPath(points.map(coord));$('gapUndo').disabled=!points.length;$('gapSave').disabled=points.length<2;msg('지도에서 경로를 차례로 누르세요. 입력한 점 '+points.length+'개');}
  function finish(){markers.forEach(m=>m.setMap(null));markers=[];editing=null;active=false;points=[];draft.setMap(null);$('gapDraft').hidden=true;$('gapDraw').disabled=false;map.setCursor('');}
  function addHandle(i){
    const marker=new kakao.maps.Marker({map,position:coord(points[i]),draggable:true,zIndex:400});
    markers.push(marker);
    kakao.maps.event.addListener(marker,'dragend',()=>{
      const pos=marker.getPosition();points[i]=[pos.getLng(),pos.getLat()];refresh();
    });
  }
  function begin(feature){
    if(active||busy)return;
    closeRoadPopup();editing=feature;active=true;
    points=feature?feature.geometry.coordinates.map(p=>p.slice()):[];
    window.selectBikeLayer(1);paint();$('gapName').value=feature?.properties.name||'';
    $('gapDraft').hidden=false;$('gapDraw').disabled=true;map.setCursor('crosshair');
    draft=new kakao.maps.Polyline({map,path:[],strokeColor:'#ed6825',strokeWeight:6,zIndex:320});
    points.forEach((_,i)=>addHandle(i));refresh();$('gapName').focus();
  }
  async function erase(f){
    if(active||busy||!confirm(f.properties.name+' 단절구간을 삭제할까요?'))return;
    busy=true;
    try{
      if(shared.some(item=>item.id===f.id))await cloud.changeGap(f);
      discardLocal(f.id);shared=shared.filter(item=>item.id!==f.id);
      closeRoadPopup();paint();msg('삭제했습니다.');
    }catch(e){alert('삭제 실패 · '+e.message);}finally{busy=false;}
  }
  function discardLocal(id){
    if(!local.some(f=>f.id===id))return;
    const next=local.filter(f=>f.id!==id);
    localStorage.setItem(key,JSON.stringify(next));local=next;
  }
  $('gapDraw').onclick=()=>begin(null);
  kakao.maps.event.addListener(map,'click',e=>{if(!active||busy)return;points.push([e.latLng.getLng(),e.latLng.getLat()]);if(editing)addHandle(points.length-1);refresh();});
  $('gapUndo').onclick=()=>{points.pop();markers.pop()?.setMap(null);refresh();};
  $('gapCancel').onclick=()=>{finish();msg('그리기를 취소했습니다.');};
  const cloud=window.GunsanCloud;
  const account=document.createElement('div');
  controls.append(account);cloud.install(account);
  $('gapSave').onclick=async()=>{
    const name=$('gapName').value.trim();
    if(!name || new Set(points.map(String)).size<2){msg('구간명과 서로 다른 두 지점을 입력하세요.');return;}
    if(!cloud.loggedIn){account.querySelector('details').open=true;msg('기존 지도 편집 계정으로 로그인 후 저장하세요.');return;}
    const row={id:editing?.id||crypto.randomUUID(),name,coords:points.slice()};
    const feature={type:'Feature',id:row.id,properties:{name},geometry:{type:'LineString',coordinates:row.coords}};
    busy=true;markers.forEach(m=>m.setDraggable(false));
    for(const id of ['gapSave','gapCancel','gapUndo','gapName'])$(id).disabled=true;
    try{if(editing&&shared.some(f=>f.id===editing.id))await cloud.changeGap(editing,{name,coords:row.coords});else await cloud.insertGap(row);discardLocal(row.id);shared=shared.filter(f=>f.id!==row.id);shared.push(feature);finish();paint();msg('공용 지도에 저장했습니다.');}
    catch(e){active=true;msg('저장 실패 · '+e.message);}
    finally{busy=false;markers.forEach(m=>m.setDraggable(true));for(const id of ['gapSave','gapCancel','gapUndo','gapName'])$(id).disabled=false;}
  };
  paint();cloud.loadGaps().then(rows=>{
    const loaded=rows.map(r=>({type:'Feature',id:r.id,properties:{name:r.name},geometry:{type:'LineString',coordinates:r.coords}}));
    shared=[...loaded,...shared];paint();
  }).catch(()=>msg('공용 구간을 불러오지 못했습니다.'));
}
