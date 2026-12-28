import {P2LPlayer} from './lib/p2l.js'
import {expression} from './expression.mjs'
import {drape} from './drape.mjs'
import {probe} from './probe.mjs'
async function bytes(url) {
  const r = await fetch(url)
  if(!r.ok) throw Error('无法读取 ' + url + ' (' + r.status + ')')
  return r.arrayBuffer()
}
let module
export async function puppet(canvas, id,measure=false) {
  module ??= bytes('./lib/p2l_runtime.wasm').then(b=>WebAssembly.compile(b))
  const [wasm,data] = await Promise.all([module,bytes('/Live2D/'+id+'/export/'+id+'.p2lrt')])
  const engine = await WebAssembly.instantiate(wasm,{})
  const p = await P2LPlayer.fromBytes(canvas,engine.exports,new Uint8Array(data))
  p.behaviors(0)
  p.view.zoom=.927
  // Render small eyes, edge strokes and the cheek layer with subpixel sampling.
  const scale=Math.max(1,Math.min(2,2/devicePixelRatio))
  canvas.style.width=canvas.style.height=100*scale+'%'
  canvas.style.transformOrigin='0 0'
  canvas.style.transform='scale('+1/scale+')'
  const detail=expression(p), fabric=drape(p,id)
  const meter=measure ? probe(p) : null
  const set=(key,value)=>p.setParameter('Param'+key,value)
  function draw(f,dt) {
    set('AngleX',f.yaw*1.9)
    set('AngleY',f.pitch*1.13 - f.pet*.55)
    set('AngleZ',-f.roll*.56)
    set('BodyAngleX',.18*f.yaw)
    set('BodyAngleY',.095*f.pitch)
    set('BodyAngleZ',-.22*f.roll)
    set('EyeLOpen',f.eyeL)
    set('EyeROpen',f.eyeR)
    set('EyeBallX',f.gazeX*.91)
    set('EyeBallY',f.gazeY*.64)
    set('Breath',.31+.29*f.breath)
    p.update(dt)
    const marks=fabric.apply(f)
    try {
      meter?.observe()
      p.draw()
      const face=detail.draw(f)
      return {marks,face}
    } finally {fabric.restore()}
  }
  const info={width:p.width,height:p.height,meshes:p.meshes.length,ids:p.meshIds,parameters:p.parameters}
  return {canvas,draw,info,meter,gl:p.gl,dispose(){detail.dispose();p.dispose()}}
}
