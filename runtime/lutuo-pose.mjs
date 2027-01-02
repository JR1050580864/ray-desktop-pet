// All pivots and facial landmarks come from the approved Lutuo plates.
// Screen directions for layers. EyeL is her own left (on screen right).
import {physics,grabPose} from './amiya-pose.mjs'
const clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x))
const mix=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const blend=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]

export function expressionPose(rig,f,expression){
 const pose=rig.poses[expression.name],weight=pose?expression.amount:0
 const [x,y,pitch,roll,brow,left,right,curve]=pose??[0,0,0,0,0,1,1,0]
 const reaction=name=>name===expression.name?weight:0
 return {...f,reaction,weight,
  turn:{...f.turn,neck:mix(f.turn.neck,.5*x,weight),lookUp:mix(f.turn.lookUp,pitch/10,weight)},
  yaw:mix(f.yaw,.36*x,weight),roll:mix(f.roll,.32*roll,weight),
  gazeX:mix(f.gazeX,x,weight),gazeY:mix(f.gazeY,y,weight),
  eyeL:f.eyeL*mix(1,left,weight),eyeR:f.eyeR*mix(1,right,weight),
  brow:brow*weight,curve:mix(f.smile,curve,weight),
  blush:Math.max(f.blush,reaction('shy'),.44*reaction('cheer'),.18*reaction('tender'))}
}

