// Run this as a separate Electron process. Never connects to the live pet.
// Each sample starts from the same cloth, expression and breathing state.
const path=require('node:path'),fs=require('node:fs/promises')
const {app,protocol,BrowserWindow,ipcMain}=require('electron')
const root=path.resolve(__dirname,'..'),work=path.join(root,'.tools','v8','film')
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
  const [{Behavior},base,next,sheet,{trace}]=await Promise.all([
    import('./motion.mjs'),import('./puppet7.mjs'),import('./puppet8.mjs'),
    fetch('/shared/ray.json').then(r=>r.json()),window.study.settings()
  ])
  const mount=()=>document.body.appendChild(document.createElement('canvas'))
  const old=await base.puppet(mount(),'D'),model=await next.puppet(mount(),'D')
  if(old.info.version!==7||model.info.version!==8)throw Error('Wrong D renderer version')
  if(trace.fps!==30||trace.points.length<1053)throw Error('Incomplete reference track')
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
  const send=(prefix,j)=>window.study.frame(prefix+'-'+j,canvas.toDataURL('image/webp',.962))
  const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
  // The first nine targets follow a single continuous path through the four
  // corners. The final target matches the start of the loop. Y points up.
  function cursor(seg,t){
    const ramp=(at,d)=>ease((t-at)/d)
    if(seg===3)return [-.44+.44*ramp(.14,.43)+.049*ramp(1.46,.2)*Math.sin(11*t)+.51*ramp(3.98,.57),.021]
    const targets=seg===0?[
      [0,-.88,.69],[.62,-.88,.69],[1.38,.88,.69],[2.03,.88,.69],
      [2.65,.88,-.69],[3.18,.88,-.69],[4.07,-.88,.69],[4.54,-.88,.69],
      [5.13,-.88,-.69],[5.69,-.88,-.69],[6.46,.88,-.69],[6.70,.88,-.69],[7.47,-.88,.69]
    ]:seg===1?[
      [0,-.88,0],[.51,-.88,0],[1.49,.88,0],[2.17,.88,0],[2.85,-.88,0],
      [3.49,-.88,0],[4.29,.88,0],[4.48,.88,0],[4.99,0,0]
    ]:[
      [0,-.81,.16],[.40,-.81,.16],[.88,.88,-.3],[1.46,.88,-.3],
      [1.82,-.88,.33],[2.51,-.88,.33],[2.99,.88,.13],[3.28,.88,.13],
      [3.75,-.78,-.27],[4,-.78,-.27],[4.43,0,.22]
    ]
    for(let i=1;i<targets.length;i++){
      const [at,x,y]=targets[i-1], [to,u,v]=targets[i]
      if(t<=to){const q=ramp(at,to-at);return [x+(u-x)*q,y+(v-y)*q]}
    }
    return targets.at(-1).slice(1)
  }
  function pointer(seg,t,x,y){
    const X=1343,Y=842
    c.save();c.translate(X,Y)
    const xy=([a,b])=>[a*62,-b*47]
    const dot=(a,b,r,col)=>{c.beginPath();c.arc(a,b,r,0,2*Math.PI);c.fillStyle=col;c.fill()}
    c.strokeStyle='#cdbdc2';c.lineWidth=1.6;c.strokeRect(-55,-33,110,66)
    box(-55,-.8,110,1.6,'#e4dce0');box(-.8,-33,1.6,66,'#e4dce0')
    for(const u of [-55,55])for(const v of [-33,33])dot(u,v,2.2,'#af9299')
    for(let k=13;k>0;k--){
      const [u,v]=xy(cursor(seg,Math.max(0,t-k/30)))
      c.globalAlpha=(14-k)/22
      dot(u,v,3.2,plum)
    }
    c.globalAlpha=1
    const [mx,my]=xy([x,y])
    dot(mx,my,9,paper);dot(mx,my,6.7,plum)
    c.restore()
  }
  const titles=['四角追视','左右斜侧脸','快速转身与回摆','悬停、轻抚与恢复']
  const notes=['观察双眼高度、上下视线和远侧眼睑','观察下颌、发梢遮挡和两只眼睛的透视','观察转头与肩线、衣料和发尾的先后顺序','']
  const report={frames:0,segments:[],width:1440,height:900,fps:30,outfit:'D',events:{}}
  for(const seg of [0,1,2,3,735,930]){
    const b=new Behavior(sheet,()=>.46)
    const live=seg>3, total=live?120:seg===0?240:150
    canvas.width=live?450:1440;canvas.height=live?660:900
    c.imageSmoothingQuality='high'
    report.segments.push({start:report.frames,count:total,source:live?seg:titles[seg]})
    const read=i=>trace.points[seg+i]
    for(let j=-45;j<total;j++){
      const t=Math.max(0,j/30)
      let x,y
      if(live){
        // Inverse estimated orientation, NOT original pointer coordinates.
        const [neck,,up]=read(j+3)
        const inverse=v=>Math.atanh(Math.max(-.99,Math.min(.99,v)))
        x=inverse(neck/.97)/3.36
        y=inverse(up/.98)/3.58
        b.step(1/60,x,y)
      }else{
        b.step(1/60,...cursor(seg,Math.max(0,t-1/60)))
        ;[x,y]=cursor(seg,t)
      }
      const f=b.step(1/60,x,y)
      if(live){
        const [neck,thorax,up]=read(j)
        const [,pelvis,support]=read(j-1)
        Object.assign(f.turn,{neck,thorax,pelvis,lookUp:up,lift:up,support})
      }
      if(!live)old.draw({...f,turn:{...f.turn}},1/30)
      model.draw(f,1/30)
      if(j<0)continue
      if(j%30===0 && (old.gl.getError()||model.gl.getError()))throw Error('WebGL error at '+report.frames)
      if(live){
        box(0,0,450,660,'#efedf1')
        show(model.canvas,0,0,450,660,.07,.415)
        await send('live',seg+j)
      }else{
        box(0,0,1440,900,paper)
        label('莱伊',32,45,35,plum,700);label('/   D  晴湾逐浪',139,47,25,ink,600)
        label('0'+(seg+1)+'     /     '+titles[seg],1407,47,25,grey,600,'right')
        const [top,span]=[[.079,.203],[.067,.231],[.022,.482],[.017,.335]][seg]
        for(const [i,m] of [old,model].entries()){
          const xx=32+696*i
          box(xx,97,5,22,i?plum:grey)
          label(i?'第八版':'第七版',xx+18,108,23,i?plum:grey,700)
          box(xx,141,680,646,'#f1edef')
          show(m.canvas,xx,141,680,646,top,span)
        }
        if(seg===3)report.events[f.state]=(report.events[f.state]||0)+1
        const hint=seg===3?({pet:'轻抚头部',hover:'悬停在头顶',idle:t>3.9?'移开指针，恢复追视':'靠近头部'})[f.state]:notes[seg]
        label(hint,32,841,23,ink,500)
        label('同一指针',1252,841,21,grey,500,'right')
        pointer(seg,t,x,y)
        box(32,891,1376,4,'#eadee2');box(32,891,1376*(j+1)/total,4,plum)
        await send('duet',report.frames)
      }
      report.frames++
    }
  }
  if(!report.events.pet||!report.events.hover||!report.events.idle||report.frames!==930)throw Error(JSON.stringify(report))
  for(const m of [old,model]){m.dispose();m.canvas.remove()}
  await window.study.complete(report)
}
async function main(){
  await fs.mkdir(work,{recursive:true})
  const pre=path.join(work,'preload.cjs')
  await fs.writeFile(pre,"const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('study',Object.fromEntries(['frame','complete','fail','settings'].map(id=>[id,(...a)=>ipcRenderer.invoke(id,...a)])))")
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:616,height:1120,frame:false,show:false,webPreferences:{preload:pre,nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',ev=>ev.preventDefault())
  win.webContents.on('console-message',d=>{if(d.level==='error') console.error(d.message)})
  ipcMain.handle('settings',async()=>({trace:JSON.parse(await fs.readFile(path.join(__dirname,'第七版姿态轨迹.json'),'utf8'))}))
  ipcMain.handle('frame',async(e,key,data)=>{
    if(!/^(duet|live)-\d+$/.test(key))throw Error('Unexpected name')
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





