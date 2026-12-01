function installGapEditor(map, getToken) {
  const $ = id => document.getElementById(id);
  const panel = $('gapLocation').parentElement;
  const select = $('gapLocation'), toggle = $('gapToggle');
  const controls = document.createElement('div');
  controls.innerHTML = '<button type="button" id="gapDraw">선 그리기</button> <button type="button" id="gapShare">공용 지도에 저장</button><div id="gapDraft" hidden><label>구간명 <input id="gapName" maxlength="80"></label><br><button id="gapUndo">마지막 점 취소</button> <button id="gapSave">이 기기에 저장</button> <button id="gapCancel">취소</button></div><label id="gapAuth" hidden>GitHub 저장 토큰 <input type="password" id="gapToken" autocomplete="off"></label><small id="gapStatus" role="status"></small>';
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
    select.replaceChildren(new Option('직접 입력한 단절구간 ('+collection().length+'개)',''));
    for(const f of collection()){
      select.add(new Option(f.properties.name,f.id));
      if(toggle.checked)drawings.push(new kakao.maps.Polyline({map,path:pathOf(f),strokeColor:'#ae1854',strokeWeight:7,zIndex:150}));
    }
  }
  toggle.onchange=paint;
  select.onchange=()=>{const f=collection().find(f=>f.id===select.value);if(!f)return;toggle.checked=true;paint();select.value=f.id;const b=new kakao.maps.LatLngBounds();pathOf(f).forEach(p=>b.extend(p));map.setBounds(b);};
  function refresh(){draft.setPath(points.map(coord));$('gapUndo').disabled=!points.length;$('gapSave').disabled=points.length<2;msg('지도에서 경로를 차례로 누르세요. 입력한 점 '+points.length+'개');}
  function finish(){active=false;points=[];draft.setMap(null);$('gapDraft').hidden=true;$('gapDraw').disabled=false;map.setCursor('');}
  $('gapDraw').onclick=()=>{active=true;points=[];toggle.checked=true;paint();$('gapName').value='';$('gapDraft').hidden=false;$('gapDraw').disabled=true;map.setCursor('crosshair');draft=new kakao.maps.Polyline({map,path:[],strokeColor:'#ed6825',strokeWeight:6,zIndex:170});refresh();};
  kakao.maps.event.addListener(map,'click',e=>{if(!active)return;points.push([e.latLng.getLng(),e.latLng.getLat()]);refresh();});
  $('gapUndo').onclick=()=>{points.pop();refresh();};
  $('gapCancel').onclick=()=>{finish();msg('그리기를 취소했습니다.');};
  $('gapSave').onclick=()=>{
    const name=$('gapName').value.trim();if(!name){msg('구간명을 입력하세요.');$('gapName').focus();return;}
    if(new Set(points.map(String)).size<2){msg('서로 다른 두 지점 이상을 입력하세요.');return;}
    const next=[...local,{type:'Feature',id:crypto.randomUUID(),properties:{name},geometry:{type:'LineString',coordinates:points.slice()}}];
    try {localStorage.setItem(key,JSON.stringify(next));}catch{msg('기기 저장 실패. 입력한 선은 유지됩니다.');return;}
    local=next;finish();paint();msg('이 기기에 저장했습니다.');
  };
  $('gapShare').onclick=async()=>{
    if(!local.length){msg('먼저 선을 그려 이 기기에 저장하세요.');return;}
    const token=getToken()||$('gapToken').value.trim();
    if(!token){$('gapAuth').hidden=false;$('gapToken').focus();msg('토큰 입력 후 공용 지도에 저장을 누르세요.');return;}
    $('gapToken').value='';$('gapAuth').hidden=true;
    const url='https://api.github.com/repos/puren21/gunsan_bike/contents/data/route-gaps.geojson', headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json'};
    $('gapShare').disabled=true;
    try{
      const res=await fetch(url+'?ref=main',{headers,cache:'no-store'});if(!res.ok)throw Error(res.status);
      const obj=await res.json(), saved=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(obj.content),s=>s.charCodeAt(0))));
      const merged=new Map(saved.features.map(f=>[f.id,f]));local.forEach(f=>merged.set(f.id,f));saved.features=[...merged.values()];
      const content=btoa(Array.from(new TextEncoder().encode(JSON.stringify(saved)),c=>String.fromCharCode(c)).join(''));
      const put=await fetch(url,{method:'PUT',headers,body:JSON.stringify({branch:'main',sha:obj.sha,message:'직접 입력한 단절구간 저장',content})});if(!put.ok)throw Error(put.status);
      shared=saved.features;paint();msg('공용 지도에 저장했습니다. 배포 후 다른 기기에도 표시됩니다.');
    }catch(e){msg('공용 저장 실패 ('+e.message+'). 기기 저장본은 유지됩니다.');}finally{$('gapShare').disabled=false;}
  };
  paint();fetch('data/route-gaps.geojson?v=manual',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(g=>{shared=g.features.filter(f=>f.id && f.properties.name);paint();}).catch(()=>msg('공용 구간을 불러오지 못했습니다.'));
}
