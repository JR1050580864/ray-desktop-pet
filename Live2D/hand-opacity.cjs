'use strict'
const assert=require('node:assert/strict')

// Points are in approved sheet pixels. Use wide, unobstructed interiors
// for tracking at window scale. Compare narrow edges on the layer itself.
const hands={
 ExusiaiF1:{
  layer:'handR',
  solid:[[402,130],[403,132],[404,135],[405,138],[406,141],[406,144],[407,147],[407,150],[410,156]],
  clear:[[412,132],[414,142],[415,150]],
  track:{solid:[[404,135],[406,141],[407,147]],clear:[[413,138]]},
  limits:{
   finger:{frames:202,minAlpha:245,maxGap:12},
   smallFinger:{frames:4,minAlpha:190,maxGap:47}
  }
 }
}

function checkHandFrames(model,report){
 const spec=hands[model]
 if(!spec)return
 assert.equal(report.model,model)
 assert.ok(spec.solid.length&&spec.track.solid.length,model+' missing solid probes')
 assert.ok(!spec.clear.length||spec.track.clear.length,model+' missing gap probes')
 assert.deepEqual(report.handProbes,{layer:spec.layer,track:spec.track},model+' hand probes changed, replay required')
 let total=0
 for(const [size,limit] of Object.entries(spec.limits)){
  const sample=report[size],where=model+' '+size
  assert.ok(sample,where+' missing hand measurements')
  assert.equal(sample.frames,limit.frames,where+' incomplete replay')
  for(const key of ['lowest','gap']){
   const n=sample[key]
   assert.ok(Number.isInteger(n)&&n>=0&&n<=255,where+' invalid '+key)
   const points=key==='lowest'?spec.track.solid:spec.track.clear
   if(!points.length)continue
   const [frame,u,v]=sample[key+'At']??[]
   assert.ok(Number.isInteger(frame)&&frame>0&&frame<=report.frames&&points.some(([x,y])=>u===x&&v===y),
    where+' missing frame or coordinates for '+key)
  }
  assert.ok(sample.lowest>=limit.minAlpha,where+' finger missing, minimum alpha '+sample.lowest+' at '+sample.lowestAt)
  assert.ok(sample.gap<=limit.maxGap,where+' gap filled, maximum alpha '+sample.gap+' at '+sample.gapAt)
  total+=sample.frames
 }
 assert.equal(total,report.frames,model+' missing hand frames')
}

// A fully opaque composite may be showing the hair behind a missing finger.
function checkHandLayer(rig,layer,pixels){
 const spec=hands[rig.id]
 assert.equal(layer.id,spec.layer)
 const [ox,oy]=rig.origin
 for(const [x,y] of spec.solid){
  const u=x-ox-layer.x,v=y-oy-layer.y
  const where=rig.id+' '+layer.id+' '+[x,y]
  assert.ok(u>=0&&v>=0&&u<pixels.width&&v<pixels.height,where+' outside hand')
  const i=4*(v*pixels.width+u),d=pixels.data
  assert.equal(d[i+3],255,where+' missing finger material')
  if(rig.id==='ExusiaiF1')assert.ok(d[i]>d[i+1]+6,where+' paper white in finger')
 }
 for(const [x,y] of spec.clear){
  const u=x-ox-layer.x,v=y-oy-layer.y
  if(u<0||v<0||u>=pixels.width||v>=pixels.height)continue
  assert.ok(pixels.data[4*(v*pixels.width+u)+3]<32,rig.id+' '+layer.id+' '+[x,y]+' gap filled')
 }
}
module.exports={hands,checkHandFrames,checkHandLayer}
