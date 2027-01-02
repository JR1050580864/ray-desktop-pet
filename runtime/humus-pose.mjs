// Original drawing coordinates are local to each skin. L/R in layer names
// denote screen sides. ParamEyeLOpen acts on the actor's left (screen right).
import {physics,grabPose} from './amiya-pose.mjs'
const clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x))
const mix=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const blend=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]

export function expressionPose(rig,f,expr){
 const pose=rig.poses[expr.name],weight=pose?expr.amount:0
 const [gx,gy,pitch,roll,brow,l,r,curve]=pose??[0,0,0,0,0,1,1,0]
 const reaction=key=>key===expr.name?weight:0
 return {...f,turn:{...f.turn,lookUp:mix(f.turn.lookUp,pitch/10,weight),
   neck:mix(f.turn.neck,.28*gx,weight)},
   gazeX:mix(f.gazeX,gx,weight),gazeY:mix(f.gazeY,gy,weight),
   yaw:mix(f.yaw,.24*gx,weight),roll:mix(f.roll,roll*.29,weight),
   eyeL:f.eyeL*mix(1,l,weight),eyeR:f.eyeR*mix(1,r,weight),
   brow:brow*weight,curve:mix(f.smile,curve,weight),reaction,weight,
   blush:Math.max(f.blush,reaction('sheepish'),.38*reaction('laugh'),.22*reaction('wink'))}
}

