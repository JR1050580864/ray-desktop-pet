// Deterministic timing, anchors, turnarounds, contacts and interruption checks.
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {idleFaces,expressions,expressionPose} from './amiya-idle.mjs'
import {Behavior} from './motion.mjs'
import {makePose} from './amiya-pose.mjs'
const read=file=>JSON.parse(readFileSync(new URL('../'+file,import.meta.url)))
const {timing}=read('shared/ray.json'), op=read('shared/operators.json').Amiya
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const tips={A1:['earL',378,12],A2:['earL',495,57],B:['earL',494,103],C:['earR',714,10]}
const report={}
for(const hz of [24,30,60,120]){
 const dt=1/hz
 let seed=81
 const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
 const idle=idleFaces(random),sequence=[]
 let prior='',gap=0,hold=0,peak=0
 for(let i=0;i<15*hz;i++)assert.equal(idle(dt,true).amount,0)
 for(let i=0;i<175*hz&&sequence.length<12;i++){
   const {name,amount}=idle(dt,false)
   assert.ok(amount>=0&&amount<=1)
   if(name&&!prior){
     assert.ok(gap>=6-dt&&gap<=13+dt*2,'wait '+gap)
     assert.notEqual(name,sequence.at(-1))
     sequence.push(name)
     gap=0;hold=0;peak=0
   }
   if(!name&&prior){
     assert.ok(hold>=2.45-dt&&hold<=3.8+dt)
     assert.equal(peak,1)
   }
   if(name){hold+=dt;peak=Math.max(peak,amount)}
   else gap+=dt
   prior=name
 }
 for(let n=0;n<12;n+=4)assert.deepEqual(new Set(sequence.slice(n,n+4)),new Set(expressions))
 for(let i=0;i<hz;i++)idle(dt,false)
 for(let i=0;i<Math.ceil(.16*hz);i++)idle(dt,true)
 for(let i=0;i<5*hz;i++)assert.equal(idle(dt,false).name,'')
 const results=report[hz]={sequence:sequence.join(' ')}
 for(const [id,skin] of Object.entries(op.skins)){
   const rig=read('Live2D/'+skin.model+'/rig.json'),F=rig.face
   const head=skin.head??op.head,behavior=new Behavior({timing,head},()=>.49),pose=makePose(rig)
   assert.ok(Math.abs((skin.aspect??op.aspect)-rig.width/rig.height)<.00001)
   let minY=Infinity,drift=0,maxStep=0,last=null,freeze,states=new Set()
   let maxReturn=0
   for(let i=0;i<9*hz;i++){
     const sec=i/hz,grabbed=sec>=5&&sec<5.7
     const x=sec<.65?-.82:sec<1.25?.82:sec<1.65?-.82:sec<2.4?0:sec<4.33?.034*Math.sin(12*sec):sec<5?.5:sec<6?-.42:0
     const y=sec<1.25?.65:sec<1.65?-.71:sec<4.33?.008:sec<6?.5:0
     const input=behavior.step(dt,x,y,grabbed||sec>=6)
     states.add(input.state)
     const f=expressionPose({...input,grabbed},{name:'',amount:0})
     const v=pose(f,dt),proj=v.project
     minY=Math.min(minY,proj(...tips[id])[1])
     for(const l of rig.layers)assert.ok(proj(l.id,...l.pivot).every(Number.isFinite),id+' '+l.id)
     if(id==='C'){
       const moon=proj('moon',337.5,93.8),touch=proj('handL',334,149)
       drift=Math.max(drift,Math.abs(distance(moon,touch)-Math.hypot(3.5,55.2)))
       assert.deepEqual(proj('sword',507,590),proj('belt',507,590))
     }
     if(id==='B')assert.deepEqual(proj('rabbit',525,665),proj('handR',525,665))
     if(id.startsWith('A'))assert.deepEqual(proj('bootL',345,F.foot),[345,F.foot])
     else assert.deepEqual(proj('seat',540,F.foot-55),[540,F.foot-55])
     if(last)maxStep=Math.max(maxStep,distance(v.center,last))
     if(grabbed){
       if(!freeze)freeze=v.a
       assert.equal(v.a,freeze)
     }
     if(sec>=8.6)maxReturn=Math.max(maxReturn,Math.abs(v.q))
     last=v.center
   }
   assert.deepEqual(states,new Set(['idle','hover','pet']))
   assert.ok(drift<1e-6 && maxReturn<.05 && maxStep<12 && minY>0)
   const neutral=behavior.step(dt,0,0,true)
   for(const key of expressions){
     const f=expressionPose({...neutral,eyeL:0,eyeR:0},{name:key,amount:1})
     assert.equal(f.eyeL+f.eyeR,0)
     if(key==='smile')assert.equal(f.smile,1)
     if(key==='down')assert.ok(f.gazeY<-.6)
     if(key==='wonder')assert.equal(f.wonder,1)
     if(key==='sky')assert.ok(f.gazeY>.6)
   }
   results[id]={earTopPx:+minY.toFixed(3),headStepPx:+maxStep.toFixed(3),returnToCenter:+maxReturn.toFixed(4),moonDriftPx:drift}
 }
 console.log(hz,JSON.stringify(results))
}
if(process.argv.includes('--record'))writeFileSync(new URL('../分析/阿米娅动态实测.json',import.meta.url),JSON.stringify(report,null,2)+'\n')
