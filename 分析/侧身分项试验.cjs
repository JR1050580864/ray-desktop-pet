// Run this as a separate Electron process. Never connects to the live pet.
// Each sample starts from the same cloth, expression and breathing state.
const path=require('node:path'),fs=require('node:fs/promises')
const {app,protocol,BrowserWindow,ipcMain}=require('electron')
const root=path.resolve(__dirname,'..'),work=path.join(root,'.tools','side-study')
const rt=path.join(root,'runtime')
app.setPath('userData',path.join(work,'session'))
app.commandLine.appendSwitch('force-device-scale-factor','1')
protocol.registerSchemesAsPrivileged([{scheme:'study',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
const content={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html; charset=utf-8','.json':'application/json','.wasm':'application/wasm'}
async function serve(req) {
  const url=new URL(req.url), file=url.pathname.slice(1)
  if(url.hostname!=='ray'||req.method!=='GET')return new Response(null,{status:403})
  if(file==='runtime/preview.html')return new Response('<style>*{margin:0}canvas{position:absolute;inset:0;visibility:hidden;width:100%;height:100%}</style><script type="importmap">{"imports":{"three":"./node_modules/three/build/three.module.js"}}</script><script type="module" src="./test.mjs"></script>',{headers:{'Content-Type':content['.html']}})
  if(file==='runtime/test.mjs')return new Response('('+run.toString()+')().catch(e=>window.study.fail(e.stack))',{headers:{'Content-Type':content['.mjs']}})
  if(file.includes('..')||!/^(runtime\/([a-z-]+\.mjs|lib\/p2l(\.js|_runtime\.wasm)|node_modules\/three\/[\w./-]+\.js)|3D\/Ray\.glb|shared\/ray\.json|Live2D\/D\/export\/D\.p2lrt)$/.test(file))
    return new Response(null,{status:403})
  const filePath=path.resolve(root,file)
  let data=await fs.readFile(filePath)
  if(file==='runtime/puppet.mjs'){
    // Add a measurement hook to this isolated copy only. The exact shipped
    // parameter mapping is used, unless a deliberate override is enabled.
    data=data.toString().replace('return {canvas,draw,info,meter','return {player:p,canvas,draw,info,meter')
    if(!data.includes('player:p,'))throw Error('Driver changed. Review study hooks.')
  }
  if(file==='runtime/drape.mjs'){
    // Keep the subdivided UVs, positions and triangle indices in sync,
    // even with the supplemental motion field disabled.
    data=data.toString().replace('const v=m.sample()','const v=m.sample(); if(p.skipPost)continue')
    if(!data.includes('p.skipPost'))throw Error('Mesh sampling changed.')
  }
  return new Response(data,{headers:{'Content-Type':content[path.extname(file)]||'application/octet-stream'}})
}
async function run(){
  const [{Behavior},{puppet},{solid},sheet]=await Promise.all([
    import('./motion.mjs'),import('./puppet.mjs'),import('./solid.mjs'),
    fetch('/shared/ray.json').then(r=>r.json())
  ])
  const mount=()=>document.body.appendChild(document.createElement('canvas'))
  const model=await puppet(mount(),'D'),p=model.player
  const real=await solid(mount(),sheet)
  const update=p.update.bind(p), draw=p.draw.bind(p)
  const params=['ParamAngleX','ParamAngleY','ParamBodyAngleX']
  const report={model:'D',ranges:p.parameterRanges().filter(r=>params.includes(r.id)),
    masks:Object.fromEntries(p.meshes.map((m,i)=>[p.meshIds[i].slice(7),m.masks.map(j=>p.meshIds[j].slice(7))])),samples:[]}
  const canvas=document.createElement('canvas')
  canvas.width=620;canvas.height=910
  const c=canvas.getContext('2d',{alpha:false})
  c.imageSmoothingQuality='high'
  let sample,turn,mode
  p.update=dt=>{
    if(['native','sum','medium','face','body'].includes(mode)){
      p.setParameter('ParamAngleX',turn*(mode==='medium'?12:mode==='body'?0:22))
      p.setParameter('ParamBodyAngleX',turn*(mode==='medium'?4:mode==='face'?0:7))
    }
    update(dt)
    if(!sample)for(let i=0;i<90;i++)update(dt)
  }
  p.draw=()=>{
    if(sample){
      const values=p.parameterValues()
      sample.angles=Object.fromEntries(params.map(k=>[k,+values[p.parameters.indexOf(k)].toFixed(4)]))
      const rt=p.rt, size=rt.p2l_render_commands(p.rig,p.commandsPointer,p.commandCapacity)
      sample.order=Array.from(new Int32Array(rt.memory.buffer,p.commandsPointer,size)).filter(i=>i>=0).map(i=>p.meshIds[i].slice(7))
      sample.bounds={}
      for(let i=0;i<p.meshes.length;i++){
        const v=p.meshVertices(i),xs=[],ys=[]
        for(let j=0;j<v.length;j+=2){xs.push(v[j]);ys.push(v[j+1])}
        sample.bounds[p.meshIds[i].slice(7)]=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)].map(q=>+(q*980/p.height).toFixed(2))
      }
    }
    draw()
  }
  // Only yaw varies. Hold the head level and the eyes open. Use symmetric
  // ordinary tracking without hover, momentary swaying or procedural glances.
  const still=new Behavior(sheet,()=>.46).step(1/60,0,0)
  const zero=Object.fromEntries(Object.entries(still).map(([k,v])=>[k,typeof v==='number'?0:v]))
  Object.assign(zero,{state:'idle',eyeL:1,eyeR:1,time:1.4})
  const variants=['current','small','native','sum','medium','face','body','guide']
  for(mode of variants){
    for(let idx=0;idx<17;idx++){
      turn=(idx-8)/8
      const n=.97*turn,a=.98*turn,s=.88*turn,r=.45*s,shift=.92*s
      const f={...zero,gazeX:turn,yaw:s,roll:r,chest:shift,hair:.84*shift+.29*r,
        tips:.84*shift+.29*r,forelock:.6*s+.68*r,braid:shift,sleeve:shift,
        hem:.86*shift,scarf:shift,ribbon:.83*shift,ears:.54*r,earTip:.54*r,softEar:.48*r,
        turn:{neck:n,thorax:a,pelvis:a,lookUp:0,lift:0,support:0,leeward:.66*n+.34*a,
          flyaway:.66*n+.34*a,pleat:a,elbow:a}}
      p.skipPost=mode!=='current' && mode!=='sum'
      const target=mode==='guide'?real:model
      if(mode!=='guide'){
        sample=null
        model.draw(f,1/60)
        sample={mode,turn}
        model.draw(f,1/60)
        report.samples.push(sample)
      }else{
        real.draw({...zero,gazeX:turn},1/60,{outfit:'D',turn:24*turn})
      }
      const w=target.canvas.width,h=target.canvas.height
      const span=mode==='guide'?.635:.616
      const sw=h*span*620/910
      c.fillStyle='#f2efec';c.fillRect(0,0,620,910)
      c.drawImage(target.canvas,(w-sw)/2,mode==='guide'?0:h*.014,sw,h*span,0,0,620,910)
      await window.study.frame(mode+'-'+idx,canvas.toDataURL('image/webp',.92))
    }
  }
  await window.study.complete(report)
}
async function main(){
  await fs.mkdir(work,{recursive:true})
  const pre=path.join(work,'preload.cjs')
  await fs.writeFile(pre,"const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('study',Object.fromEntries(['frame','complete','fail'].map(id=>[id,(...a)=>ipcRenderer.invoke(id,...a)])))")
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:440,height:800,frame:false,show:false,webPreferences:{preload:pre,nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',ev=>ev.preventDefault())
  win.webContents.on('console-message',d=>{if(d.level==='error') console.error(d.message)})
  ipcMain.handle('frame',async(e,key,data)=>{
    if(!/^[a-z]+-\d+$/.test(key))throw Error('Unexpected name')
    await fs.writeFile(path.join(work,key+'.webp'),Buffer.from(data.split(',')[1],'base64'))
  })
  ipcMain.handle('fail',(_,msg)=>{console.error(msg);app.exit(1)})
  ipcMain.handle('complete',async(_,data)=>{
    await fs.writeFile(path.join(__dirname,'侧身分项试验.json'),JSON.stringify(data))
    console.log('Measured '+data.samples.length+' poses',data.ranges)
    app.exit(0)
  })
  setTimeout(()=>{console.error('Timeout');app.exit(1)},90000).unref()
  await win.loadURL('study://ray/runtime/preview.html')
}
app.whenReady().then(main).catch(err=>{console.error(err);app.exit(1)})
