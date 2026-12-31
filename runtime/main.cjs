const { app, BrowserWindow, Menu, Tray, nativeImage, ipcMain, protocol, screen, dialog } = require('electron')
const { readFile, writeFile, mkdir } = require('node:fs/promises')
const { join, resolve, sep, extname } = require('node:path')
const { PNG } = require('pngjs')
const { liveCatalog, operatorCatalog, operatorFor, outfitsFor, slotsFor, wardrobe } = require('./wardrobe.mjs')
const sheet = { ...require('../shared/ray.json') }
const compare = process.argv.includes('--compare')
const trace = process.argv.includes('--trace')
const turn = process.argv.includes('--turn')
const movie = process.argv.includes('--movie') || compare || turn
const qa = process.argv.includes('--qa') || movie || trace
const smoke = process.argv.includes('--smoke')
const testing = qa || smoke
const only = process.argv.find(arg => /^--only=(2D|3D)$/.test(arg))?.slice(7)
const root = resolve(__dirname, '..')
const qaPath = join(__dirname, '.qa')
const previewPath = join(root,'预览')
app.setPath('userData', join(__dirname, testing ? '.session-qa' : '.session'))
app.setAppUserModelId('Ray.OfflinePet')
if (qa) app.commandLine.appendSwitch('force-device-scale-factor', '1')
if (smoke && !app.commandLine.hasSwitch('force-device-scale-factor'))
  app.commandLine.appendSwitch('force-device-scale-factor', '1.5')
