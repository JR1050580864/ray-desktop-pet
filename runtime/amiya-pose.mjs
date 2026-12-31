// Skin-local coordinates and independent projections. L/R are screen sides.
const clamp=(v,a=-1,b=1)=>Math.max(a,Math.min(b,v))
const mix=(a,b,t)=>a+(b-a)*t
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)}
// Same spring integrator and grab semantics as the other P2L operator.
export function physics(){
 const state=new Map()
 let time
 return function solve(f,dt,thorax,pelvis){
  const {lift,neck}=f.turn
  const reset=time===undefined||f.time<time||f.time-time>.25||dt>.25
  time=f.time
  const count=Math.max(1,Math.ceil(Math.min(.1,dt)*240)),h=Math.min(.1,dt)/count
  function follow(key,input,w,damping){
   let p=state.get(key)
   if(reset||!p){p={x:input,v:0,input};state.set(key,p)}
   for(let k=1;k<=count;k++){
    const goal=mix(p.input,input,k/count)
    p.v+=(w*w*(goal-p.x)-2*damping*w*p.v)*h
    p.x+=p.v*h
   }
   p.input=input
   return p.x
  }
  const rib=.83*thorax-.04*f.roll
  const u=follow('upper',rib,25,.465),l=follow('lower',.44*rib+.56*u,15.5,.31)
  const vert=.7*lift+.18*f.breath-.22*f.pet-.15*f.dip
  const v=follow('rise',vert,23,.49),d=follow('drop',.52*vert+.48*v,17.7,.48)
  const flow=(name,x,w,z)=>clamp(follow(name,x,w,z)-x,-1.6,1.6)
  const base=flow('hem',pelvis,8.8,.64)
  return {upper:clamp(u-rib)*3.5,lower:clamp(l-rib)*6.1,up:(v-vert)*3,down:(d-vert)*4.2,
    base,tip:clamp(follow('tip',pelvis+base,7.6,.63)-pelvis,-1.7,1.7),
    wave:flow('wave',neck+.35*f.roll,9.2,.62),
    bang:flow('bang',neck+.5*f.roll,16,.53),curl:flow('curl',neck+.58*f.roll,12.7,.57),
    coat:flow('coat',pelvis,8.7,.62),cloth:flow('panel',.6*pelvis+.4*thorax,10.2,.6),
    strap:flow('strap',thorax,8.2,.54),pack:flow('pack',thorax,15.5,.72),
    arm:flow('arm',thorax,13,.87),cuff:flow('cuff',thorax,10.5,.82),
    fold:flow('fold',thorax*thorax,14,.91)}
 }
}
// A grab moves the window. Preserve the visible orientation from the frame
// before pointer-down, even while Behavior suppresses tracking and petting.
// The blink, breath, expression, locks and free fabric keep their own clocks.
export function grabPose(){
 let prior,held,elapsed=0
 return (f,dt)=>{
  if(!prior||f.time<prior.time||dt>.25||f.time-prior.time>.25){
   prior=f;held=null
  }
  if(f.grabbed){held=prior;elapsed=0}
  if(held){
   if(!f.grabbed)elapsed+=dt
   const pose=ease(0,.28,elapsed),eyes=ease(0,.14,elapsed)
   const out={...f,turn:{...f.turn}}
   for(const key of ['gazeX','gazeY'])out[key]=mix(held[key],f[key],eyes)
   for(const key of ['yaw','roll','sway'])out[key]=mix(held[key],f[key],pose)
   for(const key of ['neck','lookUp','lift','support','thorax','pelvis','leeward','pleat']){
    if(Number.isFinite(held.turn[key])&&Number.isFinite(f.turn[key]))
     out.turn[key]=mix(held.turn[key],f.turn[key],pose)
   }
   if(pose===1)held=null
   prior=out
  }else prior=f
  return prior
 }
}

