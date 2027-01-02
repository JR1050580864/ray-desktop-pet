'use strict'
const {part,read,write,split,mix,clamp,eye,cheeks}=require('../Amiya/face.cjs').tools
// [gaze, pitch, roll, brows, character's L/R apertures, lip curve]
const poses={
 listen:[0,.04,1,0,.06,1,1,.04],soft:[.08,0,1,1,.17,.96,.96,.68],
 startle:[-.81,.82,6,-3,.83,1.23,1.23,-.13],worry:[-.23,-.72,-5,1,-.45,.74,.71,-.58],
 soothe:[0,-.4,-5,-3,.1,0,0,.02],guard:[0,.41,-3,0,-.8,.83,.83,-.46],
 nuzzle:[.89,-.85,-7,4,-.1,.73,.76,-.14],stir:[.94,.33,5,3,.82,1.22,1.22,-.08],
 shy:[.74,-.4,-3,-3,.13,.8,.76,-.22],cheer:[0,.07,3,-2,.26,0,0,.98],
 swallow:[-.93,.9,8,-4,.88,1.22,1.23,-.13],tender:[-.28,-.81,-8,-3,.09,0,0,.66],
 taut:[-.56,-.38,-5,-2,-.9,.67,.69,-.62]
}
// Samples from each pose's own eyes: iris ellipse, upper and lower aperture,
// upper and lower limits of the lash ink and the last visible brow segment.
// Screen directions in L/R and native anatomical directions in published names.
const eyes={
 A1:[
 [[297.8,138.4,4.44,5.93],[288,134,293,132.6,297,132.8,301,134.4,303,137],[288,134,293,141,297,144,301,144,303,137],
 [287,131,291,129,298,130,303,134],[287,136,292,143,299,145,303,142],[290,127,293,126,297,126]],
 [[338.7,138.1,6.46,6.4],[326,133,331,132,338,132.1,344,133.9,347,136.1,350,136],
 [326,133,331,141,338,144.4,343,144,346,142.2,350,136],[325,133,331,129,338,129,345,131,351,134],[325,135,330,142,339,146,346,144,351,137],[329,120,336,120.5,344,122.3]]],
 A2:[
 [[322.9,185.6,7.05,5.3],[303,184,310,182.7,319,181,327,181.4,332,184],[303,184,313,189.4,321,190.5,328,190,332,184],[303,181.5,311,179,322,177.4,330,179,333,183],[303,185,311,190.3,320,192,328,191,333,185],[314,169,321,167.4,327,167]],
 [[363.8,185.5,5.62,5.3],[357,184,361,181.4,367,181,373,182.5,376,184],[357,184,359,189,365,190.6,370,189,376,184],[356,182,362,178.5,369,178,375,180,377,183],[356,185,359,191,366,192,373,189,377,185],[367,167,372,167.5,376,168.4]]],
 B1:[
 [[280.1,179.5,4.4,6.85],[271,177.4,275,173.9,280,173.9,284,175.8,285,178],[271,177.4,274,183,279,186.4,283,185.6,285,178],[270,177,274,172,279,170,283,172,286,176],[270,179,275,186,280,188,285,185,286,178],[272,165,275,164,279,164]],
 [[318.3,179.2,7.12,6.78],[306,177,310,174,317,172.6,326,175.1,333,179,338,179.6],[306,177,311,184,321,186,327,185.4,334,181,338,179.6],
 [306,175,311,171,317,169,325,171,332,174,339,178],[306,178,311,186,323,188,331,185,339,180],[312,154,320,154.2,326,156,333,159.5]]]
}
// Each lip is lifted from the matching portrait on this same sheet.
const lips={
 A1:[[312.3,166.4,9,6,.13],[
 [1103.5,189,11,8,7],[1379,188,23,8,13],[1090.5,495.5,14,15,9],[1383,521.8,17,7,10],[1097,825,11,8,7],[1382,848,18,7,11]]],
 A2:[[344,212,10,6,-.1],[
 [1107,201,12,8,8],[1368,204,24,8,15],[1132,530,11,9,7],[1401,523,13,14,9],[1123,843,11,7,8],[1379,835,28,15,18]]],
 B1:[[291.5,207.6,10,7,.16],[
 [1121,202,11,8,8],[1394,202,25,9,15],[1089,506,17,17,11],[1399,535,24,8,15],[1114,859,23,7,15],[1399,831,30,20,18]]]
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
 return [regular,...cells.map(([sx,sy,width,height,goal],i)=>{
  const theta=0
  const ref=part('ref','ref',Math.floor(sx)-42,Math.floor(sy)-39,85,79)
  lift(sheet,ref,band(sx,sy,width,height,theta),false)
  const label=keys[i],layer=box('lip_'+label,label,true)
  transfer(ref,layer,sx,sy,cx,cy,goal/width,angle-theta)
  return layer
 })]
}

function facial(id,src,face,sheet,keys){
 if(sheet.width!==1536||sheet.height!==1024||keys.length!==6||keys.some(k=>!poses[k]))throw Error('Lutuo plate changed: '+id)
 face.eyes=eyes[id].map(([[x,y,rx,ry],up])=>{
   const left=up[0],right=up.at(-2),width=right-left
   return [x,y,width,2*ry,rx,ry,left,right,(up.at(-1)-up[1])/width]
 })
 face.mouth=lips[id][0].slice()
 const palette={
  iris:[83,73,98],
  // Her right brow is behind the dark fringe on each of the three plates.
  // Keep its base in the local hair colour even when the brow rises.
  browField:(x,mid,y)=>x<face.cx?mix(read(src,x,y),[110,92,110],.44):
    mix([234,203,206],read(src,x,y),read(src,x,y)[1]<80?.72:.13),
  lidField:(x,y,top,base)=>mix([255,241,238],[234,204,210],clamp((base-y)/(base-top)))
 }
 const parts=[cheeks(face),...eye(src,eyes[id][0],'L',palette),...eye(src,eyes[id][1],'R',palette),
  ...mouths(src,sheet,lips[id],keys)]
 for(const l of parts)if(!l.data.some((n,i)=>i%4===3&&n>0))throw Error('Empty feature '+id+'/'+l.id)
 if(id!=='B1')parts.push(require('./tail.cjs').lift(id,src))
 return parts
}
module.exports={poses,facial}