protocol.registerSchemesAsPrivileged([{ scheme: 'ray', privileges: {
  standard: true, secure: true, supportFetchAPI: true, corsEnabled: true
}}])
const mime = {
  '.wasm': 'application/wasm', '.mjs': 'text/javascript', '.js': 'text/javascript',
  '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.json': 'application/json',
  '.p2lrt': 'application/octet-stream', '.glb': 'model/gltf-binary'
}
async function assets(request) {
  const url = new URL(request.url)
  let name = decodeURIComponent(url.pathname.slice(1))
  if ((turn || compare) && url.hostname==='pet' && request.method==='GET'){
    if(/^runtime\/v2\/(?:motion|puppet|expression|drape)\.mjs$/.test(name))
      return new Response(await readFile(join(previewPath,'第二版','基线',name.slice(11))),{headers:{'Content-Type':mime['.mjs']}})
    if (/^runtime\/v2\/(?:lib\/p2l(?:\.js|_runtime\.wasm)|probe\.mjs)$/.test(name))
      name=name.replace('v2/','')
  }
  const base=compare && /^(?:runtime\/v1-(motion\.mjs|puppet\.mjs|solid\.mjs)|baseline\/(Ray\.glb|[ABCD]\.p2lrt))$/.exec(name)
  if (base && url.hostname==='pet' && request.method==='GET'){
    const id=base[1] || base[2]
    const b=await readFile(join(previewPath,'初版','基线',id))
    return new Response(b,{headers:{'Content-Type':mime[extname(id)]}})
  }
  const file = resolve(root, name)
  const model = /^Live2D\/([A-Za-z][\w-]*)\/[\w./-]+\.(p2lrt|png|json)$/.exec(name)
  const permittedModel = model && (Object.hasOwn(sheet.live2D ?? sheet.outfits,model[1]) ||
    Object.values(sheet.operators ?? {}).some(op=>Object.values(op.skins).includes(model[1])))
  if (url.hostname !== 'pet' || request.method !== 'GET' || !file.startsWith(root + sep)
    || name.includes('..') || name.includes('\\') || name.includes(':') ||
    (!permittedModel && !/^(runtime\/([a-z0-9-]+\.mjs|index\.html|lib\/p2l[\w.]+|node_modules\/three\/[\w./-]+\.js)|3D\/Ray\.glb)$/.test(name)))
    return new Response('Forbidden', { status: 403 })
  try {
    return new Response(await readFile(file), { headers: { 'Content-Type': mime[extname(file)], 'Cache-Control':'no-store' } })
  } catch { return new Response('Missing ' + name, { status: 404 }) }
}
let win, tray, timer, drag, menuOpen = false, ignoring = false, trayKey
// Keep the requested DIP size. At fractional DPI, Electron can round the
// bounds outwards, so reusing the measured size on every move causes growth.
let petSize
const modes = ['2D','3D']
const state = { mode: process.argv.includes('--3d') ? '3D' : sheet.defaultMode, outfit: sheet.defaultOutfit, follow: true, turn: 0 }
// Source checkout only. The four-outfit distribution and legacy replays
// use the common sheet and never request the optional bindings.
if (!movie && !trace) {
  const { statSync, readFileSync } = require('node:fs')
  const extra = require('../shared/live2d.json')
  const present = (...parts) => {
    const asset = statSync(join(root,...parts), { throwIfNoEntry: false })
    return asset?.isFile() && asset.size > 0
  }
  Object.assign(sheet, liveCatalog(sheet.outfits, extra, (id, file) => present('Live2D',id,file)))
  sheet.operators = operatorCatalog(require('../shared/operators.json'), (driver,id) => {
    if (!present('runtime',driver+'.mjs') || !present('Live2D',id,'export',id+'.p2lrt')) return false
    try {
      const rig = JSON.parse(readFileSync(join(root,'Live2D',id,'rig.json'),'utf8'))
      return rig.layers?.length && rig.layers.every(({file}) =>
        /^parts\/[\w.-]+\.png$/.test(file) && present('Live2D',id,file))
    } catch { return false }
  })
}
const clamp = (n, a, b) => Math.min(Math.max(n,a),b)
const wear = wardrobe(sheet, state)
const requestedOperator = args => args.find(arg=>arg.startsWith('--operator='))?.slice(11)
const currentOperator = () => operatorFor(sheet,state.operator,state.outfit)
if (!qa && requestedOperator(process.argv)) wear.operator(requestedOperator(process.argv))
function send() {
  win.webContents.send('state', state)
  const key=[state.operator,state.mode,state.outfit,state.follow].join('/')
  if (tray && trayKey!==key) {
    trayKey=key
    tray.setToolTip(currentOperator().name+'  ·  ' + state.mode + '  /  ' + outfitsFor(sheet,state.mode,state.operator)[state.outfit])
    tray.setContextMenu(menu())
  }
}
function box(height, work = screen.getPrimaryDisplay().workArea) {
  const aspect = currentOperator().aspect
  const h = Math.round(clamp(height, 220, Math.min(work.height - 16, (work.width-16)/aspect, 1300)))
  return { width: Math.round(h * aspect), height: h }
}
function reset() {
  const a = screen.getPrimaryDisplay().workArea
  petSize = box(Math.min(a.height * .58, 650), a)
  win.setBounds({ ...petSize, x:a.x+a.width-petSize.width-32, y:a.y+a.height-petSize.height-16 })
  state.turn = 0
}
function resizeFromFeet(factor) {
  const b = win.getContentBounds(), a = screen.getDisplayMatching(b).workArea
  const s = box(petSize.height * factor, a)
  const x = Math.round(clamp(b.x + (petSize.width-s.width)/2, a.x, a.x+a.width-s.width))
  const y = Math.round(clamp(b.y+petSize.height-s.height, a.y, a.y+a.height-s.height))
  petSize = s
  win.setBounds({ ...petSize,x,y })
}
function action(what, value) {
  if (what === 'quit') return app.quit()
  const prior = state.operator, previousAspect = currentOperator().aspect
  if (what === 'operator') wear.operator(value)
  if (what === 'loadFailed') {
    const {failed,previous,reason} = value
    if (['mode','operator','outfit'].some(k=>failed[k]!==state[k])) return
    wear.operator(previous.operator)
    wear.mode(previous.mode)
    wear.choose(previous.outfit)
    if (!testing) dialog.showMessageBox(win,{type:'error',title:'切换失败',
      message:'未能加载这套分层模型，已保留原来的角色。',detail:String(reason)})
  }
  if (what === 'outfit') wear.choose(value)
  if (prior !== state.operator || currentOperator().aspect!==previousAspect) {
    drag = null
    resizeFromFeet(1)
  }
  if (what === 'mode') wear.mode(modes.includes(value) ? value : modes.find(m => m !== state.mode))
  if (what === 'follow') state.follow = !state.follow
  if (what === 'turn' && Number.isFinite(value)) state.turn = value % 360
  if (what === 'reset') reset()
  if (what === 'zoom' && !drag && Number.isFinite(value)) resizeFromFeet(clamp(value,.8,1.2))
  if (what === 'menu') {
    menuOpen = true
    drag = null
    menu().popup({window:win, callback:() => { menuOpen = false }})
    return
  }
  if (what === 'drop' && drag && currentOperator().driver) {
    if (Number.isFinite(value?.x) && Number.isFinite(value?.y)) pointer(value)
    drag = null
    pointer()
    return
  }
  if (what === 'drag') {
    // Very short drags can begin and end between two 25 ms pointer samples.
    const point = currentOperator().driver && Number.isFinite(value?.x) && Number.isFinite(value?.y)
      ? value : screen.getCursorScreenPoint()
    drag = value ? { ...point, window: win.getContentBounds() } : null
    return
  }
  send()
}
function menu() {
  const {operator,mode} = state
  const options = outfitsFor(sheet,mode,operator), slots = slotsFor(sheet,mode,operator)
  const numbers = Object.keys(options).map(id => slots.indexOf(id) + 1)
  const name = currentOperator().name, ray = operator === 'Ray'
  const operators = ['Ray',...Object.keys(sheet.operators ?? {})]
  const skins = Object.entries(options).map(([id,label],i)=>({
    id:'skin-'+id,label:id+'    '+label+(numbers[i]<=9?'\t'+numbers[i]:''),
    type:'radio',checked:state.outfit===id,click:()=>action('outfit',id)
  }))
  const controls = ray ? '  ·  Tab 切换模型\n3D 下按住 Shift 拖动可转身，按 0 回正。\n按 Esc 退出。' : '\n按 Esc 退出。'
  return Menu.buildFromTemplate([
    ...(operators.length>1 ? [
      {id:'operators',label:'切换干员    '+name,submenu:operators.map(id=>({
        id:'operator-'+id,label:operatorFor(sheet,id).name,type:'radio',checked:operator===id,click:()=>action('operator',id)
      }))},
      {id:'skins',label:'选择皮肤    '+state.outfit+' · '+options[state.outfit],submenu:skins},
      {type:'separator'}
    ] : [{label:'莱伊   /   模型', enabled:false}]),
    ...modes.map(m => ({id:'mode-'+m,label:m === '2D' ? 'Live2D 分层模型' : '3D 骨骼模型', enabled:ray || m==='2D', type:'radio', checked:state.mode === m, click:()=>action('mode',m)})),
    ...(operators.length===1 ? [{type:'separator'},...skins] : []),
    {type:'separator'},
    {label:'跟随鼠标',type:'checkbox',checked:state.follow,click:()=>action('follow')},
    {label:'3D 视角', enabled:state.mode === '3D', submenu:[['正面',0],['斜侧',35],['侧面',90],['背面',180],['另一侧',-90]].map(([label,d])=>({label, click:()=>action('turn',d)}))},
    {label:'恢复位置、大小和视角',click:()=>action('reset')},
    {label:'操作说明',click:()=>dialog.showMessageBox(win,{title:name,message:'在头顶停留，或轻轻来回抚摸约 1.5 秒',
      detail:(operators.length>1?'右键角色或托盘图标可切换干员和选择皮肤。\n':'')+
        (['Amiya','Lemuen'].includes(operator)?'鼠标放在头部以外静止约 6–13 秒，'+name+'会随机变换表情。\n':'')+
        '左键拖动  ·  滚轮缩放  ·  双击换装\n按 '+numbers.filter(n=>n<=9).join('、')+' 选择皮肤'+controls,buttons:['知道了']})},
    {type:'separator'}, {label:operators.length>1?'退出桌宠':'退出莱伊',click:()=>action('quit')}
  ])
}
function pointer(pos = screen.getCursorScreenPoint()) {
  const b = win.getContentBounds()
  if (drag) {
    const a = screen.getDisplayNearestPoint(pos).workArea
    const x = Math.round(clamp(pos.x - drag.x + drag.window.x, a.x-b.width*.65, a.x+a.width-b.width*.35))
    const y = Math.round(clamp(pos.y - drag.y + drag.window.y, a.y-b.height*.10, a.y+a.height-b.height*.24))
    if (x !== b.x || y !== b.y) {
      win.setBounds({ ...petSize, x, y })
      b.x = x
      b.y = y
    }
  }
  win.webContents.send('pointer', [(pos.x-b.x)/b.width, (pos.y-b.y)/b.height, !!drag || menuOpen])
}
function trayIcon() {
  const png = new PNG({width:48,height:48})
  for(let y=0;y<48;y++) for(let x=0;x<48;x++){
    const ear = ((x-13-.38*y)/5)**2+((y-14)/14)**2 < 1 || ((x-33)/12)**2+((y-16-.24*(x-33))/4.5)**2 < 1
    const face = ((x-23)/17)**2 + ((y-30)/15)**2 < 1
    const eye = Math.abs(y-31)<3 && Math.abs(Math.abs(x-23)-7)<2
    if (ear || face) png.data.set(eye?[254,244,218,255]:[185,61,97,255], (y*48+x)*4)
  }
  return nativeImage.createFromBuffer(PNG.sync.write(png))
}
function failure(e) {
  if (testing) {
    const msg = String(e?.stack || e)
    console.error(msg)
    return writeFile(join(qaPath,'failure.txt'), msg).finally(()=>app.exit(1))
  }
  dialog.showErrorBox(currentOperator().name+'启动失败', String(e?.message || e))
  app.quit()
}
async function launch() {
  await mkdir(qaPath, {recursive:true})
  protocol.handle('ray', assets)
  win = new BrowserWindow({
    width:440, height:800, frame:false, show:false, resizable:false,
    title:currentOperator().name, transparent:true, hasShadow:false, backgroundColor:'#00000000',
    skipTaskbar:true, alwaysOnTop:!testing, maximizable:false, fullscreenable:false,
    webPreferences:{ preload:join(__dirname,'preload.cjs'), sandbox:true, contextIsolation:true,
      nodeIntegration:false, webSecurity:true, backgroundThrottling:false }
  })
  const wc = win.webContents
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  wc.on('will-navigate',e=>e.preventDefault())
  wc.on('render-process-gone',(_,details)=>failure(details.reason))
  wc.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false))
  wc.on('console-message',details=>{ if(testing && details.level !== 'info') console.log(details.message) })
  if (qa) {
    setTimeout(()=>failure('QA timeout'), movie || trace ? 360000 : 120000).unref()
    await mkdir(previewPath,{recursive:true})
    if (trace) await mkdir(join(qaPath,'turn'),{recursive:true})
    if (movie) {
      const {spawn} = require('node:child_process')
      const ffmpeg = join(__dirname,'node_modules','@ffmpeg-installer','win32-x64','ffmpeg.exe')
      const enc = spawn(ffmpeg,['-loglevel','error','-f','rawvideo','-vcodec','rawvideo','-s','1440x960','-pix_fmt','rgba','-r','30',
        '-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart','-y',
        join(previewPath,turn?'莱伊-转身与俯仰.mp4':compare?'莱伊-初版与第二版.mp4':'莱伊-双路线动作演示.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']})
      const finished = new Promise(resolve=>enc.once('close',resolve))
      enc.on('error',failure)
      enc.stdin.on('error',failure)
      ipcMain.handle('frame',async (_,bytes)=>{
        if (bytes === null) {
          enc.stdin.end()
          const code=await finished
          if (code!==0) throw Error('视频编码错误 '+code)
          return
        }
        if (bytes.byteLength !== 1440*960*4) throw Error('Invalid video frame')
        if (!enc.stdin.write(Buffer.from(bytes))) await new Promise(resolve=>enc.stdin.once('drain',resolve))
      })
    }
    ipcMain.handle('proof',async (_,id,data)=>{
      if(!/^[a-zA-Z0-9-]+$/.test(id)) throw Error('invalid proof id')
      if(trace && /^\d{1,4}$/.test(id))return writeFile(join(qaPath,'turn',id+'.png'),Buffer.from(data.split(',')[1],'base64'))
      if(turn && id==='turnsheet')return writeFile(join(previewPath,'莱伊-转向定格.png'),Buffer.from(data.split(',')[1],'base64'))
      if(id === 'report') {
        const record=JSON.stringify(data,null,2)
        if(!only) await writeFile(join(previewPath,'桌宠姿态检查.json'),record)
        return writeFile(join(qaPath,id+'.json'),record)
      }
      if(id === 'comparison') return writeFile(join(previewPath,'莱伊-四套换装对照.png'),Buffer.from(data.split(',')[1],'base64'))
      if(id === 'reactions') return writeFile(join(previewPath,'莱伊-表情与头发对照.png'),Buffer.from(data.split(',')[1],'base64'))
      if(id === 'metrics') return writeFile(join(previewPath,'动态测量.json'),JSON.stringify(data,null,2))
      await writeFile(join(qaPath,id+'.png'),Buffer.from(data.split(',')[1],'base64'))
    })
    ipcMain.on('done',()=>setTimeout(()=>win.close(),180))
  } else {
    reset()
    if(smoke) {
      // With forced fractional DPI, a simulated point near the right edge
      // can resolve to a different monitor. Keep both drag paths on the
      // primary display, away from the normal work-area clamp.
      const area=screen.getPrimaryDisplay().workArea
      win.setBounds({...petSize, x:area.x+Math.floor((area.width-petSize.width)/2),
        y:area.y+Math.floor((area.height-petSize.height)/2)})
      if (!menu().items.length || trayIcon().isEmpty()) throw Error('Tray resources unavailable')
      setTimeout(()=>failure('Window check timeout'),60000).unref()
      ipcMain.handle('snapshot',(_,offset)=>{
        if (offset?.pointer) wc.send('pointer',offset.pointer)
        if (offset?.menu) {
          const list = menu().getMenuItemById(offset.menu)?.submenu
          if (!list) throw Error('Missing submenu '+offset.menu)
          if (offset.choose) {
            const item = list.getMenuItemById(offset.choose)
            if (!item?.enabled) throw Error('Missing or disabled choice '+offset.choose)
            item.click()
          }
          return list.items.map(({id,label,checked})=>({id,label,checked}))
        }
        if (drag && offset) {
          // Anchor simulated input on the pet, independent of the real cursor's display.
          drag.x = drag.window.x + Math.floor(drag.window.width / 2)
          drag.y = drag.window.y + Math.floor(drag.window.height / 2)
          pointer({x:drag.x + offset.x, y:drag.y + offset.y})
        }
        return {state,bounds:win.getContentBounds(),ignoring,drag:!!drag}
      })
      ipcMain.on('done',()=>{console.log('Window checks passed');app.exit(0)})
    } else {
      tray = new Tray(trayIcon())
      tray.on('click',()=>{reset();win.showInactive();send()})
    }
    ipcMain.on('action',(_,what,value)=>action(what,value))
    ipcMain.on('transparent',(_,flag)=>{
      if (drag || menuOpen || ignoring === flag) return
      ignoring = !!flag
      win.setIgnoreMouseEvents(ignoring, {forward:true})
    })
    ipcMain.once('ready',()=>{
      if (!smoke) win.showInactive()
      send()
      if(smoke) wc.send('pointer',[.5,.18,false])
      else timer = setInterval(pointer, 25)
    })
  }
  ipcMain.on('error',(_,why)=>failure(why))
  ipcMain.handle('init',async()=>({qa,only,movie,compare,smoke,state,sheet,turn,
    trace:trace?JSON.parse(await readFile(join(root,'分析','回放轨迹.json'),'utf8')):null}))
  win.on('closed',()=>{ clearInterval(timer); tray?.destroy(); app.quit() })
  await win.loadURL('ray://pet/runtime/index.html')
}
if (!testing && !app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance',(_,args)=>{
    if(!win || win.isDestroyed()) return
    wear.operator(requestedOperator(args) ?? 'Ray')
    reset()
    action('mode',args.includes('--3d') ? '3D':'2D')
    win.showInactive()
  })
  app.whenReady().then(launch).catch(failure)
}
