'use strict'
// Full-resolution plate coordinates. L/R suffixes mean the viewer's sides.
// A short glove and its two blade prongs are a single rigid group per hand.
const {cuts}=require('../Humus/cuts.cjs')
function layout(src,f,points){
 const result=cuts(src),{part}=result
 function layer(id,name,kind,parent,pad,step){
  part(id,name,kind,points[id],parent,pad,step)
 }
 layer('rearL','back hair','hair','head',5,5)
 layer('rearR','back hair 2','hair','head',5,5)
 layer('curl','back hair 3','hair','rearR',4,4)
 layer('tail','objects rear','tail','hip',4,3)
 for(const [s,n] of [['L','right'],['R','left']]){
  layer('leg'+s,'legwear_'+n,'leg','hip',5,5)
  layer('boot'+s,'footwear_'+n,'leg','leg'+s,5,5)
 }
 layer('hip','bottomwear','body','body',10,6)
 layer('body','topwear','body',null,15,6)
 layer('belt','bottomwear 2','belt','hip',8,5)
 layer('pack','objects left 2','belt','belt',6,4)
 for(const [s,n] of [['L','right'],['R','left']]){
  layer('coat'+s,'topwear '+n,'cloth','body',12,5)
  layer('arm'+s,'handwear_'+n,'arm','body',13,5)
  layer('sleeve'+s,'handwear_'+n+' 2','arm','arm'+s,11,5)
  layer('blade'+s,'objects '+n,'weapon','sleeve'+s,6,4)
  layer('hand'+s,'handwear_'+n+' 3','arm','sleeve'+s,6,3)
 }
 layer('neck','neck','body','body',16,3)
 layer('collar','neckwear','cloth','neck',5,3)
 layer('mane','back hair 4','hair','head',17,4)
 layer('earL','headwear right','ear','head',7,3)
 layer('earR','headwear left','ear','head',7,3)
 layer('head','face','head','neck',12,3)
 layer('fringe','front hair','fringe','head',7,3)
 layer('lockL','front hair side right','hair','head',6,3)
 layer('lockR','front hair side left','hair','head',6,3)
 return result
}
module.exports={layout}
