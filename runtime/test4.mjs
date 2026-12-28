// Reproduce v4 projection with a fixed clock. Test the same grid sampling
// as the GL player, including transparent margins outside the visible art.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {shape} from './shape4.mjs'
import {Behavior} from './motion.mjs'
const json=f=>JSON.parse(fs.readFileSync(new URL('../'+f,import.meta.url)))
const config=json('shared/ray.json')
const stamp=x=>Math.round(x*1000)/1000
const results={}
for(const id of 'DABC'){
  const defs=new Map(),prefix='Live2D/'+id+'/'
  const {height,width}=json(prefix+'rig.json'),unit=height/980
  for(const file of ['rig.json','head4/parts.json','back4/parts.json',...(id==='D'?['turn/parts.json']:[])]){
    const data=json(prefix+file)
    assert.ok(data.height===height&&data.width===width)
    for(const m of data.layers) {
      if(file==='rig.json'&&(/^(head|eye.|iris.|lash.|mouth)$/.test(m.id)
        ||id==='D'&&/^(body|skirt|arm.|leg.)$/.test(m.id)))continue
      defs.set(m.id,m)
    }
  }
  const seq=[]
  for(const u of [-1,-.75,-.5,-.25,0,.25,.5,.75,1]) for(const v of [-1,0,1]){
    const f=new Behavior(config,()=>.46).step(1/60,0,0)
    const t=f.turn
    for(const a in t)t[a]=['lookUp','support','lift'].includes(a)?v:u
    seq.push(f)
  }
  const controller=new Behavior(config,()=>.46)
  for(let j=0;j<420;j++){
    const t=j/60
    const f=controller.step(1/60,...(j<215?[.72*Math.sin(5.2*t),.63*Math.cos(t*4.9)]:[.055*Math.sin(12*t),.02]))
    if(j%6===0)seq.push(f)
  }
  const checks={poses:seq.length,triangles:0,min:Infinity,max:0,smallest:null,largest:null}
  let worst=0
  for(const f of seq){
    const {project:P,k}=shape(id,f)
    for(const m of defs.values()){
      const {x,y,w,h}=m
      const du=unit*(/^(brow|skin|temple|fringe|hairFront|accessory|nose|hairShell)/.test(m.id)?4.5:11)
      const nx=Math.max(3,Math.ceil(w/du)),ny=Math.max(3,Math.ceil(h/du)),pitch=nx+1
      const grid=[],area=w*h/(nx*ny*unit*unit)
      function test(a,b,c){
        const signed=((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/area
        if(!Number.isFinite(signed))throw Error('Invalid geometry '+m.id)
        if(signed<checks.min) {checks.smallest=m.id;checks.min=signed}
        if(signed>checks.max) {checks.largest=m.id;checks.max=signed}
        checks.triangles++
      }
      for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
        grid.push(P(m.id,(x+w*i/nx-width*.5)/unit,(y+h*j/ny)/unit))
        if(!i||!j)continue
        const b=grid.length-1
        test(grid[b-pitch-1],grid[b-pitch],grid[b-1])
        test(grid[b-pitch],grid[b],grid[b-1])
      }
    }
    const foot=P(id==='D'?'thighL':'legL',-40,937)
    worst=Math.max(worst,Math.hypot(foot[0]+40,foot[1]-937))
    assert.ok(k.spanR>.6&&k.spanL>.6)
  }
  assert.ok(worst<1e-4)
  const profile=[]
  for(let i=-100;i<=100;i++){
    const a=i/100,f=new Behavior(config,()=>.46).step(1/60,0,0)
    Object.assign(f.turn,{neck:a,thorax:a,pelvis:a,elbow:a,pleat:a})
    const {project:P}=shape(id,f)
    profile.push(P('knot',4,296)[0]-.5*(P('sleeveFrontL',-90,335)[0]+P('sleeveFrontR',84,335)[0]))
  }
  if(id==='D')for(let i=1;i<profile.length;i++)assert.ok(profile[i]>profile[i-1])
  const row=results[id]={...checks,min:stamp(checks.min),max:stamp(checks.max),footDrift:worst}
  console.log(id,row)
  assert.ok(checks.min>0,'Foldover in '+checks.smallest)
}
fs.writeFileSync(new URL('../分析/第四版网格检查.json',import.meta.url),JSON.stringify(results,null,2))

