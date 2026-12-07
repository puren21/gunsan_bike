const {test}=require('node:test'),assert=require('node:assert/strict'),M=require('../crossing-model.js');
const data=(p={차로:'왕복 4차로'},c=[126.71,35.97])=>({type:'FeatureCollection',features:[{type:'Feature',properties:p,geometry:{type:'Point',coordinates:c}}]});
test('crossings expose only lane and hidden id without changing coordinates or input',()=>{const raw=data({차로:' 왕복 4차로 ',명칭:'discard',위치:'discard'}),before=structuredClone(raw),next=M.validate(raw);assert.deepEqual(M.fields,['차로']);assert.deepEqual(Object.keys(next.features[0].properties).sort(),['__crossing_id','차로']);assert.equal(next.features[0].properties.차로,'왕복 4차로');assert.deepEqual(next.features[0].geometry.coordinates,[126.71,35.97]);assert.deepEqual(raw,before);});
test('empty collections and blank or numeric lane values are supported',()=>{assert.deepEqual(M.validate({type:'FeatureCollection',features:[]}).features,[]);assert.equal(M.validate(data({차로:4})).features[0].properties.차로,'4');assert.equal(M.validate(data({차로:''})).features[0].properties.차로,'');});
test('wrong files, invalid coordinates and long lane descriptions fail closed',()=>{assert.throws(()=>M.validate(data({명칭:'보관대'})),/차로/);assert.throws(()=>M.validate(data(undefined,[181,36])));assert.throws(()=>M.validate(data({차로:'x'.repeat(101)})));const raw=data();raw.features.push({...raw.features[0],properties:{차로:'2',__crossing_id:'same'}});raw.features[0].properties.__crossing_id='same';assert.throws(()=>M.validate(raw),/중복/);});
test('existing/new classification survives the unchanged RPC payload and reversible moves',()=>{
 const existing=M.validate(data({__crossing_id:'legacy-7',차로:'왕복 4차로'})).features[0],before=structuredClone(existing);
 const planned=M.regroup(existing,'planned');assert.equal(M.group(existing),'existing');assert.equal(M.group(planned),'planned');assert.deepEqual(existing,before);
 assert.deepEqual(M.validate({type:'FeatureCollection',features:[planned]}).features[0],planned);assert.deepEqual(Object.keys(planned.properties).sort(),['__crossing_id','차로']);assert.deepEqual(planned.geometry,existing.geometry);
 assert.deepEqual(M.regroup(planned,'existing'),existing);assert.deepEqual(M.regroup(planned,'planned'),planned);assert.throws(()=>M.regroup(existing,'wrong'));
});
test('importing or clearing one crossing group preserves the other group and rejects collisions',()=>{
 const existing=M.validate(data({__crossing_id:'a',차로:'2'})).features[0],oldPlanned=M.regroup(M.validate(data({__crossing_id:'b',차로:'4'})).features[0],'planned'),all={type:'FeatureCollection',features:[existing,oldPlanned]},snapshot=structuredClone(all);
 const next=M.replaceGroup(all,data({__crossing_id:'c',차로:'6'}),'planned');assert.deepEqual(M.forGroup(next,'existing'),[existing]);assert.equal(M.forGroup(next,'planned')[0].properties.차로,'6');assert.deepEqual(all,snapshot);
 const cleared=M.replaceGroup(all,{type:'FeatureCollection',features:[]},'planned');assert.deepEqual(cleared.features,[existing]);
 const dup=data({__crossing_id:'x',차로:'2'});dup.features.push(structuredClone(dup.features[0]));assert.throws(()=>M.replaceGroup(all,dup,'planned'),/중복/);
});
