import {P2LPlayer} from './lib/p2l.js'
import {makePose,tailCoord} from './chen-pose.mjs'

async function read(file,type='arrayBuffer'){
 const res=await fetch(new URL(file,import.meta.url))
 if(!res.ok)throw Error('读取失败 '+file+' '+res.status)
 return res[type]()
}
// Register the narrow sleeve overlap on the moving arm. In the PSD this
// small triangle was cut on the pouch layer where the two touch at rest.
// Split once at texture load in drawing coordinates, keeping the rig intact.
async function bindContacts(l,bm,pouch){
 const {id,x,y,w,h}=l
 if(id!=='armL'&&id!=='pack'&&id!=='sleeveL'&&id!=='fringe')return bm
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 const g=c.getContext('2d',{willReadFrequently:true})
 g.drawImage(bm,0,0)
 g.translate(-x,-y)
 if(id==='fringe'){
  // The pale highlight just below the left horn was keyed out with the
  // white paper. Back only the interior of the lock, under the line art.
  g.globalCompositeOperation='destination-over'
  const tint=g.createLinearGradient(444,132,438,149)
  tint.addColorStop(0,'#c3b9d7')
  tint.addColorStop(.76,'#f5edfe')
  tint.addColorStop(1,'#ede5fa')
  g.fillStyle=tint
  g.beginPath()
  g.moveTo(444,126);g.quadraticCurveTo(436,137,431.8,150.5)
  g.lineTo(442,151);g.lineTo(448,129);g.closePath();g.fill()
 }else if(id==='armL'){
  // A pale rim highlight had zero alpha on dark backgrounds. Bridge only
  // short interior gaps between the ink and the skin, never the silhouette.
  const data=g.getImageData(0,0,w,h).data
  g.globalCompositeOperation='destination-over'
  g.fillStyle='#fff5f2'
  for(let row=333;row<=443;row++){
   let left=0
   for(let col=381;col<=410;col++){
    const i=4*((row-y)*w+col-x)
    if(!left&&data[i+3]>=90)left=col
    if(left&&data[i+3]===255&&data[i]>232&&data[i+1]>195){
     if(col-left>1&&col-left<=10)g.fillRect(left+1,row,col-left-1,1)
     break
    }
   }
  }
 }else{
  g.beginPath()
  g.moveTo(352,554)
  for(const [u,v] of [[406,554],[406,571],[394,572],[389,576],[384,586],[379,591],[370,600],[361,606],[352,606]])g.lineTo(u,v)
  g.closePath()
  if(id==='pack'){
   g.globalCompositeOperation='destination-out'
   g.fill()
  }else{
   // Cover the two half-alpha texels created by bilinear sampling exactly
   // where the strand crosses from stream to the sleeve at y=427.
   g.drawImage(bm,316-x,427-y,12,2,316,425,12,2)
   g.clip()
   g.globalCompositeOperation='destination-over'
   g.drawImage(pouch.bm,pouch.x,pouch.y)
  }
 }
 return createImageBitmap(c,{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'})
}

// Padded premultiplied textures keep the fine hair, seams, and thin boot
// silhouettes stable when changing monitor scale in WebGL 1.
async function makePanel(p,l,base,pouch){
 const gl=p.gl,{id,x,y,w,h,step}=l
 const src=id==='pack'?pouch.bm:await createImageBitmap(await read(base+l.file,'blob'),{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'})
 const bm=await bindContacts(l,src,pouch)
 if(src!==bm&&id!=='pack')src.close()
 if(bm.width!==w||bm.height!==h)throw Error('裁片尺寸有误 '+id)
 const tw=2**Math.ceil(Math.log2(w+4)),th=2**Math.ceil(Math.log2(h+4))
 const texture=p.textures.push(gl.createTexture())-1
 gl.activeTexture(gl.TEXTURE0)
 gl.bindTexture(gl.TEXTURE_2D,p.textures[texture])
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,tw,th,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
 gl.texSubImage2D(gl.TEXTURE_2D,0,2,2,gl.RGBA,gl.UNSIGNED_BYTE,bm)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 gl.generateMipmap(gl.TEXTURE_2D)
 // Tessellate only cells near visible texels. This also avoids a bridge
 // across the empty bend of the S-shaped tail in a rapid reversal.
 const layer=document.createElement('canvas')
 layer.width=w;layer.height=h
 const ctx=layer.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(bm,0,0);bm.close()
 const pixels=ctx.getImageData(0,0,w,h).data
 const nx=Math.ceil(w/step),ny=Math.ceil(h/step),dx=w/nx,dy=h/ny
 const I=[],B=[],UV=[],arc=[],lookup=new Map()
 function vertex(i,j){
  const key=j*(nx+1)+i
  if(lookup.has(key))return lookup.get(key)
  const n=B.length/2,a=x+i*dx,b=y+j*dy
  B.push(a,b);UV.push((2+i*dx)/tw,(2+j*dy)/th)
  if(id==='tail')arc.push(tailCoord(a,b))
  lookup.set(key,n)
  return n
 }
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  let hit=false
  for(let v=Math.max(0,Math.floor(j*dy)-2);v<Math.min(h,(j+1)*dy+2)&&!hit;v++)
   for(let u=Math.max(0,Math.floor(i*dx)-2);u<Math.min(w,(i+1)*dx+2);u++)
    if(pixels[(v*w+u)*4+3]){hit=true;break}
  if(!hit)continue
  const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i,j+1),d=vertex(i+1,j+1)
  I.push(a,c,b,b,c,d)
 }
 function buf(type,data){
  const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,data,gl.STATIC_DRAW);return b
 }
 const indices=new (p.indexType===gl.UNSIGNED_INT?Uint32Array:Uint16Array)(I),uvs=new Float32Array(UV)
 const surface=new Float32Array(B.length)
 const mesh={vertices:B.length/2,surface,texture,indices,uvs,masks:[],fixed:true,blend:0,culling:false,
  uvBuffer:buf(gl.ARRAY_BUFFER,uvs),indexBuffer:buf(gl.ELEMENT_ARRAY_BUFFER,indices)}
 const index=p.meshes.push(mesh)-1
 return {id,index,base:new Float32Array(B),surface,arc:new Float32Array(arc),indices}
}

export async function puppet(canvas,model='Chen'){
 const base='../Live2D/'+model+'/'
 const [wasm,binary,rig]=await Promise.all([read('./lib/p2l_runtime.wasm'),read(base+'export/'+model+'.p2lrt'),read(base+'rig.json','json')])
 const {instance}=await WebAssembly.instantiate(wasm,{})
 const p=await P2LPlayer.fromBytes(canvas,instance.exports,new Uint8Array(binary))
 if(p.width!==rig.width||p.height!==rig.height||!p.meshIds.includes('ArtMeshTail'))throw Error('Chen 绑定与裁片版本不一致')
 p.behaviors(0)
 const gl=p.gl,pose=makePose()
 const pouch={...rig.layers.find(l=>l.id==='pack')}
 pouch.bm=await createImageBitmap(await read(base+pouch.file,'blob'),{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'})
 const layers=await Promise.all(rig.layers.filter(l=>!/^iris/.test(l.id)).map(l=>makePanel(p,l,base,pouch))).finally(()=>pouch.bm.close())
 const parts=Object.fromEntries(layers.map(l=>[l.id,l]))
 const info={width:p.width,height:p.height,nativeMeshes:p.meshIds.length,parameters:p.parameters.length,
   panels:layers.length,vertices:layers.reduce((n,l)=>n+l.base.length/2,0),triangles:layers.reduce((n,l)=>n+l.indices.length/3,0)}
 function draw(name,alpha=1,shade=0,mask=null){
  if(alpha<=.0001)return
  if(mask){
   const m=parts[mask].index,clip=p.meshRect(m)
   if(!clip)return
   p.drawMaskCoverage([m],null,clip)
   p.scissor(clip)
  }else p.scissor([0,0,p.targetWidth,p.targetHeight])
  const u=p.use('mesh')
  p.blendFunction(0);gl.disable(gl.CULL_FACE)
  gl.uniform3f(u.multiply,1-shade,1-shade*1.13,1-shade*.7)
  gl.uniform3f(u.screen,0,0,0)
  gl.uniform1f(u.opacity,alpha)
  gl.uniform1i(u.maskMode,mask?1:0)
  p.drawMesh(parts[name].index)
 }
 let view,poseFrame
 p.layeredDraw=()=>{
  for(const l of layers){
   if(l.id==='head')break
   if(l.id==='pack')continue
   if(l.id==='handL')draw('pack')
   const side=l.id.endsWith('R')?1:l.id.endsWith('L')?-1:0
   const shade=/^(leg|arm|sleeve|hand|boot|rear)/.test(l.id)?.042*Math.max(0,side*view.q):0
   draw(l.id,1,shade)
  }
  draw('head');draw('blush',poseFrame.blush,0,'head')
  draw('mouth',1-poseFrame.smile);draw('smile',poseFrame.smile)
  for(const id of ['sideL','sideR','fringe','hornL','hornR'])draw(id)
  for(const [i,s] of ['L','R'].entries()){
   const eye=view.eyeInfo[i],a=Math.min(1,Math.max(0,(eye.open-.055)/.30))
   draw('brow'+s)
   draw('eye'+s,a)
   draw('disk'+s,a,0,'eye'+s)
   draw('lash'+s,a)
   draw('lid'+s,1-a)
  }
 }
 const slots=Object.fromEntries(p.parameters.map((k,i)=>[k.slice(5),i]))
 function update(f,dt){
  // Evaluate the actual rig's parameter ranges in WASM, then project once
  // on the denser drawing surfaces. Do not add automatic eyelid motion twice.
  const channels={EyeLOpen:f.eyeL,EyeROpen:f.eyeR,EyeBallX:f.gazeX,EyeBallY:f.gazeY,
    AngleX:f.turn.neck*27,AngleY:f.turn.lookUp*24,AngleZ:f.roll*7,Breath:.5+.48*f.breath,
    BodyAngleX:f.turn.thorax*9,BodyAngleY:f.turn.lift*8,MouthForm:f.smile,Cheek:f.blush}
  for(const k in channels)p.setParameter('Param'+k,channels[k])
  p.update(Math.min(.1,Math.max(0,dt)))
  const values=p.parameterValues()
  poseFrame={...f,gazeX:values[slots.EyeBallX],gazeY:values[slots.EyeBallY],
    eyeL:values[slots.EyeLOpen],eyeR:values[slots.EyeROpen]}
  view=pose(poseFrame,dt)
  for(const l of layers){
   const {surface,base,id,arc}=l
   for(let i=0;i<base.length;i+=2){
    const point=view.project(id,base[i],base[i+1],arc[i/2])
    surface[i]=point[0];surface[i+1]=point[1]
   }
  }
  p.draw()
  return view
 }
 return {update,info,gl,layers,dispose(){p.dispose()}}
}
