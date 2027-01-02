// Shared seams on the approved Thorns plates, measured before canvas padding.
// Use absolute, already projected points. No second spring or head rotation.
const ease=(a,b,v)=>{
 const t=Math.min(1,Math.max(0,(v-a)/(b-a)))
 return t*t*(3-2*t)
}
const blend=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
const features=/^(head|mouth|lip_|lash|lid|eye|iris|disk|brow|blush|ear|fringe|lock)/
export function fitThorns(rig,view,project,key,x,y,point,f){
 if(features.test(key))return point
 const X=x+rig.origin[0],Y=y+rig.origin[1],id=rig.outfit
 const dist=(u,v)=>Math.hypot(X-u,Y-v)
 if(id==='A1'){
  // Anchor both edges of the strap at the hand. The long free end keeps
  // the delayed response of the belt rather than swinging from the hip.
  if(X<239&&Y>218){
   const d=ease(535,649,Y)
   if(key==='bag'||key==='beltL')return blend(project('bag',x,y),project('beltL',x,y),d)
   if(key==='armL')return blend(point,project('bag',x,y),ease(239,291,Y))
  }
  if(key==='coatR'||key==='panelR')return blend(point,project('bag',x,y),ease(425,551,Y))
 }else if(id==='A2'){
  // Keep each vertical thread of liquid connected to the open glove.
  if(X<178&&Y<346&&Y>142)return blend(point,project('handL',x,y),ease(178,135,X)*ease(346,305,Y))
  if(Y>341&&X<225&&key!=='liquidL')return blend(point,project('coatL',x,y),ease(224,136,X))
  if(key==='panel')return project('coatR',x,y)
 }else if(id==='B1'){
  if(key==='glasses'||key==='handR')return point
  if(X>387&&Y>157&&Y<300&&key==='armR'){
   return blend(point,project('head',x,y),ease(137,77,dist(384,114)))
  }
  // The bags follow one broad grasp. The crossing yellow lanyard stays
  // with the backpack strap until the two paths visibly separate.
  if(X<237&&Y>308&&key==='armL')return blend(point,project('bags',x,y),ease(148,57,dist(173,482)))
  if(X>397&&Y>302){
   const attached=ease(572,462,X)*ease(648,567,Y)
   return blend(point,project('strap',x,y),attached)
  }
 }else if(id==='C1'){
  // The hoist is load-bearing. Move the torso progressively from the
  // shoulder outwards and leave the glove and the hoist at rest.
  if(X<344&&Y>236&&Y<433){
   const joint=ease(336,285,X)*ease(420,359,Y)*ease(241,273,Y)
   return blend(point,[x,y],joint)
  }
  if(key==='hat'){
   const d=ease(46,121,dist(380,221))
   return blend(project('fringe',x,y),point,d)
  }
  if(key==='ribbon'||key==='cape'){
   const join=ease(507,426,X)*ease(533,638,Y)
   return blend(point,project('ribbon',x,y),join)
  }
 }else if(id==='D1'){
  if(key==='armR')return blend(point,project('case',x,y),ease(339,446,Y))
  // Hand and trailing arc intersect. The arc is free to move farther
  // from the wrist and the six drops have their own float transform.
  if(key==='orbit')return blend(point,project('sleeveL',x,y),ease(111,34,dist(162,393)))
  if(Y>405&&X<335&&key!=='orbit'&&key!=='sleeveL'&&key!=='handL'){
   const weight=ease(315,239,X)*ease(924,849,Y)*ease(405,460,Y)
   return blend(point,project('cape',x,y),weight)
  }
 }else if(id==='D2'){
  // One horizontal optical axis across the palm and the cloak. Blend
  // the halo and the instrument housing into the same rigid field.
  if(Y>312&&Y<544){
   const weight=ease(312,375,Y)*ease(538,471,Y)
   return blend(point,project('weapon',x,y),weight)
  }
  if(Y>470&&X<359){
   const weight=ease(359,270,X)*ease(476,578,Y)
   return blend(point,project('cape',x,y),weight)
  }
 }else if(id==='E1'){
  // The upper sleeve leans on the top rail while the other wrist wraps
  // the pole. Only the fabric above these two support points breathes.
  if(X<322&&Y>106&&Y<490){
   const hold=ease(322,247,X)*ease(106,140,Y)
   return blend(point,[x,y],hold)
  }
  if(Y>279&&key!=='tag'){
   const anchor=ease(297,354+37*ease(375,433,X),Y)
   return blend(point,[x,y],anchor)
  }
 }
 return point
}