export function makePose(rig){
 const {face:F,outfit,origin:[ox,oy]}=rig
 const {cx,cy,top,chin,shoulder,waist,hip}=F
 const seated=outfit==='B1',step=outfit==='A2'
 const layers=Object.fromEntries(rig.layers.map(l=>[l.id,l]))
 const solve=physics(),hold=grabPose()
 const sternum=(seated?965:step?701:554)-ox
 const px=(step?768:389)-ox,py=(step?334:366)-oy
 return (input,dt)=>{
  const f=hold(input,dt),t=f.turn,emotion=f.reaction
  const a=clamp(.79*t.neck+.21*f.yaw),b=clamp(t.lookUp+.047*f.hover-.092*f.pet)
  const q=clamp(.72*t.thorax+.28*t.leeward),p=clamp(.72*t.pelvis+.28*t.pleat)
  const lag=solve(f,dt,q,p),phase=f.time*1.65
  // Start exactly on the plate, then bring the unsynchronised motion
  // of the cloth, ears and tail up over the first half second.
  const wind=smooth(0,.56,f.time)
  const roll=-.016*a+.054*f.roll+.019*f.hover+.043*f.sway+.024*emotion('sheepish')
  const sn=.256*a,cs=Math.sqrt(1-sn*sn),ps=Math.sqrt(1-.017*b*b)
  const co=Math.cos(roll),si=Math.sin(roll)
  const sx=q*(seated?3.5:step?4.6:5.9)
  const rise=-(seated?1.9:2.8)*t.lift-2.25*f.breath+3.15*f.dip+f.pet
  const hx=cx+sx+(seated?5.35:6.65)*a+f.sway*1.4
  const hy=cy+rise-4.65*b+2.7*f.dip+2.8*emotion('remembrance')-2*emotion('yawn')
  const rotate=(u,v)=>[hx+u*co-v*si,hy+u*si+v*co]
  const head=(x,y,z=5)=>rotate((x-cx)*cs+sn*z,(y-cy)*ps-.067*b*z)
  const eyeInfo=F.eyes.map(([x,y,w,h,rx,ry,left,right,slope],i)=>{
    const side=2*i-1,far=Math.max(0,side*a)
    const reach=.41+.29*emotion('alert')+.2*emotion('sheepish')+.18*emotion('rally')
    const dx=clamp(1.10*f.gazeX-.1*a)*reach*rx*(1-.08*far)
    return {x,y,rx,ry,slope,open:clamp(f[i?'eyeL':'eyeR'],.034,1.22),
      closed:y+.4*ry,width:1-.061*far*far+.011*Math.max(0,-side*a),
      dx,dy:-clamp(f.gazeY-.06*b)*ry*.212}
  })
  const sockets=eyeInfo.map(o=>head(o.x,o.y))
  const tilt=.205*(emotion('concern')+emotion('sheepish'))-.178*(emotion('rally')+emotion('alert'))
  const joy=Math.max(f.smile,emotion('laugh'),emotion('wink'))
  function torso(x,y){
    const u=smooth(shoulder,hip,y),stop=smooth(hip+20,waist,y)
    const width=seated?175:147,rel=clamp((x-sternum)/width),depth=1-rel*rel
    const turn=mix(.17*q,.05*p,u)
    const dx=mix(sx,1.2*p,u)-width*rel*(1-Math.cos(turn))+depth*mix(3.75*q,1.08*p,u)
    const dy=mix(rise,-.85*t.support,u)+rel*1.85*q*(1-u)
    const chest=smooth(shoulder-22,shoulder+52,y)*smooth(waist+13,shoulder+89,y)*depth
    return [x+stop*(dx+.38*chest*mix(lag.upper,lag.lower,u)),
      y+stop*(dy+.46*chest*(mix(lag.up,lag.down,u)-1.75*f.breath))]
  }
  // Both contact points on the same rigid scythe must agree throughout a
  // turn. Each forearm eases out of the shoulder into this transform.
  const theta=(step?-.0035:.0045)*q+.0026*lag.arm+.0016*f.breath
  const wc=Math.cos(theta),ws=Math.sin(theta)
  const wx=px+sx*.92,wy=py+rise*.9
  const weapon=(x,y)=>seated?[x,y]:[wx+(x-px)*wc-(y-py)*ws,wy+(y-py)*wc+(x-px)*ws]
  const atKnee=(x,y)=>[x+.75*q+lag.cuff*.7,y+.11*rise+.48*lag.arm]
  function project(key,x,y){
   const l=layers[key],kind=l?.kind,side=key.endsWith('R')?1:-1
   if(kind==='leg'||key==='support'||key==='pouch')return [x,y]
   if(key==='weapon'||(!seated&&key===(step?'handR':'handL')))return weapon(x,y)
   if(key==='head'||key==='blush'){
     const nose=5.2*Math.exp(-(((x-F.mouth[0]+4)/14)**2+((y-cy-.33*(chin-cy))/13)**2))
     return head(x,y,5+nose)
   }
   if(key==='mouth'||key.startsWith('lip_'))return head(x,y,6)
   if(/^(eye|disk|lash|lid|brow|iris)/.test(key)){
     const o=eyeInfo[side>0?1:0]
     let u=x,v=y
     if(key.startsWith('disk')||key.startsWith('iris')){
       u+=o.dx;v+=o.dy+.71*o.dx*o.slope
     }else if(key.startsWith('brow')){
       v+=tilt*(x-o.x)*side-4.4*f.brow-1.1*f.smile-side*(1.9*emotion('confident')+1.6*emotion('alert'))
     }else if(key.startsWith('lid')){
       v+=joy*(.175*((x-o.x)/o.rx)**2-.71)*o.ry
     }else{
       const line=o.closed+(x-o.x)*o.slope
       v=line+(v-line)*o.open
     }
     return head(o.x+(u-o.x)*o.width,v)
   }
   if(key==='neck')return blend(head(x,y,2),torso(x,y),smooth(chin-8,shoulder,y))
   if(key.startsWith('ear')){
     const d=smooth(0,step?36:39,(x-l.pivot[0])*side)
     const flick=(side<0?f.ears:f.softEar)??0
     return head(x,y-d*(3.1*flick+.93*lag.curl),4.65)
   }
   if(key.startsWith('horn')){
     // Keep the horn shaft rigid by anchoring a rotation at its ferrule.
     const [u,v]=l.pivot,h=head(u,v,3.9)
     return [h[0]+(x-u)*co-(y-v)*si,h[1]+(x-u)*si+(y-v)*co]
   }
   if(key==='fringe')return head(x+smooth(top+17,cy,y)*1.48*lag.bang,y,6.1)
   if(kind==='hair'||key==='mane'){
     const end=smooth(top+26,chin,y)
     const sway=end*((kind==='hair'?1.65:2.37)*lag.curl+.52*wind*Math.sin(phase+side))
     return head(x+sway,y+.75*end*lag.wave,kind==='hair'?4.7:2.8)
   }
   if(key==='tail'){
     const [tx,ty]=l.pivot
     const d=smooth(0,seated?184:step?235:169,Math.hypot(x-tx,y-ty))
     const angle=d*(.031*wind*Math.sin(phase*.72)+.014*wind*Math.sin(phase*1.58)+.038*lag.tip+.018*f.sway)
     const ct=Math.cos(angle),st=Math.sin(angle)
     return [tx+(x-tx)*ct-(y-ty)*st,ty+(x-tx)*st+(y-ty)*ct]
   }
   if(key==='ribbon'||key==='strap'){
     const d=key==='ribbon'?smooth(100-oy,510-oy,y):smooth(491-oy,650-oy,y)
     return [x+d*(4.4*lag.strap+3.5*wind*Math.sin(phase-.009*y)),y+d*(1.43*lag.cloth+1.17*wind*Math.sin(.88*phase-.01*x))]
   }
   if(key==='weaponCloth'||key==='weaponTie'){
     const z=weapon(x,y),d=smooth(l.pivot[1]+51,l.y+l.h-20,y)
     z[0]+=d*(3.7*lag.cloth+2.75*wind*Math.sin(phase-.008*y))
     z[1]+=d*(1.25*lag.fold+.85*wind*Math.cos(phase-.009*x))
     return z
   }
   if(step&&(key==='tags'||key==='handL')){
     const z=atKnee(x,y)
     if(key==='tags'){
       const d=smooth(675-oy,816-oy,y)
       z[0]+=d*(6.7*lag.strap+3.25*wind*Math.sin(phase-.009*y))
       z[1]+=d*(.83*lag.cuff+.69*wind*Math.cos(phase))
     }
     return z
   }
   const z=torso(x,y)
   if(kind==='arm'||key.startsWith('band')){
     if(seated){
       // Elbows up, forearms behind his head. Follow the neck most closely
       // near the wrists, then return to the shoulder at the armpits.
       const grip=smooth(431-oy,244-oy,y)*smooth(266,84,Math.abs(x-cx))
       z[0]+=side*lag.arm*smooth(shoulder,cy,y)
       return blend(z,head(x,y,2),.76*grip)
     }
     if(step&&side<0)return blend(z,atKnee(x,y),smooth(385-oy,544-oy,y))
     if(step||side<0){
       const grip=step?smooth(807-ox,903-ox,x):smooth(436-ox,321-ox,x)
       return blend(z,weapon(x,y),grip)
     }
     const free=smooth(shoulder,812-oy,y)
     z[0]+=free*(1.5*q+2.86*lag.arm+1.17*lag.cuff)
     z[1]+=free*(1.5*q+.8*f.breath)
   }
   if(key==='tags'){
     const d=smooth(l.pivot[1],l.pivot[1]+35,y)
     z[0]+=d*(1.55*lag.strap+.53*wind*Math.sin(phase))
   }
   if(key.startsWith('cape')){
     const free=smooth(shoulder+40,hip+162,y)
     z[0]+=free*(4.9*lag.cloth+2.18*wind*Math.sin(phase-.008*y+side))
     z[1]+=free*(1.08*lag.fold+1.08*wind*Math.cos(phase-.011*x))
   }
   return z
  }
  return {project,eyeInfo,sockets,lag,q,a,b,roll,center:[hx,hy]}
 }
}
