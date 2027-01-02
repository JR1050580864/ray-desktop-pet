'use strict'
const {part,read,write,split,mix,clamp}=require('../Amiya/face.cjs').tools
// eye L / R apertures refer to the actor. A2 and B1 are shouting in the source.
const poses={
 guard:[.08,.04,1,0,-.18,.93,.93,-.18],
 listen:[.8,.23,2,1,.72,1.16,1.16,-.1],
 look_at_sword:[-.78,-.92,-8,-2,-.31,.49,.49,-.38],
 shy_smile:[-.32,-.13,-2,-1,.26,.78,.78,.68],
 sigh:[0,-.3,-4,2,.19,0,0,-.11],
 resolve:[.17,.22,2,-1,-.68,.87,.87,-.58],
 brace:[.19,.05,1,1,-.21,.88,.88,-.22],
 startled:[.48,.42,4,2,.77,1.19,1.19,-.19],
 focus:[.54,-.32,-3,1,-.4,.64,.64,.58],
 parry:[-.2,-.19,-6,2,-.56,0,0,-.88],
 battle_cry:[-.61,.82,7,-3,-.66,1.12,1.12,-.83],
 relief:[0,-.25,-2,2,.21,0,0,.79],
 watch:[.31,.06,1,-1,-.17,.89,.89,-.12],
 alert:[.42,.48,3,2,.76,1.17,1.17,-.15],
 annoyed:[-.91,-.1,-4,1,-.57,.52,.52,-.64],
 taunt:[.64,.18,2,-2,-.16,.61,.61,.9],
 shout:[.14,.52,4,-1,-.61,1.17,1.17,-.85],
 blushing_laugh:[0,0,3,3,.4,0,0,.96]
}
// Full-sheet coordinates. For each exposed left eye: iris ellipse and shear,
// upper ink / upper rim / lower rim / lower ink samples, brow and closed lid.
const eyes={
 A1:[[339.55,158.7,4.67,4.83,-.19,.02],
 [[331,157.4,159.5,159.5,163],[333,156.6,158.8,160.9,162.7],[336,155.2,157.8,162.2,164.2],
 [340,154.4,156.9,162.1,164.6],[344,154.1,156.1,161.6,163.8],[347,154.6,156.5,159.8,163],[349,154.7,157.2,157.2,160.5]],
 [[334,151.6,153.9],[339,150,152.6],[347,147.5,150.7]],
 [1018,1049,790,808,1032,799,-.103,340,159.8,18]],
 A2:[[351.4,77.45,3.82,4.73,-.43,-.17],
 [[343,79,80.3,80.3,84.2],[345,76,78.4,82.1,84],[348,73.6,75.9,82.4,84.6],
 [351,72.4,74.2,81.6,83.5],[354,71.4,73.4,80.2,82],[357,71.4,73.3,78,79.5],[360,71.9,74,74,76.1]],
 [[343,73.1,75.6],[347,69.9,73.1],[354,64.7,67.4]],
 [1386,1410,788,796,1398,791,-.11,351.1,78.4,16.5]],
 B1:[[260.7,109.8,4.67,4.54,-.29,.14],
 [[249,110.2,112,112,114],[252,107.1,109.8,113.4,115.5],[255,105.5,107.7,113.6,116.1],
 [259,104,106.5,113.6,115.4],[263,103,105.1,112.8,114.8],[267,103.5,105.2,111.8,114],
 [270,104.2,106.5,109.1,112],[272,104.9,106.3,106.3,109.6]],
 [[246,105.4,107.8],[251,102.8,105.5],[258,99.4,102.3],[264,96,99.2]],
 [1337,1370,806,822,1353,812,-.18,260.8,111,22]]
}
const lips={
 A1:[[320.9,185.7,15,5,.048],[
  [1008.4,190,0,22,8,14],[1340.5,190.6,0,21,11,15],[1004.6,515.9,0,22,7,14],
  [1342.2,510,0,27,8,17.5],[1007,836.2,0,14,13,9],[1344.2,838.4,0,30,13,19]]],
 A2:[[345.4,109.7,21.3,26.3,-.5],[
  [1049.3,175.1,0,22,7,12.5],[1374,172.8,0,21,14,13],[1053.3,509.4,-.077,30,9,18],
  [1380.7,506,-.081,29,14,18],[1041.3,808.3,-.32,37,39,22.5],[1377.7,828.6,-.04,30,8,17]]],
 B1:[[249.3,143.8,22,19.7,-.29],[
  [995.2,203.7,-.06,25,7,14.8],[1332,203.8,-.074,23,13,14],[995.3,534.1,-.1,28,10,16.5],
  [1336,530.8,-.27,40,12,22],[998.2,867.8,-.26,40,36,21.6],[1335.7,860.5,-.21,38,14,22]]]
}

