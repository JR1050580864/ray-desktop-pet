// Measure attachment and follow-through on the active clothing adapters.
// Use the same driving input for the live model and a zero-history pose.
import {Behavior} from './motion.mjs'
import {makeShape10} from './puppet10.mjs'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
const file=path=>new URL(path,import.meta.url)
const sheet=JSON.parse(readFileSync(file('../shared/ray.json')))
const dist=([x,y],[u,v])=>Math.hypot(x-u,y-v)
const results={units:'980 高度模型坐标。lag 为同一姿态下带惯性与无历史输入的定位点距离最大值。root 为带根与承载衣片的最大间距。'}
const outfits={
 A:{top:230,root:[-39,453],tail:['tailL',-138,720]},
 B:{top:239,root:[-55,482],tail:['tailR',80,583]},
 C:{top:231,root:[-60,485],tail:['tie',-72,670]}
}
for(const id of 'ABC'){
 const {top,root,tail}=outfits[id]
 const sites={hair:['hairBackL',-99,486],sleeve:['armR',107,423],chest:['body',5,293],tail}
 const report=results[id]={}
 for(const hz of [24,30,60,120]){
   const driver=new Behavior(sheet,()=>.46),solve=makeShape10()
   let drift=0,shoulder=0,seam=0,late=0,frames=0
   const lag={hair:0,sleeve:0,chest:0,tail:0}
   let held
   for(let j=0;j<6*hz;j++){
     const t=j/hz
     const f=t<3.5?driver.step(1/hz,Math.floor(t*2)%2?-.93:.93,Math.floor(t*3)%2?-.69:.69):
       {...held,time:t}
     held=f
     const P=solve(id,f,1/hz).project
     const reset=makeShape10()(id,f,0).project
     seam=Math.max(seam,dist(P('tie',...root),P('skirt',...root)))
     for(const s of [-1,1]){
       const sign=s<0?'L':'R'
       const anchor=[s*(id==='B'?65:id==='A'?53:46),top+12]
       shoulder=Math.max(shoulder,dist(P('arm'+sign,...anchor),P('body',...anchor)))
       drift=Math.max(drift,dist(P('leg'+sign,s*42,928),[s*42,928]))
       if(id!=='C'){
         const pt=[s*(id==='A'?109:81),id==='A'?536:s<0?524:510]
         seam=Math.max(seam,dist(P('tail'+sign,...pt),P(id==='A'?'arm'+sign:'skirt',...pt)))
       }
     }
     for(const [name,point] of Object.entries(sites)){
       const d=dist(P(...point),reset(...point))
       lag[name]=Math.max(lag[name],d)
       if(t>5.8)late=Math.max(late,d)
     }
     frames++
   }
   report[hz]={frames,root:seam,shoulder,drift,lag,late}
   assert(Math.max(seam,shoulder,drift)<1e-4,'root or foot movement '+id)
   assert(late<.12&&Object.values(lag).every(x=>x>.2&&Number.isFinite(x)),id+' follow-through '+JSON.stringify(report[hz]))
 }
 console.log(id,'60 Hz',report[60])
}
if(process.argv.includes('--save'))writeFileSync(file('../分析/第十版衣物动态.json'),JSON.stringify(results,(_,v)=>typeof v==='number'?+v.toFixed(5):v,2)+'\n')
