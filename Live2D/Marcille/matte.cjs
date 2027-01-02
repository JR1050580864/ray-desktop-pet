'use strict'
// Coordinates stay on the approved sheet until all mattes and cut lines agree.
const windows={
 A1:{paper:[253,249,249],top:34,right:601},
 A2:{paper:[251,245,248],top:44,right:876},
 B:{paper:[252,248,250],top:41,right:909}
}
function matte(id,{width:w,height:h,data:d},{solid,gap,map},window=windows[id]){
 const {paper,top,right}=window,n=w*h
 const alpha=new Uint8Array(n),dist=new Uint8Array(n),q=new Int32Array(n)
 const adjacent=[1,-1,w,-w],ring=[...adjacent,w-1,w+1,1-w,-w-1]
 for(let y=top;y<h-1;y++)for(let x=1;x<right;x++){
  if(window===windows.A1&&y>550&&x>=588)continue
  const i=y*w+x
  if(gap[i])continue
  const j=i*4
  dist[i]=Math.max(...paper.map((c,k)=>Math.abs(d[j+k]-c)))
  if(dist[i]>10||solid[i])alpha[i]=255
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
 const shape=alpha.slice()
 for(let i=0;i<n;i++){
  if(alpha[i]&&!solid[i]&&dist[i]>10&&dist[i]<184&&ring.some(s=>!shape[i+s])){
   let hi=85
   for(const s of ring)hi=Math.max(hi,dist[i+s])
   const a=Math.min(1,dist[i]/hi)
   alpha[i]=Math.round(255*a)
   for(let c=0;c<3;c++)d[4*i+c]=Math.min(255,Math.max(0,Math.round(paper[c]+(d[4*i+c]-paper[c])/a)))
  }
  d[4*i+3]=alpha[i]
  if(!alpha[i])map[i]=0
 }
 return alpha
}
module.exports={matte}
