// node 分析/陈拖动特写.cjs            导出同轨迹 MP4 和三向 PNG 到预览目录
// node 分析/陈拖动特写.cjs --stills   只写 .tools/chen-grab-compare 下的校样
// 修前源码来自 .tools/chen-before-grab/runtime。两套驱动共享定稿资产，各用自己的 GL 和物理状态。
const fs = require('node:fs/promises')
const path = require('node:path')
const { once } = require('node:events')
const { spawn } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const work = path.join(root, '.tools', 'chen-grab-compare')
const old = path.join(root, '.tools', 'chen-before-grab', 'runtime')
const stills = process.argv.includes('--stills')
const fps = 30, frames = 450
if (!process.versions.electron) {
  const exe = require('../runtime/engine.cjs')()
  const proc = spawn(exe, [__filename, ...(stills ? ['--stills'] : [])],
    { cwd:root, windowsHide:true, stdio:'inherit' })
  proc.once('exit', code=>{ process.exitCode = code ?? 1 })
} else {
  const { app } = require('electron')
  app.setPath('userData', path.join(work, 'session'))
  app.commandLine.appendSwitch('force-device-scale-factor', '1')
  app.whenReady().then(render).catch(err=>{ console.error(err); app.exit(1) })
}

// 60 Hz simulation, 30 fps delivery. During the first grab show each
// simulation frame for 1/30 s, without changing the integration time.
// During a drag the camera follows the window. The HUD tracks the cursor
// in screen coordinates; the model receives the local grab coordinates.
function input(tick) {
  const keys=[
    [0,.15,.024],[38,.88,.01],[72,.88,.01],[77,.013,.023],
    [96,-.58,.023],[111,.50,.023],[121,.013,.023],[122,.013,.023],
    [148,-.88,-.045],[195,-.88,-.045],[201,-.047,-.124],
    [219,.48,-.124],[247,-.57,-.124],[269,-.047,-.124],[270,-.047,-.124],
    [310,.92,-.136],[347,.92,-.136],[369,-.92,-.136],[389,.92,-.136],
    [409,-.92,-.136],[429,.92,-.136],[449,-.92,-.136],[489,-.92,-.136],
    [536,-.73,.61],[636,.73,.61],[683,.65,-.59],[755,-.67,-.59],[792,0,-.09]
  ]
  const i=Math.max(1,keys.findIndex(k=>k[0]>=tick))
  const [n0,x0,y0]=keys[i-1],[n1,x1,y1]=keys[i]
  const s=(tick-n0)/(n1-n0),u=s*s*(3-2*s)
  const screenX=x0+(x1-x0)*u,y=y0+(y1-y0)*u
  const forehead=tick>=77&&tick<122, jacket=tick>=201&&tick<270
  const label=tick<73?'向右追视':tick<77?'移到额头':forehead?'按住额头左右拖动':
    tick<149?'松开并移向左侧':tick<201?'向左追视':jacket?'按住衣襟反向拖动':
    tick<310?'松开并向右看':tick<347?'观察肩线':tick<450?'快速连续折返':
    tick<489?'向左急停':tick<536?'缓慢抬头':tick<636?'抬头横扫':
    tick<683?'缓慢低头':tick<755?'低头横扫':'回到正面'
  return {tick,screenX,x:forehead?.013:jacket?-.047:screenX,y,drag:forehead||jacket,label}
}

