import {front} from './profile6.mjs'
import {face6} from './face6.mjs'
import {fade} from './shape4.mjs'
const sign=s=>s==='L'?-1:1
const clamp=x=>Math.max(-1,Math.min(1,x))
// Two independent quarter views. Even modes change width and cheek
// fullness, odd modes turn the face. Their slopes agree at the front.
const left=[
  [-6,120.8],[18,120,32.4,136,32.6,153.9],[32.8,159.4,32.4,163.9,30.4,168.3],
  [28,174.2,23.8,179.3,17.2,183.4],[8.2,189.4,-6.6,195.1,-12.4,196.7],
  [-14.1,197.1,-15.5,197.4,-16.7,197.3],[-18.5,197.2,-19.5,196.9,-21,195.85],
  [-28.8,190.7,-35,184.1,-38.5,178],[-41,173.8,-42.45,169.6,-42.3,165.3],
  [-42.2,162,-41,158.9,-41.6,154.5],[-43.6,135.2,-30.5,120.5,-6,120.8]]
const right=[
  [7.2,120.7],[31.5,120.4,44,134.9,42.4,152.7],[42,157.7,43.3,160.2,43.4,164.8],
  [43.6,169.4,42,173.1,39.4,177.2],[35.2,184.5,29.9,190.7,22,195.6],
  [20.8,196.45,19.6,197.1,18,197.2],[16.5,197.36,14.8,197,13.2,196.5],
  [5.4,194.6,-7.5,189.5,-16.5,183.5],[-23.7,178.7,-28.4,173.6,-30.3,167.8],
  [-32.3,162.2,-32.8,158.4,-32.65,153.5],[-32.3,135.7,-17,120.1,7.2,120.7]]
