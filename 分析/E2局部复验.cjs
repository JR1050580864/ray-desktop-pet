// Usage: .\分析\E2局部复验.ps1. Requires the saved, pre-change HD model
// and its runtime/*.mjs in .tools/e2-hd-before-aa, alongside the working tree.
// Two separate document origins keep absolute /Live2D URLs and JS state apart.
const path = require('node:path')
const fs = require('node:fs/promises')
const {app, BrowserWindow, ipcMain, protocol} = require('electron')
const root=path.resolve(__dirname,'..'), work=path.join(root,'.tools/e2-local-qa')
const backup=path.join(root,'.tools/e2-hd-before-aa')
const frames=process.argv.includes('--still')?0:360
app.setPath('userData',path.join(work,'session'))
app.commandLine.appendSwitch('force-device-scale-factor','1')
protocol.registerSchemesAsPrivileged([{scheme:'study',privileges:{standard:true,secure:true,supportFetchAPI:true}}])

async function serve(req) {
  const {hostname,pathname}=new URL(req.url)
  const file=pathname.slice(1),old=hostname==='before'
  const deny=()=>new Response(null,{status:403})
  if((!old&&hostname!=='after') || req.method!=='GET' || file.includes('..'))return deny()
  const reply=(body,type)=>new Response(body,{headers:{'Content-Type':type,'Cache-Control':'no-store'}})
  if(file==='runtime/review.html')
    return reply('<!doctype html><style>*{margin:0;border:0}iframe,canvas{position:absolute;inset:0;visibility:hidden}iframe{width:100%;height:100%}</style><body><script type=module src="./review.mjs"></script>','text/html')
  if(file==='runtime/review.mjs')
    return reply('('+run.toString()+')('+old+','+frames+').catch(e=>parent.postMessage({error:String(e.stack||e)},"study://after"))','text/javascript')
  if(!/^(runtime\/([a-z0-9-]+\.mjs|lib\/p2l(\.js|_runtime\.wasm))|shared\/ray\.json|Live2D\/E2?\/[\w./-]+\.(json|png|p2lrt))$/.test(file))return deny()
  if(file.startsWith('Live2D/')&&!file.startsWith(old?'Live2D/E2/':'Live2D/E/'))return deny()
  const mime={'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm',
    '.png':'image/png','.json':'application/json','.p2lrt':'application/octet-stream'}
  // Only the player library and the common input settings are shared.
  const source=old&&(file.endsWith('.mjs')||file.startsWith('Live2D/'))?backup:root
  return reply(await fs.readFile(path.join(source,file)),mime[path.extname(file)])
}

