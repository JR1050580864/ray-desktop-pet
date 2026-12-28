// Run this as a separate Electron process. Never connects to the live pet.
// A single behavior advances continuously for both local models.
const path=require('node:path'),fs=require('node:fs/promises')
const {app,protocol,BrowserWindow,ipcMain}=require('electron')
const root=path.resolve(__dirname,'..'),work=path.join(root,'.tools','v9','film')
app.setPath('userData',path.join(work,'session'))
app.commandLine.appendSwitch('force-device-scale-factor','1')
protocol.registerSchemesAsPrivileged([{scheme:'study',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
const content={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html; charset=utf-8','.json':'application/json','.png':'image/png','.wasm':'application/wasm'}
async function serve(req) {
  const url=new URL(req.url), file=url.pathname.slice(1)
  if(url.hostname!=='ray'||req.method!=='GET')return new Response(null,{status:403})
  if(file==='runtime/preview.html')return new Response('<style>*{margin:0}canvas{position:absolute;inset:0;visibility:hidden;width:100%;height:100%}</style><script type="importmap">{"imports":{"three":"./node_modules/three/build/three.module.js"}}</script><script type="module" src="./test.mjs"></script>',{headers:{'Content-Type':content['.html']}})
  if(file==='runtime/test.mjs')return new Response('('+run.toString()+')().catch(e=>window.study.fail(e.stack))',{headers:{'Content-Type':content['.mjs']}})
  if(file.includes('..')||!/^(runtime\/([a-z0-9-]+\.mjs|lib\/p2l(\.js|_runtime\.wasm)|node_modules\/three\/[\w./-]+\.js)|3D\/Ray\.glb|shared\/ray\.json|Live2D\/[ABCD]\/[\w./-]+\.(json|png|p2lrt))$/.test(file))
    return new Response(null,{status:403})
  const filePath=path.resolve(root,file)
  let data=await fs.readFile(filePath)
  return new Response(data,{headers:{'Content-Type':content[path.extname(file)]||'application/octet-stream'}})
}
async function run(){
  const [{Behavior},base,next,sheet]=await Promise.all([
    import('./motion.mjs'),import('./puppet8.mjs'),import('./puppet9.mjs'),
    fetch('/shared/ray.json').then(r=>r.json())
  ])
  const mount=()=>document.body.appendChild(document.createElement('canvas'))
  const old=await base.puppet(mount(),'D'),model=await next.puppet(mount(),'D')
  if(old.info.version!==8||model.info.version!==9)throw Error('Wrong D renderer version')
  const canvas=document.createElement('canvas')
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  const paper='#fbf9f7',plum='#9e3757',ink='#302c3c',grey='#716678'
  const box=(x,y,w,h,colour)=>{c.fillStyle=colour;c.fillRect(x,y,w,h)}
  const label=(str,x,y,size,colour,wt=500,align='left')=>{
    c.fillStyle=colour;c.font=wt+' '+size+'px "Microsoft YaHei",sans-serif'
    c.textAlign=align;c.textBaseline='middle';c.fillText(str,x,y)
  }
  function show(src,x,y,w,h,top,span){
    const a=src.width,b=src.height,sw=b*span*w/h
    c.drawImage(src,(a-sw)/2,top*b,sw,b*span,x,y,w,h)
  }
  const send=j=>window.study.frame('duet-'+j,canvas.toDataURL('image/webp',.962))
  const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
  // Seconds from the start of the film, x right and y up. The motion
  // controller accepts a head-relative displacement in units of window height.
  const targets=[
    [0,0,0],[1.16,0,0],[1.94,-.85,0],[2.43,-.85,0],
    [3.68,.85,0],[4.08,.85,0],[4.66,0,0],[5,0,0],
    [5.7,-.88,.69],[6.72,-.88,.69],[7.51,.88,.69],[8.54,.88,.69],
    [9.28,.88,-.69],[10.28,.88,-.69],[11.03,-.88,-.69],[12.04,-.88,-.69],
    [12.64,0,0],[13,0,0],
    [13.32,-.88,.69],[13.71,-.88,.69],[14.03,.88,-.69],[14.45,.88,-.69],
    [14.75,-.88,-.69],[15,-.88,-.69],[15.3,.88,.69],[15.61,.88,.69],
    [16,.42,.05],[16.16,.42,.05],[16.52,0,.013],[19.96,0,.013],
    [20.44,-.38,.045],[20.58,-.38,.045],[20.91,0,0],[21,0,0]
  ]
  function cursor(t){
    const j=targets.findIndex(p=>p[0]>=t)
    if(j<=0)return [0,0]
    const [start,x,y]=targets[j-1], [end,u,v]=targets[j], q=ease((t-start)/(end-start))
    const stroke=.055*ease((t-17.43)/.17)*ease((20.1-t)/.2)*Math.sin(11.3*(t-17.43))
    return [x+(u-x)*q+stroke,y+(v-y)*q]
  }
  function pointer(t,x,y){
    const X=1343,Y=842
    c.save();c.translate(X,Y)
    const xy=([a,b])=>[a*62,-b*47]
    const dot=(a,b,r,col)=>{c.beginPath();c.arc(a,b,r,0,2*Math.PI);c.fillStyle=col;c.fill()}
    c.strokeStyle='#cdbdc2';c.lineWidth=1.6;c.strokeRect(-55,-33,110,66)
    box(-55,-.8,110,1.6,'#e4dce0');box(-.8,-33,1.6,66,'#e4dce0')
    for(const u of [-55,55])for(const v of [-33,33])dot(u,v,2.2,'#af9299')
    for(let k=13;k>0;k--){
      const [u,v]=xy(cursor(Math.max(0,t-k/30)))
      c.globalAlpha=(14-k)/22
      dot(u,v,3.2,plum)
    }
    c.globalAlpha=1
    const [mx,my]=xy([x,y])
    dot(mx,my,9,paper);dot(mx,my,6.7,plum)
    c.restore()
  }
  const timings=[0,5,13,16,21]
  const titles=['正面与左右转头','四角停留','对角换向','悬停、摸头与恢复']
  const notes=['观察上眼睑、虹膜颜色与嘴角','对照眼线至下巴的距离和远侧眼角','留意下颌与脸颊在换向时的轮廓','']
  const report={frames:0,segments:[],width:1440,height:900,fps:30,outfit:'D',events:{},corners:[]}
  for(let i=0;i<4;i++)report.segments.push({start:timings[i]*30,count:(timings[i+1]-timings[i])*30,source:titles[i]})
  canvas.width=report.width;canvas.height=report.height;c.imageSmoothingQuality='high'
  // Keep the opening head-on pause and the optical centre of each sweep
  // separate from intentional petting. Tracking, blinks and idle remain live.
  const input={...sheet,head:{...sheet.head,radius:0}}
  const b=new Behavior(input,()=>.46)
  for(let j=0;j<630;j++){
    const t=j/30, seg=t<5?0:t<13?1:t<16?2:3
    if(seg===3)input.head.radius=sheet.head.radius
    const [x,y]=cursor(t)
    b.step(1/60,...cursor(Math.max(0,t-1/60)))
    const f=b.step(1/60,x,y)
    if(seg===3)report.events[f.state]=(report.events[f.state]||0)+1
    else if(f.state!=='idle')throw Error('Unexpected gesture during pose test')
    if([192,248,302,358].includes(j))report.corners.push({frame:j,x,y,neck:f.turn.neck,up:f.turn.lookUp,open:Math.min(f.eyeL,f.eyeR)})
    for(const m of [old,model])m.draw({...f,turn:{...f.turn}},1/30)
    if(j%30===0&&(old.gl.getError()||model.gl.getError()))throw Error('WebGL error at '+j)
    box(0,0,1440,900,paper)
    label('莱伊',32,45,35,plum,700);label('/   D  晴湾逐浪',139,47,25,ink,600)
    label('0'+(seg+1)+'     /     '+titles[seg],1407,47,25,grey,600,'right')
    for(const [i,m] of [old,model].entries()){
      const xx=32+696*i
      box(xx,97,5,22,i?plum:grey)
      label(i?'第九版':'第八版',xx+18,108,24,i?plum:grey,700)
      box(xx,141,680,646,'#f4efec')
      // Both sides share one fixed crop, including during the rapid reversals.
      show(m.canvas,xx,141,680,646,.068,.211)
    }
    const hint=seg===3?({pet:'轻抚头部',hover:'悬停在头顶',idle:t>19.9?'移开指针，恢复追视':'靠近头部'})[f.state]:notes[seg]
    label(hint,32,841,23,ink,500)
    label('相同指针轨迹',1252,841,21,grey,500,'right')
    pointer(t,x,y)
    box(32,891,1376,4,'#eadee2');box(32,891,1376*(j+1)/630,4,plum)
    await send(j)
    report.frames++
  }
  if(!report.events.pet||!report.events.hover||!report.events.idle||report.frames!==630)throw Error(JSON.stringify(report))
  for(const m of [old,model]){m.dispose();m.canvas.remove()}
  await window.study.complete(report)
}
async function main(){
  await fs.mkdir(work,{recursive:true})
  const pre=path.join(work,'preload.cjs')
  await fs.writeFile(pre,"const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('study',Object.fromEntries(['frame','complete','fail'].map(id=>[id,(...a)=>ipcRenderer.invoke(id,...a)])))")
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:616,height:1120,frame:false,show:false,webPreferences:{preload:pre,nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',ev=>ev.preventDefault())
  win.webContents.on('console-message',d=>{if(d.level==='error') console.error(d.message)})
  ipcMain.handle('frame',async(e,key,data)=>{
    if(!/^duet-\d+$/.test(key))throw Error('Unexpected name')
    await fs.writeFile(path.join(work,key+'.webp'),Buffer.from(data.split(',')[1],'base64'))
  })
  ipcMain.handle('fail',(_,msg)=>{console.error(msg);app.exit(1)})
  ipcMain.handle('complete',async(_,data)=>{
    await fs.writeFile(path.join(work,'film.json'),JSON.stringify(data,null,2))
    console.log('Rendered '+data.frames+' frames at 30 fps')
    app.exit(0)
  })
  setTimeout(()=>{console.error('Timeout');app.exit(1)},600000).unref()
  await win.loadURL('study://ray/runtime/preview.html')
}
app.whenReady().then(main).catch(err=>{console.error(err);app.exit(1)})
