// Headless model checks on the same P2L WASM, poses and shader as the pet.
const path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process')
const root=path.resolve(__dirname,'..'),cache=path.join(root,'.tools','lemuen-qa')
const all=['A','B','C']
const argv=process.argv.slice(2),ids=argv.filter(v=>all.includes(v)),movie=argv.includes('--movie')
if(!ids.length)ids.push(...all)
if(!process.versions.electron){
 const exe=require('../runtime/engine.cjs')()
 spawn(exe,[__filename,...argv],{windowsHide:true,stdio:'inherit',cwd:root}).on('exit',code=>process.exitCode=code??1)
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
     if(!/^(runtime\/(?:[\w-]+\.mjs|lib\/p2l(?:\.js|_runtime\.wasm))|Live2D\/Lemuen(?:A|B|C)\/(?:parts\/[\w.-]+\.png|rig\.json|export\/Lemuen(?:A|B|C)\.p2lrt))$/.test(file))return new Response('no',{status:404})
     return new Response(await fs.promises.readFile(path.join(root,file)),{headers:{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}})
   })
   const win=new BrowserWindow({show:false,width:980,height:850,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}})
   const wc=win.webContents
   wc.on('console-message',e=>{if(e.level==='error')console.error(e.message)})
   await win.loadURL('testapp://pet/runtime/test.html')
   const run=js=>wc.executeJavaScript(js)
   const settings={ids,timing:require('../shared/ray.json').timing,operator:require('../shared/operators.json').Lemuen}
   const report=await run('('+inspect.toString()+')('+JSON.stringify(settings)+')')
   const complete=ids.length===3
   for(const key of await run('Object.keys(shots)')){
     const url=await run('shots['+JSON.stringify(key)+']')
     const out=complete&&(key.startsWith('蕾缪安')||key.endsWith('-nine'))?path.join(root,'预览'):cache
     fs.writeFileSync(path.join(out,(key.endsWith('-nine')?'蕾缪安-'+key[0]+'-九向':key)+'.png'),Buffer.from(url.split(',')[1],'base64'))
   }
   fs.writeFileSync(path.join(complete?__dirname:cache,'蕾缪安渲染实测.json'),JSON.stringify(report,null,2)+'\n')
   console.log(JSON.stringify(report))
   if(movie&&complete){
    const ff=path.join(root,'runtime','node_modules','@ffmpeg-installer','win32-x64','ffmpeg.exe')
    const video=spawn(ff,['-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','24','-i','pipe:0','-an','-c:v','libx264','-crf','16','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',path.join(root,'预览','蕾缪安-三款动作与待机表情.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    const finished=new Promise((ok,bad)=>{video.on('close',ok);video.on('error',bad)})
    for(let n=0;n<744;n++){
     const buf=Buffer.from((await run('animate('+n+')')).split(',')[1],'base64')
     if(!video.stdin.write(buf))await new Promise(done=>video.stdin.once('drain',done))
    }
    video.stdin.end()
    if(await finished)throw Error('video')
   }
   if(Object.values(report).some(s=>s.errors||s.flips.length||s.eyeChin>.04||s.lipChin>.06))throw Error('Inspect rig metrics')
   app.exit(0)
 }).catch(e=>{console.error(e);app.exit(1)})
}

