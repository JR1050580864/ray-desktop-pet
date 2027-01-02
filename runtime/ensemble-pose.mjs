import {fitExusiai} from './exusiai-pose.mjs'
import {makePose as projectPortrait,expressionPose as play} from './portrait-pose.mjs'
import {layeredPlayer} from './layered-player.mjs'
import {fitThorns} from './thorns-pose.mjs'

// Keep a common blink phase during tracking. Asymmetric key poses such as
// a wink come from the selected portrait's own aperture pair.
export function expressionPose(rig,input,expression){
 const blink=(input.eyeL+input.eyeR)/2
 const f=play(rig,{...input,eyeL:blink,eyeR:blink},expression)
 const delight=Math.max(0,f.curve-.42)*f.weight
 f.blush=Math.max(f.blush,delight*(rig.id.startsWith('Logos')?.19:.54))
 return f
}
export function makePose(rig){
 const pose=projectPortrait(rig)
 const {id,contact,origin:[ox,oy],face}=rig
 const layers=new Map(rig.layers.map(l=>[l.id,l]))
 const wolven=id.startsWith('Lappland'),feather=id.startsWith('Logos')
 const air=contact.air||id==='ThornsC1'
 return (f,dt)=>{
  const view=pose(f,dt),project=view.project
  const phase=f.time*1.64,wind=Math.min(1,f.time*2),lag=view.lag
  const crown=face.cy-face.r
  // Limit the weight of the ear motion at the roots, especially on the
  // taller horn. The rigid shafts and hands keep one common transform.
  view.project=(key,x,y)=>{
   const layer=layers.get(key),kind=layer.kind,side=key.endsWith('R')?1:-1
   let point=project(key,x,y)
   if(kind==='fixed')return point
   if(kind==='ear'&&(wolven||feather)){
    const k=Math.min(1,Math.max(0,(layer.pivot[1]-y)/face.r))
    point[0]+=k*(feather?.58:1.8)*(lag.curl+side*f.pet)
   }
   if(kind==='float'&&key==='smoke'){
    const [px,py]=layer.pivot,hand=project(id==='LapplandA1'?'handR':'handL',px,py)
    const k=Math.max(0,Math.min(1,(py-y)/114))
    point=[x+hand[0]-px+k*(lag.wave*3+wind*3.2*Math.sin(phase+.031*y)),y+hand[1]-py+wind*1.1*Math.cos(phase)]
   }
   if(key==='ribbon'&&feather){
     const k=Math.min(1,Math.hypot(x-layer.pivot[0],y-layer.pivot[1])/310)
     point[1]+=k*(1.5*lag.cloth+1.1*wind*Math.sin(phase+.017*x))
   }
   if(id==='ThornsB1'&&kind==='arm'&&side>0){
    const dist=Math.hypot(x+ox-contact.glasses[0],y+oy-contact.glasses[1])
    const t=Math.min(1,Math.max(0,(145-dist)/92))
    const base=project('head',x,y)
    point=point.map((v,i)=>v+(base[i]-v)*t)
   }
   if(air){
    const w=id==='ThornsC1'?Math.min(1,Math.max(0,(y-crown)/275)):1
    point[1]+=w*wind*1.86*Math.sin(phase*.74)
   }
   if(id.startsWith('Exusiai'))return fitExusiai(rig,view,project,key,x,y,point,f)
   return id.startsWith('Thorns')?fitThorns(rig,view,project,key,x,y,point,f):point
  }
  return view
 }
}
export function puppet(canvas,model){
 const directional=model.startsWith('Lappland')?/^(arm|hand|rear)/:undefined
 return layeredPlayer(canvas,model,{makePose,expressionPose,directional})
}
