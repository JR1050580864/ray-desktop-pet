// node --no-warnings 分析/E2侧转质感复验.cjs --still | --video
// The previous build in .tools/e2-before-volume contains runtime (including
// lib) and Live2D/E2. The two players must not share their absolute asset URLs.
const fs=require('node:fs/promises')
const path=require('node:path')
const root=path.resolve(__dirname,'..'),work=path.join(root,'.tools/e2-volume-qa')
const snapshot=path.join(root,'.tools/e2-before-volume')
const video=process.argv.includes('--video')
if(!process.versions.electron){
  const {spawnSync}=require('node:child_process')
  const bin=require('../runtime/engine.cjs')()
  const child=spawnSync(bin,[__filename,video?'--video':'--still'],{cwd:root,stdio:'inherit',windowsHide:true})
  if(child.error)throw child.error
  process.exit(child.status??1)
}
const {app,protocol,BrowserWindow}=require('electron')
app.setPath('userData',path.join(work,'profile'))
app.commandLine.appendSwitch('force-device-scale-factor','1')
protocol.registerSchemesAsPrivileged([{scheme:'study',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
const mime={'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm',
  '.png':'image/png','.json':'application/json','.p2lrt':'application/octet-stream'}
const settings={
  hz:60,frames:540,video,keys:require('./E2扭肩输入.json'),
  stills:[18,75,130,195,274,307,324,425,536],
  phases:[[0,'正面待机'],[30,'缓慢左转'],[90,'左侧停留'],[138,'缓慢右转'],[234,'右侧停留'],
    [282,'连续折返'],[382,'急停与回摆'],[432,'转回正面'],[480,'回正后停稳']]
}

async function serve(request){
  const {hostname,pathname}=new URL(request.url),file=pathname.slice(1)
  const deny=()=>new Response(null,{status:403})
  if(!['before','after'].includes(hostname)||request.method!=='GET'||file.includes('..'))return deny()
  if(file==='runtime/volume.html'){
    const script='window.ready=('+render.toString()+')('+JSON.stringify(settings)+')'
    const style='*{margin:0;border:0}canvas,iframe{position:absolute;inset:0;visibility:hidden}iframe{width:100%;height:100%}'
    return new Response('<!doctype html><style>'+style+'</style><body><script type="module">'+script+'</script>',
      {headers:{'Content-Type':'text/html;charset=utf-8'}})
  }
  if(!/^(runtime\/([a-z0-9-]+\.mjs|lib\/p2l(\.js|_runtime\.wasm))|shared\/ray\.json|Live2D\/E2?\/[\w./-]+\.(json|png|p2lrt))$/.test(file))return deny()
  if(file.startsWith('Live2D/')&&!file.startsWith(hostname==='before'?'Live2D/E2/':'Live2D/E/'))return deny()
  const base=hostname==='before'?snapshot:root
  return new Response(await fs.readFile(path.join(base,file)),
    {headers:{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'}})
}

async function render({hz,frames,video,keys,stills,phases}){
  const before='study://before',after='study://after',old=location.hostname==='before'
  const panel=new OffscreenCanvas(936,946),surface=panel.getContext('2d')
  let model
  try{
    const {puppet}=await import('./puppet10.mjs')
    const id=old?'E2':'E'
    model=await puppet(document.body.appendChild(document.createElement('canvas')),id)
    if(model.info.version!==10||model.info.width!==750||model.info.height!==1470)throw Error('Expected '+id+' HD')
    // Windows may clamp the hidden native window to the physical monitor.
    model.canvas.style.width='1664px'
    model.canvas.style.height='3024px'
  }catch(e){
    if(!old)throw e
    parent.postMessage({error:String(e.stack||e)},after)
    return
  }
  function grab(poses){
    // Integrate every frame, even when the caller only requests stills.
    for(const pose of poses){
      model.draw(pose,1/hz)
      if(model.gl.isContextLost()||model.gl.getError())throw Error('WebGL failure '+location.hostname)
    }
    const src=model.canvas
    if(src.width!==1664||src.height!==3024)throw Error('Unexpected viewport '+src.width+' × '+src.height)
    // In the 980-high rig: x ±164 and y 123–454. Both views stay fixed and
    // use a one-to-one crop so the clavicles, arms and belt move in frame.
    surface.drawImage(src,364,462,936,946,0,0,936,946)
    return panel.transferToImageBitmap()
  }
  if(old){
    window.addEventListener('message',e=>{
      if(e.source!==parent||e.origin!==after||!e.ports[0])return
      try{
        const bitmap=grab(e.data)
        e.ports[0].postMessage({bitmap},[bitmap])
      }catch(error){e.ports[0].postMessage({error:String(error.stack||error)})}
    })
    parent.postMessage('ready',after)
    return
  }
  const prior=document.createElement('iframe')
  await new Promise((resolve,reject)=>{
    function receive(e){
      if(e.source!==prior.contentWindow||e.origin!==before)return
      window.removeEventListener('message',receive)
      if(e.data==='ready')resolve()
      else reject(Error(e.data?.error||'Snapshot unavailable'))
    }
    window.addEventListener('message',receive)
    prior.src=before+'/runtime/volume.html'
    document.body.appendChild(prior)
  })
  const [{Behavior},sheet]=await Promise.all([import('./motion.mjs'),fetch('/shared/ray.json').then(r=>r.json())])
  const driver=new Behavior({...sheet,head:{...sheet.head,radius:0}},()=>.5)
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})
  canvas.width=1920;canvas.height=1080
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function label(str,x,y,size,color,align='left',weight=500){
    ctx.fillStyle=color;ctx.textBaseline='middle';ctx.textAlign=align
    ctx.font=weight+' '+size+'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif'
    ctx.fillText(str,x,y)
  }
  function track(frame){
    const j=keys.findIndex(([i])=>i>frame)
    const [a,x]=keys[j-1],[b,y]=keys[j],u=(frame-a)/(b-a)
    return x+(y-x)*u*u*(3-2*u)
  }
  const berry='#80394f',ink='#352c36'
  let next=0
  window.capture=async end=>{
    if(end<next||end>=frames)throw Error('Out-of-order frame '+end)
    const poses=[]
    for(;next<=end;next++)poses.push(driver.step(1/hz,track(next),0))
    const pending=new Promise((resolve,reject)=>{
      const {port1,port2}=new MessageChannel()
      port1.onmessage=({data})=>{
        port1.close()
        if(data.error)reject(Error(data.error))
        else resolve(data.bitmap)
      }
      prior.contentWindow.postMessage(poses,before,[port2])
    })
    const current=grab(poses),previous=await pending
    const phase=phases.findLast(([i])=>end>=i)[1],pose=poses.at(-1)
    rect(0,0,1920,1080,'#f3f2f2')
    label('莱伊   /   E 侧转对照',24,35,30,ink,'left',700)
    label('60 Hz    ·    '+phase,1896,35,23,berry,'right')
    for(const [i,image] of [previous,current].entries()){
      const x=16+952*i
      rect(x,68,936,946,'#d9d9dc')
      ctx.drawImage(image,x,68)
      image.close()
      label(i?'调整后':'调整前',x+468,1049,25,i?berry:ink,'center',700)
    }
    rect(16,1014,1888,4,'#d7cbd0')
    rect(16,1014,1888*(end+1)/frames,4,berry)
    return {phase,x:track(end),neck:pose.turn.neck,thorax:pose.turn.thorax,pelvis:pose.turn.pelvis,
      still:stills.includes(end)?canvas.toDataURL():null,
      jpg:video?canvas.toDataURL('image/jpeg',.977):null}
  }
  window.finish=()=>{model.dispose();prior.remove()}
  return true
}

async function main(){
  for(const file of ['runtime/puppet10.mjs','runtime/outfit-e.mjs','runtime/lib/p2l_runtime.wasm',
    'Live2D/E2/rig.json','Live2D/E2/export/E2.p2lrt'])await fs.access(path.join(snapshot,file))
  await fs.mkdir(work,{recursive:true})
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:832,height:1512,enableLargerThanScreen:true,frame:false,
    show:false,focusable:false,skipTaskbar:true,webPreferences:{sandbox:true,contextIsolation:true,
      nodeIntegration:false,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.on('render-process-gone',(_,details)=>fail(details.reason))
  await win.loadURL('study://after/runtime/volume.html')
  const run=expr=>win.webContents.executeJavaScript(expr)
  if(!await run('window.ready'))throw Error('Missing renderer')
  const samples=[]
  async function save(name,uri,type){
    const prefix='data:image/'+type+';base64,'
    if(!uri?.startsWith(prefix))throw Error('Missing image '+name)
    await fs.writeFile(path.join(work,name),Buffer.from(uri.slice(prefix.length),'base64'))
  }
  for(let i=0;i<settings.frames;i++){
    if(!video&&!settings.stills.includes(i))continue
    const {still,jpg,...data}=await run('window.capture('+i+')')
    samples.push({frame:i,...data})
    if(settings.stills.includes(i))await save('still-'+i+'.png',still,'png')
    if(video)await save('volume-'+i+'.jpg',jpg,'jpeg')
    if(video&&i%60===59)console.log(i+1,'/',settings.frames)
  }
  await run('window.finish()')
  const report={source:'Electron WebGL 受控渲染。左列为调整前的 E2 素材与驱动快照，右列为当前 E，两列采用相同追视输入与固定取景。',...settings,samples}
  await fs.writeFile(path.join(work,video?'motion.json':'stills.json'),JSON.stringify(report,null,2)+'\n')
  console.log(work,samples.length,'frames')
  app.exit(0)
}
function fail(error){console.error(error);app.exit(1)}
setTimeout(()=>fail('Volume QA timeout'),300000).unref()
app.whenReady().then(main).catch(fail)
