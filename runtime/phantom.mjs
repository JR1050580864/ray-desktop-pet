import {makePose as ensemble,expressionPose as expression} from './ensemble-pose.mjs'
import {layeredPlayer} from './layered-player.mjs'

const clamp=x=>Math.min(1,Math.max(0,x))
function smooth(t){
 const x=clamp(t)
 return x*x*(3-2*x)
}
const blend=([x,y],[u,v],t)=>[x+(u-x)*t,y+(v-y)*t]
function around([px,py],[u,v],angle){
 const c=Math.cos(angle),s=Math.sin(angle)
 return (x,y)=>[u+c*(x-px)-s*(y-py),v+s*(x-px)+c*(y-py)]
}

// E1 has two performers. Its lower row belongs to the white-robed figure.
// Each gets a separate blink, direction, brow, tilt and mouth at the same time.
export function expressionPose(rig,input,expr){
 const active=expression(rig,input,expr)
 if(!rig.contact.partner)return active
 const still=expression(rig,input,{name:'',amount:0})
 const onPartner=rig.expressions.indexOf(expr.name)>=3
 if(!onPartner)return {...active,partner:still}
 return {...still,reaction:active.reaction,weight:active.weight,partner:active}
}

export function makePose(rig){
 const run=ensemble(rig)
 const {outfit:id,contact,origin:[ox,oy],face}=rig
 const spot=([x,y])=>[x-ox,y-oy]
 const layers=Object.fromEntries(rig.layers.map(l=>[l.id,l]))
 const duo=id==='E1',cane=id==='D1'
 return (f,dt)=>{
  const view=run(f,dt),project=view.project
  const {lag,q}=view,wind=Math.min(1,f.time*2)
  const phase=f.time*1.65
  let actor,staff,cup,reach
  if(duo){
   const g=f.partner??f
   const [cx,cy]=spot(contact.partner.head),[ex,ey]=spot(contact.partner.eye)
   const root=[face.cx,face.shoulder+23]
   const [tx,ty]=project('body',...root)
   const dx=tx-root[0],dy=ty-root[1]
   const a=.7*g.turn.neck+.3*g.yaw,b=g.turn.lookUp
   const offset=[cx+dx+3.1*a,cy+dy-3*b+1.2*g.dip]
   const head=around([cx,cy],offset,.048*g.roll-.022*a+.013*g.sway)
   const open=Math.min(1.35,Math.max(.045,g.eyeL))
   view.partner={open,weight:g.weight}
   actor=(key,x,y)=>{
    if(key==='partnerHair')x+=smooth((y-cy+33)/65)*lag.bang*.65
    if(key==='twin_diskL'){
     x+=g.gazeX*1.72
     y-=g.gazeY*.93+g.gazeX*.65
    }
    if(key==='twin_browL')y-=3.1*g.brow+.65*g.smile
    if(key==='twin_eyeL'||key==='twin_lashL'){
     const lid=ey+1.1-.4*(x-ex)
     y=lid+(y-lid)*open
    }
    return head(cx+(x-cx)*(1-.021*a*a),y)
   }
   // The long pole rotates about the grounded tip. Its fingers and the
   // entire grape finial stay in the same rigid frame.
   const foot=spot([194,984]),grip=spot(contact.grip),wrist=project('handR',...grip)
   const angle=point=>Math.atan2(point[1]-foot[1],point[0]-foot[0])
   staff=around(foot,foot,angle(wrist)-angle(grip))
   const base=spot(contact.cup)
   cup=around(base,project('armL',...base),.004*q+.002*lag.arm)
   const hand=spot(contact.overlap)
   reach=around(hand,[hand[0]+dx,hand[1]+dy],.004*q)
  }
  view.project=(key,x,y)=>{
   const u=x+ox,v=y+oy
   if(duo){
    if(key.startsWith('twin')||key==='partner'||key==='partnerHair')return actor(key,x,y)
    if(key==='handR'||key==='weapon')return staff(x,y)
    if(key==='armR')return blend(project(key,x,y),staff(x,y),smooth((u-457)/84))
    if(key==='cup'||key==='handL')return cup(x,y)
    if(key==='armL'||key==='ribbonL'){
     const d=Math.hypot(u-116,v-398)
     return blend(cup(x,y),project(key,x,y),smooth((d-22)/98))
    }
    if(['partnerArm','guard','prop','partnerHand'].includes(key))return reach(x,y)
    if(key==='partnerWrap')return blend(reach(x,y),actor(key,x,y),smooth((107-Math.hypot(u-245,v-132))/77))
   }
   if(cane&&['armL','armR','sleeveL','sleeveR'].includes(key)){
    const d=Math.hypot(u-235,v-412)
    return blend([x,y],project(key,x,y),smooth((d-45)/133))
   }
   if(id==='D2'&&key==='prop'){
    const pivot=layers.prop.pivot
    return around(pivot,project('body',...pivot),.003*q)(x,y)
   }
   if(id==='B1'){
    if(key==='catTail'){
     const pivot=layers.catTail.pivot
     return around(pivot,pivot,wind*.019*Math.sin(phase)+lag.coat*.008)(x,y)
    }
    if(key==='armR'||key==='sleeveR')return blend(project(key,x,y),[x,y],smooth((v-348)/126))
   }
   // The rim overlaps the velvet backrest. The small fabric patch
   // underneath the hat moves with the contact zone and relaxes into
   // the rigid support well above the seat and the cat's resting paw.
   if(id==='A2'){
    if(key==='ribbonL'){
     const far=smooth((436-u)/234)
     const base=project('head',x,y)
     const edge=project(key,x,y)
     return blend(base,edge,far)
    }
    if(['seat','collar','armL','armR','neck','hat','veil','beltR'].includes(key)){
     const k=smooth((385-v)/85)*smooth((u-335)/79)*smooth((704-u)/93)
     return blend(project(key,x,y),project('head',x,y),k)
    }
   }
   if(id==='C1'&&['armR','handR','ribbonR','capeR','collar','neck','fringe','hat','leaf'].includes(key)){
    const k=smooth((238-v)/65)*smooth((u-342)/70)
    return blend(project(key,x,y),project('head',x,y),k*(key==='fringe' ? .15 : 1))
   }
   if(id==='D2'&&['collar','neck','ribbonR','body','belt','armL','armR'].includes(key)){
    const k=smooth((227-v)/75)*smooth((u-290)/82)
    return blend(project(key,x,y),project('head',x,y),k)
   }
   if(key==='shroud')return project('head',x,y)
   return project(key,x,y)
  }
  return view
 }
}

function opacity(l,f,view){
 // Covered patches are retained in the editable PSD. The host skips the
 // hidden eye altogether and lets its own fringe layer cover the socket.
 if(l.id==='shroud')return 0
 if(!l.id.startsWith('twin_'))return 1
 const alpha=clamp((view.partner.open-.055)/.215)
 if(l.id==='twin_mouth')return 1-view.partner.weight
 if(l.id.startsWith('twin_lip_'))return f.reaction(l.id.slice(9))
 if(l.id==='twin_lidL')return 1-alpha
 if(l.id==='twin_browL')return 1
 return alpha
}

export function puppet(canvas,model='PhantomA1'){
 return layeredPlayer(canvas,model,{makePose,expressionPose,opacity,joy:model+'_02'})
}
