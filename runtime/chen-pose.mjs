// Source coordinates, screen sides. All turns use the same skull and neck.
// Tail vertices have a continuous bone coordinate along the curved rest pose.
const clamp=(v,a=-1,b=1)=>Math.max(a,Math.min(b,v))
const mix=(a,b,t)=>a+(b-a)*t
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)}
const center=[[385,728],[354,755],[309,772],[266,765],[225,747],[200,719],[195,684],[204,656],[233,626],[255,599],[258,574],[246,552],[220,539],[189,537],[148,554],[109,598]]
export function tailCoord(x,y){
 let best=Infinity,t=0
 for(let i=1;i<center.length;i++){
  const [px,py]=center[i-1],u=center[i][0]-px,v=center[i][1]-py
  const s=clamp(((x-px)*u+(y-py)*v)/(u*u+v*v),0,1)
  const d=(px+u*s-x)**2+(py+v*s-y)**2
  if(d<best){best=d;t=i-1+s}
 }
 return t
}
function tailPose(a,b,phase,lag,f){
 const D=[[0,0]],m=[]
 for(let i=0;i<center.length;i++){
  const s=i/(center.length-1)
  const angle=ease(.092,.46,s)*(.066*a+.024*b+.118*mix(lag.base,lag.tip,s)+
   .078*Math.sin(phase-3.8*s)+.033*Math.sin(phase*1.84-6*s)+
   s*(.12*f.pet+.083*f.hover+.085*Math.sin(f.time*7.7-5*s)*f.pet))
  const c=Math.cos(angle),k=Math.sin(angle)
  m.push([c-1,k])
  if(i+1<center.length){
   const dx=center[i+1][0]-center[i][0],dy=center[i+1][1]-center[i][1]
   D.push([D[i][0]+(c-1)*dx-k*dy,D[i][1]+k*dx+(c-1)*dy])
  }
 }
 function offset(i,x,y){
  const u=x-center[i][0],v=y-center[i][1],r=m[i]
  return [D[i][0]+r[0]*u-r[1]*v,D[i][1]+r[0]*v+r[1]*u]
 }
 return (x,y,t)=>{
  const i=Math.min(center.length-2,Math.floor(t)),z=ease(0,1,t-i)
  const [u,v]=offset(i,x,y),[j,k]=offset(i+1,x,y)
  return [mix(u,j,z),mix(v,k,z)]
 }
}
function physics(){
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
  const base=flow('tail',pelvis,8.8,.64)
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
// The blink, breath, expression, tail and free fabric keep their own clocks.
function grabPose(){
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
export function makePose(){
 const solve=physics(),hold=grabPose()
 return (input,dt)=>{
  const f=hold(input,dt)
  const t=f.turn,time=f.time
  // The eyes lead. Keep skull rotation on one clock: subtracting the slower
  // roll spring from neck yaw used to reverse the tilt before the face.
  const a=clamp(.76*t.neck+.24*f.yaw),b=clamp(t.lookUp+.095*f.hover-.12*f.pet)
  // Mix parallel follow-through from Behavior, rather than chaining springs
  // from the face to the waist. Fast changes reach the eyes, skull, shoulders
  // and belt in sequence. All channels agree at a sustained turn.
  const q=clamp(mix(t.thorax,t.leeward??t.thorax,.27))
  const p=clamp(mix(t.pelvis,t.pleat??t.pelvis,.33))
  const lag=solve(f,dt,q,p)
  const breath=f.breath,wind=Math.sin(1.65*time),down=4.5*f.dip+3*f.pet
  // Rotate around the spine. Translation belongs to the support points only.
  const hipX=.68*p,hipY=-1.85*t.support+.29*down,topX=1.35*q
  const topY=-2.8*t.lift-1.55*breath+.65*down
  const roll=-.007*a+.014*f.hover+.006*f.pet+.012*f.sway
  const C=Math.cos(roll),S=Math.sin(roll)
  // A single skull transform carries crown, horn roots, face and eye sockets.
  // Depth below is relief relative to that surface, not a second head turn.
  const hx=517+topX+8.2*a,hy=215+topY-3.1*b+.35*down
  const yawSin=.228*a,yawCos=Math.sqrt(1-yawSin*yawSin)
  const pitchSin=.137*b,pitchCos=Math.sqrt(1-pitchSin*pitchSin)
  const rot=(dx,dy)=>[hx+dx*C-dy*S,hy+dy*C+dx*S]
  const orbitDepth=6
  const faceY=(v,depth)=>(v-215)*pitchCos-1.62*b-.35*(depth-orbitDepth)*pitchSin
  const face=(u,v,depth=orbitDepth)=>rot((u-517)*yawCos+yawSin*depth,faceY(v,depth))
  const trail=tailPose(p,t.lift,1.87*time,lag,f)
  // Limit clavicle rotation to 10 degrees. The belt and pelvis counter
  // less than the rib cage. Use a separate radius for the curved jacket.
  const shoulderAngle=q*Math.PI/18,hipAngle=p*Math.PI/42
  const shoulderDepth=Math.sin(shoulderAngle),hipDepth=Math.sin(hipAngle)
  const shoulderLoss=1-Math.cos(shoulderAngle),hipLoss=1-Math.cos(hipAngle)
  const eyeInfo=['L','R'].map((side,i)=>{
   const dir=i*2-1,far=Math.max(0,dir*a),near=Math.max(0,-dir*a)
   const cx=i?547:486,cy=i?214.5:215.6,closed=i?218.6:219.5
   const width=1-.083*far*far+.012*near
   // Keep the pupil visible under the sloping upper lash in an upward
   // glance. Lift the upper lid with the gaze, still closing fully on blinks.
   const up=Math.max(0,f.gazeY),inward=clamp(-dir*f.gazeX,0,1)
   const open=clamp(f[i?'eyeL':'eyeR']*(1-.065*Math.max(0,-f.gazeY)+up*(.074+.065*inward)),.008,1.15)
   // The drawn left eye has less visible iris travel at the outer corner.
   const dx=clamp(1.16*f.gazeX-.18*a)*(4.15-far*(i?.72:.12))
   const dy=-clamp(1.09*f.gazeY-.09*b)*(2.1-up*(.64+.55*inward))
   return {cx,cy,closed,open,width,dx,dy}
  })
  function project(id,x,y,arc){
   if(id==='tail'){
    const [dx,dy]=trail(x,y,arc??tailCoord(x,y))
    const root=project('rearL',x,y),w=ease(235,339,x)*ease(645,720,y)
    return [mix(x+hipX+dx,root[0],w),mix(y+hipY+dy,root[1],w)]
   }
   if(id==='neck'){
    const u=ease(293,241,y)
    const A=project('trunk',x,y)
    return [mix(A[0],x+topX+6.1*a,u),A[1]+u*(hy-215-topY-1.1*b)]
   }
   if(id==='head'||id==='blush'||id==='mouth'||id==='smile'){
    const dx=x-517,dy=y-237
    const ridge=id==='head'?8*Math.exp(-dx*dx/187-dy*dy/168):0
    // The nose and mouth advance relative to the eye line, while the
    // cheeks roll away towards the ears. Keep the jaw over the neck.
    const jaw=ease(247,278,y),temple=ease(19,63,Math.abs(dx))
    const depth=12+ridge-6*jaw-11*temple*(1-.55*jaw)
    return face(x,y,depth)
   }
   if(/^(eye|disk|lash|brow|lid|iris)/.test(id)){
    const o=eyeInfo[id.endsWith('L')?0:1]
    if(id.startsWith('brow'))y+=-1.92*f.wide-1.28*f.hover+1.05*f.pet-.54*b
    else if(id.startsWith('disk')||id.startsWith('iris')){x+=o.dx;y+=o.dy}
    else if(!id.startsWith('lid'))y=o.closed+(y-o.closed)*o.open
    return rot((o.cx-517)*yawCos+orbitDepth*yawSin+(x-o.cx)*o.width,faceY(y,orbitDepth))
   }
   if(/^(horn|mane|side|fringe|stream)/.test(id)){
    const hair=id==='stream',bang=id==='fringe',side=id==='sideL'||id==='sideR'
    const u=x-517,v=y-215,sw=ease(140,217,y)
    let xx=u*yawCos,yy=v*pitchCos
    // Only free ends of the locks may slip across the face. The parting and
    // the bases of both horns use exactly the skull coordinates above.
    if(bang){
     xx+=sw*(1.48*a+.68*lag.bang+.28*wind)
     yy+=sw*(-1.5*b+.31*breath+.41*f.dip)
    }else if(side){
     const k=ease(212,335,y)
     xx+=sw*.4*a+k*(3.65*lag.curl+1.24*wind-2*a)
     yy+=k*(1.12*lag.curl+.6*wind)-1.25*b*sw
    }else if(hair){
     const k=ease(421,190,x)*.42+ease(231,474,y)*.58
     xx+=k*(10*lag.wave-3.5*a+6.1*Math.sin(1.67*time-k*2.6)+5.1*f.pet)
     yy+=k*(5*lag.curl+4*a+4.2*Math.sin(1.97*time-k*2.9))
     xx+=Math.abs(yy)*.023*k*lag.wave
    }
    const pos=rot(xx,yy)
    // Blend through matching attachment points on both sides of a cut.
    // Above the collar the locks travel with the head, not the torso.
    if(hair||side||id==='mane'){
     const w=ease(241,320,y)*(hair?ease(265,389,x):1)
     if(w>0){
      const root=project('trunk',x,y)
      pos[0]=mix(pos[0],root[0],w)
      pos[1]=mix(pos[1],root[1],w)
     }
    }
    // The lower curl crosses the cut into sleeveL at (321,427). It must
    // share the cuff transform before that seam, including the inertial term.
    if(hair&&y>354&&x>266){
     const w=ease(354,416,y)*ease(266,310,x),cuff=project('sleeveL',x,y)
     pos[0]=mix(pos[0],cuff[0],w)
     pos[1]=mix(pos[1],cuff[1],w)
    }
    return pos
   }
   // A common shoulder surface continues through the skin/garment seam.
   // Project width with cos(yaw); apply depth only to the front of the rib
   // cage. Below the belt, taper both rotation and translation to planted feet.
   const k=ease(369,644,y),stand=1-ease(709,1445,y)
   const u=x-515,lateral=u/121,side=clamp(u/105)
   const width=mix(shoulderLoss,hipLoss,k)
   const arcX=1-ease(0,111,Math.abs(u))
   const depth=mix(shoulderDepth*mix(21,36,ease(306,405,y)),hipDepth*21,k)
   let dx=(mix(topX,hipX,k)-width*clamp(u,-113,113)+depth*arcX)*stand
   let dy=(mix(topY,hipY,k)+side*mix(-1.72*q,.46*p,k))*stand
   if(/^(arm|sleeve|hand)/.test(id)){
    // Shoulder -> elbow -> wrist. Drive forearm lag from the direction AND
    // the foreshortening, so an abrupt reversal does not kick both hands out.
    const dir=id.endsWith('L')?-1:1,elbow=ease(365,513,y),wrist=ease(470,681,y)
    const bend=q*q+.42*lag.fold
    const armX=mix(.9,-1.9,wrist)*q-dir*mix(1.9,3.05,wrist)*bend
    const armY=topY*.89-dir*(2.4+1.7*wrist)*q
    dx=mix(dx,armX+.75*lag.arm+wrist*(1.32*lag.cuff+dir*.97*wind),elbow)
    dy=mix(dy,armY-dir*(.94*lag.arm+.81*wrist*lag.cuff)+wrist*dir*.86*wind,elbow)
   }else if(id==='trunk'){
    const mask=ease(330,390,y)*(1-ease(428,466,y))*(1-ease(52,92,Math.abs(x-518)))
    const t=ease(383,435,y)
    dx+=mask*(.61*mix(lag.upper,lag.lower,t)+.78*breath*lateral)
    dy+=mask*(mix(lag.up,lag.down,t)-1.3*breath+1.05*lateral*lag.lower/4)
   }else if(id==='strap'){
    const w=ease(717,926,y)
    dx+=w*(18.1*lag.strap-10*p+4.7*Math.sin(2.3*time))
    dy+=w*(-7.1*lag.strap+4*p-1.5*wind)
   }else if(id==='pack'){
    const w=ease(550,740,y)
    dx+=w*(5.1*lag.pack-2.6*p)
    dy+=w*(2.1*lag.pack-1.4*p)
   }else if(id==='apron'){
    const w=ease(830,1268,y)
    dx+=w*(19.7*lag.cloth-9.3*p+4*Math.sin(time*1.83-2*w))
    dy+=w*(1.8*lag.cloth-.67*breath)
   }else if(id==='rearL'||id==='rearR'||id==='cord'){
    const w=ease(687,1290,y)*(.14+.86*ease(76,193,Math.abs(x-514))),s=x<514?-1:1
    dx+=w*(16.2*lag.coat-8*p+5*Math.sin(1.69*time-2*w+s*.56))
    dy+=w*s*(1.64*lag.coat+2*p+1.15*wind)
    if(id==='cord'){
     const k=ease(1051,1343,y)
     dx+=k*(12.8*lag.strap+6.1*Math.sin(2.35*time-k*1.71))
     dy+=k*(1.28*lag.cloth-2.48*wind)
    }
   }
   return [x+dx,y+dy]
  }
  return {project,eyeInfo,roll,lag,a,b,q,p,shoulderAngle,center:[hx,hy],sockets:eyeInfo.map(o=>face(o.cx,o.cy))}
 }
}
