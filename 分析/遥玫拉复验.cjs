// Headless model checks on the same P2L WASM, poses and shader as the pet.
const path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process')
const op=process.argv[2]
if(!['Yao','Meila'].includes(op))throw Error('Expected Yao or Meila')
const profile=require('../shared/operators.json')[op],who=profile.name
const root=path.resolve(__dirname,'..'),cache=path.join(root,'.tools',profile.driver+'-qa')
const all=['A1','A2','B1']
const argv=process.argv.slice(3),ids=all.filter(v=>argv.includes(v)),movie=argv.includes('--movie')
if(argv.some(v=>!all.includes(v)&&v!=='--movie'))throw Error('Expected A1, A2, B1 or --movie')
if(!ids.length)ids.push(...all)
if(!process.versions.electron){
 const exe=require('../runtime/engine.cjs')()
 spawn(exe,[__filename,op,...argv],{windowsHide:true,stdio:'inherit',cwd:root}).on('exit',code=>process.exitCode=code??1)
}else{
 const {app,protocol,BrowserWindow}=require('electron')
 fs.mkdirSync(cache,{recursive:true})
 app.setPath('userData',path.join(cache,'session'))
 app.commandLine.appendSwitch('force-device-scale-factor','1')
 protocol.registerSchemesAsPrivileged([{scheme:'testapp',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
 app.whenReady().then(async()=>{
   const mime={'.mjs':'text/javascript','.js':'text/javascript','.png':'image/png','.wasm':'application/wasm','.json':'application/json'}
   protocol.handle('testapp',async req=>{
     const file=new URL(req.url).pathname.slice(1)
     if(file==='runtime/test.html')return new Response('<body style="margin:0"></body>',{headers:{'Content-Type':'text/html'}})
     if(!/^(runtime\/(?:[\w-]+\.mjs|lib\/p2l(?:\.js|_runtime\.wasm))|Live2D\/(?:Yao|Meila)(?:A1|A2|B1)\/(?:parts\/[\w.-]+\.png|rig\.json|export\/(?:Yao|Meila)(?:A1|A2|B1)\.p2lrt))$/.test(file))return new Response('no',{status:404})
     return new Response(await fs.promises.readFile(path.join(root,file)),{headers:{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}})
   })
   const win=new BrowserWindow({show:false,width:980,height:850,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}})
   const wc=win.webContents
   wc.on('console-message',e=>{if(e.level==='error')console.error(e.message)})
   await win.loadURL('testapp://pet/runtime/test.html')
   const run=js=>wc.executeJavaScript(js)
   const settings={ids,timing:require('../shared/ray.json').timing,operator:profile,op,who}
   const report=await run('('+inspect.toString()+')('+JSON.stringify(settings)+')')
   const complete=ids.length===3
   for(const key of await run('Object.keys(shots)')){
     const url=await run('shots['+JSON.stringify(key)+']')
     const out=complete&&(key.startsWith(who)||key.endsWith('-nine'))?path.join(root,who+'设定'):cache
     fs.writeFileSync(path.join(out,(key.endsWith('-nine')?who+'-'+key.split("-")[0]+'-九向':key)+'.png'),Buffer.from(url.split(',')[1],'base64'))
   }
   fs.writeFileSync(path.join(cache,who+'渲染实测.json'),JSON.stringify(report,null,2)+'\n')
   console.log(JSON.stringify(report))
   if(Object.values(report).some(s=>s.errors||s.flips.length||s.eyeChin>.04||s.lipChin>.06||
      s.coverage.frames<394||s.coverage.minAlpha<240||
      s.nearEyes&&(s.nearEyes.maxBlinkError>.00001||s.nearEyes.touchFrames||!s.nearEyes.closedFrames)||
      s.strokeMinAlpha<22||!s.hover||!s.pet||!s.release||s.eyeTravel[0].some((x,i)=>s.eyeTravel[2][i]<=x)))
     throw Error('Inspect rig metrics')
   if(movie&&complete){
    const ff=path.join(root,'runtime','node_modules','@ffmpeg-installer','win32-x64','ffmpeg.exe')
    const video=spawn(ff,['-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','24','-i','pipe:0','-an','-c:v','libx264','-crf','16','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',path.join(root,who+'设定',who+'-三款动作与待机表情.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    const finished=new Promise((ok,bad)=>{video.on('close',ok);video.on('error',bad)})
    for(let n=0;n<744;n++){
     const buf=Buffer.from((await run('animate('+n+')')).split(',')[1],'base64')
     if(!video.stdin.write(buf))await new Promise(done=>video.stdin.once('drain',done))
    }
    video.stdin.end()
    if(await finished)throw Error('video')
   }
   app.exit(0)
 }).catch(e=>{console.error(e);app.exit(1)})
}

async function inspect({ids,timing,operator,op,who}){
 const {puppet}=await import('./'+operator.driver+'.mjs'),{Behavior}=await import('./motion.mjs')
 const {idleFaces}=await import('./amiya-idle.mjs')
 const shots=window.shots={},report={},actors=[]
 const sheet=(w,h,color)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.fillStyle=color;ctx.fillRect(0,0,w,h);return ctx}
 const bg='#faf8f3',dark='#272832',accent='#235779',ink='#202e43'
 const title=(ctx,label,x,y,size,color=ink)=>{ctx.fillStyle=color;ctx.font='600 '+size+'px "Microsoft YaHei UI",sans-serif';ctx.fillText(label,x,y)}
 const photos=sheet(2032,820,bg),faceSheet=sheet(1812,899,bg)

 const names=Object.entries(operator.skins).map(([id,s])=>id+'   '+s.name)
 const middle=(g,label,x,y,size,color=ink)=>{
   g.save();g.textAlign='center';title(g,label,x,y,size,color);g.restore()
 }
 title(photos,who+'   /   '+op.toUpperCase(),35,52,29)
 title(photos,'Live2D    ·    三款服设',1790,51,21,accent)
 title(faceSheet,who+'   /   表情与互动',28,46,27)
 title(faceSheet,'每款六种表情与摸头反应',1518,46,20,accent)
 function portrait(g,actor,x,y,w,h,mag=3.08){
   const {canvas,F,ratio}=actor
   const rw=F.r*mag,rh=rw*h/w
   g.drawImage(canvas,(F.cx-rw/2)*ratio,(F.cy-rh*.52)*ratio,rw*ratio,rh*ratio,x,y,w,h)
 }
 function fit(g,canvas,x,y,w,h){
   const k=Math.min(w/canvas.width,h/canvas.height)
   g.drawImage(canvas,x+(w-k*canvas.width)/2,y+h-canvas.height*k,canvas.width*k,canvas.height*k)
 }
 for(const id of ids){
   const index=['A1','A2','B1'].indexOf(id)
   const canvas=document.body.appendChild(document.createElement('canvas'))
   const model=await puppet(canvas,op+id),{gl,rig,layers}=model
   const W=rig.width,H=rig.height,F=rig.face,head=operator.skins[id].head||operator.head
   canvas.style='width:'+W+'px;height:'+H+'px'
   const actor={canvas,model,F,index,ratio:1,b:new Behavior({timing,head},()=>.48)}
   actors.push(actor)
   const {expression,...stats}=model.info
   const data=report[id]={...stats,flips:[],minArea:1,eyeChin:0,lipChin:0,errors:0,eyeTravel:[],anchors:[],hover:false,pet:false,release:false}
   const f0=new Behavior({timing,head},()=>.49).step(1/60,0,0,true)
   function pose(x,y,name=''){
     const f={...f0,turn:{...f0.turn},time:0,follow:x!==0||y!==0,yaw:x,roll:.45*x,gazeX:x,gazeY:y,breath:0,eyeL:1,eyeR:1,previewExpression:{name,amount:name?1:0}}
     Object.assign(f.turn,{neck:x,thorax:x,pelvis:x,leeward:x,pleat:x,lookUp:y,lift:y,support:y})
     if(name==='pet')Object.assign(f,{eyeL:0,eyeR:0,smile:1,blush:1,pet:1,roll:.72})
     return f
   }
   function draw(f,dt=.4){
     const view=model.update(f,dt)
     actor.ratio=canvas.width/W
     if(gl.getError()!==gl.NO_ERROR)data.errors++
     return view
   }
   const coverage=data.coverage={frames:0,minAlpha:255}
   const patch=new Uint8Array(4*W*H)
   function verify(view){
     const {project,roll}=view
     const chin=project('head',F.cx,F.chin),lip=project('mouth',...F.mouth),eye=project('head',F.cx,F.cy)
     // Read the final composited alpha, after eye masks, fringes and
     // motion. The location moves with the actual face in the viewport.
     const scale=canvas.height/H,r=Math.floor(F.r*.59*scale)
     const x=Math.round(eye[0]*canvas.width/W),y=Math.round(eye[1]*scale),n=r*2+1
     gl.readPixels(x-r,canvas.height-1-y-r,n,n,gl.RGBA,gl.UNSIGNED_BYTE,patch)
     coverage.frames++
     for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
       if(i*i+j*j>r*r)continue
       const alpha=patch[4*((j+r)*n+i+r)+3]
       if(alpha<coverage.minAlpha){
         coverage.minAlpha=alpha
         coverage.where=[coverage.frames,canvas.height,x+i,y-j]
       }
     }
     const length=([x,y])=>(chin[1]-y)*Math.cos(roll)-(chin[0]-x)*Math.sin(roll)
     data.eyeChin=Math.max(data.eyeChin,Math.abs(length(eye)/(F.chin-F.cy)-1))
     data.lipChin=Math.max(data.lipChin,Math.abs(length(lip)/(F.chin-F.mouth[1])-1))
     for(const {surface:s,base:b,indices:I,id} of layers){
       for(let j=0;j<I.length;j+=3){
         const a=2*I[j],u=2*I[j+1],v=2*I[j+2]
         const area=d=>(d[u]-d[a])*(d[v+1]-d[a+1])-(d[v]-d[a])*(d[u+1]-d[a+1])
         const k=area(s)/area(b)
         if(!(k>0)&&!data.flips.includes(id))data.flips.push(id)
         data.minArea=Math.min(data.minArea,k)
       }
     }
   }
   // Hold the face still during the three eye frames. A signed pixel
   // difference against the lightest sample isolates the visible iris from
   // the dark upper lash. The measured positions are in model pixels.
   function track(){
     const snapshots=[-1,0,1].map(gazeX=>{
       const view=draw({...pose(0,0),follow:true,gazeX})
       return view.sockets.map(([x,y],i)=>{
         const [,,,,rx,ry,,,slope]=F.eyes[i]
         const w=2*Math.ceil(rx*2.2),h=2*Math.ceil(ry*2)
         const u=Math.floor(x)-w/2,v=Math.floor(y)-h/2
         const pixels=new Uint8Array(w*h*4)
         gl.readPixels(u,H-v-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
         if(gl.getError()!==gl.NO_ERROR)data.errors++
         return {pixels,w,h,rx,ry,slope,x:x-u,y:y-v}
       })
     })
     return snapshots.map(eyes=>eyes.map(({pixels,w,h,x,y,rx,ry,slope},i)=>{
       let sum=0,offset=0
       for(let k=0;k<w*h;k++){
         const dx=k%w+.5-x,dy=h-(k/w|0)-.5-y
         if(Math.abs(dx)>2*rx||Math.abs(dy-slope*dx)>ry)continue
         const intensity=p=>p[4*k]+p[4*k+1]+p[4*k+2]
         const change=Math.max(...snapshots.map(q=>intensity(q[i].pixels)))-intensity(pixels)
         if(change<12)continue
         sum+=change;offset+=change*dx
       }
       return +(offset/(sum||1)).toFixed(3)
     }))
   }
   data.eyeTravel=track()
   const grid=sheet(1008,972,dark)
   for(let j=0;j<3;j++)for(let i=0;i<3;i++){
     const v=draw(pose(i-1,1-j))
     verify(v)
     if(j===1&&i!==1)shots[id+(i?'-right':'-left')]=canvas.toDataURL()
     portrait(grid,actor,336*i+2,324*j+2,332,320,3.98)
   }
   shots[id+'-nine']=grid.canvas.toDataURL()
   for(const x of [-.5,.5])for(const y of [-1,-.5,0,.5,1])verify(draw(pose(x,y)))
   for(const [i,name] of ['',...rig.expressions,'pet'].entries()){
     middle(faceSheet,(['原姿',...rig.labels,'轻抚'])[i],188+i*215,97+index*268,20,accent)
     verify(draw(pose(0,0,name)))
     if(name)shots[id+'-'+name]=canvas.toDataURL()
     portrait(faceSheet,actor,83+i*215,112+index*268,211,215,3.32)
     if(i===0){
       shots[id+'-front']=canvas.toDataURL()
       const x=24+index*664,width=656
       fit(photos,canvas,x,74,width,670)
       middle(photos,names[index],x+width*.5,779,23)
       title(faceSheet,id,23,228+index*268,22)
     }
   }
   // Switch directions at full speed and settle. Measure surfaces, not just inputs.
   for(let i=0;i<90;i++){
     const f=actor.b.step(1/30,i<20?-.72:i<44?.72:0,i<20?.45:i<44?-.4:0)
     const v=draw(f,1/30)
     verify(v)
     if([7,26,54,89].includes(i))data.anchors.push(v.center)
     if([19,22,25,28,32,42].includes(i))shots[id+'-turn-'+i]=canvas.toDataURL()
   }
   // Replay the reversal at each input rate, including the high-velocity
   // in-between frames, and inspect the triangles actually sent to GL.
   data.reversals={}
   const strip=sheet(1240,4*234,dark)
   for(const [row,hz] of [24,30,60,120].entries()){
     const behavior=new Behavior({timing,head},()=>.49),dt=1/hz
     const points=[.28,.35,.42,.5,.67,.94].map(t=>Math.round(t*hz))
     let maxStep=0,prior
     for(let k=0;k<hz;k++){
       const t=k/hz,sign=t<.30?-1:t<.64?1:-1
       const f=behavior.step(dt,sign*.83,sign*.54)
       const v=draw({...f,previewExpression:{name:'',amount:0}},dt)
       verify(v)
       if(prior)maxStep=Math.max(maxStep,Math.hypot(v.center[0]-prior[0],v.center[1]-prior[1]))
       prior=v.center
       const column=points.indexOf(k)
       if(column!==-1)portrait(strip,actor,8+column*205,32+row*234,202,199,4.41)
     }
     title(strip,hz+' Hz',10,23+row*234,17,bg)
     data.reversals[hz]={frames:hz,maxStep}
   }
   shots[id+'-turns']=strip.canvas.toDataURL()
   // Real pointer traces exercise entry, hover, pet, blink and release.
   const touch=new Behavior({timing,head},()=>.49)
   data.strokeMinAlpha=255
   for(let i=0;i<129;i++){
     const x=i<12||i>=102?.42:i<38?0:Math.min(.039,head.radius*.76)*Math.sin(i*.37)
     const f=touch.step(1/30,x,.012)
     data.hover||=f.state==='hover'&&f.hover>.6
     data.pet||=f.state==='pet'&&f.pet>.8&&f.eyeL<.25&&f.eyeR<.25
     data.release||=i>110&&f.state==='idle'&&f.pet<.1
     if(i%3===2){
       const view=draw({...f,previewExpression:{name:'',amount:0}},.1)
       verify(view)
       if(i>=12&&i<102){
         const rgba=new Uint8Array(4)
         gl.readPixels(Math.floor(head.x*W+x*H),H-1-Math.floor((head.y-.012)*H),1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
         data.strokeMinAlpha=Math.min(data.strokeMinAlpha,rgba[3])
       }
       if([35,98,128].includes(i))shots[id+'-'+f.state]=canvas.toDataURL()
     }
   }
   // Render at both physical framebuffer sizes, not only scaled full-size captures.
   for(const height of [220,650]){
     const width=Math.round(W*height/H)
     canvas.style='width:'+width+'px;height:'+height+'px'
     const windows=sheet(width*3,height*2,dark)
     windows.fillStyle=bg;windows.fillRect(0,height,width*3,height)
     for(const [i,x] of [-1,0,1].entries()){
       const view=draw(pose(x,0))
       verify(view)
       if(canvas.width!==width||canvas.height!==height)throw Error('Window scale '+id)
       windows.drawImage(canvas,i*width,0)
       windows.drawImage(canvas,i*width,height)
     }
     shots[id+'-window-'+height]=windows.canvas.toDataURL()
   }
   canvas.style='width:'+W+'px;height:'+H+'px'
   draw(pose(0,0))
   if(rig.id==='YaoA2'){
     // Use actual eye coordinates and seeded glances, including a natural blink.
     // Check the opening after the P2L round trip, before the shader mixes lids.
     const {headTouchRadius}=await import('./viewport.mjs')
     let seed=71
     const b=new Behavior({timing,head:{...head}},()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296))
     const trace=data.nearEyes={frames:180,maxBlinkError:0,touchFrames:0,closedFrames:0}
     const strip=sheet(1200,432,dark),samples=[12,32,59,71,98,111,125,162]
     for(let i=0;i<trace.frames;i++){
       const u=Math.max(0,Math.min(1,(i-90)/15)),[left,right]=F.eyes
       const x=left[0]+u*(right[0]-left[0]),y=left[1]+u*(right[1]-left[1])
       b.config.head.radius=headTouchRadius(head,y/H,b.lastInside)
       const f=b.step(1/30,(x-W*head.x)/H,head.y-y/H)
       const view=draw({...f,follow:true,previewExpression:{name:'',amount:0}},1/30)
       const blink=Math.max(.045,(f.eyeL+f.eyeR)*.5)
       trace.maxBlinkError=Math.max(trace.maxBlinkError,...view.eyeInfo.map(o=>Math.abs(o.open-blink)))
       if(f.state!=='idle')trace.touchFrames++
       if(view.eyeInfo.every(o=>o.open<.08))trace.closedFrames++
       const k=samples.indexOf(i)
       if(k>=0){
         const px=k%4*300,py=Math.floor(k/4)*216
         portrait(strip,actor,px+2,py+2,296,182,2.84)
         middle(strip,(i<90?'画面左眼':i<105?'两眼之间':'画面右眼')+'   '+((i+1)/30).toFixed(2)+' s',px+150,py+207,17,bg)
       }
     }
     shots[id+'-eye-trace']=strip.canvas.toDataURL()
   }
   actor.b=new Behavior({timing,head},()=>.49)
   // Select repeatable examples of three different first draws for this reel only.
   let seed=[31,185,86][index]
   actor.idle=idleFaces(()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296),rig.expressions)
 }
 shots[who+'-三款模型']=photos.canvas.toDataURL()
 shots[who+'-表情与互动']=faceSheet.canvas.toDataURL()
 const g=sheet(1600,900,bg)
 window.animate=(n)=>{
   const t=n/24,move=t<3,pet=t>=14&&t<18,still=t>=3&&t<14
   g.fillStyle=bg;g.fillRect(0,0,1600,900)
   title(g,who+'   /   '+op.toUpperCase(),32,46,27)
   if(still)title(g,'已静止  '+(t-3).toFixed(1)+' 秒',1044,46,19)
   const showcase=t>=19
   title(g,showcase?'表情逐项展示    /    '+(1+Math.floor((t-19)/2))+'  ·  6':move?'追视与转身':still?'鼠标静止   ·   随机表情':pet?'悬停与轻抚':'移开与回稳',1234,46,21,accent)
   for(const actor of actors){
     const {canvas,model,index:i,b,idle}=actor
     const x=move?.63*Math.sin(2.54*t):pet?(t<14.8?0:.039*Math.sin(11*t)):.36
     const y=move?.42*Math.cos(3*t):pet?.012:.18
     const f=b.step(1/24,showcase?0:x,showcase?0:y,showcase)
     f.previewExpression=idle(1/24,!still)
     if(showcase){
       const time=t-19,local=time%2
       const w=Math.min(1,local/.34,(2-local)/.38)
       f.eyeL=f.eyeR=1
       f.previewExpression={name:model.rig.expressions[Math.floor(time/2)],amount:w*w*(3-2*w)}
     }
     model.update(f,1/24)
     const px=22+i*523
     fit(g,canvas,px,55,505,517)
     g.fillStyle=dark;g.fillRect(px,596,505,237)
     portrait(g,actor,px,596,505,237,5.65)
     title(g,names[i],px+9,870,19)
     const key=model.rig.expressions.indexOf(f.previewExpression.name)
     if((still||showcase)&&key>=0)title(g,model.rig.labels[key],px+392,870,18,accent)
   }
   return g.canvas.toDataURL('image/jpeg',.967)
 }
 return report
}
