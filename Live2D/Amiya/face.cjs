'use strict'
// Each row records the original iris ellipse, inner lid rims (upper and
// lower), outer limits of the eye ink, and the unobscured eyebrow segment.
// The foreshortened eye in C is measured independently.
const coords={
 A1:[
 [[434.6,357.1,10.1,11.4],[418,357,422,352,428,348,434,346.8,440,347.6,446,351,450,355],[418,357,422,363,428,367,434,368.5,442,367,447,362,450,355],[413,355,418,349,425,341,432,339,441,339,447,343,452,352],[413,358,420,364,429,370,441,370,448,365,452,356],[428,325.1,437,324,448,324.2]],
 [[500,357.7,10.3,11.6],[486,355,491,350,496,348,501,347,507,348.2,513,352,519,358],[486,355,490,364,497,369,504,369,512,365,519,358],[485,351,489,343,494,339,504,339,511,343,517,347,522,355],[485,358,490,366,496,371,505,371,515,366,522,358],[493,324.6,500,324.5,508,326,516,329.5]]],
 A2:[
 [[520.3,352.4,9,9.7],[507,349,511,346,515,344.8,521,344.6,527,346.7,533,352],[507,349,510,355,516,360,524,361.4,530,359,533,352],[503,344,507,341,517,337,524,338,530,342,536,350],[503,351,510,359,515,362,524,363,532,360,536,354],[519,324.9,524,325,534,325.7]],
 [[576,358.4,9.2,9.7],[565,359,569,354,575,351.6,581,351.8,587,354,592,358],[565,359,568,365,576,366.8,585,365,592,358],[563,356,569,348,577,344,586,346,592,351,596,357],[563,360,568,367,576,369,588,367,596,360],[572,329.8,578,330.4,584,332,588,333]]],
 B:[
 [[493.8,413.6,9.7,9.8],[476,412,481,408,488,405.3,494,404.6,500,406,506,411],[476,412,482,419,490,422.6,498,422.9,504,419,506,411],[472,410,476,404,483,399,492,397,501,399,507,407],[472,414,480,421,489,425,501,425,508,418],[481,384,486,382.6,494,382.2]],
 [[554,413.2,9.7,10],[540,412,546,406,552,404.3,560,405.5,566,408,571,412],[540,412,543,420,551,422.7,559,422.8,566,419,571,412],[539,408,544,401,550,398,559,398,567,402,575,410],[539,418,545,424,553,425,563,424,575,414],[552,382,558,382.1,565,384.3]]],
 C:[
 [[582,285.2,6.4,8.9],[572,286,574,281,578,278,583,277.5,587,279.7,590,282],[572,286,575,291,580,294,586,292.4,590,282],[568,283,572,275,578,272,584,273,588,277,591,281],[568,288,575,294,580,296,587,294,591,287],[570,263,574,261,576,260]],
 [[628.7,273.5,7.95,9.7],[616,273,621,268,627,266,635,266.5,642,269,646,272],[616,273,620,280,625,282.4,632,282,641,278,646,272],[614,269,618,263,625,260,635,261,642,264,649,270],[614,274,621,283,626,284,636,283,643,279,649,273],[614,249.8,620,248.5,628,248.7,635,250.6]]]
}
const clamp=t=>Math.min(1,Math.max(0,t)),round=v=>Math.min(255,Math.max(0,Math.round(v)))
const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t)
function path(p,x){
 for(let k=2;k<p.length;k+=2)if(x<=p[k])return p[k-1]+(p[k+1]-p[k-1])*clamp((x-p[k-2])/(p[k]-p[k-2]))
 return p.at(-1)
}
function part(id,name,x,y,w,h,runtimeOnly=false){
 return {id,name,x,y,w,h,pivot:[x+w/2,y+h/2],parent:'head',step:2,data:Buffer.alloc(w*h*4),runtimeOnly}
}
function read(o,x,y){
 const k=4*(x+(o.width*y))
 return [o.data[k],o.data[k+1],o.data[k+2]]
}
function write(o,x,y,v,a=1){
 const k=4*(x-(o.x||0)+(y-(o.y||0))*(o.w||o.width))
 for(let c=0;c<3;c++)o.data[k+c]=round(v[c])
 o.data[k+3]=round(255*clamp(a))
}
function split(o,x,y,ink,ground){
 const a=clamp(Math.max(...ink.map((c,k)=>c<ground[k]?1-c/(ground[k]||1):(c-ground[k])/(255-ground[k]||1)))*1.12)
 if(a>.01)write(o,x,y,mix(ground,ink,1/a),a)
}
function eye(source,atlas,side,palette={}){
 const [[cx,cy,rx,ry],upper,lower,zone,floor,brow]=atlas
 const dir=side==='L'?-1:1,suffix=dir<0?' right':' left'
 const x0=Math.floor(cx-2.55*rx),y0=Math.floor(cy-2.3*ry),w=2*Math.ceil(2.55*rx)+2,h=2*Math.ceil(2.3*ry)+2
 const make=(key,label,only)=>part(key+side,label+suffix,x0,y0,w,h,only)
 const eye=make('eye','eyewhite'),iris=make('iris','irides'),disk=make('disk','full iris',true)
 const lash=make('lash','eyelash'),lid=make('lid','closed eyelid',true)
 const arch=part('brow'+side,'eyebrow'+suffix,brow[0]-1,Math.round(brow[1])-8,brow.at(-2)-brow[0]+3,16)
 for(let x=brow[0];x<brow.at(-2);x++){
  const mid=path(brow,x+.5)
  for(let y=Math.floor(mid)-2;y<=Math.floor(mid)+2;y++){
   const original=read(source,x,y),k=clamp((2.1-Math.abs(y+.5-mid))*1.45)
   if(original[1]>187||!k)continue
   const bg=palette.browField?palette.browField(x,mid,y):[249,215,196]
   const under=mix(original,bg,k)
   split(arch,x,y,original,under);write(source,x,y,under)
  }
 }
 for(let x=x0;x<x0+w;x++)for(let y=y0;y<y0+h;y++){
  const u=x+.5,v=y+.5,tx=(u-cx)/rx,ty=(v-cy)/ry,cut=path(upper,u),bottom=path(lower,u)
  const top=path(zone,u),base=path(floor,u),distance=Math.hypot(tx,ty)
  const outer=dir*tx
  const slope=(upper.at(-1)-upper[1])/(upper.at(-2)-upper[0])
  const axis=cy+.40*ry+(u-cx)*slope-ry*(.124*tx*tx+.04*outer)
  const edge=clamp((u-upper[0]+1.2)*.75)*clamp((upper.at(-2)-u+1.2)*.75)
  const weight=clamp(1.4-Math.abs(v-axis))*edge
  const tip=clamp(1-Math.abs(v-axis+.64*(outer-1.12)*rx))*clamp(5*(outer-1.03))*edge
  write(lid,x,y,[68,38,41],Math.max(tip,weight))
  const a=clamp((1-distance)*rx+.75)
  const orig=read(source,x,y)
  // Reconstruct the covered arc of the moving iris. The painted glints,
  // pupil and lower turquoise rim travel together behind the lid mask.
  const ink=mix(orig,palette.iris??[44,53,73],Math.max(clamp((cut+1-v)*.7),clamp((v-bottom+.15)*.75)))
  if(a>0)write(disk,x,y,ink,a)
  if(u<zone[0]||u>zone.at(-2)||v<top||v>base)continue
  const skin=palette.lidField?palette.lidField(x,y,top,base):
    mix([254,228,210],[236,182,161],clamp((cy-v)/ry*.52+.13*outer))
  const fill=mix(orig,skin,clamp(Math.min(v-top+.5,base-v+.7)))
  write(source,x,y,fill)
  let under=fill
  const m=clamp((v-cut+.68))*clamp(bottom-v+.65)*clamp(bottom-cut)
  if(m){
   const sclera=mix([255,248,242],[192,162,163],clamp((cut+4.5-v)/5))
   const white=mix(orig,sclera,clamp(a*3+.95*clamp((1.2-distance)*5)))
   write(eye,x,y,white,m);under=mix(fill,white,m)
   if(a){write(iris,x,y,ink,a*m);under=mix(under,ink,a*m)}
  }
  // Do not bake a second iris into the lashes.
  if(v>cut+1&&v<bottom-1&&distance<1.17)continue
  if(v>=bottom-1.2&&distance<1.28&&orig[2]>orig[0])continue
  split(lash,x,y,orig,under)
 }
 return [eye,iris,disk,lash,lid,arch]
}
// Project the ink from the approved expression vignettes into the mouth
// plane of each pose, compensating for the tilt of its two eyes.
function mouths(id,src,face,sheets){
 const [cx,cy]=({A1:[468.5,398.1],A2:[547,389.6],B:[524,452.4],C:[602.6,314]})[id]
 face.mouth[0]=cx;face.mouth[1]=cy
 const x0=Math.floor(cx)-18,y0=Math.floor(cy)-12
 const regular=part('mouth','mouth close',x0,y0,37,25)
 const range=id==='C'?5.7:3.6
 for(let x=x0+7;x<=x0+29;x++){
  const top=read(src,x,Math.floor(cy-range)-1),base=read(src,x,Math.ceil(cy+range)+1)
  for(let y=Math.floor(cy-range);y<=Math.ceil(cy+range);y++){
   const orig=read(src,x,y),under=mix(top,base,clamp(.5+(y+.5-cy)/(2*range+2)))
   if(Math.max(...orig.map((v,k)=>Math.abs(v-under[k])))<5)continue
   split(regular,x,y,orig,under);write(src,x,y,under)
  }
 }
 const smile=id==='B'?['B',910.6,425.6,-.30,16,9]:id==='C'?['C',1321.8,341.2,-.30,17,9]:['A',910.5,444.3,-.24,19,10]
 const tilt=Math.atan2(face.eyes[1][1]-face.eyes[0][1],face.eyes[1][0]-face.eyes[0][0])
 const span=face.eyes[1][0]-face.eyes[0][0]
 function sample(img,x,y){
  const i=Math.floor(x),j=Math.floor(y)
  return mix(mix(read(img,i,j),read(img,i+1,j),x-i),mix(read(img,i,j+1),read(img,i+1,j+1),x-i),y-j)
 }
 function capture(key,[file,x,y,angle,width,height],target){
  const o=part(key,key,x0,y0,37,25,true),ref=sheets[file],sc=width/target,rot=angle-tilt
  for(let i=x0;i<x0+37;i++)for(let j=y0;j<y0+25;j++){
   const dx=(i+.5-cx)*sc,dy=(j+.5-cy)*sc
   const l=dx*Math.cos(tilt)+dy*Math.sin(tilt),z=dy*Math.cos(tilt)-dx*Math.sin(tilt)
   if(Math.abs(l)>width/2+1||Math.abs(z)>height/2+1)continue
   const X=x+dx*Math.cos(rot)-dy*Math.sin(rot)-.5,Y=y+dy*Math.cos(rot)+dx*Math.sin(rot)-.5
   const c=sample(ref,X,Y),base=sample(ref,X,Y+(z>0?1:-1)*(height*.62-Math.abs(z)))
   if(c[1]<base[1]-5||c[2]<base[2]-7)split(o,i,j,c,base)
  }
  return o
 }
 return [regular,capture('smile',smile,span*.345),capture('wonder',['A',940.6,665.6,-.29,12,8],span*.214),capture('quiet',['A1',468,398,0,17,5],span*.22)]
}
function cheeks(f){
 const x0=Math.floor(f.cx-f.r),y0=Math.floor(f.cy-15),w=Math.ceil(f.r*2)
 const t=part('blush','cheeks',x0,y0,w,60,true)
 for(const [x,y,,h] of f.eyes)for(let j=y0;j<y0+60;j++)for(let i=x0;i<x0+w;i++){
  const r=Math.hypot((i+.5-x)/(h*.93),(j+.5-y-h*.84)/(h*.49))
  if(r<1)write(t,i,j,[249,101,98],.32*(1-r*r)**2)
 }
 return t
}
module.exports=(id,src,f,sheets)=>{
 const defs=coords[id]
 f.eyes=defs.map(([[x,y,rx,ry],upper])=>[x,y,upper.at(-2)-upper[0],2*ry,rx,ry,upper[0],upper.at(-2)])
 return [cheeks(f),...eye(src,defs[0],'L'),...eye(src,defs[1],'R'),...mouths(id,src,f,sheets)]
}

// Shared mesh-cut utilities. Geometry and colour references are operator-local.
module.exports.tools={part,read,write,mix,split,clamp,eye,cheeks}