async function compose(input,fps,count,stills) {
  const {timing}=await fetch('/shared/ray.json').then(r=>r.json())
  const names=['上一版','新版']
  const accents=['#a8bad4','#ffb183']
  const W=1920,H=1080
  const sheetW=2320,sheetH=1700
  function surface(width,height) {
    const c=document.createElement('canvas')
    c.width=width; c.height=height
    const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true})
    ctx.imageSmoothingQuality='high'
    return ctx
  }
  const movie=surface(W,H), sheet=surface(sheetW,sheetH)
  function label(ctx,text,x,y,size,color='#f5f5fa',weight=500,align='left') {
    ctx.font=weight+' '+size+'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif'
    ctx.fillStyle=color
    ctx.textAlign=align
    ctx.fillText(text,x,y)
  }
  function rect(ctx,x,y,w,h,color) {
    ctx.fillStyle=color
    ctx.fillRect(x,y,w,h)
  }
  function mark(ctx,x,y,index) {
    rect(ctx,x,y-30,5,34,accents[index])
    label(ctx,names[index],x+22,y,34,accents[index],650)
  }
  function stage(ctx,x,y,w,h) {
    ctx.save()
    ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
    ctx.translate(x+w*.51,y+h*.55)
    ctx.scale(w*.68,h*.81)
    const light=ctx.createRadialGradient(0,0,0,0,0,1)
    light.addColorStop(0,'#64799b')
    light.addColorStop(.52,'#354864')
    light.addColorStop(1,'#101b30')
    rect(ctx,-1,-1,2,2,light)
    ctx.restore()
  }
  function portrait(ctx,actor,x,y,w,h,extent=548) {
    // Fixed framing in the source drawing. Never align to the moving eyes.
    const scale=(h-18)/extent,axis=extent>800?.553:.515
    ctx.save()
    ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip()
    ctx.drawImage(actor,x+w*axis-517*scale,y+10,1024*scale,1536*scale)
    // Non-overlapping ticks at the neutral eye height and shoulder height.
    for (const line of [215,345]) {
      const y0=Math.round(y+10+line*scale)
      rect(ctx,x+1,y0,21,2,'#f4faff55')
      rect(ctx,x+w-22,y0,21,2,'#f4faff55')
    }
    rect(ctx,x+Math.round(w*axis),y,2,19,'#f4faff70')
    ctx.restore()
  }
  const cellW=722,cellH=785,left=150,top=110
  rect(sheet,0,0,sheetW,sheetH,'#101b30')
  for (let row=0;row<2;row++) {
    const y=top+row*cellH
    mark(sheet,11,y+cellH*.5,row)
    for (let c=0;c<3;c++) stage(sheet,left+c*cellW,y,cellW,cellH)
  }
  for (let c=0;c<3;c++)
    label(sheet,['按下前一帧','按住约 0.27 秒','向右转身'][c],left+(c+.515)*cellW,70,36,'#eef2fc',600,'center')
  for (let j=0;j<2;j++) stage(movie,960*j,104,960,H-104)
  const backdrop=await createImageBitmap(movie.canvas)
  function overlay(i,mouse) {
    rect(movie,0,0,W,104,'#0f192b')
    rect(movie,959,104,2,H-104,'#7890ad66')
    for (let j=0;j<2;j++) mark(movie,45+960*j,184,j)
    label(movie,'赤刃明霄陈',45,68,40,'#f6f7fb',660)
    rect(movie,280,36,2,35,'#566885')
    label(movie,'同轨回放',315,66,30,'#c4d2e6')
    label(movie,mouse.tick>=60&&mouse.tick<168?'0.5×':'1.0×',483,67,32,'#e9d5b2',600)
    label(movie,mouse.label,960,67,35,'#fff1de',600,'center')
    label(movie,mouse.drag?'左键按住':'左键松开',1282,65,28,mouse.drag?'#ffae82':'#c4d2e6',600)
    label(movie,'左',1457,64,26,'#c4d2e6')
    label(movie,'右',1880,64,26,'#c4d2e6')
    rect(movie,1499,51,370,3,'#586f8f')
    rect(movie,1683,43,2,20,'#91a9ca')
    const px=1684+mouse.screenX*190
    movie.beginPath();movie.arc(px,52,10,0,2*Math.PI)
    movie.fillStyle='#ffae82';movie.fill()
    if (mouse.drag) {
      movie.beginPath();movie.arc(px,52,17,0,2*Math.PI)
      movie.strokeStyle='#ffae82';movie.lineWidth=2;movie.stroke()
    }
    rect(movie,0,101,W*(i+1)/count,3,'#f69c79')
  }
  async function load(dir) {
    const [{Behavior},{puppet}]=await Promise.all([import(dir+'motion.mjs'),import(dir+'chen.mjs')])
    const actor=document.body.appendChild(document.createElement('canvas'))
    actor.style.cssText='width:1920px;height:2880px;position:absolute;left:0;top:0;visibility:hidden'
    const model=await puppet(actor)
    const motion=new Behavior({timing,head:{radius:93/1536}},()=>.46)
    const phases={drag:0,release:0}
    function step(mouse) {
      const f=motion.step(1/60,mouse.x,mouse.y,mouse.drag)
      if (dir==='/runtime/') f.grabbed=mouse.drag
      if (mouse.drag && (f.state!=='idle' || f.stroke!==0))
        throw Error(dir+' drag leaked into touch at '+f.time)
      if (mouse.drag) phases.drag++
      else {
        if (phases.drag && f.state==='idle') phases.release++
      }
      return f
    }
    return {model,actor,motion,phases,step}
  }
  // Left/right source canvases must stay registered to the original frame.
  // Cropping to eye or chin positions would mask the defect being reviewed.
  const players=[await load('/old/runtime/'),await load('/runtime/')]
  const stillColumns=new Map([[76,0],[93,1],[344,2]])
  const samples=new Set([24,76,85,93,122,202,228,316,344,400,614,700])
  let last=-1
  for (let i=0;i<count;i++) {
    const tick=i<30?2*i:i<138?i+30:2*i-108
    const mouse=input(tick),column=stillColumns.get(tick)
    const capture=!stills||samples.has(tick)
    if (capture) movie.drawImage(backdrop,0,0)
    for (const [row,p] of players.entries()) {
      for(let n=last+1;n<=tick;n++) {
        const f=p.step(input(n))
        p.model.update(f,1/60)
      }
      const gl=p.model.gl
      if (gl.isContextLost()||gl.getError()||p.actor.width!==1920||p.actor.height!==2880)
        throw Error('WebGL failed at '+i+' / '+names[row])
      if (capture) portrait(movie,p.actor,row*960,104,960,H-104,tick<180?386:tick<304?856:540)
      if (column!==undefined)
        portrait(sheet,p.actor,left+column*cellW,top+row*cellH,cellW,cellH,column<2?386:538)
    }
    last=tick
    if (!capture) continue
    overlay(i,mouse)
    if (stills) await pet.proof(String(tick),movie.canvas.toDataURL())
    else await pet.frame(movie.getImageData(0,0,W,H).data.buffer)
  }
  backdrop.close()
  for (const p of players) {
    p.model.dispose()
    const {drag,release}=p.phases
    if (drag!==114||release<600||p.motion.mode!=='idle')
      throw Error('Incomplete trace '+JSON.stringify(p.phases))
  }
  for (let i=1;i<3;i++) rect(sheet,left+cellW*i-1,top,2,cellH*2,'#7188ab70')
  rect(sheet,0,top+cellH-1,sheetW,2,'#7188ab70')
  await pet.proof('sheet',sheet.canvas.toDataURL())
  pet.done()
}

