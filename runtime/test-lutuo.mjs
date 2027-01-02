// Deterministic checks of the desktop driver. No P2L bindings, WebGL or
// physical cursor input are needed for the timing and projection math.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {Behavior} from './motion.mjs'
import {idleFaces} from './amiya-idle.mjs'
import {makePose,expressionPose} from './lutuo-pose.mjs'

const read=file=>JSON.parse(readFileSync(new URL('../'+file,import.meta.url)))
const {timing}=read('shared/ray.json'),op=read('shared/operators.json').Lutuo
const approved=read('露托设定/正式设定.json').skins
const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])
const rounded=x=>+x.toFixed(5)
const range=values=>[Math.min(...values),Math.max(...values)].map(rounded)
const neutral={name:'',amount:0}

function clock(rig,hz){
 const dt=1/hz,choices=rig.expressions
 let seed=101*rig.outfit.charCodeAt(0)
 const rand=()=>(seed=(1664525*seed+1013904223)>>>0)/4294967296
 const tick=idleFaces(rand,choices)
 const order=[],gaps=[],holds=[]
 let previous='',gap=0,hold=0,peak=0
 for(let n=0;n<15*hz;n++)assert.equal(tick(dt,true).name,'')
 for(let n=0;n<310*hz&&holds.length<18;n++){
   const {name,amount}=tick(dt,false)
   assert.ok(amount>=0&&amount<=1)
   if(name&&!previous){
     assert.notEqual(name,order.at(-1))
     assert.ok(gap>=6-dt-1e-8&&gap<=13+2*dt,'idle wait '+gap)
     gaps.push(gap);order.push(name)
     peak=gap=hold=0
   }
   if(name){
     if(previous)assert.equal(name,previous)
     peak=Math.max(peak,amount);hold+=dt
   }else{
     assert.equal(amount,0)
     if(previous){
       assert.ok(hold>=2.45-dt&&hold<=3.8+dt)
       assert.equal(peak,1)
       holds.push(hold)
     }
     gap+=dt
   }
   previous=name
 }
 assert.equal(holds.length,18)
 for(let n=0;n<18;n+=6)assert.deepEqual(new Set(order.slice(n,n+6)),new Set(choices))
 assert.notDeepEqual(order.slice(0,6),order.slice(6,12))
 // A single input event must cancel even a fully displayed expression.
 // Keep the pointer still after that event and measure the new wait too.
 let face=neutral
 for(let n=0;n<14*hz&&face.amount<1;n++)face=tick(dt,false)
 assert.equal(face.amount,1)
 let fade=0
 while(face.name&&fade<.3){
   const last=face.amount
   face=tick(dt,!fade);fade+=dt
   assert.ok(face.amount<last)
 }
 assert.equal(face.name,'')
 assert.ok(fade<=.16+dt)
 let restart=0
 while(!face.name&&restart<14){face=tick(dt,false);restart+=dt}
 assert.ok(restart>=6-dt&&restart<=13+2*dt)
 return {order,idleSeconds:range(gaps),holdSeconds:range(holds),cancelSeconds:rounded(fade),restartSeconds:rounded(restart)}
}

function expressions(rig,still){
 const rows=rig.expressions.map(name=>{
   const pose={name,amount:1}
   const f=expressionPose(rig,{...still,eyeL:1,eyeR:1},pose)
   const blink=expressionPose(rig,{...still,eyeL:0,eyeR:0},pose)
   assert.equal(blink.eyeL+blink.eyeR,0)
   assert.equal(f.reaction(name),1)
   assert.equal(rig.expressions.reduce((n,k)=>n+f.reaction(k),0),1)
   assert.ok(rig.layers.some(l=>l.id==='lip_'+name))
   return f
 })
 const [listen,soft,third,fourth,fifth,last]=rows
 assert.ok(soft.curve>.5&&listen.eyeL>=1&&soft.eyeL>.85)
 if (rig.outfit==='A1') {
   assert.ok(third.gazeX<-.7&&third.eyeL>1&&fourth.brow<-.4)
   assert.equal(fifth.eyeL+fifth.eyeR,0)
   assert.ok(last.brow<-.6)
 }else if(rig.outfit==='A2'){
   assert.ok(third.gazeX>.8 && third.gazeY<-.75 && fourth.eyeL>1 && fifth.blush>.9 && last.eyeR===0)
 }else{
   assert.ok(third.gazeY>.8 && fourth.eyeR<.2 && fifth.brow<-.6 && last.eyeR===0)
 }
}

