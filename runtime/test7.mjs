import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Behavior} from './motion.mjs'
import {makeShape7} from './puppet7.mjs'
import {face6,makeFringe} from './face6.mjs'
import {contour6} from './collar6.mjs'
import {offset7} from './torso7.mjs'
const root=new URL('../',import.meta.url)
const json=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'))
const config=json('shared/ray.json')
const clip=json('分析/第七版姿态轨迹.json').points
const report={source:'2026-12-27 23-16-22.mp4',unit:'基准高度 980。肩根取共同参考点 (±23,224)，袖口取 (±75,286)。记录二维坐标间距，不代表皮肤露缝的像素宽度。',rates:{}}
const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const maxabs=(x,y)=>Math.max(x,Math.abs(y))
function test(hz,recorded=false){
  const b=new Behavior(config,()=>.46),run=makeShape7(),fringe=makeFringe(),dt=1/hz
  const m={samples:0,socket6:0,socket7:0,cuff7:0,straps:0,fabric:0,peakX:0,peakY:0,tail:0,minArea:1}
  const rows=[]
  for(let i=0;i<(recorded?clip.length:hz*5);i++){
    const t=i*dt
    const f=b.step(dt,t<.8?-.9:t<1.75?.9:t<2.6?-.87:.87,t<.75?.39:t<1.7?-.46:.07)
    if(recorded){
      const [a,body,y]=clip[i],prev=clip[Math.max(0,i-1)]
      f.roll=.44*a;f.yaw=.88*a;f.gazeX=a;f.gazeY=y
      Object.assign(f.turn,{neck:a,thorax:body,pelvis:prev[1],lookUp:y,lift:y,support:prev[2],elbow:prev[1]})
    }
    const v=run('D',f,dt),P=v.project,Q=face6('D',f,contour6,fringe(f,dt)).project
    for(const side of ['L','R']){
      const s=side==='L'?-1:1
      const name='shoulder'+side
      m.socket6=Math.max(m.socket6,gap(Q(name,23*s,224),Q('chest',23*s,224)))
      m.socket7=Math.max(m.socket7,gap(P(name,23*s,224),P('chest',23*s,224)))
      m.cuff7=Math.max(m.cuff7,gap(P(name,75*s,286),P('sleeveFront'+side,75*s,286)))
      m.straps=Math.max(m.straps,gap(offset7(v.mode,20*s,223,v.body),[0,0]))
      m.fabric=Math.max(m.fabric,gap(P('swim',s*26,285),P('chest',s*26,285)))
      // Stress the outer arm incl. the invisible edge below the cuff.
      if(recorded||i%3===0){
        let above
        for(let j=0;j<=17;j++){
          const y=210+j*5.7,row=[]
          for(let k=0;k<=12;k++){
            const a=P(name,s*(10+k*6.45),y)
            row.push(a)
            if(!j||!k)continue
            const h=row[k-1],d=above[k],p=above[k-1]
            const det=(u,v,w)=>s*((v[0]-u[0])*(w[1]-u[1])-(w[0]-u[0])*(v[1]-u[1]))/(5.7*6.45)
            m.minArea=Math.min(m.minArea,det(p,d,h),det(a,h,d))
          }
          above=row
        }
      }
    }
    // Subtract the same pose with the local dynamics at rest.
    const zero={lag:0,rise:0,recoil:0,tilt:0}
    const d=offset7(v.mode,4,295,v.body),base=offset7(zero,4,295,v.body)
    const dx=d[0]-base[0],dy=d[1]-base[1]
    if(t>.70||recorded){m.peakX=maxabs(m.peakX,dx);m.peakY=maxabs(m.peakY,dy)}
    if(!recorded&&t>4.2)m.tail=Math.max(m.tail,Math.hypot(dx,dy))
    if(!recorded&&hz===60&&t>=.78&&t<=1.73)rows.push([t,dx,dy])
    m.samples++
  }
  if(rows.length)report.reversal=rows.map(r=>r.map(x=>+x.toFixed(4)))
  const values=Object.fromEntries(Object.entries(m).map(([k,v])=>[k,+v.toFixed(4)]))
  console.log(recorded?'estimated':hz,JSON.stringify(values))
  assert(m.minArea>.10&&m.socket7<1e-4&&m.cuff7<1e-4&&m.straps===0&&m.fabric===0)
  assert(m.peakX>1.2&&m.peakX<=9.6&&m.peakY<8.5&&m.tail<.5)
  return values
}
for(const hz of [24,30,60,120])report.rates[hz]=test(hz)
report.estimated=test(30,true)
writeFileSync(new URL('分析/第七版联动测点.json',root),JSON.stringify(report,null,2)+'\n')

