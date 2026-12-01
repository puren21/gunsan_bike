function installGapEditor(map,showProperties) {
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
  function paint(){
    drawings.forEach(l=>l.setMap(null));drawings=[];
    select.replaceChildren();
    if(!collection().length)select.textContent='등록된 단절구간이 없습니다.';
    for(const f of collection()){
      const row=document.createElement('button');row.type='button';row.textContent=f.properties.name;
      const line=new kakao.maps.Polyline({map:toggle.checked?map:null,path:pathOf(f),strokeColor:'#ae1854',strokeWeight:7,zIndex:150});drawings.push(line);
      kakao.maps.event.addListener(line,'click',()=>showProperties(f,line));
      row.onclick=()=>{toggle.checked=true;line.setMap(map);paint();const bounds=new kakao.maps.LatLngBounds();pathOf(f).forEach(p=>bounds.extend(p));map.setBounds(bounds);showProperties(f,line);};select.append(row);
    }
  }
  toggle.onchange=paint;
  function refresh(){draft.setPath(points.map(coord));$('gapUndo').disabled=!points.length;$('gapSave').disabled=points.length<2;msg('지도에서 경로를 차례로 누르세요. 입력한 점 '+points.length+'개');}
  function finish(){active=false;points=[];draft.setMap(null);$('gapDraft').hidden=true;$('gapDraw').disabled=false;map.setCursor('');}
  $('gapDraw').onclick=()=>{active=true;points=[];toggle.checked=true;paint();$('gapName').value='';$('gapDraft').hidden=false;$('gapDraw').disabled=true;map.setCursor('crosshair');draft=new kakao.maps.Polyline({map,path:[],strokeColor:'#ed6825',strokeWeight:6,zIndex:170});refresh();};
  kakao.maps.event.addListener(map,'click',e=>{if(!active)return;points.push([e.latLng.getLng(),e.latLng.getLat()]);refresh();});
  $('gapUndo').onclick=()=>{points.pop();refresh();};
  $('gapCancel').onclick=()=>{finish();msg('그리기를 취소했습니다.');};
  const cloud=window.GunsanCloud;
  const account=document.createElement('div');
  controls.append(account);cloud.install(account);
  $('gapSave').onclick=async()=>{
    const name=$('gapName').value.trim();
    if(!name || new Set(points.map(String)).size<2){msg('구간명과 서로 다른 두 지점을 입력하세요.');return;}
    if(!cloud.loggedIn){account.querySelector('details').open=true;msg('기존 지도 편집 계정으로 로그인 후 저장하세요.');return;}
    const row={id:crypto.randomUUID(),name,coords:points.slice()};
    const feature={type:'Feature',id:row.id,properties:{name},geometry:{type:'LineString',coordinates:row.coords}};
    active=false;
    for(const id of ['gapSave','gapCancel','gapUndo','gapName'])$(id).disabled=true;
    try{await cloud.insertGap(row);shared.push(feature);finish();paint();msg('공용 지도에 저장했습니다.');}
    catch(e){active=true;msg('저장 실패 · '+e.message);}
    finally{for(const id of ['gapSave','gapCancel','gapUndo','gapName'])$(id).disabled=false;}
  };
  paint();cloud.loadGaps().then(rows=>{
    const loaded=rows.map(r=>({type:'Feature',id:r.id,properties:{name:r.name},geometry:{type:'LineString',coordinates:r.coords}}));
    shared=[...loaded,...shared];paint();
  }).catch(()=>msg('공용 구간을 불러오지 못했습니다.'));
}
