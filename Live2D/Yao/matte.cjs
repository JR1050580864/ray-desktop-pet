'use strict'
const {matte:base}=require('../portrait-cuts.cjs')
// White paint inside a bubble is not paper. Keep its pale rim connected
// without turning the gaps between the staff spokes opaque.
function matte(id,src,cuts){
 if(id==='A1'){
  for(let y=170;y<244;y++)for(let x=466;x<542;x++)
   if(Math.hypot(x+.5-504.5,y+.5-208.6)<35.1)cuts.solid[y*src.width+x]=1
  for(let y=135;y<142;y++)for(let x=431;x<441;x++)cuts.gap[y*src.width+x]=1
  for(let y=178;y<193;y++)for(let x=420;x<435;x++)
   if(Math.hypot(x+.5-427.5,y+.5-186)<5.65)cuts.solid[y*src.width+x]=1
 }
 if(id==='B1'){
  // A separate length of ribbon passes behind the goldfish. Its top
  // and bottom used to land on the fish and the edge of the sleeve.
  for(let y=534;y<668;y++)for(let x=518;x<626;x++){
   const u=y*src.width+x,j=u*4
   if(x<518+.43*(y-534)||src.data[j+2]<src.data[j]-12)continue
   if(cuts.map[u]===cuts.ids.fish && src.data[j+2]<src.data[j+1])continue
   cuts.map[u]=cuts.ids.ribbon
  }
  for(let y=334;y<351;y++)for(let x=264;x<277;x++)
   if(Math.hypot(x+.5-270.5,(y+.5-342)*.83)<4.4)cuts.solid[y*src.width+x]=1
 }
 return base(id,src,cuts)
}
module.exports={matte}
