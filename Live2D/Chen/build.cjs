'use strict'
// Convert the approved drawing into registered texture fragments and PSD.
// Run from the project root: node Live2D/Chen/build.cjs
const fs=require('fs'),path=require('path'),crypto=require('crypto')
const {PNG}=require('pngjs'),{writePsdBuffer}=require('ag-psd')
const {W,H,N,classify}=require('./geometry.cjs')
const root=path.resolve(__dirname,'../../赤刃明霄陈设定')
const approved=JSON.parse(fs.readFileSync(path.join(root,'正式设定.json')))
for(const {file,sha256} of approved.sheets){
 const hash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')
 if(hash!==sha256.toLowerCase())throw Error('Changed approved art '+file)
}
const src=PNG.sync.read(fs.readFileSync(path.join(root,approved.front)))
if(src.width!==W||src.height!==H)throw Error('Check front dimensions')
const file=f=>path.join(__dirname,f)
const byte=v=>Math.max(0,Math.min(255,Math.round(v)))
const at=(x,y)=>x+W*y
const nb=[1,-1,W,-W,1+W,1-W,-1+W,-1-W]
function matte(d){
 // White-blue paper with slight sensor variation. Preserve final line ink
 // by unmixing the paper contribution in a narrow subpixel edge band.
 const bg=[244,244,254],dist=new Float32Array(N),a=new Uint8Array(N)
 for(let i=0;i<N;i++){
  let j=i*4
  dist[i]=Math.max(244-d[j],244-d[j+1],254-d[j+2],0)
  const x=i%W,y=Math.floor(i/W)
  // Guard pale specular highlights inside the face, shirt, hands and boots.
  a[i]=dist[i]>13||((x-514)**2+(y-201)**2<79**2)||((x-421)**2/23**2+(y-356)**2/32**2<1)||((x-611)**2/19**2+(y-354)**2/28**2<1)||y>327&&y<704&&x>448&&x<579?255:0
 }
 // Flood the paper before computing coverage. Very small negative islands
 // inside opaque outlines are painted glints, including the jaw and shoulders.
 const seen=new Uint8Array(N),q=new Int32Array(N)
 for(let i=0;i<N;i++){
  if(a[i]||seen[i])continue
  let tail=1;seen[i]=1;q[0]=i
  for(let k=0;k<tail;k++)for(let u of [1,-1,W,-W]){
   const z=q[k]+u
   if(z<0||z>=N||a[z]||seen[z])continue
   q[tail++]=z;seen[z]=1
  }
  if(tail<52)for(let k=0;k<tail;k++)a[q[k]]=255
 }
 const opaque=a.slice()
 for(let i=W+1;i<N-W-1;i++){
  if(!a[i])continue
  const x=i%W,y=Math.floor(i/W)
  if(x<65||x>825||y<7||y>1509){a[i]=0;continue}
  if(dist[i]>178)continue
  let count=0,high=0
  for(let u of nb){count+=!opaque[i+u];high=Math.max(high,dist[i+u])}
  if(!count)continue
  if(dist[i]<12){a[i]=0;continue}
  if(count>=7&&high<25){a[i]=0;continue}
  const opacity=Math.max(dist[i]/Math.max(82,high),dist[i]/245)
  if(opacity>=.973)continue
  for(let c=0;c<3;c++)d[i*4+c]=byte(bg[c]+(d[i*4+c]-bg[c])/opacity)
  a[i]=byte(opacity*255)
 }
 // Smooth only the coverage of each exposed boot outline, never the ink,
 // bindings or interior seams. Conserve the fractional position per row.
 for(const [center,start,end] of [[405,1105,1280],[609,1115,1280]])for(const sign of [-1,1]){
  const edges=[]
  for(let y=start;y<=end;y++){
   let x=center;while(a[at(x,y)]>0&&Math.abs(x-center)<76)x+=sign
   let u=0;for(let i=0;i<4;i++)u+=1-a[at(x-i*sign,y)]/255
   edges.push(Math.abs(x-center)+1-u)
  }
  for(let y=start+4;y<=end-4;y++){
   let k=y-start,v=0,t=0
   for(let i=-4;i<=4;i++){v+=edges[k+i]*(5-Math.abs(i));t+=5-Math.abs(i)}
   v/=t
   if(Math.abs(v-edges[k])>.65||v>65||v<12)continue
   for(let l=Math.floor(v)-1;l<=Math.ceil(v)+1;l++){
    const p=at(center+l*sign,y)
    if(!a[p]&&l<v)for(let c=0;c<3;c++)d[4*p+c]=d[4*(p-sign)+c]
    a[p]=byte((v-l)*255)
   }
  }
 }
 for(let i=0;i<N;i++){
  const x=i%W,y=i/W|0
  if(x<75||x>818||y<7||y>1508||y>1360&&(x<350||x>667)||y<83&&x>463&&x<566)a[i]=0
  d[4*i+3]=a[i]
 }
 return a
}
const alpha=matte(src.data), original=Buffer.from(src.data)
const facial=require('./face.cjs')(src)
const {order,map}=classify(src.data)
for(let i=0;i<N;i++)if(!alpha[i])map[i]=0
// Keep the joins under the crossing hand and the tip of the chin covered
// through the complete turn. Propagate only into higher z-order layers.
function carve(l){
 const {id,rank,pad}=l
 let x0=W,y0=H,x1=0,y1=0,count=0
 for(let i=0;i<N;i++)if(map[i]===rank){
  const x=i%W,y=Math.floor(i/W)
  x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);count++
 }
 if(!count)throw Error('Empty layer '+id)
 const x=Math.max(0,x0-pad-3),y=Math.max(0,y0-pad-3)
 const w=Math.min(W,x1+pad+4)-x,h=Math.min(H,y1+pad+4)-y
 const data=Buffer.alloc(w*h*4),queue=[],hide=[],steps=[-1,1,-w,w]
 const rankAt=j=>map[at(x+j%w,y+(j/w|0))]
 for(let j=0;j<w*h;j++){
  const k=at(x+j%w,y+(j/w|0))
  if(map[k]!==rank)continue
  data.writeUInt32LE(src.data.readUInt32LE(4*k),4*j)
  if(alpha[k]>155&&nb.some(u=>map[k+u]>rank))queue.push(j)
 }
 let last=0
 for(let r=1;r<=pad;r++){
  let stop=queue.length
  while(last<stop){
   const j=queue[last++]
   for(const diff of steps){
    const k=j+diff
    if(data[4*k+3]||rankAt(k)<=rank)continue
    const xx=x+k%w,yy=y+(k/w|0)
    if(id==='neck'&&(xx<492||xx>538||yy<242))continue
    if(id==='tail'&&(xx<242||yy<727||yy>795-.005*(xx-298)**2||yy<752-.0065*(xx-303)**2))continue
    if(id==='head'&&(xx<455||xx>575||yy>245))continue
    if(id==='stream'&&yy>323)continue
    if(id==='mane'&&yy>327)continue
    if(id==='legL'&&yy>1040&&xx<380)continue
    data.writeUInt32LE(data.readUInt32LE(j*4),k*4)
    data[k*4+3]=255
    hide.push(k);queue.push(k)
   }
  }
 }
 // Diffusion stays entirely behind occluders. Skin and neck get an extra
 // clean base so dark contours do not smear across the face when turning.
 for(const k of hide){
  const a=x+k%w,b=y+(k/w|0)
  if(id==='head'&&b<241&&a>455&&a<576){
   const u=Math.min(1,Math.abs(a-516)/64),t=Math.max(0,(209-b)/47)
   data[4*k]=byte(255-21*u-23*t);data[4*k+1]=byte(235-40*u-60*t);data[4*k+2]=byte(226-36*u-47*t)
  }
  if(id==='neck'&&b<279){
   data[4*k]=210;data[4*k+1]=148;data[4*k+2]=139
  }
 }
 for(let n=0;n<16;n++)for(let i=0;i<hide.length;i++){
  const j=hide[n%2?hide.length-i-1:i],m=4*j
  let sum=0,r=0,g=0,b=0
  for(let k of steps){
   const off=m+4*k
   if(!data[off+3])continue
   r+=data[off];g+=data[off+1];b+=data[off+2];sum++
  }
  if(sum){data[m]=byte(r/sum);data[m+1]=byte(g/sum);data[m+2]=byte(b/sum)}
 }
 if(id==='sideL'||id==='sideR'||id==='mane'||id==='fringe'){
  for(let j=0;j<w*h;j++){
   const xx=x+j%w,yy=y+(j/w|0),u=4*j
   if(xx<449||xx>581||yy<155||yy>270||!data[u+3])continue
   // A concealed skin-coloured edge would make a second hairline.
   if(data[u]>data[u+2]&&data[u]>121&&yy<266){
    if(id!=='mane')data[u+3]=0
    else{data[u]=40;data[u+1]=35;data[u+2]=68}
   }
  }
 }
 if(id==='neck'){
  for(let j=0;j<w*h;j++){
   const xx=x+j%w,yy=y+(j/w|0)
   if(xx<492||xx>538||yy<243||yy>281)continue
   // Extend exposed neck tones toward the jaw without duplicating its line.
   if(yy>=280&&map[at(xx,yy)]===rank)continue
   const dx=Math.abs(xx-517),u=Math.min(1,Math.max(0,(280-yy)/(5+.61*dx)))
   const v=u*u*(3-2*u)
   const edge=[170,104,103]
   const sample=4*at(Math.max(494,Math.min(537,xx)),280)
   for(let c=0;c<3;c++)data[4*j+c]=byte(original[sample+c]*(1-v)+edge[c]*v)
   data[4*j+3]=255
  }
 }
 if(id==='mane'){
  // The inner mass of hair backs the cheeks, jaw and root of the neck.
  for(let j=0;j<w*h;j++){
   const xx=x+j%w,yy=y+(j/w|0)
   if(map[at(xx,yy)]<=rank||((xx-516)/75)**2+((yy-217)/95)**2>1)continue
   const t=(1+Math.sin(xx*.28+Math.sin(yy*.041)*3.5))*.5
   data[4*j]=32+21*t;data[4*j+1]=29+20*t;data[4*j+2]=56+28*t;data[4*j+3]=255
  }
 }
 if(id==='tail'){
  // Reconstruct the tubular segment behind the glove in normalised local
  // cross-section coordinates. Both ends are sampled on unoccluded scales.
  function sample(xx,t){
   const top=xx<285?744:755,bot=xx<285?784:792
   const off=((Math.round(top+t*(bot-top))-y)*w+xx-x)*4
   return data.subarray(off,off+3)
  }
  for(let xx=251;xx<372;xx++){
   const u=Math.min(1,Math.max(0,(xx-253)/63))
   const top=755-.0056*(xx-300)**2,bot=795-.0049*(xx-298)**2
   for(let yy=Math.ceil(top);yy<bot;yy++){
    const t=(yy-top)/(bot-top),m=4*((yy-y)*w+xx-x)
    if(map[at(xx,yy)]===rank||map[at(xx,yy)]===0&&xx<336)continue
    const a=sample(251+xx%8,t),b=sample(311+xx%10,t)
    for(let c=0;c<3;c++)data[m+c]=byte(a[c]*(1-u)+b[c]*u)
    data[m+3]=255
   }
  }
 }
 if(id==='head'){
  // Ink the actual cut at the chin, not the fixed surface of the neck.
  for(let j=0;j<w*h;j++){
   const xx=x+j%w,yy=y+(j/w|0)
   if(yy>=240&&yy<265&&(xx<487||xx>=547)&&xx>460&&xx<566){
    const left=yy<=247?471.6+(yy-239)*.55:476+(yy-247)*.75+.012*(yy-247)**2
    const right=yy<249?559.5-(yy-239)*.44:555.1-(yy-249)*1.02-.012*(yy-249)**2
    const coverage=xx<487?xx+1.1-left:right-xx+.35
    if(coverage<=0)data[j*4+3]=0
    else if(coverage<1.7){
     const edge=[138,81,79],f=Math.min(1,Math.max(0,(coverage-.75)/1.3))
     const k=xx<487?j+3:j-3
     for(let c=0;c<3;c++)data[j*4+c]=byte(mixColor(edge[c],data[4*k+c],f))
     data[j*4+3]=byte(255*coverage)
    }
   }
   if(xx<486||xx>=547||yy<253||yy>281)continue
   const boundary=279.05-17.2*Math.pow(Math.abs(xx+.5-517.35)/26,1.17)
   const d=boundary-yy
   if(d<2.1&&d>0){
    const edge=[118,66,65],f=Math.min(1,Math.max(.04,(d-.86)/1.29))
    for(let c=0;c<3;c++)data[j*4+c]=byte(mixColor(edge[c],data[4*(j-2*w)+c],f))
    data[j*4+3]=byte(255*d)
   }else if(d<=0)data[j*4+3]=0
  }
  for(let j=0;j<w*h;j++){
   const xx=x+j%w,yy=y+(j/w|0),k=j*4
   if(xx<460||xx>568||yy<158||yy>226||data[k]>=data[k+2]||data[k+3]===0)continue
   if(map[at(xx,yy)]===rank&&data[k+2]-data[k]<20)continue
   const u=Math.min(1,Math.abs(xx-516)/64),t=Math.max(0,(209-yy)/47)
   data[k]=byte(252-24*u-23*t);data[k+1]=byte(231-41*u-62*t);data[k+2]=byte(222-36*u-49*t)
  }
  function mixColor(a,b,t){return a+(b-a)*t}
 }
 if(id==='tail'){
  for(let k=0;k<w*h;k++){
   const xx=x+k%w,yy=y+(k/w|0)
   if(xx>=245&&yy>=707&&(yy>796-.0043*(xx-295)**2||yy<754-.0063*(xx-303)**2&&xx>260&&xx<320))data[4*k+3]=0
   if(xx>=265&&xx<=309&&yy>720){
    const top=754.7-.006*(xx-303)**2
    const bot=795-.005*(xx-296)**2
    if(yy<top-1||yy>=bot+.5)data[4*k+3]=0
    else if(yy<top||yy>bot-.5)data[4*k+3]=byte(255*Math.min(yy+1-top,bot+.5-yy))
   }
  }
 }
 if(id==='rearL'||id==='rearR'){
  for(const k of hide){
   const xx=x+k%w,yy=y+(k/w|0),a=k*4
   if(xx>=508&&xx<565&&yy>1097){data[a+3]=0;continue}
   if(yy<754||yy>1121||xx<374||xx>654)continue
   const c=Math.sin(xx*.17+yy*.035)
   data[a]=byte(106+12*c);data[a+1]=byte(23+4*c);data[a+2]=byte(37+7*c)
  }
 }
 return {...l,x,y,w,h,data,visiblePixels:count}
}
const layers=order.map(carve)
for(const l of facial){
 l.parent=l.id.startsWith('iris')||l.id.startsWith('disk')?'eye'+l.id.at(-1):'head'
 l.pivot=[l.x+l.w/2,l.y+l.h/2];l.step=2
}
layers.splice(layers.findIndex(l=>l.id==='sideL'),0,...facial)
const out=[],children=[]
fs.mkdirSync(file('parts'),{recursive:true})
for(const layer of layers){
 const {data,rank,pad,...a}=layer,{id,x,y,w,h,name}=a
 a.file='parts/'+id+'.png'
 fs.writeFileSync(file(a.file),PNG.sync.write({width:w,height:h,data}))
 out.push(a)
 if(!a.runtimeOnly)children.push({name,left:x,top:y,imageData:{width:w,height:h,data:new Uint8ClampedArray(data)}})
}
fs.writeFileSync(file('Chen.psd'),writePsdBuffer({width:W,height:H,imageData:{width:W,height:H,data:new Uint8ClampedArray(original)},children},{noBackground:true}))
const rig={id:'Chen',outfit:'A',title:approved.character,width:W,height:H,eyeLine:215,footY:1505,
 source:'../../赤刃明霄陈设定/'+approved.front,sha256:approved.sheets.find(a=>a.file===approved.front).sha256,layers:out}
fs.writeFileSync(file('rig.json'),JSON.stringify(rig,null,2)+'\n')
console.log('Chen:',children.length,'PSD layers,',out.length,'desktop textures')
