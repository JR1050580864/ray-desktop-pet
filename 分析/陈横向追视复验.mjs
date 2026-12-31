// Horizontal follow regression. Replays normalized desktop coordinates in both
// polling schedules, through the actual Behavior and Chen projection.
import {Behavior} from '../runtime/motion.mjs'
import {makePose} from '../runtime/chen-pose.mjs'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const file=name=>new URL(name,import.meta.url)
const json=name=>JSON.parse(readFileSync(file(name)))
const {timing}=json('../shared/ray.json'),{head}=json('../shared/operators.json').Chen
const keys=json('./E2扭肩输入.json')
const round=x=>+x.toFixed(3)
const range=values=>round(Math.max(...values)-Math.min(...values))
const create=()=>new Behavior({timing,head},()=>.5)
function keyed(t){
 const n=t*60,i=keys.findIndex(([k])=>k>=n)
 if(i<=0)return 0
 const [l,a]=keys[i-1],[r,b]=keys[i]
 return a+(b-a)*(n-l)/(r-l)
}
const period=t=>Math.sin(2*Math.PI*t)
const cases={
 sweep:t=>[.8*period(t),0],
 elevated:t=>[.8*period(t),.6],
 stroke:t=>[.055*period(t),0],
 reversal:t=>[keyed(t),0],
 // Simulate stale pointer positions in addition to the actual local grab
 // point. During a held drag both must produce the same pose.
 drag:t=>[.8*period(t),.1,t>=1&&t<6],
 release:t=>[t<1?-.8:t<3?0:.8,.03,t>=1&&t<3]
}
function replay(factory,Hz,poll,scenario){
 const driver=create(),render=factory(),dt=1/Hz
 const values={},states=new Set()
 const measure=(key,value)=>(values[key]??=[]).push(value)
 let minHorn=Infinity,minWidth=Infinity,contact=0,opposed=0
 for(let i=0;i<=(scenario==='reversal'?9:8)*Hz;i++){
  const t=i/Hz,stamp=Math.floor((t*1000+1e-6)/poll)*poll/1000
  const [x,y,blocked]=cases[scenario](stamp)
  const f=driver.step(dt,x,y,blocked)
  f.grabbed=!!blocked
  const v=render(f,dt),P=v.project
  const X=(name,x,y)=>P(name,x,y)[0]
  const seam=(a,b,x,y)=>{const p=P(a,x,y),q=P(b,x,y);contact=Math.max(contact,Math.hypot(p[0]-q[0],p[1]-q[1]))}
  seam('stream','sleeveL',321,427)
  seam('armL','sleeveL',386,459)
  seam('armR','sleeveR',653,459)
  minHorn=Math.min(minHorn,P('hornL',407,11)[1],P('hornR',613,10)[1])
  for(const dir of [-1,1]){
   const span=(X('trunk',516+dir*72,409)-X('trunk',516,409))*dir/72
   minWidth=Math.min(minWidth,span)
  }
  if(scenario==='drag'?(t<2.5||t>5.9):scenario!=='reversal'&&scenario!=='release'&&t<2)continue
  if(scenario==='release'&&t>4)continue
  states.add(f.state)
  const roll=v.roll*180/Math.PI
  measure('rollDeg',roll)
  measure('nose',X('head',517,237))
  measure('collar',X('trunk',517,316))
  measure('belt',X('belt',515,504))
  measure('hip',X('hip',515,650))
  measure('jawRelativeToNeck',X('head',517,278)-X('neck',517,278))
  measure('headYRelativeToCollar',v.center[1]-P('trunk',515,316)[1])
  measure('eye',f.gazeX)
  if(Math.abs(v.a)>.12&&v.a*roll>0)opposed++
 }
 return {states:[...states],span:Object.fromEntries(Object.entries(values).map(([k,a])=>[k,range(a)])),
   tiltReversalsBeforeFaceFrames:opposed,minHornY:round(minHorn),minHalfWidth:round(minWidth),maxCutError:round(contact)}
}
function turn(factory,dir){
 const f=create().step(1/60,0,0,true)
 Object.assign(f,{time:0,yaw:dir,roll:.45*dir,gazeX:dir,breath:0})
 Object.assign(f.turn,{neck:dir,thorax:dir,pelvis:dir,leeward:dir,pleat:dir})
 const P=factory()(f,.26).project,result={}
 for(const s of [-1,1]){
  const suffix=s>0?'R':'L',name=s===dir?'far':'near'
  const point=(id,x,y)=>P(id+suffix,x,y).map((n,i)=>round(n-[x,y][i]))
  result[name]={shoulder:point('arm',s>0?620:410,345),upper:point('arm',s>0?620:410,404),wrist:point('hand',s>0?712:306,640)}
 }
 return result
}
// Interpolate the actual screen-space zero crossings of a sudden right-to-left
// change. Treat the previous frame as t=0. This includes the polling delay.
function reversalTimes(factory,hz,poll){
 const driver=create(),render=factory(),times={}
 let prev
 for(let i=0;i<=3*hz;i++){
  const ms=1000*i/hz,dt=1/hz
  const f=driver.step(dt,Math.floor(ms/poll)*poll<2000?.8:-.8,0,false)
  const {project:P}=render(f,dt)
  const curr={gaze:f.gazeX,nose:P('head',517,237)[0]-517,collar:P('trunk',517,316)[0]-517,
   buckle:P('belt',515,504)[0]-515,hip:P('hip',515,650)[0]-515}
  if(prev&&ms>=2000)for(const k in curr){
   if(prev[k]>0&&curr[k]<=0&&times[k]===undefined)times[k]=round(ms-2000+1000/hz*prev[k]/(prev[k]-curr[k]))
  }
  prev=curr
 }
 return times
}
function run(factory,hz,poll){
 const data={hz,poll,centerCrossMs:reversalTimes(factory,hz,poll)}
 for(const name of Object.keys(cases))data[name]=replay(factory,hz,poll,name)
 return data
}
// Capture the frame immediately before pressing. Looking at the end of
// the hold alone misses the old automatic return to centre in the first .25s.
function grab(factory,hz,x,y){
 const m=create(),draw=factory(),dt=1/hz
 const coord=v=>{
  const P=v.project,n=P('head',517,237),c=P('fringe',517,104)
  const l=P('armL',410,345),r=P('armR',620,345)
  return [n[0]-c[0],n[1]-c[1],(v.sockets[0][0]+v.sockets[1][0])/2-c[0],
   P('fringe',517,207)[0]-c[0],r[0]-l[0],r[1]-l[1],n[0],P('hornL',450,126)[0]]
 }
 let start,prev
 const peak=Array(8).fill(0)
 let releaseSpeed=0,releaseSnap=0
 for(let i=-2*hz;i<=hz*2;i++){
  const pressed=i>=0&&i<hz
  const f=m.step(dt,i<0?x:pressed?.66*period(i*dt):-.65*x,i<0?y:0,pressed)
  f.grabbed=pressed
  const state=coord(draw(f,dt))
  if(i<0)start=state
  if(pressed)state.forEach((v,j)=>peak[j]=Math.max(peak[j],Math.abs(v-start[j])))
  if(i>=hz)releaseSpeed=Math.max(releaseSpeed,Math.abs(state[6]-prev[6])*hz)
  if(i===hz)releaseSnap=Math.abs(state[6]-prev[6])
  prev=state
 }
 return {hz,x,y,firstFrameReleaseJump:round(releaseSnap),peakReleaseSpeed:round(releaseSpeed),
  drift: Object.fromEntries(['noseVsCrownX','noseVsCrownY','eyesVsCrownX','bangVsCrownX','shoulderWidth','shoulderHeightDifference','noseX','hornRootX'].map((key,j)=>[key,round(peak[j])]))}
}
const grabs=(factory,rate)=>[[.8,0],[-.8,0],[.1,-.18],[0,-.48],[.8,.6]].map(([x,y])=>grab(factory,rate,x,y))
const baseline=file('../.tools/chen-before-grab/runtime/chen-pose.mjs')
const old=existsSync(baseline)?(await import(baseline)).makePose:null
const checks=[24,30,60,120].flatMap(rate=>[16,25].map(poll=>run(makePose,rate,poll)))
const result={units:'source px, degrees, normalized gaze and width, ms polling',turns:[-1,1].map(dir=>turn(makePose,dir)),
 before:old?run(old,60,16):undefined,checks,previousGrabs:old?grabs(old,60):undefined,grabs:[24,30,60,120].flatMap(rate=>grabs(makePose,rate))}
