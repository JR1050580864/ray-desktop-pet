'use strict'
// The face and six cells share the approved plate's pixel coordinates.
// Separate ink from local skin before rotating a mouth or eyelid into place.
const {part,write,read,clamp,split}=require('./Amiya/face.cjs').tools
const {openEye,lift,transfer,mouths,cheeks,band}=require('./Marcille/face.cjs').tools
// Reconstruct the skin AND the hair crossing a canthus. A constant skin
// colour over the entire lifted polygon cuts a notch in the hair on blinks.
// Use actual boundary colours, relaxing towards this cheek inside the socket.
function socket(src,curve,eye,lash,cx,cy,ry,cheek){
 const {width:w,data:d}=src,area=[],ground=new Map()
 const skin=cheek?read(src,...cheek):read(src,Math.floor(cx),Math.ceil(cy+ry+3))
 for(let p=1;p<curve.length;p++){
  const a=curve[p-1],b=curve[p]
  for(let x=a[0];x<b[0];x++){
   const t=(x+.5-a[0])/(b[0]-a[0])
   const top=Math.floor(a[1]*(1-t)+b[1]*t),bottom=a.at(-1)*(1-t)+b.at(-1)*t
   for(let y=top;y<bottom;y++){
    const i=x+y*w
    area.push([x,y,i,read(src,x,y)])
    ground.set(i,[...skin])
   }
  }
 }
 for(let n=0;n<48;n++)for(const [x,y,i] of area){
  const v=ground.get(i),weight=.18*clamp(1.5-Math.abs(x-cx)/(ry*1.55))
  for(let c=0;c<3;c++){
   let sum=skin[c]*weight
   for(const j of [i-1,i+1,i-w,i+w])sum+=ground.get(j)?.[c]??d[4*j+c]
   v[c]+=1.38*(sum/(4+weight)-v[c])
  }
 }
 return ()=>{
  for(const [x,y,i,ink] of area){
   const base=ground.get(i)
   write(src,x,y,base)
   const j=4*((y-eye.y)*eye.w+x-eye.x)
   if(!eye.data[j+3]&&lash.data[j+3]){
    lash.data[j+3]=0
    split(lash,x,y,ink,base)
   }
  }
 }
}
function eyeLayers(side,src,sheet,def) {
 const {iris:[cx,cy,rx,ry,angle],ink,arch,wink}=def
 const suffix=side==='L'?' right':' left'
 const make=(id,name,only=false)=>part(id+side,name+suffix,Math.floor(cx)-32,Math.floor(cy)-42,64,78,only)
 const eye=make('eye','eyewhite'),iris=make('iris','irides'),disk=make('disk','full iris',true)
 const lash=make('lash','eyelash'),lid=make('lid','closed eyelid',true),brow=make('brow','eyebrow')
 lift(src,brow,arch)
 if(!wink){
   const restore=socket(src,ink,eye,lash,cx,cy,ry,def.cheek)
   openEye(src,[def.iris,ink],eye,disk,lash)
   restore()
   // Reuse the plate's own lash ink on the closing curve. Keep the outer
   // corner pointing in the same direction on oblique faces.
   let darkest=Infinity,colour
   for(let i=0;i<lash.data.length;i+=4){
     const luma=lash.data[i]+2*lash.data[i+1]+lash.data[i+2]
     if(lash.data[i+3]>128&&luma<darkest){darkest=luma;colour=lash.data.slice(i,i+3)}
   }
   if(!colour)throw Error('No lash ink on '+side)
   for(let x=ink[0][0];x<ink.at(-1)[0];x++){
     const t=(x-ink[0][0])/(ink.at(-1)[0]-ink[0][0])
     const mid=cy+.18*ry+(x-cx)*angle+ry*.32*(2*t-1)**2
     const line=.38+1.14*Math.sin(Math.PI*t)**.6
     for(let y=Math.floor(mid)-3;y<=mid+3;y++)write(lid,x,y,colour,.94*clamp(line+.45-Math.abs(y+.5-mid)))
   }
 }else{
   lift(src,lid,wink)
   // The winking eye of Yao A2 reopens with the native eye of cell 1.
   const temp=['white','iris','edge'].map(k=>part(k,k,1100,116,59,46))
   openEye(sheet,[[1129.6,140.8,9.5,10.7,0,0],ink],...temp,false)
   for(const [i,o] of [eye,disk,lash].entries())transfer(temp[i],o,1129.6,140.8,cx,cy,.795,-.425)
 }
 for(let i=0;i<iris.data.length;i+=4){
   disk.data.copy(iris.data,i,i,i+3)
   iris.data[i+3]=Math.round(eye.data[i+3]*disk.data[i+3]/255)
 }
 return [eye,iris,disk,lash,lid,brow]
}
function facial(defs,poses){
 return function(id,src,face,sheet,keys){
  const {eyes,lips}=defs[id]
  if(sheet.width!==1536||sheet.height!==1024||keys.length!==6||keys.some(k=>!poses[k]))throw Error('Plate mismatch '+id)
  face.eyes=eyes.map(({iris:[x,y,rx,ry,s],ink,wink})=>{
    const row=wink||ink,left=row[0][0],right=row.at(-1)[0]
    return [x,y,right-left,2*ry,rx,ry,left,right,s]
  })
  face.mouth=[...lips[0]]
  return [cheeks(face),...eyeLayers('L',src,sheet,eyes[0]),...eyeLayers('R',src,sheet,eyes[1]),...mouths(src,sheet,lips,keys)]
 }
}
module.exports={facial}
