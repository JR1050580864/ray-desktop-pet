// node 分析/陈动态演示.cjs            1920 × 1080, 30 fps
// node 分析/陈动态演示.cjs --stills   selected frames only, in .tools/chen-video
const path = require('node:path')
const fs = require('node:fs/promises')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const root = path.resolve(__dirname, '..')
const work = path.join(root,'.tools','chen-video')
const stills = process.argv.includes('--stills')
const fps = 30, frames = 432
if (!process.versions.electron) {
  const exe = require('../runtime/engine.cjs')()
  const child = spawn(exe,[__filename,...(stills ? ['--stills'] : [])],
    {cwd:root,stdio:'inherit',windowsHide:true})
  child.on('exit',code=>{ process.exitCode = code ?? 1 })
} else {
  const { app } = require('electron')
  app.setPath('userData',path.join(work,'session'))
  app.commandLine.appendSwitch('force-device-scale-factor','1')
  app.whenReady().then(render).catch(err=>{console.error(err);app.exit(1)})
}

// A real Behavior input trace, in fractions of the original drawing height.
// Never set the smile, eyelid, torso or tail channels directly.
function cursor(t) {
  const path = [
    [0,0,0],[.35,0,0],[.94,-.86,0],[1.42,-.86,0],[2,.86,0],[2.38,.86,0],
    [2.81,.81,.68],[3.15,.81,.68],[3.65,-.82,.68],[4.02,-.82,.68],
    [4.50,-.82,-.64],[4.87,-.82,-.64],[5.35,.82,-.64],[5.78,.82,-.64],
    [6.04,.81,.04],[6.28,-.93,.04],[6.65,-.93,.04],[6.91,.92,.04],[7.47,.92,.04],
    [7.87,0,.022],[12.37,0,.022],[12.74,-.44,.18],[12.95,-.44,.18],
    [13.4,0,-.081],[14.4,0,-.081]
  ]
  const ease=u=>{ u=Math.max(0,Math.min(u,1)); return u*u*(3-2*u) }
  const i=path.findIndex(pt=>pt[0]>=t)
  if (i<1) return [0,0]
  const [t0,x0,y0]=path[i-1],[t1,x1,y1]=path[i]
  const u=ease((t-t0)/(t1-t0)), phase=(t-9.19)*10.4
  const stroke=ease((t-9.19)/.18)*ease((12.37-t)/.15)
  return [x0+(x1-x0)*u+.039*stroke*Math.sin(phase),
    y0+(y1-y0)*u+.008*stroke*Math.sin(phase*2)]
}

async function compose(cursor,fps,count,stills) {
  const [{ Behavior },{ puppet },{ timing }] = await Promise.all([
    import('./motion.mjs'),import('./chen.mjs'),fetch('/shared/ray.json').then(r=>r.json())
  ])
  const actor = document.body.appendChild(document.createElement('canvas'))
  actor.style.cssText = 'width:2144px;height:3216px;position:absolute;left:0;top:0;visibility:hidden'
  const model = await puppet(actor)
  const behavior = new Behavior({timing,head:{radius:93/1536}},()=>.46)
  const paper = document.createElement('canvas')
  const width=paper.width=1920, height=paper.height=1080
  const ink=paper.getContext('2d',{alpha:false,willReadFrequently:true})
  ink.imageSmoothingEnabled=true
  ink.imageSmoothingQuality='high'
  const serif='"Noto Serif SC","SimSun",serif'
  const sans='"Microsoft YaHei UI","Microsoft YaHei",sans-serif'
  function label(str,x,y,size,font,color,tracking,weight=500) {
    ink.font=weight+' '+size+'px '+font
    ink.letterSpacing=tracking+'px'
    ink.fillStyle=color
    ink.fillText(str,x,y)
  }
  function vignette(x,y,rx,ry,color) {
    ink.save()
    ink.translate(x,y)
    ink.scale(rx,ry)
    const g=ink.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,color)
    g.addColorStop(1,color.slice(0,7)+'00')
    ink.fillStyle=g
    ink.fillRect(-1,-1,2,2)
    ink.restore()
  }
  // Light only the stage. Use the same unmodified framebuffer for both views.
  const base=ink.createLinearGradient(0,0,width,height)
  base.addColorStop(0,'#0d182f')
  base.addColorStop(.52,'#192843')
  base.addColorStop(1,'#111b32')
  ink.fillStyle=base
  ink.fillRect(0,0,width,height)
  vignette(430,523,450,772,'#8098c4c4')
  vignette(1400,563,765,894,'#90a1c9ca')
  vignette(1471,1090,791,313,'#6a455938')
  vignette(430,1035,279,45,'#718db85c')
  vignette(430,1034,148,11,'#070c1ccf')
  label('赤刃明霄陈',59,87,43,serif,'#f7f2ed',3,650)
  label('LIVE2D',63,126,20,sans,'#b3c2da',5,500)
  ink.fillStyle='#d1645c'
  ink.fillRect(179,117,28,2)
  label('战装',222,126,21,sans,'#d7dde9',4,500)
  const stage = await createImageBitmap(paper)
  const selected = [8,39,87,133,197,260,341,422]
  const phases = {idle:0, hover:0, pet:0}
  for (let i=0;i<count;i++) {
    const t=i/fps
    behavior.step(1/60,...cursor(t-1/60))
    const f=behavior.step(1/60,...cursor(t))
    phases[f.state]++
    const action=t<.46?'正面待机':t<2.4?'左右追视':t<5.8?'斜向追视':
      t<7.84?'急停回摆':t>=12.4?'移开回稳':f.state==='pet'?'闭眼回应':
      t>=9.19?'轻抚头顶':f.state==='hover'?'悬停回应':'靠近头顶'
    model.update(f,1/fps)
    if (model.gl.isContextLost() || model.gl.getError() || actor.width!==2144 || actor.height!==3216)
      throw Error('Invalid Chen framebuffer at frame '+i+' ('+actor.width+' × '+actor.height+')')
    if (stills && !selected.includes(i)) continue
    ink.drawImage(stage,0,0)
    ink.drawImage(actor,89,27,686,1029)
    // Crop above the tip of the tail, including its highest point at reversal.
    ink.drawImage(actor,386,27)
    label(action,61,982,31,sans,'#f2f1f4',3)
    ink.fillStyle='#7287a984'
    ink.fillRect(64,1008,134,2)
    ink.fillStyle='#f18472'
    ink.fillRect(64,1008,134*(i+1)/count,2)
    if (stills) await pet.proof(String(i),paper.toDataURL())
    else await pet.frame(ink.getImageData(0,0,width,height).data.buffer)
  }
  stage.close()
  model.dispose()
  if (phases.pet<30 || phases.hover<30 || behavior.mode!=='idle') throw Error('Incomplete touch trace')
  pet.done()
}

