'use strict'
// Coordinates stay on the approved sheet until all mattes and cut lines agree.
const windows={
 A1:{paper:[254,254,254],top:1,right:486},
 A2:{paper:[254,254,254],top:1,right:910},
 B1:{paper:[254,254,254],top:1,right:472}
}
// White-metal glints are as bright as the sheet. Mark the real apertures
// on the approved plate, then grow them to the inside of their ink contours.
// Keep every other enclosed light region, regardless of its size/contrast.
const openings={
 A1:[[220,168],[72,220],[225,378],[248,339],[106,353],[261,386],
     [143,256],[142,258],[139,266],[138,268],
     [228,522],[88,414],[413,461],[414,467],[415,471],[423,509],[203,655],
     [77,896],[385,375]],
 A2:[[427,76],[606,96],[302,96],[431,110],[311,113],[406,58],
     [403,225],[407,244],[389,272],[398,495],[404,525]],
 B1:[[172,95],[198,133],[133,540]]
}
// Narrow inlets between dark tufts can be less than a pixel wide. Their
// paper coverage survives a flood fill. Sample the ink on the same lock.
function fibers(id,x,y){
 if(id==='A1')return y>=142&&y<=196&&(
   x>=259&&x<=289&&y>159||x>=281&&x<=294&&y>=181&&y<193||
   x>=354&&x<=362&&y>=173||x>=346&&x<354&&y>=180||x>=363&&x<=374&&y>=173)
 if(id==='A2')return x>=300&&x<312&&y>87&&y<113||
   x>=325&&x<340&&y>=125&&y<=137||x>401&&x<422&&y>=81&&y<=102||
   x>=515&&x<=544&&y>=44&&y<87
 return x>=205&&x<=222&&y>=139&&y<154||x>=287&&x<=310&&y>=130&&y<156
}
function matte(id,{width:w,height:h,data:d},{map}){
 const {paper,top,right}=windows[id],n=w*h
 const alpha=new Uint8Array(n),dist=new Uint8Array(n),q=new Int32Array(n)
 const adjacent=[1,-1,w,-w],ring=[...adjacent,w-1,w+1,1-w,-w-1]
 for(let y=top;y<h-1;y++)for(let x=1;x<right;x++){
  if(id==='A2'&&(y>755||y>726&&x>60||x>864&&!(y>=91&&y<=137||y>=248&&y<=300)))continue
  if(id==='B1'&&x>=456&&(y<315||y>380))continue
  const i=y*w+x
  const j=i*4
  dist[i]=Math.max(...paper.map((c,k)=>Math.abs(d[j+k]-c)))
  if(dist[i]>13)alpha[i]=255
 }
 const seen=new Uint8Array(n),voids=new Uint8Array(n)
 for(const [x,y] of openings[id]){
  if(alpha[y*w+x])throw Error(id+' aperture is no longer white at '+x+','+y)
  voids[y*w+x]=1
 }
 for(let i=w;i<n-w;i++)if(!alpha[i]&&!seen[i]){
  let size=1,open=false
  seen[i]=1;q[0]=i
  for(let k=0;k<size;k++){
   const u=q[k]
   if(u<w||u>=n-w){open=true;continue}
   if(voids[u])open=true
   for(const s of adjacent){
    const j=u+s
    if(!alpha[j]&&!seen[j]){q[size++]=j;seen[j]=1}
   }
  }
  if(!open)
    for(let k=0;k<size;k++)alpha[q[k]]=255
 }
 const initial=alpha.slice()
 for(let i=w;i<n-w;i++)if(initial[i]&&dist[i]<24&&ring.some(s=>!initial[i+s])
   &&!ring.some(s=>dist[i+s]>36))alpha[i]=0
 seen.fill(0)
 for(let i=w;i<n-w;i++)if(alpha[i]&&!seen[i]){
  let size=1
  seen[i]=1;q[0]=i
  for(let k=0;k<size;k++)for(const s of ring){
    const j=q[k]+s
    if(alpha[j]&&!seen[j]){q[size++]=j;seen[j]=1}
  }
  if(size<8)for(let k=0;k<size;k++)alpha[q[k]]=0
 }
 const shape=alpha.slice(),near=[...ring]
 for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++)
    if(Math.max(Math.abs(x),Math.abs(y))>=2)near.push(y*w+x)
 for(let i=0;i<n;i++){
  if(alpha[i]&&dist[i]<213){
   const strand=fibers(id,i%w,i/w|0)
   const edge=ring.some(s=>!shape[i+s])
   if(edge||strand&&near.some(s=>!shape[i+s])){
    let hi=strand?197:93
    for(const s of strand?near:ring)hi=Math.max(hi,dist[i+s])
    const a=Math.min(1,dist[i]/hi)
    alpha[i]=a<.055?0:Math.round(255*a)
    if(alpha[i])for(let c=0;c<3;c++)d[4*i+c]=Math.min(255,Math.max(0,Math.round(paper[c]+(d[4*i+c]-paper[c])/a)))
   }
  }
  d[4*i+3]=alpha[i]
  if(!alpha[i])map[i]=0
 }
 return alpha
}
module.exports={matte}
