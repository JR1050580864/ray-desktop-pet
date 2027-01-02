// node runtime/test-viewport.mjs
import assert from 'node:assert/strict'
import { contains, desktopLayout, relativePoint } from './viewport.mjs'

const widest = 1.4705882352941178

for (const work of [
  {x:0, y:0, width:2560, height:1392},
  {x:0, y:0, width:1707, height:928},
  {x:-1080, y:-200, width:1080, height:1872}
]) {
  for (const u of [0,.5,.98]) for (const v of [.25,.99]) {
    const feet = {x:work.x+work.width*u, y:Math.round(work.y+work.height*v)}
    const layout = (aspect,height) => desktopLayout(work,widest,aspect,height,feet)
    const start = layout(.68,650)
    for (const aspect of [.55,.68,1,widest]) {
      let previous = 0
      for (const height of [1,220,410,650,910,1300,2000]) {
        const {host,bounds} = layout(aspect,height)
        assert.deepEqual(host,start.host)
        assert.ok(contains(work,host))
        assert.ok(contains(host,bounds))
        assert.equal(bounds.width,Math.round(aspect*bounds.height))
        assert.ok(bounds.height>=previous && bounds.height>=220 && bounds.height<=1300)
        previous = bounds.height
        assert.equal(bounds.y+bounds.height, Math.max(work.y+bounds.height,feet.y))
        const view = {...bounds,x:bounds.x-host.x,y:bounds.y-host.y}
        assert.deepEqual(relativePoint(view,view.x+view.width/2,view.y+view.height/2),[.5,.5])
        assert.ok(relativePoint(view,view.x-1,view.y)[0]<0)
      }
    }
    assert.deepEqual(layout(.68,650),start)
  }
}
const work = {x:0,y:0,width:1920,height:1040}, feet = {x:1900,y:1110}
const dragged = desktopLayout(work,widest,.55,600,feet,true)
assert.ok(!contains(work,dragged.bounds))
assert.ok(contains(dragged.host,desktopLayout(work,widest,widest,600,feet).bounds))
console.log('Stable host, feet, scaling limits and hit coordinates OK')
