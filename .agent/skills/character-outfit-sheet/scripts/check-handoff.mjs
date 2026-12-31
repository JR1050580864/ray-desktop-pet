// Read-only verification of the exact source files, never an approval.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'

function check(ok, reason) {
  if (!ok) throw new Error(reason)
}
const text = s => typeof s === 'string' && s.trim()
function verify(args) {
  const filesOnly = args.includes('--files-only')
  const [manifest, ...selected] = args.filter(s => s !== '--files-only')
  check(manifest, '用法  node check-handoff.mjs 角色名设定/正式设定.json [款号 ...] [--files-only]')
  const dir = path.dirname(path.resolve(manifest))
  const spec = JSON.parse(readFileSync(manifest, 'utf8').replace(/^\uFEFF/u, ''))
  const digests = new Map()
  function source(label, art) {
    check(text(art?.file) && !path.isAbsolute(art.file), label+' 需要相对文件名')
    check(/^[0-9a-f]{64}$/i.test(art.sha256), label+' 缺少有效的 SHA-256')
    const file = path.resolve(dir, art.file)
    if (!digests.has(file)) digests.set(file, createHash('sha256').update(readFileSync(file)).digest('hex'))
    check(digests.get(file) === art.sha256.toLowerCase(), label+' 文件与登记版本不符 '+art.file)
  }
  source('角色设定', spec.reference)
  for (const key of ['face','fit']) if (key in spec) source(key, spec[key])
  check(spec.skins && typeof spec.skins==='object' && !Array.isArray(spec.skins), '缺少 skins')
  const ids = selected.length ? [...new Set(selected)] : Object.keys(spec.skins)
  check(ids.length, '未选择任何服设')
  for (const id of ids) {
    check(Object.hasOwn(spec.skins,id), '清单没有该款 '+id)
    const skin = spec.skins[id]
    source(id,skin)
    for (const key of ['expressions','full']) if (key in skin) source(id+' '+key,skin[key])
    // The original Amiya manifest links its auxiliary C sheet at the root.
    if (Object.hasOwn(spec,'sheet'+id)) source('sheet'+id,spec['sheet'+id])
    if (filesOnly) continue
    check(skin.expressions, id+' 缺少表情原图')
    for (const key of ['keys','labels']) {
      const list = skin[key]
      check(Array.isArray(list) && list.length && list.every(text), id+' 缺少表情 '+key)
      check(new Set(list.map(s=>s.trim())).size===list.length,id+' 表情 '+key+' 重复')
    }
    check(skin.labels.length===skin.keys.length,id+' 表情名与动画键数量不同')
    console.log(id,skin.keys.map((key,i)=>`${i+1}. ${skin.labels[i]} → ${key}`).join(' / '))
  }
  console.log(ids.join('、')+' 共 '+digests.size+' 个来源文件一致。'+
    (filesOnly?'仅核文件。':'请逐格对照图像与表情顺序。')+'用户确认范围另查审阅记录。')
}
try { verify(process.argv.slice(2)) }
catch (error) { console.error(error.message); process.exitCode=1 }
