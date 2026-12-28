import {face5} from './face5.mjs'
import {fade} from './shape4.mjs'
const limit=v=>Math.max(-1,Math.min(1,v))
const sq=x=>x*x
// Successive pivots in the bangs. Integrate in small steps on a slow display.
// Use a separate chain for the free cheek wisp and the lock over the shoulder.
export function makeFringe(){
  let previous
  const q=new Float64Array(7),v=new Float64Array(7)
  const w=[25,18.7,15.9,14.2,13.4,10.7,9.3],d=[.74,.64,.58,.59,.67,.52,.58]
  return (f,dt)=>{
    const a=limit(f.turn.neck),y=limit(f.turn.lookUp),b=limit(f.turn.thorax)
    const u=.86*a+.12*f.roll+.05*f.sway
    if(previous===undefined||f.time<previous||f.time-previous>.3){
      q.fill(u);q[6]=y;v.fill(0)
    }
    previous=f.time
    const steps=Math.ceil(Math.min(.1,dt)*180)
    for(let j=0;j<steps;j++){
      const h=Math.min(dt,.1)/steps
      for(let i=0;i<q.length;i++){
        const target=i===0?u:i===1?q[0]:i===2?.55*q[0]+.45*u:i===3?.65*q[1]+.35*u:
          i===4?.8*q[0]+.2*b:i===5?q[4]:y
        v[i]+=(sq(w[i])*(target-q[i])-2*d[i]*w[i]*v[i])*h
        q[i]+=h*v[i]
      }
    }
    return {root:limit(q[0]-u),curl:limit(q[1]-u),cheekL:limit(q[2]-u),cheekR:limit(q[3]-u),
      long:limit(q[4]-u),tail:limit(q[5]-u),up:limit(q[6]-y)}
  }
}
export function face6(id,f,contour,flow){
  const ref=face5(id,f,contour),P=ref.project
  const a=ref.yaw,K=a*a,z=Math.abs(a),b=ref.body,nod=limit(f.turn.lookUp)
  const tilt=limit((.018*a+.075*(f.roll-.45*f.yaw)+.034*limit(f.sway))/.122)*.122
  const co=Math.cos(tilt),si=Math.sin(tilt)
  function add([x,y],u,v){return [x+co*u-si*v,y+si*u+co*v]}
  const crown=P('hairShell',0,156)
  const core=add(crown,-ref.k.cranium-3.9*a,0)
  const k={...ref.k}
  for(const s of ['L','R']){
    const far=Math.max(0,s==='L'?-a:a)
    k['span'+s]-=.1*far*far
  }
  function project(name,x,y){
    if(name==='skin'||name==='nose'){
      const height=1-.044*nod*nod
      const depth=name==='nose'?7.15:2.8+.77*fade((y-138)/26)-1.8*fade((y-172)/25)
      return add(core,x,(y-156)*height-depth*nod+.028*x*a*nod)
    }
    if(name==='mouth')return add(P(name,x,y),2.28*a*z-.16*(x-.5)*K,-.42*K+.53*a*nod)
    const side=name.at(-1),s=side==='L'?-1:1,far=Math.max(0,s*a),near=Math.max(0,-s*a)
    if(/^(eye|iris|brow|lash|lid)/.test(name)){
      const u=x-s*21,outer=s*u/11
      // Far canthus folds around the cheek. Pin the pupil in its socket
      // rather than pulling it back by the same amount as the upper lid.
      const width=name.startsWith('iris')?-.059:-.1
      const dx=1.15*a*z+1.72*a*near*near+width*far*far*u
      const dy=-.6*K-.44*far+(.98*far-.44*near)*outer+.48*far*(y-156)/9
      return add(P(name,x,y),dx,dy)
    }
    const L=flow['cheek'+side]??0,t=f.time
    if(name==='fringe'||name.startsWith('wisp')||name.startsWith('curl')){
      const extra=name.startsWith('curl'),main=name==='fringe'
      const q=fade((y-123)/32),e=limit(x/29)
      const loose=extra?2.85*flow.curl+1.26*L:main?1.28*flow.root:1.65*L
      const breathe=(extra?.54:.24)*Math.sin(2.52*t+e+(extra?1:0))
      let dx=q*(loose+breathe-.72*a-.62*e*K)
      let dy=q*(1.06*K-.58*flow.up-.035*x*a+(extra?.51*s*L:0))
      if(extra){dx+=s*(s<0?-.5:2.1)*q;dy+=s<0?-.72:1.1}
      // Preserve a gap at the eye on diagonal looks.
      if(!main){dx+=s*(1.12*far+1.45*near)*q;dy-=q*(1.18*far+1.6*near)}
      return add(P(main||extra?'fringe':name,x,y),dx,dy)
    }
    if(/^(temple|feather|thread|hairFront|lockTip)/.test(name)){
      const thread=name.startsWith('thread'),extra=name.startsWith('feather')
      const under=thread||extra,temple=name.startsWith('temple')
      const p=P(under?'temple'+side:name,x,y)
      const q=fade((y-136)/48),end=fade((y-190)/100)
      const gap=Math.exp(-sq((y-156)/18)),loss=1-fade((y-185)/47)
      const cover=extra?-.29:0
      const outward=gap*(1.58*far+1.16*near)+cover*q
      const length=thread?5.75:extra?3.45:temple?1.67:.84
      const lift=.48*Math.sin(2.33*t+.058*(y-170)+s)
      let dx=s*outward+q*(length*L+lift+.57*a-.91*s*near)
      if(extra||temple)dx+=s*far*4.1*fade((y-152)/27)
      let dy=q*(-1.38*flow.up+1.11*s*L-.61*near)
      if(thread){dx+=q*(3*flow.tail+2.52*lift)+s*(1.8+3.75*near);dy+=q*lift*2.4}
      if(!under&&!temple){
        dx*=loss;dy*=loss
        if(s>0){
          dx+=end*(6.3*flow.long+7.7*flow.tail+1.54*Math.sin(2.55*t))
          dy+=end*(-2.1*Math.abs(flow.tail)+2.31*flow.up+1.15*lift)
        }
      }
      return add(p,dx,dy)
    }
    return P(name,x,y)
  }
  return {...ref,k,flow,project}
}
