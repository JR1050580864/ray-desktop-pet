import {P2LPlayer} from './lib/p2l.js'
import {expression} from './expression.mjs'
import {panels} from './layers4.mjs'
import {shape,fade} from './shape4.mjs'

async function bytes(url) {
  const r=await fetch(url)
  if(!r.ok)throw Error('无法读取 '+url+' ('+r.status+')')
  return r.arrayBuffer()
}
let module
export async function puppet(canvas,id,variant) {
  module??=bytes('./lib/p2l_runtime.wasm').then(b=>WebAssembly.compile(b))
  const [wasm,data]=await Promise.all([module,bytes('/Live2D/'+id+'/export/'+id+'.p2lrt')])
  const engine=await WebAssembly.instantiate(wasm,{})
  const p=await P2LPlayer.fromBytes(canvas,engine.exports,new Uint8Array(data))
  p.behaviors(0)
  p.view.zoom=.927
  const res=Math.max(1,Math.min(2,2/devicePixelRatio))
  canvas.style.width=canvas.style.height=100*res+'%'
  canvas.style.transformOrigin='0 0'
  canvas.style.transform='scale('+1/res+')'
  const detail=variant?.vectorFace?null:expression(p)
  const rig=await panels(p,id,variant?.sets),unit=p.height/980
  const set=(key,value)=>p.setParameter('Param'+key,value)
  // Source mesh names are anatomical, art manifests use screen sides.
  const eyes=[]
  for(const s of ['L','R'])for(const [mesh,name] of [['Eyewhite','eye'],['Irides','iris'],['Eyelash','lash']])
    eyes.push({i:p.meshIds.indexOf('ArtMesh'+mesh+(s==='L'?'R':'L')),id:name+s})
  const tracked=variant?.vectorFace?[]:[...eyes,{i:p.meshIds.indexOf('ArtMeshMouthClose'),id:'mouth'}]
  if(tracked.some(m=>m.i===-1))throw Error('Missing expression mesh')
  for(const m of tracked)m.surface=new Float32Array(p.meshes[m.i].vertices*2)
  const gl=p.gl,drawPart=rig.draw
  const extension=variant?.attach({p,rig,eyes,tracked,unit,detail})
  let face,pose,view
  function render(target){
    const {body,yaw}=view
    const d=id==='D'
    const sides=['L','R']
    const shade=s=>.095*Math.max(0,body*(s==='L'?-1:1))
    const behind=s=>fade(((s==='L'?-body:body)-.12)/.48)
    const arm=(s,alpha,upper)=>{
      const ids=d?(upper?['shoulder']:['forearm','wrist','hand','sleeveFront']):upper?[]:['arm']
      for(const name of ids)drawPart(name+s,alpha,shade(s))
    }
    const back=extension?.back||((name,alpha,shade)=>drawPart(name,alpha,shade))
    for(const s of sides)back('hairBack'+s,1,0,view,pose)
    for(const s of sides){
      if(rig.parts['tail'+s])drawPart('tail'+s)
      if(d)back('sleeveBack'+s,1,shade(s),view,pose)
    }
    for(const s of sides)drawPart((d?'thigh':'leg')+s)
    // A back copy and a local front pass bridge changes in occlusion.
    // The far arm stays visible outside the torso at every intermediate yaw.
    if(extension?.body)extension.body(view,pose)
    else {
      if(d)for(const s of sides){
        arm(s,1,true)
        arm(s,1,false)
      }
      if(d){
        for(const name of ['neck','waist','chest','swim','pendant','knot','shorts'])drawPart(name)
      }else{
        drawPart('body');drawPart('skirt')
      }
      for(const s of sides){
        arm(s,d?1-behind(s):1,false)
      }
      drawPart('tie')
    }
    for(const s of sides)drawPart('ear'+s,1,.042*Math.max(0,yaw*(s==='L'?-1:1)))
    if(extension){
      face=extension.head(target,view,pose)
      return
    }
    drawPart('hairShell')
    drawPart('skin')
    drawPart('nose',1,0,'skin')
    for(const s of sides)drawPart('brow'+s,1,0,'skin')
    for(const s of sides)if(rig.parts['lid'+s])drawPart('lid'+s,fade(pose[s==='L'?'eyeR':'eyeL']),0,'skin')
    for(const m of eyes)p.drawCommand(m.i,target)
    gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE)
    face=detail.draw(pose)
    p.current=null;gl.enable(gl.SCISSOR_TEST)
    for(const s of sides)drawPart('temple'+s)
    for(const s of sides)drawPart('hairFront'+s)
    drawPart('fringe');drawPart('accessory')
  }
  p.layeredDraw=render
  function draw(f,dt,options={}) {
    const attention=Math.min(1,Math.abs(f.gazeX-f.turn.neck)*1.4)
    const lid=1-.125*Math.max(0,-f.gazeY)*(1-f.smile)+.038*attention
    pose={...f,eyeL:f.eyeL*lid,eyeR:f.eyeR*lid,attention}
    view=(variant?.shape||shape)(id,pose,dt)
    extension?.prepare?.(view,pose)
    pose.eyeScale=[view.k.spanL,view.k.spanR]
    // Leave P2L's generated angle and breath deformations neutral. It evaluates
    // the original expressions and masks; all spatial transforms run once.
    set('EyeLOpen',pose.eyeL);set('EyeROpen',pose.eyeR)
    set('EyeBallX',Math.max(-1,Math.min(1,1.11*f.gazeX-.24*view.yaw)))
    set('EyeBallY',view.nativeGazeY??(.96*f.gazeY-.10*f.turn.lookUp))
    p.update(dt)
    const P=view.project
    for(const m of rig.list){
      const {base,surface}=m
      for(let j=0;j<base.length;j+=2){
        const [x,y]=P(m.id,base[j],base[j+1])
        surface[j]=x*unit+p.width*.5;surface[j+1]=y*unit
      }
    }
    try{
      for(const m of tracked){
        const raw=p.meshVertices(m.i),a=m.surface
        for(let j=0;j<a.length;j+=2){
          const [x,y]=P(m.id,(raw[j]-p.width*.5)/unit,raw[j+1]/unit)
          a[j]=x*unit+p.width*.5;a[j+1]=y*unit
        }
        p.meshes[m.i].surface=a
      }
      p.draw()
      const marks={knot:P('knot',4,296),left:P('sleeveFrontL',-90,335),right:P('sleeveFrontR',84,335),
        nose:P('nose',0,169),chin:P('skin',0,199),foot:P('thighL',-45,930)}
      if(variant?.landmarks)Object.assign(marks,variant.landmarks(view))
      if(options.inspect)options.inspect(rig.list,view,tracked,{p,rig})
      return {marks,face}
    }finally{for(const m of tracked)p.meshes[m.i].surface=null}
  }
  const ids=[...rig.list,...tracked].map(m=>m.id)
  const info={version:variant?.version||4,width:p.width,height:p.height,meshes:ids.length,ids,parameters:p.parameters,
    vertices:rig.list.reduce((sum,m)=>sum+m.surface.length/2,0)+tracked.reduce((sum,m)=>sum+m.surface.length/2,0)}
  return {canvas,draw,info,gl,dispose(){detail?.dispose();p.dispose()}}
}
