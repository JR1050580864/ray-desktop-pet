import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Behavior} from './motion.mjs'
const config = JSON.parse(readFileSync(new URL('../shared/ray.json',import.meta.url)))
for (const fps of [24, 30, 60, 120]) {
  const b = new Behavior(config, () => .5)
  let state
  const run = (seconds, coords, drag = false) => {
    for(let i = 0; i < Math.round(seconds * fps); ++i) state = b.step(1 / fps, ...coords(i/fps), drag)
  }
  const pet = t => [.05 * Math.sin(t * Math.PI * 4), 0]
  run(.44, () => [.3, 0])
  assert.ok(state.yaw > .4 && state.yaw < state.gazeX)
  run(.2, pet)
  assert.equal(state.state, 'idle')
  run(1, () => [0,0])
  assert.equal(state.state, 'hover')
  run(1.25, pet)
  assert.equal(state.state, 'hover')
  run(.5, pet)
  assert.equal(state.state, 'pet')
  run(.4, () => [0,0])
  assert.equal(state.state, 'hover')
  run(2, t => [0,pet(t)[0]])
  assert.equal(state.state, 'pet')
  assert.ok(Math.abs(state.sway) < .01)
  run(2, pet, true)
  assert.equal(state.state, 'idle')
  run(2, () => [-.35, -.4])
  assert.ok(state.pet < .01 && state.yaw < 0 && state.pitch < 0)
  console.log(fps + ' fps • tracking, hover, stroke, recovery, drag OK')
  // The eyelids can close without changing the expression. A few noisy
  // pointer pixels do not count as a stroke, and a real stroke resets on exit.
  const h=new Behavior(config,()=>.46)
  const series=(seconds,xy)=>Array.from({length:Math.round(seconds*fps)},(_,i)=>{
    const q=h.step(1/fps,...xy(i/fps))
    for(const [key,val] of Object.entries(q)) if(typeof val==='number')assert.ok(Number.isFinite(val),key)
    return q
  })
  series(.55,()=>[.5,-.15])
  const watching=series(2.9,t=>[.0004*Math.sin(t*37),.038])
  assert.ok(watching.some(x=>x.rose>.76&&x.eyeL>.9&&x.mouth>.5))
  assert.ok(watching.some(x=>x.rose>.76&&x.eyeL<.17&&x.mouth>.5&&x.smile>.65))
  assert.ok(!watching.some(x=>x.state==='pet'))
  const delight=series(2.9,pet)
  const q=delight.at(-1)
  assert.ok(q.blush>.88&&q.smile>.9&&q.eyeR<.08&&q.rose<.05)
  assert.ok(delight.some(x=>x.sway>.18)&&delight.some(x=>x.sway<-.18))
  const released=series(2,()=>[-.45,-.2])
  assert.ok(released[0].state==='idle' && released[0].smile>.75)
  assert.ok(released.at(-1).blush<.03 && released.at(-1).mouth<.01)
  assert.ok(released.some(x=>Math.abs(x.lag)>.25))
  assert.ok(released.some(x=>Math.abs(x.ears-x.softEar)>.26))
  console.log(fps+' fps • smile through blink, jitter rejection, independent ears, follow-through OK')
}

