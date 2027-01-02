'use strict'
const {matte:base}=require('../ensemble.cjs')
// F1's raised index is almost paper-white against the fringe. The hand
// study on the same sheet shows the missing skin tones. Map its interior
// between the existing ink edges without reaching across the V.
function restoreIndex({width:w,data:d},{solid,ids,map}){
 // Main row, left and right bounds, detail row and corresponding skin span.
 const spans=[
  [127,400,401, 75,1385,1388],
  [130,401,404, 82,1385,1391],
  [134,402,406, 91,1387,1394],
  [138,403,407,100,1389,1397],
  [142,404,408,109,1392,1400],
  [146,405,408,119,1395,1403],
  [150,406,408,128,1398,1405],
  [151,407,408,130,1399,1406]
 ]
 for(let k=1;k<spans.length;k++){
  const a=spans[k-1],b=spans[k]
  for(let y=a[0];y<b[0];y++){
   const t=(y-a[0])/(b[0]-a[0])
   const at=i=>Math.round(a[i]+t*(b[i]-a[i]))
   const left=at(1),right=at(2)
   for(let x=left;x<=right;x++){
    const i=y*w+x,j=4*i
    const sx=Math.round(at(4)+(at(5)-at(4))*(x-left)/(right-left))
    const src=4*(at(3)*w+sx)
    const mix=Math.max(0,Math.min(1,(d[j+1]-180)/65))
    if(!mix)continue
    solid[i]=1
    map[i]=ids.handR
    for(let c=0;c<3;c++)d[j+c]=Math.round(d[j+c]*(1-mix)+mix*d[src+c])
   }
  }
 }
}
// A closed ellipse of pale gold has paper inside. Do not allow the general
// white-highlight recovery to turn the open halo into a solid white plate.
// The two hats and the raised weapon interrupt the ring in their own layers.
function matte(id,src,cuts){
 const {width:w,data:d}=src
 if(id==='F1')restoreIndex(src,cuts)
 // Hair-to-hat gaps are open even where a fine strand surrounds the paper.
 // Leave the white bunny fur and cheek highlights out of these selections.
 const clearances={
  A1:[[244,125,249,194],[330,204,367,221],[247,196,280,217],[371,135,405,210]],
  A2:[[228,138,279,224],[399,156,447,227],[379,201,402,223],[259,202,281,228]],
  B1:[[270,168,292,211],[367,168,400,218],[400,112,416,129]],
  C1:[[375,186,420,220],[395,89,417,130],[267,143,269,151]],
  D1:[[445,92,494,198],[421,183,444,201]],
  F1:[[267,203,306,226],[372,200,406,221],[343,91,377,104]],
  G1:[[387,110,401,129],[333,262,344,271],[321,268,331,272],[236,151,266,197]],
  G2:[[362,220,373,235],[346,238,356,247],[386,198,392,206]],
  F2:[[455,35,460,37],[462,176,493,238],[450,247,479,265],[342,177,353,251]]
 }
 // The ends of the white shoulder rifle go behind the hair. Attach its
 // silver-grey upper barrel to the same layer as the hand on its grip.
 if(id==='C1'){
  for(let y=105;y<155;y++)for(let x=400;x<445;x++){
   const i=y*w+x,j=4*i
   if(d[j]-d[j+1]<34&&d[j+1]>60&&Math.abs(y-(-.69*x+417))<10)cuts.map[i]=cuts.ids.prop
  }
 }
 for(const [x0,y0,x1,y1] of clearances[id]??[]){
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const i=y*w+x
   if(Math.min(d[4*i],d[4*i+1],d[4*i+2])>232)cuts.gap[i]=1
  }
 }
 const kept=[]
 for(let y=5;y<143;y++)for(let x=208;x<504;x++){
  const i=w*y+x
  if(cuts.gap[i]||cuts.map[i]!==cuts.ids.halo)continue
  const j=4*i,m=254-Math.min(d[j],d[j+1],d[j+2])
  // Very light reflected edges are retained at fractional coverage.
  const a=Math.max(0,Math.min(1,(m-5)/35))
  kept.push([i,a,...d.subarray(j,j+3)])
 }
 const prior=['B1','C1','D1'].includes(id)?{pixels:Buffer.from(d),labels:cuts.map.slice()}:null
 const alpha=base(id,src,cuts)
 // Specular strip on the outside of the shin, between the ink and skin.
 if(id==='B1'){
  for(let y=675;y<=807;y++){
   let x=181
   while(x<285&&alpha[y*w+x]<125)x++
   for(let i=y*w+x+1;i<y*w+x+15;i++){
    prior.pixels.copy(d,4*i,4*i,4*i+3)
    cuts.map[i]=prior.labels[i]
    d[4*i+3]=alpha[i]=255
   }
  }
 }
 if(id==='C1'||id==='D1'){
  // Follow the outside ink across the forearm (C1) and upper leg (D1).
  const [x0,x1,y0,len]=id==='C1'?[138,176,196,7]:[125,256,435,15]
  for(let x=x0;x<x1;x++){
   let i=x+y0*w
   while(i<x+(y0+56)*w&&alpha[i]<83)i+=w
   for(let j=i+w;j<i+w*len;j+=w){
    prior.pixels.copy(d,4*j,4*j,4*j+3)
    cuts.map[j]=prior.labels[j]
    d[4*j+3]=alpha[j]=255
   }
  }
 }
 for(const [i,a,r,g,b] of kept){
  cuts.map[i]=a?cuts.ids.halo:0
  alpha[i]=d[4*i+3]=Math.round(255*a)
  if(a>0)for(const [k,c] of [r,g,b].entries())d[4*i+k]=Math.max(0,Math.min(255,Math.round(254-(254-c)/a)))
 }
 return alpha
}
module.exports={matte}
