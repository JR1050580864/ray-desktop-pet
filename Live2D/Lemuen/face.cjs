'use strict'
// Sensor positions are on the approved costume plates (before canvas framing).
// Four curves per eye define upper/lower sclera edges, and the extent of ink.
const {part,read,write,mix,split,clamp,eye,cheeks}=require('../Amiya/face.cjs').tools
const poses={
 // horizontal gaze, vertical gaze, pitch, lean, brow height, eye L,R, mouth curve
 joy:[0,0,3,3,.38,0,0,.95],surprised:[0,.12,4,-1,.64,1.14,1.14,-.12],
 worry:[-.11,-.38,-4,2,.28,.81,.81,-.69],
 shy:[-.79,-.42,-5,4,.08,.75,.75,.36],sleepy:[0,-.23,-7,-3,.14,.29,.29,-.09],
 wink:[.09,.08,1,-5,.22,.99,0,.8],intent:[0,.01,-1,0,-.66,.91,.91,-.38],
 alert:[.93,.11,2,1,.28,1.06,1.06,-.2],confident:[.04,.04,3,3,.13,.94,.94,.76],
 pray:[0,-.28,-7,0,-.18,0,0,.04],relief:[-.14,-.41,-3,-3,.17,.53,.53,.64],
 resolve:[0,.08,-1,0,-.82,.97,.97,-.54]
}
const A=[
 [[517.6,207.4,6.9,7.1],[503,208,508,205,515,204,521,204.6,526,206,530,209],[503,208,507,212,512,214,520,214.4,526,212,530,209],[499,203,507,200,515,198.5,523,200,531,207],[499,209,506,214,511,216,522,216,531,211],[509,190.5,517,190,525,190.5]],
 [[565.5,207.5,6.9,7.1],[556,209,560,205,566,204,573,204,579,207],[556,209,560,214,568,214.7,574,213,579,207],[555,207,560,201,566,199,575,199,584,205],[555,211,561,216,571,216,579,213,584,207],[561,190.5,568,190,576,190.4]]
]
const B=[
 [[643.4,187.7,6.1,6.4],[630,188,636,186,643,185.2,649,186,653,189],[630,188,635,192,642,194.3,648,194,653,189],[625,185,632,183,641,181,649,182,654,188],[625,189,634,194,640,195.5,648,195.5,654,191],[631,175.7,642,174.5,652,175.5]],
 [[683.4,187.7,6.1,6.4],[674,189,679,185,685,184.6,691,185,695,188],[674,189,679,194,686,194,691,192.5,695,188],[673,188,676,183,685,180.7,692,182,698,185],[673,190,678,195,688,195,694,193,698,188],[672,175.8,681,174.1,694,175]]
]
const C=[[643.6,195.4,6.6,7.4],[634,197,638,194,645,193,652,193,656,196],[634,197,638,202,644,203.1,651,201.6,656,196],[632,195,638,190,648,187.9,654,189,662,195],[632,199,639,203.6,647,204,655,201,662,196],[637,180.6,644,180.2,652,180.8]]
function mirror(C,axis){
 const [[x,y,r,h],...curves]=C
 return [[axis-x,y,r,h],...curves.map(p=>{
  const out=[]
  for(let j=p.length-2;j>=0;j-=2)out.push(axis-p[j],p[j+1])
  return out
 })]
}
// Pixel centres of the lips in each illustrated 512 square. Use local
// contrast against the cheeks so only the expression ink moves with the lip.
const marks={
 A:[[255,304],[255,303],[256,308],[255,311],[255,307],[256,302]],
 B:[[269,304],[270,306],[270,308],[270,305],[270,305],[271,297]],
 C:[[268,301],[268,302],[268,306],[268,304],[268,304],[268,303]]
}
function mouthLayers(id,src,sheet,keys,f){
 const [cx,cy]=f.mouth,x0=Math.floor(cx)-20,y0=Math.floor(cy)-13
 const span=f.eyes[1][0]-f.eyes[0][0]
 const neutral=part('mouth','mouth close',x0,y0,41,27)
 for(let x=x0+8;x<=x0+32;x++){
  const top=read(src,x,y0+8),bottom=read(src,x,y0+18)
  for(let y=y0+9;y<y0+18;y++){
   const rgb=read(src,x,y),clean=mix(top,bottom,(y-y0-8)/10)
   if(Math.abs(clean[1]-rgb[1])>3){split(neutral,x,y,rgb,clean);write(src,x,y,clean)}
  }
 }
 function sample(x,y){
   const i=Math.floor(x),j=Math.floor(y)
   return mix(mix(read(sheet,i,j),read(sheet,i+1,j),x-i),mix(read(sheet,i,j+1),read(sheet,i+1,j+1),x-i),y-j)
 }
 return [neutral,...keys.map((key,n)=>{
   const p=part('lip_'+key,key,x0,y0,41,27,true)
   const [mx,my]=marks[id][n],u=mx+n%3*512,v=my+Math.floor(n/3)*512
   for(let i=0;i<41;i++)for(let j=0;j<27;j++){
    const x=i+x0,y=j+y0,dx=(x+.5-cx)*102/span,dy=(y+.5-cy)*102/span
    const d=Math.hypot(dx/32,dy/19)
    if(d>1)continue
    const rgb=sample(u+dx,v+dy),skin=mix(sample(u+dx,v-20),sample(u+dx,v+20),.5+dy/40)
    const a=clamp((1-d)*5)*clamp((Math.max(...skin.map((t,c)=>Math.abs(t-rgb[c])))-2)/9)
    if(a>0)write(p,x,y,rgb,a)
   }
   return p
 })]
}
function facial(id,src,f,sheet,keys){
 const defs=id==='A'?A:id==='B'?B:[mirror(C,1244),C]
 f.eyes=defs.map(([[x,y,rx,ry],line])=>[x,y,line.at(-2)-line[0],2*ry,rx,ry,line[0],line.at(-2)])
 f.mouth={A:[542,241,19,4],B:[664,216,16,4],C:[621.8,229.3,17,4]}[id]
 const paint=source=>{
   // Preserve the colour transitions of the bangs behind the brow hairs.
   // The field below the eyelashes is also visible on a blink.
   const field=(x,y,top,bottom)=>{
     const a=Math.floor(top)-1,b=Math.ceil(bottom)+1
     const c=mix(read(source,x,a),read(source,x,b),clamp((y-a)/(b-a)))
     return c
   }
   return {
    iris:[80,41,53],
    browField:(x,mid,y)=>field(x,y,mid-2,mid+2),
    lidField(x,y,top,bottom){
     const t=clamp((y-top)/(bottom-top+.1))
     const ink=field(x,y,top,bottom)
     const skin=mix(id==='B'?[252,205,202]:[242,169,171],[255,215,214],Math.sqrt(t))
     const edge=Math.max(0,1-Math.min(y-top,bottom-y)/2.8)
     return mix(skin,ink,.035+.34*edge)
    }
   }
 }
 // A hidden, rigged counterpart behind the gold mask. Never sample mask
 // pigment into the eye textures or clear any part of the visible mask.
 let under=src
 if(id==='C'){
  under={...src,data:Buffer.from(src.data)}
  for(let x=573;x<621;x++)for(let y=164;y<221;y++)write(under,x,y,read(src,1243-x,y))
 }
 const left=eye(under,defs[0],'L',paint(under)),right=eye(src,defs[1],'R',paint(src))
 return [cheeks(f),...left,...right,...mouthLayers(id,src,sheet,keys,f)]
}
module.exports={poses,facial}