function row(curve,x){
 for(let i=1;i<curve.length;i++)if(x<=curve[i][0]){
  const a=curve[i-1],b=curve[i]
  return mix(a,b,clamp((x-a[0])/(b[0]-a[0])))
 }
 return curve.at(-1)
}

// Interpolate the skin from all sides of the cut. A simple vertical gradient
// would drag the edge of the fringe into both outer eye corners.
function peel(src,curve,paint,erase=true,skin=false){
 const x0=curve[0][0]-1,x1=curve.at(-1)[0]+1,stride=x1-x0
 const y0=Math.floor(Math.min(...curve.map(c=>c[1])))-1
 const y1=Math.ceil(Math.max(...curve.map(c=>c.at(-1))))+1
 const ground=[],area=[]
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const edge=row(curve,x+.5)
  if(x>x0&&x<x1-1&&y>=Math.floor(edge[1])&&y<edge.at(-1))area.push(ground.length)
  let sample=read(src,x,y)
  if(skin){
   // Stop the dark edge of the hair and small sclera highlights leaking
   // into the cheek. Retain warm contact shadow next to the hairline.
   const limit=clamp(Math.max((183-sample[1])/55,(sample[1]-232)/13))
   sample=mix(sample,sample[1]<183?[232,193,179]:[251,227,212],limit)
  }
  ground.push(sample)
 }
 for(let n=0;n<60;n++)for(const j of area)for(let c=0;c<3;c++){
  const avg=(ground[j-1][c]+ground[j+1][c]+ground[j-stride][c]+ground[j+stride][c])*.25
  ground[j][c]+=1.57*(avg-ground[j][c])
 }
 for(const j of area){
  const x=x0+j%stride,y=y0+Math.floor(j/stride),ink=read(src,x,y),bg=ground[j]
  paint(x,y,ink,bg)
  if(erase)write(src,x,y,bg)
 }
}
function lift(src,layer,curve,erase=true){
 peel(src,curve,(x,y,a,b)=>split(layer,x,y,a,b),erase)
}

// Sample a transparent layer in premultiplied colour. This keeps thin lines
// and specular highlights when rotating and reducing the expression portraits.
function transfer(from,to,sx,sy,tx,ty,scale,angle,stretch=1){
 const co=Math.cos(angle)/scale,sn=Math.sin(angle)/scale
 const n=scale<.76?3:2
 for(let y=to.y;y<to.y+to.h;y++)for(let x=to.x;x<to.x+to.w;x++){
  let r=0,g=0,b=0,a=0
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const u=x+(i+.5)/n-tx,v=y+(j+.5)/n-ty
   const px=sx+co*u+sn*v-from.x-.5,py=sy+(co*v-sn*u)/stretch-from.y-.5
   for(let yy=Math.floor(py);yy<=py+1;yy++)for(let xx=Math.floor(px);xx<=px+1;xx++){
    if(xx<0||xx>=from.w||yy<0||yy>=from.h)continue
    const k=4*(yy*from.w+xx),w=(1-Math.abs(px-xx))*(1-Math.abs(py-yy))*from.data[k+3]
    a+=w;r+=w*from.data[k];g+=w*from.data[k+1];b+=w*from.data[k+2]
   }
  }
  if(a>0)write(to,x,y,[r/a,g/a,b/a],a/(255*n*n))
 }
}