async function render() {
  const {app,BrowserWindow,ipcMain}=require('electron')
  const mime={'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm',
    '.json':'application/json','.png':'image/png','.p2lrt':'application/octet-stream'}
  await fs.mkdir(work,{recursive:true})
  const scripts=['chen.mjs','chen-pose.mjs','motion.mjs']
  const same=await Promise.all(scripts.map(async name=>(await fs.readFile(path.join(old,name)))
    .equals(await fs.readFile(path.join(root,'runtime',name)))))
  if (!stills&&same.every(Boolean))throw Error('当前驱动与快照完全相同，已跳过发布重复画面。')
  const server=require('node:http').createServer(async(req,res)=>{
    function send(status,body='',type='text/plain') {
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'})
      res.end(body)
    }
    if (req.method!=='GET'||req.headers.host!==host) return send(403)
    const url=new URL(req.url,'http://'+host).pathname.slice(1)
    if (url==='runtime/compare.html') return send(200,
      '<!doctype html><meta charset="utf-8"><body><script type="module" src="./compare.mjs"></script>','text/html')
    if (url==='runtime/compare.mjs') return send(200,
      '('+compose.toString()+')('+input.toString()+','+fps+','+frames+','+stills+').catch(e=>pet.report(e.stack||e))',
      'text/javascript')
    const name=url.replace(/^old\//,'')
    if (!/^(?:runtime\/(?:[\w-]+\.mjs|lib\/p2l(?:\.js|_runtime\.wasm))|shared\/ray\.json|Live2D\/Chen\/(?:parts\/[\w.-]+\.png|rig\.json|export\/Chen\.p2lrt))$/.test(name))
      return send(404)
    const file=url!==name && name.endsWith('.mjs')?path.join(old,path.basename(name)):path.join(root,name)
    try { send(200,await fs.readFile(file),mime[path.extname(file)]) }
    catch { send(404,'Missing '+url) }
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const host='127.0.0.1:'+server.address().port
  const win=new BrowserWindow({show:false,width:400,height:400,webPreferences:{
    preload:path.join(root,'runtime','preload.cjs'),contextIsolation:true,nodeIntegration:false,
    sandbox:true,webSecurity:true,backgroundThrottling:false
  }})
  const wc=win.webContents
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  wc.on('will-navigate',e=>e.preventDefault())
  const mp4=path.join(work,'compare-'+process.pid+'.mp4')
  const still=path.join(work,'sheet.png')
  const target=path.join(root,'预览','赤刃明霄陈-拖动与头肩复核')
  let enc,finish,written=0,sheetSaved=false
  const run=new Promise((resolve,reject)=>{
    wc.on('render-process-gone',(_,d)=>reject(Error(d.reason)))
    ipcMain.once('error',(_,msg)=>reject(Error(msg)))
    ipcMain.once('done',resolve)
    setTimeout(()=>reject(Error('Chen comparison timeout')),720000).unref()
    ipcMain.handle('proof',async(_,id,png)=>{
      if (!/^(?:sheet|\d+)$/.test(id)) throw Error('Invalid proof name')
      const file=id==='sheet'?still:path.join(work,'frame-'+id+'.png')
      await fs.writeFile(file,Buffer.from(png.split(',')[1],'base64'))
      if (id==='sheet') sheetSaved=true
    })
    if (!stills) {
      const exe=path.join(root,'runtime/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe')
      enc=spawn(exe,['-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size','1920x1080',
        '-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','14',
        '-vf','scale=out_color_matrix=bt709','-colorspace','bt709','-pix_fmt','yuv420p',
        '-movflags','+faststart','-y',mp4],{stdio:['pipe','ignore','inherit'],windowsHide:true})
      finish=once(enc,'close')
      enc.once('error',reject)
      enc.stdin.once('error',reject)
      ipcMain.handle('frame',async(_,pixels)=>{
        if (pixels.byteLength!==1920*1080*4) throw Error('Bad frame')
        if (!enc.stdin.write(Buffer.from(pixels))) await once(enc.stdin,'drain')
        if (++written%90===0) console.log(written+'/'+frames)
      })
    }
  })
  try {
    await Promise.all([run,win.loadURL('http://'+host+'/runtime/compare.html')])
    if (!sheetSaved) throw Error('Missing three-way comparison')
    if (enc) {
      enc.stdin.end()
      const [code]=await finish
      if (code!==0 || written!==frames) throw Error('FFmpeg exit '+code+', frames '+written)
      await fs.mkdir(path.dirname(target),{recursive:true})
      await fs.rename(mp4,target+'.mp4')
      await fs.copyFile(still,target+'.png')
    }
    console.log('Chen comparison OK',stills?work:target)
  } finally {
    server.close()
    if (enc && enc.exitCode===null) enc.kill()
  }
  app.exit(0)
}