for(const {drift,firstFrameReleaseJump,peakReleaseSpeed} of result.grabs){
 assert.ok(drift.noseVsCrownX<.01&&drift.noseVsCrownY<.01&&drift.eyesVsCrownX<.01&&drift.bangVsCrownX<1.8)
 assert.ok(drift.noseX<.01&&drift.hornRootX<.01&&drift.shoulderWidth<.01&&drift.shoulderHeightDifference<.01)
 assert.ok(firstFrameReleaseJump<1.1&&peakReleaseSpeed<160)
}
for(const row of checks){
 const {sweep,drag,stroke,elevated,reversal}=row
 const {gaze,nose,collar,buckle,hip}=row.centerCrossMs
 assert.ok(gaze<nose&&nose+15<collar&&collar<buckle&&buckle<hip&&hip<235,JSON.stringify(row.centerCrossMs))
 // The smaller skull turn must still show clear gaze and facial travel.
 assert.ok(sweep.span.eye>1.8&&sweep.span.nose>21&&sweep.span.nose<30)
 assert.ok(sweep.span.rollDeg<1&&sweep.span.collar<11&&sweep.span.belt<11&&sweep.span.hip<5)
 assert.ok(sweep.span.jawRelativeToNeck<12&&elevated.span.headYRelativeToCollar<.25)
 assert.ok(!reversal.tiltReversalsBeforeFaceFrames&&reversal.span.rollDeg<1.9)
 assert.ok(stroke.states.includes('pet')&&stroke.span.rollDeg<3.5)
 assert.ok(drag.span.eye===0&&drag.span.nose<3&&drag.span.collar<1)
 for(const name of Object.keys(cases)){
  const test=row[name]
  assert.ok(test.minHornY>1&&test.minHalfWidth>.6&&test.maxCutError<.001,JSON.stringify(test))
 }
}
for(const [i,{near,far}] of result.turns.entries()){
 const dir=i*2-1
 // Chen's close-fitting jacket has an intentionally limited shoulder arc.
 // Keep the near/far signs but bound the worst compression at BOTH wrists.
 assert.ok(far.shoulder[0]*dir<0&&near.shoulder[0]*dir>2&&far.wrist[0]*dir<-2)
 assert.ok(far.upper[1]<-1&&near.upper[1]>1)
 assert.ok(Math.abs(far.shoulder[0]-near.shoulder[0])<4)
 assert.ok(Math.abs(far.wrist[0]-near.wrist[0])<7)
}
console.log('Chen horizontal tracking OK',checks.length,'replays of each scenario',checks[4].centerCrossMs)
writeFileSync(file('陈横向追视复验.json'),JSON.stringify(result,null,2)+'\n')
