'use strict'
const {cuts}=require('../Humus/cuts.cjs')

// Pixel positions are in the original plates. L/R are screen sides here;
// PSD labels follow the actor's anatomy and drive PSD2Live's auto-rig.
function plan(src,f){
 const c=cuts(src),{cut,part}=c
 function piece(id,name,kind,x,y,parent,coords,pad=10,step=6){
   part(id,name,kind,[x,y],parent,pad,step)
   if(coords)cut(id,coords)
 }
 const body=(x,y)=>piece('body','topwear','body',x,y,null,null,15,6)
 const head=(neck,hornL,hornR,hair,ears,skin,fringe,left,right)=>{
   const {cx:x,cy:y,chin,top}=f
   piece('neck','neck','body',x,chin+6,'body',neck,13,3)
   piece('hornL','headwear right','horn',x-26,top+20,'head',hornL,8,4)
   piece('hornR','headwear left','horn',x+26,top+16,'head',hornR,8,4)
   piece('mane','back hair','hair',x,y-26,'head',hair,11,4)
   piece('earL','headwear right 2','ear',x-37,y-5,'head',ears[0],5,3)
   piece('earR','headwear left 2','ear',x+36,y-5,'head',ears[1],5,3)
   piece('head','face','head',x,chin-4,'neck',skin,10,3)
   piece('fringe','front hair','fringe',x,top+18,'head',fringe,9,3)
   piece('sideL','front hair side right','hair',x-31,y-24,'head',left,6,3)
   piece('sideR','front hair side left','hair',x+33,y-24,'head',right,6,3)
 }
 return {...c,piece,body,head,end:()=>c.finish(f)}
}
module.exports={plan}
