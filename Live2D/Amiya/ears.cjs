'use strict'
const {curve,ease,mix}=require('./legs.cjs')
// [row, screen-left edge, screen-right edge] measured on the original art.
// Each rim meets the hood or hair on a different row. Never key a highlight
// inside a closed contour against the paper (notably A2 and B).
const shapes={
 A1:[
  {end:[227,211],pts:[
   [11.4,378.3,378.5],[12,377.4,379.4],[18,376.6,381.2],[32,375.4,385.3],
   [53,373.3,391.6],[74,371.5,398.5],[95,369.8,405.6],[109,369.4,410.4],
   [123,369.8,414.7],[137,371.9,419],[151,375.3,422],[165,380.1,423.4],
   [179,386,424.5],[193,392,425.6],[207,397.4,426.4],[217,400.5,427.5],[227,402.7,429]]},
  {end:[223,239],pts:[
   [73.3,654.6,654.8],[74,653.2,655.2],[80,645.8,653.1],[101,620.6,643.3],
   [122,595.9,632.7],[143,572.6,622.2],[157,558.2,615.4],[171,545.7,608],
   [185,533.9,598.2],[192,529.4,591.3],[199,525.5,583.4],[206,521.8,574],
   [213,518.9,563.8],[220,514.7,552.7],[226,511.1,546.3],[239,501,533.2]]}
 ],
 A2:[
  {end:[233,220],pts:[
   [56.5,495.6,495.8],[57,494.9,496.5],[63,493,498.2],[77,489,500.7],
   [98,484.3,504.8],[119,480.4,509.6],[133,478.6,512.9],[147,478,515.8],
   [161,478.9,518],[175,481.1,519.3],[189,483.8,519.7],[203,487.6,519.7],
   [217,491.8,519.7],[226,494.1,520],[233,495.6,520.6]]},
  {end:[237,254],pts:[
   [130.5,719.1,719.4],[131,717.5,719.9],[137,707.8,717.1],[151,685.6,708.1],
   [172,651.6,693.7],[186,631,683.6],[193,621.7,678.6],[200,613.8,673.6],
   [207,607.6,668.3],[214,602.6,660.9],[221,598.3,651.7],[231,592.7,636.6],
   [237,589.5,627],[243,585.1,617.8],[250,583,609.1],[254,586,604.3]]}
 ],
 B:[
  {end:[299,278],pts:[
   [101.8,494.4,494.8],[103,492.8,496.1],[110,487.5,496.6],[120,481.5,496.8],
   [124,479.9,496.9],[126,479.1,499.5],[131,477,502.3],[136,475.2,501.8],
   [140,474.3,500.1],[144,474.2,497.3],[153,471.1,497.5],[164,467.3,497.5],
   [176,463,495.6],[184,460.1,495.2],[196,456.2,495.2],[212,451.5,495.4],
   [224,448.8,495.5],[239,447.1,494.5],[253,447.7,492.4],[267,450.2,490.7],
   [281,454.2,489.3],[295,459.2,489.2],[299,460.8,489.3]]},
  {end:[280,304],pts:[
   [186.3,713.5,714.3],[187,709.6,716.3],[189,706.2,716.9],[191,698.9,716.9],
   [196,695.1,715.4],[200,688.3,713.2],[208,678.5,707.2],[216,669.5,698.1],
   [224,658.9,690.5],[232,647.2,684],[239,635.8,678.2],[246,622.6,672.5],
   [253,608.7,666.7],[260,594.9,660.9],[268,582.8,653.3],[274,574.9,647.1],
   [280,568.9,639.6],[286,563.7,629.8],[295,557.9,612.2],[304,552,593.7]]}
 ]
}
function refine(id,source,src,alpha){
 const w=src.width,paint=source.data,trim=new Uint8Array(alpha.length)
 const paths=shapes[id]
 for(const [side,{pts,end}] of paths.entries()){
   const left=curve(pts.map(([y,x])=>[y,x])),right=curve(pts.map(([y,,x])=>[y,x]))
   const peak=pts[0][0]
   for(let y=Math.floor(peak)-1;y<=Math.max(...end);y++){
     const u=Math.max(peak,y),x0=left(u),x1=right(u)
     const upper=y<=end[0],lower=y<=end[1]
     const pendant=id==='B' && (side===0?y>=142&&y<=213:y>=208&&y<=216)
     const samples=Array.from({length:8},(_,i)=>{
       const v=Math.max(peak,y+(i-3.5)/8)
       return [left(v),right(v)]
     })
     const dx0=Math.hypot(1,left(u+.5)-left(u-.5))
     const dx1=Math.hypot(1,right(u+.5)-right(u-.5))
     // Stop on the two sides independently. Do not punch through a hood
     // or a dangling ornament when cleaning the silhouette of the ear.
     const from=upper?Math.floor(x0)-4:Math.max(Math.ceil(x0)+2,Math.floor(x1)-11)
     const to=!lower?Math.ceil(x0)+5:pendant?Math.floor(x1)-2:Math.ceil(x1)+4
     for(let x=from;x<=to;x++){
       const n=y*w+x
       const l=(x-x0)/dx0,r=(x1-x)/dx1,d=Math.min(l,r)
       const v=samples.reduce((s,[a,b])=>s+ease(-1.18,1.18,(x-a)/dx0)*ease(-1.18,1.18,(b-x)/dx1),0)/8
       const a=Math.round(v*255*ease(peak-.9,peak+.55,y))
       const atRim=l<r
       const edge=id==='B'?(atRim?[228,166,134]:[183,112,98]):
                  atRim?[111,76,69]:[81,51,52]
       const keep=ease(.03,1.15,d)
       for(let j=0;j<3;j++)src.data[4*n+j]=a?Math.round(mix(edge[j],paint[4*n+j],keep)):0
       src.data[4*n+3]=alpha[n]=a
       if(a)trim[n]=side+1
     }
   }
 }
 function assign(map,layers){
   const rank=key=>layers.findIndex(l=>l.id===key)+1
   const ears=[0,rank('earL'),rank('earR')]
   const tassel=rank('tasselL')
   for(let n=0;n<w*310;n++){
     if(!trim[n])continue
     if(id==='B'&&map[n]===tassel&&n/w>=142&&n/w<214)continue
     map[n]=ears[trim[n]]
   }
 }
 function outsideRoot(part,x,y){
   return (part==='hood'||part==='mane'||part==='head'||part==='crown')&&!!trim[x+y*w]
 }
 return {assign,outsideRoot}
}
module.exports={refine}
