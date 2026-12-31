// Exercise the exact WebAssembly evaluator used by the desktop app, without a GPU or DOM.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const [, , id, staging, sourceHash] = process.argv
assert.match(id, /^[ABCDE]$/)
const folder = path.resolve(staging || path.join(__dirname, id, 'export'))
const sha = data => createHash('sha256').update(data).digest('hex')
const psd = sha(fs.readFileSync(path.join(__dirname, id, id + '.psd')))
const audit = path.join(folder, id + '.audit.json')
const previous = staging ? null : JSON.parse(fs.readFileSync(audit, 'utf8'))
if (previous) assert.equal(previous.id, id)
assert.equal(psd, previous ? previous.psd : sourceHash.toLowerCase(), id + ' PSD changed. Run export.ps1 again.')
const hashes = {}
function read(file, magic) {
  const full = path.resolve(folder, file)
  assert.ok(full.startsWith(folder + path.sep), 'Invalid reference ' + file)
  const bytes = fs.readFileSync(full)
  if (magic) assert.equal(bytes.toString('latin1', 0, magic.length), magic, file)
  hashes[file] = sha(bytes)
  return bytes
}
const json = file => JSON.parse(read(file).toString('utf8'))
const meta = json(id + '.psd2live.json')
const ref = json(id + '.model3.json').FileReferences
const params = json(ref.DisplayInfo).Parameters.map(p => p.Id)
const phy = json(ref.Physics)
const p2l = json(id + '.p2lrt.report.json')
assert.equal(meta.model, id)
assert.deepEqual(p2l.files, [id + '.p2lrt'])
assert.equal(p2l.compiler, '4.1.3')
assert.deepEqual(p2l.losses, [])
assert.equal(read(ref.Moc, 'MOC3')[4], meta.mocVersion)
for (const ext of ['.cmo3', '.can3']) read(id + ext, 'CAFF')
assert.equal(ref.Textures.length, meta.summary.atlasPages)
for (const file of ref.Textures) {
  const png = read(file, '\x89PNG\r\n\x1a\n')
  for (const offset of [16,20]) assert.equal(png.readUInt32BE(offset), meta.config.atlasSize)
}
assert.ok(phy.PhysicsSettings.length && phy.PhysicsSettings.length === phy.Meta.PhysicsSettingCount)
const parameter = name => assert.ok(params.includes(name), 'Unknown parameter ' + name)
for (const group of phy.PhysicsSettings) {
  group.Input.forEach(input => parameter(input.Source.Id))
  group.Output.forEach(output => parameter(output.Destination.Id))
}
const motions = Object.values(ref.Motions).flat()
for (const entry of motions) {
  const motion = json(entry.File)
  assert.ok(motion.Meta.Duration > 0 && motion.Curves.length === motion.Meta.CurveCount)
  motion.Curves.filter(c => c.Target === 'Parameter').forEach(c => parameter(c.Id))
}
for (const exp of ref.Expressions) json(exp.File).Parameters.forEach(p => parameter(p.Id))

const wasm = fs.readFileSync(path.join(__dirname, '..', 'runtime', 'lib', 'p2l_runtime.wasm'))
const api = new WebAssembly.Instance(new WebAssembly.Module(wasm), {}).exports
const bytes = read(id + '.p2lrt', 'P2LRT')
const ptr = api.p2l_alloc(bytes.length), err = api.p2l_alloc(512)
const string = at => {
  const chunk = new Uint8Array(api.memory.buffer, at)
  return new TextDecoder().decode(chunk.subarray(0, chunk.indexOf(0)))
}
new Uint8Array(api.memory.buffer, ptr, bytes.length).set(bytes)
const rig = api.p2l_rig_load(ptr, bytes.length, err, 512)
if (!rig) throw Error(string(err))
api.p2l_dealloc(ptr, bytes.length)
api.p2l_dealloc(err, 512)
const list = type => Array.from({length: api['p2l_' + type + '_count'](rig)},
  (_, i) => string(api['p2l_' + type + '_id'](rig, i)))
