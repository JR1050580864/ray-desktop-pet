// node runtime/test-wardrobe.mjs [--installed]
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { liveCatalog, operatorCatalog, operatorFor, outfitsFor, slotsFor, wardrobe } from './wardrobe.mjs'

const read = file => JSON.parse(readFileSync(new URL('../shared/' + file, import.meta.url)))
const base = read('ray.json'), extra = read('live2d.json')
const common = Object.keys(base.outfits), full = [...common, ...Object.keys(extra)]
assert.deepEqual(full.slice(0,5), [...'ABCDE'])
const build = available => ({ ...base, ...liveCatalog(base.outfits, extra, available) })
const sheet = build(() => true)
const ids = (s, mode) => Object.keys(outfitsFor(s, mode))
assert.deepEqual(ids(sheet, '2D'), full)
assert.deepEqual(ids(sheet, '3D'), common)
assert.deepEqual(ids(base, '2D'), common)
assert.deepEqual(slotsFor(sheet, '2D'), full)
assert.deepEqual(slotsFor(sheet, '3D'), common)

const partial = build((id, file) => id !== 'E' || file !== 'export/E.p2lrt')
assert.deepEqual(ids(partial, '2D'), full.filter(k=>k!=='E'))
assert.deepEqual(slotsFor(partial, '2D'), full)
const absent = { mode: '2D', outfit: 'A' }
wardrobe(partial, absent).choose('E')
assert.equal(absent.outfit, 'A')
for (const variant of [base, partial, sheet]) {
  for (const mode of ['2D', '3D']) {
    const state = { mode, outfit: 'A' }, wear = wardrobe(variant, state)
    for (const id of [...ids(variant, mode).slice(1), 'A']) {
      wear.choose()
      assert.equal(state.outfit, id)
    }
  }
}
for (const outfit of common) for (const id of Object.keys(extra)) {
  const state = { mode: '2D', outfit }, wear = wardrobe(sheet, state)
  wear.choose(id)
  wear.mode('3D')
  wear.choose(id)
  assert.deepEqual(state, { operator:'Ray', mode: '3D', outfit })
  wear.mode('2D')
  assert.deepEqual(state, { operator:'Ray', mode: '2D', outfit: id })
  wear.mode('3D')
  wear.choose('C')
  wear.mode('2D')
  assert.deepEqual(state, { operator:'Ray', mode: '2D', outfit: 'C' })
}
const entries = read('operators.json')
const sample = {...sheet,operators:operatorCatalog(entries,(_,model)=>model!=='AmiyaB')}
const amiya = Object.keys(entries.Amiya.skins)
assert.deepEqual(amiya.slice(0,4),['A1','A2','B','C'])
assert.deepEqual(slotsFor(sample,'2D','Amiya'),amiya)
assert.deepEqual(Object.keys(outfitsFor(sample,'2D','Amiya')),amiya.filter(k=>k!=='B'))
assert.equal(operatorFor(sample,'Amiya','C').aspect,1)
assert.equal(operatorFor(sample,'Amiya','A1').aspect,entries.Amiya.aspect)
assert.deepEqual(operatorFor(sample,'Amiya','A2').head,entries.Amiya.skins.A2.head)
const local={mode:'2D',outfit:'B'},switcher=wardrobe(sample,local)
switcher.operator('Amiya')
assert.equal(local.outfit,'A1')
switcher.choose('A2')
switcher.choose()
assert.equal(local.outfit,'C')
switcher.operator('Chen')
switcher.operator('Ray')
assert.equal(local.outfit,'B')
switcher.operator('Amiya')
assert.equal(local.outfit,'C')
switcher.operator('Lemuen')
assert.equal(local.outfit,'A')
switcher.choose('C')
assert.equal(operatorFor(sample,'Lemuen','C').aspect,entries.Lemuen.skins.C.aspect)
switcher.operator('Amiya')
switcher.choose('B')
switcher.operator('Lemuen')
assert.equal(local.outfit,'C')
const absentB = operatorCatalog(entries,(_,m)=>m!=='LemuenB').Lemuen
const lemuen=Object.keys(entries.Lemuen.skins)
assert.deepEqual(lemuen.slice(0,3),['A','B','C'])
assert.deepEqual(absentB.slots,lemuen)
assert.deepEqual(Object.keys(absentB.skins),lemuen.filter(k=>k!=='B'))
const trial = {
  ...entries.Chen,
  skins:{A:entries.Chen.skins.A,B:{name:'未完成',model:'Pending'},C:{name:'试装',model:'Sample'}}
}
const operators = operatorCatalog({Chen:trial,Empty:{...trial,skins:{B:trial.skins.B}}},
  (_,model)=>model!=='Pending')
assert.deepEqual(Object.keys(operators),['Chen'])
const mixed = {...sheet,operators}
assert.deepEqual(slotsFor(mixed,'2D','Chen'),['A','B','C'])
assert.deepEqual(Object.keys(outfitsFor(mixed,'2D','Chen')),['A','C'])
assert.deepEqual(outfitsFor(mixed,'3D','Chen'),{})
const state = {mode:'2D',outfit:'B'}, wear = wardrobe(mixed,state)
wear.choose('E')
wear.mode('3D')
wear.operator('Chen')
wear.mode('3D')
wear.choose('B')
wear.choose('E')
wear.operator('Empty')
assert.deepEqual(state,{operator:'Chen',mode:'2D',outfit:'A'})
wear.choose()
assert.equal(state.outfit,'C')
wear.operator('Ray')
assert.equal(state.outfit,'E')
wear.mode('3D')
assert.equal(state.outfit,'B')
wear.operator('Chen')
assert.equal(state.outfit,'C')
wear.operator('Ray')
assert.deepEqual(state,{operator:'Ray',mode:'2D',outfit:'E'})
console.log('Live2D slots, cycling, fallback and restoration OK')
if (process.argv.includes('--installed')) {
  const installed = build((id, file) => {
    const stat = statSync(new URL('../Live2D/' + id + '/' + file, import.meta.url))
    assert.ok(stat.isFile() && stat.size > 0, id + '/' + file)
    return true
  })
  assert.deepEqual(ids(installed, '2D'), full)
  const roster = operatorCatalog(entries,(driver,model)=>{
    for(const file of ['runtime/'+driver+'.mjs','Live2D/'+model+'/rig.json','Live2D/'+model+'/export/'+model+'.p2lrt']) {
      assert.ok(statSync(new URL('../'+file,import.meta.url)).size>0,file)
    }
    return true
  })
  assert.deepEqual(Object.keys(roster),Object.keys(entries))
  for (const [id,entry] of Object.entries(entries)) {
    assert.deepEqual(Object.keys(roster[id].skins),Object.keys(entry.skins))
    for (const [key,skin] of Object.entries(entry.skins)) assert.equal(roster[id].skins[key],skin.model)
  }
  assert.equal(roster.Chen.skins.A,'Chen')
  console.log('Additional Live2D manifests and bindings present')
}
