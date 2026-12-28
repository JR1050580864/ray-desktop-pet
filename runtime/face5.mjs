import {shape as fourth,fade} from './shape4.mjs'
const limit=u=>Math.max(-1,Math.min(1,u))
const sq=x=>x*x
const screen=side=>side==='L'?-1:1
// All positions are expressed in the same 500 x 980 drawing space as v4.
// Keep the source at rest and add a corrective shape as the face turns away.
export function face5(id,f,bodyProject){
  const ref=fourth(id,f),{yaw:a,body}=ref
  const az=Math.abs(a),K=fade((az-.08)/.92),turn=a*K
  const nod=limit(f.turn.lookUp),t=f.time
  const gaze=limit(f.gazeX),ahead=limit(f.turn.leeward-a)
  const fly=limit(f.forelock-.6*f.yaw-.68*f.roll)
  const tilt=limit((.018*a+.075*(f.roll-.45*f.yaw)+.034*limit(f.sway))/.122)*.122
  const co=Math.cos(tilt),si=Math.sin(tilt)
  const local=([x,y],u,v)=>[x+co*u-si*v,y+si*u+co*v]
  const k={...ref.k}
  const eyes={}
  for(const side of ['L','R']){
    const s=screen(side),far=Math.max(0,s*a),near=Math.max(0,-s*a)
    const wx=k['span'+side]+.085*far*far+.022*near*near
    k['span'+side]=wx
    // The baked neutral iris centres differ by about 2.7 units between eyes.
    // As gaze leaves centre, compensate the monocular bias and add a bounded
    // excursion in the eye socket, even when the head has stopped.
    const inborn=s<0?.69:-2.0
    const native=2.38*limit(1.11*gaze-.24*a)
    const desire=limit(.95*gaze+.14*(gaze-a))
    const move=(4.46-.87*far+.26*near)*desire
    const amount=fade(Math.abs(gaze)*1.38)
    const travel=move-native-inborn*amount*.77
    const dy=-.96*f.gazeY+.38*nod
    eyes[side]={wx,far,near,native,travel,dy}
  }
  function project(name,x,y){
    if(name==='lockTipR')name='hairFrontR'
    if(name==='capL'||name==='capR')name='shoulder'+name.at(-1)
    const d=y-156,side=name.at(-1),s=screen(side),far=Math.max(0,s*a),near=Math.max(0,-s*a)
    const P=ref.project
    if(name==='skin'||name.startsWith('plane')){
      // Round the near cheek, turn the jaw toward the nose and slightly
      // shorten the far side. Keep the two ear-side roots behind the jaw.
      const edge=x/36,chin=fade((d-14)/28)
      const cheek=Math.exp(-sq((d-9)/20))
      const offset=K*edge*(2.4*cheek+1.3*chin)+turn*(2.7*chin-.9*cheek)
      return local(P('skin',x,y),offset,K*(.83*cheek-1.1*chin)-.92*turn*edge*cheek+1.6*K*Math.exp(-sq((d-31)/10))*Math.max(0,-a*edge*1.75))
    }
    if(name.startsWith('ridge')||name==='nose')return local(P('nose',x,y),.25*turn,-.24*K)
    if(name==='mouth')return local(P(name,x,y),.7*turn,.25*K)
    if(/^(brow|eye|lash|iris|lid)/.test(name)){
      const e=eyes[side],old=ref.k['span'+side]
      const u=x-s*21,iris=name.startsWith('iris')
      const height=1+(.043*K+.036*Math.abs(gaze))*(1-f.pet)
      let offset=(e.wx-old)*u-.94*turn
      let v=(height-1)*(y-(s<0?157.85:155.2))+.75*far*far-.42*near*near
      if(iris){
        const px=s<0?-20:19.33
        const pupil=1-.063*az*az-.018*far
        offset+=e.wx*(e.travel+(x-px-e.native)*(pupil-1))
        v+=e.dy-.25*az
      }
      if(name.startsWith('brow'))v-=.8*near+f.attention*.45
      return local(P(name,x,y),offset,v)
    }
    if(name==='fringe'||name.startsWith('wisp')){
      const main=name==='fringe'
      const q=fade((d+38)/36),edge=limit(x/37)
      // Root follows the crown. Distribute foreshortening across the lock
      // instead of translating a triangular cutout intact over both eyes.
      const curve=K*edge*(-2.7-2.4*a*edge)
      const shift=main?2.2*turn+curve+1.02*fly:1.25*turn+1.85*s*far+.8*fly
      const v=main?-4.6*K-.072*x*turn-1.5*nod*K:-2.7*K-1.65*far
      return local(P('fringe',x,y),q*shift-.85*turn*(1-q),q*v+.42*q*ahead)
    }
    if(/^(temple|hairFront)/.test(name)){
      const temple=name.startsWith('temple')
      const root=fade((d+47)/38),tip=fade((d-3)/57)
      const eye=Math.exp(-sq((d-4)/25))
      const farSweep=(s<0?4.52:3.81)*far*(.37+.63*far)
      const arc=s*(farSweep*(.6*eye+.4)+3.3*sq(near)*eye)
      const drift=temple?0:fade((d+4)/113)
      const lead=(1-root)*(.68*ref.k['temple'+side]-1.3*a)
      const shoulderPass=fade((y-173)/78)*(1-fade((y-265)/118))
      const travel=temple?0:shoulderPass*(s<0?10.8*near:6.8*near+7.5*far)*body
      const dx=travel+(arc*root-lead+tip*(temple?1.9*s*far:2.4*turn))*(1-drift)+tip*ahead*.95
      const dy=root*(1-drift)*(-1.3*far+1.1*near+tip*.79*Math.sin(2.12*t+s)*az)
      return local(P(name,x,y),dx,dy)
    }
    if(name==='accessory')return local(P(name,x,y),K*(.85*x/42-.00084*a*x*x),-.030*x*turn-.62*K)
    const base=P(name,x,y)
    return bodyProject?bodyProject(name,x,y,f,ref,base):base
  }
  return {yaw:a,body,k,project,eyes}
}

