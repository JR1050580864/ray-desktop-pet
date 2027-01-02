// Model-space pivots are registered on the approved outfit plates.
// Screen L is the hidden right eye. Exposed eye, mask and lips share one axis.
import {physics,grabPose} from './amiya-pose.mjs'
const clamp=(x,a=-1,b=1)=>Math.min(b,Math.max(a,x))
const mix=(a,b,t)=>a+(b-a)*t
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)}
const blend=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]
export function expressionPose(rig,f,e){
 const pose=rig.poses[e.name],weight=pose?e.amount:0
 const [gx,gy,pitch,roll,brow,l,r,curve]=pose??[0,0,0,0,0,1,1,0]
 const reaction=key=>key===e.name?weight:0
 return {...f,turn:{...f.turn,lookUp:mix(f.turn.lookUp,pitch/10,weight),neck:mix(f.turn.neck,.34*gx,weight)},
   yaw:mix(f.yaw,.37*gx,weight),roll:mix(f.roll,roll*.28,weight),gazeX:mix(f.gazeX,gx,weight),gazeY:mix(f.gazeY,gy,weight),
   eyeL:f.eyeL*mix(1,l,weight),eyeR:f.eyeR*mix(1,r,weight),brow:brow*weight,curve:mix(f.smile,curve,weight),
   weight,reaction,blush:Math.max(f.blush,.79*reaction('shy_smile'),reaction('blushing_laugh'),.2*reaction('taunt'))}
}
export function makePose(rig){
 const {face:F,outfit:id,origin:[ox,oy]}=rig
 const {cx,cy,top,chin,shoulder,waist,hip}=F,air=id==='A2',street=id==='B1'
 const star=(air?442:street?246:326)-ox,hold=grabPose(),solve=physics()
 const parts=Object.fromEntries(rig.layers.map(l=>[l.id,l]))
 return (input,dt)=>{
   const f=hold(input,dt),t=f.turn,E=f.reaction
   const a=clamp(.78*t.neck+.22*f.yaw),b=clamp(t.lookUp+.06*f.hover-.095*f.pet)
   const q=clamp(.72*t.thorax+.28*t.leeward),p=clamp(.72*t.pelvis+.28*t.pleat)
   const lag=solve(f,dt,q,p),phase=f.time*1.58,wind=ease(0,.65,f.time)
   const float=air?2.25*wind*Math.sin(phase*.89)+1.8*f.breath:0
   const sx=(air?2.5:street?2.75:3.55)*q,rise=-1.56*t.lift-1.6*f.breath+1.82*f.dip+.58*f.pet+float
   const hx=cx+sx+(street?3.6:4.3)*a+f.sway*.94
   const hy=cy+rise-(street?2.21:3.28)*b+1.37*f.dip+.68*E('look_at_sword')-.89*E('battle_cry')
   const roll=-.021*a+.051*f.roll+.018*f.hover+.036*f.sway+.024*E('shy_smile')-.023*E('shout')
   const co=Math.cos(roll),si=Math.sin(roll),sn=.27*a,cs=Math.sqrt(1-sn*sn),ps=Math.sqrt(1-.016*b*b)
   function head(x,y,z=4.1){
     const u=(x-cx)*cs+sn*z,v=(y-cy)*ps-.059*b*z
     return [hx+co*u-si*v,hy+si*u+co*v]
   }
   const eyeInfo=F.eyes.map(([x,y,w,h,rx,ry,left,right,slope],i)=>{
     const side=2*i-1,far=Math.max(0,a*side)
     return {x,y,rx,ry,slope,open:clamp(f[i?'eyeL':'eyeR'],.045,1.22),
       width:1-.059*far*far+.012*Math.max(0,-side*a),closed:y+.41*ry,
       dx:clamp(f.gazeX*1.16-.16*a)*rx*(.48+.09*E('annoyed'))*(1-.088*far),
       dy:-clamp(f.gazeY-.085*b)*ry*(.27+.15*E('look_at_sword'))}
   })
   const sockets=eyeInfo.map(o=>head(o.x,o.y))
   function face(key,x,y,i){
     const o=eyeInfo[i],side=2*i-1
     if(key.startsWith('disk')||key.startsWith('iris')){
       x+=o.dx;y+=o.dy+.85*o.dx*o.slope
     }else if(key.startsWith('brow')){
       const tilt=-.18*(E('resolve')+E('battle_cry')+E('annoyed'))+.13*(E('alert')+E('listen'))
       y+=tilt*(x-o.x)*side-2.8*f.brow-.65*f.smile
     }else if(key.startsWith('lid')){
       y+=(1-Math.max(f.smile,E('blushing_laugh'),E('relief')))*(.22*o.ry-.02*(x-o.x)**2)
     }else{
       const line=o.closed+(x-o.x)*o.slope
       y=line+o.open*(y-line)
     }
     return head(o.x+(x-o.x)*o.width,y)
   }
   function torso(x,y){
     const rel=clamp((x-star)/(air?118:97)),depth=1-rel*rel
     const u=ease(shoulder-5,hip,y),base=ease(hip+34,waist,y)
     const angle=mix(.183*q,.046*p,u)
     const dx=mix(sx,1.39*p,u)-rel*91*(1-Math.cos(angle))+depth*mix(2.4*q,1.09*p,u)
     const dy=mix(rise,-.81*t.support+float,u)+1.2*rel*q*(1-u)
     const chest=ease(shoulder-17,shoulder+43,y)*ease(waist+10,shoulder+55,y)*depth
     return [x+base*(dx+.28*chest*mix(lag.upper,lag.lower,u)),y+base*(dy+.32*chest*(mix(lag.up,lag.down,u)-1.1*f.breath))+(1-base)*float]
   }
   // One rigid transform for both gloves and blade in A2. In A1 the blade
   // rests on the ground so only the loose wrappings are allowed to travel.
   const angle=air?.0062*q+.0032*lag.arm+.0017*f.breath:0
   const c=Math.cos(angle),s=Math.sin(angle),gx=407-ox,gy=414-oy
   function steel(x,y){
     if(!air)return [x,y]
     return [gx+(x-gx)*c-(y-gy)*s+1.55*q,gy+(x-gx)*s+(y-gy)*c+float-1.22*f.breath]
   }
   function project(key,x,y){
     const X=x+ox,Y=y+oy,side=key.endsWith('R')?1:-1
     if(key==='head'||key==='blush')return head(x,y,4.1+2.5*Math.exp(-(((x-F.mouth[0])/9)**2+((y-cy-.4*(chin-cy))/10)**2)))
     if(key==='mouth'||key.startsWith('lip_'))return head(x,y,4.78)
     if(/^(eye|disk|iris|lid|brow|lash)/.test(key))return face(key,x,y,side>0?1:0)
     if(key==='mask'||street&&key==='handL')return head(x,y)
     if(key==='neck')return blend(head(x,y),torso(x,y),ease(chin-3,shoulder-7,y))
     if(key==='earL'||key==='earR'){
       const d=ease(0,23,(x-parts[key].pivot[0])*side)
       return head(x,y-d*(.56*lag.curl+1.92*(side<0?f.ears:f.softEar)))
     }
     if(key==='hornL'||key==='hornR'){
       const z=head(x,y,3.22)
       if(id==='A1'&&key==='hornL')return blend(z,[x,y],ease(268,216,X))
       return z
     }
     if(key==='mane'||key==='fringe'||key==='sideL'||key==='sideR'){
       const d=ease(top+26,chin,y)
       return head(x+d*(key==='fringe'?.77*lag.bang:1.07*lag.curl),y,4.32)
     }
     if(key==='weapon'||!street&&(key==='handL'||air&&key==='handR'))return steel(x,y)
     if(key==='bootL'||key==='bootR'||key==='legL'||key==='legR')return air?[x+1.02*q,y+float]:[x,y]
     const z=torso(x,y)
     if(air){
       // The upper edge of the cloak is pinned beneath the ties. Match
       // the projected roots through the shoulder before fading to cloth.
       if(key==='body'&&X>382&&X<533&&Y<191){
         const pin=ease(382,418,X)*ease(533,477,X)*ease(168,114,Y-.47*(X-443))
         const root=blend(head(x,y,3.3),[x,y+float],ease(469,579,X))
         return blend(z,root,pin)
       }
       if(key==='ribbonHigh'||key==='ribbonLow'){
         // Both ties pass behind the horn. At their two crossings use the
         // same local motion, then recover independent waves at their tips.
         const d=ease(478,884,X)
         const crossing=ease(11,46,Math.abs(X-540))*ease(14,49,Math.abs(X-692))
         const drift=key==='ribbonHigh'?0:1.1*crossing
         const u=blend(head(x,y,3.3),[x,y+float],ease(469,579,X))
         u[0]+=d*(4.92*lag.strap+3.22*wind*Math.sin(phase-.011*X+drift))
         u[1]+=d*(7.21*lag.wave+5.8*wind*Math.cos(phase-.013*X+drift))
         return u
       }
       if(key.startsWith('arm')||key.startsWith('sleeve'))return blend(z,steel(x,y),ease(208,385,Y))
       if(key==='tie')return blend(z,steel(x,y),ease(208,385,Y))
       if(key==='tail'){
         const u=steel(x,y),d=ease(432,530,Y)
         return [u[0]+d*(2.1*lag.cloth+1.34*wind*Math.sin(phase)),u[1]]
       }
       if(key==='coat'||key==='lining'){
         const d=ease(524,817,X),v=key==='lining'?.95:1.15
         z[0]+=d*(4.2*lag.coat+2.18*wind*Math.cos(phase-.01*X))
         z[1]+=d*v*(3.9*lag.cloth+3.8*wind*Math.sin(phase-.016*X))
       }
     }else if(street){
       if(key==='cuffL')return head(x,y)
       if(key==='sleeveL'||key==='armL')return blend(z,head(x,y),ease(281,194,Y)*ease(101,199,X))
       if(['sleeveR','cuffR','handR'].includes(key)){
         const d=ease(314,545,Y)
         z[0]+=d*(1.62*lag.cuff+.96*wind*Math.sin(phase))
         z[1]+=d*(.83*lag.arm+.41*wind*Math.cos(phase))
       }
       if(key==='strap'){
         const d=ease(455,545,Y)
         z[0]+=d*(3.08*lag.strap+1.22*wind*Math.sin(phase*1.07))
       }
     }else{
       if(key==='armL')return blend(z,[x,y],ease(359,317,Y)*ease(257,216,X))
       if(['wrap','binding','sash','ribbon'].includes(key)){
         // The crossed blue strips at the elbow follow the shoulder,
         // while the lower end emerges from behind a wrap on the blade.
         if(key==='ribbon'&&Y<575)return blend(z,[x,y],ease(407,485,Y))
         if(key==='wrap'||key==='ribbon'){
           const anchored=ease(177,106,X)*ease(525,697,Y)
           const bend=ease(708,896,Y)
           const dx=(1.72*lag.strap+1.32*wind*Math.sin(phase-.009*Y))*anchored
           return [x+dx+bend*(2.54*lag.strap+1.84*wind*Math.sin(phase-.008*Y)),y+.32*dx+.63*bend*lag.cloth]
         }
         const d=key==='binding'?ease(303,421,Y):ease(533,812,Y)
         const wave=.93
         return [x+d*wave*(3.8*lag.strap+2.44*wind*Math.sin(phase-.008*Y+wave)),y+d*(1.06*lag.cloth+.7*wind*Math.cos(phase))]
       }
       if(key.startsWith('coat')){
         const d=ease(520,889,Y)
         z[0]+=d*(2.41*lag.coat+1.39*wind*Math.sin(phase-.007*Y+.003*X))
         z[1]+=d*(.83*lag.fold+.56*wind*Math.sin(phase-.009*X))
       }
       if(key==='armR'||key==='sleeveR'||key==='handR')z[0]+=ease(363,566,Y)*(1.57*lag.arm+.8*q)
     }
     if(key==='bag')z[0]+=ease(parts[key].pivot[1],parts[key].pivot[1]+78,y)*1.06*lag.pack
     return z
   }
   return {project,eyeInfo,sockets,lag,q,a,b,roll,center:[hx,hy]}
 }
}
