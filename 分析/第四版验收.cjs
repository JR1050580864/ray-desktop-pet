// Run this as a separate Electron process. Never connects to the live pet.
// Each sample starts from the same cloth, expression and breathing state.
const path=require('node:path'),fs=require('node:fs/promises')
const {app,protocol,BrowserWindow,ipcMain}=require('electron')
const root=path.resolve(__dirname,'..'),work=path.join(root,'.tools','v4')
app.setPath('userData',path.join(work,'session'))
app.commandLine.appendSwitch('force-device-scale-factor','1')
protocol.registerSchemesAsPrivileged([{scheme:'study',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
const content={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html; charset=utf-8','.json':'application/json','.png':'image/png','.wasm':'application/wasm'}
async function serve(req) {
  const url=new URL(req.url), file=url.pathname.slice(1)
  if(url.hostname!=='ray'||req.method!=='GET')return new Response(null,{status:403})
  if(file==='runtime/preview.html')return new Response('<style>*{margin:0}canvas{position:absolute;inset:0;visibility:hidden;width:100%;height:100%}</style><script type="importmap">{"imports":{"three":"./node_modules/three/build/three.module.js"}}</script><script type="module" src="./test.mjs"></script>',{headers:{'Content-Type':content['.html']}})
  if(file==='runtime/test.mjs')return new Response('const animate='+animate.toString()+';('+run.toString()+')().catch(e=>window.study.fail(e.stack))',{headers:{'Content-Type':content['.mjs']}})
  if(file.includes('..')||!/^(runtime\/([a-z0-9-]+\.mjs|lib\/p2l(\.js|_runtime\.wasm)|node_modules\/three\/[\w./-]+\.js)|3D\/Ray\.glb|shared\/ray\.json|Live2D\/[ABCD]\/[\w./-]+\.(json|png|p2lrt))$/.test(file))
    return new Response(null,{status:403})
  const filePath=path.resolve(root,file)
  let data=await fs.readFile(filePath)
  return new Response(data,{headers:{'Content-Type':content[path.extname(file)]||'application/octet-stream'}})
}
async function run(){
  const [{Behavior},{puppet},v3,sheet]=await Promise.all([
    import('./motion.mjs'),import('./puppet4.mjs'),import('./puppet.mjs'),
    fetch('/shared/ray.json').then(r=>r.json())
  ])
  const {outfits,video,trace}=await window.study.settings()
  const mount=()=>document.body.appendChild(document.createElement('canvas'))
  const release=model=>{
    model.dispose();model.gl.getExtension('WEBGL_lose_context')?.loseContext()
    model.canvas.remove()
  }
  const still=new Behavior(sheet,()=>.46).step(1/60,0,0)
  const zero=Object.fromEntries(Object.entries(still).map(([k,v])=>[k,typeof v==='number'?0:v]))
  Object.assign(zero,{state:'idle',eyeL:1,eyeR:1,time:1.4})
  function pose(a,y=0){
    const s=.88*a,r=.45*s,shift=.92*s
    return {...zero,gazeX:a,gazeY:y,yaw:s,roll:r,chest:shift,hair:.84*shift+.29*r,
      tips:.84*shift+.29*r,forelock:.6*s+.68*r,braid:shift,sleeve:shift,
      hem:.86*shift,scarf:shift,ribbon:.83*shift,ears:.54*r,earTip:.54*r,softEar:.48*r,
      turn:{neck:a,thorax:a,pelvis:a,lookUp:y,lift:y,support:y,leeward:a,flyaway:a,pleat:a,elbow:a}}
  }
  const report={samples:[],models:{}}
  let n=0
  for(const id of outfits){
    const model=await puppet(mount(),id)
    report.models[id]=model.info
    if(video){
      const old=await v3.puppet(mount(),id)
      n=await animate({id,n,model,old,Behavior,sheet,trace})
      release(old)
    }else{
      const canvas=document.createElement('canvas')
      canvas.width=880;canvas.height=1600
      const c=canvas.getContext('2d',{alpha:false})
      c.imageSmoothingQuality='high'
      const states=[[-1,0],[-.5,0],[0,0],[.5,0],[1,0],[-1,.9],[1,-.9],[-1,-.9],[1,.9]]
      for(const [idx,[x,y]] of states.entries()){
        const f=pose(x,y)
        for(let i=0;i<2;i++)model.draw(f,1/60)
        const out=model.draw(f,1/60)
        const err=model.gl.getError()
        if(err)throw Error('GL '+err)
        const m=out.marks
        report.samples.push({id,x,y,...out,offset:m.knot[0]-(m.left[0]+m.right[0])*.5})
        c.fillStyle='#f4f1ee';c.fillRect(0,0,880,1600)
        c.drawImage(model.canvas,0,0,880,1600)
        await window.study.frame(id+'-'+idx,canvas.toDataURL('image/webp',.977))
      }
      if(id==='D'){
        const old=await v3.puppet(mount(),'D')
        const {solid}=await import('./solid.mjs')
        const guide=await solid(mount(),sheet)
        canvas.width=600;canvas.height=894
        for(let i=0;i<=24;i++){
          const x=(i-12)/12
          const f=pose(x)
          for(const [name,p] of [['before',old],['after',model],['volume',guide]]){
            if(p===guide)p.draw({...zero,gazeX:x},1/60,{outfit:'D',turn:x*30})
            else {
              if(p===old)for(let j=0;j<24;j++)p.draw(f,1/60)
              p.draw(f,1/60)
            }
            const h=p.canvas.height,span=h*(p===guide?.63:.617),width=span*600/894
            c.fillStyle='#f4f1ee';c.fillRect(0,0,600,894)
            c.drawImage(p.canvas,(p.canvas.width-width)/2,p===guide?0:h*.013,width,span,0,0,600,894)
            await window.study.frame(name+'-'+i,canvas.toDataURL('image/webp',.958))
          }
        }
        release(old)
        guide.gl.getExtension('WEBGL_lose_context')?.loseContext()
        guide.canvas.remove()
      }
    }
    release(model)
  }
  report.frames=n
  await window.study.complete(report)
}
async function animate({id,n,model,old,Behavior,sheet,trace}){
  const canvas=document.createElement('canvas')
  canvas.width=1440;canvas.height=960
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  c.imageSmoothingQuality='high'
  const paper='#faf8f5',plum='#9e3855',ink='#302c3c',grey='#716976'
  function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function label(s,x,y,size,color,weight=500,align='left'){
    c.fillStyle=color;c.textAlign=align
    c.font=weight+' '+size+'px "Microsoft YaHei",sans-serif'
    c.fillText(s,x,y)
  }
  function show(src,x,y,w,h,top,span){
    const a=src.width,b=src.height,sw=b*span*w/h
    c.drawImage(src,(a-sw)/2,top*b,sw,b*span,x,y,w,h)
  }
  const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}
  const chapters=id==='D'?['控制转向','录屏回放','表情与摸头']:['换装']
  for(const chapter of chapters){
    const move=new Behavior(sheet,()=>.46)
    const live=chapter==='录屏回放',pet=chapter==='表情与摸头',ward=chapter==='换装'
    const length=live?156:pet?159:ward?103:213
    const cursor=t=>{
      const R=(at,span)=>ease((t-at)/span)
      if(pet)return [-.39*(1-R(.1,.71))+.054*Math.sin(t*10.1)*R(1.67,.29)*(1-R(4.23,.41))+.55*R(4.44,.56),.035-.17*R(4.44,.56)]
      if(ward)return [-.69+1.38*R(.43,.56)-1.38*R(1.78,.43)+.69*R(2.58,.53),.28*Math.cos(2.3*t)]
      return [-.75*R(.21,.74)+1.5*R(1.58,1.01)-1.5*R(3.3,.43)+1.5*R(4.39,.45)-.75*R(5.74,.94),
        .04+.34*R(3.3,.4)-.72*R(4.39,.5)+.34*R(5.75,.6)]
    }
    for(let j=live?-50:-16;j<length;j++){
      const t=Math.max(0,j/30)
      let [x,y]=cursor(t)
      if(live){
        const u=j+490-trace.delay,l=Math.floor(u),q=u-l
        const a=trace.points[l],b=trace.points[l+1]
        x=(a[0]*(1-q)+b[0]*q-trace.origin[0])/trace.height
        y=(trace.origin[1]-a[1]*(1-q)-b[1]*q)/trace.height
      }
      move.step(1/60,x,y)
      const f=move.step(1/60,x,y)
      old.draw(f,1/30);model.draw(f,1/30)
      if(j<0)continue
      box(0,0,1440,960,paper)
      label('莱伊',36,57,36,plum,700)
      label('/    '+id+'   '+sheet.outfits[id],149,56,26,ink,600)
      label(live?'大肥鱼原录屏   /   莱伊用同一条指针轨迹回放':pet?'停留、轻抚与松手':ward?'换装检查   /   左右折返与俯仰':'同一输入   /   水平转身与斜向追视',1404,55,24,grey,500,'right')
      box(36,79,1368,1,'#ded7d6')
      for(const [i,m] of [old,model].entries()){
        const xx=live?36+924*i:36+696*i,w=live?444:672
        box(xx,101,5,23,i?plum:grey)
        label(i?'第四版    /    分层转身':'第三版    /    原有动作',xx+17,122,23,i?plum:grey,600)
        box(xx,144,w,749,i?'#efedf1':'#f0edea')
        const span=live?.978:pet?.34:ward?.942:.554,top=pet?.008:.012
        show(m.canvas,xx,144,w,749,top,span)
      }
      if(live){
        box(498,101,5,23,'#326b8b')
        label('大肥鱼    /    原片',515,122,23,'#326b8b',600)
        label('两侧按录屏估计指针位置，保留原站位差。中间为原片 '+((j+490)/30).toFixed(2)+' 秒。',36,936,20,grey)
      }else{
        label(pet?({idle:'追视',hover:'停留',pet:'摸头'})[f.state]:ward?'看衣领、袖口和发梢的收势':'看远侧眼睛、下巴和胸前结相对两侧袖结的位置',36,936,21,grey,500)
        const axis=1106
        label('指针',axis-87,936,20,grey)
        box(axis,928,294,2,'#d9ced2')
        box(axis+146,922,2,14,'#b4a1a9')
        c.beginPath();c.arc(axis+147+171*x,929,7,0,2*Math.PI);c.fillStyle=plum;c.fill()
      }
      box(36,954,1368,5,'#e8e1df');box(36,954,1368*(j+1)/length,5,plum)
      await window.study.frame('take-'+n++,canvas.toDataURL('image/webp',.956))
    }
  }
  return n
}
async function main(){
  await fs.mkdir(work,{recursive:true})
  const pre=path.join(work,'preload.cjs')
  await fs.writeFile(pre,"const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('study',Object.fromEntries(['frame','complete','fail','settings'].map(id=>[id,(...a)=>ipcRenderer.invoke(id,...a)])))")
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:440,height:800,frame:false,show:false,webPreferences:{preload:pre,nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',ev=>ev.preventDefault())
  win.webContents.on('console-message',d=>{if(d.level==='error') console.error(d.message)})
  ipcMain.handle('settings',async()=>({trace:JSON.parse(await fs.readFile(path.join(__dirname,'回放轨迹.json'),'utf8')),outfits:process.env.RAY_OUTFITS||'DABC',video:!!process.env.RAY_MOVIE}))
  ipcMain.handle('frame',async(e,key,data)=>{
    if(!/^[A-Za-z]+-\d+$/.test(key))throw Error('Unexpected name')
    await fs.writeFile(path.join(work,key+'.webp'),Buffer.from(data.split(',')[1],'base64'))
  })
  ipcMain.handle('fail',(_,msg)=>{console.error(msg);app.exit(1)})
  ipcMain.handle('complete',async(_,data)=>{
    await fs.writeFile(path.join(work,process.env.RAY_MOVIE?'film.json':'qa.json'),JSON.stringify(data,null,2))
    console.log('Measured '+data.samples.length+' poses, frames '+data.frames)
    app.exit(0)
  })
  setTimeout(()=>{console.error('Timeout');app.exit(1)},360000).unref()
  await win.loadURL('study://ray/runtime/preview.html')
}
app.whenReady().then(main).catch(err=>{console.error(err);app.exit(1)})

