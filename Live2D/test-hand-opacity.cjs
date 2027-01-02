'use strict'
// Synthetic cropped hand and replay. No renderer or local art required.
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {hands,checkHandFrames,checkHandLayer}=require('./hand-opacity.cjs')
const model='ExusiaiF1',spec=hands[model]

test('check the hand itself even where hair hides the missing finger',()=>{
 const rig={id:model,origin:[-27,5]},layer={id:'handR',x:401,y:110}
 const pixels={width:84,height:122,data:Buffer.alloc(84*122*4)}
 const offset=(x,y)=>4*((y-115)*84+x-374)
 for(const point of spec.solid)pixels.data.set([253,221,210,255],offset(...point))
 const check=()=>checkHandLayer(rig,layer,pixels)
 check()
 for(const [x,y,rgba,error] of [
  [406,141,[253,221,210,0],/missing finger material/],
  [407,150,[253,221,210,38],/missing finger material/],
  [406,141,[255,255,255,255],/paper white/],
  [414,142,[253,221,210,255],/gap filled/]
 ]){
  const i=offset(x,y),original=Buffer.from(pixels.data.subarray(i,i+4))
  pixels.data.set(rgba,i)
  assert.throws(check,error)
  pixels.data.set(original,i)
 }
 check()
})

test('reject missing material, filled gaps and incomplete or stale replays',()=>{
 const good={model,frames:206,handProbes:{layer:spec.layer,track:spec.track},
  finger:{frames:202,lowest:255,gap:0,lowestAt:[1,404,135],gapAt:[1,413,138]},
  smallFinger:{frames:4,lowest:223,gap:20,lowestAt:[49,406,141],gapAt:[51,413,138]}}
 checkHandFrames(model,good)
 for(const [change,error] of [
  [{finger:{...good.finger,lowest:0}},/finger missing/],
  [{smallFinger:{...good.smallFinger,gap:255}},/gap filled/],
  [{finger:{...good.finger,frames:201}},/incomplete replay/],
  [{smallFinger:null},/missing hand measurements/],
  [{smallFinger:{...good.smallFinger,gap:NaN}},/invalid gap/],
  [{handProbes:{...good.handProbes,layer:'hair'}},/hand probes changed/],
  [{finger:{...good.finger,lowestAt:[0,404,135]}},/missing frame or coordinates/]
 ])assert.throws(()=>checkHandFrames(model,{...good,...change}),error)
})