// Undo the additional roll before measuring against each portrait's
// original eye and lip heights. Keep the drawn tilt of the eye line.
function grid(rig,still){
 const F=rig.face,pose=makePose(rig)
 let eyeChin=0,mouthChin=0
 for(let ix=-4;ix<=4;ix++)for(let iy=-4;iy<=4;iy++){
   const x=ix/4,y=iy/4
   const frame=expressionPose(rig,{...still,yaw:x,roll:.4*x,gazeX:x,gazeY:y,
     turn:{...still.turn,neck:x,lookUp:y}},neutral)
   const v=pose(frame,1/60),sn=Math.sin(v.roll),cs=Math.cos(v.roll)
   const vertical=([x,y])=>y*cs-x*sn
   const eye=(vertical(v.sockets[0])+vertical(v.sockets[1]))/2
   const chin=vertical(v.project('head',F.cx,F.chin))
   const lip=vertical(v.project('mouth',...F.mouth))
   eyeChin=Math.max(eyeChin,Math.abs((chin-eye)/(F.chin-(F.eyes[0][1]+F.eyes[1][1])/2)-1))
   mouthChin=Math.max(mouthChin,Math.abs((chin-lip)/(F.chin-F.mouth[1])-1))
   for(const o of v.eyeInfo){
     if(x)assert.ok(x*o.dx>0)
     if(y)assert.ok(y*o.dy<0)
   }
 }
 assert.ok(eyeChin<.04&&mouthChin<.06)
 return {positions:81,eyeToChinMaxPct:rounded(100*eyeChin),mouthToChinMaxPct:rounded(100*mouthChin)}
}

// Probe the approved contact points in original image space. Use more than
// one point along each grip to catch a rotation around an otherwise fixed palm.
const mount={
 A1:{fixed:[['weapon',189,778],['frame',113,355],['bootL',305,974],['bootR',426,980]],grips:[['handL',190,367,'weapon'],['handL',201,370,'weapon'],['handR',288,248,'scarf']],moving:[['braidL',560,249],['braidR',535,306],['tail',539,758],['sleeve',547,572],['plume',395,117]]},
 A2:{fixed:[['support',382,693],['weapon',515,504],['bootL',185,978],['bootR',104,932],['sentinel',501,254]],grips:[['handL',337,301,'watch'],['handL',348,310,'watch'],['handR',384,276,'body'],['mouse',391,244,'handR']],moving:[['braidL',99,485],['braidR',71,392],['tail',349,732],['ribbon',174,252],['badge',326,399]]},
 B1:{fixed:[['support',155,616],['bootL',472,931],['bootR',532,971],['mouse',355,502]],grips:[['handR',506,504,'reel'],['handR',519,505,'reel'],['handL',196,250,'cord'],['bird',166,144,'cord']],moving:[['braidR',540,383],['tassel',186,760],['bird',124,98],['handR',516,502],['earR',395,83]]}
}
function motion(rig,head,hz){
 const dt=1/hz,behavior=new Behavior({head,timing},()=>.49),pose=makePose(rig)
 const states=new Set(),parts=new Map(rig.layers.map(l=>[l.id,l]))
 const {fixed,grips=[],moving}=mount[rig.outfit]
 const at=(x,y)=>[x-rig.origin[0],y-rig.origin[1]]
 for(const [key,u,v] of [...fixed,...grips,...moving]){
   const l=parts.get(key),[x,y]=at(u,v)
   assert.ok(l&&x>=l.x&&y>=l.y&&x<l.x+l.w&&y<l.y+l.h,rig.id+' '+key)
 }
 let prior=null,peak=0,settled=0,drift=0,chain=0,petEyes=2,entered=0,lead=false
 const swing=Object.fromEntries(moving.map(([key])=>[key,0]))
 let eyeAt,headAt
 for(let i=0;i<9*hz;i++){
   const t=i/hz,grabbed=t>=5&&t<5.7
   const x=t<.65?-.82:t<1.25?.82:t<1.65?-.82:t<2.4?0:t<4.33?.034*Math.sin(12*t):t<5?.5:t<6?-.42:0
   const y=t<1.25?.65:t<1.65?-.71:t<4.33?.008:t<6?.5:0
   const input=behavior.step(dt,x,y,grabbed||t>=6)
   const f=expressionPose(rig,{...input,grabbed},neutral),v=pose(f,dt)
   states.add(input.state)
   if(input.state==='pet'){entered++;petEyes=Math.min(petEyes,f.eyeL+f.eyeR)}
   if(t>=.65&&t<1.25){
     if(v.eyeInfo.every(o=>o.dx>0))eyeAt??=i
     if(v.a>0)headAt??=i
     if(v.eyeInfo.every(o=>o.dx>0)&&v.a<0)lead=true
   }
   if(grabbed){
     assert.equal(input.state,'idle')
     assert.equal(v.a,prior.a)
     assert.equal(v.q,prior.q)
   }
   for(const l of rig.layers)assert.ok(v.project(l.id,...l.pivot).every(Number.isFinite),rig.id+' '+l.id)
   for(const [key,u,w] of fixed)assert.deepEqual(v.project(key,...at(u,w)),at(u,w))
   for(const [key,u,w,parent] of grips){
     const pt=at(u,w)
     drift=Math.max(drift,dist(v.project(key,...pt),v.project(parent,...pt)))
   }
   if(rig.outfit==='B1'){
     for(const pt of [at(193,249),at(185,254)])
       chain=Math.max(chain,dist(v.project('handL',...pt),v.project('cord',...pt)))
     chain=Math.max(chain,dist(v.project('thread',...at(553,469)),v.project('reel',...at(553,469))),
       dist(v.project('thread',...at(543,557)),v.project('support',...at(543,557))))
   }
   for(const [key,u,w] of moving){
     const pt=at(u,w)
     swing[key]=Math.max(swing[key],dist(v.project(key,...pt),pt))
   }
   if(prior)peak=Math.max(peak,dist(prior.center,v.center))
   if(t>=8.6)settled=Math.max(settled,Math.abs(v.q))
   prior=v
 }
 assert.deepEqual(states,new Set(['idle','hover','pet']))
 assert.ok(entered>hz*.2&&petEyes<.1)
 assert.ok(lead&&eyeAt<headAt)
 assert.ok(drift<1e-6&&chain<1e-6&&settled<.05&&peak<12,JSON.stringify({drift,chain,settled,peak}))
 for(const [key,amount] of Object.entries(swing)){
   assert.ok(amount>.15,rig.id+' '+key+' stayed still')
   swing[key]=rounded(amount)
 }
 return {states:[...states],heldDuringDrag:true,trackingLeadMs:rounded((headAt-eyeAt)*dt*1000),maxHeadStepPx:rounded(peak),
   maxTorsoResidual:rounded(settled),fixed:fixed.map(([id])=>id),maxTravelPx:swing,
   ...(grips.length?{grips:[...new Set(grips.map(([id])=>id))],maxGripDriftPx:rounded(drift)}:{}),
   ...(rig.outfit==='B1'?{maxCordDriftPx:rounded(chain)}:{})}
}

