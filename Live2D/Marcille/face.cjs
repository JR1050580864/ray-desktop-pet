'use strict'
const {part,read,write,split,mix,clamp}=require('../Amiya/face.cjs').tools

// Gaze, pitch/roll, brow, actor's left/right apertures, smile.
// Layer suffixes L/R, in contrast, are screen coordinates.
const poses={
 invite:[.07,.08,1,-1,.08,1,1,.59],
 laugh:[0,0,3,1,.34,0,0,.98],
 surprise:[.02,.14,2,0,.91,1.22,1.22,-.03],
 chant:[0,.09,1,0,-.77,1.04,1.04,-.33],
 recoil:[-.15,.17,6,-4,.16,0,0,-.9],
 shy:[-.9,-.29,-3,-3,.18,.76,.81,.45],
 lookUp:[.19,.64,3,-1,.07,1,1,.51],
 read:[-.31,-.97,-9,4,-.61,.47,.5,.12],
 ponder:[.86,.38,-1,-3,.22,1,.68,-.63],
 insight:[.01,.24,4,3,.17,1.02,1.03,.9],
 wink:[.1,.04,1,-1,.16,0,1,.76],
 birdwatch:[-.97,.88,7,4,.11,1.07,1.04,.78],
 rest:[0,-.35,-5,-3,.04,0,0,.31],
 pout:[.68,-.25,-5,2,-.48,.49,.56,-.68]
}

// Measured on the full-size costume plates. Each eye has an iris ellipse
// (centre, radii, eye-line slope, horizontal shear), vertical sections
// (x, top of fold, two inner rims, bottom of ink) and exposed brow sections.
// The last row per eye locates the shut lashes on its own laughing portrait.
const eyes={
 A1:[
  [[305,125.2,6.05,8.02,-.215,.115],
   [[288,124,126,126,127],[291,120,125.8,125.8,128],[294,116,121.8,129,132],
    [297,112.8,119.6,132.2,134.5],[301,111.5,118.3,133.8,135.6],[305,111.2,118.4,133.4,135.2],
    [309,113,119.4,131.9,134.2],[311,116,121.8,129.8,132],[313,119,126,126,129]],
   [[288,107,111],[292,103.5,109.8],[298,101.5,106.4],[302,102.4,105.6],[306,104,106]],
   [692,744,158,186,718,173,-.116,299.9,126.1,23.4]],
  [[345.35,116.8,6.03,8.23,-.215,.073],
   [[329,108,111,111,113],[333,104,114.4,115.3,117],[336,102.3,111.9,120,122.2],
    [340,101.4,109.5,124.5,126.6],[345,101.5,109.3,125.6,127.2],
    [349,103,110.1,125.1,126.6],[352,106.8,111.2,124.2,125.8],[354,108.1,113.6,121.2,124.5],
    [356,110,114,114,120],[358,111.5,113.5,113.5,115.8]],
   [[324,97,100],[328,94.4,99.7],[335,93.2,97.8],[341,94,97.4],[345,95.1,98.7]],
   [788,838,153,179,813,168,.035,343.8,117.6,24.4]]
 ],
 A2:[
  [[371.5,255.7,7.47,9.31,-.418,.095],
   [[355,256,258,258,260.5],[359,251,259,259,261],[362,245,255.5,261.2,263],
    [365,242.5,251.2,263.5,265.6],[370,239.5,248,265.3,267.3],[375,237.4,246.6,264.7,266.7],
    [379,236.4,246.6,262.3,264.8],[381,237.7,247.3,258.4,262],[385,242.8,246.7,246.7,250]],
   [[355,237.3,240],[361,232,238.5],[369,227,232],[375,225.5,230],[382,226.7,228.5]],
   [686,739,157,187,713,173,-.16,369.5,256.2,27.3]],
  [[412.8,238.9,5.24,9,-.38,.095],
   [[404,229,235,235,239],[407,224,237.8,239.8,243.4],[409,222,233.2,245.6,248],
    [412,221,231,248,250],[416,221,230.5,247.4,249.3],[419,220.5,231.3,245.3,248],
    [422,223.8,233.6,238,244],[424,227,231,231,235]],
   [[403,219,222.6],[407,215,221],[411,213,217.8],[415,212.7,216.9],[419,214,217]],
   [783,833,154,180,808,168,.076,414.1,239.4,21.4]]
 ],
 B:[
  [[575.1,247.9,7.63,10.91,-.27,.21],
   [[557,250.5,253,253,254.5],[560,242,251,251,256],[563,237.5,246.8,255,259],
    [567,234,241.4,258.3,260.5],[570,230.5,239.7,259,261],[575,230,239.2,259.3,261.4],
    [580,233,240,258.4,260.2],[583,237.5,244,255.4,257.9],[585,244,250,250,253]],
   null,[701,751,204,231,726,217,-.19,572.1,248.3,26.6]],
  [[626.25,235.2,7.38,10.65,-.27,.14],
   [[610,233,236,236,242],[614,228,233,233,241.8],[619,226.1,232,232,238.8],[625,225.7,232,232,236],
    [632,226.2,234,234,237],[636,227,233,233,237],[640,230,233,233,236]],
   [[600,211.5,214.8],[605,208,213.3],[612,206,211],[619,206.9,210.8],[624,208,211.4],[632,211.2,214]]]
 ]
}

