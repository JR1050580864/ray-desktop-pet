// node review-board.mjs 复核.json 原图对照.html [--check]
// node review-board.mjs --sources 立绘目录 原图浏览.html [--check]
// PNGs stay in place. Coordinates are [id, x, y, width, height] in the
// original image, or [id] for the entire sheet. No browser server required.
import {readFileSync, writeFileSync, readdirSync} from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {crc32} from 'node:zlib'

function requireValue(test, message) {
  if (!test) throw Error(message)
}
const text = s => typeof s === 'string' && s.trim()
const object = x => x && typeof x === 'object' && !Array.isArray(x)

function pngInfo(file) {
  const data = readFileSync(file)
  const bad = 'PNG 文件损坏或不完整 ' + file
  requireValue(data.length > 44 && data.toString('hex', 0, 16) === '89504e470d0a1a0a0000000d49484452', bad)
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20)
  let pos = 8, pixels = false, done = false
  while (pos + 12 <= data.length) {
    const tag = data.toString('ascii', pos + 4, pos + 8)
    const end = pos + 8 + data.readUInt32BE(pos)
    requireValue(end + 4 <= data.length && crc32(data.subarray(pos + 4, end)) === data.readUInt32BE(end), bad)
    if (tag === 'IDAT') pixels = true
    if (tag === 'IEND') { done = true; break }
    pos = end + 4
  }
  requireValue(width && height && pixels && done, bad)
  // Updating a drawing can invalidate the observations even at the same size.
  return {width, height, sha256:createHash('sha256').update(data).digest('hex')}
}

function sources(root) {
  const images={}, items=[]
  function scan(dir) {
    for(const f of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}))){
      const full=path.join(dir,f.name)
      if(f.isDirectory()&&!f.name.startsWith('.'))scan(full)
      if(!f.isFile()||!f.name.toLowerCase().endsWith('.png'))continue
      const id='R'+(items.length+1), file=path.relative(root,full)
      images[id]={file,name:id+' · '+f.name}
      items.push({title:path.parse(file).name,status:'原图',note:file,views:[[id]]})
    }
  }
  scan(root)
  requireValue(items.length,'目录中没有可浏览的 PNG')
  return {title:path.basename(root)+' · 核心立绘', subtitle:'按原始透明度显示 PNG，可切换底色。其他格式请单独查看。',images,items}
}

function validate(input, output, browse) {
  const {title, subtitle, images, items} = browse ? sources(input) : JSON.parse(readFileSync(input, 'utf8').replace(/^\uFEFF/, ''))
  requireValue(text(title) && typeof subtitle === 'string', '请填写 title 和 subtitle')
  requireValue(object(images) && Array.isArray(items) && items.length, '需要图片表 images 与非空的复核清单 items')
  const refs = Object.create(null)
  for (const [id, entry] of Object.entries(images)) {
    requireValue(text(id) && object(entry) && text(entry.file) && text(entry.name), '缺少图片标识、文件名或标签 ' + id)
    const local = entry.file.replaceAll('\\', '/')
    requireValue(!/^(?:\/|[a-z]+:)/i.test(local) && /\.png$/i.test(local), '请填写本机 PNG 的相对路径 ' + local)
    const file = path.resolve(browse?input:path.dirname(input), local)
    const rel = path.relative(path.dirname(output), file)
    requireValue(!path.isAbsolute(rel), '请把页面和参考图放在同一磁盘')
    refs[id] = {name:entry.name, url:rel.split(path.sep).map(encodeURIComponent).join('/'), ...pngInfo(file)}
  }
  const list = items.map((item, i) => {
    const label = '第 ' + (i + 1) + ' 项'
    requireValue(object(item) && text(item.title) && text(item.status) && text(item.note), label + '缺少标题、状态或观察说明')
    requireValue(Array.isArray(item.views) && item.views.length >= (browse?1:2), label + '需要至少两张对照图')
    const views = item.views.map(view => {
      requireValue(Array.isArray(view) && [1,5].includes(view.length) && text(view[0]), label + '应使用 [图名] 或 [图名,x,y,w,h]')
      const [id,x=0,y=0,w=refs[id]?.width,h=refs[id]?.height] = view
      requireValue(refs[id], label + '引用了未登记的图片 ' + id)
      const {width, height} = refs[id]
      requireValue([x,y,w,h].every(Number.isSafeInteger) && x >= 0 && y >= 0 && w > 0 && h > 0 &&
        x + w <= width && y + h <= height, label + '的区域无效或超出 ' + id + ' (' + width + '×' + height + ')')
      return [id,x,y,w,h]
    })
    return {title:item.title, status:item.status, note:item.note, views}
  })
  return {title, subtitle, images:refs, items:list}
}

