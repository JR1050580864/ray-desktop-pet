import {physics,grabPose} from './amiya-pose.mjs'
const clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x))
const mix=(x,y,t)=>x+(y-x)*t
const smooth=(lo,hi,x)=>{const t=clamp((x-lo)/(hi-lo),0,1);return t*t*(3-2*t)}
const blend=(v,w,t)=>[mix(v[0],w[0],t),mix(v[1],w[1],t)]

export function expressionPose(rig,f,expr){
 const pose=rig.poses[expr.name],weight=pose?expr.amount:0
 const [gx,gy,pitch,roll,brow,l,r,curve]=pose??[0,0,0,0,0,1,1,0]
 const reaction=key=>key===expr.name?weight:0
 // Natural blinks multiply the illustrated opening; the gold mask stays opaque.
 return {...f,turn:{...f.turn,lookUp:mix(f.turn.lookUp,pitch/12,weight),
   neck:f.turn.neck*(1-.73*weight)+weight*.25*gx},
   gazeX:mix(f.gazeX,gx,weight),gazeY:mix(f.gazeY,gy,weight),
   yaw:f.yaw*(1-.8*weight),roll:mix(f.roll,roll*.3,weight),
   eyeL:f.eyeL*mix(1,l,weight),eyeR:f.eyeR*mix(1,r,weight),
   brow:brow*weight,curve:mix(f.smile,curve,weight),reaction,weight,
   blush:Math.max(f.blush,reaction('shy'),.43*reaction('joy'),.2*reaction('wink'))}
}

