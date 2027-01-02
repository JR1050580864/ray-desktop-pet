'use strict'
// Separate the illustrated silhouette from the paper in original PSD coordinates.
// Do not throw away enclosed highlights in the eyes, metal and fabric.
function matte(id,{width:w,height:h,data:d},{solid,gap,map}){
 const bg={A1:[254,254,254],A2:[252,249,250],B1:[252,248,246]}[id]
 const n=w*h,alpha=new Uint8Array(n),dist=new Uint8Array(n),inside=new Uint8Array(n)
 // B1 has nearly white paint on the blade, webbing, horns, spray cans
 // and trousers. Its smallest actual opening under the arm is 950 px.
 const highlight=id==='B1'?430:id==='A1'?32:24
 const queue=new Int32Array(n),nb=[1,-1,w,-w],seen=new Uint8Array(n)
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x
  if(gap[i])continue
  inside[i]=1
  const k=4*i
  const diff=dist[i]=Math.max(Math.abs(bg[0]-d[k]),Math.abs(bg[1]-d[k+1]),Math.abs(bg[2]-d[k+2]))
  if(diff>9||solid[i])alpha[i]=255
 }
 for(let i=w;i<n-w;i++)if(inside[i]&&!alpha[i]&&!seen[i]){
  let t=1,external=false;queue[0]=i;seen[i]=1
  for(let k=0;k<t;k++)for(const s of nb){
   const j=queue[k]+s
   if(!inside[j])external=true
   else if(!alpha[j]&&!seen[j]){queue[t++]=j;seen[j]=1}
  }
  // A glint is surrounded by a gradual falloff in tone. Small pieces
  // of paper between hairs or along the torn hem touch dark outlines.
  if(!external&&(t<highlight||(id==='B1'&&i%w>1340&&i/w<190&&t<3300))){
   let sum=0,count=0
   for(let k=0;k<t;k++)for(const s of nb){
     const j=queue[k]+s
     if(dist[j]>9){sum+=dist[j];count++}
   }
   const x=i%w,y=i/w|0
   const insideMetal=id==='B1'?(x<900||x>1104||y>260):id==='A1'?(y>1090||x>540&&x<587&&y>426&&y<470):false
   if(sum<60*count||insideMetal)
     for(let k=0;k<t;k++)alpha[queue[k]]=255
  }
 }
 const ring=[...nb,w-1,w+1,-w-1,-w+1]
 // Suppress low-contrast paper grain away from actual boundary strokes.
 const before=alpha.slice()
 for(let i=w;i<n-w;i++)if(alpha[i]&&!solid[i]&&dist[i]<=37&&ring.some(s=>!before[i+s])
     &&!ring.some(s=>dist[i+s]>48||solid[i+s]))alpha[i]=0
 const plain=alpha.slice()
 for(let i=w;i<n-w;i++){
  if(!alpha[i]||dist[i]>175||!ring.some(s=>!plain[i+s]))continue
  let hi=0
  for(const s of ring)hi=Math.max(hi,dist[i+s])
  if(dist[i]<10||solid[i])continue
  const a=Math.min(1,Math.max(dist[i]/Math.max(98,hi),dist[i]/240))
  alpha[i]=Math.round(255*a)
  for(let c=0;c<3;c++)d[4*i+c]=Math.min(255,Math.max(0,Math.round(bg[c]+(d[4*i+c]-bg[c])/a)))
 }
 for(let i=0;i<n;i++){
  d[4*i+3]=alpha[i]
  if(!alpha[i])map[i]=0
 }
 return alpha
}
module.exports={matte}
