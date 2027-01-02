// Use the desktop's actual WASM rig, projection, masks, mipmapping and WebGL draw order.
const path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process')
const root=path.resolve(__dirname,'..'),catalog=require('../shared/operators.json')
const {hands,checkHandFrames}=require('../Live2D/hand-opacity.cjs')
const group=['Lappland','Phantom','Exusiai','Logos','Thorns']
const args=process.argv.slice(2),op=args[0]
if(!group.includes(op))throw Error('Select '+group.join(' / '))
const profile=catalog[op],cache=path.join(root,'.tools',op.toLowerCase()+'-qa')
const output=path.join(root,'预览','五人Live2D',op)
const video=args.includes('--video')
const keys=Object.keys(profile.skins).filter(id=>args.length===(video?2:1)||args.includes(id))
if(!keys.length)throw Error('Missing poses')
if(!process.versions.electron){
 const exe=require('../runtime/engine.cjs')()
 spawn(exe,[__filename,...args],{cwd:root,windowsHide:true,stdio:'inherit'}).on('exit',c=>process.exitCode=c??1)
}else{
 const {app,protocol,BrowserWindow}=require('electron')
 for(const dir of [cache,output])fs.mkdirSync(dir,{recursive:true})
 app.setPath('userData',path.join(cache,'renderer-'+process.pid))
 app.commandLine.appendSwitch('force-device-scale-factor','1')
 protocol.registerSchemesAsPrivileged([{scheme:'testapp',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
 app.whenReady().then(async()=>{
  const mime={'.mjs':'text/javascript','.js':'text/javascript','.png':'image/png','.wasm':'application/wasm','.json':'application/json'}
  protocol.handle('testapp',async req=>{
   const file=new URL(req.url).pathname.slice(1)
   if(file==='runtime/test.html')return new Response('<body style="margin:0"></body>',{headers:{'Content-Type':'text/html'}})
   if(!/^(runtime\/(?:[\w-]+\.mjs|lib\/p2l(?:\.js|_runtime\.wasm))|Live2D\/\w+\/(?:parts\/[\w.-]+\.png|rig\.json|export\/\w+\.p2lrt))$/.test(file))return new Response('no',{status:404})
   return new Response(await fs.promises.readFile(path.join(root,file)),{headers:{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}})
  })
  const win=new BrowserWindow({show:false,width:1100,height:1150,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}})
  const wc=win.webContents
  wc.on('console-message',e=>{if(e.level==='error')console.error(e.message)})
  for(const id of keys){
   const model=op+id
   const {head}=profile.skins[id]
   const settings={id,model,head,driver:profile.driver,timing:require('../shared/ray.json').timing,handSpec:hands[model]}
   await win.loadURL('testapp://pet/runtime/test.html')
   const run=js=>wc.executeJavaScript(js)
   if(video){
    await run('('+prepare.toString()+')('+JSON.stringify(settings)+')')
    const ffmpeg=path.join(root,'runtime/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe')
    const encoder=spawn(ffmpeg,['-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','pipe:0',
      '-an','-c:v','libx264','-threads','3','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',
      path.join(output,id+'.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    const finished=new Promise((resolve,reject)=>{encoder.on('close',resolve);encoder.on('error',reject)})
    for(let n=0;n<192;n+=8){
     const frames=await run('Array.from({length:8},(_,k)=>window.videoFrame(k+'+n+'))')
     for(const url of frames)if(!encoder.stdin.write(Buffer.from(url.split(',')[1],'base64')))
       await new Promise(done=>encoder.stdin.once('drain',done))
    }
    encoder.stdin.end()
    if(await finished)throw Error('Video encode failed for '+model)
    console.log(model,'192 frames at 24 fps')
    continue
   }
   const metrics=await run('('+inspect.toString()+')('+JSON.stringify(settings)+')')
   checkHandFrames(model,metrics)
   for(const key of await run('Object.keys(shots)')){
    const url=await run('shots['+JSON.stringify(key)+']')
    const data=Buffer.from(url.split(',')[1],'base64')
    fs.writeFileSync(path.join(cache,id+'-'+key+'.png'),data)
    if(['neutral','nine','expressions','edges','motion','left','right','blink','pet','hover'].includes(key))
      fs.writeFileSync(path.join(output,id+'-'+key+'.png'),data)
   }
   fs.writeFileSync(path.join(cache,id+'-metrics.json'),JSON.stringify(metrics,null,2)+'\n')
   console.log(model,JSON.stringify(metrics))
   if(metrics.flips.length||metrics.errors||!metrics.hover||!metrics.pet||!metrics.release||metrics.chin>.04||metrics.lip>.06||metrics.anchor<22)process.exitCode=1
  }
  app.exit(process.exitCode||0)
 }).catch(e=>{console.error(e);app.exit(1)})
}
async function prepare({model,driver,timing,head}){
 const {puppet}=await import('./'+driver+'.mjs'),{Behavior}=await import('./motion.mjs')
 const canvas=document.body.appendChild(document.createElement('canvas')),p=await puppet(canvas,model)
 const {width:W,height:H,expressions}=p.rig,b=new Behavior({timing,head},()=>.43)
 const out=document.createElement('canvas'),g=out.getContext('2d',{alpha:false})
 out.width=576;out.height=720
 const scale=Math.min(568/W,712/H),w=Math.round(W*scale),h=Math.round(H*scale)
 canvas.style='width:'+w+'px;height:'+h+'px'
 g.imageSmoothingQuality='high'
 window.videoFrame=n=>{
  const t=n/24,stroke=t>=3&&t<5.15
  const x=t<2.25?.8*Math.sin(t*3.7):t<3?0:stroke?.031*Math.sin(13*t):.46
  const y=t<2.25?.5*Math.cos(t*3.2):t<5.15?.003:-.17
  const f=b.step(1/24,x,y)
  if(n===119&&f.state!=='pet')throw Error('Missing stroke')
  const amount=Math.max(0,Math.min(1,(t-5.45)/.48,(7.94-t)/.58))
  p.update({...f,previewExpression:{name:amount?expressions[4]:'',amount}},1/24)
  g.fillStyle='#242834';g.fillRect(0,0,576,720)
  g.drawImage(canvas,(576-w)/2,(720-h)/2,w,h)
  return out.toDataURL('image/jpeg',.96)
 }
}
async function inspect({id,model,head,driver,timing,handSpec}){
 const {puppet}=await import('./'+driver+'.mjs'),{Behavior}=await import('./motion.mjs')
 const canvas=document.body.appendChild(document.createElement('canvas')),p=await puppet(canvas,model)
 const {gl,rig,layers}=p,{width:W,height:H,face:F}=rig
 canvas.style='width:'+W+'px;height:'+H+'px'
 const shots=window.shots={},metrics={model,sha256:rig.sha256,meshes:p.info.nativeMeshes,panels:p.info.panels,errors:0,frames:0,flips:[],chin:0,lip:0,anchor:255,faceAlpha:255,travel:[],skipped:rig.contact.hiddenEye??null}
 if(handSpec)metrics.handProbes={layer:handSpec.layer,track:handSpec.track}
 function surface(w,h,bg){
  const c=document.createElement('canvas');c.width=w;c.height=h
  const g=c.getContext('2d');g.imageSmoothingQuality='high'
  if(bg){g.fillStyle=bg;g.fillRect(0,0,w,h)}
  return g
 }
 const bg='#232534',b=new Behavior({timing,head},()=>.491)
 const f0=b.step(1/60,0,0,true)
 const save=k=>shots[k]=canvas.toDataURL()
 const snap=(x,y,name='',amount=1)=>{
  const f={...f0,turn:{...f0.turn},time:0,yaw:x,roll:.45*x,follow:true,gazeX:x,gazeY:y,breath:0,eyeL:1,eyeR:1,previewExpression:{name,amount:name?amount:0}}
  Object.assign(f.turn,{neck:x,thorax:x,pelvis:x,leeward:x,pleat:x,lookUp:y,lift:y,support:y})
  return f
 }
 function render(f,dt=.4,verify=true){
  const view=p.update(f,dt)
  metrics.frames++
  if(handSpec){
   // A bright index finger borders both the fringe and a real opening.
   // Follow the hand through the turn, including the small-window renders.
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
   const hand=metrics[w===W&&h===H?'finger':'smallFinger']??={frames:0,lowest:255,gap:0}
   const pixel=new Uint8Array(4)
   const opacity=(u,v)=>{
    const [x,y]=view.project(handSpec.layer,u+.5-rig.origin[0],v+.5-rig.origin[1])
    if(!(x>=0&&x<W&&y>=0&&y<H))throw Error(model+' hand outside canvas at '+[u,v])
    gl.readPixels(Math.floor(x*w/W),h-1-Math.floor(y*h/H),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    return pixel[3]
   }
   hand.frames++
   for(const point of handSpec.track.solid){
    const alpha=opacity(...point)
    if(!hand.lowestAt||alpha<hand.lowest){
     hand.lowest=alpha;hand.lowestAt=[metrics.frames,...point]
    }
   }
   for(const point of handSpec.track.clear){
    const alpha=opacity(...point)
    if(!hand.gapAt||alpha>hand.gap){
     hand.gap=alpha;hand.gapAt=[metrics.frames,...point]
    }
   }
  }
  if(gl.getError()!==gl.NO_ERROR)metrics.errors++
  if(!verify)return view
  const {project,roll}=view,chin=project('head',F.cx,F.chin),eye=project('head',F.cx,F.cy),lip=project('mouth',...F.mouth)
  const length=([x,y])=>(chin[1]-y)*Math.cos(roll)-(chin[0]-x)*Math.sin(roll)
  metrics.chin=Math.max(metrics.chin,Math.abs(length(eye)/(F.chin-F.cy)-1))
  metrics.lip=Math.max(metrics.lip,Math.abs(length(lip)/(F.chin-F.mouth[1])-1))
  for(const {surface:s,base:d,indices:I,id} of layers)for(let j=0;j<I.length;j+=3){
   const a=2*I[j],u=2*I[j+1],v=2*I[j+2]
   const area=z=>(z[u]-z[a])*(z[v+1]-z[a+1])-(z[v]-z[a])*(z[u+1]-z[a+1])
   if(!(area(s)/area(d)>0)&&!metrics.flips.includes(id))metrics.flips.push(id)
  }
  const r=Math.floor(F.r*.38),n=2*r+1,alpha=new Uint8Array(n*n*4)
  gl.readPixels(Math.floor(eye[0])-r,H-Math.floor(eye[1])-r,n,n,gl.RGBA,gl.UNSIGNED_BYTE,alpha)
  for(let i=3;i<alpha.length;i+=4)metrics.faceAlpha=Math.min(metrics.faceAlpha,alpha[i])
  return view
 }
 const grid=surface(966,942,bg),expressions=surface(1536,254,bg),edges=surface(1400,830,bg),motion=surface(1920,640,bg)
 const crop=(g,x,y,w,h,span=F.r*3.5)=>{
  if(rig.id==='PhantomE1'&&g===expressions){
   const [a,b]=rig.contact.partner.eye
   const u=a-rig.origin[0],v=b-rig.origin[1],size=Math.max(Math.abs(F.cx-u),Math.abs(F.cy-v))+140
   g.drawImage(canvas,(F.cx+u-size)/2,(F.cy+v-size)/2,size,size,x,y,w,h);return
  }
  g.drawImage(canvas,F.cx-span/2,F.cy-span*.52,span,span,x,y,w,h)
 }
 const track=[-1,0,1].map(gazeX=>{
  const v=render({...snap(0,0),gazeX})
  return v.sockets.map(([x,y],i)=>{
   const [,,,,rx,ry,,,slope]=F.eyes[i],w=Math.ceil(rx*2.2)*2,h=Math.ceil(ry*2)*2
   const u=Math.floor(x)-w/2,t=Math.floor(y)-h/2,pixels=new Uint8Array(w*h*4)
   gl.readPixels(u,H-t-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
   return {pixels,w,h,rx,ry,slope,x:x-u,y:y-t}
  })
 })
 metrics.travel=track.map(pair=>pair.map(({pixels,w,h,x,y,rx,ry,slope},i)=>{
  if(i===metrics.skipped)return null
  let sum=0,offset=0
  for(let k=0;k<w*h;k++){
   const dx=k%w+.5-x,dy=h-(k/w|0)-.5-y
   if(Math.abs(dx)>2*rx||Math.abs(dy-slope*dx)>ry)continue
   const light=z=>z[4*k]+z[4*k+1]+z[4*k+2]
   const change=Math.max(...track.map(q=>light(q[i].pixels)))-light(pixels)
   if(change>=12){sum+=change;offset+=change*dx}
  }
  return +(offset/(sum||1)).toFixed(3)
 }))
 for(const y of [1,0,-1])for(const x of [-1,0,1]){
  render(snap(x,y))
  if(y===0)save(x===0?'neutral':x===1?'right':'left')
  crop(grid,322*(x+1),314*(1-y),320,312,4*F.r)
 }
 shots.nine=grid.canvas.toDataURL()
 for(const x of [-.5,.5])for(const y of [-1,0,1])render(snap(x,y))
 for(const [i,name] of rig.expressions.entries()){
  for(const a of [.45,1,.6,0]){
   render(snap(0,0,name,a))
   if(a===1){save(name);crop(expressions,i*256,0,254,254)}
  }
 }
 shots.expressions=expressions.canvas.toDataURL()
 render({...snap(0,0),eyeL:0,eyeR:0});save('blink')
 for(let i=0;i<4;i++){
  edges.fillStyle=[bg,'#f5f2eb','#147ea4','#525b67'][i];edges.fillRect(i*350,0,350,830)
  if(i===3)for(let y=0;y<830;y+=16)for(let x=0;x<350;x+=16)if((x+y)%32===0){
   edges.fillStyle='#808991';edges.fillRect(1050+x,y,16,16)
  }
  const width=Math.min(346,Math.round(464*W/H)),height=width*H/W
  render(snap([0,0,-1,1][i],0))
  edges.drawImage(canvas,i*350+(350-width)/2,475-height,width,height)
  canvas.style='width:'+Math.round(316*W/H)+'px;height:316px'
  render(snap([0,0,-1,1][i],0),.4,false)
  edges.drawImage(canvas,i*350+(350-canvas.width)/2,490)
  canvas.style='width:'+W+'px;height:'+H+'px'
 }
 shots.edges=edges.canvas.toDataURL()
 const behavior=new Behavior({timing,head},()=>.455)
 let t=0
 for(let k=0;k<155;k++){
  const x=k<12?1:k<24?-1:k<36?1:k<55?.26:k<83?0:k<136?.032*Math.sin(k*.46):.6
  const y=k<12?.67:k<24?-.6:k<36?.33:k<55?.18:k<136?.003:-.41
  const f=behavior.step(1/30,x,y,k>=146)
  const sample=[10,13,17,23,26,30,35,53,80,134,141,152].includes(k)
  render({...f,grabbed:k>=146},1/30,sample)
  if(sample)crop(motion,t%6*320,Math.floor(t++/6)*320,318,318,4.8*F.r)
  if(k===80||k===134){
   const key=k===80?'hover':'pet'
   metrics[key]=f.state===key;save(key)
  }
  if(k===141)metrics.release=f.state==='idle'
  if(k>=56&&k<136){
   const a=new Uint8Array(4)
   gl.readPixels(Math.floor(head.x*W+x*H),H-1-Math.floor((head.y-y)*H),1,1,gl.RGBA,gl.UNSIGNED_BYTE,a)
   metrics.anchor=Math.min(metrics.anchor,a[3])
  }
 }
 shots.motion=motion.canvas.toDataURL()
 p.dispose()
 return metrics
}
