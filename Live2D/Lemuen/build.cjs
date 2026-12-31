'use strict'
// The cut lines are in pixels of the three approved plates. Only the modelling
// output is writable. Never regenerate a pose from a different outfit.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {PNG}=require('pngjs'),{writePsdBuffer}=require('ag-psd')
const repo=path.resolve(__dirname,'../..'),dir=path.join(repo,'蕾缪安设定')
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
const {matte,halo}=require('./matte.cjs')
function build(id){
 const art=approved.skins[id],model='Lemuen'+id
 if(!art)throw Error('未知款式 '+id)
 const src=source(art),{width:W,height:H,data}=src,N=W*H
 const {geometry}=require('./geometry-'+id+'.cjs')
 const cuts=geometry(id,src),{layers,face}=cuts
 const alpha=matte(id,src,cuts)
 const original=Buffer.from(data)
 source(art.full)
 const folder=path.resolve(__dirname,'..',model),file=f=>path.join(folder,f)
 const map=new Uint8Array(N),base=layers.findIndex(l=>l.id==='body')+1
 if(!base)throw Error('missing body layer')
 for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
   if(!alpha[i])continue
   let r=layers.length
   while(r&&!layers[r-1].hit(x,y))r--
   map[i]=r||base
 }
 const {poses,facial:features}=require('./face.cjs')
 const facial=features(id,src,face,source(art.expressions),art.keys)
 function carve({id:part,name,pivot,pad=10,step=9,parent,kind},idx){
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
  return {id:part,name,kind,pivot,parent:parent??null,step,x,y,w,h,visiblePixels,paddingPixels:q.length-start,data:out}
 }
 const pieces=layers.map(carve)
 const labels={body:'topwear',head:'face',fringe:'front hair',armL:'handwear_right',armR:'handwear_left'}
 for(const p of pieces)if(labels[p.id])p.name=labels[p.id]
 pieces.splice(pieces.findIndex(l=>l.id==='head')+1,0,...facial)
 const ring=halo(id,face)
 pieces.unshift(ring)
 const [x0,width]={A:[264,760],B:[313,660],C:[225,816]}[id],height=1100
 const preview=Buffer.alloc(width*height*4)
 for(let j=0;j<height-12;j++)
   original.copy(preview,4*width*(j+12),4*(W*j+x0),4*(W*j+Math.min(W,x0+width)))
 for(let j=0;j<ring.h;j++)for(let i=0;i<ring.w;i++){
   const k=4*(j*ring.w+i),n=4*((j+ring.y+12)*width+i+ring.x-x0)
   if(ring.data[k+3]&&preview[n+3]<ring.data[k+3])preview.writeUInt32LE(ring.data.readUInt32LE(k),n)
 }
 const qa=path.join(repo,'.tools','lemuen-qa')
 fs.mkdirSync(qa,{recursive:true})
 fs.writeFileSync(path.join(qa,id+'.png'),PNG.sync.write({width,height,data:preview}))
 for(const item of pieces){
   item.x-=x0;item.y+=12
   item.pivot=[item.pivot[0]-x0,item.pivot[1]+12]
 }
 face.cx-=x0
 for(const key of ['cy','top','chin','neck','shoulder','waist','hip','foot'])if(Number.isFinite(face[key]))face[key]+=12
 for(const p of [face.mouth,...face.eyes,face.halo]){p[0]-=x0;p[1]+=12}
 for(const p of face.eyes){p[6]-=x0;p[7]-=x0}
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
 const rig={id:model,outfit:id,title:art.name,width,height,face,origin:[x0,-12],eyeLine:face.cy,footY:face.foot,
  source:'../../蕾缪安设定/'+art.file,sha256:art.sha256,expressionSource:'../../蕾缪安设定/'+art.expressions.file,
  expressionHash:art.expressions.sha256,expressions:art.keys,labels:art.labels,poses:Object.fromEntries(art.keys.map(k=>[k,poses[k]])),layers:out}
 fs.writeFileSync(file(model+'.psd'),writePsdBuffer({width,height,imageData:{width,height,data:new Uint8ClampedArray(preview)},children},{noBackground:true}))
 fs.writeFileSync(file('rig.json'),JSON.stringify(rig,null,2)+'\n')
 console.log(model,children.length,'PSD layers,',out.length,'WebGL textures')
}
for(const ref of [approved.reference,approved.face,approved.fit])source(ref)
for(const id of process.argv.length>2?process.argv.slice(2):Object.keys(approved.skins))build(id)