function render({title, subtitle, items, images}) {
  const byId = id => document.getElementById(id)
  const el = (tag, content, cls) => {
    const node = document.createElement(tag)
    if (content != null) node.textContent = content
    if (cls) node.className = cls
    return node
  }
  const serial = n => String(n).padStart(2, '0')
  const tone = value => /^(吻合|一致|已修正|已修复|相符)$/.test(value) ? 'same' :
    /推定|未知|补全|待核|待定|推测|提案/.test(value) ? 'uncertain' : 'change'
  byId('title').textContent = title
  byId('subtitle').textContent = subtitle
  byId('total').textContent = serial(items.length)
  const nav = byId('toc'), select = byId('pick')
  let current = -1
  items.forEach((item, i) => {
    const link = el('a')
    link.href = '#' + (i + 1)
    link.append(el('small', serial(i+1)), el('span', item.title), el('i', item.status, tone(item.status)))
    link.title = item.status
    nav.append(link)
    select.add(new Option(serial(i+1) + '　' + item.title + ' · ' + item.status, i))
  })
  function panel([id,x,y,w,h]) {
    const ref = images[id], link = el('a'), box = el('div', null, 'stage')
    const caption = el('div', null, 'caption')
    link.target = '_blank'
    link.rel = 'noopener'
    link.href = ref.url
    link.title = '打开原图 · ' + ref.name + '　(' + x + ', ' + y + ')'
    caption.append(el('b', ref.name), el('small', w + ' × ' + h), el('span', '↗'))
    // Render just the requested rectangle at the original pixel density.
    // Normal alpha compositing keeps hidden RGB values out of the preview.
    const img = new Image()
    img.onload = () => {
      if (!link.isConnected) return
      const view = el('canvas')
      view.width = w; view.height = h
      view.getContext('2d').drawImage(img, x,y,w,h, 0,0,w,h)
      box.replaceChildren(view)
    }
    img.onerror = () => box.replaceChildren(el('span', '未找到原图，请检查相对路径'))
    link.append(caption, box)
    img.src = ref.url
    return link
  }
  function show() {
    const index = Number(location.hash.slice(1)) - 1
    current = Number.isInteger(index) && index >= 0 && index < items.length ? index : 0
    const item = items[current]
    for (const [i, link] of [...nav.children].entries()) link.setAttribute('aria-current', i===current ? 'page' : 'false')
    nav.children[current].scrollIntoView({block:'nearest'})
    select.value = current
    byId('name').textContent = item.title
    byId('status').textContent = item.status
    byId('status').className = tone(item.status)
    byId('note').textContent = item.note
    byId('number').textContent = serial(current+1) + ' / ' + serial(items.length)
    byId('prev').disabled = !current
    byId('next').disabled = current === items.length-1
    const grid = byId('views')
    grid.style.setProperty('--columns', Math.min(3, item.views.length))
    grid.replaceChildren(...item.views.map(panel))
  }
  function move(n) {
    if (n >= 0 && n < items.length) location.hash = n + 1
  }
  byId('prev').onclick = () => move(current - 1)
  byId('next').onclick = () => move(current + 1)
  byId('bg').onclick = () => {
    const dark = document.body.classList.toggle('dark')
    byId('bg').setAttribute('aria-pressed', dark)
    byId('bg').textContent = dark ? '切换浅底' : '切换深底'
  }
  select.onchange = () => move(+select.value)
  addEventListener('keydown', e => {
    if (e.target === select || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'ArrowLeft') move(current-1)
    if (e.key === 'ArrowRight') move(current+1)
  })
  addEventListener('hashchange', show)
  show()
}

