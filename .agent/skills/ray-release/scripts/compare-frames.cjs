// Compare actual captures, including the face crops. WebGL draws into a
// premultiplied buffer. PNG stores straight RGB, so weight it by alpha again.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { PNG } = require('../../../../runtime/node_modules/pngjs')
const [left, right] = process.argv.slice(2)
const files = dir => fs.readdirSync(dir).filter(n => n.endsWith('.png')).sort()
const names = files(left)
assert.ok(names.length)
assert.deepEqual(files(right), names)
let maxDelta = 0, maxPixels = 0
for (const name of names) {
  const read = dir => fs.readFileSync(path.join(dir, name))
  const a = read(left), b = read(right)
  if (a.equals(b)) continue
  const x = PNG.sync.read(a), y = PNG.sync.read(b)
  assert.equal(x.width, y.width, name)
  assert.equal(x.height, y.height, name)
  let different = 0
  for (let i = 0; i < x.data.length; i += 4) {
    const ax = x.data[i + 3], ay = y.data[i + 3]
    let delta = Math.abs(ax - ay)
    for (let c = i; c < i + 3; c++) {
      delta = Math.max(delta, Math.abs(x.data[c] * ax - y.data[c] * ay) / 255)
    }
    if (delta > 4) throw Error(name + ' visible difference at pixel ' + i / 4 + ' of ' + delta)
    if (delta) different++
    maxDelta = Math.max(maxDelta, delta)
  }
  assert.ok(different <= x.width * x.height * 0.0025, name + ' differs in ' + different + ' pixels')
  maxPixels = Math.max(maxPixels, different)
}
console.log(JSON.stringify({ compared: names.length, maxDelta, maxPixels }))
