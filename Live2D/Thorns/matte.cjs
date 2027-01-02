'use strict'
const {matte:extract}=require('../ensemble.cjs')
const {cuts:draw}=require('../Humus/cuts.cjs')
// Highlight interiors have the same RGB as the paper. Work on the full-size
// plate so these regions remain tied to the armoured sleeve, case and coat.
const zones={
 A1:[[304,250,327,179,351,184,351,305,324,326,304,326],[375,267,401,261,408,289,380,303],[379,298,405,292,418,355,385,365]],
 A2:[[342,260,355,182,388,183,391,294,345,319],[53,404,95,381,114,376,132,376,130,453,122,504,44,489],[432,464,454,452,493,528,447,563]],
 C1:[[638,690,647,671,759,773,725,764]],
 D1:[[203,476,267,448,276,544,213,601],[250,464,266,421,260,474,223,550,214,601,208,582,224,514],[426,543,525,544,528,759,454,783,428,775],[189,486,237,446,233,519,207,589,161,628],[141,695,243,709,233,764],[328,354,382,351,401,412,329,437],[68,186,68,195,61,192,65,178]],
 D2:[[10,385,607,385,608,388,10,388],[40,425,90,425,90,433,40,433],[497,424,646,424,661,435,498,435]],
 E1:[[274,260,306,167,394,190,442,204,421,358,306,372,249,451,216,445],[202,487,302,355,355,398,354,481,261,512,178,528],[407,358,470,329,479,367,436,376]]
}
// Keep the top matte's true coverage. Extruding any opaque backing under
// a translucent strand or a one-pixel gap would brighten its outline.
let edge
function underpaint(id,part,x,y){
 return edge.alpha[y*edge.width+x]===255
}
const looseHair={A1:138,A2:140,B1:143,C1:309,D1:142,D2:151,E1:141}
function matte(id,src,cuts){
 const {width:w,data:d}=src
 const mark=draw(src)
 for(const poly of zones[id]??[])mark.white(poly)
 const {solid}=mark.finish({})
 // A penumbra may run all the way to the silhouette. Keep bright pixels
 // only within the opaque contour, using a flood fill from the outside.
 const flood=new Uint8Array(cuts.map.length),q=[0]
 flood[0]=1
 for(let k=0;k<q.length;k++){
   for(const offset of [-1,1,w,-w]){
     const i=q[k]+offset,j=i*4
     if(i<0||i>=flood.length||flood[i])continue
     if(!cuts.gap[i]&&Math.min(d[j],d[j+1],d[j+2])<243)continue
     flood[i]=1;q.push(i)
   }
 }
 for(let i=0;i<cuts.map.length;i++)if(solid[i]&&!flood[i])cuts.solid[i]=1
 if(id==='D1'){
   for(let y=266;y<283;y++)for(let x=528;x<554;x++)cuts.gap[y*w+x]=1
 }
 const paint=Buffer.from(d),owners=cuts.map.slice()
 const alpha=extract(id,src,cuts)
 const set=(i,a,clr)=>{
   alpha[i]=d[4*i+3]=Math.max(0,Math.min(255,Math.round(a)))
   cuts.map[i]=alpha[i]?owners[i]:0
   for(let c=0;c<3;c++)d[4*i+c]=clr?.[c]??paint[4*i+c]
 }
 // Thin enclosed gaps among dark flyaways can be classified as skin glints.
 // Their white paper colour differs from both hair and the genuine glints.
 for(let y=id==='C1'?150:0;y<looseHair[id];y++)for(let x=id==='C1'?266:220;x<(id==='D2'?487:451);x++){
   const i=y*w+x,j=i*4
   if(!alpha[i]||cuts.solid[i])continue
   const value=Math.min(paint[j],paint[j+1],paint[j+2])
   const lock=[cuts.ids.fringe,cuts.ids.rearL,cuts.ids.lockL].includes(cuts.map[i])
   // Preserve the cool blue ear jewellery and B1's silver hair highlights.
   if(lock&&value>146&&Math.abs(paint[j]-paint[j+2])<24&&(id!=='B1'||value>225)){
     const a=Math.max(0,Math.min(1,(250-value)/198))
     set(i,a*255,[0,1,2].map(c=>Math.max(0,Math.min(255,252+(paint[j+c]-252)/Math.max(a,.01)))))
   }
   else if(value>=244&&Math.abs(paint[j]-paint[j+2])<=6)set(i,0)
   else if(value>99&&Math.abs(paint[j]-paint[j+2])<17&&[i-1,i+1,i-w,i+w].some(k=>!alpha[k]||paint[4*k]>241)){
     const a=Math.min(1,(255-value)/201)
     set(i,255*a,[0,1,2].map(c=>Math.max(0,255+(paint[j+c]-255)/a)))
   }
 }
 if(id==='D1'){
  // Recover the translucent orbit from the printed paper itself instead of
  // turning the spaces between its rings into an opaque triangular backing.
  const orbit=draw(src)
  orbit.white([141,343,156,152,184,1,224,1,222,177,207,197,207,218,193,231,195,253,188,293,182,316,161,348,136,374])
  orbit.white([129,540,142,421,157,404,180,374,176,405,147,470])
  const band=orbit.finish({}).solid
  for(let y=0;y<=540;y++)for(let x=25;x<225;x++){
   const i=y*w+x,j=i*4
   const arc=band[i]||(x<139&&y>197&&y<361)
   if(!arc)continue
   if(x<139&&[[68,222,11,16],[90,250,16,21],[113,288,24,15],[85,316,21,12],[94,343,18,10]].some(([u,v,a,b])=>Math.hypot((x-u)/a,(y-v)/b)<1))continue
   const delta=254-Math.min(paint[j],paint[j+1],paint[j+2])
   if(delta<5)set(i,0)
   else if(delta<111)set(i,Math.min(210,delta*2.3),[149,155,183])
  }
 }
 // The two chromed rails taper to white at the left. Restore coverage from
 // the adjacent printed metal, keeping the fade and allowing a dark desktop.
 if(id==='E1')for(const [a,b] of [[205,222],[527,543]])for(let y=a;y<=b;y++)for(let x=8;x<86;x++){
   const i=y*w+x,j=4*(y*w+70)
   if(Math.min(...paint.subarray(j,j+3))<248)set(i,255*Math.max(0,Math.min(1,(x-10)/12)),x<20?paint.subarray(j,j+3):undefined)
 }
 edge={alpha,width:w}
 return alpha
}
module.exports={matte,underpaint}
