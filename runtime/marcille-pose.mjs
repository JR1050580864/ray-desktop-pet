// All coordinates passed to project are in the padded canvas. Layer suffixes
// use screen directions, eye parameters use the character's own left/right.
import {physics,grabPose} from './amiya-pose.mjs'
const clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x))
const mix=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const blend=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]
function hinge(x,y,[u,v],[ax,ay],angle){
 const c=Math.cos(angle),s=Math.sin(angle)
 return [ax+c*(x-u)-s*(y-v),ay+s*(x-u)+c*(y-v)]
}

export function expressionPose(rig,f,expr){
 const pose=rig.poses[expr.name],weight=pose?expr.amount:0
 const [gx,gy,pitch,roll,brow,l,r,curve]=pose??[0,0,0,0,0,1,1,0]
 const reaction=key=>key===expr.name?weight:0
 // Her shaded eye is closed in B's resting portrait. Open it to look around
 // and for the other expressions, preserving independent blink and pet input.
 const open=rig.outfit==='B'?smooth(.08,.56,Math.hypot(f.gazeX,f.gazeY)+f.hover):1
 return {...f,turn:{...f.turn,lookUp:mix(f.turn.lookUp,pitch/10,weight),
    neck:mix(f.turn.neck,.35*gx,weight)},
    yaw:mix(f.yaw,.32*gx,weight),roll:mix(f.roll,.25*roll,weight),
    gazeX:mix(f.gazeX,gx,weight),gazeY:mix(f.gazeY,gy,weight),
    eyeL:f.eyeL*mix(open,l,weight),eyeR:f.eyeR*mix(1,r,weight),
    brow:brow*weight,curve:mix(f.smile,curve,weight),reaction,weight,
    blush:Math.max(f.blush,.93*reaction('shy'),.53*reaction('laugh'),.32*reaction('pout'))}
}