// B's open left eye is visible in the lower-left cell (望鸟). Trace the
// original ink and olive-gold iris separately so its gaze can be re-centred.
const birdEye=[
 [264.4,703.1,9.73,14.6,.29,-.32],
 [[249,694,696,696,698],[252,681,695,699,716],[256,677,692,713,721],
  [262,675,689.8,719.4,723],[268,673.9,689.8,721,724.4],[275,675,691,721.7,724],
  [282,677.4,694.6,719.6,723],[287,682,700.4,717.3,720.6],
  [290,687,704,714,718],[293,694,708,708,716],[300,711,714,714,716]]
]

// Lip centre, dimensions and angle on each plate. For each corresponding
// portrait use its own centre, angle, local crop size and final printed width.
const lips={
 A1:[[329.4,151.2,22,8,-.248],[
  [251.8,251.5,-.24,44,14,22],[771,242,-.08,66,52,31.8],[1281.3,246.8,0,30,35,14.9],
  [268.2,783.4,0,34,26,17.4],[787.1,731.5,-.15,60,25,30.6],[1288.4,783,-.34,42,16,20.6]]],
 A2:[[404.8,282.9,24.6,9,-.354],[
  [330.9,241.2,-.32,42,14,24.4],[764.6,241,-.05,69,55,34.2],[1256,248.2,0,28,33,14.9],
  [297,814,-.1,24,10,14.6],[798,748,-.34,21,13,13.8],[1294.4,731.9,-.15,68,34,34.4]]],
 B:[[607.1,277,27,10,-.322],[
  [260.8,284,-.296,48,17,27.4],[781.3,278.9,-.15,65,45,35.6],[1282,289,0,23,26,13.4],
  [219.8,770,.12,53,38,30.6],[780.2,803,-.32,45,15,26.4],[1325,809,-.13,15,15,11.1]]]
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
   sample=mix(sample,sample[1]<183?[240,183,151]:[253,218,195],limit)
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
 if(brows)lift(src,brow,brows)
 else{
  // Only a small brow tip under the brim is exposed on the wink sheet.
  const tip=part('tip','tip',199,191,15,12)
  lift(sheet,tip,[[202,192.6,197.6],[205,193.1,198.3],[210,196,199]],false)
  transfer(tip,brow,204,195,573.1,220,.585,.01)
 }
 if(closed){
  openEye(src,def,white,disk,lash)
  const [l,r,t,b,sx,sy,angle,tx,ty,w]=closed
  const lines=part('lines','lines',l,t,r-l,b-t)
  peel(sheet,[[l,t,b],[r,t,b]],(x,y,ink,bg)=>{
   const dx=x+.5-sx
   if(y<sy+angle*dx+.016*dx*dx-13)return
   split(lines,x,y,ink,bg)
  },false,true)
  transfer(lines,lid,sx,sy,tx,ty,w/(r-l),Math.atan(slope)-angle)
 }else{
  // Retain the approved wink verbatim. For opening, use the same eye of
  // the same outfit, bringing its iris back from the bird to the socket.
  lift(src,lid,curve)
  const [sclera,colour,edge]=['sclera','colour','edge'].map(k=>part(k,k,242,670,64,60))
  openEye(sheet,birdEye,sclera,colour,edge,false)
  for(const [source,target] of [[sclera,white],[edge,lash]])
   transfer(source,target,272.1,704,623.5,235.9,.581,-.523,1.075)
  transfer(colour,disk,264.4,703.1,cx,cy,.712,-.489)
  // Match the hat shadow and thicker ink of the costume plate. Preserve
  // the white glint while toning down the lighter portrait yellows.
  for(const layer of [lash,disk])for(let k=0;k<layer.data.length;k+=4){
   if(!layer.data[k+3])continue
   const weight=clamp((244-layer.data[k+2])/88)
   for(let j=0;j<3;j++){
    const value=layer.data[k+j]
    const delta=layer===disk?[12,15,27][j]:16
    layer.data[k+j]=Math.max(0,Math.round(value-delta*weight))
   }
  }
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
function mouths(src,sheet,marks,keys){
 const [[cx,cy,w,h,angle],cells]=marks
 const box=(id,name,extra=false)=>part(id,name,Math.floor(cx)-23,Math.floor(cy)-22,47,45,extra)
 const regular=box('mouth','mouth close')
 lift(src,regular,band(cx,cy,w,h,angle))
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
  throw Error('Unexpected Marcille expression sheet: '+id)
 face.eyes=eyes[id].map(([[x,y,rx,ry,slope],curve])=>{
  const a=curve[0][0],b=curve.at(-1)[0]
  return [x,y,b-a,2*ry,rx,ry,a,b,slope]
 })
 face.mouth=[...lips[id][0]]
 return [cheeks(face),...separate(src,sheet,eyes[id][0],'L'),...separate(src,sheet,eyes[id][1],'R'),
  ...mouths(src,sheet,lips[id],keys)]
}
module.exports={poses,facial,tools:{openEye,lift,transfer,mouths,cheeks,band}}