export function makePose(rig){
 const {face:F,outfit:id}=rig
 const {cx,cy,r,top,chin,shoulder,waist,hip,foot}=F
 const B=id==='B',C=id==='C',seated=B||C,k=r/78
 const pivots=Object.fromEntries(rig.layers.map(l=>[l.id,l.pivot]))
 const solve=physics(),hold=grabPose()
 return (input,dt)=>{
  const f=hold(input,dt),t=f.turn
  const a=clamp(.78*t.neck+.22*f.yaw),b=clamp(t.lookUp+.054*f.hover-.09*f.pet)
  const q=clamp(.72*t.thorax+.28*t.leeward),p=clamp(.72*t.pelvis+.28*t.pleat)
  const lag=solve(f,dt,q,p),breath=f.breath,down=5*f.dip+2*f.pet,phase=f.time*1.63
  const sin=.244*a,cos=Math.sqrt(1-sin*sin),pitchCos=Math.sqrt(1-.018*b*b)
  // The smiling drawings tip to screen left. B bows towards the rabbit.
  // C already has a tilted eye line, so only add a small change in angle.
  const roll=-.022*a+.032*f.roll+.019*f.hover+.03*f.sway
    -(C?.032:.082)*f.idleSmile+(B?.101:.055)*f.down-.031*f.sky+.022*f.wonder
  const co=Math.cos(roll),si=Math.sin(roll)
  const rise=(-3*t.lift-2.3*breath+.7*down)*k
  const sx=q*(seated?4.2:7.4)*k
  const hx=cx+sx+(C?6.2:8)*k*a-k*(4.2*f.down+2.6*f.sky)
  const hy=cy+rise+(-4.3*b+.36*down+5.7*f.down-2*f.sky)*k
  const rot=(dx,dy)=>[hx+dx*co-dy*si,hy+dx*si+dy*co]
  const head=(x,y,z=0)=>rot((x-cx)*cos+sin*z*k,(y-cy)*pitchCos-b*z*.046*k)
  const eyeInfo=F.eyes.map(([x,y,w,h,rx,ry],i)=>{
    const dir=i*2-1,far=Math.max(0,dir*a),near=Math.max(0,-dir*a)
    const open=clamp(f[i?'eyeL':'eyeR']*(1+.052*Math.max(0,f.gazeY)-.048*Math.max(0,-f.gazeY)),.02,1.17)
    const dx=clamp(1.11*f.gazeX-.11*a)*(C?2.55:3.8*k)*(1-.12*far)
    return {x,y,open,rx,ry,closed:y+.4*ry,width:1-.075*far*far+.014*near,dx,dy:-clamp(f.gazeY-.05*b)*ry*.186}
  })
  const orbit=6
  const sockets=eyeInfo.map(o=>head(o.x,o.y,orbit))
  function body(x,y){
    const u=ease(shoulder,hip,y),base=ease(hip,seated?hip+140:foot-95,y)
    const center=C?mix(600,650,u):id==='A2'?mix(538,600,u):cx
    const rel=clamp(x-center,-150*k,150*k)
    const width=1-Math.cos(mix(.156*q,.064*p,u))
    const depth=1-clamp((x-center)/(172*k))**2
    const tx=mix(sx,1.6*k*p,u)-rel*width+depth*mix(4.8*k*q,1.1*k*p,u)
    const ty=mix(rise,-1.3*k*t.support,u)+rel*.014*q*(1-u)
    return [x+tx*(1-base),y+ty*(1-base)]
  }
  function project(key,x,y){
   const side=key.endsWith('L')?-1:key.endsWith('R')?1:0
   if(key==='seat')return [x,y]
   if(key==='head'||key==='blush'){
     const ridge=6*Math.exp(-(((x-F.mouth[0])/(14*k))**2+((y-cy-.305*(chin-cy))/(16*k))**2))
     return head(x,y,orbit+ridge)
   }
   if(key==='mouth'||key==='smile'||key==='wonder'||key==='quiet')return head(x,y,orbit+1.2)
   if(/^(eye|disk|lash|lid|brow)/.test(key)){
     const o=eyeInfo[side>0?1:0]
     let u=x,v=y
     if(key.startsWith('disk')){u+=o.dx;v+=o.dy}
     else if(key.startsWith('brow')){
       v+=k*(2.1*f.down-2.7*f.wonder-1.45*f.smile-1.1*f.sky)
       v+=.064*(x-o.x)*side*(f.smile-f.wonder)
     }else if(!key.startsWith('lid')){
       v=o.closed+(y-o.closed)*o.open
     }
     return head(o.x+(u-o.x)*o.width,v,orbit)
   }
   if(/^(ear|tassel)/.test(key)){
     const [px,py]=pivots[side<0?'earL':'earR']
     const flex=side<0?.67*f.ears+.33*f.earTip:f.softEar
     const angle=(C?.021:.063)*flex+.009*side*breath
     const ca=Math.cos(angle),sa=Math.sin(angle)
     let u=px+(x-px)*ca-(y-py)*sa,v=py+(x-px)*sa+(y-py)*ca
     if(key.startsWith('tassel')){
       const s=ease(pivots[key][1],pivots[key][1]+45,y)
       u+=s*(lag.strap*6+Math.sin(phase)*2)
     }
     const pt=head(u,v,-2)
     // The approved A1 and C sheets have just 12 and 10 pixels above the
     // taller ear. Let its free end bend slightly before reaching the edge.
     if((id==='A1'&&side<0)||(C&&side>0)){
       const tx=(C?714:378)-px,ty=(C?10:12)-py
       const edge=head(px+tx*ca-ty*sa,py+tx*sa+ty*ca,-2)[1]
       pt[1]+=Math.max(0,5-edge)*(1-ease(py+ty,py,y))
     }
     return pt
   }
   if(/^(hood|mane|side|fringe|crown|tuft|cord|lock)/.test(key)){
     const lock=key.startsWith('lock'),bang=key==='fringe',flank=key.startsWith('side')
     const root=ease(top,cy+(lock?90:26),y)
     const wave=bang?lag.bang*2.35:flank?lag.curl*2.9:lock?lag.wave*6+Math.sin(phase)*1.7:key==='cord'?lag.strap*4:0
     const pos=head(x+root*wave*k,y, bang?9:flank?6:lock?4:0)
     const w=lock?ease(cy,shoulder+108,y)*.65:ease(chin-8,shoulder+22,y)
     if(!w)return pos
     const back=body(x,y)
     return [mix(pos[0],back[0],w),mix(pos[1],back[1],w)]
   }
   if(key==='neck'){
     const v=ease(chin-5,shoulder,y),pt=head(x,y,-3),z=body(x,y)
     return [mix(pt[0],z[0],v),mix(pt[1],z[1],v)]
   }
   if(key.startsWith('stream')){
     const z=body(x,y)
     const spread=C?ease(701,1190,x):id==='A2'?ease(430,202,x):ease(shoulder,waist+210,y)
     const v=ease(.08,.96,spread)
     const swing=lag.wave*6+lag.tip*5+3.7*Math.sin(phase-3.6*spread)
     const s=ease(chin-5,shoulder+40,y)
     const h=head(x,y)
     return [mix(h[0],z[0],s)+s*v*swing*k,mix(h[1],z[1],s)+v*k*(C?7:2)*Math.sin(phase-4*spread)]
   }
   // The glove and moon share one rigid transformation. The seated weight,
   // cushion and scabbard stay anchored, and the knee does not slide.
   if(C&&(key==='moon'||key==='handL'||key==='armL')){
     const origin=body(502,347),angle=.013*q+.014*breath-.014*t.lift+.019*lag.arm
     const u=x-502,v=y-347
     return [origin[0]+u*Math.cos(angle)-v*Math.sin(angle),origin[1]+u*Math.sin(angle)+v*Math.cos(angle)]
   }
   if(C&&(key==='sword'||key==='badge'||key==='belt')){
     const [ax,ay]=body(505,591),angle=.005*lag.strap
     return [x+ax-505-(y-591)*angle,y+ay-591+(x-505)*angle]
   }
   const z=body(x,y)
   let dx=0,dy=0
   if(/^(arm|hand)/.test(key)&&!B){
     const len=id==='A2'&&side<0?ease(425,311,x):ease(shoulder,shoulder+(C?160:360),y)
     dx=k*len*(lag.arm*4.2+lag.cuff*2.1-2.6*q)
     dy=len*k*(side*q*4.3+1.3*breath)
   }
   if(/^(body|collar|panel|bow|charm|rabbit|arm|hand)/.test(key)){
     const chest=ease(shoulder-22,shoulder+65,y)*ease(waist+16,shoulder+90,y)*ease(171*k,78*k,Math.abs(x-cx))
     const d=ease(shoulder+30,waist,y)
     dx+=chest*mix(lag.upper,lag.lower,d)*.64
     dy+=chest*(mix(lag.up,lag.down,d)*.68-.9*k*breath)
   }
   if(/^(panel|ribbon|pendant|skirt)/.test(key)){
     const edge=key.startsWith('ribbon')||key==='pendant'
     const w=C&&edge?ease(70,430,Math.abs(x-cx)):ease(pivots[key][1],Math.min(foot,pivots[key][1]+350),y)
     const gain=(edge?1:.65)*(B?.54:1)*k*w
     dx+=gain*(4*lag.cloth+4*lag.strap+2.1*Math.sin(phase-.009*y))
     dy+=gain*(1.6*lag.fold+1.4*Math.cos(phase-.009*y))
   }
   return [z[0]+dx,z[1]+dy]
  }
  return {project,eyeInfo,sockets,lag,q,a,b,roll,center:[hx,hy]}
 }
}
