'use strict'
// The two rat tails run over a dark coat and a stone ledge. A polygon
// captured patches of both surfaces. Trace the pink ridge on every row,
// separate the ink and replace what the tail actually occludes.
const {part,read,write,mix,clamp}=require('../Amiya/face.cjs').tools
const spines={
 A1:[[588,425],[602,428],[620,436],[640,452],[650,463],[661,484],[671,503],[681,518],[700,534],[721,543],[740,546],[753,547],[761,546],[780,543],[799,536],[820,522]],
 A2:[[570,396],[584,397],[602,402],[618,401],[630,396],[640,388],[650,375],[660,365],[670,357],[690,348],[710,343],[730,343],[743,345],[756,349],[770,355],[780,362],[790,373],[795,379],[799,387],[801,393],[803,398]]
}
function center(points,y){
 for(let j=1;j<points.length;j++)if(y<=points[j][0]){
  const [a,x]=points[j-1],[b,u]=points[j]
  return x+(u-x)*(y-a)/(b-a)
 }
 return points.at(-1)[1]
}
function lift(id,src){
 const standing=id==='A1',points=spines[id]
 const layer=standing?part('tail','objects left 2',417,580,142,252):part('tail','objects left 2',331,562,90,250)
 Object.assign(layer,{kind:'tail',parent:'coat',step:3,pivot:standing?[425,589]:[396,572],visiblePixels:0,paddingPixels:0})
 const src0={width:src.width,data:Buffer.from(src.data)}
 const {map,ids}=src.cuts
 const ground=(x,y)=>read(src0,x,y)
 const alpha=(x,y)=>src0.data[4*(x+y*src.width)+3]/255
 for(let y=points[0][0];y<=(standing?823:803);y++){
  const c=Math.round(center(points,y))
  if(standing&&y>=756){
   for(let x=c-5;x<=c+5;x++){
    if(!alpha(x,y))continue
    write(layer,x,y,ground(x,y),alpha(x,y));layer.visiblePixels++
    map[x+src.width*y]=0
   }
   continue
  }
  let a=1e5,b=-1
  for(let x=c-11;x<=c+11;x++){
   const [r,g,blue]=ground(x,y)
   if(!alpha(x,y))continue
   if(standing?r>=75&&r-g>=10&&blue-g>=5:r-g>=(y>=797?11:16)&&r-blue>=9&&r>=75){
    a=Math.min(a,x);b=Math.max(b,x)
   }
  }
  if(b<a)continue
  if(standing&&y>=750){a=544;b=549}
  const pad=y>797&&!standing?3:2
  // Continue the ledge break behind the moving strand. Sample both sides
  // of the crease in their own row, never from the tail or the old cut.
  const left=ground(a-pad-1,y)
  const right=ground(b+pad+1,y)
  for(let x=a-pad;x<=b+pad;x++){
   const k=x+src.width*y
   const ink=ground(x,y),distance=Math.max(a-x,x-b,0)
   let bg=mix(left,right,clamp((x-a+pad)/(b-a+pad*2)))
   let coverage=1
   if(!standing&&y>=646&&y<=751){
    const stone=clamp((x-(y<682?362-.36*(y-660):354-.043*(y-682)))/6+.5)
    const ledge=clamp(748.6-.105*(x-350)-y)
    const face=y>=735&&y<=750?mix(ground(357,752),ground(357,740),ledge):right
    const edge=clamp(Math.min((x-a+pad+1)/(pad+1),(b+pad+1-x)/(pad+1)))
    bg=mix(bg,mix(left,face,stone),.52*edge*clamp((y-646)/6)*clamp((752-y)/6))
   }
   if(standing&&y>=747){
    coverage=clamp(751.5+(x-543)*.51-y)
    bg=coverage<1?[42,41,49]:[59,57,64]
    if(!alpha(x,y))continue
   }
   const pigment=ink[0]-ink[1]
   const edge=distance===0?1:distance===1?.62:.15
   let opacity=distance===0?1:Math.max(0,Math.min(edge,(pigment-2)/(standing?15:26)))
   if(standing&&y>=750&&x>=543&&x<=550){
    opacity=alpha(x,y)
    if(x===543||x===550)opacity*=.26
   }else if(distance>0&&ink[0]<bg[0]&&ink[1]<bg[1]){
    opacity=Math.max(opacity,edge*clamp((bg[1]-ink[1])/19))
   }
   if(opacity>.006){
    const paint=opacity===1||coverage<.95||standing&&y>=750?ink:mix(bg,ink,1/opacity)
    write(layer,x,y,paint,opacity);layer.visiblePixels++
   }
   write(src,x,y,bg,coverage)
   if(!coverage)map[k]=0
   else if(standing&&y>640)map[k]=ids.coat
   else if(!standing&&y>680)map[k]=ids.support
  }
 }
 return layer
}
module.exports={lift}
