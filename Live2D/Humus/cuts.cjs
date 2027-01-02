'use strict'
// All points are pixel coordinates on the approved full-resolution illustration.
// Later cuts replace the previous owner. Draw order is independent of cut order.
function cuts({width:W,height:H}){
 const map=new Uint8Array(W*H),solid=new Uint8Array(W*H),gap=new Uint8Array(W*H)
 const ids=Object.create(null),layers=[]
 function part(id,name,kind,pivot,parent=null,pad=12,step=8){
  if(ids[id])throw Error('Duplicate layer '+id)
  ids[id]=layers.push({id,name,kind,pivot,parent,pad,step})
  return ids[id]
 }
 function fill(buf,rank,v){
  if(v.length%2||v.length<6||!rank||!v.every(Number.isFinite))throw Error('Invalid cut '+v.slice(0,8))
  const ys=v.filter((_,i)=>i%2),end=Math.min(H,Math.ceil(Math.max(...ys)))
  for(let y=Math.max(0,Math.floor(Math.min(...ys)));y<end;y++){
   const line=[],py=y+.5
   for(let j=0,k=v.length-2;j<v.length;k=j,j+=2){
    const a=v[j+1],b=v[k+1]
    if((a>py)!==(b>py))line.push(Math.min(W,Math.max(0,Math.round(v[j]+(v[k]-v[j])*(py-a)/(b-a)))))
   }
   line.sort((a,b)=>a-b)
   for(let j=0;j<line.length;j+=2)buf.fill(rank,y*W+line[j],y*W+line[j+1])
  }
 }
 const cut=(key,v)=>fill(map,ids[key],v), white=v=>fill(solid,1,v),hole=v=>fill(gap,1,v)
 function finish(face){
  for(const {id,parent} of layers)if(parent&&!ids[parent])throw Error(id+' invalid parent '+parent)
  for(let i=0;i<map.length;i++)if(!map[i])map[i]=ids.body
  return {layers,map,ids,face,solid,gap}
 }
 return {part,cut,map,ids,white,hole,finish}
}
module.exports={cuts}
