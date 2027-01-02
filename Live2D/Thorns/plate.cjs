'use strict'
const {plate}=require('../portrait-cuts.cjs')
const specs=require('./setup.cjs')
// Convert only the review boundary to thumbnail units. The anatomical
// landmarks and every cut are in original full-resolution pixels.
module.exports=function thornsPlate(id,landmarks,parts,highlights=[]){
 const path=specs[id].mainRegion.slice(2,-2),edges=[]
 for(let j=0;j<path.length;j+=2)edges.push([path[j]*408/1536,path[j+1]*408/1536])
 return plate(landmarks,[0,0,408,272,edges],parts,highlights)
}
