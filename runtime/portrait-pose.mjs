// Positions refer to each approved plate minus its own padded origin.
// The limb suffix is a screen side. P2L eye parameters use the actor's side.
import {physics,grabPose} from './amiya-pose.mjs'
const clamp=(x,a=-1,b=1)=>Math.min(b,Math.max(a,x))
const mix=(a,b,t)=>a+(b-a)*t
const ease=(a,b,x)=>{const k=clamp((x-a)/(b-a),0,1);return k*k*(3-2*k)}
const blend=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]
function rotate(x,y,[px,py],[u,v],theta){
 const co=Math.cos(theta),si=Math.sin(theta)
 return [u+co*(x-px)-si*(y-py),v+si*(x-px)+co*(y-py)]
}
export function expressionPose(rig,f,expr){
 const pose=rig.poses[expr.name],weight=pose?expr.amount:0
 const [gx,gy,pitch,tilt,brow,l,r,curve]=pose??[0,0,0,0,0,1,1,0]
 const reaction=key=>key===expr.name?weight:0
 // A2 winks in the original plate. A gaze near zero (including the tiny
 // idle glances) is still tracking, so it must never select a partial wink.
 const air=rig.id==='YaoA2'
 const blink=(f.eyeL+f.eyeR)*.5
 const open=air&&f.follow===false?0:1
 return {...f,turn:{...f.turn,neck:mix(f.turn.neck,.35*gx,weight),
   lookUp:mix(f.turn.lookUp,pitch/10,weight)},yaw:mix(f.yaw,.38*gx,weight),
   gazeX:mix(f.gazeX,gx,weight),gazeY:mix(f.gazeY,gy,weight),
   eyeL:(air?blink:f.eyeL)*mix(1,l,weight),eyeR:(air?blink:f.eyeR)*mix(open,r,weight),
   roll:mix(f.roll,tilt*.27,weight),curve:mix(f.smile,curve,weight),
   blush:Math.max(f.blush,.42*reaction('wink'),.49*reaction('laugh'),.22*reaction('smile')),
   brow:brow*weight,reaction,weight}
}
export function makePose(rig){
 const {id,face:F,origin:[ox,oy],contact}=rig
 const {cx,cy,top,chin,shoulder,waist,hip,r}=F
 const ensemble=/^(Lappland|Phantom|Exusiai|Logos|Thorns)/.test(id)
 const yao=id.startsWith('Yao'),seat=id==='YaoB1'||(ensemble&&contact.seat),air=id==='YaoA2',gown=id==='MeilaB1'
 const grip=contact.grip.map((v,k)=>v-rig.origin[k])
 const center=contact.waistX-ox
 const layers=Object.fromEntries(rig.layers.map(l=>[l.id,l]))
 const solve=physics(),hold=grabPose()
 return (input,dt)=>{
  const f=hold(input,dt),t=f.turn,E=f.reaction
  const a=clamp(.81*t.neck+.19*f.yaw),b=clamp(t.lookUp+.055*f.hover-.07*f.pet)
  const q=clamp(.73*t.thorax+.27*t.leeward),p=clamp(.72*t.pelvis+.28*t.pleat)
  const lag=solve(f,dt,q,p),phase=f.time*1.72,wind=ease(0,.47,f.time)
  const roll=-.021*a+(yao?.052:.043)*f.roll+.019*f.hover+.038*f.sway
  const rise=-(seat?1.44:2.04)*t.lift-1.7*f.breath+2.7*f.dip+.9*f.pet
  const sway=(seat?3.15:4.23)*q
  const hover=air?wind*3.3*Math.sin(phase*.75):0
  const hx=cx+sway+(yao?5.25:4.23)*a+1.55*f.sway
  const hy=cy+rise-4.1*b+1.8*f.dip-1.65*E('surprise')+hover
  const sn=.267*a,cs=Math.sqrt(1-sn*sn),ps=Math.sqrt(1-.017*b*b)
  const co=Math.cos(roll),si=Math.sin(roll)
  function head(x,y,z=4.3){
    const u=(x-cx)*cs+sn*z,v=(y-cy)*ps-.055*b*z
    return [hx+u*co-v*si,hy+u*si+v*co]
  }
  const eyeInfo=F.eyes.map(([x,y,w,h,rx,ry,l,r,slope],i)=>{
   const side=i*2-1,far=Math.max(0,side*a)
   const dx=clamp(1.12*f.gazeX-.12*a)*(.46+.145*f.weight)*rx*(1-.09*far)
   return {x,y,rx,ry,slope,open:clamp(f[i?'eyeL':'eyeR'],.045,1.36),
     closed:y+.32*ry,width:1-.061*far*far+.01*Math.max(0,-side*a),
     dx,dy:-clamp(f.gazeY-.06*b)*ry*(.23+.09*f.weight)}
  })
  const sockets=eyeInfo.map(o=>head(o.x,o.y))
  function feature(key,x,y,i){
   const e=eyeInfo[i],side=2*i-1
   let u=x,v=y
   if(key.startsWith('disk')||key.startsWith('iris')){
    u+=e.dx;v+=e.dy+e.dx*e.slope*.82
   }else if(key.startsWith('brow')){
    v+=.3*f.brow*(x-e.x)*side-4.6*f.brow-.86*f.smile+1.6*side*E('ponder')
   }else if(key.startsWith('lid')){
    const relaxed=1-Math.max(f.smile,E('laugh'),E('wink'),E('sing'))
    v+=.42*e.ry*relaxed*(1-((x-e.x)/(1.63*e.rx))**2)
   }else{
    const line=e.closed+(x-e.x)*e.slope
    v=line+(y-line)*e.open
   }
   return head(e.x+(u-e.x)*e.width,v)
  }
  function torso(x,y){
   const progress=ease(shoulder,hip,y),stop=ease(hip+18,waist,y)
   const width=seat?120:112,side=clamp((x-center)/width),depth=1-side*side
   const theta=mix(.19*q,.061*p,progress)
   const dx=mix(sway,1.28*p,progress)-width*side*(1-Math.cos(theta))+depth*mix(3.17*q,p,progress)
   const dy=mix(rise,-.72*t.support,progress)+side*1.4*q*(1-progress)
   const chest=ease(shoulder-24,shoulder+39,y)*ease(waist+14,shoulder+61,y)*depth
   return [x+stop*(dx+.34*chest*mix(lag.upper,lag.lower,progress)),
     y+hover+stop*(dy+.42*chest*(mix(lag.up,lag.down,progress)-1.62*f.breath))]
  }
  const wrist=torso(...grip)
  const gear=(x,y)=>rotate(x,y,grip,wrist,(yao?.0052:.0036)*q+.0014*lag.arm+.001*f.breath)
  const maskWeight=E('masked')
  const mask=(x,y)=>rotate(x,y,grip,[wrist[0]+maskWeight*(94+hx-cx),wrist[1]+maskWeight*(-29+hy-cy)],.022*lag.arm-.115*maskWeight)
  // Articulate the elbow rather than squeezing the cuff into the upper arm.
  const elbow=[177-ox,305-oy],joint=torso(...elbow)
  joint[0]+=22*maskWeight
  joint[1]-=19*maskWeight
  const cuff=[154-ox,205-oy],w=mask(...cuff)
  const forearm=(x,y)=>{
    const t=(y-elbow[1])/(cuff[1]-elbow[1])
    const dx=x-mix(elbow[0],cuff[0],t)
    return [mix(joint[0],w[0],t)+dx,mix(joint[1],w[1],t)+dx*.33*maskWeight]
  }
  const box=layers.case?.pivot??layers.prop?.pivot??grip
  const carry=(x,y)=>rotate(x,y,box,torso(...box),.004*lag.arm+.002*q)
  function project(key,x,y){
   const layer=layers[key],kind=layer.kind,side=key.endsWith('R')?1:-1
   if(kind==='fixed')return [x,y]
   if(key==='head'||key==='blush'){
    const z=4.1*Math.exp(-(((x-F.mouth[0])/12)**2+((y-cy-.31*(chin-cy))/11)**2))
    return head(x,y,4.3+z)
   }
   if(key==='mouth'||key.startsWith('lip_'))return head(x,y,5)
   if(/^(eye|disk|lash|lid|brow|iris)/.test(key))return feature(key,x,y,side>0?1:0)
   if(kind==='throat'||key==='body'&&y<shoulder)
     return blend(head(x,y),torso(x,y),ease(chin-3,shoulder,y))
   if(kind==='head')return head(x,y,4.1)
   if(kind==='fringe')return head(x+ease(top+23,chin,y)*lag.bang*.96,y,4.65)
   if(kind==='ear'){
    const d=ease(0,30,(x-layer.pivot[0])*side)
    return head(x,y-d*(1.55*(side<0?f.ears:f.softEar)+.67*lag.curl))
   }
   if(kind==='hair'){
    const length=Math.hypot(x-cx,y-cy),k=ease(60,yao?187:243,length)
    const end=ease(78,yao?222:368,length)
    const v=blend(head(x,y,3.25),torso(x,y),k*.88)
    v[0]+=end*(3.4*mix(lag.curl,lag.wave,end)+2.1*wind*Math.sin(phase*.84-.018*length+.47*side)+lag.tip)
    v[1]+=end*(1.2*lag.cloth+1.47*wind*Math.cos(phase-.013*length+side))
    if(gown&&key==='lockL')return blend(v,torso(x,y),ease(132-oy,177-oy,y))
    return v
   }
   if(kind==='charm'){
    const pivot=layer.pivot,base=ensemble&&layer.parent==='case'?carry(...pivot):ensemble&&layer.parent==='body'?torso(...pivot):key==='charm'||layer.parent==='weapon'?gear(...pivot):head(...pivot)
    if(air&&key==='earringR'){
     const tip=ease(pivot[1]+5,pivot[1]+52,y)
     return head(x+tip*(1.3*lag.curl+.88*wind*Math.sin(phase*1.4+side)),y)
    }
    return rotate(x,y,pivot,base,.057*lag.curl+.034*wind*Math.sin(phase*1.4+side))
   }
   if(kind==='shaft'||kind==='grip')return gear(x,y)
   if(kind==='mask')return mask(x,y)
   if(kind==='case')return carry(x,y)
   if(kind==='float'){
    const ripple=phase*.78-.01*(key==='ribbon'?x+y*.51:layer.pivot[0])
    const k=key==='fish'?2.9:4.1
    const free=[x+.5*sway+wind*k*Math.cos(ripple)+1.88*lag.wave,
                y+hover+rise*.55+wind*k*Math.sin(ripple)]
    if(seat&&key==='ribbon'){
     const seam=ease(266-oy,381-oy,y)*ease(540-oy,385-oy,y)
     const atHead=blend(free,head(x,y,3.25),seam*.86)
     return blend(atHead,torso(x,y),ease(500-oy,645-oy,y)*.74)
    }
    return free
   }
   if(kind==='leg')return [x,y+hover]
   let v=torso(x,y)
   if(kind==='arm'){
    if(gown){
      if(key==='sleeveL')return forearm(x,y)
      if(side<0){
        const t=ease(224-oy,300-oy,y)*maskWeight
        return [v[0]+22*t,v[1]-19*t]
      }
      return blend(v,carry(x,y),ease(316-oy,424-oy,y))
    }
    if(ensemble){
      const dist=(pt)=>Math.hypot(x-pt[0],y-pt[1])
      if(id==='ThornsE1'||id==='ThornsC1'&&side<0){
        const at=side<0?(contact.elbow??contact.anchor):contact.grip
        return blend([x,y],v,ease(35,157,dist([at[0]-ox,at[1]-oy])))
      }
      const d=ease(48,201,dist([center,shoulder]))
      v[0]+=d*(.85*q+1.15*lag.arm+.7*lag.cuff)
      v[1]+=d*(lag.cuff-.9*wind*Math.sin(.86*phase))
      if(layers.prop||layers.case)v=blend(v,carry(x,y),1-ease(26,121,dist(box)))
      return blend(v,gear(x,y),1-ease(28,148,dist(grip)))
    }
    if(seat)return blend(v,[x,y],ease(455-oy,583-oy,y))
    const holding=side===(air||id==='MeilaA1'?-1:1)
    if(holding){
      const weight=1-ease(20,133,Math.hypot(x-grip[0],y-grip[1]))
      return blend(v,gear(x,y),weight)
    }
    const d=ease(76,227,Math.hypot(x-center,y-shoulder))
    v[0]+=d*(1.4*q+1.63*lag.arm+.83*lag.cuff)
    v[1]+=d*(1.1*lag.cuff-1.1*wind*Math.sin(.86*phase)-1.91*E('greet'))
    return v
   }
   if(kind==='tail'||kind==='train'||kind==='skirt'){
    const d=kind==='tail'?ease(72,284,Math.hypot(x-layer.pivot[0],y-layer.pivot[1])):
      ease(waist+19,gown?694-oy:hip+89,y)
    const k=gown?(kind==='tail'?ease(461-ox,554-ox,x):d*ease(842-oy,571-oy,y)):d
    v[0]+=k*((kind==='tail'?4.5:2.46)*lag.coat+1.87*wind*Math.sin(phase-.008*y+.005*x))
    v[1]+=k*(1.45*lag.fold+1.05*wind*Math.cos(phase-.009*x))
   }else if(kind==='belt'||kind==='cloth'){
    const d=ease(layer.pivot[1],layer.y+layer.h-4,y)
    v[0]+=d*(1.28*lag.strap+.59*wind*Math.sin(phase-.008*y+side))
   }
   return v
  }
  return {project,eyeInfo,sockets,lag,q,a,b,roll,center:[hx,hy]}
 }
}
