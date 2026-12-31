// node --no-warnings runtime/test-e-shoulder.mjs [--save]
// Compare homologous material points, not the outlines of the loose sleeves.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {Behavior} from './motion.mjs'
import {makeShape9} from './puppet9.mjs'
import {makeShape10} from './puppet10.mjs'

const file=path=>new URL(path,import.meta.url)
const sheet=JSON.parse(readFileSync(file('../shared/ray.json')))
const source=file('../.tools/e2-before-shoulder/runtime/puppet10.mjs')
const versions={D9:makeShape9}
if(existsSync(source)&&existsSync(new URL('lib/p2l.js',source)))
  versions.before=(await import(source)).makeShape10
versions.after=makeShape10

// [D layer, D x and y, E x and y]. Negative x on the screen-left arm.
const points={
  shoulder:['shoulder',67,228,62,235],
  upperArm:['shoulder',79,283,74,285],
  elbow:['forearm',82,351,82,354],
  wrist:['forearm',118,462,118,467]
}
const sheetNoPet={...sheet,head:{...sheet.head,radius:0}}
const behavior=()=>new Behavior(sheetNoPet,()=>.5)
const frame=behavior().step(1/60,0,0)
const neutral=Object.fromEntries(Object.entries(frame).map(([k,v])=>[k,typeof v==='number'?0:v]))
function held(a){
  return {...neutral,time:1.4,state:'idle',eyeL:1,eyeR:1,gazeX:a,yaw:.88*a,roll:.396*a,
    turn:{neck:a,thorax:a,pelvis:a,lookUp:0,lift:0,support:0,leeward:a,flyaway:a,pleat:a,elbow:a}}
}
const map=(obj,fn)=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,fn(v,k)]))
const rig=id=>id==='D9'?'D':id==='before'?'E2':'E'
const rest=map(versions,(make,id)=>make()(rig(id),held(0),0).project)
function moves(P,id){
  const pos={}
  for(const [part,[layer,dx,dy,x,y]] of Object.entries(points)){
    for(const [side,s] of [['L',-1],['R',1]]){
      const key=part+side
      const args=id==='D9'?[layer+side,s*dx,dy]:['arm'+side,s*x,y]
      const start=rest[id](...args)
      pos[key]=P(...args).map((v,i)=>v-start[i])
    }
  }
  return pos
}
const staticTurns={}
for(const a of [-1,-.5,.5,1]){
  const far=a<0?'L':'R',near=a<0?'R':'L'
  const turns=staticTurns[a]=map(versions,(make,id)=>moves(make()(rig(id),held(a),0).project,id))
  const q=turns.after
  assert(q['upperArm'+far][1]<-3 && q['upperArm'+near][1]>3,'Upper arm roll at '+a)
  if(Math.abs(a)===1){
    assert(a*q['shoulder'+far][0]<-2 && a*q['shoulder'+near][0]>14,'Shoulder depth at '+a)
    assert(a*q['wrist'+far][0]<-14,'Receding wrist at '+a)
  }
}

// A slow sweep, held turns, five quick reversals, and a stop at centre.
const keys=JSON.parse(readFileSync(file('../分析/E2扭肩输入.json')))
function compare(hz){
  const driver=behavior(),solvers=map(versions,make=>make())
  const scores=map(versions,()=>map(points,()=>0))
  const count=hz*9
  for(let i=0;i<count;i++){
    const t=i*60/hz,j=keys.findIndex(([k])=>k>t)
    const [a,x]=keys[j-1],[b,y]=keys[j],u=(t-a)/(b-a)
    const f=driver.step(1/hz,x+(y-x)*u*u*(3-2*u),0)
    const movesById=map(solvers,(solve,id)=>moves(solve(rig(id),f,1/hz).project,id))
    for(const id of Object.keys(scores))for(const part of Object.keys(points))for(const s of ['L','R']){
      const key=part+s,[x0,y0]=movesById.D9[key],[x1,y1]=movesById[id][key]
      scores[id][part]+=(x1-x0)**2+(y1-y0)**2
    }
  }
  const rms=map(scores,row=>map(row,val=>Math.sqrt(val/(2*count))))
  for(const [part,value] of Object.entries(rms.after))
    assert(value<4,hz+' Hz '+part+' RMS '+value)
  console.log(hz+' Hz',rms.after)
  return rms
}
const report={
  method:'高 980 的驱动坐标，向右、向下为正。D9、扭肩调整前 E2（如保留快照）、调整后 E 分别扣除各自正面坐标。staticTurns 为定格位移，−1 为左转到底，+1 为右转到底，字母按画面左右区分。rms 为逐帧二维位移相对 D9 的均方根误差，取左右两侧所有帧。测点为模型内部投影，未计算衣袖和头发遮挡。',
  input:'轨迹按 60 Hz 帧号与指针横坐标记录，在各帧率按时间平滑插值，共 9 秒。禁用悬停摸头。',
  points,keys,staticTurns,rms:Object.fromEntries([24,30,60,120].map(hz=>[hz,compare(hz)]))
}
if(process.argv.includes('--save'))writeFileSync(file('../分析/E2-D9扭肩实测.json'),
  JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(5):v,2)+'\n')