function openEye(src,def,white,disk,lash,erase=true){
 const [[cx,cy,rx,ry,,shear],curve]=def
 // The full iris continues behind the lash, including its darker upper rim.
 // Projecting this layer through the moving sclera mask avoids ghost pupils.
 for(let y=disk.y;y<disk.y+disk.h;y++)for(let x=disk.x;x<disk.x+disk.w;x++){
  const v=y+.5-cy,u=x+.5-cx-shear*v
  const d=Math.hypot(u/rx,v/ry),a=clamp(1.1+(1-d)*rx)
  if(!a)continue
  const [, ,upper]=row(curve,x+.5)
  const orig=read(src,x,y)
  const margin=clamp(upper+.05-y)
  const dark=mix([26,26,52],[47,66,147],clamp(.45+v/ry))
  write(disk,x,y,mix(orig,dark,margin),a)
 }
 peel(src,curve,(x,y,ink,ground)=>{
  const [, ,upper,lower]=row(curve,x+.5)
  const u=x+.5-cx-shear*(y+.5-cy),d=Math.hypot(u/rx,(y+.5-cy)/ry)
  const lowerIris=y+.5>cy+.15*ry&&d<1.29
  const open=clamp(Math.min(y+1-upper,lower+(lowerIris?1.1:0)-y))*clamp(lower-upper)
  const fill=clamp((1.33-d)*5)
  let under=ground
  if(open){
   const shadow=clamp((upper+.48*ry-y-.5)/(.6*ry))
   const base=mix([254,248,250],[175,164,194],shadow)
   const sclera=mix(ink,mix(base,ground,.65*clamp((y+1.8-lower)*.5)),fill)
   write(white,x,y,sclera,open)
   under=mix(ground,sclera,open)
   const k=4*((y-disk.y)*disk.w+x-disk.x)
   under=mix(under,Array.from(disk.data.subarray(k,k+3)),open*disk.data[k+3]/255)
  }
  if(d<1.33&&open>.85||lowerIris)return
  split(lash,x,y,ink,under)
 },erase,true)
}

function separate(src,sheet,def,side){
 const [[cx,cy,rx,ry,slope],curve,brows,closed]=def
 const suffix=side==='L'?' right':' left'
 const x0=Math.min(Math.floor(cx)-24,(brows?.[0][0]??curve[0][0])-2)
 const box=(id,name,only=false)=>part(id+side,name+suffix,x0,Math.floor(cy)-35,49,56,only)
 const white=box('eye','eyewhite'),iris=box('iris','irides'),disk=box('disk','full iris',true)
 const lash=box('lash','eyelash'),lid=box('lid','closed eyelid',true),brow=box('brow','eyebrow')
 if(brows)lift(src,brow,brows)
 if(closed){
  openEye(src,def,white,disk,lash)
  const [l,r,t,b,sx,sy,angle,tx,ty,w]=closed
  const lines=part('lines','lines',l,t,r-l,b-t)
  peel(sheet,[[l,t,b],[r,t,b]],(x,y,ink,bg)=>{
   const dx=x+.5-sx
   if(y<sy+angle*dx+.016*dx*dx-13)return
   if(sx===1353&&x>1365&&y<811)return
   if(sx===1398&&x<1388&&y<791)return
   split(lines,x,y,ink,bg)
  },false,true)
  transfer(lines,lid,sx,sy,tx,ty,w/(r-l),Math.atan(slope)-angle)
 }
 // The editable PSD stores the visible patch. The desktop renderer moves
 // the full disk with the eye white as its live stencil.
 for(let i=0;i<iris.data.length;i+=4){
  disk.data.copy(iris.data,i,i,i+3)
  iris.data[i+3]=Math.round(disk.data[i+3]*white.data[i+3]/255)
 }
 return [white,iris,disk,lash,lid,brow]
}