async function render() {
  const { app, BrowserWindow, ipcMain } = require('electron')
  const mime={ '.mjs':'text/javascript', '.js':'text/javascript', '.wasm':'application/wasm',
    '.json':'application/json', '.png':'image/png', '.p2lrt':'application/octet-stream' }
  await fs.mkdir(work,{recursive:true})
  const server = require('node:http').createServer(async(req,res)=>{
    const reply=(status,body='',type='text/plain')=>{
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'})
      res.end(body)
    }
    if (req.method!=='GET'||req.headers.host!==host) return reply(403)
    const name=new URL(req.url,'http://'+host).pathname.slice(1)
    if (name==='runtime/video.html') return reply(200,
      '<!doctype html><meta charset="utf-8"><body><script type="module" src="./preview.mjs"></script>','text/html')
    if (name==='runtime/preview.mjs') return reply(200,
      '('+compose.toString()+')('+cursor.toString()+','+fps+','+frames+','+stills+').catch(e=>pet.report(e.stack||e))','text/javascript')
    if (!/^(?:runtime\/(?:[\w-]+\.mjs|lib\/p2l(?:\.js|_runtime\.wasm))|shared\/ray\.json|Live2D\/Chen\/(?:parts\/[\w.-]+\.png|rig\.json|export\/Chen\.p2lrt))$/.test(name))
      return reply(404)
    try { reply(200,await fs.readFile(path.join(root,name)),mime[path.extname(name)]) }
    catch { reply(404,'Missing '+name) }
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
  const mp4=path.join(work,'Chen-'+process.pid+'.mp4')
  const target=path.join(root,'预览','赤刃明霄陈-战装动态.mp4')
  let enc, finish, written=0
  const run = new Promise((resolve,reject)=>{
    wc.on('render-process-gone',(_,d)=>reject(Error(d.reason)))
    ipcMain.once('error',(_,message)=>reject(Error(message)))
    ipcMain.once('done',resolve)
    setTimeout(()=>reject(Error('Chen preview timeout')),480000).unref()
    if (stills) {
      ipcMain.handle('proof',async(_,id,png)=>{
        if (!/^\d+$/.test(id)) throw Error('Invalid proof')
        await fs.writeFile(path.join(work,'frame-'+id+'.png'),Buffer.from(png.split(',')[1],'base64'))
        written++
      })
    } else {
      const exe=path.join(root,'runtime/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe')
      enc=spawn(exe,['-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size','1920x1080',
        '-framerate','30','-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','14',
        '-vf','scale=out_color_matrix=bt709','-colorspace','bt709','-pix_fmt','yuv420p',
        '-movflags','+faststart','-y',mp4],{stdio:['pipe','ignore','inherit'],windowsHide:true})
      finish=once(enc,'close')
      enc.on('error',reject)
      enc.stdin.on('error',reject)
      ipcMain.handle('frame',async(_,pixels)=>{
        if (pixels.byteLength!==1920*1080*4) throw Error('Bad frame')
        if (!enc.stdin.write(Buffer.from(pixels)))
          await once(enc.stdin,'drain')
        if (++written%90===0) console.log(written+'/'+frames)
      })
    }
  })
  try {
    await Promise.all([run,win.loadURL('http://'+host+'/runtime/video.html')])
    if (enc) {
      enc.stdin.end()
      const [code]=await finish
      if (code!==0 || written!==frames) throw Error('FFmpeg exit '+code+', frames '+written)
      await fs.mkdir(path.dirname(target),{recursive:true})
      await fs.rename(mp4,target)
    }
    console.log('Chen preview OK',written,stills ? work : target)
  } finally {
    server.close()
    if (enc && enc.exitCode===null) enc.kill()
  }
  app.exit(0)
}