export function makePose(rig){
 const {face:F,outfit:id,origin:[ox,oy]}=rig
 const {cx,cy,r,top,chin,shoulder,waist,hip,foot}=F
 const B=id==='B',C=id==='C',k=(chin-cy)/53
 const layer=Object.fromEntries(rig.layers.map(l=>[l.id,l]))
 const solve=physics(),hold=grabPose()
 return (input,dt)=>{
  const f=hold(input,dt),t=f.turn
  const a=clamp(.79*t.neck+.21*f.yaw),b=clamp(t.lookUp+.035*f.hover-.09*f.pet)
  const q=clamp(.72*t.thorax+.28*t.leeward),p=clamp(.72*t.pelvis+.28*t.pleat)
  const lag=solve(f,dt,q,p),phase=f.time*1.69
  const sn=.256*a,cs=Math.sqrt(1-sn*sn),ps=Math.sqrt(1-.018*b*b)
  const roll=-.026*a+.052*f.roll+.026*f.hover+.046*f.sway
  const co=Math.cos(roll),si=Math.sin(roll),breath=f.breath
  const rise=(-2.7*t.lift-1.95*breath+3.1*f.dip+1.1*f.pet)*k
  const sx=q*(B?5.3:3.8)*k
  const hx=cx+sx+(B?6.4:5.7)*k*a,hy=cy+rise+(-3.9*b+2*f.dip)*k
  const rotate=(u,v)=>[hx+u*co-v*si,hy+u*si+v*co]
  const head=(x,y,z=5)=>rotate((x-cx)*cs+sn*z*k,(y-cy)*ps-b*z*.05*k)
  const eyeInfo=F.eyes.map(([x,y,w,h,rx,ry],i)=>{
    const side=2*i-1,far=Math.max(0,side*a)
    const reach=.38+.27*f.reaction('alert')+.17*f.reaction('shy')
    return {x,y,rx,ry,open:clamp(f[i?'eyeL':'eyeR'],.032,1.17),
      closed:y+.4*ry,width:1-.066*far*far+.012*Math.max(0,-side*a),
      dx:clamp(1.1*f.gazeX-.1*a)*reach*rx*(1-.09*far),dy:-clamp(f.gazeY-.05*b)*ry*.195}
  })
  const sockets=eyeInfo.map(o=>head(o.x,o.y))
  function torso(x,y){
    const u=smooth(shoulder,hip,y),base=smooth(hip,B?foot-133:hip+120,y)
    const rel=clamp((x-cx)/(130*k)),depth=1-rel*rel
    const tx=mix(sx,1.1*k*p,u)-rel*130*k*(1-Math.cos(mix(.165*q,.058*p,u)))+depth*mix(3.7*q,.9*p,u)*k
    const ty=mix(rise,-.9*k*t.support,u)+rel*1.7*q*(1-u)
    const volume=smooth(shoulder-18,shoulder+50,y)*smooth(waist+15,shoulder+85,y)*depth
    return [x+(tx+.39*volume*mix(lag.upper,lag.lower,u))*(1-base),
      y+(ty+.47*volume*(mix(lag.up,lag.down,u)-1.7*breath))*(1-base)]
  }
  // Anchors use the exact firearm grips on the two approved poses. Both
  // hands on the ceremonial rifle rotate with its single rigid transform.
  const px=(B?792:620)-ox,py=(B?431:414)-oy
  const theta=B?.006*q+.004*lag.arm:C?.004*q+.004*lag.arm+.002*breath:0
  const ax=px+(B?3.8:2.7)*q,ay=py+rise*(B?.47:.55)
  const gun=(x,y)=>id==='A'?[x,y]:[ax+(x-px)*Math.cos(theta)-(y-py)*Math.sin(theta),ay+(y-py)*Math.cos(theta)+(x-px)*Math.sin(theta)]
  function project(key,x,y){
    const l=layer[key],kind=l?.kind,side=key.endsWith('R')?1:-1
    if(kind==='seat'||kind==='gun'&&id==='A')return [x,y]
    if(kind==='gun')return gun(x,y)
    if(key==='head'||key==='blush'){
      const nose=5.2*Math.exp(-(((x-cx)/13)**2+((y-cy-.36*(chin-cy))/12)**2))
      return head(x,y,5+nose)
    }
    if(key==='mouth'||key.startsWith('lip_'))return head(x,y,6)
    if(/^(eye|disk|lash|lid|brow|iris)/.test(key)){
      const o=eyeInfo[side>0?1:0]
      let u=x,v=y
      if(key.startsWith('disk')||key.startsWith('iris')){u+=o.dx;v+=o.dy}
      else if(key.startsWith('brow')){
        const tilt=.22*(f.reaction('worry')+f.reaction('shy'))-.21*(f.reaction('resolve')+f.reaction('intent'))-.14*f.reaction('alert')
        v+=tilt*(x-o.x)*side-4*f.brow-1.1*f.smile-side*(3.2*f.reaction('confident')+1.9*f.reaction('alert'))
      }else if(key.startsWith('lid')){
        const happy=Math.max(f.reaction('joy'),f.reaction('wink'),f.smile)
        v+=happy*(.275*((x-o.x)/o.rx)**2-.7)*o.ry
      }else v=o.closed+(v-o.closed)*o.open
      return head(o.x+(u-o.x)*o.width,v)
    }
    if(kind==='halo'){
      const [x0,y0]=F.halo
      const dp=.04*roll+.021*a
      return [x+(hx-cx)*.88-(y-y0)*dp+lag.curl,y+(hy-cy)*.72+(x-x0)*dp+1.1*Math.sin(phase)]
    }
    if(key==='neck')return blend(head(x,y,2),torso(x,y),smooth(chin-8,shoulder,y))
    if(key.startsWith('earring')){
      const sway=smooth(l.pivot[1],l.pivot[1]+22,y)
      return head(x+sway*(lag.strap*1.4+.45*Math.sin(phase)),y,4.9)
    }
    if(key==='berry')return [x+smooth(l.pivot[1]-2,l.pivot[1]+21,y)*lag.strap,y]
    if(key.startsWith('veil')){
      const follow=smooth(shoulder-65,waist,y)
      const u=blend(head(x,y,3),torso(x,y),follow)
      u[0]+=smooth(shoulder,hip,y)*smooth(foot,hip,y)*(lag.cloth*2+.93*Math.sin(phase-y*.006))
      return u
    }
    if(kind==='head'||key==='mask')return head(x,y,key==='mask'?6:4.9)
    if(kind==='fringe')return head(x+smooth(top,cy,y)*1.32*lag.bang,y,6.4)
    if(kind==='hair'||kind==='back'){
      const h=head(x,y,kind==='hair'?4.3:1.8)
      const end=smooth(chin-42,shoulder+70,y)
      const pos=blend(h,torso(x,y),end)
      const fan=B?smooth(62,274,Math.abs(x-cx)):smooth(74,240,Math.abs(x-cx))
      const spread=Math.max(fan,smooth(cy,waist+80,y))*smooth(top+12,cy+47,y)
      const free=(B?1.37:C?.68:1)*spread*smooth(foot,hip,y)
      pos[0]+=free*(6*lag.wave+2.6*Math.sin(phase-.011*y))+.66*lag.curl*smooth(top,cy,y)
      pos[1]+=free*(1.45*Math.cos(phase-.015*x)+2.2*lag.curl)
      return pos
    }
    if(kind==='wing'){
      const u=clamp((x-cx)/225)
      return [x+sx*.82-u*5*q*q,y+.59*rise+u*(2*q+1.5*breath)]
    }
    const z=torso(x,y)
    if(kind==='arm'){
      if(B&&side>0)return blend(z,gun(x,y),smooth(shoulder+20,430-oy,y))
      if(C)return blend(z,gun(x,y),Math.max(smooth(shoulder+35,477-oy,y),smooth(118,157,x-cx)))
      const d=smooth(shoulder,waist+85,y)
      if(B){z[0]+=d*(3.5*lag.arm+1.4*lag.cuff-1.6*q);z[1]+=d*(side*q*2.1+.95*breath)}
    }
    if(kind==='cloth'||kind==='charm'){
      const u=smooth(l.pivot[1],l.pivot[1]+(kind==='charm'?45:174),y)*smooth(foot,foot-90,y)
      z[0]+=u*(lag.cloth*2.5+lag.strap*2+1.45*Math.sin(phase-.012*y))
      z[1]+=u*(.77*lag.fold+.66*Math.cos(phase-.01*y))
    }
    return z
  }
  return {project,eyeInfo,sockets,lag,q,a,b,roll,center:[hx,hy]}
 }
}
