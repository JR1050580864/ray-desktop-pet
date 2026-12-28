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
  function draw(pose,dt) {
    // The upper eyelid descends slightly with a downwards glance. Reopen
    // as the gaze acquires the next target, independently of touch/blink.
    const down=Math.max(0,-pose.gazeY), tracking=Math.abs(pose.gazeX-pose.turn.neck)
    const attention=Math.min(1,tracking*1.4)
    const lid=1-.125*down*(1-pose.smile)+.038*attention
    const f={...pose,eyeL:pose.eyeL*lid,eyeR:pose.eyeR*lid,attention}
    set('AngleX',f.turn.neck*1.34)
    set('AngleY',f.turn.lookUp*1.09 - f.pet*.43)
    set('AngleZ',-.22*f.roll)
    set('EyeLOpen',f.eyeL)
    set('EyeROpen',f.eyeR)
    set('EyeBallX',Math.max(-1,Math.min(1,1.15*f.gazeX-.19*f.turn.neck)))
    set('EyeBallY',.96*f.gazeY-.1*f.turn.lookUp)
    set('Breath',.23+.18*f.breath)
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