const ids = list('parameter'), meshes = list('mesh')
assert.deepEqual([...ids].sort(), [...params].sort())
assert.equal(meshes.length, meta.summary.drawables)
// C and E use the 23-mesh layout with no hanging tails.
const layout = id === 'E' ? 'C' : id
assert.deepEqual(meshes, require('./seams.baseline.json')[layout].meshNames, 'Rig ArtMesh names/order changed')
assert.equal(list('clip').length, motions.length)
assert.equal(list('expression').length, ref.Expressions.length)
api.p2l_behaviors(rig, 0)
function sample(name, value) {
  parameter('Param' + name)
  api.p2l_set_parameter(rig, ids.indexOf('Param' + name), value)
  api.p2l_update(rig, 0)
  return meshes.map((_, i) => new Float32Array(api.memory.buffer,
    api.p2l_mesh_vertices(rig, i), 2 * api.p2l_mesh_vertex_count(rig, i)).slice())
}
const probes = {}
for (const [name, value, match] of [
  ['EyeLOpen',0,/Eye(white|lash)L/], ['EyeROpen',0,/Eye(white|lash)R/],
  ['EyeBallX',0.5,/Irides/], ['AngleX',5,/Face|Hair/], ['Breath',1,/Topwear/],
  ['MouthForm',1,/Mouth/], ['BrowLY',1,/Brow/]
]) {
  const neutral = name.endsWith('Open') ? 1 : 0
  const before = sample(name, neutral), after = sample(name, value)
  let max = 0
  after.forEach((coords, i) => {
    assert.ok(coords.every(Number.isFinite), 'Non-finite vertex position')
    if (match.test(meshes[i])) coords.forEach((v, j) => { max = Math.max(max, Math.abs(v - before[i][j])) })
  })
  sample(name, neutral)
  probes[name] = {value, maxComponentDelta: +max.toFixed(4)}
  if (!['MouthForm','BrowLY'].includes(name)) assert.ok(max > 0.001, 'No mesh response for ' + name)
}
// Hold a slight turn for 25 frames. The head returns immediately, while the
// fringe must still move, then settle. Units are pixels in each source canvas.
function testDynamics() {
  const m = meshes.indexOf('ArtMeshFrontHair')
  assert.ok(m >= 0)
  const count = 2 * api.p2l_mesh_vertex_count(rig, m)
  const fringe = () => new Float32Array(api.memory.buffer, api.p2l_mesh_vertices(rig, m), count)
  const set = (name, value) => api.p2l_set_parameter(rig, ids.indexOf(name), value)
  let rest, peak = 0, delta = 0
  for (let frame = 0; frame < 250; frame++) {
    const turn = frame >= 75 && frame < 100
    set('ParamAngleX', turn ? 6 : 0)
    set('ParamBodyAngleX', turn ? 2 : 0)
    api.p2l_update(rig, 1/60)
    if (frame === 74) rest = fringe().slice()
    if (frame < 100) continue
    delta = fringe().reduce((max, v, i) => Math.max(max, Math.abs(v - rest[i])), 0)
    peak = Math.max(peak, delta)
  }
  assert.ok(peak > 0.1 && delta < 0.1, 'Check fringe motion and return to rest')
  list('clip').forEach((clip, i) => {
    api.p2l_play(rig, i)
    for (let frame = 0; frame < 36; frame++) api.p2l_update(rig, 1/60)
    assert.ok(api.p2l_clip_time(rig) > 0 && fringe().every(Number.isFinite), 'Clip failed: ' + clip)
  })
  console.log(id + ' fringe after release: peak ' + peak.toFixed(3) + ' px, final ' + delta.toFixed(3) + ' px')
}
testDynamics()
api.p2l_rig_free(rig)
const report = {
  id, psd, wasm: sha(wasm), compiler: p2l.compiler, canvas: meta.canvas,
  ...meta.summary, physicsGroups: phy.PhysicsSettings.length, motions: motions.length,
  expressions: ref.Expressions.length, probes, warnings: meta.warnings, files: hashes
}
if (previous) assert.deepEqual(previous.files, hashes, 'Export files changed since build')
else fs.writeFileSync(audit, JSON.stringify(report, null, 2) + '\n')
console.log(id + ' OK: ' + meshes.length + ' meshes, ' + ids.length + ' parameters, ' +
  report.physicsGroups + ' physics groups. Static probes: ' +
  Object.keys(probes).filter(k => !probes[k].maxComponentDelta).join(', '))
