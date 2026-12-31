// node runtime/test10.mjs [--e] [--before] [--save] [--json]
// Independently measure real P2L vertices. Do not take fitted face anchors as
// measurements, and never infer head roll from the eyes under test.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {PNG} from 'pngjs'
import {P2LPlayer} from './lib/p2l.js'
import {Behavior} from './motion.mjs'
import {shape as prior} from './shape4.mjs'
import {makeShape9} from './puppet9.mjs'

const file=path=>new URL(path,import.meta.url),read=path=>readFileSync(file(path))
const before=process.argv.includes('--before')
const outfitE=process.argv.includes('--e')
const ids=outfitE?['E']:['A','B','C']
const revision=before?null:await import('./puppet10.mjs')
const sheet=JSON.parse(read('../shared/ray.json'))
const driver=()=>new Behavior(sheet,()=>.46)
const zero=Object.fromEntries(Object.entries(driver().step(1/60,0,0)).map(([k,v])=>[k,typeof v==='number'?0:v]))
const wasm=await WebAssembly.compile(read('./lib/p2l_runtime.wasm'))
const clamp=(v,m=1)=>Math.max(-m,Math.min(m,v))
const round=x=>+x.toFixed(4)
class Headless extends P2LPlayer{setupGl(){}}

// Estimate the bottom of the skin mask along its own vertical axis. Integrate
// the anti-aliased lower edge per column and average ties on a flat cusp.
function skinPoints(path){
  const {width,height,layers}=JSON.parse(read(path+'head4/parts.json'))
  const m=layers.find(e=>e.id==='skin'),u=height/980
  const png=PNG.sync.read(read(path+'head4/'+m.file)),start=Math.floor(m.h*.8)
  let edge=-1,xs=[]
  for(let x=0;x<m.w;x++){
    let y=start
    for(let j=start;j<m.h;j++)y+=png.data[(m.w*j+x)*4+3]/255
    if(y>edge){edge=y;xs=[]}
    if(y===edge)xs.push(x+.5)
  }
  const chin=[(m.x+xs.reduce((a,b)=>a+b)/xs.length-width*.5)/u,(m.y+edge)/u]
  const n=layers.find(e=>e.id==='nose')
  const mask=PNG.sync.read(read(path+'head4/'+n.file))
  let area=0,sx=0,sy=0
  for(let y=0;y<n.h;y++)for(let x=0;x<n.w;x++){
    const a=mask.data[(y*n.w+x)*4+3]
    area+=a;sx+=a*(x+.5);sy+=a*(y+.5)
  }
  const nose=[(n.x+sx/area-width*.5)/u,(n.y+sy/area)/u]
  return {chin,nose}
}
async function load(id){
  const path='../Live2D/'+id+'/',engine=await WebAssembly.instantiate(wasm,{})
  const p=new Headless(null,engine.exports,read(path+'export/'+id+'.p2lrt'))
  p.behaviors(0)
  const unit=p.height/980,{chin,nose}=skinPoints(path)
  function update(l,r,x,y,dt){
    p.setParameter('ParamEyeLOpen',l);p.setParameter('ParamEyeROpen',r)
    p.setParameter('ParamEyeBallX',x);p.setParameter('ParamEyeBallY',y)
    p.update(dt)
  }
  function centre(mesh,name){
    const index=p.meshIds.indexOf('ArtMesh'+mesh)
    assert(index>=0,id+' missing '+mesh)
    return project=>{
      const a=p.meshVertices(index)
      let lo=Infinity,hi=-Infinity,top=Infinity,bottom=-Infinity
      for(let i=0;i<a.length;i+=2){
        const [x,y]=project(name,(a[i]-p.width*.5)/unit,a[i+1]/unit)
        const X=Math.fround(x*unit+p.width*.5),Y=Math.fround(y*unit)
        lo=Math.min(lo,X);hi=Math.max(hi,X)
        top=Math.min(top,Y);bottom=Math.max(bottom,Y)
      }
      return [(lo+hi-p.width)/(2*unit),(top+bottom)/(2*unit)]
    }
  }
  // P2L labels anatomical sides. Our arrays are in screen order.
  const pair=(key,id)=>[centre(key+'R',id+'L'),centre(key+'L',id+'R')]
  const eyes=pair('Eyewhite','eye'),irises=pair('Irides','iris')
  const mouth=centre('MouthClose','mouth')
  const reset=(x=0,y=0)=>{for(let i=0;i<45;i++)update(1,1,x,y,1/60)}
  reset()
  const raw=(_,x,y)=>[x,y],rest=eyes.map(e=>e(raw)),initial=irises.map(e=>e(raw))
  const travel=(x,y)=>{
    reset(x,y)
    return irises.map((e,i)=>e(raw).map((n,j)=>n-initial[i][j]))
  }
  const source={rest,chin,nose,mouth:mouth(raw),irises:initial,travelX:travel(1,0),travelY:travel(0,1)}
  reset()
  return {source,eyes,irises,mouth,update,reset,free:()=>p.rt.p2l_rig_free(p.rig)}
}
function fixed(x,y){
  const yaw=.88*x,roll=.45*yaw,spine=.92*yaw
  return {...zero,state:'idle',eyeL:1,eyeR:1,gazeX:x,gazeY:y,yaw,pitch:.89*y,roll,
    chest:spine,forelock:.6*yaw+.68*roll,braid:spine,sleeve:spine,
    turn:{neck:x,thorax:x,pelvis:x,lookUp:y,lift:y,support:y,leeward:x,flyaway:x,pleat:x,elbow:x}}
}
function sample(id,rig,version){
  const solve=version===4?prior:version===9?makeShape9():revision.makeShape10()
  return (f,dt,measure=true)=>{
    const attention=Math.min(1,Math.abs(f.gazeX-f.turn.neck)*1.4)
    const lid=1-.125*Math.max(0,-f.gazeY)*(1-f.smile)+.038*attention
    const g={...f,eyeL:f.eyeL*lid,eyeR:f.eyeR*lid,attention}
    const v=solve(id,g,dt),P=v.project
    if(version===10)revision.prepare10(v,g)
    if(version===9){
      const lift=1+.06*Math.max(0,-f.gazeY)
      g.eyeL*=lift;g.eyeR*=lift
    }
    rig.update(g.eyeL,g.eyeR,clamp(1.11*f.gazeX-.24*v.yaw),
      v.nativeGazeY??(.96*f.gazeY-.10*f.turn.lookUp),dt)
    if(!measure)return
    const roll=version===4?clamp(.018*v.yaw+.075*(f.roll-.45*f.yaw)+.034*clamp(f.sway),.122):v.eyeRoll
    const c=Math.cos(roll),s=Math.sin(roll)
    const local=([x,y],[u,w])=>[(u-x)*c+(w-y)*s,(w-y)*c-(u-x)*s]
    const sockets=rig.source.rest.map((p,i)=>P(i?'eyeR':'eyeL',...p))
    const eyes=rig.eyes.map(e=>e(P)),irises=rig.irises.map(e=>e(P))
    const mouth=rig.mouth(P),chin=P('skin',...rig.source.chin),nose=P('nose',...rig.source.nose)
    const mid=sockets[0].map((u,i)=>(u+sockets[1][i])*.5)
    const [span,socket]=local(...sockets),eye=local(...eyes)[1],iris=local(...irises)[1]
    const [dxL,dyL]=local(eyes[0],irises[0]),[dxR,dyR]=local(eyes[1],irises[1])
    const eyeNose=local(mid,nose)[1],eyeMouth=local(mid,mouth)[1],eyeChin=local(mid,chin)[1]
    const row={span,eyeNose,eyeMouth,eyeChin,mouthChin:eyeChin-eyeMouth,socket,eye,iris,
      screenEye:eyes[1][1]-eyes[0][1],screenIris:irises[1][1]-irises[0][1],
      dxL,dxR,dyL,dyR,rollDeg:roll*180/Math.PI}
    assert(Object.values(row).every(Number.isFinite)&&span>15&&eyeNose>0&&eyeMouth>eyeNose&&eyeChin>eyeMouth,id+' invalid landmarks')
    return row
  }
}
const dims=['span','eyeNose','eyeMouth','eyeChin','mouthChin']
function summary(rows,origin){
  // Blink timing differs slightly per eye. Keep those frames for geometric
  // checks and omit them only from the open-eye gaze statistics.
  const open=rows.filter(r=>r.open!==false)
  assert(open.length)
  const peak=(list,k)=>Math.max(...list.map(r=>Math.abs(r[k])))
  const maxAbs={socket:peak(rows,'socket')}
  for(const k of ['eye','iris','screenEye','screenIris'])maxAbs[k]=peak(open,k)
  const ranges={}
  for(const k of dims){
    const values=rows.map(r=>r[k]),min=Math.min(...values),max=Math.max(...values)
    ranges[k]={min,max,minPct:100*(min/origin[k]-1),maxPct:100*(max/origin[k]-1)}
  }
  return {frames:rows.length,open:open.length,maxAbs,ranges}
}
async function run(id,version){
  const rig=await load(id)
  try{
    const grid=[]
    for(let y=1;y>=-1;y-=.25)for(let x=-1;x<=1;x+=.25){
      const run=sample(id,rig,version),f=fixed(x,y)
      for(let n=0;n<45;n++)run({...f,time:1.4+(n-45)/60},1/60,false)
      grid.push({x,y,...run({...f,time:1.4},1/60)})
    }
    const origin=grid.find(r=>!r.x&&!r.y)
    const corners=grid.filter(r=>Math.abs(r.x*r.y)===1)
    const dynamic={}
    for(const hz of [24,30,60,120]){
      rig.reset()
      const run=sample(id,rig,version),motion=driver(),rows=[]
      const route=[[-1,1],[1,-1],[-1,-1],[1,1],[1,-1],[-1,1],[0,1],[0,-1]]
      for(let j=0;j<hz*9;j++){
        const t=j/hz
        const [x,y]=t<6?route[Math.floor(t/.75)]:[.93*Math.sin(5*t),.8*Math.cos(4*t)]
        const f=motion.step(1/hz,x,y)
        rows.push({...run(f,1/hz),open:Math.min(f.eyeL,f.eyeR)>.93})
      }
      dynamic[hz]=summary(rows,origin)
    }
    return {version,source:rig.source,origin,corners,
      cornerStats:summary(corners,origin),gridSummary:summary(grid,origin),dynamic,grid}
  }finally{rig.free()}
}
const report={
  units:'高度 980 的模型坐标，输入 x 向右、y 向上。眼位差均取画面右眼减左眼，下方为正。',
  method:'WASM 实测原生眼白、虹膜、闭口网格顶点，经各版本投影后取包围盒中心。eye 与 iris 去除头部侧倾，screenEye 与 screenIris 保留侧倾。socket 为原始正视眼白中心在此姿势下的投影高差。纵向比例以这一对固定眼眶中点、鼻部透明度质心、嘴部绘制锚点、皮肤底部透明度积分估算的下巴投影计算。与第九版复核的手工锚点测法略有差异。未计入瞳孔明暗、发束遮挡和嘴唇开合。',
  sample:'每套 81 个固定输入，横纵各从 −1 至 +1，步长 0.25，每点预热 45 帧。24、30、60、120 Hz 各 9 秒，前 6 秒每 0.75 秒换向，后 3 秒连续扫视。眼白、虹膜动态统计仅取两眼开度均大于 0.93 的帧，比例检查覆盖全程。百分比相对各自正视。',
  D:await run('D',9)
}
for(const id of ids){
  const old=await run(id,4)
  const next=before?undefined:await run(id,10)
  for(const v of [old,next].filter(Boolean)){
    v.gridMaxDeviationFromD=Object.fromEntries(dims.map(k=>[k,
      Math.max(...v.grid.map((r,i)=>Math.abs(r[k]-report.D.grid[i][k])))]))
  }
  report[id]={old,next}
}
const json=JSON.stringify(report,(_,v)=>typeof v==='number'?round(v):v,2)+'\n'
if(process.argv.includes('--json'))process.stdout.write(json)
else{
  const table=[]
  for(const id of ['D',...ids]){
    const versions=id==='D'?[report.D]:Object.values(report[id]).filter(Boolean)
    for(const v of versions){
      const d=Object.values(v.dynamic)
      const peak=k=>Math.max(...d.map(r=>r.maxAbs[k]))
      const pct=k=>Math.max(...[v.gridSummary,...d].map(r=>Math.max(Math.abs(r.ranges[k].minPct),Math.abs(r.ranges[k].maxPct))))
      table.push({id,version:v.version,span:round(v.origin.span),eyeNose:round(v.origin.eyeNose),eyeChin:round(v.origin.eyeChin),mouthChin:round(v.origin.mouthChin),
        cornerEye:round(v.cornerStats.maxAbs.eye),cornerIris:round(v.cornerStats.maxAbs.iris),
        dynEye:round(peak('eye')),dynIris:round(peak('iris')),
        eyeChinPct:round(pct('eyeChin')),mouthChinPct:round(pct('mouthChin'))})
    }
  }
  console.table(table)
}
if(!before){
  for(const id of ids){
    const {old,next}=report[id],ref=report.D
    for(const k of dims){
      assert(Math.abs(next.origin[k]-ref.origin[k])<1,id+' frontal drift vs D: '+k)
      assert(next.gridMaxDeviationFromD[k]<1.5,id+' static drift vs D: '+k)
    }
    for(const c of next.corners){
      assert(c.dxL*c.x>0&&c.dxR*c.x>0,id+' pupil horizontal direction')
      assert((c.dyL-next.origin.dyL)*c.y<0&&(c.dyR-next.origin.dyR)*c.y<0,id+' pupil vertical direction')
    }
    for(const key of ['gridSummary',...Object.keys(next.dynamic)]){
      const at=v=>v.dynamic[key]??v[key]
      const r=at(next),previous=at(old)
      for(const k of ['eye','iris']){
        assert(r.maxAbs[k]<1.5&&r.maxAbs[k]<previous.maxAbs[k],id+' '+key+' gaze imbalance: '+k)
      }
      for(const k of ['mouthChin','eyeChin']){
        const {minPct,maxPct}=r.ranges[k]
        assert(Math.max(Math.abs(minPct),Math.abs(maxPct))<(k==='eyeChin'?4:6),id+' '+key+' distortion: '+k)
      }
    }
  }
  if(process.argv.includes('--save'))writeFileSync(file(outfitE?'../分析/E2-D9校准比例.json':'../分析/第十版比例.json'),json)
}
