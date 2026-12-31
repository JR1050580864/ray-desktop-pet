'use strict'
// Centre of the ink on the two approved plates (integer pixel centres).
// Each edge starts at a different overlap with the coat and emerges onto
// the paper at "clear". Do not interpolate across the ankle jewellery.
const specs={
 A1:{
  top:[
   [[1054,356.9],[1068,358.2],[1084,358.7],[1096,358.1],[1107,357.1]],
   [[925,449.7],[945,446.7],[974,441.4],[1007,435.5],[1035,431.2],[1068,427.2],[1098,424.5],[1112,423.3]],
   [[946,489.5],[971,491.1],[1005,494.6],[1032,496.9],[1060,498.5],[1080,499.0],[1095,498.7]],
   [[947,587.8],[975,582.5],[1010,575.1],[1036,569.8],[1064,565.5],[1086,564.1],[1100,564.4]]
  ],
  clear:[1113,1121,1107,1113],end:[1497,1502,1497,1494],
  // horizontal positions, viewer's left to right
  knots:[
   [1115,355.7,422.9,499.5,565.4],[1125,354.5,421.4,501.2,566.2],
   [1135,353,418.5,503.4,567.4],[1155,348.5,412.2,508.9,572.1],
   [1175,341.9,407.4,512.7,577.7],[1195,335.8,404.6,514.8,582.6],
   [1215,330.8,403.3,515.5,587],[1235,327.6,402,516.3,589.8],
   [1255,326,399.7,518.3,590.7],[1275,326.1,396,521.5,590.3],
   [1295,326.9,391.6,525.2,588.6],[1315,328.3,387.3,529,586.9],
   [1335,329.4,383.2,532.1,585.2],[1355,330.9,379.6,535.1,583.5],
   [1375,331.9,376.7,537.6,582.1],[1395,332.8,374.4,539.7,580.7],
   [1415,333.3,372.9,541.4,579.9],[1435,333.6,372.2,542.4,579.6],
   [1445,333.5,371.8,542.6,579.5],[1465,333,371.7,542.5,580.4],
   [1475,332.5,372.4,541.6,581.5],[1485,330.5,373.5,540.2,583.3],
   [1495,328.2,375.3,538.4,585.3],[1503,327.6,375.6,538.6,586.9]
  ],
  cuff:[
   [[1446,333.3],[1448,330.8],[1450,329.3],[1453,327.8],[1455,328.1],[1460,329.7],[1462,333.1]],
   [[1446,371.8],[1449,374.2],[1452,375.6],[1454,375.8],[1457,374.8],[1461,371.9],[1463,371.6]]
  ]
 },
 A2:{
  top:[
   [[916,438.1],[933,436.6],[949,434.7],[960,432.9],[974,429.4],[984,425.6]],
   [[825,540.5],[856,530.1],[902,514.3],[939,501.9],[966,493.1],[982,487.4]],
   [[851,566.9],[877,566.2],[911,566.2],[940,566.7],[963,566.5],[984,566.0]],
   [[853,651.7],[879,644.9],[920,634],[945,628.2],[962,624.9],[979,623.0]]
  ],
  clear:[991,993,993,991],end:[1318,1315,1322,1315],
  knots:[
   [991,422.8,484.2,565.4,622.6],[1001,418.6,479.6,565.8,622.3],
   [1006,416.2,477.1,566.4,622.4],[1026,405.5,465.9,570.3,623.8],
   [1046,393.6,456.8,573.8,628.1],[1066,383.3,450.9,574.4,633.3],
   [1086,375.4,445.8,574.1,637.4],[1106,370.6,439.9,574.4,639.1],
   [1126,367.7,432.2,576.7,638.5],[1146,365.6,423.9,579.6,636.2],
   [1166,364.1,416,582.6,633.3],[1186,362.3,408.4,585.5,630.4],
   [1206,360.1,401.5,587.8,627.7],[1226,357.6,395.3,589.3,625.3],
   [1246,354.6,389.8,590.3,623.3],[1266,350.9,385.9,590.3,622],
   [1291,344.9,383.4,587.6,621.6],[1301,341.8,382.6,585.4,621.9],
   [1311,338.1,382.8,582.6,623.3],[1316,337.5,383.1,581.8,623.8],
   [1323,336,383.1,581.7,624.2]
  ],
  cuff:[
   [[1269,350.2],[1270,347.2],[1272,345.1],[1276,343.8],[1279,343.9],[1282,345],[1284,347],[1287,346]],
   [[1271,385.3],[1274,384.9],[1277,387.4],[1280,388.4],[1282,388.2],[1285,386.8],[1289,383.6]]
  ]
 }
}
const clamp=t=>Math.min(1,Math.max(0,t))
const mix=(a,b,t)=>a+(b-a)*t
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
function curve(points){
 const slopes=points.map(([y,x],i)=>{
   const [u,l]=points[i-1]||points[i],[v,r]=points[i+1]||points[i]
   const a=(x-l)/(y-u),b=(r-x)/(v-y)
   if(!i||i===points.length-1)return (r-l)/(v-u)
   // Limit overshoot at a discontinuity in the cut of the ankle band.
   return a*b<=0?0:Math.sign(a)*Math.min(Math.abs((r-l)/(v-u)),2*Math.abs(a),2*Math.abs(b))
 })
 return y=>{
   let j=1
   while(j<points.length-1&&y>points[j][0])j++
   const [u,l]=points[j-1],[v,r]=points[j],h=v-u,t=(y-u)/h
   return l+(r-l)*t*t*(3-2*t)+h*t*(1-t)*((1-t)*slopes[j-1]-t*slopes[j])
 }
}
function contours(id){
 const spec=specs[id]
 return spec.top.map((top,k)=>{
   const cuff=spec.cuff[k]||[]
   const points=top.concat(spec.knots.map(p=>[p[0],p[k+1]]),cuff).sort((a,b)=>a[0]-b[0])
   return {edge:curve(points),start:points[0][0],clear:spec.clear[k],end:spec.end[k],
      side:k<2?'L':'R',sign:k%2?-1:1,cuff:y=>cuff.length&&y>=cuff[0][0]&&y<=cuff.at(-1)[0]}
 })
}

