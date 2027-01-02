import {P2LPlayer} from './lib/p2l.js'
import {read,makePanel} from './amiya.mjs'
import {idleFaces} from './amiya-idle.mjs'

export async function layeredPlayer(canvas,model,{makePose,expressionPose,joy,hiddenEye=-1,foreground=[],opacity,
 directional=/^(arm|leg|hand|panel|boot|rear)/}){
 const base='../Live2D/'+model+'/'
 const [wasm,binary,rig]=await Promise.all([read('./lib/p2l_runtime.wasm'),read(base+'export/'+model+'.p2lrt'),read(base+'rig.json','json')])
 const {instance}=await WebAssembly.instantiate(wasm,{})
 const p=await P2LPlayer.fromBytes(canvas,instance.exports,new Uint8Array(binary))
 if(rig.id!==model||Math.abs(p.width-rig.width)>.1||Math.abs(p.height-rig.height)>.1)throw Error(model+' 绑定与裁片尺寸不符')
 p.behaviors(0)
 hiddenEye=rig.contact?.hiddenEye??hiddenEye
 if(!joy)joy=rig.expressions.reduce((best,key)=>rig.poses[key][7]>rig.poses[best][7]?key:best)
 const gl=p.gl,pose=makePose(rig),idle=idleFaces(Math.random,rig.expressions)
 const layers=await Promise.all(rig.layers.filter(l=>!/^iris/.test(l.id)).map(async l=>({...await makePanel(p,l,base),mask:l.mask})))
 const parts=Object.fromEntries(layers.map(l=>[l.id,l]))
 const order=foreground.length ? [...layers.filter(l=>!foreground.includes(l.id)),...foreground.map(id=>parts[id])] : layers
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
   const touch=frame.smile*(1-frame.weight)
   draw('mouth',Math.max(0,1-frame.weight-touch))
   for(const key of rig.expressions)draw('lip_'+key,frame.reaction(key)+(key===joy?touch:0))
   for(const [i,side] of ['L','R'].entries()){
     if(i===hiddenEye)continue
     const a=Math.min(1,Math.max(0,(view.eyeInfo[i].open-.055)/.215))
     draw('brow'+side)
     draw('eye'+side,a)
     draw('disk'+side,a,0,'eye'+side)
     draw('lash'+side,a)
     draw('lid'+side,1-a)
   }
 }
 p.layeredDraw=()=>{
   for(const l of order){
     if(/^(eye|disk|lash|brow|lid|blush|mouth|lip_)/.test(l.id))continue
     const dir=l.id.endsWith('R')?1:l.id.endsWith('L')?-1:0
     const shade=directional.test(l.id)?.046*Math.max(0,dir*view.q):0
     draw(l.id,opacity?.(l,frame,view,rig)??1,shade,l.mask)
     if(l.id==='head')face()
   }
 }
 function update(input,dt){
   const expression=input.previewExpression??idle(dt,input.state!=='idle'||input.pointerActive||input.grabbed)
   const f=expressionPose(rig,input,expression)
   const ch={EyeLOpen:f.eyeL,EyeROpen:f.eyeR,EyeBallX:f.gazeX,EyeBallY:f.gazeY,
     AngleX:f.turn.neck*26,AngleY:f.turn.lookUp*21,AngleZ:f.roll*7,Breath:.5+.45*f.breath,
     BodyAngleX:f.turn.thorax*8,BodyAngleY:f.turn.lift*8,MouthForm:f.curve,Cheek:f.blush,
     BrowLY:f.brow,BrowRY:f.brow,EyeLSmile:Math.max(0,f.curve),EyeRSmile:Math.max(0,f.curve)}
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