const report={}
assert.deepEqual(Object.keys(op.skins),['A1','A2','B1'])
for(const [id,skin] of Object.entries(op.skins)){
 const rig=read('Live2D/'+skin.model+'/rig.json'),head=skin.head??op.head
 assert.equal(rig.id,skin.model)
 assert.equal(rig.outfit,id)
 assert.deepEqual(rig.origin,approved[id].origin)
 assert.deepEqual([rig.width,rig.height],approved[id].size)
 assert.equal(rig.sha256,approved[id].sha256)
 assert.equal(rig.expressionHash,approved[id].expressions.sha256)
 assert.deepEqual(rig.contact,approved[id].contact)
 assert.deepEqual(Object.keys(rig.poses),rig.expressions)
 for(const row of Object.values(rig.poses))assert.ok(row.length===8&&row.every(Number.isFinite))
 assert.deepEqual(rig.expressions,approved[id].keys)
 assert.deepEqual(rig.labels,approved[id].labels)
 assert.equal(new Set(rig.expressions).size,6)
 assert.ok(Math.abs((skin.aspect??op.aspect)-rig.width/rig.height)<1e-5)
 const contact={A1:[327,93],A2:[336,137],B1:[306,127]}[id]
 assert.ok(Math.abs(head.x*rig.width+rig.origin[0]-contact[0])<1)
 assert.ok(Math.abs(head.y*rig.height+rig.origin[1]-contact[1])<1)
 assert.ok(head.y*rig.height>rig.face.top&&head.y*rig.height<rig.face.cy)
 const still=new Behavior({head,timing},()=>.49).step(1/60,0,0,true)
 expressions(rig,still)
 const results=report[id]={model:rig.id,labels:rig.labels,grid:grid(rig,still),rates:{}}
 for(const hz of [24,30,60,120]){
   const dynamics=motion(rig,head,hz)
   results.rates[hz]={...dynamics,...clock(rig,hz)}
   console.log(rig.id,hz+' Hz',JSON.stringify(dynamics))
 }
}
if(process.argv.includes('--record'))
 writeFileSync(new URL('../分析/露托动态实测.json',import.meta.url),JSON.stringify(report,null,2)+'\n')
