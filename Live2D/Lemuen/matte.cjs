'use strict'
// Separate the illustrated silhouette from the paper in original PSD coordinates.
// Do not throw away enclosed highlights in the eyes, jacket and veil.
function matte(id,{width:w,height:h,data:d},{keep,protect,holes}){
 const bg={A:[252,244,241],B:[253,243,245],C:[250,240,242]}[id]
 const n=w*h,alpha=new Uint8Array(n),dist=new Uint8Array(n),inside=new Uint8Array(n)
 const queue=new Int32Array(n),nb=[1,-1,w,-w],seen=new Uint8Array(n)
 for(let y=1;y<1068;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x
  if(!keep(x,y)||holes?.(x,y))continue
  inside[i]=1
  const k=4*i
  const diff=dist[i]=Math.max(Math.abs(bg[0]-d[k]),Math.abs(bg[1]-d[k+1]),Math.abs(bg[2]-d[k+2]))
  if(diff>9||protect?.(x,y))alpha[i]=255
 }
 for(let i=w;i<n-w;i++)if(inside[i]&&!alpha[i]&&!seen[i]){
  let t=1,external=false;queue[0]=i;seen[i]=1
  for(let k=0;k<t;k++)for(const s of nb){
   const j=queue[k]+s
   if(!inside[j])external=true
   else if(!alpha[j]&&!seen[j]){queue[t++]=j;seen[j]=1}
  }
  if(!external&&t<32)for(let k=0;k<t;k++)alpha[queue[k]]=255
 }
 const plain=alpha.slice(),ring=[...nb,w-1,w+1,-w-1,-w+1]
 for(let i=w;i<n-w;i++){
  if(!alpha[i]||dist[i]>175||!ring.some(s=>!plain[i+s]))continue
  let hi=0
  for(const s of ring)hi=Math.max(hi,dist[i+s])
  if(dist[i]<10||protect?.(i%w,i/w|0))continue
  const a=Math.min(1,Math.max(dist[i]/Math.max(48,hi),dist[i]/240))
  alpha[i]=Math.round(255*a)
  for(let c=0;c<3;c++)d[4*i+c]=Math.min(255,Math.max(0,Math.round(bg[c]+(d[4*i+c]-bg[c])/a)))
 }
 for(let i=0;i<n;i++)d[4*i+3]=alpha[i]
 return alpha
}
// Restore the translucent ring along its own ellipse. The thin white core
// remains visible on a dark desktop. Never paint the disc inside the ring.
function halo(id,face){
 const [cx,cy,rx,ry,degrees]=face.halo
 const a=degrees*Math.PI/180,s=Math.sin(a),c=Math.cos(a)
 const w=Math.ceil(rx+12)*2,h=Math.ceil(Math.abs(s*rx)+ry+11)*2,x=Math.floor(cx-w/2),y=Math.floor(cy-h/2)
 const data=Buffer.alloc(w*h*4),dist=new Float32Array(w*h).fill(20)
 for(let t=0;t<Math.PI*2;t+=.004){
   const dx=rx*Math.cos(t),dy=ry*Math.sin(t)
   const px=cx+dx*c-dy*s-x-.5,py=cy+dx*s+dy*c-y-.5
   for(let j=Math.max(0,Math.floor(py)-10);j<=Math.min(h-1,py+10);j++)
    for(let i=Math.max(0,Math.floor(px)-10);i<=Math.min(w-1,px+10);i++)
     dist[j*w+i]=Math.min(dist[j*w+i],Math.hypot(i-px,j-py))
 }
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const d=dist[j*w+i]
  const core=Math.min(1,Math.max(0,3.05-d))
  const glow=.6*Math.exp(-d*d/31)
  const k=4*(j*w+i)
  data[k]=id==='C'?164+91*core:255
  data[k+1]=(id==='C'?170:173)+81*core
  data[k+2]=id==='C'?255:187+67*core
  data[k+3]=Math.round(255*(core+glow*(1-core)))
 }
 return {id:'halo',name:'halo',kind:'halo',pivot:[cx,cy],step:6,x,y,w,h,data}
}
module.exports={matte,halo}