export function makePose(rig){
 const {face:F,outfit,origin:[ox,oy]}=rig
 const {cx,cy,chin,shoulder,waist,hip,top}=F
 const seat=outfit==='A2',hat=outfit==='B'
 const layers=Object.fromEntries(rig.layers.map(l=>[l.id,l]))
 const solve=physics(),hold=grabPose()
 const sternum=(hat?585:seat?407:323)-ox
 const rod=seat?[329-ox,790-oy]:[235-ox,884-oy]
 const finger=[502-ox,283-oy]
 const still=new Set(seat?['support','hip','legL','legR','bootL','pagesL','pagesR','pagesBack','book']:
   hat?['support','weapon','handR']:['legL','legR','bootL','bootR'])
 return (input,dt)=>{
  const f=hold(input,dt),t=f.turn,E=f.reaction
  const a=clamp(.8*t.neck+.2*f.yaw),b=clamp(t.lookUp+.06*f.hover-.08*f.pet)
  const q=clamp(.73*t.thorax+.27*t.leeward),p=clamp(.71*t.pelvis+.29*t.pleat)
  const lag=solve(f,dt,q,p),phase=f.time*1.68,wind=smooth(0,.56,f.time)
  const roll=-.022*a+(hat?.04:.059)*f.roll+.022*f.hover+.042*f.sway+.027*E('shy')-.031*E('recoil')
  const sn=.29*a,cs=Math.sqrt(1-sn*sn),ps=Math.sqrt(1-.018*b*b)
  const co=Math.cos(roll),si=Math.sin(roll)
  const sx=q*(hat?4.1:seat?4.7:4.3)
  const rise=-(seat?1.9:2.5)*t.lift-2.1*f.breath+3.1*f.dip+f.pet
  const hx=cx+sx+(hat?5.45:seat?6.2:5.45)*a+f.sway*1.55
  const hy=cy+rise-4.5*b+2.2*f.dip+1.8*E('read')-2.05*E('surprise')
  const head=(x,y,z=4.3)=>{
   const u=(x-cx)*cs+sn*z,v=(y-cy)*ps-.066*b*z
   return [hx+u*co-v*si,hy+u*si+v*co]
  }
  const eyeInfo=F.eyes.map(([x,y,w,h,rx,ry,left,right,slope],i)=>{
    const side=2*i-1,far=Math.max(0,side*a)
    const reach=.435+.24*E('birdwatch')+.14*E('ponder')+.18*E('shy')
    const dx=clamp(1.12*f.gazeX-.12*a)*reach*rx*(1-.085*far)
    return {x,y,rx,ry,slope,open:clamp(f[i?'eyeL':'eyeR'],.036,1.24),
      closed:y+.36*ry,width:1-.066*far*far+.013*Math.max(0,-side*a),
      dx,dy:-clamp(f.gazeY-.063*b)*ry*(.235+.125*E('read'))}
  })
  const sockets=eyeInfo.map(o=>head(o.x,o.y))
  const tilt=.29*E('shy')+.34*E('recoil')-.44*E('chant')-.47*E('pout')-.4*E('read')
  function features(key,x,y,i){
   const o=eyeInfo[i],side=2*i-1
   let u=x,v=y
   if(key.startsWith('disk')||key.startsWith('iris')){
     u+=o.dx;v+=o.dy+.8*o.dx*o.slope
   }else if(key.startsWith('brow')){
     v+=tilt*(x-o.x)*side-5.1*f.brow-f.smile-side*2.55*E('ponder')+4*E('recoil')+1.2*E('pout')
   }else if(key.startsWith('lid')){
     const relax=hat&&i?E('rest'):1-Math.max(f.smile,E('laugh'),E('recoil'))
     v+=E('recoil')*(1.5+.15*side*(x-o.x))
     v+=(.42+.19*E('rest'))*o.ry*relax*(1-((x-o.x)/(1.6*o.rx))**2)
   }else{
     const line=o.closed+(x-o.x)*o.slope
     v=line+(v-line)*o.open
   }
   return head(o.x+(u-o.x)*o.width,v)
  }
  function torso(x,y){
    const u=smooth(shoulder,hip,y),stop=smooth(hip+21,waist,y)
    const width=seat?131:hat?135:95,rel=clamp((x-sternum)/width),depth=1-rel*rel
    const turn=mix(.19*q,.055*p,u)
    const dx=mix(sx,1.42*p,u)-width*rel*(1-Math.cos(turn))+depth*mix(3.27*q,1.16*p,u)
    const dy=mix(rise,-.81*t.support,u)+rel*1.61*q*(1-u)
    const chest=smooth(shoulder-22,shoulder+47,y)*smooth(waist+8,shoulder+83,y)*depth
    return [x+stop*(dx+.38*chest*mix(lag.upper,lag.lower,u)),
      y+stop*(dy+.46*chest*(mix(lag.up,lag.down,u)-1.75*f.breath))]
  }
  // The seated staff rests against the shoe. On A1 the heel of the staff
  // is free, but the full shaft, grip and exposed end still use one transform.
  const theta=(seat?-.009:.0068)*q+.00245*lag.arm+.0016*f.breath
  const heel=seat?rod:[rod[0]+1.45*q,rod[1]+rise*.72]
  const weapon=(x,y)=>hinge(x,y,rod,heel,theta)
  const brim=(x,y)=>hinge(x,y,[cx,cy],[hx,hy],roll)
  const grasp=blend(torso(...finger),head(...finger),.64)
  const plait=(x,y)=>hinge(x,y,finger,grasp,.54*roll+.012*lag.curl)
  function project(key,x,y){
   const l=layers[key],kind=l.kind,side=key.endsWith('R')?1:-1
   if(still.has(key))return [x,y]
   if(key==='head'||key==='blush'){
     const nose=4.6*Math.exp(-(((x-F.mouth[0])/12)**2+((y-cy-.32*(chin-cy))/11)**2))
     return head(x,y,4.3+nose)
   }
   if(key==='mouth'||key.startsWith('lip_'))return head(x,y,5.3)
   if(/^(eye|disk|lash|lid|brow|iris)/.test(key))return features(key,x,y,side>0?1:0)
   // A1's narrow patch under the chin belongs to the bodice backing.
   // Project it with the throat so the old jaw shadow cannot be uncovered.
   if(key==='neck'||outfit==='A1'&&key==='body'&&y<shoulder){
     const reach=seat||hat?shoulder:shoulder-16
     return blend(head(x,y,4.3),torso(x,y),smooth(chin-2,reach,y))
   }
   if(key==='earCharm'||key==='weaponCharm'){
     const [u,v]=l.pivot,ear=key==='earCharm'
     const z=ear?head(u,v):l.pivot
     return hinge(x,y,l.pivot,z,ear?.092*lag.curl+.045*wind*Math.sin(phase*1.37):.012*wind*Math.sin(phase*.79))
   }
   if(key==='earL'||key==='earR'){
     if(seat&&side>0)return head(x,y,3)
     const d=smooth(0,hat?42:34,(x-l.pivot[0])*side)
     return head(x,y-d*(2.2*(side<0?f.ears:f.softEar)+.72*lag.curl))
   }
   if(key==='fringe'||key==='sideL'||key==='sideR'||key==='ribbon'){
     const d=smooth(top+20,chin,y)
     return head(x+d*1.27*lag.bang,y,4.8)
   }
   if(key==='hat'||key==='hatBow'||key.startsWith('hatTail')){
     const z=brim(x,y)
     if(key.startsWith('hatTail')){
       const d=smooth(209-oy,404-oy,y)
       z[0]+=d*(5.84*lag.wave+4.5*wind*Math.sin(phase-.009*y+side))
       z[1]+=d*(1.59*lag.strap+1.34*wind*Math.cos(phase-.007*x))
     }
     return z
   }
   if(key==='weapon'||key==='staffEnd'||!hat&&key===(seat?'handL':'handR'))return weapon(x,y)
   if(seat&&['handR','braidR','tasselR'].includes(key)){
     if(key==='braidR')return blend(head(x,y),plait(x,y),smooth(437-ox,491-ox,x))
     const z=plait(x,y)
     if(key==='tasselR')z[0]+=smooth(294-oy,343-oy,y)*(2.85*lag.curl+1.68*wind*Math.sin(phase))
     return z
   }
   if(key.startsWith('braid')||key.startsWith('tassel')){
     const d=smooth(chin-7,shoulder+69,y)
     const z=blend(head(x,y),torso(x,y),.72*d)
     z[0]+=d*(2.6*lag.curl+1.3*wind*Math.sin(phase*1.08+side-.008*y))
     z[1]+=d*(.83*lag.wave+.64*wind*Math.sin(.85*phase+side))
     return z
   }
   if(key.startsWith('lock')||key.startsWith('rear')||key.startsWith('mane')||
      key==='curlR'||key.startsWith('hair')||kind==='back'){
     const dx=x-cx,dy=y-cy
     const length=Math.hypot(dx,dy)
     const d=smooth(76,hat?408:seat?331:295,length)
     const free=smooth(81,hat?530:seat?435:429,length)
     const z=blend(head(x,y,3.1),[x+sx*.55,y+rise*.54],d)
     const ripple=wind*Math.sin(phase*.84-.011*length+.54*side)
     const wave=mix(lag.curl,lag.wave,free)
     const lock=key.startsWith('lock')
     z[0]+=(lock?.64:1)*free*(6.5*wave+4.7*ripple+2*lag.tip)
     z[1]+=free*(1.85*lag.cloth+2.3*wind*Math.cos(phase-.008*length+side))
     return z
   }
   const z=torso(x,y)
   if(hat){
     if(key==='handL')return brim(x,y)
     if(key==='sleeveL'||key==='armL'){
       const wrist=smooth(436-oy,307-oy,y)*smooth(506-ox,458-ox,x)
       return blend(z,brim(x,y),wrist)
     }
     if(key==='sleeveR'||key==='armR')return blend(z,[x,y],smooth(393-oy,507-oy,y))
     if(key==='beltStrap'||key==='beltCharm'){
       const d=smooth(l.pivot[1],l.y+l.h-9,y)
       z[0]+=d*(1.7*lag.strap+.86*wind*Math.sin(phase))
       return z
     }
     if(key==='hip'||key.startsWith('skirt')){
       const d=smooth(hip-96,hip+120,y)*smooth(921-oy,762-oy,y)
       z[0]+=d*(2.04*lag.cloth+.94*wind*Math.sin(phase-.008*y))
       return z
     }
   }else if(seat){
     if(key==='armL'||key==='sleeveL')return blend(z,weapon(x,y),smooth(417-oy,560-oy,y))
     if(key==='armR'||key==='sleeveR'){
       const d=smooth(467-ox,532-ox,x)
       return blend(z,plait(x,y),d*smooth(459-oy,352-oy,y))
     }
   }else{
     if(key==='sleeveR'||key==='armR'){
       const d=smooth(230-oy,354-oy,y)
       const v=blend(z,weapon(x,y),d)
       v[0]+=smooth(460-ox,562-ox,x)*(2.6*lag.cuff+1.35*wind*Math.sin(phase))
       return v
     }
     if(key==='armL'||key==='sleeveL'||key==='handL'){
       const d=smooth(263-oy,393-oy,y)
       const h=smooth(232-ox,146-ox,x)
       z[0]+=d*(2.45*q+2.5*lag.arm+1.15*lag.cuff)
       z[1]+=d*(rise*.66+1.4*lag.cuff-h*(1.65*wind*Math.sin(.83*phase)+4.1*E('invite')))
       return z
     }
     if(key==='skirt'||key==='pleat'){
       const d=smooth(waist+38,768-oy,y)
       z[0]+=d*(2.5*lag.coat+1.84*wind*Math.sin(phase-.008*y+.005*x))
       z[1]+=d*(.78*lag.fold+.69*wind*Math.sin(phase-.009*x))
       return z
     }
   }
   if(key.startsWith('cape')||key==='bow'||key==='chinBow'){
     const d=smooth(l.pivot[1],l.y+l.h-8,y)
     z[0]+=d*(1.66*lag.cloth+.87*wind*Math.sin(phase-.009*y+side))
     z[1]+=d*(.88*lag.fold+.46*wind*Math.cos(phase))
   }
   if(key.startsWith('bag')||key==='book')z[0]+=1.53*lag.pack*smooth(l.pivot[1],l.y+l.h-8,y)
   return z
  }
  return {project,eyeInfo,sockets,lag,q,a,b,roll,center:[hx,hy]}
 }
}