export function makePose(rig){
 const {face:F,outfit:id,origin:[ox,oy]}=rig
 const {cx,cy,chin,top,shoulder,waist,hip}=F
 const stand=id==='A1',stone=id==='A2',tile=id==='B1'
 const solve=physics(),hold=grabPose()
 const fixed=new Set(['support','frame','weapon','branch','sentinel','legL','legR','bootL','bootR','band'])
 if(stand)fixed.add('handL')
 if(stone){fixed.add('pack');fixed.add('skirt')}
 if(tile)fixed.add('mouse')
 const layers=Object.fromEntries(rig.layers.map(l=>[l.id,l]))
 return (input,dt)=>{
  const f=hold(input,dt),t=f.turn,E=f.reaction
  const a=clamp(.8*t.neck+.2*f.yaw),b=clamp(t.lookUp+.075*f.hover-.08*f.pet)
  const q=clamp(.75*t.thorax+.25*t.leeward),p=clamp(.72*t.pelvis+.28*t.pleat)
  const lag=solve(f,dt,q,p),phase=f.time*1.68,wind=smooth(0,.52,f.time)
  const roll=-.018*a+.053*f.roll+.021*f.hover+.045*f.sway+.016*E('shy')
  const sn=.27*a,cs=Math.sqrt(1-sn*sn),ps=Math.sqrt(1-.017*b*b)
  const co=Math.cos(roll),si=Math.sin(roll)
  const sx=q*(stone?3.4:4)
  const rise=-1.86*t.lift-2.12*f.breath+2.9*f.dip+f.pet
  const hx=cx+sx+(stone?4.7:5.6)*a+f.sway*1.7
  const hy=cy+rise-4.7*b+2*f.dip+.9*E('nuzzle')-1.3*E('startle')-1.5*E('swallow')
  const head=(x,y,z=4.1)=>{
   const u=(x-cx)*cs+sn*z,v=(y-cy)*ps-.063*b*z
   return [hx+u*co-v*si,hy+u*si+v*co]
  }
  const eyeInfo=F.eyes.map(([x,y,w,h,rx,ry,left,right,slope],i)=>{
   const side=2*i-1,far=Math.max(0,side*a)
   const reach=.43+.14*E('swallow')+.11*E('stir')+.13*E('shy')+.14*E('nuzzle')
   const dx=clamp(1.11*f.gazeX-.11*a)*reach*rx*(1-.085*far)
   return {x,y,rx,ry,slope,open:clamp(f[i?'eyeL':'eyeR'],.036,1.24),
     closed:y+.35*ry,width:1-.063*far*far+.012*Math.max(0,-side*a),
     dx,dy:-clamp(f.gazeY-.056*b)*ry*(.26+.1*E('nuzzle'))}
  })
  const sockets=eyeInfo.map(o=>head(o.x,o.y))
  function features(key,x,y,i){
   const o=eyeInfo[i],side=2*i-1
   let u=x,v=y
   if(key.startsWith('disk')||key.startsWith('iris')){
    u+=o.dx;v+=o.dy+o.dx*o.slope*.8
   }else if(key.startsWith('brow')){
    const tilt=.19*E('shy')+.18*E('worry')-.23*E('guard')-.21*E('taut')
    v+=tilt*(x-o.x)*side-3.7*f.brow-.8*f.smile
   }else if(key.startsWith('lid')){
    const smile=Math.max(f.smile,E('cheer'))
    v+=.62*o.ry*(1-smile)*(1-((x-o.x)/(1.64*o.rx))**2)
   }else{
    const line=o.closed+(x-o.x)*o.slope
    v=line+(v-line)*o.open
   }
   return head(o.x+(u-o.x)*o.width,v)
  }
  // Resolve ribs and arms in one surface, then constrain to the stationary
  // shield edge or to the load-bearing side of the seat where appropriate.
  function torso(x,y){
   const s=smooth(shoulder,hip,y),rel=clamp((x-(331-ox))/107),depth=1-rel*rel
   const turn=mix(.18*q,.06*p,s)
   let influence=smooth(hip+18,waist-10,y)
   if(stand)influence*=smooth(207-ox,282-ox,x)
   if(stone)influence*=smooth(449-ox,391-ox,x)
   const rib=depth*smooth(shoulder-23,shoulder+54,y)*smooth(waist+13,shoulder+64,y)
   const dx=mix(sx,1.22*p,s)-107*rel*(1-Math.cos(turn))+depth*mix(2.5*q,p,s)
   const dy=mix(rise,-.77*t.support,s)+rel*1.31*q*(1-s)
   const z=[x+influence*(dx+rib*.33*mix(lag.upper,lag.lower,s)),
     y+influence*(dy+rib*.42*(mix(lag.up,lag.down,s)-1.64*f.breath))]
   // One neck surface across the collar, skin and the near edges of the cape.
   // Both hand contacts and the mouse on her shoulder share this transform.
   if(y>shoulder+8)return z
   const k=smooth(shoulder+8,chin-6,y)*smooth(138,66,Math.abs(x-cx))
   return k?blend(z,head(x,y),k):z
  }
  // Shared anchors avoid pulling the thread off the spindle or the orange
  // knot away from the right wrist. The distant end of the thread can sway.
  function reel(x,y){
   const angle=.012*lag.arm+.011*q-.028*E('taut')
   const v=x+ox-514,u=y+oy-495
   return [x+q*1.22-u*angle,y+rise*.58+v*angle-2.2*E('taut')]
  }
  function wrist(x,y){
   const swing=smooth(258,133,x+ox)
   return [x+sx+.94*lag.arm,y+rise-2.46*E('swallow')+swing*(.81*lag.cuff+1.13*wind*Math.sin(phase))]
  }
  function project(key,x,y){
   const l=layers[key],side=key.endsWith('R')?1:-1,X=x+ox,Y=y+oy
   if(fixed.has(key))return [x,y]
   if(key==='head'||key==='blush'){
    const nose=4.8*Math.exp(-(((x-F.mouth[0])/12)**2+((y-cy-.34*(chin-cy))/11)**2))
    return head(x,y,4.1+nose)
   }
   if(key==='mouth'||key.startsWith('lip_'))return head(x,y,5.1)
   if(/^(eye|disk|lash|lid|brow|iris)/.test(key))return features(key,x,y,side>0?1:0)
   if(key==='neck'||key==='body'&&y<shoulder)return torso(x,y)
   if(key==='earL'||key==='earR'){
    const d=smooth(0,44,Math.max(l.pivot[1]-y,side*(x-l.pivot[0])))
    return head(x+d*side*.72*lag.curl,y-d*(3.1*(side<0?f.ears:f.softEar)+.91*lag.curl))
   }
   if(key==='fringe'||key==='mane'||key==='sleeper'||key==='plume'){
    const d=smooth(top+22,chin,y),z=head(x,y,key==='fringe'?4.48:3.95)
    if(key==='fringe')z[0]+=d*.95*lag.bang
    if(key==='plume'){
     const k=smooth(cx+47,cx+(tile?185:127),x)
     z[0]+=k*(2.6*lag.curl+1.7*wind*Math.sin(phase-.009*y))
     z[1]+=k*(2.7*lag.wave+1.9*wind*Math.sin(phase-.013*x))
     if(tile)return blend(z,torso(x,y),smooth(249,307,Y)*smooth(472,425,X))
    }
    return key==='mane'?blend(z,torso(x,y),smooth(chin-8,chin+26,y)):z
   }
   if(key.startsWith('braid')){
    const dist=Math.hypot(x-cx,y-cy),free=smooth(83,stone?360:250,dist)
    const z=blend(head(x,y),torso(x,y),smooth(45,182,dist)*.85)
    z[0]+=free*(3.95*lag.curl+2.7*lag.wave+3.4*wind*Math.sin(phase-.01*dist+side*.22))
    z[1]+=free*(4*lag.wave+2.35*wind*Math.cos(phase*1.1-.008*dist))
    if(tile&&key==='braidR'){
     // The lower braid crosses the sleeve highlight. Join at the arm seam,
     // then allow the loops and the orange knot to lift independently.
     const arm=blend(torso(x,y),reel(x,y),smooth(361,459,Y)*smooth(389,448,X))
     const edge=419+16*smooth(332,409,Y)
     return blend(z,arm,smooth(266,326,Y)*smooth(edge+49,edge,X))
    }
    return z
   }
   if(key==='tail'){
    const d=smooth(l.pivot[1],l.pivot[1]+223,y)
    return [x+d*(4.4*lag.wave+5.1*wind*Math.sin(phase*.83-d*2.11)),
      y+d*(1.6*lag.coat+1.88*wind*Math.cos(phase-.008*y))]
   }
   const z=torso(x,y)
   if(tile){
    if(key==='reel'||key==='handR'||key==='thread'){
     const v=reel(x,y)
     if(key==='thread'){
      const k=smooth(485,557,Y)
      v[0]+=4*k*(1-k)*(1.32*lag.strap+.92*wind*Math.sin(phase))
      return blend(v,[x,y],k)
     }
     return v
    }
    if(key==='armR'||key==='sleeveR'||key==='body'&&X>389&&Y>379)
     return blend(z,reel(x,y),smooth(361,459,Y)*smooth(389,448,X))
    if(key==='bird'||key==='handL'||key==='cord'){
     const v=wrist(x,y)
     if(key==='bird')v[1]+=smooth(139,74,Y)*wind*Math.sin(phase*2.3)*2.6
     return v
    }
    if(key==='armL'||key==='sleeveL'){
     const v=blend(z,wrist(x,y),smooth(239,171,X)*smooth(442,364,Y))
     // The tip of the loquat leaf crosses the loose sleeve's bounding mesh.
     return blend(v,[x,y],smooth(149,129,X)*smooth(417,434,Y))
    }
    if(key==='kite')return [x+4.5*a+2.73*wind*Math.sin(phase*.65),y+3.19*wind*Math.cos(phase*.59)]
    if(key==='skirt'||key==='tassel'||key==='train'){
     const k=smooth(565,855,Y)
     return [x+k*(1.34*lag.coat+.95*wind*Math.sin(phase-.005*Y)),
      y+k*.59*wind*Math.cos(phase-.01*X)]
    }
   }
   if(key==='coat'||key==='sleeve'||key==='panel'){
    const k=stand?smooth(356,573,X)*smooth(297,608,Y):0
    z[0]+=k*(2.81*lag.coat+1.52*wind*Math.sin(phase-.007*Y))
    z[1]+=k*(1.28*lag.wave+1.68*wind*Math.cos(phase-.01*X))
   }
   if(key==='ribbon'||key.startsWith('cape')){
    const k=smooth(4,key==='ribbon'?68:134,Math.hypot(x-l.pivot[0],y-l.pivot[1]))
    z[0]+=k*(.79*lag.cloth+.83*wind*Math.sin(phase-.006*y))
    z[1]+=k*(1.02*lag.wave+.86*wind*Math.sin(phase-.01*x))
   }
   if(key==='keys'||key==='tassel'||key==='badge'){
    const d=smooth(4,76,y-l.pivot[1])
    z[0]+=d*(1.66*lag.strap+.72*wind*Math.sin(phase))
   }
   return z
  }
  return {project,eyeInfo,sockets,lag,q,a,b,roll,center:[hx,hy]}
 }
}
