import * as THREE from 'three'
import { GLTFLoader } from './node_modules/three/examples/jsm/loaders/GLTFLoader.js'
import {finish} from './ink.mjs'

export async function solid(canvas, sheet) {
  const renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:true, powerPreference:'low-power'})
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-.55, .55, 1.94, -.06, .1, 20)
  camera.position.set(0,0,4)
  const asset = await new GLTFLoader().loadAsync('/' + sheet.model)
  const model = asset.scene
  const bones = new Map(), clothes = {}, names = new Set(), lids = []
  let triangles = 0
  const rot = new THREE.Euler(), offset = new THREE.Quaternion()
  model.traverse(o => {
    if (o.isBone) bones.set(o.name, {bone:o,q:o.quaternion.clone(),p:o.position.clone(),s:o.scale.clone()})
    const lid = /^(Blink|Irises|Lids)([LR])/.exec(o.name)
    if (lid) lids.push({object:o,closed:lid[1]==='Blink',side:lid[2]})
    const id = /^([ABCD])_/.exec(o.name)?.[1]
    if (id) (clothes[id] ??= []).push(o)
    if (o.isMesh) {
      o.frustumCulled = false
      triangles += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3
      names.add(o.name)
    }
  })
  if (!bones.has('Head') || Object.values(sheet.outfits).length !== Object.keys(clothes).length)
    throw Error('GLB 缺少头部骨骼或换装组。' + JSON.stringify([...names].slice(0,12)))
  scene.add(model)
  const expressions=finish(model)
  const hemisphere = new THREE.HemisphereLight(0xfffbfa,0xf5e5ef,1.65)
  const key = new THREE.DirectionalLight(0xfff6e9,1.32)
  key.position.set(-3,5,4)
  const rim = new THREE.DirectionalLight(0xffdfec,1.65)
  rim.position.set(2,3,-3)
  const fill = new THREE.DirectionalLight(0xe4f0ff,.51)
  fill.position.set(3,1,3)
  scene.add(hemisphere, key, rim, fill)
  let wearing = ''
  function tilt(id,x,y,z) {
    const joint = bones.get(id)
    if(!joint) return
    offset.setFromEuler(rot.set(x,y,z,'YXZ'))
    joint.bone.quaternion.copy(joint.q).multiply(offset)
  }
  function draw(f, dt, state) {
    expressions(f)
    if (state.outfit !== wearing) {
      wearing = state.outfit
      for (const [id, list] of Object.entries(clothes)) for (const mesh of list) mesh.visible = id === wearing
    }
    model.rotation.y = state.turn * Math.PI / 180
    for(const {object,closed,side} of lids) object.visible=(f['eye'+side] < .26) === closed
    const yaw = f.yaw * Math.cos(model.rotation.y)
    const roll = f.roll * Math.cos(model.rotation.y)
    tilt('Head', -.115*f.pitch+.043*f.pet, .204*yaw, -.096*roll)
    tilt('Neck', -.027*f.pitch, .045*yaw, -.021*roll)
    const axis=Math.cos(model.rotation.y)
    tilt('Chest', -.015*f.breath + .021*f.dip, .055*yaw, -.019*f.chest*axis)
    tilt('Spine', .005*f.breath, .025*yaw, -.036*f.chest*axis)
    tilt('EarR', .031*f.breath, .062*f.ears, -.177*f.ears+.092*f.pet)
    tilt('EarL', -.045*f.breath, -.061*f.softEar, .20*f.softEar-.062*f.pet)
    tilt('Hair', .023*f.pitch, -.082*yaw, .059*f.hair+.028*f.lag)
    tilt('HairTip', .011*f.breath, -.044*f.hair, .064*f.tips-.062*roll+.058*f.lag)
    for (const side of ['L','R']) {
      const sign = side === 'L' ? 1 : -1
      const eye = bones.get('Eye'+side), pupil = bones.get('Pupil'+side)
      if (eye) eye.bone.scale.y = eye.s.y * (.045 + .955 * f['eye'+side])
      if (pupil) {
        pupil.bone.position.copy(pupil.p)
        const dx = f.gazeX * .0036 * Math.cos(model.rotation.y), dy = f.gazeY * .0019
        pupil.bone.position.x += dx
        pupil.bone.position.y += dy
        // The cornea slopes back towards each temple. Follow that surface
        // instead of allowing the inner edge of the iris to sink under it.
        pupil.bone.position.z += .00019 + Math.abs(dx)*.23 - dx*.33*sign + dy*.06
      }
      tilt('UpperArm'+side, .018*f.breath, .015*f.hair, sign * (.012*f.breath+.018*f.pet) + .014*f.sway)
      tilt('LowerArm'+side, .014*f.breath, .01*f.sway, .009*roll)
    }
    const scale = Math.max(devicePixelRatio, Math.min(1.7, 1560/canvas.clientHeight))
    const w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale)
    if(w !== canvas.width || h !== canvas.height) renderer.setSize(w,h,false)
    camera.left = -w/h
    camera.right = w/h
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
  }
  const info = {bones:[...bones.keys()], triangles, meshes:names.size, outfits:Object.fromEntries(Object.entries(clothes).map(([id,arr])=>[id,arr.length]))}
  return {canvas, draw, info, gl:renderer.getContext()}
}
