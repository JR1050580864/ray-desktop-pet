'use strict'
const {matte:base}=require('../portrait-cuts.cjs')
function matte(id,src,cuts){
 if(id==='A1'){
  // See-through triangle between the cable and the breech.
  for(let y=530;y<=542;y++)for(let x=199;x<=206;x++){
   const j=y*src.width+x
   if(src.data[j*4]>165 && src.data[j*4+1]>165)cuts.gap[j]=1
  }
  // Drop only the printed floor shadow under the shorter boot.
  for(let y=951;y<1014;y++)for(let x=364;x<468;x++){
   const i=y*src.width+x,k=i*4,d=src.data
   if(d[k]>155&&Math.max(d[k],d[k+1],d[k+2])-Math.min(d[k],d[k+1],d[k+2])<18)cuts.gap[i]=1
  }
 }
 if(id==='A2'){
  // The light triangle between both leg straps opens into the same
  // negative space as the gap below it. Preserve the indigo seam above.
  for(let y=515;y<550;y++)for(let x=387;x<409;x++){
   const i=y*src.width+x,j=i*4
   if(src.data[j]>192 && src.data[j+1]>193 && src.data[j+2]>221 ||
      y>=522 && y<=540 && x>=397 && x<(y<532?406:405) &&
      src.data[j+2]>=src.data[j] && src.data[j+2]>111 && src.data[j+1]>84)cuts.gap[i]=1
  }
 }
 if(id==='B1'){
  // Keep the entire lower arc of the elbow on the raised arm. Above
  // the purple strand there is air at rest, not part of the bodice.
  for(let y=262;y<=319;y++)for(let x=157;x<Math.min(216,220-(y-275)*.46);x++){
   const j=y*src.width+x
   if(cuts.map[j]!==cuts.ids.sleeveL && y<321-(x-191)*1.06)
    cuts.map[j]=y>289 && x<192-(y-301)*.42?cuts.ids.sleeveL:cuts.ids.armL
  }
 }
 return base(id,src,cuts)
}
module.exports={matte}
