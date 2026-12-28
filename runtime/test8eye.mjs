// node runtime/test8eye.mjs [--v7] [--json]
// Eye positions before eyelid and hair occlusion. Screen axes are right and down.
// Use the head's own roll, never infer roll from the eyes under test.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {P2LPlayer} from './lib/p2l.js'
import {Behavior} from './motion.mjs'
import {makeShape7} from './puppet7.mjs'
import {expression7} from './portrait7.mjs'

const bytes=src=>readFileSync(new URL(src,import.meta.url))
const config=JSON.parse(bytes('../shared/ray.json'))
const create=()=>new Behavior(config,()=>.46)
const clamp=(x,cap=1)=>Math.max(-cap,Math.min(cap,x))
const round=x=>+x.toFixed(4)

// As in puppet4.draw, evaluate P2L and project all real eye-mesh vertices.
// No WebGL or desktop instance is needed for these per-frame coordinates.
class Headless extends P2LPlayer { setupGl(){} }
const {instance}=await WebAssembly.instantiate(bytes('./lib/p2l_runtime.wasm'),{})
const p=new Headless(null,instance.exports,bytes('../Live2D/D/export/D.p2lrt'))
p.behaviors(0)
const unit=p.height/980
function v7(f,v,dt) {
  expression7(v,f)
  p.setParameter('ParamEyeLOpen',f.eyeL)
  p.setParameter('ParamEyeROpen',f.eyeR)
  p.setParameter('ParamEyeBallX',clamp(1.11*f.gazeX-.24*v.yaw))
  p.setParameter('ParamEyeBallY',.96*f.gazeY-.10*f.turn.lookUp)
  p.update(dt)
  const pair=(id,layer)=>['L','R'].map(s=>{
    const mesh=p.meshIds.indexOf('ArtMesh'+id+(s==='L'?'R':'L'))
    assert(mesh>=0)
    const raw=p.meshVertices(mesh)
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
    for(let i=0;i<raw.length;i+=2){
      const [x,y]=v.project(layer+s,(raw[i]-p.width/2)/unit,raw[i+1]/unit)
      const X=Math.fround(x*unit+p.width/2),Y=Math.fround(y*unit)
      x0=Math.min(x0,X);x1=Math.max(x1,X)
      y0=Math.min(y0,Y);y1=Math.max(y1,Y)
    }
    // Match the screen bounding-box centres in expression.mjs.
    return [(x0+x1-p.width)/(2*unit),(y0+y1)/(2*unit)]
  })
  // Roll is the input to shape4, including portrait7.sculpt's local correction.
  const r=f.roll-.29*v.mode.head+.145*v.yaw+.085*v.yaw*clamp(f.turn.lookUp)
  const roll=clamp(.018*v.yaw+.075*(r-.45*f.yaw)+.034*clamp(f.sway),.122)
  return {roll,eyes:pair('Eyewhite','eye'),pupils:pair('Irides','iris')}
}
function v8(v) {
  // Reproject the points used in paint8.eye/iris using the actual features
  // layer transform. A second accidental warp would break this comparison.
  const pair=(name,iris)=>v.face8.sockets.map(({x,y,dx,dy},i)=>{
    const p=v.project('features',iris?x+dx:x,iris?y+dy:y)
    const q=v.face8[name][i]
    assert(Math.hypot(p[0]-q[0],p[1]-q[1])<1e-4,'Face anchor and paint layer disagree')
    return p
  })
  return {roll:v.eyeRoll,eyes:pair('eyes',false),pupils:pair('pupils',true)}
}
function sample(make,version) {
  const shape=make()
  return (f,dt)=>{
    const attention=Math.min(1,Math.abs(f.gazeX-f.turn.neck)*1.4)
    const lid=1-.125*Math.max(0,-f.gazeY)*(1-f.smile)+.038*attention
    const pose={...f,eyeL:f.eyeL*lid,eyeR:f.eyeR*lid,attention}
    const v=shape('D',pose,dt)
    const {roll,eyes,pupils}=version===7?v7(pose,v,dt):v8(v)
    const c=Math.cos(roll),s=Math.sin(roll)
    const local=([x,y],[u,w])=>[(u-x)*c+(w-y)*s,(w-y)*c-(u-x)*s]
    const [span,eye]=local(...eyes),[distance,iris]=local(...pupils)
    assert(span>15&&distance>15&&Number.isFinite(iris)&&Number.isFinite(eye),'Invalid projected eyes')
    const offset=eyes.map((e,i)=>local(e,pupils[i]))
    return {eye,iris,screenEye:eyes[1][1]-eyes[0][1],screenIris:pupils[1][1]-pupils[0][1],
      rollDeg:roll*180/Math.PI,span,dxL:offset[0][0],dxR:offset[1][0],dyMean:(offset[0][1]+offset[1][1])/2}
  }
}
const f0=create().step(1/60,0,0)
function held(x,y) {
  const base=Object.fromEntries(Object.entries(f0).map(([k,v])=>[k,typeof v==='number'?0:v]))
  const yaw=.88*x,roll=.45*yaw
  return {...base,time:1.4,eyeL:1,eyeR:1,gazeX:x,gazeY:y,yaw,roll,pitch:.89*y,
    chest:.92*yaw,forelock:.6*yaw+.68*roll,
    turn:{neck:x,thorax:x,pelvis:x,lookUp:y,lift:y,support:y,leeward:x,flyaway:x,pleat:x,elbow:x}}
}
function stats(rows){
  assert(rows.length>0)
  const out={n:rows.length}
  for(const key of ['eye','iris','screenEye','screenIris']){
    const q=rows.map(r=>Math.abs(r[key])).sort((a,b)=>a-b)
    out[key]={max:q.at(-1),p95:q[Math.ceil(.95*q.length)-1],mean:q.reduce((s,x)=>s+x,0)/q.length}
  }
  return out
}
function evaluate(make,version){
  const table=[]
  for(let y=1;y>=-1;y-=.25)for(let x=-1;x<=1;x+=.25){
    // Restart the head springs and settle the WASM eye dynamics at each node.
    const run=sample(make,version),f=held(x,y)
    let row
    for(let i=0;i<=45;i++)row=run({...f,time:f.time+(i-45)/60},1/60)
    table.push({x,y,...row})
  }
  const corners=table.filter(r=>Math.abs(r.x*r.y)===1)
  const rates={}
  for(const hz of [24,30,60,120]){
    if(version===7){
      const zero=sample(make,version)
      for(let i=0;i<45;i++)zero(held(0,0),1/60)
    }
    const run=sample(make,version),b=create(),rows=[]
    const route=[[-1,1],[1,-1],[-1,-1],[1,1],[1,-1],[-1,1],[0,-.5],[0,.5]]
    for(let i=0;i<hz*6;i++){
      const target=route[Math.floor(i/(.75*hz))]
      const f=b.step(1/hz,...target)
      const row=run(f,1/hz)
      // A small left/right blink offset is intentional. Blink poses still
      // pass finiteness and separation checks, but are not scored as gaze.
      if(Math.min(f.eyeL,f.eyeR)>.93)rows.push(row)
    }
    rates[hz]=stats(rows)
  }
  return {corners,cornerStats:stats(corners),grid:stats(table),rates,table}
}
const result={
  unit:'980 canvas units. x positive right, input y positive up. eye and iris are right minus left height, positive down, after undoing head roll. screenEye and screenIris include roll.',
  basis:'v7 projected P2L sclera and iris bounding-box centres. v8 vector eye and pupil centres. No texture or occlusion measurement.',
  v7:evaluate(makeShape7,7)
}
p.rt.p2l_rig_free(p.rig)
if(!process.argv.includes('--v7')){
  const {makeShape8}=await import('./puppet8.mjs')
  result.v8=evaluate(makeShape8,8)
}
if(process.argv.includes('--json')){
  console.log(JSON.stringify(result,(_,v)=>typeof v==='number'?round(v):v,2))
}else for(const [name,r] of Object.entries(result)){
  if(!r.corners)continue
  console.log(name,'corners')
  console.table(r.corners.map(o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,round(v)]))))
  for(const [label,t] of Object.entries({corners:r.cornerStats,grid:r.grid,...r.rates}))
    console.log(label,'n',t.n,'max |eye|',round(t.eye.max),'max |iris|',round(t.iris.max))
}
if(result.v8){
  const {corners,grid,rates}=result.v8
  for(const r of corners){
    assert(r.dxL*r.x>0&&r.dxR*r.x>0,'Both pupils must follow horizontal gaze')
    assert(r.dyMean*r.y<-.25,'Vertical gaze must follow the pointer')
  }
  assert(grid.screenEye.max<3.5&&grid.screenIris.max<3.5,'Check idle head tilt near limits')
  for(const t of [grid,...Object.values(rates)]){
    assert(t.eye.max<1.5&&t.iris.max<1.5,'Check eye height after removing roll')
  }
}
