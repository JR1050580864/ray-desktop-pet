import {Behavior} from './motion.mjs'
import {face5} from './face5.mjs'
import {contour5} from './collar5.mjs'
import {face6,makeFringe} from './face6.mjs'
import {contour6,shoulderProjection} from './collar6.mjs'
import {makeFlow} from './flow6.mjs'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
const sheet=JSON.parse(readFileSync(new URL('../shared/ray.json',import.meta.url)))
const metrics={unit:'画布高 980。相对根部的水平位移峰峰值，在 0.65 秒至 4.9 秒统计。',rates:{}}
function simulate(hz){
  const b=new Behavior(sheet,()=>.46)
  const motion=makeFlow(),bang=makeFringe(),dt=1/hz
  const records=[]
  let seam=0,decay=0
  for(let frame=-hz;frame<8*hz;frame++){
    const t=frame/hz
    const r=(on,d)=>{const u=Math.max(0,Math.min(1,(t-on)/d));return u*u*(3-2*u)}
    const x=-.82+1.64*r(.65,.50)-1.64*r(2.17,.34)+1.64*r(3.12,.46)-1.64*r(3.92,.48)+.89*r(5.08,.37)
    const y=.11+.085*Math.sin(2.83*t)-.27*r(1.2,.67)+.22*r(3.31,.56)
    const f=b.step(dt,x,y)
    const old=face5('D',f,contour5)
    const rev=face6('D',f,contour6,bang(f,dt))
    const P=(n,x,y)=>shoulderProjection(n,x,y,rev.project),next=motion(f,dt)
    const Q=(n,x,y)=>next.project(n,x,y,P)
    for(const [id,n,k,u] of [['cordL','tie',-60,446.7],['cordM','tie',-52,446.7],
      ['cordR','tie',-43,446.7],['silkL','knot',-1,300.7],['silkR','knot',9,300.7],
      ['bowAL','sleeveFrontL',-95,345.5],['bowBR','sleeveFrontR',91,344]]){
      const p=Q(id,k,u),q=Q(n,k,u)
      seam=Math.max(seam,Math.hypot(p[0]-q[0],p[1]-q[1]))
    }
    if(t>6.8)decay=Math.max(decay,...next.lag.map(Math.abs))
    if(t<.65||t>4.9)continue
    function sample(p,ver){
      const delta=(n,x,y,n0,a,b)=>p(n,x,y)[0]-p(n0,a,b)[0]
      return [delta(ver===5?'tie':'cordM',-52,544,'tie',-52,446.7),
        delta('hairBackR',108,548,'hairBackR',58,220),
        delta('hairFrontL',-66,374,'hairFrontL',-45,220),
        delta(ver===5?'sleeveFrontL':'bowBL',-83,374,'sleeveFrontL',-85,346),
        delta(ver===5?'knot':'silkL',-18,333,'knot',-2,301)]
    }
    records.push([...sample(old.project,5),...sample(Q,6)])
  }
  const span=records[0].map((_,i)=>{
    const a=records.map(r=>r[i]);return +(Math.max(...a)-Math.min(...a)).toFixed(2)
  })
  assert(span.every(Number.isFinite))
  assert(seam<1.7,'Detached material root '+seam)
  assert(decay<.18,'Persistent oscillation '+decay)
  return {names:['长腰绳','右后发','前辫','左袖带','胸前左飘带'],v5:span.slice(0,5),v6:span.slice(5),rootOffset:+seam.toFixed(3),lateLag:+decay.toFixed(4)}
}
for(const hz of [24,30,60,120]){
  const q=metrics.rates[hz]=simulate(hz)
  console.log(hz,'Hz',q.v5,'=>',q.v6,'root',q.rootOffset,'late',q.lateLag)
}
writeFileSync(new URL('../分析/第六版摆动测点.json',import.meta.url),JSON.stringify(metrics,null,2)+'\n')

