// Hand, contact and gear corrections in approved source coordinates.
// Align to the intended driver at a contact, and blend back over the limb.
function mixPoint(p,q,t){
 const k=Math.max(0,Math.min(1,t)),a=k*k*(3-2*k)
 return [p[0]+a*(q[0]-p[0]),p[1]+a*(q[1]-p[1])]
}
export function fitExusiai(rig,view,project,key,x,y,point,f){
 const u=x+rig.origin[0],v=y+rig.origin[1],id=rig.outfit
 const {face}=rig
 if(key==='collar'&&!rig.contact.air){
  // Sew the upper edge to the neck without dragging the hanging scarf.
  const depth=(face.shoulder-y)/(face.shoulder-face.chin)
  return mixPoint(point,project('neck',x,y),depth)
 }
 if(id==='A1'&&(key==='handL'||key==='armL')){
  const near=Math.max(0,1-Math.hypot(u-244,v-147)/130)
  return mixPoint(point,project('head',x,y),.75*near)
 }
 if(id==='B1'||id==='F1'){
  // Index and thumb grip the goggles. The V stays against the fringe.
  if(key==='armR'||key==='sleeveR'){
   const k=id==='B1'?(257-v)/70:(299-v)/83
   return mixPoint(project('body',x,y),project('handR',x,y),k)
  }
 }
 if(id==='C1'&&key==='armL')return project('prop',x,y)
 if(id==='F2'&&(key==='band'||key==='armL')){
  // The strap hangs from the gun. Keep its anchor exactly on the weapon
  // while the loop below the wrist still follows the delayed cloth pose.
  const gear=project('weapon',x,y)
  gear[1]+=Math.min(1,f.time*2)*1.86*Math.sin(f.time*1.64*.74)
  const weight=key==='band'?1-Math.hypot(u-313,v-150)/119:(278-v)/55
  return mixPoint(point,gear,weight)
 }
 if(id==='G1'&&/^arm/.test(key))return mixPoint(point,[x,y],(v-330)/68)
 if(id==='G2'){
  if(key==='armL')return mixPoint(point,[x,y],(v-352)/75)
  if(key==='pendant')return mixPoint(project('collar',x,y),project('head',x,y),(247-v)/44)
 }
 return point
}
