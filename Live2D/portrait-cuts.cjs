'use strict'
const {cuts}=require('./Humus/cuts.cjs')
const {matte:paperMatte}=require('./Marcille/matte.cjs')
// Plate regions are measured on 408 x 272 review thumbnails. Cut lines below
// use the original 1536 x 1024 coordinates, before the padded canvas offset.
function plate(faceMarks,border,parts,highlights=[]){
 return function geometry(id,src){
   const {part,cut,white,finish,map}=cuts(src)
   const [cx,cy,r,chin,top,neck,shoulder,waist,hip,foot]=faceMarks
   const face={cx,cy,r,chin,top,neck,shoulder,waist,hip,foot}
   const included=new Uint8Array(map.length)
   const [l,t,w,h,path]=border
   const region=[l,t,...path.flat(),l,t+h].map(x=>x*src.width/408)
   const owner={}
   for(const [key,name,kind,pivot,parent,poly,pad] of parts){
     const step=['head','ear','fringe','hand','charm'].includes(kind)?3:kind==='hair'?5:8
     owner[key]=part(key,name,kind,pivot,parent,pad??(step===3?7:12),step)
   }
   cut('body',region)
   included.set(map)
   map.fill(owner.body)
   for(const [key,,,,,poly] of parts){
     if(poly?.length)cut(key,poly)
   }
   for(const v of highlights)white(v)
   const result=finish(face)
   // Several outer canthi are more than one nominal face radius from
   // the pivot. Back them up to the actual ear and side lock cuts.
   result.headOverlap=r+13
   for(let i=0;i<map.length;i++)if(!included[i])result.gap[i]=1
   return result
 }
}
// A polygon grazing a coloured contour can assign just one or two
// opaque texels to a distant layer. Extending paint from that island
// creates an entire triangular ghost when the layers move apart. Keep
// every source pixel, attaching only small, disconnected islands to
// the adjoining major piece. Detached bubbles / beads remain separate.
function joinSlivers(map,alpha,w,head){
 const n=map.length,labels=new Int32Array(n),q=new Int32Array(n)
 const sizes=[0],small=[],steps=[-1,1,-w,w,-w-1,-w+1,w-1,w+1]
 for(let i=0;i<n;i++){
  if(!alpha[i]||labels[i])continue
  const label=sizes.length,owner=map[i]
  let size=1
  q[0]=i;labels[i]=label
  for(let p=0;p<size;p++)for(const step of steps){
   const j=q[p]+step
   if(!alpha[j]||labels[j]||map[j]!==owner)continue
   labels[j]=label;q[size++]=j
  }
  sizes.push(size)
  if(size<=64&&(owner!==head||size===1))small.push(q.slice(0,size))
 }
 // Do a second pass for islands that touched a second tiny fragment.
 for(let pass=0;pass<2;pass++)for(const island of small){
  const owner=map[island[0]],byPiece=new Map()
  if(sizes[labels[island[0]]]>64)continue
  for(const i of island)for(const step of steps){
   const j=i+step
   if(alpha[j]<64||map[j]<=owner||sizes[labels[j]]<=64)continue
   const weight=step===1||step===-1||Math.abs(step)===w?2:1
   const item=byPiece.get(labels[j])??{j,weight:0}
   item.weight+=weight;byPiece.set(labels[j],item)
  }
  const target=[...byPiece.values()].sort((a,b)=>b.weight-a.weight)[0]
  if(target?.weight>=2)for(const i of island){map[i]=map[target.j];labels[i]=labels[target.j]}
 }
}
function matte(id,src,cuts,window={paper:[253,253,253],right:746,top:1}){
 const {width:w,height:h,data:d}=src
 const owners=cuts.map.slice(),paint=Buffer.from(d)
 const a=paperMatte(id,src,cuts,window)
 // Pale printed folds, boots, glass glints and the bubble interiors have
 // low-contrast edges. Gaps between dark hair, straps or spokes stay clear.
 const n=w*h,seen=new Uint8Array(n),q=new Int32Array(n)
 for(let i=0;i<n;i++){
  if(seen[i]||a[i]||cuts.gap[i])continue
  let size=1,edges=0,total=0,outer=false
  seen[i]=1;q[0]=i
  for(let k=0;k<size;k++)for(const j of [q[k]-w,q[k]+w,q[k]-1,q[k]+1]){
   if(j<0||j>=n||cuts.gap[j]){outer=true;continue}
   if(a[j]){edges++;total+=255-Math.min(d[j*4],d[j*4+1],d[j*4+2]);continue}
   if(!seen[j]){seen[j]=1;q[size++]=j}
  }
  if(!outer&&size<2200&&total<edges*111&&!(size>26&&cuts.paperGap?.(i%w,Math.floor(i/w))))for(let k=0;k<size;k++){
   for(const j of [q[k],q[k]-1,q[k]+1,q[k]-w,q[k]+w,q[k]-w+1,q[k]-w-1,q[k]+w-1,q[k]+w+1]){
    if(j!==q[k]&&!a[j])continue
    for(let c=0;c<3;c++)d[j*4+c]=paint[j*4+c]
    a[j]=d[j*4+3]=255
    cuts.map[j]=owners[j]
   }
  }
 }
 joinSlivers(cuts.map,a,w,cuts.ids.head)
 return a
}
module.exports={plate,matte}
