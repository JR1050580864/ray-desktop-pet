'use strict'
// Probe the plate before underpaint, then the exported layer alpha and
// desktop projection. Coordinates are unmirrored, without the rig margin.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {PNG}=require('pngjs')
const {matte}=require('./matte.cjs')
const root=path.resolve(__dirname,'../..'),poses=require('./setup.cjs')
const probes={
 A1:[[203,1014,'bootL'],[371,140,'charm'],[202,171,'cat'],[124,350],[299,728],[264,844],[384,117,'weapon'],[456,679,'beltR'],[315,100,'head']],
 A2:[[617,942,'seat'],[463,701,'seat'],[573,616,'charm'],[299,467,'cat'],[308,227],[206,237],[647,247],[572,630,'charm'],[514,246,'head']],
 B1:[[352,519,'legR'],[294,232,'handL'],[578,503,'handR'],[492,946,'cat'],[601,311],[685,428,'seat'],[123,346],[133,360,'seat'],[386,141,'head']],
 C1:[[361,991,'bootL'],[23,971,'weapon'],[501,76,'handR'],[229,680,'weapon'],[215,698,'weapon'],[690,249],[540,135],[466,130,'head'],[350,449,'sleeveL']],
 D1:[[261,1000,'weapon'],[231,404,'handR'],[404,177,'cat'],[694,631],[360,397,'sleeveR'],[245,587,'weapon'],[164,634,'capeL'],[309,124,'head'],[291,125,'fringe']],
 D2:[[449,1009,'bootR'],[149,180,'handL'],[494,222,'prop'],[64,52,'ribbonL'],[680,951],[221,456,'veil'],[157,149,'cup'],[393,601,'guard'],[431,109,'head']],
 E1:[[539,1003,'cat'],[70,394,'handL'],[553,286,'weapon'],[395,312,'partnerArm'],[681,358],[437,846,'chain'],[387,455],[280,138,'partner'],[352,235,'head'],[527,653,'capeR'],[486,806,'cat'],[76,291,'partnerWrap']]
}
// Rest positions with a known rigid support, and matching contact transforms.
const support={A1:'bootL',A2:'seat',B1:'cat',C1:'bootL',D1:'weapon',D2:'bootR',E1:'cat'}
const joins={A1:['weapon','handR'],A2:['weapon','handR'],B1:['weapon','handL'],C1:['weapon','handL'],D1:['weapon','handR'],D2:['cup','handL'],E1:['weapon','handR']}
const load=file=>PNG.sync.read(fs.readFileSync(file))
function checkCut(id,dir,rig){
 const src=load(path.join(dir,rig.source))
 const cuts=require('./geometry-'+id+'.cjs').geometry(id,src),a=matte(id,src,cuts)
 function check(x,y,key){
  const p=x+src.width*y,msg=id+' '+x+','+y+' '+(key||'gap')
  if(!key){assert.ok(a[p]<32,msg+' paper retained');return}
  assert.ok(a[p]>192,msg+' hole')
  assert.equal(cuts.layers[cuts.map[p]-1]?.id,key,msg+' ownership')
  const layer=rig.layers.find(l=>l.id===key),part=load(path.join(dir,layer.file))
  const i=x-rig.origin[0]-layer.x+(y-rig.origin[1]-layer.y)*part.width
  assert.ok(part.data[i*4+3]>192,msg+' layer hole')
 }
 for(const p of probes[id])check(...p)
 if(id==='C1'){
  // The first matte discarded the bright central strip of the rapier.
  // Reproduce the missing texel in memory only and prove the probe fails.
  const index=229+680*src.width,prior=a[index]
  a[index]=0
  assert.throws(()=>check(229,680,'weapon'),/hole/)
  a[index]=prior
 }
 const lips=rig.layers.filter(l=>l.id.startsWith('lip_')||l.id.startsWith('twin_lip_'))
 assert.equal(lips.length,id==='E1'?9:6)
 for(const layer of lips){
  const part=load(path.join(dir,layer.file))
  assert.ok(part.data.some((v,i)=>i%4===3&&v>35),layer.id+' empty')
 }
}
async function main(){
 const {makePose,expressionPose}=await import('../../runtime/phantom.mjs')
 const {Behavior}=await import('../../runtime/motion.mjs')
 const config=require('../../shared/ray.json')
 const reports=[]
 for(const id of Object.keys(poses)){
  const dir=path.join(root,'Live2D','Phantom'+id),rig=require(path.join(dir,'rig.json'))
  checkCut(id,dir,rig)
  const point=([x,y])=>[x-rig.origin[0],y-rig.origin[1]]
  const anchor=point(id==='B1'?rig.contact.cat:rig.contact.anchor),grip=point(rig.contact.grip)
  let worst=0,frames=0
  const delta=([x,y],[u,v])=>Math.hypot(x-u,y-v)
  for(const hz of [24,30,60,120]){
   const step=makePose(rig),motion=new Behavior(config,()=>.4)
   for(let n=0;n<9*hz;n++){
    const t=n/hz,x=t<2?Math.sign(Math.sin(9*t)):t<4?.03*Math.sin(17*t):.9
    const input=motion.step(1/hz,x,t<2?Math.cos(7*t):t<4?0:-.7,t>=8)
    const i=Math.floor(t*1.5)%6,expr={name:rig.expressions[i],amount:Math.min(1,3*(t*1.5-i))}
    const f=expressionPose(rig,input,expr),v=step(f,1/hz)
    const join=joins[id].map(key=>v.project(key,...grip))
    worst=Math.max(worst,delta(...join),delta(anchor,v.project(support[id],...anchor)))
    if(id==='E1'){
     assert.equal(v.partner.weight,i>=3?expr.amount:0)
     assert.ok(v.partner.open>0)
     const shared=point(rig.contact.overlap)
     worst=Math.max(worst,delta(v.project('guard',...shared),v.project('prop',...shared)))
     const sole=point([194,984])
     worst=Math.max(worst,delta(v.project('weapon',...sole),sole))
    }
    frames++
   }
  }
  assert.ok(worst<.001,id+' drift '+worst)
  reports.push({id,materialProbes:probes[id].length,frames,maxDrift:worst})
 }
 console.table(reports)
 fs.writeFileSync(path.join(root,'.tools/phantom-qa/contact.json'),JSON.stringify(reports,null,2)+'\n')
}
main().catch(error=>{console.error(error);process.exitCode=1})
