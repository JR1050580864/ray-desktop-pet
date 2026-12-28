import {P2LPlayer} from './lib/p2l.js'
import {probe} from './probe.mjs'
async function bytes(url) {
  const r = await fetch(url)
  if(!r.ok) throw Error('无法读取 ' + url + ' (' + r.status + ')')
  return r.arrayBuffer()
}
let module
export async function puppet(canvas, id) {
  module ??= bytes('./lib/p2l_runtime.wasm').then(b=>WebAssembly.compile(b))
  const [wasm, data] = await Promise.all([module, bytes('/baseline/'+id+'.p2lrt')])
  const engine = await WebAssembly.instantiate(wasm,{})
  const p = await P2LPlayer.fromBytes(canvas, engine.exports, new Uint8Array(data))
  p.behaviors(0)
  p.view.zoom = .95
  const meter=probe(p)
  // Small rotations are shared by adjacent ArtMeshes. All offsets use canvas
  // coordinates and are restored before the next model update. Eye shapes
  // and gaze still come from the model's authored parameter keyforms.
  const sm = v => {v=Math.min(1,Math.max(v,0)); return v*v*(3-2*v)}
  const original = p.meshes.map(m=>new Float32Array(m.vertices*2))
  const unit = p.height / 980
  function secondary(f) {
    for (const [i,id] of p.meshIds.entries()) {
      const v=p.meshVertices(i)
      original[i].set(v)
      const earR=/EarsR/.test(id), earL=/EarsL/.test(id)
      const back=/BackHair/.test(id)
      const mouth=/Mouth/.test(id)
      for(let j=0;j<v.length;j+=2) {
        const x=(v[j]-p.width*.5)/unit, y=v[j+1]/unit
        const head=1-sm((y-184)/98)
        const breast=1-sm((y-216)/245)
        const feet=1-sm((y-394)/170)
        const hip=feet-breast
        const turn=(.080*f.roll + .018*f.yaw) * head
        const u=1-Math.cos(turn), sn=Math.sin(turn)
        let dx=(204-y)*sn - x*u + breast*(f.yaw*6.2+f.sway*9) - hip*f.sway*5.5
        let dy=x*sn+(204-y)*u - head*(f.pitch*3.2-f.pet*2) - breast*f.breath*1.4
        if(earR) {
          const lift=sm((101-y)/82)
          dx+=lift*(7*f.ears-6*f.pet+1.5*f.breath)
          dy-=lift*4*f.pet
        }
        if(earL) dy+=sm((x-27)/60)*(f.ears*9+4*f.pet-2*f.breath)
        if(back) dx+=sm((Math.abs(x)-100)/60)*sm((y-230)/276)*(f.hair*6.2+f.breath*2.2)
        if(mouth) dy-=(f.pet*2.3+f.hover*1.25)*sm(Math.abs(x)/6)
        v[j]+=dx*unit
        v[j+1]+=dy*unit
      }
    }
  }
  const set = (key,value) => p.setParameter('Param'+key,value)
  function draw(f,dt) {
    set('AngleX',f.yaw*1.4)
    set('AngleY',f.pitch*.95 - f.pet * .5)
    set('AngleZ',-f.roll*.38)
    set('BodyAngleX',.14*f.yaw)
    set('BodyAngleY',.1*f.pitch)
    set('BodyAngleZ',-.18*f.roll)
    set('EyeLOpen',f.eyeL)
    set('EyeROpen',f.eyeR)
    set('EyeBallX',f.gazeX*.65)
    set('EyeBallY',f.gazeY*.48)
    set('Breath',.27+.23*f.breath)
    p.update(dt)
    secondary(f)
    meter.observe()
    p.draw()
    for(let i=0;i<original.length;i++)p.meshVertices(i).set(original[i])
  }
  const info = {width:p.width, height:p.height, meshes:p.meshes.length, ids:p.meshIds, parameters:p.parameters}
  return {canvas, draw, info, meter, gl:p.gl, dispose:()=>p.dispose()}
}
