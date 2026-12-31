'use strict'
// The cut lines are in pixels of the four approved drawings. Only the modelling
// output is writable. Never regenerate a pose from a different outfit.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {PNG}=require('pngjs'),{writePsdBuffer}=require('ag-psd')
const repo=path.resolve(__dirname,'../..'),dir=path.join(repo,'阿米娅设定')
const approved=JSON.parse(fs.readFileSync(path.join(dir,'正式设定.json')))
const bitmaps={}
function source(art){
 if(!bitmaps[art.file]){
  const b=fs.readFileSync(path.join(dir,art.file))
  if(crypto.createHash('sha256').update(b).digest('hex')!==art.sha256.toLowerCase())throw Error('设定原稿已改变 '+art.file)
  bitmaps[art.file]=PNG.sync.read(b)
 }
 const src=bitmaps[art.file]
 return {width:src.width,height:src.height,data:Buffer.from(src.data)}
}
const byte=x=>Math.round(Math.min(255,Math.max(0,x)))
// Flood the paper, including openings inside locks and ribbons. Keep enclosed
// white highlights and unmix the paper contribution only on the silhouette.
function matte(id,src,keep){
 const {width:w,height:h,data:d}=src,n=w*h
 const bg=id==='C'?[253,249,248]:[253,247,245],D=new Float32Array(n),a=new Uint8Array(n),queue=new Int32Array(n),seen=new Uint8Array(n)
 const nb=[1,-1,w,-w],ring=nb.concat([w+1,w-1,-w+1,-w-1])
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
   if(!keep(x,y)||!x||!y||x===w-1||y===h-1||id==='A2'&&y<55){seen[i]=1;continue}
   const r=bg[0]-d[i*4],g=bg[1]-d[i*4+1],b=bg[2]-d[i*4+2]
   D[i]=Math.max(r,g,b,0)
   const protect=id==='A1'?(x>425&&x<517&&y>598&&y<818||x>503&&x<529&&y>267&&y<289)
    :id==='A2'?x>549&&x<608&&y>598&&y<740||x>=340&&x<=370&&y>=489&&y<=507&&x+y>846
    :id==='B'?x>451&&x<598&&y>350&&y<800||x>551&&x<612&&y>620&&y<700
      ||(x>=430&&x<=450||x>=600&&x<=618)&&y>=394&&y<=416
      ||x>=598&&x<=613&&y>=518&&y<=525||x>=307&&x<=325&&y>=848&&y<=875
    :(x-337.5)**2+(y-93.8)**2<59**2
   if(protect||D[i]>(id==='B'?7:10)||b< -7||g< -6){a[i]=255;seen[i]=1}
 }
 for(let i=w;i<n-w;i++)if(!seen[i]){
   let t=1,outside=false;seen[i]=2;queue[0]=i
   for(let k=0;k<t;k++)for(let s of nb){
     const j=queue[k]+s
     if(seen[j]){if(!a[j]&&seen[j]===1)outside=true;continue}
     queue[t++]=j;seen[j]=2
   }
   const x=i%w,y=i/w|0
   // Keep the openings in loops of loose hair and between the ear tassels.
   const opening=id==='C'?(x>970||x>896&&y<462)
    :id==='B'?(y>665&&y<852&&(x<330||x>689)||y<556&&(x<439||x>610))
    :id==='A2'?x<373&&y<700||x>600&&y<384:x<182||x>713||x>542&&y<390
   const threshold=opening?22:id==='B'?(y>1130?3000:1000):id==='C'?850:260
   if(!outside&&t<threshold)for(let k=0;k<t;k++)a[queue[k]]=255
   else if(!outside&&process.env.AMY_REPORT)console.log(id,'cutout',i%w,i/w|0,t)
 }
 // Discard flecks isolated from all contours. Very fine hair strands have
 // a coloured core, unlike isolated compression noise in the white paper.
 for(let i=w+1;i<n-w-1;i++)if(a[i]&&D[i]<38&&D[i]>0){
   let hi=0
   for(const s of ring)hi=Math.max(hi,D[i+s])
   if(hi<32&&ring.some(s=>!a[i+s]))a[i]=0
 }
 // In the standing plates the paper has a clipped-white sharpening halo.
 // Remove the outside ring before looking for exposed antialias pixels.
 if(id==='A1'||id==='A2'){
   const from=id==='A1'?1090:970
   for(let i=from*w;i<n-w-1;i++)if(a[i]&&!D[i]&&ring.some(s=>!a[i+s]))a[i]=0
 }
 const plain=a.slice()
 for(let i=w+1;i<n-w-1;i++){
  if(!a[i]||D[i]>178)continue
  let empty=0,hi=D[i]
  for(const s of ring){if(!plain[i+s])empty++;else hi=Math.max(hi,D[i+s])}
  if(!empty)continue
  if(empty>6&&hi<24){a[i]=0;continue}
  const alpha=Math.min(1,Math.max(D[i]/Math.max(55,hi),D[i]/240))
  if(alpha<.025){a[i]=0;continue}
  a[i]=byte(255*alpha)
  for(let c=0;c<3;c++)d[4*i+c]=byte(bg[c]+(d[4*i+c]-bg[c])/alpha)
 }
 for(let i=0;i<n;i++)d[4*i+3]=a[i]
 return a
}
function build(id){
 const art=approved.skins[id],model='Amiya'+id
 if(!art)throw Error('未知款式 '+id)
 const src=source(art),{width:W,height:H,data}=src,N=W*H
 const {geometry}=require(id.startsWith('A')?'./standing.cjs':'./seated.cjs')
 const {layers,face,keep}=geometry(id,src)
 const alpha=matte(id,src,keep)
 const plate=id==='C'?null:source(art)
 const legs=id.startsWith('A')?require('./legs.cjs').refine(id,plate,src,alpha):null
 const ears=plate&&require('./ears.cjs').refine(id,plate,src,alpha)
 const original=Buffer.from(data)
 const folder=path.resolve(__dirname,'..',model),file=f=>path.join(folder,f)
 const map=new Uint8Array(N),base=layers.findIndex(l=>l.id==='body')+1
 if(!base)throw Error('missing body layer')
 for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
   if(!alpha[i])continue
   let r=layers.length
   while(r&&!layers[r-1].hit(x,y))r--
   map[i]=r||base
 }
 legs?.assign(map,layers)
 ears?.assign(map,layers)
 const facial=require('./face.cjs')(id,src,face,{A1:source(approved.skins.A1),A:source(approved.skins.A2),B:source(approved.skins.B),C:source(approved.sheetC)})
 function carve({id:part,name,pivot,pad=10,step=9,parent},idx){
  const rank=idx+1
  let x0=W,y0=H,x1=0,y1=0,visiblePixels=0
  for(let i=0;i<N;i++)if(map[i]===rank){
   const x=i%W,y=i/W|0
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);visiblePixels++
  }
  if(!visiblePixels)throw Error(model+' empty cut '+part)
  const x=Math.max(0,x0-pad-3),y=Math.max(0,y0-pad-3)
  const w=Math.min(W,x1+pad+4)-x,h=Math.min(H,y1+pad+4)-y
  const out=Buffer.alloc(w*h*4),q=[],shift=[1,-1,w,-w]
  const index=j=>x+j%w+W*(y+(j/w|0))
  for(let j=0;j<w*h;j++){
   const i=index(j)
   if(map[i]!==rank)continue
   out.writeUInt32LE(data.readUInt32LE(4*i),4*j)
   if(alpha[i]>=155&&(map[i-1]>rank||map[i+1]>rank||map[i+W]>rank||map[i-W]>rank))q.push(j)
  }
  // Extend just under foreground cuts. No extrusion beyond the silhouette.
  const start=q.length
  for(let dist=1,k=0;dist<=pad;dist++){
   const end=q.length
   for(;k<end;k++)for(const s of shift){
    const j=q[k]+s
    if(j<0||j>=w*h||out[j*4+3]||map[index(j)]<=rank)continue
    const u=x+j%w,v=y+(j/w|0)
    if(legs?.behindHem(part,u,v))continue
    if(ears?.outsideRoot(part,u,v))continue
    if(part==='head'&&(v>face.chin+1||Math.abs(u-face.cx)>face.r*.94))continue
    out.writeUInt32LE(out.readUInt32LE(4*q[k]),4*j);out[4*j+3]=255
    if(part==='head'&&v<=face.chin&&Math.abs(u-face.cx)<face.r*.82){
     const k=.62*Math.max(0,(face.cy-v)/face.r)
     out[4*j]=byte(251-37*k);out[4*j+1]=byte(222-82*k);out[4*j+2]=byte(205-75*k)
    }
    q.push(j)
   }
  }
  for(let pass=0;pass<9;pass++)for(let k=start;k<q.length;k++){
   const j=q[pass%2?q.length-1-(k-start):k]
   let r=0,g=0,b=0,t=0
   for(const s of shift){const u=4*(j+s);if(out[u+3]){r+=out[u];g+=out[u+1];b+=out[u+2];t++}}
   if(t){out[4*j]=byte(r/t);out[4*j+1]=byte(g/t);out[4*j+2]=byte(b/t)}
  }
  return {id:part,name,pivot,parent:parent??null,step,x,y,w,h,visiblePixels,paddingPixels:q.length-start,data:out}
 }
 const pieces=layers.map(carve)
 legs?.overlap(pieces)
 const labels={body:'topwear',head:'face',fringe:'front hair',armL:'handwear_right',armR:'handwear_left'}
 for(const p of pieces)if(labels[p.id])p.name=labels[p.id]
 pieces.splice(pieces.findIndex(l=>l.id==='head')+1,0,...facial)
 const children=[],out=[]
 fs.mkdirSync(file('parts'),{recursive:true})
 for(const {data:rgba,...l} of pieces){
   const {id:key,x,y,w,h,name}=l
   if(!Number.isInteger(w*h)||w*h<=0||out.some(i=>i.id===key)||rgba.length!==w*h*4)throw Error(key)
   l.file='parts/'+key+'.png'
   fs.writeFileSync(file(l.file),PNG.sync.write({width:w,height:h,data:rgba}))
   out.push(l)
   if(!l.runtimeOnly)children.push({name,left:x,top:y,imageData:{width:w,height:h,data:new Uint8ClampedArray(rgba)}})
 }
 const rig={id:model,outfit:id,title:art.name,width:W,height:H,face,eyeLine:face.cy,footY:face.foot,source:'../../阿米娅设定/'+art.file,sha256:art.sha256,layers:out}
 fs.writeFileSync(file(model+'.psd'),writePsdBuffer({width:W,height:H,imageData:{width:W,height:H,data:new Uint8ClampedArray(original)},children},{noBackground:true}))
 fs.writeFileSync(file('rig.json'),JSON.stringify(rig,null,2)+'\n')
 console.log(model,children.length,'PSD layers,',out.length,'WebGL textures')
}
source(approved.reference)
for(const id of process.argv.length>2?process.argv.slice(2):Object.keys(approved.skins))build(id)
