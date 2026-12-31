import {P2LPlayer} from './lib/p2l.js'
import {makePose} from './amiya-pose.mjs'
import {idleFaces,expressionPose} from './amiya-idle.mjs'

export async function read(file,type='arrayBuffer'){
 const res=await fetch(new URL(file,import.meta.url))
 if(!res.ok)throw Error('读取失败 '+file+' '+res.status)
 return res[type]()
}

// Premultiplied, mipmapped parts use the project's P2L texture and mask slots.
export async function makePanel(p,l,base){
 const gl=p.gl,{id,x,y,w,h,step}=l
 const bm=await createImageBitmap(await read(base+l.file,'blob'),{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'})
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
 // Skip transparent cells, but keep a filtering border around each island.
 const layer=document.createElement('canvas')
 layer.width=w;layer.height=h
 const ctx=layer.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(bm,0,0);bm.close()
 const pixels=ctx.getImageData(0,0,w,h).data
 const nx=Math.ceil(w/step),ny=Math.ceil(h/step),dx=w/nx,dy=h/ny
 const I=[],B=[],UV=[],lookup=new Map()
 function vertex(i,j){
  const key=j*(nx+1)+i
  if(lookup.has(key))return lookup.get(key)
  const n=B.length/2,a=x+i*dx,b=y+j*dy
  B.push(a,b);UV.push((2+i*dx)/tw,(2+j*dy)/th)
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
 return {id,index,base:new Float32Array(B),surface,indices}
}


export async function puppet(canvas,model='AmiyaA1'){
 const base='../Live2D/'+model+'/'
 const [wasm,binary,rig]=await Promise.all([read('./lib/p2l_runtime.wasm'),read(base+'export/'+model+'.p2lrt'),read(base+'rig.json','json')])
 const {instance}=await WebAssembly.instantiate(wasm,{})
 const p=await P2LPlayer.fromBytes(canvas,instance.exports,new Uint8Array(binary))
 if(rig.id!==model||Math.abs(p.width-rig.width)>.1||Math.abs(p.height-rig.height)>.1)throw Error(model+' 绑定与裁片尺寸不符')
 p.behaviors(0)
 const gl=p.gl,pose=makePose(rig),idle=idleFaces()
 const layers=await Promise.all(rig.layers.filter(l=>!/^iris/.test(l.id)).map(l=>makePanel(p,l,base)))
 const parts=Object.fromEntries(layers.map(l=>[l.id,l]))
 const info={expression:{},width:p.width,height:p.height,nativeMeshes:p.meshIds.length,parameters:p.parameters.length,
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

 const slots=Object.fromEntries(p.parameters.map((k,i)=>[k.slice(5),i]))
 let view,frame
 function face(){
   draw('blush',frame.blush,0,'head')
   const open=frame.wonder,smile=frame.smile,closed=frame.down
   const sky=rig.outfit==='C'?0:frame.sky*.81
   draw('mouth',Math.max(0,1-smile-open-closed-sky))
   draw('quiet',closed)
   draw('smile',smile)
   draw('wonder',open+sky)
   for(const [i,side] of ['L','R'].entries()){
     const a=Math.min(1,Math.max(0,(view.eyeInfo[i].open-.07)/.26))
     draw('brow'+side)
     draw('eye'+side,a)
     draw('disk'+side,a,0,'eye'+side)
     draw('lash'+side,a)
     draw('lid'+side,1-a)
   }
 }
 p.layeredDraw=()=>{
   for(const l of layers){
     if(/^(eye|disk|lash|brow|lid|blush|smile|wonder|mouth|quiet)/.test(l.id))continue
     const dir=l.id.endsWith('R')?1:l.id.endsWith('L')?-1:0
     const shade=/^(arm|leg|hand|panel|boot|rear)/.test(l.id)?.046*Math.max(0,dir*view.q):0
     draw(l.id,1,shade)
     if(l.id==='head')face()
   }
 }
 function update(input,dt){
   const expression=input.previewExpression??idle(dt,input.state!=='idle'||input.pointerActive||input.grabbed)
   const f=expressionPose(input,expression)
   const ch={EyeLOpen:f.eyeL,EyeROpen:f.eyeR,EyeBallX:f.gazeX,EyeBallY:f.gazeY,
     AngleX:f.turn.neck*26,AngleY:f.turn.lookUp*21,AngleZ:f.roll*7,Breath:.5+.45*f.breath,
     BodyAngleX:f.turn.thorax*8,BodyAngleY:f.turn.lift*8,MouthForm:f.smile,Cheek:f.blush,
     MouthOpenY:f.wonder+.72*f.sky}
   for(const [key,v] of Object.entries(ch))if(key in slots)p.setParameter('Param'+key,v)
   p.update(Math.min(.1,Math.max(0,dt)))
   const values=p.parameterValues()
   frame={...f,gazeX:values[slots.EyeBallX]??f.gazeX,gazeY:values[slots.EyeBallY]??f.gazeY,
     eyeL:values[slots.EyeLOpen]??f.eyeL,eyeR:values[slots.EyeROpen]??f.eyeR}
   view=pose(frame,dt)
   for(const {base,surface,id} of layers)for(let i=0;i<base.length;i+=2){
     const v=view.project(id,base[i],base[i+1])
     surface[i]=v[0];surface[i+1]=v[1]
   }
   view.expression=expression
   Object.assign(info.expression,expression)
   p.draw()
   return view
 }
 return {update,info,gl,layers,rig,dispose(){p.dispose()}}
}
