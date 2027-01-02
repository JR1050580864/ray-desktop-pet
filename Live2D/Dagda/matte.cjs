'use strict'
// Coordinates stay on the approved sheet until all mattes and cut lines agree.
// Per scanline bounds keep the sleeve flat and the close-up clear of the flying blades.
const windows={
 A1:{paper:[255,255,255],top:0,right:571},
 A2:{paper:[251,251,253],top:0,right:736}
}
function matte(id,{width:w,height:h,data:d},{solid,gap,map,ids}){
 const {paper,top,right}=windows[id],n=w*h
 const alpha=new Uint8Array(n),dist=new Uint8Array(n),q=new Int32Array(n)
 const adjacent=[1,-1,w,-w],ring=[...adjacent,w-1,w+1,1-w,-w-1]
 for(let y=top;y<h-1;y++)for(let x=1;x<right;x++){
  if(id==='A1'&&y<325&&x>=535)continue
  if(id==='A2'&&x>=(y<680?635:y<807?691:y<818?700:718))continue
  const i=y*w+x
  if(gap[i])continue
  const j=i*4
  dist[i]=Math.max(...paper.map((c,k)=>Math.abs(d[j+k]-c)))
  const hair=id==='A1'?(x<172||x>350||y>560&&x<206):(y<285||y<420&&x>372)
  if(dist[i]>(hair?30:10)||solid[i])alpha[i]=255
 }
 // Retain glints enclosed by paint. Thin slivers of paper between waves
 // have dark contour lines on both sides. Explicit holes always win.
 const seen=new Uint8Array(n)
 for(let i=w;i<n-w;i++)if(!alpha[i]&&!seen[i]){
  let size=1,count=0,contrast=0,open=false
  seen[i]=1;q[0]=i
  for(let k=0;k<size;k++){
   const u=q[k]
   if(gap[u]||u<w||u>=n-w){open=true;continue}
   for(const s of adjacent){
    const j=u+s
    if(alpha[j]){count++;contrast+=dist[j]}
    else if(!seen[j]){q[size++]=j;seen[j]=1}
   }
  }
  if(!open&&size<84&&(size<=14||contrast<58*count))
    for(let k=0;k<size;k++)alpha[q[k]]=255
 }
 const initial=alpha.slice()
 for(let i=w;i<n-w;i++)if(initial[i]&&!solid[i]&&dist[i]<24&&ring.some(s=>!initial[i+s])
   &&!ring.some(s=>dist[i+s]>36||solid[i+s]))alpha[i]=0
 seen.fill(0)
 for(let i=w;i<n-w;i++)if(alpha[i]&&!seen[i]){
  let size=1
  seen[i]=1;q[0]=i
  for(let k=0;k<size;k++)for(const s of ring){
    const j=q[k]+s
    if(alpha[j]&&!seen[j]){q[size++]=j;seen[j]=1}
  }
  if(size<8)for(let k=0;k<size;k++)alpha[q[k]]=0
 }
 // Restore paper between the wisps where a whole slit fits inside a
 // single antialiasing footprint. Keep the silver buckles and eye lights.
 const thin=new Set(['rearL','rearR','curl','lockR','lockL'].map(k=>ids[k]))
 if(id==='A2')thin.add(ids.mane)
 for(let i=0;i<n;i++)if(!solid[i]&&dist[i]<36&&thin.has(map[i]))alpha[i]=0
 const shape=alpha.slice()
 for(let i=0;i<n;i++){
  // Narrow slits between hair strands can be less than a pixel wide.
  // Recover the coverage even where off-white paper bridges both edges.
  const wisp=thin.has(map[i])&&(dist[i]<74||dist[i]<113&&ring.some(s=>dist[i+s]<55))
  if(alpha[i]&&!solid[i]&&dist[i]<193&&(wisp||ring.some(s=>!shape[i+s]||(!shape[i+s*2]&&dist[i+s]<104)))){
   let hi=143
   for(const s of ring)hi=Math.max(hi,dist[i+s]||0,dist[i+2*s]||0)
   const a=Math.min(1,dist[i]/hi)
   alpha[i]=Math.round(255*a)
   if(a>0)for(let c=0;c<3;c++)d[4*i+c]=Math.min(255,Math.max(0,Math.round(paper[c]+(d[4*i+c]-paper[c])/a)))
  }
  d[4*i+3]=alpha[i]
  if(!alpha[i])map[i]=0
 }
 // The last pixel of a slit can fall on the foreground layer even
 // though the rest of the opening lies on the back hair. Recover the
 // paper fraction here, clear of the actual polished edge of either blade.
 const gaps=id==='A1'?[[425,312,431,321],[415,475,420,483],[104,497,109,502],
   [402,568,408,577],[203,639,211,646],[208,722,213,731],[223,871,233,878]]:
   [[272,418,280,424],[246,553,253,560],[316,639,324,645]]
 for(const [l,t,r,b] of gaps)for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
   const i=y*w+x
   if(!alpha[i]||dist[i]>101||Math.abs(d[4*i]-d[4*i+2])>32)continue
   const a=dist[i]<31?0:Math.round(255*dist[i]/192)
   d.set([52,46,50,a],4*i)
   alpha[i]=a
   if(!a)map[i]=0
 }
 // In A2 the end of the negative space between the calf and the tail
 // is a three-pixel wedge. Preserve the dark ink on both sides.
 if(id==='A2')for(let y=755;y<762;y++)for(let x=453;x<466;x++){
   const i=y*w+x
   if(d[4*i+1]<157||d[4*i]-d[4*i+2]>33)continue
   const a=dist[i]<22?0:Math.round(255*Math.min(1,dist[i]/196))
   d.set([49,38,39,a],4*i)
   alpha[i]=a
   if(!a)map[i]=0
 }
 require('./contours.cjs').trace(id,{width:w,data:d},map,alpha)
 return alpha
}
module.exports={matte}