export function paintHead({p,rig,eyes,tracked,unit,detail}){
  const gl=p.gl,part=rig.draw
  const sides=['L','R']
  const source=new Map(tracked.map(e=>[e.id,e]))
  function glaze(side,pose,view,iris){
    // Use the *evaluated* iris bounding box. Clip with the deformed eye
    // white, so the new dark pupil disappears underneath a blink.
    const v=source.get((iris?'iris':'eye')+side).surface
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
    for(let j=0;j<v.length;j+=2){
      left=Math.min(left,v[j]);right=Math.max(right,v[j])
      top=Math.min(top,v[j+1]);bottom=Math.max(bottom,v[j+1])
    }
    const m=rig.parts[(iris?'depth':'sclera')+side],uv=p.meshes[m.index].uvs
    for(let j=0;j<uv.length;j+=2){
      m.surface[j]=left+uv[j]*(right-left)
      m.surface[j+1]=top+uv[j+1]*(bottom-top)
    }
    const open=pose[side==='L'?'eyeR':'eyeL']
    const intensity=(.81+.18*Math.abs(view.yaw))*(1-.87*pose.rose)*fade(open/.55)
    part(m.id,iris?intensity:fade(open/.50),0,source.get('eye'+side).i)
  }
  return function head(target,view,pose){
    const a=view.yaw,K=a*a
    part('hairShell')
    part('skin')
    for(const s of sides)part('plane'+s,Math.max(0,-screen(s)*a)*.71+.05,0,'skin')
    part('nose',1,0,'skin')
    for(const s of sides)part('ridge'+s,Math.max(0,screen(s)*a)*.83,0,'skin')
    // Hair cast shadows use the exact silhouette and disappear at the skin
    // mask. The upper lash and specular highlights are drawn on top.
    for(const n of ['templeL','templeR','wispL','wispR','fringe'])
      part(n,.095+.058*K,[.99,.67,.73],'skin',[.88*a,1.48+.77*K])
    for(const s of sides)part('brow'+s,1,0,'skin')
    for(const s of sides)part('lid'+s,fade(pose[s==='L'?'eyeR':'eyeL']),0,'skin')
    for(const m of eyes){
      p.drawCommand(m.i,target)
      if(!m.id.startsWith('lash'))glaze(m.id.at(-1),pose,view,m.id.startsWith('iris'))
    }
    gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE)
    const face=detail.draw(pose)
    p.current=null;gl.enable(gl.SCISSOR_TEST)
    // The central curl is in front of the swept wisps. Keep the exposed
    // cheek and lashes independent from the braid and the rear silhouette.
    for(const s of sides){
      const shade=.058*Math.max(0,screen(s)*a)
      part('temple'+s,1,shade)
      part('hairFront'+s,1,shade)
      if(s==='R')part('lockTipR',1-fade((view.body-.29)/.54),shade)
      part('wisp'+s,1,shade)
    }
    part('fringe')
    part('accessory')
    return face
  }
}

