// Compare the same controlled turn at four integration rates, twice per
// rate. Remove the static pose at each sample to isolate material response.
import {Behavior} from '../runtime/motion.mjs'
import {makePose} from '../runtime/chen-pose.mjs'
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
const timing=JSON.parse(readFileSync(new URL('../shared/ray.json',import.meta.url))).timing
const len=([x,y],[a,b])=>Math.hypot(x-a,y-b)
const peaks=(s,key)=>{
 const a=s.map(o=>o[key]),pk=Math.max(...a),i=a.indexOf(pk),min=Math.min(...a.slice(i))
 return {peak:px(pk),timeMs:+(s[i].t*1e3).toFixed(2),rebound:px(min),reboundMs:+(s[a.indexOf(min,i)].t*1000).toFixed(2),after800msPx:px(Math.abs(a[Math.round(.8/(s[1].t-s[0].t))-1]))}
}
const px=n=>+n.toFixed(6)
function motion(hz,polarity){
 const m=new Behavior({timing,head:{radius:93/1536}},()=>.5)
 const render=makePose(),dt=1/hz,states=new Set(),points=[]
 let feet=0,root=0,arm=0,tip=0,belt=0,hand=0,swivel=0,tail=0,lastTail=null,after=0
 for(let i=-hz;i<=hz*8;i++){
  const t=i*dt
  const [x,y]=t<0?[-.9,.1]:t<2?[.9,.1]:t<2.75?[.84*Math.cos(12*(t-2)),.58*Math.sin(9*t)]:
   t<3.6?[0,0]:t<5.7?[.046*Math.sin(12*(t-3.6)),.012]:t<6.5?[-.72,-.5]:[.35,0]
  const f=m.step(dt,x*polarity,y,t>=6.5),v=render(f,dt),P=v.project
  const staticP=makePose()(f,dt).project
  states.add(f.state)
  const excursion=(name,x,y)=>len(P(name,x,y),staticP(name,x,y))
  for(const x of [396,620])feet=Math.max(feet,len(P(x<500?'bootL':'bootR',x,1496),[x,1496]))
  root=Math.max(root,len(P('tail',356,749),P('rearL',356,749)))
  for(const [side,x] of [['L',386],['R',653]]){
   arm=Math.max(arm,len(P('arm'+side,x,459),P('sleeve'+side,x,459)))
  }
  belt=Math.max(belt,excursion('strap',581,514),excursion('pack',479,504),excursion('trunk',514,468))
  hand=Math.max(hand,excursion('handL',302,764))
  const end=P('tail',101,612)
  if(lastTail)swivel=Math.max(swivel,len(end,lastTail)/dt)
  lastTail=end
  tail=Math.max(tail,excursion('tail',102,610))
  tip=Math.max(tip,excursion('stream',214,466))
  if(t>=0&&t<=1.4){
   const dx=(y)=>(staticP('trunk',518,y)[0]-P('trunk',518,y)[0])*polarity
   points.push({t:t+dt,upper:dx(386),lower:dx(431)})
  }
  if(t>=7.9)after=Math.max(after,excursion('trunk',518,431))
 }
 const data={Hz:hz,states:[...states],upper:peaks(points,'upper'),lower:peaks(points,'lower'),
  maxFootSlipPx:px(feet),tailRootErrorPx:px(root),upperSleeveErrorPx:px(arm),anchorErrorPx:px(belt),
  tailLagPx:px(tail),hairLagPx:px(tip),handLagPx:px(hand),tailPeakSpeedPxPerSec:px(swivel),releasedChestPx:px(after)}
 assert.equal(data.states.join(','),'idle,hover,pet')
 assert.ok(feet<1e-5&&root<1e-5&&arm<1e-5&&belt<1e-5)
 assert.ok(data.lower.timeMs>data.upper.timeMs&&data.upper.peak<data.lower.peak&&data.lower.timeMs<230&&data.lower.reboundMs<500&&data.lower.after800msPx<.25&&-data.lower.rebound/data.lower.peak>.15&&-data.lower.rebound/data.lower.peak<.55)
 assert.ok(after<.25&&tail>2&&tip>2&&hand>1)
 return data
}
const check=[24,30,60,120].map(hz=>({toRight:motion(hz,1),toLeft:motion(hz,-1)}))
let drift=0,delay=0,reboundDrift=0
for(const entry of check)for(const direction of ['toRight','toLeft'])for(const phase of ['upper','lower']){
 const a=entry[direction][phase],b=check.at(-1)[direction][phase]
 drift=Math.max(drift,Math.abs(a.peak/b.peak-1))
 if(phase==='lower')reboundDrift=Math.max(reboundDrift,Math.abs(a.rebound/b.rebound-1))
 delay=Math.max(delay,Math.abs(a.timeMs-b.timeMs))
}
const result={units:'drawing pixels / ms',drift,reboundDrift,delayMs:delay,check}
console.log(JSON.stringify(result))
assert.ok(drift<.12&&reboundDrift<.12&&delay<42)
writeFileSync(new URL('./陈动作复验.json',import.meta.url),JSON.stringify(result,null,2)+'\n')
