// Verify measured landmarks against the art and cut files before GPU replay.
// Run from the project root with node --no-warnings Live2D/Thorns/verify.mjs.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {Behavior} from '../../runtime/motion.mjs'
import {makePose,expressionPose} from '../../runtime/ensemble-pose.mjs'
const require=createRequire(import.meta.url)
const {PNG}=require('pngjs')
const {matte:unprotected}=require('../ensemble.cjs')
const {timing}=require('../../shared/ray.json')
const sheets=require('../../棘刺设定/正式设定.json').skins
const digest=b=>createHash('sha256').update(b).digest('hex')
const root=new URL('../../',import.meta.url)
const checks={
 A1:{solid:[[332,195,'collar'],[389,272,'sleeveR'],[302,674,'weapon'],[423,508,'handR'],[234,163,'handL']],clear:[[430,551],[482,400],[270,672]],
   joints:[['handR','weapon',423,508]],fixed:[['bootL',193,1011],['bootR',419,1013]]},
 A2:{solid:[[364,272,'collar'],[88,391,'coatL'],[121,430,'liquidL'],[556,453,'handR']],clear:[[104,272],[582,418]],
   joints:[['handR','weapon',556,453],['handL','liquidL',113,195]],fixed:[['bootR',314,1006]]},
 B1:{solid:[[335,107,'glasses'],[384,114,'handR'],[149,522,'bags'],[173,482,'handL']],clear:[[574,513],[225,409],[599,185]],
   joints:[['handR','glasses',384,114],['handL','bags',173,482]],fixed:[['bootR',378,1011]]},
 C1:{solid:[[249,120,'handL'],[272,309,'armL'],[436,437,'armR'],[686,716,'weapon'],[537,565,'handR']],clear:[[251,98],[442,651]],
   joints:[['handR','weapon',537,565],['handL','ring',249,120]],fixed:[['handL',249,120],['ring',251,39]]},
 D1:{solid:[[254,492,'cape'],[485,638,'case'],[76,313,'droplets'],[464,513,'handR'],[98,392,'handL']],clear:[[441,431],[474,535]],
   joints:[['handR','case',464,513],['tassel','case',486,779]],fixed:[['bootR',360,1014]]},
 D2:{solid:[[314,386,'beam'],[169,386,'beam'],[469,480,'legR'],[657,421,'handR'],[313,403,'handL']],clear:[[401,722],[587,448],[570,403]],
   joints:[['handR','weapon',657,421],['handL','beam',313,386]],fixed:[['bootR',416,1010]]},
 E1:{solid:[[343,245,'coatL'],[227,428,'coatL'],[301,443,'legL'],[485,453,'sleeveR'],[533,533,'pole'],[556,531,'fingers']],clear:[[219,602],[272,585]],
   joints:[['fingers','pole',556,531],['sleeveL','rail',131,204]],fixed:[['rail',131,204],['seat',307,531],['pole',556,531],['bootR',223,1012]]}
}
const report={}
for(const [id,test] of Object.entries(checks)){
 const folder=new URL('Live2D/Thorns'+id+'/',root)
 const load=f=>readFileSync(new URL(f,folder))
 const rig=JSON.parse(load('rig.json'))
 assert.equal(rig.id,'Thorns'+id)
 const art=load(rig.source)
 assert.equal(digest(art),sheets[id].sha256)
 assert.deepEqual(rig.labels,sheets[id].labels)
 assert.deepEqual(rig.expressions,sheets[id].keys)
 const mapped=([u,v])=>[u-rig.origin[0],v-rig.origin[1]]
 const layers=rig.layers.map(l=>({...l,img:PNG.sync.read(load(l.file))}))
 for(const {w,h,img,id:key} of layers){
   assert.equal(w,img.width,key);assert.equal(h,img.height,key)
   assert.ok(img.data.some((v,i)=>i%4===3&&v>8),id+' empty '+key)
 }
 const alpha=(l,x,y)=>x<l.x||y<l.y||x>=l.x+l.w||y>=l.y+l.h?0:l.img.data[4*(x-l.x+(y-l.y)*l.w)+3]
 for(const row of test.solid){
   const [x,y]=mapped(row)
   const owner=layers.filter(l=>!l.runtimeOnly&&alpha(l,x,y)>63).at(-1)
   assert.equal(owner?.id,row[2],id+' material '+row)
 }
 for(const row of test.clear){
   const [x,y]=mapped(row)
   assert.equal(layers.some(l=>!l.runtimeOnly&&alpha(l,x,y)>16),false,id+' paper '+row)
 }
 // A real negative control. The unprotected matte cut a hole through A1's
 // star insignia, the blade glint in C1 and the beam over D2's open palm.
 let caught=[]
 if(['A1','C1','D2','E1'].includes(id)){
   const src=PNG.sync.read(art)
   const cuts=require('./geometry-'+id+'.cjs').geometry(id,src)
   const raw=unprotected(id,src,cuts)
   caught=test.solid.filter(([x,y])=>raw[y*src.width+x]<64)
   assert.ok(caught.length,id+' negative control did not reproduce')
 }
 const rates={}
 for(const hz of [24,30,60,120]){
   const dt=1/hz,b=new Behavior({timing,head:{x:.5,y:.1,radius:.043}},()=>.49)
   const solve=makePose(rig)
   let drift=0
   for(let n=0;n<hz*5;n++){
     const t=n*dt,grabbed=t>=3&&t<3.4
     const x=t<.7?-.83:t<1.3?.81:t<1.7?-.81:t<2.9?.031*Math.sin(14*t):.46
     const y=t<1?.66:t<1.7?-.64:t<2.9?.002:.41
     const f=expressionPose(rig,{...b.step(dt,x,y,grabbed||t>=4),grabbed},{name:'',amount:0})
     const {project}=solve(f,dt)
     for(const [key,u,v] of test.fixed){
       const at=mapped([u,v])
       assert.deepEqual(project(key,...at),at,rig.id+' drifting support '+key)
     }
     for(const [key,other,u,v] of test.joints){
       const pt=mapped([u,v]),a=project(key,...pt),c=project(other,...pt)
       drift=Math.max(drift,Math.hypot(a[0]-c[0],a[1]-c[1]))
     }
   }
   assert.ok(drift<1e-6,id+' grip drift '+drift)
   rates[hz]={frames:5*hz,drift}
 }
 report[id]={model:rig.id,sha256:rig.sha256,layers:layers.length,...test,caught,rates}
 console.log(rig.id, test.solid.length+' solid',test.clear.length+' clear',caught.length+' reproduced defects','24/30/60/120 Hz contacts OK')
}
if(process.argv.includes('--record')){
 const dest=new URL('.tools/thorns-qa/',root)
 mkdirSync(dest,{recursive:true})
 writeFileSync(new URL('contacts.json',dest),JSON.stringify(report,null,2)+'\n')
}
