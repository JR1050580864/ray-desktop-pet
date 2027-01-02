'use strict'
// Left/right are screen coordinates. Each [first row, last row, first
// x, last x, direction] confines the search to one EXPOSED edge, excluding
// joints under hair, strap corners and the toe caps. Never filter the art.
const zones={
 A1:[
   [703,713,285,289,1],[740,761,294,299,1],[726,757,335,333,-1],
   [727,754,268,269,-1],[755,801,268,267,-1],[793,861,221,236,1],
   [802,866,267,277,-1],[615,675,128,117,1],[678,720,116,103,1]
 ],
 A2:[
   [644,667,241,248,1],[671,701,250,265,1],[647,690,318,325,-1],
   [647,681,326,349,1],[689,732,355,389,1],[734,775,390,413,1],
   [671,718,424,439,-1],[781,796,420,434,1],[796,866,434,485,1],
   [764,789,464,483,-1],[789,815,483,497,-1],[815,856,497,512,-1],
   [714,771,270,287,1],[713,772,331,341,-1],[801,847,290,302,1]
 ]
}
const clamp=x=>Math.max(0,Math.min(1,x))
function trace(id,src,map,alpha){
 const {width:w,data}=src,ref=alpha.slice(),owners=map.slice()
 for(const [a,b,x0,x1,side] of zones[id]){
   const rows=[]
   for(let y=a;y<=b;y++){
     const where=x0+(x1-x0)*(y-a)/(b-a),base=y*w
     // Recover the fractional crossing from the original matte. A second
     // high-contrast spike occasionally follows the line on a light shin.
     let best=Infinity,edge,ink
     for(let x=Math.round(where)-7;x<where+7;x++){
       const j=base+x
       if(ref[j]<104||ref[j-side]>=104)continue
       const p=x+(side<0?1:0)
       if(Math.abs(where-p)>=best)continue
       best=Math.abs(where-p)
       edge=p
       for(let h=-2;h<=2;h++)edge+=side*((h>=0?1:0)-ref[j+side*h]/255)
       ink=x
     }
     if(best>5)throw Error('Dagda '+id+' lost contour at '+where+', '+y)
     rows.push({edge,ink})
   }
   // Fit a short centred curve to the measured *coordinates*. Alpha is
   // supersampled on this curve. Do not smooth neighbouring colour pixels.
   const at=t=>rows[Math.max(0,Math.min(rows.length-1,t))].edge
   const curve=rows.map((r,i)=>(at(i-3)+3*at(i-2)+5*at(i-1)+6*at(i)+5*at(i+1)+3*at(i+2)+at(i+3))/24)
   for(let i=0;i<rows.length;i++){
     const y=a+i,base=w*y,{ink}=rows[i],mid=curve[i]
     const slope=.5*((curve[i+1]??mid)-(curve[i-1]??mid))
     const end=clamp(Math.min(i,rows.length-1-i)*.5)
     // Use the dark painted rim at this exact height for formerly
     // transparent locations, without borrowing colour from another part.
     let dark=base+ink
     for(let k=0;k<=2;k++){
       const p=base+ink+k*side
       if(ref[p]>128&&data[4*p+1]<data[4*dark+1])dark=p
     }
     for(let x=Math.floor(mid)-2;x<=Math.ceil(mid)+2;x++){
       let coverage=0
       for(let u=0;u<8;u++)
        coverage+=clamp(.5+side*(x+.5-mid-slope*((u+.5)/8-.5))/1.32)
       const j=base+x,old=ref[j]
       const next=Math.round(old+end*(255*coverage/8-old))
       const skin=id==='A2'&&((side===1&&x>327&&y>688&&y<871)||
         (side===-1&&x>=420&&y>=685&&y<857)||(x<295&&y<704&&y>671))
       if(next&&skin){
         const u=(x+.5-mid)*side,colour=side>0?[96,58,56]:[94,53,46]
         const interior=base+ink+side*3
         const weight=clamp((u-.33)/1.45)
         for(let c=0;c<3;c++){
           const value=colour[c]+(data[4*interior+c]-colour[c])*weight
           data[4*j+c]=Math.round(data[4*j+c]+end*(value-data[4*j+c]))
         }
       }else if(next&&old<225)for(let c=0;c<3;c++)data[4*j+c]=data[4*dark+c]
       alpha[j]=data[4*j+3]=next
       map[j]=next?owners[base+ink]:0
     }
   }
 }
}
module.exports={trace}
