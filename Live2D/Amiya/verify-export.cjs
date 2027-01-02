// Verify a single generation, including the native P2L model rather than only
// checking the existence of Cubism files. Full editor playback is a separate test.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const [, , directory, stage, expectedPSD] = process.argv
const root = path.resolve(directory)
const local = name => fs.readFileSync(path.resolve(root,name))
const hash = data => createHash('sha256').update(data).digest('hex')
const rig = JSON.parse(local('rig.json'))
const {id,width,height} = rig
assert.match(id,/^(?:Amiya(?:A1|A2|B|C)|Lemuen[ABC]|(?:Humus|Yao|Lutuo|Zhisong|Meila)(?:A1|A2|B1)|DagdaA[12]|Marcille(?:A1|A2|B)|Lappland(?:A[12]|B1|C[12]|D1)|(?:Phantom|Thorns)(?:A[12]|[BCE]1|D[12])|Exusiai(?:[AFG][12]|[BCD]1)|Logos(?:A[12]|[BC]1))$/)
const illustrated=!id.startsWith('Amiya')
const custom=illustrated?rig.expressions:['smile','surprised','focus','lowered','upward']
if(illustrated){
  assert.equal(new Set(custom).size,6)
  assert.equal(hash(local(rig.expressionSource)),rig.expressionHash)
}
const folder = path.resolve(stage || path.join(root,'export'))
const file = path.join(folder,id+'.audit.json')
const prior = stage ? null : JSON.parse(fs.readFileSync(file))

