// node runtime/test-wardrobe.mjs [--installed]
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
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
const launchers = readdirSync(new URL('../',import.meta.url)).filter(name=>/^启动.*\.cmd$/i.test(name))
assert.deepEqual(launchers,['启动桌宠.cmd'],'All operators share the project launcher')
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
const slotsHumus=slotsFor(sample,'2D','Humus')
assert.deepEqual(slotsHumus.slice(0,3),['A1','A2','B1'])
const missing=operatorCatalog(entries,(_,m)=>m!=='HumusA2').Humus
assert.deepEqual(missing.slots,slotsHumus)
assert.deepEqual(Object.keys(missing.skins),slotsHumus.filter(k=>k!=='A2'))
switcher.operator('Humus')
assert.equal(local.outfit,'A1')
switcher.choose('B1')
assert.deepEqual(operatorFor(sample,'Humus',local.outfit).head,entries.Humus.skins.B1.head)
switcher.operator('Amiya')
switcher.choose('A2')
switcher.operator('Humus')
assert.equal(local.outfit,'B1')
switcher.choose()
assert.equal(local.outfit,'A1')
const marcille=slotsFor(sample,'2D','Marcille')
assert.deepEqual(marcille,['A1','A2','B'])
const partialMarcille=operatorCatalog(entries,(_,m)=>m!=='MarcilleA2').Marcille
assert.deepEqual(partialMarcille.slots,marcille)
assert.deepEqual(Object.keys(partialMarcille.skins),['A1','B'])
switcher.operator('Marcille')
switcher.choose('B')
switcher.operator('Amiya')
switcher.choose('A2')
switcher.operator('Marcille')
assert.equal(local.outfit,'B')
assert.deepEqual(operatorFor(sample,'Marcille','B').head,entries.Marcille.skins.B.head)
switcher.choose()
assert.equal(local.outfit,'A1')
const batch={
  Lappland:'A1 A2 B1 C1 C2 D1', Phantom:'A1 A2 B1 C1 D1 D2 E1',
  Exusiai:'A1 A2 B1 C1 D1 F1 F2 G1 G2', Logos:'A1 A2 B1 C1', Thorns:'A1 A2 B1 C1 D1 D2 E1'
}
for (const operator of ['Yao','Dagda','Lutuo','Zhisong','Meila',...Object.keys(batch)]) {
  const poses=batch[operator]?.split(' ')??(operator==='Dagda'?['A1','A2']:['A1','A2','B1'])
  assert.deepEqual(slotsFor(sample,'2D',operator),poses)
  const partial=operatorCatalog(entries,(_,model)=>model!==operator+'A2')[operator]
  assert.deepEqual(partial.slots,poses)
  assert.deepEqual(Object.keys(partial.skins),poses.filter(k=>k!=='A2'))
  switcher.operator(operator)
  for (const key of poses) {
    assert.equal(local.outfit,key)
    const frame=operatorFor(sample,operator,key)
    assert.equal(frame.skins[key],operator+key)
    assert.deepEqual(frame.head,entries[operator].skins[key].head??entries[operator].head)
    switcher.choose()
  }
  assert.equal(local.outfit,'A1')
  switcher.choose(poses.at(-1))
  switcher.operator('Amiya')
  switcher.operator(operator)
  assert.equal(local.outfit,poses.at(-1))
}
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
