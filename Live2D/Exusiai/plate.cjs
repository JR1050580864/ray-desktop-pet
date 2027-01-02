'use strict'
const {plate}=require('../portrait-cuts.cjs')
const config=require('./setup.cjs')
// Screen-left and screen-right are inverted in exported Cubism channels.
// Each line specifies part, parent, motion group, pivot and ownership mask.
const labels={rearL:'back hair',rearR:'back hair 2',pony:'back hair 3',body:'topwear',neck:'neck',collar:'neckwear',
 head:'face',fringe:'front hair',lockL:'front hair side right',lockR:'front hair side left',halo:'headwear',hat:'headwear 2',
 gear:'headwear 3',armL:'handwear_right',armR:'handwear_left',handL:'handwear_right 2',handR:'handwear_left 2',
 sleeveL:'handwear_right 3',sleeveR:'handwear_left 3',legL:'legwear_right',legR:'legwear_left',bootL:'footwear_right',
 bootR:'footwear_left',skirt:'bottomwear',belt:'bottomwear 2',panel:'bottomwear 3',cape:'bottomwear 4',
 wingL:'objects rear',wingR:'objects rear 2',weapon:'objects right',prop:'objects left',stand:'objects rear 3',
 companion:'objects rear 4',trim:'objects front',pendant:'objects front 2',basket:'objects front 3',band:'objects right 2'}
module.exports=(id,lines,glints=[])=>{
 const {marks,mainRegion}=config[id]
 const [cx,cy,r,chin,,neck,shoulder,waist,hip]=marks
 const parts=lines.map(([key,parent,kind,pivot,poly,pad])=>{
  if(!labels[key])throw Error('Unknown part '+key)
  return [key,labels[key],kind,pivot,parent,poly,pad]
 })
 // Pass the exact pixel coordinates through the review-thumbnail interface.
 const f=408/1536,xy=mainRegion.map(v=>v*f)
 const border=[0,xy[1],408,272-xy[1],[xy.slice(2,-2)]]
 const cover=[cx-r*.54,cy-5,cx-r*.15,cy-14,cx+r*.43,cy-7,cx+r*.53,cy+10,cx+3,chin-5,cx-14,chin-12].map(Math.round)
 return {geometry:plate(marks,border,parts,[cover,...glints])}
}