function band(cx,cy,w,h,angle){
 return [Math.floor(cx-w/2),Math.ceil(cx+w/2)].map(x=>{
  const mid=cy+(x-cx)*Math.tan(angle)
  return [x,mid-h/2,mid+h/2]
 })
}
// A rotated rectangle leaves the lower jaw of the shout on the skin.
// Trace its actual curved outline, clearing the teeth but not the fingers.
const shoutContours={
 A2:[[332,101,106],[335,99,109],[338,97,114],[342,95,121],[346,95,124],
     [350,98,124],[354,102,121],[357,107,117],[358,109,114]],
 B1:[[237,138,142],[240,135,146],[243,134,149],[246,133,154],[249,132,154],
     [252,133,153],[256,136,151],[260,142,148],[261,144,147]]
}
function mouths(id,src,sheet,marks,keys){
 const [[cx,cy,w,h,angle],cells]=marks
 const box=(id,name,extra=false)=>part(id,name,Math.floor(cx)-23,Math.floor(cy)-22,47,45,extra)
 const regular=box('mouth','mouth close')
 peel(src,shoutContours[id]??band(cx,cy,w,h,angle),(x,y,ink,bg)=>split(regular,x,y,ink,bg),true,true)
 return [regular,...cells.map(([sx,sy,theta,width,height,goal],i)=>{
  const ref=part('ref','ref',Math.floor(sx)-42,Math.floor(sy)-39,85,79)
  peel(sheet,band(sx,sy,width,height,theta),(x,y,ink,bg)=>split(ref,x,y,ink,bg),false,true)
  const label=keys[i],layer=box('lip_'+label,label,true)
  transfer(ref,layer,sx,sy,cx,cy,goal/width,angle-theta)
  return layer
 })]
}
function cheeks(f){
 const [[x1,y1],[x2,y2]]=f.eyes,phi=Math.atan2(y2-y1,x2-x1)
 const layer=part('blush','cheeks',Math.floor(x1)-24,Math.floor(y2)-5,Math.ceil(x2-x1)+53,Math.ceil(y1-y2)+43,true)
 const co=Math.cos(phi),sn=Math.sin(phi)
 for(const [x,y,,,rx,ry] of f.eyes)for(let j=layer.y;j<layer.y+layer.h;j++)for(let i=layer.x;i<layer.x+layer.w;i++){
  const dx=i+.5-x,dy=j+.5-y,u=co*dx+sn*dy,v=co*dy-sn*dx-1.56*ry
  const d=Math.hypot(u/(rx*2.4),v/(ry*.88))
  if(d>=1)continue
  const hatch=clamp((Math.cos(2*(u+.52*v))-.42)*1.7)
  write(layer,i,j,[249,99,73],(.47+.24*hatch)*(1-d*d)**2)
 }
 return layer
}

// The right eye is permanently covered. The PSD has a counterpart behind
// the fringe for native bilateral parameters, the desktop omits it entirely.
function facial(id,src,face,sheet,keys){
 const [[x,y,rx,ry,slope],curve]=eyes[id]
 const [u,v]={A1:[305,161],A2:[325,91],B1:[227,118]}[id]
 const a=curve[0][0],b=curve.at(-1)[0]
 face.eyes=[[u,v,b-a,2*ry,rx,ry,u+x-b,u+x-a,slope],[x,y,b-a,2*ry,rx,ry,a,b,slope]]
 face.mouth=[...lips[id][0]]
 const visible=separate(src,sheet,eyes[id],'R')
 const behind=visible.map(layer=>{
   const copy=part(layer.id.slice(0,-1)+'L',layer.name.replace(' left',' right'),
     Math.round(x+u-layer.x-layer.w),Math.round(layer.y+v-y),layer.w,layer.h,layer.runtimeOnly)
   for(let j=0;j<layer.h;j++)for(let i=0;i<layer.w;i++){
     const k=4*(layer.w*j+i)
     layer.data.copy(copy.data,4*(layer.w*j+layer.w-1-i),k,k+4)
   }
   return copy
 })
 return [cheeks(face),...behind,...visible,...mouths(id,src,sheet,lips[id],keys)]
}
module.exports={poses,facial}
