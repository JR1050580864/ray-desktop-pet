// node 分析/陈转身对照.cjs            导出同轨迹 MP4 和三向 PNG 到预览目录
// node 分析/陈转身对照.cjs --stills   只写 .tools/chen-turn-compare 下的校样
// 修前源码来自 .tools/chen-turn-old/runtime。两套驱动共享定稿资产，各用自己的 GL 和物理状态。
const fs = require('node:fs/promises')
const path = require('node:path')
const { once } = require('node:events')
const { spawn } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const work = path.join(root, '.tools', 'chen-turn-compare')
const old = path.join(root, '.tools', 'chen-turn-old', 'runtime')
const stills = process.argv.includes('--stills')
const fps = 30, frames = 510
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

// Measurements are in window heights relative to the centre of the head.
// Dragging follows chen-main.cjs: the window moves with the pointer so the
// grab point stays local to the forehead. We hold the camera on the window.
function input(t) {
  const keys = [
    [0,0,0],[.25,0,0],[1.25,-.86,0],[2,-.86,0],[3.95,.86,0],[4.55,.86,0],
    [4.86,-.86,0],[5.21,.86,0],[5.51,-.86,0],[5.85,.86,0],[6.19,-.86,0],
    [6.54,.86,0],[7.38,.86,0],[7.85,0,.022],[12,0,.022],
    [12.44,-.56,.022],[13.19,.56,.022],[13.86,-.50,.022],[14.20,0,.022],
    [14.33,0,.022],[14.76,.61,-.057],[15.23,.61,-.057],[15.88,0,-.082],[17,0,-.082]
  ]
  const ease=v=>{ v=Math.max(0,Math.min(1,v)); return v*v*(3-2*v) }
  const i=Math.max(1,keys.findIndex(p=>p[0]>=t))
  const [t0,x0,y0]=keys[i-1], [t1,x1,y1]=keys[i]
  const u=ease((t-t0)/(t1-t0)), phase=(t-9.08)*10.4
  const stroke=ease((t-9.08)/.18)*ease((12-t)/.15)
  const screenX=x0+(x1-x0)*u+.039*stroke*Math.sin(phase)
  const y=y0+(y1-y0)*u+.008*stroke*Math.sin(2*phase)
  const drag=t>=12 && t<14.2
  const label=t<.25?'正面待机':t<4.55?'缓慢左右追视':t<6.54?'快速扫过头部 · 连续折返':
    t<7.38?'急停':t<9.08?'头顶悬停':t<12?'轻抚头顶':drag?'按住拖动窗口':
    t<15.23?'松开并移开光标':'回到正面'
  return {screenX,x:drag?0:screenX,y,drag,label}
}

async function compose(input,fps,count,stills) {
  const {timing}=await fetch('/shared/ray.json').then(r=>r.json())
  const names=['调整前','调整后']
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
    const scale=h/extent
    ctx.save()
    ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip()
    ctx.drawImage(actor,x+w*.54-517*scale,y+10,1024*scale,1536*scale)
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
    label(sheet,['向左看','正面','向右看'][c],left+(c+.54)*cellW,70,36,'#eef2fc',600,'center')
  for (let j=0;j<2;j++) stage(movie,960*j,104,960,H-104)
  const backdrop=await createImageBitmap(movie.canvas)
  function overlay(i,mouse) {
    rect(movie,0,0,W,104,'#0f192b')
    rect(movie,959,104,2,H-104,'#7890ad66')
    for (let j=0;j<2;j++) mark(movie,45+960*j,184,j)
    label(movie,'赤刃明霄陈',45,68,40,'#f6f7fb',660)
    rect(movie,280,36,2,35,'#566885')
    label(movie,'转头与身躯对照',315,66,30,'#c4d2e6')
    label(movie,mouse.label,960,67,35,'#fff1de',600,'center')
    label(movie,'光标',1398,64,26,'#c4d2e6')
    rect(movie,1499,51,370,3,'#586f8f')
    rect(movie,1683,43,2,20,'#91a9ca')
    const px=1684+mouse.screenX*208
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
    const phases={idle:0,hover:0,pet:0,drag:0,release:0}
    function step(mouse) {
      const f=motion.step(1/60,mouse.x,mouse.y,mouse.drag)
      f.grabbed=mouse.drag
      if (mouse.drag && (f.state!=='idle' || f.stroke!==0))
        throw Error(dir+' drag leaked into touch at '+f.time)
      if (mouse.drag) phases.drag++
      else {
        phases[f.state]++
        if (phases.drag && f.state==='idle') phases.release++
      }
      return f
    }
    return {model,actor,motion,phases,step}
  }
  const players=[await load('/old/runtime/'),await load('/runtime/')]
  const stillColumns=new Map([[56,0],[5,1],[133,2]])
  const samples=new Set([5,56,133,162,208,266,344,387,443,507])
  for (let i=0;i<count;i++) {
    const prev=input(i/fps-1/60),mouse=input(i/fps),column=stillColumns.get(i)
    const capture=!stills || samples.has(i)
    if (capture) movie.drawImage(backdrop,0,0)
    for (const [row,p] of players.entries()) {
      p.step(prev)
      const f=p.step(mouse)
      p.model.update(f,1/fps)
      const gl=p.model.gl
      if (gl.isContextLost() || gl.getError() || p.actor.width!==1920 || p.actor.height!==2880)
        throw Error('WebGL failed at '+i+' / '+names[row])
      // At a held pose cut from the arm/hip view to the face for rapid turns.
      if (capture) portrait(movie,p.actor,row*960,104,960,H-104,i/fps<4.55||i/fps>=12?862:548)
      if (column!==undefined)
        portrait(sheet,p.actor,left+column*cellW,top+row*cellH,cellW,cellH)
    }
    if (!capture) continue
    overlay(i,mouse)
    if (stills) await pet.proof(String(i),movie.canvas.toDataURL())
    else await pet.frame(movie.getImageData(0,0,W,H).data.buffer)
  }
  backdrop.close()
  for (const p of players) {
    p.model.dispose()
    const {pet,hover,drag,release}=p.phases
    if (pet<50 || hover<50 || drag!==132 || release<120 || p.motion.mode!=='idle')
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
  const target=path.join(root,'预览','赤刃明霄陈-转头与身躯调整对照')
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
