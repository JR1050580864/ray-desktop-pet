'use strict'
// Source coordinates, in pixels of the full page. Probe both the inspected
// plate and actual WebGL composite. A one-pixel line can have partial alpha.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {createHash}=require('node:crypto')
const {PNG}=require('pngjs')
const {makePose,expressionPose}=require('../../runtime/ensemble-pose.mjs')
const {Behavior}=require('../../runtime/motion.mjs')
const {timing}=require('../../shared/ray.json')
const catalog=require('../../shared/operators.json').Exusiai
const config=require('./setup.cjs')
const dir=path.resolve(__dirname,'../../.tools/exusiai-qa')
const manifest=require('../../能天使设定/正式设定.json')
const get=file=>PNG.sync.read(fs.readFileSync(file))
const {hands,checkHandFrames,checkHandLayer}=require('../hand-opacity.cjs')
const witnesses={
 A1:[[235,295],[249,353],[350,419],[271,463]],
 A2:[[71,324],[199,414],[453,394],[298,604]],
 B1:[[238,717],[207,751],[282,626],[416,117]],
 C1:[[146,239],[217,312],[304,525],[366,427]],
 D1:[[207,455],[235,456],[341,355],[420,173]],
 F1:[[322,196],[257,574],[297,704],[403,665],[299,797]],
 F2:[[123,233],[272,452],[346,121],[241,752]],
 G1:[[284,451],[327,467],[450,341],[494,845],[171,877]],
 G2:[[149,567],[401,237],[438,774],[139,636],[428,547]]
}
// Expected uppermost owner at each witness, grip, gesture and support.
// Last entry is the neighbouring layer which drives the opening.
const owners={
 A1:'body body sleeveR body handR handL bootL bootR halo',
 A2:'wingL cape panel handR handR handL bootL halo',
 B1:'legL legL band handR handL handR bootL bootR halo',
 C1:'armL armL skirt weapon handR handL bootL bootR halo',
 D1:'legL legL body gear handR handL stand bootR bootL halo',
 F1:'head legL legL legR legL handR handR bootL bootR halo',
 F2:'wingL legL weapon legR handL handR prop legL',
 G1:'weapon handL handR companion basket handL handR skirt basket bootL skirt',
 G2:'handL pendant companion basket prop handL handR bootL stand companion halo'
}
function projectFrames(id,rig){
 const {head}=catalog.skins[id],pose=makePose(rig)
 const initial=new Behavior({timing,head},()=>.491).step(1/60,0,0,true)
 return [['left',-1],['right',1],...rig.expressions.map(k=>[k,0])].map(([name,x])=>{
  const input={...initial,time:0,yaw:x,roll:.45*x,follow:true,gazeX:x,gazeY:0,breath:0,eyeL:1,eyeR:1,
   turn:{...initial.turn,neck:x,thorax:x,pelvis:x,leeward:x,pleat:x,lookUp:0,lift:0,support:0}}
  const f=expressionPose(rig,input,{name:x?'':name,amount:x?0:1})
  return {name,pixels:get(path.join(dir,id+'-'+name+'.png')),project:pose(f,.4).project}
 })
}
function checkAlpha(n,inside,description){
 if(inside)assert.ok(n>=190,description+' should be solid, alpha '+n)
 else assert.ok(n<32,description+' should be open, alpha '+n)
}
function probe(p,x,y,inside,description){
 assert.ok(x>=0&&y>=0&&x<p.width&&y<p.height,description+' outside image')
 checkAlpha(p.data[4*(x+p.width*y)+3],inside,description)
}
function verify(id){
 const ref=manifest.skins[id],rig=require('../Exusiai'+id+'/rig.json')
 assert.equal(rig.id,catalog.skins[id].model)
 const spec=hands[rig.id]
 const {contact,origin:[ox,oy]}=rig
 const source=fs.readFileSync(path.resolve(__dirname,'../../能天使设定',ref.file))
 assert.equal(createHash('sha256').update(source).digest('hex'),ref.sha256)
 const src=PNG.sync.read(source)
 const pristine=get(path.join(dir,id+'.png'))
 const rendered=get(path.join(dir,id+'-neutral.png'))
 const report=JSON.parse(fs.readFileSync(path.join(dir,id+'-metrics.json'),'utf8'))
 const folder=path.resolve(__dirname,'../'+rig.id)
 const inputs=['rig.json',rig.id+'.psd','export/'+rig.id+'.p2lrt']
 if(spec){
  const layer=rig.layers.find(l=>l.id===spec.layer)
  assert.ok(layer,rig.id+' missing hand layer '+spec.layer)
  inputs.push(layer.file,path.join(dir,id+'.png'))
  checkHandFrames(rig.id,report)
 }
 const latest=Math.max(...inputs.map(f=>fs.statSync(path.resolve(folder,f)).mtimeMs))
 for(const suffix of ['-metrics.json','-neutral.png','-nine.png','-expressions.png','-motion.png','-edges.png','-left.png','-right.png',...rig.expressions.map(k=>'-'+k+'.png')]){
  assert.ok(fs.statSync(path.join(dir,id+suffix)).mtimeMs>=latest,id+suffix+' needs a fresh WebGL replay')
 }
 const audit=require(path.join(folder,'export',rig.id+'.audit.json'))
 assert.equal(audit.psd,createHash('sha256').update(fs.readFileSync(path.join(folder,rig.id+'.psd'))).digest('hex'))
 assert.equal(rig.sha256,ref.sha256)
 assert.equal(report.sha256,rig.sha256)
 assert.equal(report.model,rig.id)
 assert.equal(report.meshes,audit.drawables)
 assert.ok(report.frames>=206&&report.chin<.04&&report.lip<.06)
 assert.ok(report.faceAlpha>=245&&report.anchor>=245)
 assert.deepEqual(rig.contact,ref.contact)
 assert.deepEqual(rig.contact,config[id].contact)
 assert.deepEqual(rig.expressions,ref.keys)
 assert.deepEqual(report.flips,[])
 assert.equal(report.errors,0)
 assert.ok(report.hover&&report.pet&&report.release)
 assert.equal(report.skipped,contact.hiddenEye??null)
 for(const i of [0,1]){
  const travel=report.travel.map(v=>v[i])
  if(i===report.skipped)assert.deepEqual(travel,[null,null,null])
  else assert.ok(travel[0]<travel[1]&&travel[1]<travel[2]&&travel[2]-travel[0]>3,id+' gaze travel '+travel)
 }
 const solids=[...witnesses[id],contact.grip,contact.gesture,...contact.support]
 const openings=[contact.opening]
 const owner=owners[id].split(' '),frames=projectFrames(id,rig)
 if(spec){
  owner.splice(solids.length,0,...spec.solid.map(()=>spec.layer))
  solids.push(...spec.solid)
  owner.push(...spec.clear.map(()=>spec.layer))
  openings.push(...spec.clear)
 }
 const probes=[...solids,...openings]
 assert.equal(owner.length,probes.length)
 const parts=rig.layers.filter(l=>!l.runtimeOnly).map(l=>({...l,pixels:get(path.join(folder,l.file))}))
 for(const [index,[x,y]] of probes.entries()){
  const solid=index<solids.length
  const j=4*(x+src.width*y)
  if(!solid)assert.ok(Math.min(...src.data.subarray(j,j+3))>233,id+' original paper '+[x,y])
  const u=x-ox,v=y-oy,above=parts.filter(l=>u>=l.x&&v>=l.y&&u<l.x+l.w&&v<l.y+l.h&&l.pixels.data[4*(u-l.x+l.w*(v-l.y))+3]>144)
  assert.equal(above.at(-1)?.id,solid?owner[index]:undefined,id+' owner '+[x,y])
  for(const [stage,p] of [['matte',pristine],['renderer',rendered]]){
   probe(p,x-ox,y-oy,solid,id+' '+stage+' '+[x,y])
  }
  for(const {name,pixels,project} of frames){
   const [a,b]=project(owner[index],u+.5,v+.5).map(Math.floor)
   probe(pixels,a,b,solid,id+' '+name+' '+[x,y]+' -> '+[a,b])
  }
 }
 if(spec){
  const hand=parts.find(l=>l.id===spec.layer)
  checkHandLayer(rig,hand,hand.pixels)
 }
 if(id==='F1'){
  const old=path.resolve(dir,'../exusiai-f1-hand/before/F1-neutral.png')
  if(fs.existsSync(old))assert.throws(()=>probe(get(old),406-ox,141-oy,true,'before'),/should be solid, alpha 0$/)
 }
 // Exercise the actual coordinate transform with synthetic local defects on
 // a scratch copy. These small failures don't change the bounding box.
 if(id==='A1'||id==='B1'){
  const inside=id==='B1',[x,y]=inside?witnesses.B1[0]:contact.opening
  const bad={width:rendered.width,height:rendered.height,data:Buffer.from(rendered.data)}
  bad.data[4*((x-ox)+(y-oy)*bad.width)+3]=inside?0:255
  assert.throws(()=>probe(bad,x-ox,y-oy,inside,id),inside?/should be solid/:/should be open/)
 }
 for(const [i,key] of rig.expressions.entries()){
  const lip=rig.layers.find(p=>p.id==='lip_'+key)
  const layer=get(path.join(__dirname,'../'+rig.id,lip.file))
  assert.ok(layer.data.some((a,i)=>i%4===3&&a>48),key+' empty lip mask')
  assert.ok(fs.statSync(path.join(dir,id+'-'+key+'.png')).size>1000)
 }
 console.log(rig.id,report.frames,'frames, 6 expressions,',probes.length,'material/anchor checks')
}
if(require.main===module){
 for(const id of process.argv.length>2?process.argv.slice(2):Object.keys(config))verify(id)
}
module.exports={verify}
