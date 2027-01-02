'use strict'
// Coordinates in original sheet pixels, with a separate crop polygon for every silhouette.
const {cuts}=require('./Humus/cuts.cjs')
const {handoff,eye,matte}=require('./ensemble.cjs')
const {facial}=require('./portrait-face.cjs')
const build=require('./build-illustrated.cjs')
const layerNames={
 body:'topwear',head:'face',neck:'neck',fringe:'front hair',earL:'headwear right',earR:'headwear left',
 rearL:'back hair',rearR:'back hair 2',lockL:'front hair side right',lockR:'front hair side left',
 armL:'handwear_right',armR:'handwear_left',handL:'handwear_right 2',handR:'handwear_left 2',
 legL:'legwear_right',legR:'legwear_left',bootL:'footwear_right',bootR:'footwear_left',
 skirt:'bottomwear',belt:'bottomwear 2',train:'bottomwear 3',tail:'objects rear',seat:'objects rear 2',
 weapon:'objects right',prop:'objects left',glasses:'headwear',collar:'neckwear',chain:'objects left 2',
 smoke:'objects left 3',dropL:'headwear right 2',dropR:'headwear left 2',ribbon:'objects right 2'
}
const kinds={rear:'hair',lock:'hair',ear:'ear',leg:'leg',boot:'fixed',arm:'arm',hand:'grip',seat:'fixed',
 body:'torso',head:'head',neck:'throat',fringe:'fringe',weapon:'shaft',prop:'case',glasses:'head',
 collar:'cloth',chain:'belt',drop:'charm',ribbon:'train',smoke:'float'}
function geometry(plate,src){
 const {marks:[cx,cy,r,chin,top,neck,shoulder,waist,hip,foot],parts,mainRegion}=plate
 const {part,cut,white,finish,map,hole}=cuts(src)
 const face={cx,cy,r,chin,top,neck,shoulder,waist,hip,foot}
 for(const [key,x,y,,kind] of parts){
  const type=kind||kinds[key.replace(/[LR]$/,'')]||key
  const cranial=['ear','head','hair','fringe','charm','throat'].includes(type)
  const parent=key==='head'?'neck':key==='body'||type==='fixed'?null:cranial&&key!=='neck'?'head':'body'
  part(key,layerNames[key],type,[x,y],parent,cranial?9:13,cranial?3:7)
 }
 cut('body',mainRegion)
 const region=map.slice()
 map.fill(0)
 for(const [key,,,points] of parts)if(points?.length)cut(key,points)
 for(const v of plate.white??[])white(v)
 for(const v of plate.holes??[])hole(v)
 const result=finish(face)
 plate.refine?.(src,result)
 for(let i=0;i<map.length;i++)if(!region[i])result.gap[i]=1
 result.finishLayers=plate.finishLayers
 result.paperGap=plate.paperGap
 result.headOverlap=r+13
 return result
}
module.exports=function costume(root,operator,name,data){
 const config={},poses={},defs={}
 for(const [id,d] of Object.entries(data)){
  const {width,contact,mainRegion,eyes,lips,actions}=d
  config[id]={origin:[-32,-32],size:[width+64,1088],mainRegion,contact}
  defs[id]={eyes:eyes.map((v,i)=>{
   const e=eye(...v)
   if(d.cheeks?.[i])e.cheek=d.cheeks[i]
   if(d.shear?.[i]!=null)e.iris[5]=d.shear[i]
   return e
  }),lips}
  actions.forEach((pose,i)=>poses[operator+id+'_0'+(i+1)]=pose)
 }
 if(process.argv.includes('--setup'))return handoff(operator,name,config)
 const extract=facial(defs,poses)
 function features(id,...args){
  const layers=extract(id,...args)
  // Exclude neighbouring ink copied from a tilted chin into a mouth layer.
  for(const [index,coverage] of Object.entries(data[id].lipMask??{})){
   const layer=layers.find(l=>l.id==='lip_'+operator+id+'_'+index)
   for(let y=0;y<layer.h;y++)for(let x=0;x<layer.w;x++){
    const k=(y*layer.w+x)*4+3
    layer.data[k]=Math.round(layer.data[k]*Math.max(0,Math.min(1,coverage(x,y))))
   }
  }
  return layers
 }
 build({root,operator,settings:name+'设定',geometryFor:(id,src)=>geometry(data[id],src),
  underpaint:(id,part,x,y)=>data[id].underpaint?.(part,x,y)??true,
  matteFor:matte,faces:{poses,facial:features}})
}
