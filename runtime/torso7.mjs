import {fade} from './shape4.mjs'
import {panel} from './profile6.mjs'
import {drawYoke} from './collar6.mjs'
import {formBody} from './collar5.mjs'
const clamp=x=>Math.max(-1,Math.min(1,x))
const mix=(a,b,r)=>a+(b-a)*r
const blend=(p,q,w)=>[mix(p[0],q[0],w),mix(p[1],q[1],w)]
const sides=['L','R']
const box=s=>[s==='L'?-91:5,209,86,100]
export const scapula={width:750,height:1470,layers:sides.map(s=>panel('shoulder'+s,box(s),3.1))}
// Single continuous curve from the clavicle to the sleeve. There is no
// second contour behind a partially transparent version of the shoulder.
export function drawShoulders(paint){
  drawYoke((id,rect,res)=>/^(backPeak|round)/.test(id)?()=>{}:paint(id,rect,res))
  for(const s of sides)paint('shoulder'+s,box(s),3)(c=>{
    const left=s==='L'
    if(left)c.scale(-1,1)
    const outline=new Path2D(left?
      'M 9 222 C 25 224 39 221 52.5 222.2 C 73 223.3 76.5 233 78.8 252 C 80 264 81.5 279 83.7 294 L 54 303 C 51 279 46 266 38 251 Q 33 242 9 232 Z':
      'M 9 222 C 28 225 37 220.7 51 221.7 C 69 222.9 73 233.5 74.8 248 C 77.2 265 78.4 277 80 293 L 54 303 C 50 277 44 263 38 252 Q 28 238 9 233 Z')
    const g=c.createLinearGradient(28,219,77,285)
    for(const [u,q] of [[0,'#f7c6c3'],[.28,'#ffdfdc'],[.49,'#ffe5df'],[.84,'#ffded8'],[1,'#ecb5b4']])g.addColorStop(u,q)
    c.fillStyle=g;c.fill(outline)
    c.clip(outline)
    function glow(x,y,w,h,color,alpha){
      c.save();c.translate(x,y);c.scale(w,h)
      const p=c.createRadialGradient(0,0,0,0,0,1)
      p.addColorStop(0,color);p.addColorStop(1,color+'00')
      c.fillStyle=p;c.globalAlpha=alpha;c.fillRect(-1,-1,2,2);c.restore()
    }
    glow(56,235,16,14,'#fffaf3',.9)
    glow(41,235,20,8,'#ca747e',.17)
    glow(54,269,8,24,'#bf6069',.36)
    glow(64,264,9,25,'#ff9f9e',.21)
    glow(67,282,19,8,'#b06578',.16)
    glow(73,246,3.6,13,'#fffaef',.42)
    c.strokeStyle='#974d58';c.lineWidth=1.05;c.stroke(outline)
    c.strokeStyle='#dc9191';c.lineWidth=.68
    c.stroke(new Path2D('M 47 242 Q 50 245 51 253'))
    c.strokeStyle='#fff6ee';c.stroke(new Path2D('M 52 228 Q 61 226 66 232'))
  })
}
// Damped modes tracking the rest frame of the sternum. A fast reversal
// excites lateral lag, roll and vertical recovery. A held yaw produces zero
// lateral force. Interpolate the driving point within each integration step.
export function thoraxDynamics(){
  const modes=[[15.6,.365],[12.4,.435],[17.8,.465],[12.1,.62],[13.8,.8],[17.6,.8]]
  const q=modes.map(()=>0),v=q.slice()
  let prev,last
  return (f,dt)=>{
    const {thorax,neck,lift,lookUp}=f.turn
    const x=clamp(thorax)*27+3.8*f.roll,y=-11.4*lift-2.9*lookUp-1.37*f.breath+3.3*f.dip
    const to=[x,x,y,y,clamp(thorax),clamp(neck)]
    if(!prev||f.time<last||f.time-last>.25){
      prev=to
      for(let i=0;i<q.length;i++){q[i]=to[i];v[i]=0}
    }
    const duration=Math.min(Math.max(dt,0),.1)
    const n=Math.ceil(duration*240)
    for(let k=1;k<=n;k++){
      const h=duration/n
      for(let i=0;i<modes.length;i++){
        const [r,d]=modes[i]
        const goal=mix(prev[i],to[i],k/n)
        v[i]+=h*(r*r*(goal-q[i])-2*r*d*v[i])
        q[i]+=h*v[i]
      }
    }
    last=f.time;prev=to
    const fast=q[0]-x,slow=q[1]-x
    const lag=8.4*Math.tanh((.56*fast+.19*slow)/8.4)
    const rise=4.8*Math.tanh((.72*(q[2]-y)+.24*(q[3]-y)+.027*(v[1]-v[0]))/4.8)
    const tilt=2.35*Math.tanh((.21*fast-.42*slow+.023*v[0])/2.35)
    const recoil=1.65*Math.tanh((.45*(q[1]-q[0])+.018*v[1])/1.65)
    return {lag,rise,tilt,recoil,shoulder:clamp(q[4]-to[4]),head:clamp(q[5]-to[5])}
  }
}
// These offsets belong to one continuous field, evaluated at the same
// material point for skin, swimsuit, centre knot, and the knot's two tips.
export function offset7(m,x,y,a){
  const edge=fade((Math.abs(x)-26)/31),h=fade((y-235)/46)
  const flank=clamp(x/31),z=fade((y-251)/51)
  const w=h*(1-.52*edge)
  return [w*(m.lag+flank*m.recoil+.46*z*m.tilt-.72*a*edge),
    w*(m.rise+flank*m.tilt-.038*m.lag*m.lag+.29*m.recoil*z)]
}
export function upperBody(view,f,mode,P){
  const b=view.body
  const chest=(x,y)=>{const p=P('chest',x,y),m=offset7(mode,x,y,b);return [p[0]+m[0],p[1]+m[1]]}
  // Use a shared socket on the upper ribcage. Interpolate out to the
  // deltoid, then down into the actual cuff coordinates including elbow lag.
  const rows={L:new Map(),R:new Map()}
  function upper(s,x,y){
    const sign=s==='L'?-1:1,u=sign*x
    const anchor=24+3*fade((y-220)/27)
    const end=s==='L'?82:79
    const r=(u-anchor)/(end-anchor)
    let row=rows[s].get(y)
    if(!row){
      row={joint:chest(sign*anchor,y),outer:P('shoulder'+s,sign*end,y)}
      rows[s].set(y,row)
    }
    const {joint,outer}=row,rim=[outer[0],outer[1]]
    const reduce=fade((y-228)/56)
    const near=.5*(1-sign*b),arc=1-fade((y-229)/54)
    const toward=Math.max(0,-sign*b)
    rim[0]+=sign*(2.25*toward*toward-1.7*b*sign)*arc
    rim[1]+=(3.5*Math.max(0,sign*b)-.88*toward-1.2*mode.shoulder*sign)*arc
    const span=sign*(rim[0]-joint[0])
    const floor=.36*(end-anchor)
    rim[0]+=sign*.5*(floor-span+Math.hypot(floor-span,1))
    const seam=blend(joint,rim,r)
    const inner=u<=anchor?chest(x,y):seam
    const depth=Math.sin(Math.PI*Math.max(0,Math.min(1,r)))
    inner[1]-=depth*arc*(.7+2.3*near+1.05*mode.shoulder*sign)
    const under=P('sleeveFront'+s,x,y)
    const w=reduce
    return blend(inner,under,w)
  }
  function project(name,x,y){
    if(name.startsWith('shoulder')||name.startsWith('cap'))return upper(name.at(-1),x,y)
    if(name==='chest'||name==='swim'||name.startsWith('clavicle'))return chest(x,y)
    if(name==='knot'||name.startsWith('silk')||name==='waist'){
      const p=P(name,x,y)
      const weight=name==='waist'?.57*(1-fade((y-281)/54)):1
      if(!weight)return p
      const [dx,dy]=offset7(mode,name==='waist'?x:4,name==='waist'?y:295,b)
      return [p[0]+weight*dx,p[1]+weight*dy]
    }
    if(name.startsWith('fold'))return P('sleeveFront'+name.at(-1),x,y)
    return P(name,x,y)
  }
  return project
}
export function body7({rig}){
  const draw=rig.draw
  let b
  const parts=(name,alpha=1,shade=0,mask,offset)=>{
    const s=name.at(-1)
    if(name.startsWith('sleeveFront')){
      draw('fold'+s,.71*alpha,shade)
      draw('lining'+s,alpha,shade)
    }
    if(!name.startsWith('cap'))draw(name,alpha,shade,mask,offset)
    if(name.startsWith('sleeveFront')){
      draw('bowA'+s,alpha,shade);draw('bowB'+s,alpha,shade)
    }
    if(name==='chest')for(const k of sides)draw('clavicle'+k,.45-.31*b*(k==='R'?1:-1),0,'chest')
  }
  const body=formBody({rig:{...rig,draw:parts}})
  return (view,f)=>{b=view.body;body(view,f)}
}
