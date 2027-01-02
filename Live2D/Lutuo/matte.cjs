'use strict'
// Coordinates stay on the approved sheet until all mattes and cut lines agree.
// The A2 shield passes within 6px of the watch study. Follow its slope.
const limits={
 A1:y=>y<742?628:611,
 A2:y=>y<249?614:y<440?618:y<682?Math.round(555+.129*y)+4:y<747?661:y<826?658:y<874?612:593,
 B1:y=>y<529?605:y<569?608:614
}
function matte(id,src,cuts){
 const {width:w,height:h,data:d}=src,{solid,gap,map,ids}=cuts
 src.cuts=cuts
 const paper=[253,253,253],top=1,n=w*h
 const alpha=new Uint8Array(n),dist=new Uint8Array(n),q=new Int32Array(n)
 const adjacent=[1,-1,w,-w],ring=[...adjacent,w-1,w+1,1-w,-w-1]
 for(let y=top;y<h-1;y++)for(let x=1;x<limits[id](y);x++){
  const i=y*w+x
  if(gap[i])continue
  const j=i*4
  dist[i]=Math.max(...paper.map((c,k)=>Math.abs(d[j+k]-c)))
  if(dist[i]>9||solid[i])alpha[i]=255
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
  const x=i%w,y=i/w|0
  const freeHair=id==='A1'?x>420&&y<347:id==='A2'?x<225&&y<531:x>425&&y<420
  if(!open&&size<182&&(!freeHair&&size<=18||contrast<44*count))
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
 const shape=alpha.slice(),outer=[-2*w-1,-2*w,-2*w+1,-w-2,-w+2,-2,2,w-2,w+2,2*w-1,2*w,2*w+1]
 for(let i=0;i<n;i++){
  const px=i%w,py=i/w|0
  const strand=id==='A1'?px>408&&py<348:id==='A2'?px<161&&py>335&&py<537:
    px>=431&&py>279&&py<415
  if(alpha[i]&&!solid[i]&&dist[i]<211&&(ring.some(s=>!shape[i+s])||strand&&dist[i]<88)){
   // The plate edge is blended against off-white paper, often for two
   // pixels. Recover the colour of the ink before changing coverage.
   let hi=70
   for(const s of ring)hi=Math.max(hi,dist[i+s])
   for(const s of outer)hi=Math.max(hi,dist[i+s]*.82)
   const a=Math.min(1,Math.max(0,(dist[i]-6)/(hi-6)))
   alpha[i]=Math.round(255*a)
   if(a)for(let c=0;c<3;c++)d[4*i+c]=Math.min(255,Math.max(0,Math.round(paper[c]+(d[4*i+c]-paper[c])/a)))
  }
  // The watercolour support below the B1 eaves ends in a soft wash.
  if(id==='B1'&&map[i]===ids.support&&i>=h*.695*w){
   const y=i/w|0,fade=Math.max(0,Math.min(1,(y-807)/150))
   const u=1-fade*(1-Math.min(1,dist[i]/80))
   alpha[i]=Math.round(alpha[i]*u)
  }
  d[4*i+3]=alpha[i]
  if(!alpha[i])map[i]=0
 }
 return alpha
}
module.exports={matte}
