'use strict'
const {plate}=require('../portrait-cuts.cjs')
const plates=require('./setup.cjs')
// Each record has its own depth and attachment. Layer names map to the
// PSD2Live tag parser while screen-side suffixes follow the runtime.
const names={
 rearL:'back hair',rearR:'back hair 2',neck:'neck',collar:'neckwear',
 fringe:'front hair',lockL:'front hair side right',lockR:'front hair side left',
 earL:'headwear right',earR:'headwear left',hat:'headwear',leaf:'headwear 2',
 collarL:'neckwear 2',collarR:'neckwear 3',earring:'headwear right 2',
 legL:'legwear_right',legR:'legwear_left',bootL:'footwear_right',bootR:'footwear_left',
 armL:'handwear_right',armR:'handwear_left',handL:'handwear_right 2',handR:'handwear_left 2',
 sleeveL:'handwear_right 3',sleeveR:'handwear_left 3',capeL:'bottomwear',capeR:'bottomwear 2',
 train:'bottomwear 3',belt:'topwear 2',beltL:'topwear right',beltR:'topwear left',
 ribbonL:'objects left 3',ribbonR:'objects right 3',cat:'objects rear 3',catTail:'objects rear 4',
 body:'topwear',head:'face',weapon:'objects right',charm:'objects right 2',
 prop:'objects left',guard:'objects left 2',seat:'objects rear',veil:'objects rear 2',
 partner:'objects rear 5',partnerHair:'objects rear 6',partnerArm:'objects rear 7',
 partnerHand:'objects rear 8',partnerWrap:'objects rear 9',chain:'objects right 4',cup:'objects left 4'
}
module.exports=function portrait(id,face,shapes,lights=[],holes=[]){
 const path=plates[id].mainRegion.slice(2,-2).map(v=>v*408/1536)
 const layers=shapes.map(([key,kind,x,y,parent,poly,pad])=>{
  if(!names[key])throw Error('Missing semantic PSD name '+key)
  return [key,names[key],kind,[x,y],parent,poly,pad]
 })
 const build=plate(face,[0,0,408,272,[path]],layers,lights)
 function geometry(key,src){
  if(id!==key)throw Error('Wrong plate '+id)
  const result=build(key,src)
  // No part of the printed pose identifier may migrate into the rig.
  for(let y=0;y<38;y++)result.gap.fill(1,y*src.width,y*src.width+56)
  for(const [x,y,x2,y2] of holes)for(let j=y;j<y2;j++)result.gap.fill(1,j*src.width+x,j*src.width+x2)
  return result
 }
 return {geometry}
}
