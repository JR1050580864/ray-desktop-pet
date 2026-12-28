// Run with node runtime/test9.mjs [--v8] [--json] [--save]
// D, model space. Explicit pose inputs and continuous pointer runs are separate.
// Measure the published mouth and chin anchors, not the painted lip/jaw edges.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {Behavior} from './motion.mjs'
import {makeShape8} from './puppet8.mjs'

const sheet=JSON.parse(readFileSync(new URL('../shared/ray.json',import.meta.url)))
const behavior=()=>new Behavior(sheet,()=>.46)
const initial=behavior().step(1/60,0,0)
const zero=Object.fromEntries(Object.entries(initial).map(([key,value])=>[key,typeof value==='number'?0:value]))
const round=n=>+n.toFixed(4)
const dimensions=['span','eyeNose','eyeMouth','eyeChin','mouthChin']
function fixed(x,y){
  const yaw=.88*x,roll=.45*yaw,spine=.92*yaw
  return {...zero,state:'idle',eyeL:1,eyeR:1,gazeX:x,gazeY:y,yaw,pitch:.89*y,roll,
    chest:spine,forelock:.6*yaw+.68*roll,braid:spine,sleeve:spine,
    turn:{neck:x,thorax:x,pelvis:x,lookUp:y,lift:y,support:y,leeward:x,flyaway:x,pleat:x,elbow:x}}
}
function evaluate(solve,pose,dt){
  // Same upstream eyelid response as puppet4.draw. Use the model's own roll,
  // never fit a new axis to the two eyes whose level is being checked.
  const attention=Math.min(1,Math.abs(pose.gazeX-pose.turn.neck)*1.4)
  const lid=1-.125*Math.max(0,-pose.gazeY)*(1-pose.smile)+.038*attention
  const view=solve('D',{...pose,eyeL:pose.eyeL*lid,eyeR:pose.eyeR*lid,attention},dt)
  const {eyes:[left,right],nose,chin,roll}=view.face9??view.face8
  const mouth=view.face9?.mouth??view.face8.frame(view.face8.mx,view.face8.my)
  assert([left,right,mouth,nose,chin].flat().concat(roll).every(Number.isFinite),'nonfinite face landmark')
  const c=Math.cos(roll),s=Math.sin(roll)
  const mid=[(left[0]+right[0])/2,(left[1]+right[1])/2]
  const normal=([x,y])=>(y-mid[1])*c-(x-mid[0])*s
  const eyeNose=normal(nose),eyeMouth=normal(mouth),eyeChin=normal(chin)
  const span=(right[0]-left[0])*c+(right[1]-left[1])*s
  const eyeLevel=normal(right)-normal(left),screenLevel=right[1]-left[1]
  assert(0<eyeNose&&eyeNose<eyeMouth&&eyeMouth<eyeChin&&span>0,'landmark order')
  return {span,eyeNose,eyeMouth,eyeChin,mouthChin:eyeChin-eyeMouth,
    mouthFraction:eyeMouth/eyeChin,noseFraction:eyeNose/eyeChin,
    eyeLevel,screenLevel,rollDeg:roll*180/Math.PI}
}
function changed(row,origin){
  return Object.fromEntries(dimensions.map(key=>[key,100*(row[key]/origin[key]-1)]))
}
function stats(rows,origin){
  const ranges={}
  for(const key of dimensions){
    const values=rows.map(r=>r[key])
    const min=Math.min(...values),max=Math.max(...values)
    ranges[key]={min,max,minPct:100*(min/origin[key]-1),maxPct:100*(max/origin[key]-1)}
  }
  const peak=k=>Math.max(...rows.map(r=>Math.abs(r[k])))
  return {frames:rows.length,eyeLevelAbsMax:peak('eyeLevel'),screenLevelAbsMax:peak('screenLevel'),
    rollDegAbsMax:peak('rollDeg'),ranges}
}
function run(make){
  const grid=[]
  for(let y=1;y>=-1;y-=.25)for(let x=-1;x<=1;x+=.25){
    const solve=make(),f=fixed(x,y)
    let row
    for(let i=0;i<=45;i++)row=evaluate(solve,{...f,time:1.4+(i-45)/60},1/60)
    grid.push({x,y,...row})
  }
  const origin=grid.find(r=>!r.x&&!r.y)
  const corners=grid.filter(r=>Math.abs(r.x*r.y)===1).map(r=>({...r,
    fromFrontPct:changed(r,origin),
    fromLevelSameXPct:changed(r,grid.find(p=>p.x===r.x&&!p.y))}))
  const dynamic={}
  // Repeated reversals and a smooth sweep. Include blinks and dwell: the
  // reference point is an eye socket centre, independent of lid aperture.
  for(const hz of [24,30,60,120]){
    const rows=[],driver=behavior(),solve=make()
    const route=[[-1,1],[1,-1],[-1,-1],[1,1],[1,-1],[-1,1],[0,1],[0,-1]]
    for(let j=0;j<hz*9;j++){
      const t=j/hz
      const [x,y]=t<6?route[Math.floor(t/.75)]:[.93*Math.sin(5*t),.8*Math.cos(4*t)]
      rows.push(evaluate(solve,driver.step(1/hz,x,y),1/hz))
    }
    dynamic[hz]=stats(rows,origin)
  }
  return {origin,corners,gridSummary:stats(grid,origin),dynamic,grid}
}
const report={
  units:'高 980 的模型坐标。输入 x 向右为正，y 向上为正。屏幕纵坐标向下为正。',
  method:'span 为去头部侧倾后的眼距，eyeLevel 与 screenLevel 分别为去侧倾及含侧倾的右眼减左眼高度。眼线到其他点的距离沿局部纵轴测量。嘴取绘制锚点，下巴取各版本公开定位点，均不含贴图裁切、发束遮挡和嘴唇开合。百分比相对各版本自身的正视或同一水平输入的平视。负数表示缩短。',
  static:'手动姿态 −1 至 +1，每轴步长 0.25，每点 45 帧预热。四角为姿态输入端点，各版本的实际转角可能不同。',
  dynamic:'每种帧率 9 秒，前 6 秒按 0.75 秒切换对角、水平和竖直目标，后 3 秒连续扫视。',
  v8:run(makeShape8)
}
if(!process.argv.includes('--v8')){
  const {makeShape9}=await import('./puppet9.mjs')
  report.v9=run(makeShape9)
}
const json=JSON.stringify(report,(_,v)=>typeof v==='number'?round(v):v,2)+'\n'
if(process.argv.includes('--json'))process.stdout.write(json)
else for(const version of ['v8','v9']){
  const data=report[version]
  if(!data)continue
  console.log(version,'fixed inputs, screen axes after roll compensation')
  console.table([data.origin,...data.corners].map(r=>Object.fromEntries(
    ['x','y',...dimensions,'screenLevel','eyeLevel','rollDeg'].map(k=>[k,round(r[k])]))))
  for(const [hz,t] of Object.entries(data.dynamic)){
    console.log(hz+' Hz',t.frames,'frames, peak eye mismatch',round(t.eyeLevelAbsMax),
      'eye-chin min %',round(t.ranges.eyeChin.minPct),'mouth-chin min %',round(t.ranges.mouthChin.minPct))
  }
}
if(report.v9){
  // Relative acceptance checks, not an anatomical rule or a likeness score.
  for(const key of ['gridSummary',...Object.keys(report.v9.dynamic)]){
    const at=v=>v.dynamic[key]??v[key]
    const ref=at(report.v8),next=at(report.v9)
    assert(next.eyeLevelAbsMax<1.5,'eye height after undoing roll: '+key)
    for(const k of ['eyeChin','mouthChin']){
      const peak=r=>Math.max(Math.abs(r.minPct),Math.abs(r.maxPct))
      assert(peak(next.ranges[k])<(k==='eyeChin'?4:6),'deformation budget: '+k+' at '+key)
      assert(peak(next.ranges[k])<peak(ref.ranges[k]),'check '+k+' distortion: '+key)
    }
  }
  if(process.argv.includes('--save'))writeFileSync(new URL('../分析/第九版比例.json',import.meta.url),json)
}
