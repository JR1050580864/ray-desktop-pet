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
 return {...f,turn:{...f.turn,lookUp:mix(f.turn.lookUp,pitch/10,weight),
    neck:mix(f.turn.neck,.48*gx,weight)},
   yaw:mix(f.yaw,.51*gx,weight),roll:mix(f.roll,.21*roll,weight),
   gazeX:mix(f.gazeX,gx,weight),gazeY:mix(f.gazeY,gy,weight),
   eyeL:f.eyeL*mix(1,l,weight),eyeR:f.eyeR*mix(1,r,weight),
   brow:brow*weight,curve:mix(f.smile,curve,weight),reaction,weight,
   blush:Math.max(f.blush,.32*reaction('relief'),.36*reaction('relieved'),.23*reaction('brace'))}
}
export function makePose(rig){
 const {face:F,outfit,origin:[ox,oy]}=rig
 const {cx,cy,chin,shoulder,waist,hip,top}=F,air=outfit==='A2'
 const layers=Object.fromEntries(rig.layers.map(l=>[l.id,l]))
 const solve=physics(),hold=grabPose()
 const waistX=(air?323:268)-ox
 return (input,dt)=>{
  const f=hold(input,dt),t=f.turn,E=f.reaction
  const a=clamp(.8*t.neck+.2*f.yaw),b=clamp(t.lookUp+.06*f.hover-.08*f.pet)
  const q=clamp(.73*t.thorax+.27*t.leeward),p=clamp(.71*t.pelvis+.29*t.pleat)
  const lag=solve(f,dt,q,p),phase=f.time*1.72,wind=smooth(0,.56,f.time)
  const roll=-.005*a+.053*f.roll+.020*f.hover+.032*f.sway+.022*E('brace')-.028*E('listen')
  const sn=(air?.242:.312)*a,cs=Math.sqrt(1-sn*sn),ps=Math.sqrt(1-.018*b*b)
  const co=Math.cos(roll),si=Math.sin(roll)
  // In flight both boots remain free. The standing pose keeps the lead boot planted.
  const fly=air?wind*2.9*Math.sin(.8*phase):0
  const sx=q*(air?3.6:4.3)
  const rise=-(air?1.8:2.2)*t.lift-1.75*f.breath+2.4*f.dip+f.pet+fly
  const hx=cx+sx+(air?3.85:4.75)*a+f.sway*1.36
  const hy=cy+rise-3.1*b+1.83*f.dip+1.54*E('downcast')-1.7*E('surprise')
  const head=(x,y,z=4.3)=>{
   // Project the convex cheek under all of its attachments. The fringe
   // turns with the brow, while ear roots and long locks trail behind.
   const depth=(air?7.6:12.7)*Math.max(0,1-((x-cx)/(air?75:70))**2)
      *smooth(top+16,cy-29,y)*smooth(chin+41,chin-4,y)
   const u=(x-cx)*cs+sn*(z+depth),v=(y-cy)*ps-.066*b*z
   return [hx+u*co-v*si,hy+u*si+v*co]
  }
  const eyeInfo=F.eyes.map(([x,y,w,h,rx,ry,left,right,slope],i)=>{
   const side=2*i-1,far=Math.max(0,side*a)
   const reach=.386+.24*E('listen')+.15*E('focus')+.11*E('alarmed')
   const dx=clamp(1.12*f.gazeX-.12*a)*reach*rx*(1-.07*far)
   return {x,y,rx,ry,slope,open:clamp(f[i?'eyeL':'eyeR'],.036,1.26),
     closed:y+.39*ry,width:1-.055*far*far+.012*Math.max(0,-side*a),
     dx,dy:-clamp(f.gazeY-.063*b)*ry*(.26+.17*E('downcast'))}
  })
  const sockets=eyeInfo.map(o=>head(o.x,o.y))
  function features(key,x,y,i){
   const o=eyeInfo[i],side=2*i-1
   let u=x,v=y
   if(key.startsWith('disk')||key.startsWith('iris')){
    u+=o.dx;v+=o.dy+.54*o.dx*o.slope
   }else if(key.startsWith('brow')){
    const tilt=.36*E('downcast')+.13*E('surprise')-.13*E('shout')-.13*E('taunt')
    v+=tilt*(x-o.x)*side-3.4*f.brow-f.smile-side*1.48*E('listen')+1.2*E('brace')
   }else if(key.startsWith('lid')){
    v+=E('brace')*(1.2+.1*side*(x-o.x))
    const d=clamp((x-o.x)/(1.84*o.rx))
    v+=.25*o.ry*(1-d*d)*(1-Math.max(f.smile,E('relieved'),E('relief')))
   }else{
    const line=o.closed+(x-o.x)*o.slope
    v=line+(v-line)*o.open
   }
   return head(o.x+(u-o.x)*o.width,v)
  }
  function torso(x,y){
    const u=smooth(shoulder-12,hip,y),stop=smooth(hip+26,waist-9,y)
    const mid=waistX+(air?66:0)*(1-u)
    const width=air?110:99,rel=clamp((x-mid)/width),depth=1-rel*rel
    const turn=mix(.18*q,.065*p,u)
    const dx=mix(sx,1.4*p,u)-width*rel*(1-Math.cos(turn))+depth*mix(3.12*q,1.13*p,u)
    const dy=mix(rise,-.77*t.support+fly,u)+rel*1.62*q*(1-u)
    const chest=smooth(shoulder-10,shoulder+32,y)*smooth(waist+10,waist-32,y)*depth
    return [x+stop*(dx+.31*chest*mix(lag.upper,lag.lower,u)),
      y+stop*(dy+.38*chest*(mix(lag.up,lag.down,u)-1.5*f.breath))+(1-stop)*fly]
  }
  // The wrist, gripping fingers and both prongs share one transform. The
  // soft sleeve catches up to it before the cuff, independent of blade length.
  const hands={}
  for(const k of ['L','R']){
   const sign=k==='L'?-1:1, pivot=layers['hand'+k].pivot
   const offset=[pivot[0]+sx*(air?1:.42)+1.28*lag.arm,
      pivot[1]+rise*(air?.84:.40)+fly*(air?.16:0)+sign*(1.23*q+.84*lag.cuff)]
   const theta=.008*q+.0034*lag.cuff+sign*.003*f.breath
   hands[k]=(x,y)=>hinge(x,y,pivot,offset,theta)
  }
  // A flyaway may cross two PSD cuts. Use one continuous phase field on
  // both sides of each cut, with phase changing from the roots to the tips.
  function backHair(x,y){
    const u=x+ox,v=y+oy,length=Math.hypot(x-cx,y-cy)
    const side=clamp((x-cx)/(air?182:137))
    const d=smooth(air?107:74,air?296:243,length)
    const free=smooth(air?119:88,air?448:598,length)
    const z=blend(head(x,y,4.3),[x+sx*.48,y+rise*.53+fly*.47],d)
    const ripple=wind*Math.sin(phase*.86-.01*length+.37*side)
    const wave=mix(lag.curl,lag.wave,free)
    z[0]+=free*(4.6*wave+3.8*ripple+1.3*lag.tip)
    z[1]+=free*(1.64*lag.cloth+2.45*wind*Math.cos(phase-.009*length+side))
    if(air){
      const edge=smooth(-54,-1,v-.82*u-129)*smooth(397,293,u)*smooth(468,381,v)
      const joined=blend(z,project('sleeveL',x,y),edge)
      const shoulder=smooth(455,493,u)*smooth(397,466,v)
      return blend(joined,project('armR',x,y),shoulder)
    }
    // Long strands slide behind the shin. Decrease the free swing next
    // to the boot, then release it along the outward curl, away from skin.
    const seam=v-148-.54*Math.abs(u-266)
    // Follow the jaw until the first collar contact. Starting the shoulder
    // blend above the jaw exhausted the five-pixel overlap on fast turns.
    const upper=smooth(-47,18,seam)*smooth(165,189,v)*smooth(358,282,v)
    const shoulder=blend(z,torso(x,y),upper)
    const shin=smooth(433,574,v)*smooth(156,211,u)*smooth(412,331,u)
    const base=blend(shoulder,[x,y],.96*shin)
    const arm=side<0?'L':'R',mid=side<0?132:400
    const atArm=smooth(208,392,v)*smooth(side<0?760:650,side<0?659:515,v)*smooth(86,30,Math.abs(u-mid))
    const nearTail=smooth(306,355,u)*smooth(480,442,u)*smooth(601,654,v)*smooth(792,748,v)
    return blend(blend(base,project('sleeve'+arm,x,y),atArm*.94),project('tail',x,y),nearTail*.91)
  }
  function project(key,x,y){
   const l=layers[key],side=key.endsWith('R')?1:-1,k=side>0?'R':'L'
   if(key==='head'||key==='blush'){
     const nose=3.8*Math.exp(-(((x-F.mouth[0])/12)**2+((y-cy-.32*(chin-cy))/11)**2))
     return head(x,y,4.3+nose)
   }
   if(key==='mouth'||key.startsWith('lip_'))return head(x,y,5.3)
   if(/^(eye|disk|lash|lid|brow|iris)/.test(key))return features(key,x,y,side>0?1:0)
   if(key==='neck'||key==='collar')return blend(head(x,y),torso(x,y),smooth(chin-7,chin+25,y))
   if(key==='earL'||key==='earR'){
    const d=smooth(0,air?43:38,l.pivot[1]-y)
    const twitch=side<0?f.ears:f.softEar
    return head(x+side*d*(1.6*twitch+.45*lag.curl),y-d*(2.65*twitch+.93*lag.curl))
   }
   if(key==='fringe'||key==='lockL'||key==='lockR'||key==='mane'){
    const d=smooth(top+26,chin+3,y)
    const face=head(x+d*(key==='fringe'?.74:1.04)*lag.bang,y,4.5)
    if(key==='fringe')return face
    return blend(face,backHair(x,y),smooth(air?67:66,air?113:116,Math.hypot(x-cx,y-cy)))
   }
   if(key==='rearL'||key==='rearR'||key==='curl')return backHair(x,y)
   if(key.startsWith('blade')||key.startsWith('hand'))return hands[k](x,y)
   if(key==='tail'){
    const u=smooth(air?451:339,air?498:435,x+ox)
    const root=air?project('legR',x,y):[x,y]
    return [root[0]+u*(2.6*lag.wave+2.3*wind*Math.cos(phase)),root[1]+u*(5*wind*Math.sin(phase*1.12)+1.7*lag.strap)]
   }
   if(l.kind==='leg'){
    if(!air)return [x,y]
    const r=smooth(hip+45,F.foot,y)
    return [x+r*(1.27*q+side*1.23*wind*Math.sin(phase)),y+fly+.76*r*lag.fold]
   }
   const z=torso(x,y)
   if(key.startsWith('arm')||key.startsWith('sleeve')){
    const w=air?(side<0?smooth(330,170,x+ox):smooth(512,648,y+oy)):smooth(259,473,y+oy)
    z[0]+=w*(1-w)*lag.arm*2.3
    return blend(z,hands[k](x,y),w)
   }
   if(key.startsWith('coat')){
    const v=smooth(l.pivot[1],l.y+l.h-10,y)
    z[0]+=v*(.88*lag.cloth+.76*wind*Math.sin(phase+side))
    z[1]+=v*.86*lag.fold
   }
   if(key==='pack')z[0]+=1.34*lag.pack*smooth(l.pivot[1],l.y+l.h-8,y)
   return z
  }
  return {project,eyeInfo,sockets,lag,q,a,b,roll,center:[hx,hy]}
 }
}