const psd = hash(local(id+'.psd'))
assert.equal(psd, (prior ? prior.psd : expectedPSD).trim().toLowerCase(), 'Changed PSD, rebuild the rig')
assert.equal(hash(local(rig.source)), rig.sha256.toLowerCase(), 'Source artwork changed')
const files = {}
function read(name, signature) {
  const full = path.resolve(folder,name)
  assert.ok(full.startsWith(folder+path.sep), 'Invalid reference: '+name)
  const data = fs.readFileSync(full)
  if (signature) assert.equal(data.toString('latin1',0,signature.length),signature,name)
  files[name] = hash(data)
  return data
}
const json = name => JSON.parse(read(name))
const model = json(id+'.psd2live.json'), binding = json(id+'.binding.json')
assert.equal(model.generator,'PSD2Live 4.1.3')
assert.equal(model.model,id)
assert.deepEqual(model.canvas,{width,height})
assert.equal(model.config.meshSpacing,16)
assert.equal(model.config.atlasSize,4096)
assert.equal(binding.summary.error_count,0,JSON.stringify(binding.geometry))
const tuned = binding.summary.unbound_parameters === 0
if (stage) {
  assert.ok(tuned, 'One or more parameters have no binding')
  assert.equal(binding.summary.warning_count,0,JSON.stringify(binding.summary))
}
assert.deepEqual(model.layers.map(l=>l.source), rig.layers.filter(l=>!l.runtimeOnly).map(l=>l.name))
read(id+'.p2l','PK\x03\x04')
for (const name of [id+'.cmo3',id+'.can3']) read(name,'CAFF')
const ref = json(id+'.model3.json').FileReferences
assert.equal(read(ref.Moc,'MOC3')[4],model.mocVersion)
assert.equal(ref.Textures.length, model.summary.atlasPages)
for (const texture of ref.Textures) {
  const data = read(texture,'\x89PNG\r\n\x1a\n')
  for (const offset of [16,20]) assert.equal(data.readUInt32BE(offset),4096)
}
const parameters = json(ref.DisplayInfo).Parameters.map(p=>p.Id)
const binary = read(ref.Moc)
assert.equal(new Set(parameters).size, parameters.length)
for (const name of parameters) assert.ok(binary.includes(name+'\0'), 'MOC3 lacks exported parameter '+name)
const check = p => assert.ok(parameters.includes(p),'Missing Cubism parameter '+p)
const phys = json(ref.Physics)
assert.ok(phys.Meta.PhysicsSettingCount > 0)
assert.equal(phys.Meta.PhysicsSettingCount, phys.PhysicsSettings.length)
for (const g of phys.PhysicsSettings) {
  g.Input.forEach(i=>check(i.Source.Id))
  g.Output.forEach(o=>check(o.Destination.Id))
}
const motions = Object.values(ref.Motions).flat()
assert.ok(motions.some(m=>m.File===id+'.watch.motion3.json'))
for(const m of motions) {
  const motion = json(m.File)
  assert.ok(motion.Meta.Duration > 0 && motion.Meta.CurveCount === motion.Curves.length)
  for(const c of motion.Curves) if(c.Target==='Parameter') check(c.Id)
}
for(const exp of ref.Expressions) json(exp.File).Parameters.forEach(p=>check(p.Id))
const native = json(id+'.p2lrt.report.json')
assert.deepEqual(native.losses,[])
assert.equal(native.compiler,'4.1.3')
const wasm = local('../../runtime/lib/p2l_runtime.wasm')
const api = new WebAssembly.Instance(new WebAssembly.Module(wasm),{}).exports
const bytes=read(id+'.p2lrt','P2LRT')
const ptr=api.p2l_alloc(bytes.length), scratch=api.p2l_alloc(512)
const text=pos=>{
  const b=new Uint8Array(api.memory.buffer,pos)
  return new TextDecoder().decode(b.subarray(0,b.indexOf(0)))
}
new Uint8Array(api.memory.buffer,ptr,bytes.length).set(bytes)
const r=api.p2l_rig_load(ptr,bytes.length,scratch,512)
if(!r)throw Error(text(scratch))
api.p2l_dealloc(ptr,bytes.length)
const names=kind=>Array.from({length:api['p2l_'+kind+'_count'](r)},(_,i)=>text(api['p2l_'+kind+'_id'](r,i)))
const ids=names('parameter'), meshes=names('mesh'), clips=names('clip'), expressions=names('expression')
assert.deepEqual(meshes.slice().sort(),model.layers.map(l=>l.drawable).sort())
assert.equal(meshes.length,model.summary.drawables)
assert.equal(ids.length,model.summary.parameters)
assert.equal(ids.length,parameters.length)
assert.equal(clips.length,motions.length)
assert.equal(expressions.length,ref.Expressions.length)
assert.ok(clips.includes('Watch'))
for (const key of custom) {
  assert.ok(expressions.includes(key),'Missing native expression '+key)
  const file=id+'.'+key+'.exp3.json'
  assert.ok(ref.Expressions.some(e=>e.File===file),'Missing Cubism expression '+key)
  const entries=json(file).Parameters
  assert.ok(entries.length>=8 && entries.every(p=>Number.isFinite(p.Value)),key)
  assert.ok(entries.some(p=>p.Id==='ParamEyeLOpen'&&p.Blend==='Multiply'),key+' should allow blinks')
}
// Generated physics IDs contain punctuation in P2L. Cubism exports the same
// chains with safe identifiers. Confirm the type, number and common controls.
ids.filter(id=>!id.startsWith('modifier:')).forEach(check)
for(const chain of ['Front']) {
  const raw=ids.filter(id=>id.startsWith('modifier:')&&Buffer.from(id.split(':')[2],'hex').toString().includes(':'+chain+':'))
  assert.ok(raw.length>0)
  assert.equal(raw.length,parameters.filter(p=>p.includes('_chain_parameter_'+chain+'_')).length)
}
api.p2l_behaviors(r,0)
const set=(id,value)=>{
  assert.ok(ids.includes(id),id)
  api.p2l_set_parameter(r,ids.indexOf(id),value)
}
const points=i=>new Float32Array(api.memory.buffer,api.p2l_mesh_vertices(r,i),2*api.p2l_mesh_vertex_count(r,i))
const topology={}
for (const [i,name] of meshes.entries()) {
  const vertices = api.p2l_mesh_vertex_count(r,i)
  const at = api.p2l_mesh_indices(r,i,scratch)
  const length = new Uint32Array(api.memory.buffer,scratch,1)[0]
  const indices = new Uint32Array(api.memory.buffer,at,length)
  assert.ok(length>0 && length%3===0 && indices.every(j=>j<vertices),name)
  assert.ok(new Float32Array(api.memory.buffer,api.p2l_mesh_uvs(r,i),2*vertices).every(Number.isFinite),name)
  topology[name]={vertices,triangles:length/3}
}
const vertices=Object.values(topology).reduce((a,x)=>a+x.vertices,0)
const triangles=Object.values(topology).reduce((a,x)=>a+x.triangles,0)
const sample=()=>{
  api.p2l_update(r,0)
  return meshes.map((id,i)=>{
    const xy=points(i)
    assert.ok(xy.every(Number.isFinite),id)
    return xy.slice()
  })
}
function displacement(ref,match){
  let max=0
  for(const [i,id] of meshes.entries()) if(match.test(id)){
    const pos=points(i)
    for(let j=0;j<pos.length;j++)max=Math.max(max,Math.abs(pos[j]-ref[i][j]))
  }
  return +max.toFixed(5)
}
const probes={}
for(const [id,value,part] of [
  ['EyeLOpen',0,/EyewhiteL|EyelashL/],['EyeROpen',0,/EyewhiteR|EyelashR/],
  ['EyeBallX',.7,/Irides/],['EyeBallY',-.6,/Irides/],['AngleX',8,/Face/],['AngleY',-6,/Headwear|Face/],
  ['BrowLY',.6,/EyebrowL/],['BrowRY',.6,/EyebrowR/],['BodyAngleX',4,/Topwear/],['Breath',1,/Topwear/],
  ['MouthForm',.5,/Mouth/],
  ...(tuned ? [['ArmLSwing',.7,/HandwearL/],['ArmRSwing',.7,/HandwearR/]] : [])
]){
  const neutral=id.endsWith('Open')?1:0
  set('Param'+id,neutral)
  const before=sample()
  set('Param'+id,value)
  sample()
  const delta=displacement(before,part)
  probes[id]={value,maxComponentPx:delta}
  if(tuned || id!=='MouthForm')assert.ok(delta>.001,'Unresponsive '+id)
  if(id.endsWith('Open')) {
    const alpha=api.p2l_mesh_opacity(r,meshes.indexOf('ArtMeshEyewhite'+id[3]))
    probes[id].closedAlpha=alpha
    assert.ok(alpha<.01,'Closed sclera remains visible')
    if(tuned) {
      const iris=api.p2l_mesh_opacity(r,meshes.indexOf('ArtMeshIrides'+id[3]))
      probes[id].closedIrisAlpha=iris
      assert.ok(iris<.01,'Closed iris remains visible')
    }
  }
  set('Param'+id,neutral)
}
const dynamics={frontHair:{}}
let rest
for(let i=0;i<=390;i++){
  const d=i>=75 && i<100?1:0
  set('ParamAngleX',7*d)
  set('ParamBodyAngleX',3*d)
  api.p2l_update(r,1/60)
  if(i===74)rest=sample()
  if(i<100)continue
  for(const [key,part] of [['frontHair',/FrontHair/]]) {
    const obj=dynamics[key], v=displacement(rest,part)
    obj.peakPx=Math.max(obj.peakPx||0,v)
    if(i===249)obj.after2_5sPx=v
    if(i===389)obj.after4_83sPx=v
  }
}
for(const [key,obj] of Object.entries(dynamics)) assert.ok(obj.peakPx>.01&&obj.after4_83sPx<.15,key+' damping '+JSON.stringify(obj))
api.p2l_clear_parameter_overrides(r)
for(const [i,name] of clips.entries()){
  api.p2l_play(r,i)
  for(let j=0;j<32;j++)api.p2l_update(r,1/60)
  assert.ok(api.p2l_clip_time(r)>0,'Clip '+name)
  sample()
}
// Stop clips before comparing each portrait with a settled neutral pose.
api.p2l_play(r,-1)
for(const [i,name] of expressions.entries()){
  api.p2l_expression(r,-1)
  for(let j=0;j<60;j++)api.p2l_update(r,1/60)
  const before=sample()
  api.p2l_expression(r,i)
  for(let j=0;j<36;j++)api.p2l_update(r,1/60)
  assert.ok(api.p2l_expressions_playing(r)>0,name)
  sample()
  assert.ok(displacement(before,/Irides|Eyebrow|MouthClose/)>.01,'No facial response to '+name)
  if(!custom.includes(name))continue
  const values=new Float32Array(api.memory.buffer,api.p2l_parameter_current(r),ids.length)
  for(const p of json(id+'.'+name+'.exp3.json').Parameters) {
    // The default baseline is 1 for eye openness and 0 for our additive axes.
    const actual=values[ids.indexOf(p.Id)]
    assert.ok(Math.abs(actual-p.Value)<.005,name+' '+p.Id+' '+actual+' vs '+p.Value)
  }
}
api.p2l_rig_free(r)
api.p2l_dealloc(scratch,512)
const audit={id,source:rig.sha256,psd,wasm:hash(wasm),compiler:native.compiler,
  canvas:model.canvas, ...model.summary, meshSpacing:model.config.meshSpacing,vertices,triangles,
  physicsGroups:phys.PhysicsSettings.length,clips,expressions,probes,dynamics,topology,
  binding:binding.summary,warnings:model.warnings.map(x=>x.slice(0,140)),files}
if(prior)assert.deepEqual(audit,prior,'Files, binding or parameter response changed')
else fs.writeFileSync(file,JSON.stringify(audit,null,2)+'\n')
console.log(id,'OK',meshes.length,'meshes',vertices,'vertices',triangles,'triangles',ids.length,'parameters',phys.PhysicsSettings.length,'physics groups')
console.log('Release dynamics (px)',dynamics,'Binding diagnostics',binding.summary)
