// node --no-warnings 分析/E2扭肩复验.cjs --still | --video
// Before changing the shoulder driver, save runtime/*.mjs under
// .tools/e2-before-shoulder/runtime/. Reproduce the historical shoulder
// comparison using the matching art before the torso layers were separated.
const fs=require('node:fs/promises')
const path=require('node:path')
const root=path.resolve(__dirname,'..'),work=path.join(root,'.tools/e2-shoulder-qa')
const snapshot=path.join(root,'.tools/e2-before-shoulder')
const paired=path.join(root,'.tools/e2-before-volume')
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
  hz:60,frames:540,video,
  // [frame, horizontal pointer]. Hold after each slow sweep, reverse five
  // times, stop at the left, then allow a full second to settle at centre.
  keys:require('./E2扭肩输入.json'),
  stills:[18,75,130,195,274,307,324,425,536],
  phases:[[0,'正面待机'],[30,'缓慢左转'],[90,'左侧停留'],[138,'缓慢右转'],[234,'右侧停留'],
    [282,'连续折返'],[382,'急停与回摆'],[432,'转回正面'],[480,'回正后停稳']]
}

async function serve(request){
  const {hostname,pathname}=new URL(request.url),file=pathname.slice(1)
  const deny=()=>new Response(null,{status:403})
  if(hostname!=='ray'||request.method!=='GET'||file.includes('..'))return deny()
  if(file==='runtime/shoulder.html'){
    const script='window.ready=('+render.toString()+')('+JSON.stringify(settings)+')'
    return new Response('<!doctype html><style>*{margin:0}canvas{position:absolute;inset:0;visibility:hidden}</style>'+
      '<body><script type="module">'+script+'</script>',{headers:{'Content-Type':'text/html;charset=utf-8'}})
  }
  // Load the old JS module graph separately. Both graphs fetch artwork,
  // WASM, the player library and the input settings from this checkout.
  const old=file.startsWith('runtime/before/'),src=old?file.replace('runtime/before/','runtime/'):file
  if(!/^(runtime\/([a-z0-9-]+\.mjs|lib\/p2l(\.js|_runtime\.wasm))|shared\/ray\.json|Live2D\/(D|E2)\/[\w./-]+\.(json|png|p2lrt))$/.test(src))return deny()
  const base=old&&src.endsWith('.mjs')?snapshot:
    src.startsWith('Live2D/E2/')||src.endsWith('.mjs')?paired:root
  return new Response(await fs.readFile(path.join(base,src)),
    {headers:{'Content-Type':mime[path.extname(src)],'Cache-Control':'no-store'}})
}

async function render({hz,frames,video,keys,stills,phases}){
  const [{Behavior},sheet,...modules]=await Promise.all([
    import('./motion.mjs'),fetch('/shared/ray.json').then(r=>r.json()),
    import('./puppet9.mjs'),import('./before/puppet10.mjs'),import('./puppet10.mjs')])
  const models=await Promise.all(modules.map(({puppet},i)=>
    puppet(document.body.appendChild(document.createElement('canvas')),i?'E2':'D')))
  // Crossing the centre line must not trigger a head-pat, even at rest.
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
  const names=['D9    晴湾逐浪','E2    调整前','E2    调整后']
  const berry='#83374e',ink='#372931'
  let next=0
  window.capture=end=>{
    // Even in still mode, integrate every frame of each independent rig.
    if(end<next||end>=frames)throw Error('Out-of-order frame '+end)
    let pose
    for(;next<=end;next++){
      pose=driver.step(1/hz,track(next),0)
      for(const model of models){
        model.draw({...pose,turn:{...pose.turn}},1/hz)
        if(model.gl.isContextLost()||model.gl.getError())throw Error('WebGL failure at '+next)
      }
    }
    const phase=phases.findLast(([i])=>end>=i)[1]
    rect(0,0,1920,1080,'#faf8f7')
    label('莱伊   /   肩颈与转身',30,41,32,ink,'left',700)
    label('60 Hz    ·    '+phase,1890,41,24,berry,'right')
    for(const [i,model] of models.entries()){
      const x=16+632*i,src=model.canvas
      if(src.width!==1320||src.height!==2400)throw Error('Unexpected viewport '+src.width+' × '+src.height)
      // Identical fixed windows, with no tracking, rescaling or filtering.
      rect(x,80,624,912,'#ede9e9')
      ctx.drawImage(src,348,240,624,912,x,80,624,912)
      label(names[i],x+312,1039,26,i===2?berry:ink,'center',700)
    }
    rect(16,992,1888,4,'#ddd1d1')
    rect(16,992,1888*(end+1)/frames,4,berry)
    return {phase,x:track(end),neck:pose.turn.neck,thorax:pose.turn.thorax,pelvis:pose.turn.pelvis,
      still:stills.includes(end)?canvas.toDataURL():null,
      jpg:video?canvas.toDataURL('image/jpeg',.976):null}
  }
  window.finish=()=>models.forEach(m=>m.dispose())
  return models.map(m=>m.info.version)
}

async function main(){
  await fs.access(path.join(paired,'Live2D/E2/head4/body.png'))
  for(const name of ['puppet10','outfit-e'])await fs.access(path.join(snapshot,'runtime',name+'.mjs'))
  await fs.mkdir(work,{recursive:true})
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:660,height:1200,enableLargerThanScreen:true,frame:false,
    show:false,focusable:false,skipTaskbar:true,webPreferences:{sandbox:true,contextIsolation:true,
      nodeIntegration:false,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.on('render-process-gone',(_,details)=>fail(details.reason))
  await win.loadURL('study://ray/runtime/shoulder.html')
  const run=expr=>win.webContents.executeJavaScript(expr)
  const versions=await run('window.ready')
  if(versions.join()!=='9,10,10')throw Error('Unexpected drivers '+versions)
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
    if(video)await save('shoulder-'+i+'.jpg',jpg,'jpeg')
    if(video&&i%60===59)console.log(i+1,'/',settings.frames)
  }
  await run('window.finish()')
  const report={source:'Electron WebGL 受控渲染，D9 与扭肩调整前后的 E2 同步追视。三列使用相同固定取景。',...settings,samples}
  await fs.writeFile(path.join(work,video?'motion.json':'stills.json'),JSON.stringify(report,null,2)+'\n')
  console.log(work,samples.length,'frames')
  app.exit(0)
}
function fail(error){console.error(error);app.exit(1)}
setTimeout(()=>fail('Shoulder rendering timeout'),300000).unref()
app.whenReady().then(main).catch(fail)
