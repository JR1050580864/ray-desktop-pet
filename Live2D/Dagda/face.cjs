'use strict'
const {part,read,write,split,mix,clamp}=require('../Amiya/face.cjs').tools
// Actor-relative eye apertures. Gaze, look-up, roll, brows, lids and mouth.
const poses={
 guard:[0,.03,0,0,-.24,1,1,-.11],
 listen:[-.92,.27,2,-3,.46,1.04,1.02,.12],
 surprise:[.09,.20,3,0,.94,1.25,1.25,-.08],
 downcast:[-.22,-.93,-9,1,.28,.45,.44,-.67],
 relieved:[0,-.23,-2,2,.26,0,0,.66],
 taunt:[.3,.12,2,-4,-.17,.88,.93,.89],
 strike:[.23,.12,1,-1,-.33,1,1,.75],
 focus:[.86,.19,-3,-1,-.68,.77,.84,-.48],
 alarmed:[.38,.84,6,1,.83,1.18,1.23,-.27],
 brace:[0,-.17,4,4,-.68,0,0,-.84],
 shout:[.25,.31,3,0,-.8,1.08,1.11,-.51],
 relief:[.1,.22,3,3,.19,0,0,.76]
}
// Visible rim sections traced in sheet coordinates. Keep the three dots
// below each eye in the cheek layer, clear of both the lashes and the iris.
const eyes={
 A1:[
  [[240.5,129.3,5.98,6.46,.09,-.01],[
  [225,121,123,123,125],[228,120,125,129,132],[231,120,124.5,133,135],
  [237,120,124.7,135.9,137],[242,121,125.4,136,137.7],[247,122,127,135,137],
  [251,125,129,134,136],[254,128,131,131,133]],
  [[231,111,115],[235,112,116],[240,113,117.5],[245,116,120],[249,118,122]],
  [991,1019,820,832,1004,826,-.12,239.5,130,26]],
  [[288.2,125.75,6.2,6.84,-.24,.045],[
  [276,124,126,126,129],[279,120,125,131,133],[283,117,122,132.3,134],
  [289,115,120,132,133.4],[295,114,119,130,132],[299,114,120,126,128],
  [302,116,118,118,122]],
  [[277,114,118.6],[281,111.8,116.1],[286,108.3,112.6],[292,105.9,109.3],[295,105,107.5]],
  [1056,1089,809,821,1071,816,-.10,288.6,127.2,24]]
 ],
 A2:[
  [[424,445,6.47,6.48,.27,-.07],[
  [408,435,437,437,440],[412,434,439,444,447],[416,434,439,448,450],
  [422,435,440,450,452.5],[428,437,442,451,453],[432,440,445,451,452.6],
  [436,442,447,450,452],[439,445,448,448,450]],
  [[420,422,425],[424,424,429],[428,427.6,432.2],[432,431,436],[435,433,437]],
  [1409,1440,811,823,1424,816,.14,423,446,27]],
  [[467.5,442.4,4.54,6.1,-.48,.20],[
  [460,440,444,444,446],[462,438,442,446,449],[466,434,439,448,449],
  [470,431.5,436.5,447.2,449],[474,429,435,444,446],[477,429,433,439,442],
  [479,429,432,432,434]],
  [[465,430,435],[469,425,431],[474,420,425],[477,420,423]],
  [1470,1486,829,837,1478,833,.15,468.5,444.1,17]]
 ]
}
// Mouth samples are taken directly from the approved six-cell expression strip.
const lips={
 A1:[[265.5,159.1,18,6,-.02],[
  [1038,194.5,-.06,22,6,18],[1335,187.8,.17,20,14,16],[1035,527.4,0,18,16,15],
  [1371.5,555,-.02,19,5,16],[1042,859,-.12,30,7,22],[1378,863,-.23,32,12,24]]],
 A2:[[442.4,476.3,32,16,.09],[
  [1152,233.3,.03,39,18,29],[1447,239,-.26,15,5,12],[1160.5,533,-.12,22,19,16],
  [1442,539.4,.31,35,12,26],[1153,876.8,.0,33,27,22],[1442,866.8,.24,31,8,24]]]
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
   sample=mix(sample,sample[1]<183?[245,198,178]:[255,224,209],limit)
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
  const dark=mix([48,39,31],[86,68,34],clamp(.45+v/ry))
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
   const base=mix([255,249,243],[199,156,138],shadow)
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
 lift(src,brow,brows)
 {
  openEye(src,def,white,disk,lash)
  const [l,r,t,b,sx,sy,angle,tx,ty,w]=closed
  const lines=part('lines','lines',l,t,r-l,b-t)
  peel(sheet,[[l,t,b],[r,t,b]],(x,y,ink,bg)=>{
   const dx=x+.5-sx
   if(y<sy+angle*dx+.016*dx*dx-13)return
   // A few pixels of a neighbouring cheek dot or the paper-coloured
   // eyelid reflection must not move with the closed lash.
   const edge=clamp((Math.min(x-l,r-1-x)+.6)/1.5)
   const dark=clamp((175-ink[1])/130)*edge
   if(dark>.015)write(lines,x,y,mix([46,34,36],ink,clamp(dark*1.35)),dark)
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

// Restore the tapered ends of the locks over the lifted eye bed. An eye
// is cut out on its dark outline. On a blink the continuation of the
// hair above it must be tapered rather than a horizontal skin-colour strip.
function sockets(id,src,sheet){
 const A=id==='A1'
 function strand(x0,x1,y0,tx,ty){
   for(let y=y0;y<ty;y++){
     const t=(y-y0+.5)/(ty-y0),l=x0+(tx-x0)*t,r=x1+(tx-x1)*t
     for(let x=Math.floor(l)-1;x<Math.ceil(r)+1;x++){
       const u=clamp((x+.5-l)/(r-l))
       const ink=read(sheet,Math.floor(x0+(x1-x0-1)*u),y0-1)
       const a=clamp(Math.min(x+1-l,r-x))
       const shadow=mix([49,42,45],ink,clamp((166-ink[1])/80))
       if(a>0)write(src,x,y,mix(read(src,x,y),shadow,a))
     }
   }
 }
 // Retain the drawn folds above the eye and eliminate ink left outside
 // the lifted upper rim. Sample the eyelid colour from the same socket.
 for(const [[cx,cy],curve] of eyes[id]){
  for(let x=curve[0][0]+1;x<curve.at(-1)[0]-1;x++){
   const edge=row(curve,x+.5),top=Math.floor(edge[1])
   const low=read(src,x,top+2)
   for(let y=top-2;y<top;y++){
     const p=read(src,x,y)
     if(p[1]<58||low[1]<140)continue
     const amount=clamp((y-top+2.7)/3)
     write(src,x,y,mix(p,low,amount))
   }
  }
 }
 if(A){
   strand(223,230,120,229,137)
   strand(236,241,119,239,124)
   strand(249,253,119,255,135)
   strand(296,301,114,301,123)
 }else{
   strand(410,418,433,408,447)
   strand(430,439,436,441,454)
   strand(475,480,429,478,446)
 }
}

function band(cx,cy,w,h,angle){
 return [Math.floor(cx-w/2),Math.ceil(cx+w/2)].map(x=>{
  const mid=cy+(x-cx)*Math.tan(angle)
  return [x,mid-h/2,mid+h/2]
 })
}
function mouths(src,sheet,marks,keys){
 const [[cx,cy,w,h,angle],cells]=marks
 const box=(id,name,extra=false)=>part(id,name,Math.floor(cx)-23,Math.floor(cy)-22,47,45,extra)
 const regular=box('mouth','mouth close')
 // Trace the smile of the tilted face above the chin line. A rectangle
 // would pull the black collar into the skin when replacing the smile.
 const seam=w===32?[[426,467,476],[429,467,477],[432,468,480],[436,469,483],
    [441,470,485],[446,471,485],[448,471,484],[451,471,480],[454,470,477],[458,470,475]]:
    band(cx,cy,w,h,angle)
 lift(src,regular,seam)
 return [regular,...cells.map(([sx,sy,theta,width,height,goal],i)=>{
  const ref=part('ref','ref',Math.floor(sx)-42,Math.floor(sy)-39,85,79)
  lift(sheet,ref,band(sx,sy,width,height,theta),false)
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

function facial(id,src,face,sheet,keys){
 if(!eyes[id]||sheet.width!==1536||sheet.height!==1024||keys.length!==6||keys.some(k=>!poses[k]))
  throw Error('Unexpected Dagda expression sheet: '+id)
 face.eyes=eyes[id].map(([[x,y,rx,ry,slope],curve])=>{
  const a=curve[0][0],b=curve.at(-1)[0]
  return [x,y,b-a,2*ry,rx,ry,a,b,slope]
 })
 face.mouth=[...lips[id][0]]
 const parts=[cheeks(face),...separate(src,sheet,eyes[id][0],'L'),...separate(src,sheet,eyes[id][1],'R'),
  ...mouths(src,sheet,lips[id],keys)]
 sockets(id,src,sheet)
 return parts
}
module.exports={poses,facial}
