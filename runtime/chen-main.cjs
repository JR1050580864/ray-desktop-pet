// This file is both the Node launcher and the independent Electron entry.
// Keep the normal Ray process, single-instance lock and release catalog intact.
const smoke = process.argv.includes('--smoke')
if (!process.versions.electron) {
  const { spawn } = require('node:child_process')
  const exe = require('./engine.cjs')()
  const child = spawn(exe, [__filename, ...(smoke ? ['--smoke'] : [])], {
    cwd:__dirname, detached:!smoke, stdio:smoke ? 'inherit' : 'ignore', windowsHide:smoke
  })
  if (smoke) child.on('exit', code => { process.exitCode = code ?? 1 })
  else child.unref()
} else {
  desktop()
}

function desktop() {
  const { app, BrowserWindow, Menu, Tray, nativeImage, ipcMain, protocol, screen, dialog } = require('electron')
  const { readFile } = require('node:fs/promises')
  const { join, extname } = require('node:path')
  const root = join(__dirname, '..')
  const title = '赤刃明霄陈 · Live2D'
  const profile = join(root, '.tools', 'chen-window', smoke ? 'smoke' : 'session')
  require('node:fs').mkdirSync(profile, { recursive:true })
  app.setPath('userData', profile)
  app.setPath('sessionData', profile)
  app.setAppUserModelId('Chen.OfflinePet')
  if (smoke && !app.commandLine.hasSwitch('force-device-scale-factor'))
    app.commandLine.appendSwitch('force-device-scale-factor', '1.5')
  protocol.registerSchemesAsPrivileged([{ scheme:'chen', privileges:{
    standard:true, secure:true, supportFetchAPI:true, corsEnabled:true
  }}])
  const mime = { '.html':'text/html; charset=utf-8', '.mjs':'text/javascript', '.js':'text/javascript',
    '.wasm':'application/wasm', '.png':'image/png', '.json':'application/json', '.p2lrt':'application/octet-stream' }
  async function assets(request) {
    const url = new URL(request.url)
    const key = url.pathname.slice(1)
    const allowed = /^(runtime\/(?:[\w-]+\.mjs|chen\.html|lib\/p2l(?:\.js|_runtime\.wasm))|Live2D\/Chen\/(?:rig\.json|parts\/[\w.-]+\.png|export\/Chen\.p2lrt))$/
    if (url.host !== 'pet' || request.method !== 'GET' || !allowed.test(key))
      return new Response('Forbidden', { status:403 })
    try {
      return new Response(await readFile(join(root, key)), {
        headers:{ 'Content-Type':mime[extname(key)], 'Cache-Control':'no-store' }
      })
    } catch { return new Response('Missing ' + key, { status:404 }) }
  }

  const clamp = (n, a, b) => Math.max(a, Math.min(n, b))
  const state = { follow:true }
  let win, tray, icon, size, timer, drag, last, menuOpen = false, pass = false
  // Record DIP dimensions independently. At 125/150% DPI the content
  // bounds can be rounded outwards, causing a growing window if reused.
  function fit(request, a) {
    const height = Math.round(clamp(request, 240, Math.min(1500, a.height-12, 1.5*(a.width-12))))
    return { width:Math.round(height*2/3), height }
  }
  function reset() {
    const a = screen.getPrimaryDisplay().workArea
    size = fit(Math.min(820, a.height*.68), a)
    drag = null
    const x = a.x + (smoke ? Math.round((a.width-size.width)/2) : a.width-size.width-22)
    const y = a.y + (smoke ? Math.round((a.height-size.height)/2) : a.height-size.height-8)
    win.setBounds({ ...size, x, y })
    last = null
  }
  function zoom(amount) {
    if (drag || !Number.isFinite(amount)) return
    const b = win.getContentBounds(), a = screen.getDisplayMatching(b).workArea
    const next = fit(size.height*clamp(amount,.8,1.2), a)
    const x = Math.round(clamp(b.x+(size.width-next.width)/2, a.x, a.x+a.width-next.width))
    const y = clamp(b.y+size.height-next.height, a.y, a.y+a.height-next.height)
    size = next
    win.setBounds({ ...size, x, y })
    last = null
  }
  function pointer(pt = screen.getCursorScreenPoint()) {
    if (win.isDestroyed()) return
    if (last && pt.x === last.x && pt.y === last.y && !drag) return
    last = pt
    const b = win.getContentBounds()
    if (drag) {
      const a = screen.getDisplayNearestPoint(pt).workArea
      const x = Math.round(clamp(drag.b.x+pt.x-drag.pt.x, a.x-size.width*.4, a.x+a.width-size.width*.6))
      const y = Math.round(clamp(drag.b.y+pt.y-drag.pt.y, a.y-size.height*.04, a.y+a.height-size.height*.26))
      if (b.x !== x || b.y !== y) win.setBounds({ ...size, x, y })
      b.x = x
      b.y = y
    }
    win.webContents.send('pointer', [(pt.x-b.x)/b.width, (pt.y-b.y)/b.height, !!drag || menuOpen])
  }
  function menu() {
    return Menu.buildFromTemplate([
      { label:title, enabled:false }, { type:'separator' },
      { label:'跟随鼠标与摸头', type:'checkbox', checked:state.follow, click:()=>action('follow') },
      { label:'放大', click:()=>zoom(1.1) }, { label:'缩小', click:()=>zoom(1/1.1) },
      { label:'恢复位置与大小', click:reset },
      { label:'操作说明', click:()=>dialog.showMessageBox(win, {
        title, message:'在头顶停留，或来回轻抚约 1.5 秒。',
        detail:'左键拖动角色，滚轮缩放。透明处可以点击桌面。\n右键打开菜单，单击托盘图标可找回角色。\n窗口获得焦点后，按 0 复位，按 Esc 退出。',
        buttons:['知道了']
      }) },
      { type:'separator' }, { label:'退出赤刃明霄陈', click:()=>app.quit() }
    ])
  }
  function action(what, value) {
    if (what === 'quit') app.quit()
    if (what === 'reset') reset()
    if (what === 'zoom') zoom(value)
    if (what === 'follow') {
      state.follow = !state.follow
      win.webContents.send('state', state)
      tray?.setContextMenu(menu())
    }
    if (what === 'drop' && drag) {
      if (Number.isFinite(value?.x)&&Number.isFinite(value?.y)) pointer(value)
      drag=null
      last=null
      pointer()
      return
    }
    if (what === 'drag') {
      const pt=Number.isFinite(value?.x)&&Number.isFinite(value?.y)?value:screen.getCursorScreenPoint()
      drag = value && !menuOpen ? { b:win.getContentBounds(), pt } : null
      last = null
    }
    if (what === 'menu' && !menuOpen && !smoke) {
      drag = null
      menuOpen = true
      last = null
      menu().popup({ window:win, callback:()=>{ menuOpen = false; last = null } })
    }
    if (what === 'icon' && !icon && typeof value === 'string' && value.startsWith('data:image/png;') && value.length<65536) {
      icon = nativeImage.createFromDataURL(value)
    }
  }
  function fail(err) {
    if (smoke) console.error(err?.stack || err)
    else dialog.showErrorBox(title, String(err?.message || err))
    app.exit(1)
  }
  async function launch() {
    protocol.handle('chen', assets)
    win = new BrowserWindow({
      title, width:400, height:600, frame:false, show:false, transparent:true,
      hasShadow:false, backgroundColor:'#00000000', alwaysOnTop:!smoke, skipTaskbar:true,
      resizable:false, maximizable:false, fullscreenable:false,
      webPreferences:{ preload:join(__dirname,'preload.cjs'), sandbox:true,
        contextIsolation:true, nodeIntegration:false, webSecurity:true, backgroundThrottling:false }
    })
    reset()
    const wc = win.webContents
    wc.setWindowOpenHandler(()=>({ action:'deny' }))
    wc.on('will-navigate', e=>e.preventDefault())
    wc.on('render-process-gone', (_,details)=>fail(details.reason))
    wc.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false))
    ipcMain.handle('init', ()=>({ smoke, state, timing:require('../shared/ray.json').timing }))
    ipcMain.on('error', (_,message)=>fail(message))
    ipcMain.on('action', (_,what,value)=>action(what,value))
    ipcMain.on('transparent', (_,flag)=>{
      if (menuOpen || drag || pass === flag) return
      pass = !!flag
      win.setIgnoreMouseEvents(pass, { forward:true })
    })
    ipcMain.once('ready', ()=>{
      if (!icon || icon.isEmpty()) return fail('无法加载托盘图标')
      if (smoke) return
      tray = new Tray(icon)
      tray.setToolTip(title)
      tray.setContextMenu(menu())
      tray.on('click', ()=>{ reset(); win.showInactive() })
      win.showInactive()
      pointer()
      timer = setInterval(pointer, 16)
    })
    if (smoke) {
      setTimeout(()=>fail('Chen smoke timeout'), 45000).unref()
      wc.on('console-message', msg=>{ if (msg.level === 'error') console.error(msg.message) })
      ipcMain.handle('snapshot', (_,offset)=>{
        if (drag && offset) {
          drag.pt = { x:drag.b.x+Math.round(drag.b.width/2), y:drag.b.y+Math.round(drag.b.height/2) }
          pointer({ x:drag.pt.x+offset.x, y:drag.pt.y+offset.y })
        }
        return { bounds:win.getContentBounds(), pass, dragging:!!drag, follow:state.follow }
      })
      ipcMain.once('done', ()=>{
        if (!menu().items.length || win.isVisible()) return fail('Smoke window state failed')
        console.log('Chen desktop OK: transparent hit test, gaze, hover, pet, drag, DPI zoom, reset, tray and menu')
        app.exit(0)
      })
    }
    win.on('closed', ()=>{ clearInterval(timer); tray?.destroy(); app.quit() })
    await win.loadURL('chen://pet/runtime/chen.html')
  }
  if (!smoke && !app.requestSingleInstanceLock()) return app.quit()
  app.on('second-instance', ()=>{
    if (!win || win.isDestroyed()) return
    reset()
    win.showInactive()
  })
  app.whenReady().then(launch).catch(fail)
}