async function run(old,frames) {
  const here='study://after',there='study://before'
  if(!old)window.addEventListener('message',e=>{
    if([here,there].includes(e.origin)&&e.data?.error)window.qa.fail(e.data.error)
  })
  const {puppet}=await import('./puppet10.mjs')
  const id=old?'E2':'E'
  const model=await puppet(document.body.appendChild(document.createElement('canvas')),id)
  if(model.info.version!==10||model.info.width!==750||model.info.height!==1470)throw Error('Expected '+id+' HD v10')
  const legs=[464,1160,392,880],portrait=[286,218,748,842]
  function grab(frame,still) {
    const size=typeof still==='number'?still:1200
    const widthPx=Math.round(size*.55)*2
    model.canvas.style.width=widthPx+'px'
    model.canvas.style.height=size*2+'px'
    const [x,y,w,h]=size===1200?(still?legs:portrait):[0,0,widthPx,size*2]
    model.draw(frame,1/60)
    const {width,height}=model.canvas
    if(width!==widthPx||height!==size*2||model.gl.isContextLost()||model.gl.getError())
      throw Error('Invalid framebuffer '+width+' × '+height)
    const canvas=new OffscreenCanvas(w,h)
    canvas.getContext('2d').drawImage(model.canvas,x,y,w,h,0,0,w,h)
    return canvas.transferToImageBitmap()
  }
  if(old) {
    window.addEventListener('message',e=>{
      if(e.origin!==here||e.source!==parent)return
      try {
        const bitmap=grab(e.data.frame,e.data.still)
        e.ports[0].postMessage(bitmap,[bitmap])
      }catch(err){parent.postMessage({error:String(err.stack||err)},here)}
    })
    parent.postMessage('ready',here)
    return
  }

  const prior=document.createElement('iframe')
  await new Promise(resolve=>{
    const receive=e=>{
      if(e.source===prior.contentWindow&&e.origin===there&&e.data==='ready'){
        window.removeEventListener('message',receive)
        resolve()
      }
    }
    window.addEventListener('message',receive)
    prior.src=there+'/runtime/review.html'
    document.body.appendChild(prior)
  })
  const {Behavior}=await import('./motion.mjs')
  const sheet=await fetch('/shared/ray.json').then(r=>r.json())
  const driver=new Behavior({...sheet,head:{...sheet.head,radius:0}},()=>.46)
  // Both drivers see identical Behavior output. No interpolation, additional
  // registration or post-sharpening is applied to either framebuffer.
  async function pair(frame,still) {
    const before=new Promise(resolve=>{
      const {port1,port2}=new MessageChannel()
      port1.onmessage=e=>{port1.close();resolve(e.data)}
      prior.contentWindow.postMessage({frame,still},there,[port2])
    })
    const after=grab(frame,still)
    return [await before,after]
  }
  const output=document.createElement('canvas'),c=output.getContext('2d',{alpha:false})
  const paper='#faf8f7',ink='#302b33',gray='#736872',berry='#9a3c5d',night='#202430'
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function label(s,x,y,size,color=ink,bold=false,align='left') {
    c.textAlign=align;c.textBaseline='middle';c.fillStyle=color
    c.font=(bold?700:400)+' '+size+'px "Microsoft YaHei UI", "Microsoft YaHei", sans-serif'
    c.fillText(s,x,y)
  }
  function compareLegs(images) {
    output.width=1760;output.height=1104
    rect(0,0,1760,1104,paper)
    label('莱伊  /  E 轻便运动',46,55,35,ink,true)
    label('腿部轮廓    ·    同一正面姿态',1714,55,24,berry,false,'right')
    rect(46,98,1668,1,'#d8cdcc')
    c.imageSmoothingEnabled=false
    for(const [i,image] of images.entries()){
      const x=46+850*i
      label(i?'调整后':'调整前',x,141,27,i?berry:ink,true)
      label('原尺寸',x+392,141,20,gray,false,'right')
      label('膝部、腿侧局部放大 4 倍',x+818,141,20,gray,false,'right')
      rect(x,176,392,880,night)
      c.drawImage(image,x,176)
      // Integer enlargement deliberately preserves individual framebuffer pixels.
      for(const [j,[u,v]] of [[137,365],[278,436]].entries()){
        const y=176+452*j
        rect(x+410,y,408,428,night)
        c.drawImage(image,u,v,102,107,x+410,y,408,428)
      }
    }
  }
  function compareMotion(images,i) {
    const t=i/60
    if(!i){output.width=1536;output.height=972}
    rect(0,0,1536,972,paper)
    label('E    /    横向追视',22,36,25,ink,true)
    const phase=t<.4?'正面待机':t<1.94?'左右转身':t<3.74?'连续换向':t<4.72?'急停与回摆':'回正与收稳'
    label(phase,1514,36,23,berry,true,'right')
    for(const [j,image] of images.entries()){
      const x=16+j*756
      rect(x,74,748,842,'#eae8ea')
      c.drawImage(image,x,74)
      label(j?'调整后':'调整前',x+374,944,25,j?berry:ink,true,'center')
    }
    rect(16,914,1504,3,'#dcd1d4')
    rect(16,914,1504*(i+1)/frames,3,berry)
  }
  const curve=[[0,0],[.4,0],[.85,-.90],[1.2,-.90],[1.69,.90],[1.94,.90],
    [2.30,-.94],[2.66,.94],[3.02,-.94],[3.38,.94],[3.74,-.94],[4.72,-.94],[5,0],[6,0]]
  function track(t) {
    const k=curve.findIndex(pt=>pt[0]>=t)
    if(k<1)return 0
    const [a,x]=curve[k-1],[b,y]=curve[k],u=(t-a)/(b-a)
    return x+(y-x)*u*u*(3-2*u)
  }
  const center=driver.step(1/60,0,0)
  const neutral=await pair(center,true)
  compareLegs(neutral)
  for(const image of neutral)image.close()
  await window.qa.frame('legs.png',output.toDataURL())
  // Resize the actual WebGL targets. The 2x backing store is downsampled
  // only once to the logical desktop dimensions, as in normal use at 1x DPI.
  output.width=1120;output.height=812
  rect(0,0,1120,812,paper)
  label('E    /    桌宠缩放检查',25,37,25,ink,true)
  label('窗口高度 650 与 220    ·    1× 显示',1095,37,19,gray,false,'right')
  for(const height of [650,220]){
    const images=await pair(center,height)
    for(const [j,image] of images.entries()){
      const x=22+546*j
      if(height===650){
        label(j?'调整后':'调整前',x,97,22,j?berry:ink,true)
        rect(x,128,358,650,night)
        c.drawImage(image,x,128,358,650)
      }else{
        for(const [index,color] of [night,'#ffffff'].entries()){
          rect(x+379,128+240*index,121,220,color)
          c.drawImage(image,x+379,128+240*index,121,220)
        }
      }
      image.close()
    }
  }
  await window.qa.frame('scales.png',output.toDataURL())
  for(let i=0;i<frames;i++){
    const pixels=await pair(driver.step(1/60,track(i/60),0),false)
    compareMotion(pixels,i)
    for(const image of pixels)image.close()
    await window.qa.frame('pair-'+i+'.jpg',output.toDataURL('image/jpeg',.984))
  }
  model.dispose()
  await window.qa.done()
}

