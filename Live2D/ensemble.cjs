'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {matte:extract}=require('./portrait-cuts.cjs')
const root=path.resolve(__dirname,'..')
const digest=data=>crypto.createHash('sha256').update(data).digest('hex')
function handoff(operator,name,config){
 const dir=path.join(root,name+'设定')
 const index=fs.readFileSync(path.join(root,'预览','人气前五-服设与表情-二审.json'))
 if(digest(index)!=='01539792ebca949b39aa2e4d6888137b87e58922bde64745c26180c7bac43a3b')throw Error('Review manifest changed')
 const person=JSON.parse(index).people.find(p=>p.name===name)
 const check=(p,sha256)=>{
  const file=path.basename(p)
  if(digest(fs.readFileSync(path.join(dir,file)))!==sha256)throw Error('Review mismatch '+p)
  return {file,sha256}
 }
 const reference=check(person.reference,person.sha256),skins={}
 for(const item of person.candidates){
  const {id,expressions:labels,rects}=item,spec=config[id]
  if(!spec?.contact?.grip||!Number.isFinite(spec.contact.waistX)||!spec.origin||!spec.size)throw Error('Missing measurements '+operator+id)
  const art=check(item.file,item.sha256)
  const keys=labels.map((_,i)=>operator+id+'_'+String(i+1).padStart(2,'0'))
  if(!rects||rects.length!==keys.length||keys.length!==6)throw Error('Expression mapping '+id)
  skins[id]={name:item.name,mirror:false,...spec,...art,source:item.source,
    version:Number(art.file.match(/-v(\d+)/)[1]),expressions:{...art,rects},keys,labels}
 }
 const approved={operator,name,approval:['../预览/人气前五-服设与表情-确认记录.md','直接确认全部通过，进入Live2D 制作'],reference,skins}
 fs.writeFileSync(path.join(dir,'正式设定.json'),JSON.stringify(approved,null,2)+'\n')
 return approved
}
// Construct vertical sections from the measured canthi, iris and lid tilt.
// On foreshortened or partly covered eyes supply the exposed curves directly.
function eye(cx,cy,rx,ry,leftX,rightX,slope=0,arch,ink){
 const mid=x=>cy+slope*(x-cx)
 const span=rightX-leftX
 const X=t=>Math.round(leftX+t*span)
 const curve=[0,.14,.32,.51,.69,.86,1].map(t=>{
  const x=X(t),k=Math.sin(t*Math.PI)**.68,y=mid(x)-.19*ry
  const u=y-.62*ry*k,d=y+1.01*ry*k
  return [x,u-1.3-.51*ry*k,u,d,d+1.45]
 })
 const brow=[.13,.32,.57,.82].map(t=>{
  const x=X(t),y=mid(x)-ry*(1.88+.35*Math.sin(t*Math.PI))
  return [x,y-1.6,y+1.7]
 })
 return {iris:[cx,cy,rx,ry,slope,-slope*.52],arch:arch??brow,ink:ink??curve}
}
function matte(id,src,cuts){
 return extract(id,src,cuts,{paper:[253,253,253],right:src.width-1,top:1})
}
module.exports={handoff,eye,matte}