function point(i,j,a){
  const mid=front[i][j],l=left[i][j],r=right[i][j]
  return mid+.5*a*(r-l)+a*a*(.5*(l+r)-mid)
}
function tip(a){return [.57+26.2*a-.43*a*a,168.45-.51*a+.44*a*a]}
export function landmarks7(view){
  const a=Math.round(view.yaw*320)/320
  return {chin:view.project('skin',point(5,4,a),point(5,5,a)),nose:view.project('nose',...tip(a))}
}
function wash(c,x,y,w,h,tint,alpha){
  c.save();c.translate(x,y);c.scale(w,h)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,tint);g.addColorStop(1,tint+'00')
  c.globalAlpha=alpha;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
}
function paint(c,d,t,alpha=1,stroke=0){
  c.save()
  c.globalAlpha=alpha
  const p=typeof d==='string'?new Path2D(d):d
  if(stroke){c.strokeStyle=t;c.lineWidth=stroke;c.stroke(p)}
  else{c.fillStyle=t;c.fill(p)}
  c.restore()
}
export const art7={
  skin(c,a){
    const z=Math.abs(a),s=a<0?-1:1
    const outline=new Path2D()
    outline.moveTo(point(0,0,a),point(0,1,a))
    for(let i=1;i<front.length;i++)outline.bezierCurveTo(...front[i].map((_,j)=>point(i,j,a)))
    outline.closePath()
    const g=c.createLinearGradient(0,121,0,199)
    for(const [t,q] of [[0,'#fbd4d2'],[.4,'#ffe5e3'],[.82,'#ffe6e1'],[1,'#fff4ed']])g.addColorStop(t,q)
    paint(c,outline,g)
    c.save();c.clip(outline)
    c.scale(s,1)
    const near=-21+20*z,far=21+11*z
    wash(c,near-4,168.5,16+3*z,8.6,'#f48b99',.23+.07*z)
    wash(c,far+1,167,13-5*z,8,'#ec8696',.24)
    wash(c,-35+4*z,156,15+6*z,28,'#b14b63',.14+.28*z)
    wash(c,35+8*z,170,8,21,'#cb727c',.18*z)
    wash(c,near-7,165.2,6,1.84,'#fffdf7',.42)
    wash(c,near+6,180,11,9,'#fff4ed',.45)
    // Cross-light from the visible cheek towards the jaw. Both bands
    // ride the mask, leaving no self-intersecting second chin edge.
    paint(c,'M -45 129 C -22 142 -28 164 -19 174 Q -9 187 9 192 L -16 198 L -49 166 Z','#b95667',.15*z)
    paint(c,'M -40 162 Q -28 181 4 192 L -5 193 L -39 180 Z','#8b3f58',.085*z)
    wash(c,12*z,193,10,4,'#fffaf4',.53)
    c.restore()
    paint(c,outline,'#89444d',.92,.69)
  },
  nose(c,a){
    const z=Math.abs(a),s=a<0?-1:1
    c.translate(...tip(a));c.scale(s,1)
    wash(c,-1,-1.38,3.7,4.75,'#fffef4',.95)
    wash(c,-1.3,1.83,2.3+z,1.48,'#d76b70',.27+.18*z)
    paint(c,'M -3.8 -5 Q -2 -1 0 .05 Q -.2 1.5 -4.2 2.1 Q -1.4 .65 -3.8 -5','#d26a75',.36*z)
    paint(c,'M -2.7 -3.9 C -1.8 -1.5 .2 -.54 .1 .25 Q -.24 1.55 -2.1 1.83','#a95060',.49*z,.57)
    paint(c,'M -1.65 -1.4 Q -1 -.8 -1 -.22','#fffdf5',.98,.94)
    paint(c,'M -1.25 2.5 L -.9 2.99','#ae6865',.72-.53*z,.61)
  }
}
// Keep the first eye response, then ease the skull around the upper neck.
// Only a transient glance affects the eyebrows. A sustained look settles.
export function sculpt(f,fringe,mode,body){
  const speed=mode.head
  const yaw=clamp(f.turn.neck)
  const nod=clamp(f.turn.lookUp)
  const a=clamp(yaw*(1-.052*yaw*yaw)+.175*speed)
  const lead=clamp(f.gazeX-a)
  const transient=Math.min(1,Math.abs(speed)*1.14+Math.abs(lead)*.36)
  const quiet=(1-f.pet)*(1-f.hover)
  const next={...f,turn:{...f.turn,neck:a},
    roll:f.roll-.29*speed+.145*a+.085*a*nod,
    wide:f.wide+.15*transient*quiet}
  const v=face6('D',next,body,fringe),P=v.project
  const lean=a*a,sweep=1.4*speed-.96*a
  const k={...v.k}
  for(const s of ['L','R']){
    const far=Math.max(0,sign(s)*a),near=Math.max(0,-sign(s)*a)
    k['span'+s]+=.043*far*far-.021*near*near
  }
  function project(name,x,y){
    const p=P(name,x,y)
    const s=sign(name.at(-1)),far=Math.max(0,s*a),near=Math.max(0,-s*a)
    const face=/^(skin|nose|mouth|eye|iris|brow|lash|lid|hairShell|accessory|ear|curl|fringe|wisp|temple|thread|feather|hairFront|lockTip)/.test(name)
    if(!face)return p
    const join=1-fade((y-178)/103)
    p[0]+=sweep*join
    p[1]+=join*(.9*lean+1.8*transient-.015*x*a)
    if(/^(eye|iris|brow|lash|lid)/.test(name)){
      const u=x-s*21,iris=name.startsWith('iris'),brow=name.startsWith('brow')
      const change=.043*far*far-.021*near*near
      const h=y-(s===-1?157.85:155.2)
      const lower=fade((h+6.1)/11.2)
      p[0]+=u*change-2.08*a*near-1.28*a*far+.45*lead+.037*a*h
      p[1]+=h*(-.108*far*far+.023*near)+.68*far*far-.52*near-.05*a*u+.76*nod*a*s
      if(iris){
        p[0]-=.38*a*near+.12*a*far
        p[1]+=.21*near+.19*transient
      }
      if(brow)p[1]+=.63*far-.69*near-.79*transient*(1-s*lead)
      else p[1]+=(1-lower)*(.16*near+.51*far)*quiet
    }else if(name==='mouth'){
      p[0]+=-3.78*a-.11*lean*x+.34*lead
      p[1]-=.75*lean+1.12*transient
    }else if(name==='accessory'){
      p[0]+=-1.75*a-.0029*x*x*a
      p[1]+=.027*x*a-.65*lean
    }else if(/^(curl|wisp|fringe)/.test(name)){
      const free=fade((y-119)/35)
      p[0]+=-1.48*a-.00148*x*x*a+.44*free*speed
      p[1]+=-.75*lean*free-.025*x*a*free+.28*speed
    }else if(/^(temple|thread|feather|hairFront|lockTip)/.test(name)){
      const arc=fade((y-115)/36)*(1-fade((y-171)/64))
      p[0]+=arc*s*(3.05*near*near-.64*far)
      p[1]+=arc*(.88*near-.51*far)
    }else if(name==='skin'){
      p[1]+=fade((y-167)/31)*(.92*nod-.17*lean)
    }
    return p
  }
  return {...v,k,project,transient}
}
export function expression7(v,f){
  const rest=(1-f.pet)*(1-f.hover)
  const soft=.047*Math.abs(v.yaw)
  f.eyeL*=1+rest*(.064*v.transient-soft*Math.max(0,v.yaw))
  f.eyeR*=1+rest*(.064*v.transient-soft*Math.max(0,-v.yaw))
  f.smile+=rest*(.20+.073*Math.abs(v.yaw)+.055*v.transient+.023*Math.sin(2.27*f.time))
  f.profileTurn=v.yaw
  f.blush=Math.min(1,f.blush+rest*(.026+.05*v.transient))
  f.mouth+=rest*(.008+.046*v.transient)
  f.wide+=rest*.075*v.transient
}