function fail(error){console.error(error);app.exit(1)}
async function main(){
  await fs.mkdir(work,{recursive:true})
  const preload=path.join(work,'preload.cjs')
  await fs.writeFile(preload,"const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('qa',Object.fromEntries(['frame','done','fail'].map(k=>[k,(...a)=>ipcRenderer.invoke(k,...a)])))")
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:660,height:1200,enableLargerThanScreen:true,frame:false,
    show:false,focusable:false,skipTaskbar:true,webPreferences:{preload,nodeIntegration:false,
      sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.on('render-process-gone',(_,details)=>fail(details.reason))
  win.webContents.on('console-message',d=>{if(d.level==='error')console.error(d.message)})
  let count=0,hasLegs=false,hasScales=false
  ipcMain.handle('frame',async(_,name,data)=>{
    if(!hasLegs&&name==='legs.png'&&data.startsWith('data:image/png;base64,'))hasLegs=true
    else if(hasLegs&&!hasScales&&name==='scales.png'&&data.startsWith('data:image/png;base64,'))hasScales=true
    else if(hasScales&&name==='pair-'+count+'.jpg'&&data.startsWith('data:image/jpeg;base64,'))count++
    else throw Error('Unexpected frame '+name)
    await fs.writeFile(path.join(work,name),Buffer.from(data.split(',')[1],'base64'))
  })
  ipcMain.handle('fail',(_,err)=>fail(err))
  ipcMain.handle('done',()=>{
    if(!hasLegs||!hasScales||count!==frames)throw Error('Missing output frames')
    console.log('E2/E HD paired render OK. Leg crops and '+frames+' simultaneous 60 Hz motion frames.')
    app.exit(0)
  })
  setTimeout(()=>fail('Rendering timeout'),180000).unref()
  await win.loadURL('study://after/runtime/review.html')
}
app.whenReady().then(main).catch(fail)
