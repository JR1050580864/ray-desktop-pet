// Deterministic replay of the five operators' own source geometry and behaviour.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {Behavior} from './motion.mjs'
import {headTouchRadius} from './viewport.mjs'
import {idleFaces} from './amiya-idle.mjs'
const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url)))
const {timing}=read('shared/ray.json'),catalog=read('shared/operators.json')
const report={},still={name:'',amount:0}
const selected=process.argv.slice(2)
function timingCheck(rig,hz){
 let seed=72
 const idle=idleFaces(()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),rig.expressions)
 const dt=1/hz,order=[]
 let last='',gap=0,duration=0
 for(let i=0;i<340*hz;i++){
  const {name,amount}=idle(dt,false)
  assert.ok(amount>=0&&amount<=1)
  if(name&&!last){
   assert.ok(gap>6-2*dt&&gap<=13+2*dt)
   assert.notEqual(name,order.at(-1))
   order.push(name)
   gap=0
  }
  if(name)duration+=dt
  else{
   if(last)assert.ok(duration>=2.45-2*dt&&duration<=3.8+dt)
   duration=0;gap+=dt
  }
  if(order.length===19&&amount===1)break
  last=name
 }
 assert.equal(order.length,19)
 for(let i=0;i<18;i+=6)assert.deepEqual(new Set(order.slice(i,i+6)),new Set(rig.expressions))
 let fade=0,state
 do{state=idle(dt,fade===0);fade+=dt}while(state.name&&fade<.3)
 assert.ok(!state.name&&fade<=.16+dt)
 for(let i=0;i<14*hz;i++)assert.equal(idle(dt,true).name,'')
 return {cycles:3,order:order.slice(0,18),fade}
}
function verify(rig,head,hz,{makePose,expressionPose}){
 const b=new Behavior({head:{...head},timing},()=>.495),pose=makePose(rig)
 const F=rig.face,dt=1/hz
 let closed=0,gripError=0,anchorError=0,blinkError=0,eyeChin=0,mouthChin=0
 for(let i=0;i<20*hz;i++){
  const t=i*dt,k=t<7?0:t<14?1:.5+.5*Math.cos(6*t)
  const [a,c]=F.eyes,px=(a[0]+(c[0]-a[0])*k+.5*Math.sin(t*21))/rig.width,py=(a[1]+(c[1]-a[1])*k)/rig.height
  b.config.head.radius=headTouchRadius(head,py,b.lastInside)
  const input=b.step(dt,(px-head.x)*rig.width/rig.height,head.y-py)
  assert.equal(b.lastInside,false,rig.id+' eye inside crown')
  const f=expressionPose(rig,input,still)
  blinkError=Math.max(blinkError,Math.abs(f.eyeL-f.eyeR))
  if(f.eyeL<.08)closed++
 }
 assert.ok(closed>0&&blinkError<1e-6)
 const start=b.step(dt,0,0,true)
 for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
  const x=i/4,y=j/4
  const v=pose(expressionPose(rig,{...start,roll:x*.45,yaw:x,turn:{...start.turn,neck:x,lookUp:y},gazeX:x,gazeY:y},still),dt)
  const vertical=([u,w])=>w*Math.cos(v.roll)-u*Math.sin(v.roll)
  const chin=vertical(v.project('head',F.cx,F.chin)),lip=vertical(v.project('mouth',...F.mouth))
  const eyes=(vertical(v.sockets[0])+vertical(v.sockets[1]))/2
  mouthChin=Math.max(mouthChin,Math.abs((chin-lip)/(F.chin-F.mouth[1])-1))
  eyeChin=Math.max(eyeChin,Math.abs((chin-eyes)/(F.chin-(F.eyes[0][1]+F.eyes[1][1])/2)-1))
  for(const [i,e] of v.eyeInfo.entries()){
   if(rig.contact.hiddenEye===i)continue
   assert.ok(!x||x*e.dx>0)
   assert.ok(!y||y*e.dy<0)
  }
 }
 assert.ok(eyeChin<.04&&mouthChin<.06)
 const states=new Set(),anchor=rig.layers.filter(l=>l.kind==='fixed')
 const grip=rig.contact.grip.map((v,i)=>v-rig.origin[i])
 const rigid=rig.layers.filter(l=>l.kind==='grip'||l.kind==='shaft')
 const dist=([a,b],[c,d])=>Math.hypot(a-c,b-d)
 let prior,lag=0,settled=0
 b.config.head.radius=head.radius
 for(let i=0;i<10*hz;i++){
  const t=i*dt,grabbed=t>=5.2&&t<6
  const x=t<.5?1:t<1?-1:t<1.6?1:t<2.5?0:t<4.6?.032*Math.sin(12*t):.72
  const y=t<1?.62:t<1.6?-.62:t<4.6?.004:.45
  const input=b.step(dt,x,y,grabbed||t>=6)
  const v=pose(expressionPose(rig,{...input,grabbed},still),dt)
  if(grabbed){assert.equal(v.a,prior.a);assert.equal(v.q,prior.q)}
  prior=v;states.add(input.state)
  lag=Math.max(lag,Math.abs(v.lag.wave))
  if(t>9.8)settled=Math.max(settled,Math.abs(v.lag.wave))
  for(const l of anchor)anchorError=Math.max(anchorError,dist(v.project(l.id,...l.pivot),l.pivot))
  if(rigid.length>1)for(const l of rigid.slice(1))
   gripError=Math.max(gripError,dist(v.project(l.id,...grip),v.project(rigid[0].id,...grip)))
  if(i%4===0)for(const l of rig.layers)assert.ok(v.project(l.id,...l.pivot).every(Number.isFinite),rig.id+' '+l.id)
 }
 assert.deepEqual(states,new Set(['idle','hover','pet']))
 assert.ok(lag>.1&&settled<.1)
 assert.ok(anchorError<.01&&gripError<.01,rig.id+' displaced anchor or grip')
 return {timing:timingCheck(rig,hz),hz,nearEyeFrames:20*hz,closed,blinkError,eyeChin,mouthChin,lag,settled,
    anchors:anchor.map(l=>l.id),anchorError,rigid:rigid.map(l=>l.id),gripError}
}
for(const op of ['Lappland','Phantom','Exusiai','Logos','Thorns']){
 const {name,driver,skins}=catalog[op],approved=read(name+'设定/正式设定.json')
 const code=await import('./'+driver+'.mjs')
 for(const [id,{head,model}] of Object.entries(skins)){
  if(selected.length&&!selected.includes(model)&&!selected.includes(op))continue
  const rig=read('Live2D/'+model+'/rig.json'),art=approved.skins[id]
  assert.equal(rig.id,model);assert.equal(rig.sha256,art.sha256)
  assert.deepEqual(rig.expressions,art.keys);assert.deepEqual(rig.labels,art.labels)
  for(const key of art.keys)assert.ok(rig.poses[key]?.length===8&&rig.layers.some(l=>l.id==='lip_'+key))
  const rows=report[model]=[24,30,60,120].map(hz=>verify(rig,head,hz,code))
  console.log(model,rows[0].anchors.join(','),rows[0].rigid.join(','),'max drift',Math.max(...rows.map(r=>r.anchorError)),Math.max(...rows.map(r=>r.gripError)))
 }
}
const count=Object.keys(report).length
if(!selected.length){
 assert.equal(count,33)
 writeFileSync(new URL('../预览/五人Live2D/多帧率实测.json',import.meta.url),JSON.stringify(report,null,2)+'\n')
}
assert.ok(count)
console.log(count,'poses x 4 frequencies OK')