async function inspect({ids,timing,operator}){
 const {puppet}=await import('./lemuen.mjs'),{Behavior}=await import('./motion.mjs')
 const {idleFaces}=await import('./amiya-idle.mjs')
 const shots=window.shots={},report={},actors=[]
 const sheet=(w,h,color)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.fillStyle=color;ctx.fillRect(0,0,w,h);return ctx}
 const bg='#f8f6f1',dark='#1c2c40',blue='#147888',ink='#192d42'
 const title=(ctx,label,x,y,size,color=ink)=>{ctx.fillStyle=color;ctx.font='600 '+size+'px "Microsoft YaHei UI",sans-serif';ctx.fillText(label,x,y)}
 const photos=sheet(1580,850,bg),faceSheet=sheet(1810,875,bg)

 const names=['A  轮椅坐姿','B  持枪站姿','C  皮肤礼服']
 title(photos,'蕾缪安   /   LEMUEN',35,52,29)
 title(photos,'Live2D    ·    三款正姿',1335,51,21,blue)
 title(faceSheet,'蕾缪安   /   表情与互动',28,46,27)
 title(faceSheet,'三套服设   /   六格表情与摸头',1475,46,20,blue)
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
   const index=['A','B','C'].indexOf(id)
   const canvas=document.body.appendChild(document.createElement('canvas'))
   const model=await puppet(canvas,'Lemuen'+id),{gl,rig,layers}=model
   const W=rig.width,H=rig.height,F=rig.face,head=operator.skins[id].head||operator.head
   canvas.style='width:'+W+'px;height:'+H+'px'
   const actor={canvas,model,F,index,ratio:1,b:new Behavior({timing,head},()=>.48)}
   actors.push(actor)
   const {expression,...stats}=model.info
   const data=report[id]={...stats,flips:[],minArea:1,eyeChin:0,lipChin:0,errors:0,eyeTravel:[],anchors:[]}
   const f0=new Behavior({timing,head},()=>.49).step(1/60,0,0,true)
   function pose(x,y,name=''){
     const f={...f0,turn:{...f0.turn},time:0,yaw:x,roll:.45*x,gazeX:x,gazeY:y,breath:0,eyeL:1,eyeR:1,previewExpression:{name,amount:name?1:0}}
     Object.assign(f.turn,{neck:x,thorax:x,pelvis:x,leeward:x,pleat:x,lookUp:y,lift:y,support:y})
     if(name==='pet')Object.assign(f,{eyeL:0,eyeR:0,smile:1,blush:1,pet:1,roll:.72})
     return f
   }
   function draw(f,dt=.4){
     const view=model.update(f,dt)
     if(gl.getError()!==gl.NO_ERROR)data.errors++
     return view
   }
   function verify(view){
     const {project,roll}=view
     const chin=project('head',F.cx,F.chin),lip=project('mouth',...F.mouth),eye=project('head',F.cx,F.cy)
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
   function iris(view){
     return view.sockets.map(([x,y],i)=>{
       if(id==="C"&&i===0)return null
       const w=22,h=10,u=Math.round(x-w/2),v=Math.round(y-h/2)
       const pixels=new Uint8Array(w*h*4)
       gl.readPixels(u,H-v-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let wsum=0,dx=0
       for(let k=0;k<w*h;k++){
         const c=k*4,blue=pixels[c]-pixels[c+1],j=k%w
         if(blue<53||pixels[c+1]<65||Math.abs(j-w/2)>F.eyes[i][4]+5)continue
         wsum+=blue;dx+=blue*(u+j+.5-x)
       }
       return +(dx/(wsum||1)).toFixed(3)
     })
   }
   const grid=sheet(1008,972,dark)
   for(let j=0;j<3;j++)for(let i=0;i<3;i++){
     const v=draw(pose(i-1,1-j))
     verify(v)
     if(j===1)data.eyeTravel.push(iris(v))
     portrait(grid,actor,336*i+2,324*j+2,332,320,3.98)
   }
   shots[id+'-nine']=grid.canvas.toDataURL()
   for(const x of [-.5,.5])for(const y of [-1,-.5,0,.5,1])verify(draw(pose(x,y)))
   for(const [i,name] of ['',...rig.expressions,'pet'].entries()){
     title(faceSheet,(['原姿',...rig.labels,'轻抚'])[i],175+i*215,97+index*264,20,blue)
     verify(draw(pose(0,0,name)))
     portrait(faceSheet,actor,83+i*215,112+index*264,211,215,2.7)
     if(i===0){
       shots[id+'-front']=canvas.toDataURL()
       const x=[13,542,1018][index],width=[515,463,554][index]
       fit(photos,canvas,x,67,width,705)
       title(photos,names[index],x+width*.5-73,811,21)
       title(faceSheet,id,32,228+index*264,23)
     }
   }
   // Switch directions at full speed and settle. Measure surfaces, not just inputs.
   for(let i=0;i<90;i++){
     const f=actor.b.step(1/30,i<20?-.72:i<44?.72:0,i<20?.45:i<44?-.4:0)
     const v=draw(f,1/30)
     if(i%3===0)verify(v)
     if([7,26,54,89].includes(i))data.anchors.push(v.center)
   }
   actor.b=new Behavior({timing,head},()=>.49)
   // Select repeatable examples of three different first draws for this reel only.
   let seed=[31,185,86][index]
   actor.idle=idleFaces(()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296),rig.expressions)
 }
 shots['蕾缪安-三款模型']=photos.canvas.toDataURL()
 shots['蕾缪安-表情与互动']=faceSheet.canvas.toDataURL()
 const g=sheet(1600,900,bg)
 window.animate=(n)=>{
   const t=n/24,move=t<3,pet=t>=14&&t<18,still=t>=3&&t<14
   g.fillStyle=bg;g.fillRect(0,0,1600,900)
   title(g,'蕾缪安   /   LEMUEN',32,46,27)
   if(still)title(g,'已静止  '+(t-3).toFixed(1)+' 秒',1044,46,19)
   const showcase=t>=19
   title(g,showcase?'表情逐项展示    /    '+(1+Math.floor((t-19)/2))+'  ·  6':move?'追视与转身':still?'鼠标静止   ·   随机表情':pet?'悬停与轻抚':'移开与回稳',1234,46,21,blue)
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
     fit(g,canvas,px,62,505,507)
     g.fillStyle=dark;g.fillRect(px,596,505,237)
     portrait(g,actor,px,596,505,237,3.96)
     title(g,names[i],px+9,870,19)
     const key=model.rig.expressions.indexOf(f.previewExpression.name)
     if((still||showcase)&&key>=0)title(g,model.rig.labels[key],px+415,870,18,blue)
   }
   return g.canvas.toDataURL('image/jpeg',.967)
 }
 return report
}