// Replace only the antialias band. The RGB at fractional coverage must
// describe fabric, never the baked white paper or the blue coat behind it.
function refine(id,source,src,alpha){
 const {width:w,data}=src, ink=source.data
 const lines=contours(id)
 function row(line,y,put){
   const {edge,sign}=line,c=edge(y),metal=line.cuff(y)
   const samples=Array.from({length:8},(_,i)=>edge(y+(i-3.5)/8))
   const inner=4*(y*w+Math.round(c+sign*2))
   const warm=clamp((ink[inner]-ink[inner+2]-9)/65)
   const shade=metal?[22,34,41]:[39+warm*40,31+warm*22,37+warm*8]
   for(let x=Math.floor(c)-6;x<=Math.ceil(c)+6;x++){
     const d=(x-c)*sign
     if(d>1.55)continue
     const a=samples.reduce((s,p)=>s+ease(-1.44,1.44,(x-p)*sign),0)/8
     const i=4*(x+y*w)
     // Keep the warm grazing light and all fully covered paint.
     const t=ease(.2,1.42,d)
     const color=shade.map((v,j)=>Math.round(mix(v,ink[i+j],t)))
     put(x,Math.round(255*a),color)
   }
 }
 // Do the exposed outline before the layer split so both PSD and player
 // have the same coverage and no orphaned slivers on adjacent panels.
 for(const l of lines)for(let y=l.clear;y<=l.end;y++)row(l,y,(x,a,rgb)=>{
   const i=y*w+x
   alpha[i]=data[4*i+3]=a
   if(a)data.set(rgb,4*i)
 })
 // Over the blue lining, preserve the opaque composite. Reassign the narrow
 // overlapping strip and extend the backing before the foreground is cut.
 function assign(map,layers){
   const index=name=>layers.findIndex(l=>l.id===name)+1
   for(const l of lines){
     const leg=index('leg'+l.side),rear=index('rear'+l.side)
     for(let y=l.start;y<=l.end;y++){
       const c=l.edge(y)
       for(let x=Math.floor(c)-7;x<=Math.ceil(c)+7;x++){
         const i=x+y*w
         if(!alpha[i])continue
         if(y>=l.clear && (x-c)*l.sign>=-3)map[i]=leg
         else if(map[i]===leg||map[i]===rear)map[i]=(x-c)*l.sign>=0?leg:rear
       }
     }
   }
 }
 function overlap(pieces){
   for(const l of lines){
     const p=pieces.find(t=>t.id==='leg'+l.side)
     for(let y=l.start;y<l.clear;y++)row(l,y,(x,a,rgb)=>{
       const u=x-p.x,v=y-p.y
       if(u<0||u>=p.w||v<0||v>=p.h)throw Error('leg outline exceeds '+id+' '+p.id)
       const i=4*(u+v*p.w),t=ease(l.start,l.start+6,y)
       p.data[i+3]=Math.round(mix(p.data[i+3],a,t))
       if(a)for(let j=0;j<3;j++)p.data[i+j]=Math.round(mix(p.data[i+j],rgb[j],t))
     })
   }
 }
 function behindHem(part,x,y){
   // The old flood-fill propagated the last row of the blue coat down
   // inside the leg. It remained visible through the new fractional rim.
   if(part!=='rearL'&&part!=='rearR')return false
   const left=lines[part==='rearL'?0:2],right=lines[part==='rearL'?1:3]
   const y0=Math.min(left.clear,right.clear)
   if(y<y0)return false
   const start=left.edge(y),end=right.edge(y)
   return x>=start-3 && x<=end+3 && y>=(x<(start+end)*.5?left.clear:right.clear)
 }
 return {assign,overlap,behindHem}
}
module.exports={contours,refine,curve,ease,mix}