function page(data) {
  const safe = JSON.stringify(data).replaceAll('<', '\\u003c')
  const title = data.title.replaceAll('&','&amp;').replaceAll('<','&lt;')
  return `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${title}</title>
<style>
*{box-sizing:border-box}
:root{--ink:#222741;--soft:#66687a;--rule:#d9d7d1;--red:#a7302e;--serif:"Songti SC","Noto Serif CJK SC",SimSun,serif}
body{margin:auto;max-width:1760px;padding:clamp(18px,3vw,52px);color:var(--ink);background:#faf9f5;font:15px/1.6 "Microsoft YaHei","PingFang SC",sans-serif}
header,.row,footer,.caption,h2{display:flex;align-items:center;gap:14px}
header{border-bottom:2px solid var(--ink);padding-bottom:20px;justify-content:space-between}
h1,h2,p,figure{margin:0}h1,h2{font:700 clamp(25px,2.45vw,40px)/1.3 var(--serif);letter-spacing:.04em}
h1::before{content:"";display:inline-block;height:.83em;width:.18em;transform:skew(-14deg);background:var(--red);margin-right:.48em}
#subtitle{margin-top:7px;color:var(--soft);font-size:14px}
button,select{background:none;border:1px solid #cac9ca;border-radius:3px;font:inherit;color:inherit;cursor:pointer;padding:6px 14px;white-space:nowrap}
button:hover:not(:disabled),select:hover{border-color:var(--ink)}button:disabled{opacity:.35;cursor:default}
button[aria-pressed=true],#next:not(:disabled){background:var(--ink);color:white;border-color:var(--ink)}
main{display:grid;grid-template-columns:clamp(190px,18vw,265px) minmax(0,1fr);gap:clamp(20px,3vw,52px);margin-top:26px}
aside{border-right:1px solid var(--rule);padding-right:16px}
.row{font-weight:600;color:var(--soft);font-size:14px;justify-content:space-between;margin-bottom:10px}
nav{max-height:calc(100dvh - 222px);min-height:230px;overflow-y:auto;scrollbar-width:thin}
a{color:inherit;text-decoration:none;overflow-wrap:anywhere}nav a{display:grid;grid-template-columns:20px 1fr auto;align-items:center;gap:8px;padding:11px 10px;border-bottom:1px solid var(--rule)}
nav a:hover{background:#efeee9}nav a[aria-current=page]{background:#e8e8f0;box-shadow:inset 3px 0 var(--ink);font-weight:600}
small,#number,#total{font:13px/1.5 Consolas,monospace;color:var(--soft)}
.same{color:#326866}.change{color:var(--red)}.uncertain{color:#936121}
i{font-size:12px;font-style:normal;max-width:6em;text-align:right}
select{display:none}h2{font-size:clamp(22px,2vw,32px)}#status{font:600 15px/1.4 "Microsoft YaHei",sans-serif;white-space:nowrap}
#note{margin:9px 0 20px;max-width:80em;line-height:1.8;white-space:pre-line}
#views{display:grid;grid-template-columns:repeat(var(--columns),minmax(0,1fr));gap:clamp(10px,1.3vw,24px)}
#views a{display:block;border:1px solid var(--rule);background:#fff}#views a:hover{border-color:#727792}
.caption{padding:10px 14px;gap:10px;border-bottom:1px solid var(--rule);font-size:14px}
.caption small{margin-left:auto;white-space:nowrap}.caption span{color:var(--red);font-size:17px}
.stage{height:clamp(280px,calc(100dvh - 412px),710px);display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;background:#f0efed;overflow:hidden}
.dark .stage{background:#202539;color:white}.stage canvas{display:block;width:100%;height:100%;object-fit:contain;min-height:0;min-width:0}
footer{margin-top:19px;justify-content:flex-end}footer small{margin-right:auto;font-family:inherit}
@media(max-width:980px){
  main{display:block;margin-top:16px}aside{display:none}select{display:block;width:100%;margin-bottom:16px}footer small{display:none}
  .caption{padding:8px;gap:6px;flex-wrap:wrap}.stage{height:clamp(220px,47vw,460px)}
}
@media(max-width:650px){
  header{display:block;padding-bottom:12px}#bg{margin-top:10px;font-size:13px}
  #views{grid-template-columns:repeat(min(2,var(--columns)),minmax(0,1fr))}.stage{height:50vw}.caption small{display:none}.caption span{margin-left:auto}
  section{display:flex;flex-direction:column}footer{order:-1;margin:0 0 14px;gap:9px}#number{margin-right:auto}#note{font-size:14px;margin-bottom:12px}
}
</style>
<header><div><h1 id="title"></h1><p id="subtitle"></p></div><button id="bg" aria-pressed="false">切换深底</button></header>
<main>
<aside><div class="row">复核目录 <span id="total"></span></div><nav id="toc" aria-label="复核目录"></nav></aside>
<section>
<select id="pick" aria-label="复核目录"></select>
<div aria-live="polite"><h2><span id="name"></span><span id="status"></span></h2><p id="note"></p></div>
<div id="views"></div>
<footer><small>点击图片查看原图　·　方向键切换条目</small><span id="number"></span><button id="prev">← 上一项</button><button id="next">下一项 →</button></footer>
</section>
</main>
<script type="application/json" id="data">${safe}</script>
<script>(${render.toString()})(JSON.parse(document.getElementById('data').textContent))</script>
</html>
`
}

try {
  const browse=process.argv[2]==='--sources'
  const [input, output, flag, ...rest] = process.argv.slice(browse?3:2)
  requireValue(input && /\.html?$/i.test(output) && (!flag || flag==='--check') && !rest.length,
    '用法　node review-board.mjs 复核.json 原图对照.html [--check] 或 --sources 立绘目录 原图浏览.html [--check]')
  const data = validate(path.resolve(input),path.resolve(output),browse)
  const html = page(data)
  if (flag) requireValue(readFileSync(output,'utf8') === html, '页面已过期，请复核图像与说明后重新生成')
  else writeFileSync(output,html)
  console.log(flag?'校验通过':'已生成', output, '·', Object.keys(data.images).length, '幅图 ·', data.items.length, '项')
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
