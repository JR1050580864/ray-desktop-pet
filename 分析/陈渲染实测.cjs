// Controlled WebGL render checks, using the actual local .p2lrt and panels.
const path=require('node:path'),fs=require('node:fs'),root=path.join(__dirname,'..')
const work=path.join(root,'.tools','chen-qa')
if(!process.versions.electron){
 const exe=require('../runtime/engine.cjs')()
 require('node:child_process').spawn(exe,[__filename],{windowsHide:true,stdio:'inherit',cwd:root}).on('exit',n=>{process.exitCode=n??1})
}else{
 const {app,protocol,BrowserWindow}=require('electron')
 fs.mkdirSync(work,{recursive:true});app.setPath('userData',path.join(work,'session'))
 app.commandLine.appendSwitch('force-device-scale-factor','1')
 protocol.registerSchemesAsPrivileged([{scheme:'check',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
 app.whenReady().then(async()=>{
  const mime={'.mjs':'text/javascript','.js':'text/javascript','.png':'image/png','.json':'application/json','.wasm':'application/wasm'}
  protocol.handle('check',async req=>{
   const name=new URL(req.url).pathname.slice(1)
   if(name==='runtime/approved.png'){
    const approved=path.join(root,'赤刃明霄陈设定',require('../赤刃明霄陈设定/正式设定.json').front)
    return new Response(await fs.promises.readFile(approved),{headers:{'Content-Type':'image/png'}})
   }
   if(name==='runtime/test.html')return new Response('<body></body>',{headers:{'Content-Type':'text/html'}})
   if(!/^(runtime\/(?:[\w-]+\.mjs|lib\/p2l(?:\.js|_runtime\.wasm))|Live2D\/Chen\/(?:parts\/[\w.-]+\.png|rig\.json|export\/Chen\.p2lrt))$/.test(name))
    return new Response('missing',{status:404})
   return new Response(await fs.promises.readFile(path.join(root,name)),{headers:{'Content-Type':mime[path.extname(name)]||'application/octet-stream'}})
  })
  const win=new BrowserWindow({show:false,width:500,height:550,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}})
  const wc=win.webContents
  wc.on('console-message',e=>{if(e.level==='error')console.error(e.message)})
  await win.loadURL('check://pet/runtime/test.html')
  const run=js=>wc.executeJavaScript(js)
  const report=await run('('+evaluate.toString()+')('+JSON.stringify(require('../shared/ray.json').timing)+')')
  const {minimumByLayer,...summary}=report
  console.log(JSON.stringify(summary))
  for(const name of await run('Object.keys(shots)')){
   const url=await run('shots['+JSON.stringify(name)+']')
   const out=name.startsWith('陈')?path.join(root,'预览','赤刃明霄陈-'+name.slice(1)+'.png'):path.join(work,name+'.png')
   fs.writeFileSync(out,Buffer.from(url.split(',')[1],'base64'))
  }
  fs.writeFileSync(path.join(root,'分析','陈渲染实测.json'),JSON.stringify(report,null,2)+'\n')
  if(report.minContactAlpha<235||report.minIrisTravelPx<3||report.flips.length||report.glError||report.nativeGlError||report.maxEyeChinError>.04||report.maxLipChinError>.06)throw Error('Inspect geometry report')
  app.exit(0)
 }).catch(e=>{console.error(e);app.exit(1)})
}
async function evaluate(timing){
 const {puppet}=await import('./chen.mjs'),{Behavior}=await import('./motion.mjs')
 const canvas=document.body.appendChild(document.createElement('canvas'))
 canvas.style='width:1024px;height:1536px'
 const model=await puppet(canvas),{gl}=model
 const f0=new Behavior({timing,head:{radius:.06}},()=>.5).step(1/60,0,0,true)
 function pose(x,y,time){
  const f={...f0,turn:{...f0.turn},time,yaw:x,roll:.45*x,gazeX:x,gazeY:y,breath:0,eyeL:1,eyeR:1}
  Object.assign(f.turn,{neck:x,thorax:x,pelvis:x,leeward:x,pleat:x,lookUp:y,lift:y,support:y})
  return f
 }
 const shots=window.shots={}
 function sheet(w,h,fill='#202940'){
  const c=document.createElement('canvas');c.width=w;c.height=h
  const pen=c.getContext('2d');pen.fillStyle=fill;pen.fillRect(0,0,w,h);pen.imageSmoothingQuality='high'
  return pen
 }
 const grid=sheet(1356,1428,'#edeef4')
 const report={...model.info,poses:0,maxEyeChinError:0,maxLipChinError:0,flips:[],minAreaRatio:1,minimumByLayer:{}}
 function audit(v){
  const P=v.project,axis=([x,y])=>y*Math.cos(v.roll)-x*Math.sin(v.roll)
  const eye=(axis(v.sockets[0])+axis(v.sockets[1]))*.5
  const chin=axis(P('head',517,278)),lip=axis(P('mouth',517.7,255.7))
  report.maxEyeChinError=Math.max(report.maxEyeChinError,Math.abs((chin-eye)/62.95-1))
  report.maxLipChinError=Math.max(report.maxLipChinError,Math.abs((chin-lip)/22.3-1))
  for(const l of model.layers){
   const {base:b,surface:s,indices:I}=l
   for(let j=0;j<I.length;j+=3){
    const a=2*I[j],u=2*I[j+1],v=2*I[j+2]
    const area=d=>(d[u]-d[a])*(d[v+1]-d[a+1])-(d[v]-d[a])*(d[u+1]-d[a+1])
    const ratio=area(s)/area(b)
    if(!(ratio>0)&&!report.flips.includes(l.id))report.flips.push(l.id)
    if(ratio<(report.minimumByLayer[l.id]?.ratio??Infinity))report.minimumByLayer[l.id]={ratio,x:b[a],y:b[a+1]}
    report.minAreaRatio=Math.min(report.minAreaRatio,ratio)
   }
  }
 }
 // Check the final framebuffer as well as projected points. The pale rim
 // and hair/cuff cut can be transparent even when vertices meet exactly.
 const patch=new Uint8Array(360*261*4)
 const offset=(x,y)=>4*((450-y)*360+(x-285))
 report.minContactAlpha=255
 report.irisCentroids=[]
 function inspect(v,x,y){
  gl.readPixels(285,canvas.height-451,360,261,gl.RGBA,gl.UNSIGNED_BYTE,patch)
  for(const [id,u,w] of [['armL',394,360],['armL',392,380],['armL',390,402],['armL',389,420],['stream',321,427],['fringe',439,141]]){
   const [cx,cy]=v.project(id,u,w)
   const a=patch[offset(Math.floor(cx),Math.floor(cy))+3]
   if(a<report.minContactAlpha){report.minContactAlpha=a;report.lowestContact=[id,u,w,x,y,cx,cy]}
  }
  if(y!==0||![0,1,-1].includes(x))return
  // Centroid of visible red pigment, relative to each projected socket.
  report.irisCentroids.push(v.sockets.map(([cx,cy])=>{
   let sum=0,weight=0
   for(let j=Math.round(cy)-4;j<=Math.round(cy)+4;j++)
    for(let i=Math.round(cx)-15;i<=Math.round(cx)+15;i++){
     const k=offset(i,j),chroma=Math.max(0,patch[k]-Math.max(patch[k+1],patch[k+2])-40)
     weight+=chroma;sum+=(i+.5-cx)*chroma
    }
   if(weight<50)throw Error('No iris coverage')
   return +(sum/weight).toFixed(3)
  }))
 }
 for(let j=0;j<9;j++)for(let i=0;i<9;i++){
  const x=(i-4)/4,y=(4-j)/4
  const v=model.update(pose(x,y,0),.26)
  audit(v);inspect(v,x,y);report.poses++
  if(i%4||j%4)continue
  const n=j*.75+i/4
  shots['dir'+n]=canvas.toDataURL()
  const a=12+448*(i/4),b=12+472*(j/4)
  grid.fillStyle='#ccd1df';grid.fillRect(a,b,436,460)
  grid.drawImage(canvas,335,0,364,384,a,b,436,460)
 }
 const [left,front,right]=report.irisCentroids
 report.minIrisTravelPx=+Math.min(...[0,1].flatMap(i=>[front[i]-left[i],right[i]-front[i]])).toFixed(3)
 shots['陈九向验收']=grid.canvas.toDataURL()
 const src=new Image()
 src.src='./approved.png'
 await src.decode()
 const comp=sheet(1672,1644,'#f4f4fe')
 const ink='#1e243d'
 comp.fillStyle=ink;comp.fillRect(0,0,1672,88)
 comp.fillStyle='#fbfbff';comp.font='600 32px "Microsoft YaHei"'
 comp.fillText('赤刃明霄陈  /  战装定稿',58,56)
 comp.fillText('Live2D  /  正面静止帧',894,56)
 const shot=pose(0,0,0)
 model.update(shot,.26)
 for(let i=0;i<2;i++){
  comp.drawImage(i?canvas:src,36,0,836,1536,836*i,99,836,1536)
 }
 comp.fillStyle='#c8cbdc';comp.fillRect(835,88,1,1556)
 shots['陈定稿与模型']=comp.canvas.toDataURL()
 const f=pose(0,0,0),small=sheet(1466,880,'#192640')
 small.fillStyle='#f5f4fa'
 small.font='600 33px "Microsoft YaHei"'
 small.fillText('战装  /  缩放与透明边',343,88)
 small.font='21px "Microsoft YaHei"'
 small.fillStyle='#c4cbda'
 small.fillText('全身高度 220、650 px     右侧为 1200 px 局部',343,138)
 let px=0
 for(const h of [220,650,1200]){
  canvas.style.height=h+'px';canvas.style.width=Math.round(h*2/3)+'px'
  model.update(f,.26)
  for(let i=0;i<2;i++){
   const w=canvas.width
   small.fillStyle=i?'#f5f4f2':'#182138'
   if(h===1200){
    small.fillRect(px,0,300,890);small.drawImage(canvas,241,520,300,680,px,95,300,680);px+=300
   }else{
    small.fillRect(px,h===650?230:0,w,h);small.drawImage(canvas,px,h===650?230:0)
    px+=w
   }
  }
  if(h===220)px=0
 }
 shots['陈缩放与透明边']=small.canvas.toDataURL()
 canvas.style='width:683px;height:1024px'
 const b=new Behavior({timing,head:{radius:.06}},()=>.37)
 const states=new Set()
 for(let i=0;i<336;i++){
  const input=i<36?[-.92,.87]:i<68?[.96,-.8]:i<92?[-.92,-.6]:i<144?[0,0]:i<270?[.047*Math.sin(i*.23),.014]:[.86,.6]
  const f=b.step(1/60,...input,i>299)
  f.grabbed=i>299
  states.add(f.state)
  const v=model.update(f,1/60)
  audit(v)
  if([42,81,142,255,330].includes(i))shots['sample'+i]=canvas.toDataURL()
 }
 report.states=[...states]
 report.dynamicFrames=336
 report.glError=gl.getError()
 // Play independent P2L raw commands as a second review, without desktop warps.
 const {P2LPlayer}=await import('./lib/p2l.js')
 const data=async u=>(await fetch(u)).arrayBuffer()
 const {instance}=await WebAssembly.instantiate(await data('./lib/p2l_runtime.wasm'),{})
 const raw=document.body.appendChild(document.createElement('canvas'))
 raw.style='width:1024px;height:1536px'
 const player=await P2LPlayer.fromBytes(raw,instance.exports,new Uint8Array(await data('../Live2D/Chen/export/Chen.p2lrt')))
 player.behaviors(0)
 const montage=sheet(1140,924,'#c3cbe0')
 for(let k=0;k<9;k++){
  const yaw=k%3-1,pitch=1-Math.floor(k/3)
  for(const [n,v]of Object.entries({AngleX:yaw*12,AngleY:pitch*8,EyeBallX:yaw*.5,EyeBallY:pitch*.4}))player.setParameter('Param'+n,v)
  for(let j=0;j<65;j++)player.update(1/60)
  player.draw()
  montage.drawImage(raw,328,23,380,308,k%3*380,Math.floor(k/3)*308,380,308)
  if(k===4)shots['raw']=raw.toDataURL()
 }
 shots['native']=montage.canvas.toDataURL()
 report.nativeGlError=player.gl.getError()
 player.dispose()
 model.dispose()
 return report
}
