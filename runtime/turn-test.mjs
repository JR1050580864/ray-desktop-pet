import assert from 'node:assert/strict'
import {runtimeRig} from './rig-check.mjs'
import {Behavior} from './motion.mjs'
import {drape} from './drape.mjs'
import {readFileSync} from 'node:fs'
const sheet=JSON.parse(readFileSync(new URL('../shared/ray.json',import.meta.url)))
const path=t=>{
  if(t<1)return [-.8,.25]
  if(t<2)return [.8,.25]
  if(t<3)return [0,.65]
  if(t<4)return [0,-.65]
  if(t<7)return [Math.sin(8*t),.58*Math.sin(5*t)]
  if(t<10)return [.049*Math.sin(11*t),.031]
  return [-.79,.55]
}
function area(v,i,j,k){
  i*=2;j*=2;k*=2
  return .5*((v[j]-v[i])*(v[k+1]-v[i+1])-(v[k]-v[i])*(v[j+1]-v[i+1]))
}
function evaluate(id){
  const b=new Behavior(sheet,()=>.46),p=runtimeRig(id),fabric=drape(p,id), lookup={}
  const unit=p.height/980
  const worst={}, snapshots=[]
  const points=[
    ['face','EyewhiteR',-20,158],['far','EyewhiteL',20,158],
    ['chest','Topwear',0,287],['waist','Bottomwear',0,409],
    ['shoe','LegwearR',-42,940],['ear','EarsR',-55,30]
  ]
  let maxFoot=0,top=Infinity,last,step=0
  for(let n=0;n<660;n++){
    const f=b.step(1/60,...path(n/60))
    for(const [key,value] of Object.entries({
      AngleX:f.turn.neck*1.34,AngleY:f.turn.lookUp*1.09-f.pet*.43,AngleZ:-.22*f.roll,
      EyeLOpen:f.eyeL,EyeROpen:f.eyeR,EyeBallX:f.gazeX,EyeBallY:f.gazeY,Breath:.23+.18*f.breath
    }))p.setParameter('Param'+key,value)
    p.update(1/60)
    if(n===0)for(const [key,name,x,y] of points){
      const i=p.meshIds.indexOf('ArtMesh'+name), v=p.meshVertices(i)
      let dist=Infinity
      for(let j=0;j<v.length;j+=2){
        const d=Math.hypot((v[j]-p.width/2)/unit-x,v[j+1]/unit-y)
        if(d<dist){dist=d;lookup[key]=[i,j]}
      }
    }
    fabric.apply(f)
    const pose={}
    for(const [key,[i,j]] of Object.entries(lookup)){
      const v=p.meshVertices(i)
      pose[key]=[(v[j]-p.width/2)/unit,v[j+1]/unit]
    }
    for(let d=0;d<2;d++)pose.face[d]=(pose.face[d]+pose.far[d])/2
    if(last)step=Math.max(step,Math.hypot(pose.face[0]-last.face[0],pose.face[1]-last.face[1]))
    last=pose
    if(n%60===59 && n<240)snapshots.push(pose)
    for(const [i,m] of p.meshes.entries()){
      if(/Eye|Irides|Mouth/.test(m.name))continue
      const v=p.meshVertices(i),a=m.indices
      let fold=0
      if(n===0)m.signs=Array.from({length:a.length/3},(_,j)=>Math.sign(area(v,a[3*j],a[3*j+1],a[3*j+2])))
      for(let j=0;j<a.length;j+=3){
        const det=area(v,a[j],a[j+1],a[j+2])*m.signs[j/3]
        assert.ok(Number.isFinite(det))
        if(det<0)fold-=det/unit**2
      }
      if(fold>(worst[m.name]||.02))worst[m.name]=+fold.toFixed(2)
      for(let j=0;j<v.length;j+=2){
        if(v[j+1]>unit*922)maxFoot=Math.max(maxFoot,Math.abs((v[j]-m.rest?.[j]||0)/unit),Math.abs((v[j+1]-m.rest?.[j+1]||0)/unit))
        top=Math.min(top,v[j+1]/unit)
      }
      if(n===0)m.rest=v.slice()
    }
    fabric.restore()
  }
  const spans=[0,1].map(d=>Object.fromEntries(['face','chest','waist','shoe'].map(k=>[k,+(snapshots[2*d+1][k][d]-snapshots[2*d][k][d]).toFixed(2)])))
  console.log(id,JSON.stringify({spans,top:+top.toFixed(2),maxFoot:+maxFoot.toFixed(3),step:+step.toFixed(2),worst}))
  for(const s of spans){
    assert.ok(s.face>s.chest && s.chest>s.waist && s.waist>0)
    assert.ok(s.chest/s.face>.5 && s.chest/s.face<.9)
    assert.ok(s.waist/s.face>.22 && s.waist/s.face<.62)
  }
  assert.ok(top>-32 && maxFoot<.25 && step<11)
  assert.deepEqual(worst,{})
}
for(const id of 'ABCD')evaluate(id)
