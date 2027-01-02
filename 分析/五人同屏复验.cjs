'use strict'
// Render five live, independent desktop puppets on the same clock.
// No desktop capture, synthetic input to other windows or editor required.
const path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process')
const root=path.resolve(__dirname,'..'),out=path.join(root,'预览','五人Live2D-同屏实测')
const roster=require('../shared/operators.json'),timing=require('../shared/ray.json').timing
const choices=[['Yao','A2'],['Dagda','A2'],['Lutuo','B1'],['Zhisong','A1'],['Meila','B1']]
const cast=choices.map(([key,id])=>{
 const op=roster[key],s=op.skins[id]
 return {who:op.name,driver:op.driver,id,name:s.name,model:s.model,head:s.head??op.head}
})
if(!process.versions.electron){
 // Never replace the delivery film with a batch containing unresolved
 // holes or paint on the wrong layer. The detailed review stays per pose.
 require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'五人缺损复验.cjs')],{stdio:'inherit'})
 const exe=require('../runtime/engine.cjs')()
 spawn(exe,[__filename],{windowsHide:true,stdio:'inherit',cwd:root}).on('exit',code=>process.exitCode=code??1)
}else{
 const {app,protocol,BrowserWindow}=require('electron')
 const cache=path.join(root,'.tools','five-live','showcase')
 fs.mkdirSync(cache,{recursive:true})
 app.setPath('userData',cache)
 app.commandLine.appendSwitch('force-device-scale-factor','1')
 protocol.registerSchemesAsPrivileged([{scheme:'preview',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
 app.whenReady().then(async()=>{
   const mime={'.mjs':'text/javascript','.js':'text/javascript','.png':'image/png','.wasm':'application/wasm','.json':'application/json'}
   protocol.handle('preview',async req=>{
     const file=new URL(req.url).pathname.slice(1)
     if(file==='runtime/test.html')return new Response('<body style="margin:0"></body>',{headers:{'Content-Type':'text/html'}})
     if(!/^runtime\/(?:[\w-]+\.mjs|lib\/p2l(?:\.js|_runtime\.wasm))$/.test(file)&&
        !cast.some(({model})=>file.startsWith('Live2D/'+model+'/')&&/^(?:parts\/[\w.-]+\.png|rig\.json|export\/\w+\.p2lrt)$/.test(file.slice(model.length+8))))
       return new Response('missing',{status:404})
     return new Response(await fs.promises.readFile(path.join(root,file)),{headers:{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}})
   })
   const win=new BrowserWindow({show:false,width:980,height:850,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}})
   const wc=win.webContents
   await win.loadURL('preview://pet/runtime/test.html')
   const run=js=>wc.executeJavaScript(js)
   await run('('+setup.toString()+')('+JSON.stringify({cast,timing})+')')
   const ff=path.join(root,'runtime','node_modules','@ffmpeg-installer','win32-x64','ffmpeg.exe')
   const encoder=spawn(ff,['-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','24','-i','pipe:0','-an','-c:v','libx264','-crf','16','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',out+'.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']})
   const done=new Promise((ok,bad)=>{encoder.on('close',ok);encoder.on('error',bad)})
   for(let i=0;i<31*24;i++){
     const frame=await run('window.scene('+i+')')
     if(!i)fs.writeFileSync(out+'.png',Buffer.from(frame.still.split(',')[1],'base64'))
     if(!encoder.stdin.write(Buffer.from(frame.data.split(',')[1],'base64')))await new Promise(ok=>encoder.stdin.once('drain',ok))
   }
   encoder.stdin.end()
   if(await done)throw Error('Video export failed')
   console.log(out)
   app.exit(0)
 }).catch(e=>{console.error(e);app.exit(1)})
}
async function setup({cast,timing}){
 const {Behavior}=await import('./motion.mjs'),{idleFaces}=await import('./amiya-idle.mjs')
 const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1000
 const ctx=canvas.getContext('2d')
 ctx.imageSmoothingQuality='high'
 const actors=[]
 for(const [i,o] of cast.entries()){
   const {puppet}=await import('./'+o.driver+'.mjs')
   const c=document.body.appendChild(document.createElement('canvas'))
   const player=await puppet(c,o.model),{rig}=player
   c.style='width:'+rig.width+'px;height:'+rig.height+'px'
   let seed=[31,185,86,91,23][i]
   const idle=idleFaces(()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296),rig.expressions)
   actors.push({o,c,player,idle,rig,behavior:new Behavior({head:o.head,timing},()=>.49)})
 }
 const text=(label,x,y,size,color='#23363b',align='center')=>{
    ctx.font='600 '+size+'px "Microsoft YaHei UI",sans-serif';ctx.textAlign=align
    ctx.fillStyle=color;ctx.fillText(label,x,y)
 }
 window.scene=n=>{
  const t=n/24,move=t<3,pet=t>=14&&t<18,still=t>=3&&t<14,demo=t>=19
  ctx.fillStyle='#eff3f2';ctx.fillRect(0,0,1920,1000)
  text('五人 Live2D   /   桌宠互动',35,49,28,'#203739','left')
  const label=move?'追视与转头':still?'静止待机  ·  随机表情':pet?(t<14.8?'悬停':'轻抚'):demo?'表情展示   '+(1+Math.floor((t-19)/2))+' / 6':'移开与回稳'
  text(label,1885,49,24,'#11665f','right')
  for(const [i,{c,player,behavior,idle,o,rig}] of actors.entries()){
   const px=26+i*376,mid=px+182
   const x=move?.66*Math.sin(2.54*t):pet?(t<14.8?0:.033*Math.sin(11*t)):.36
   const y=move?.44*Math.cos(3*t):pet?.012:.18
   const f=behavior.step(1/24,demo?0:x,demo?0:y,demo)
   f.previewExpression=idle(1/24,!still)
   if(demo){
     const time=t-19,local=time%2,w=Math.min(1,local/.34,(2-local)/.38)
     f.eyeL=f.eyeR=1
     f.previewExpression={name:rig.expressions[Math.floor(time/2)],amount:w*w*(3-2*w)}
   }
   player.update(f,1/24)
   ctx.fillStyle='#fff';ctx.beginPath();ctx.roundRect(px,78,364,892,18);ctx.fill()
   const s=Math.min(354/c.width,484/c.height)
   ctx.drawImage(c,mid-c.width*s/2,92+(484-c.height*s)/2,c.width*s,c.height*s)
   text(o.who+'   '+o.id,mid,610,25)
   text(o.name,mid,643,19,'#597374')
   const {cx,cy,r}=rig.face,w=r*4.52,h=w*.732
   ctx.fillStyle='#2e3d49';ctx.fillRect(px+13,667,338,247)
   ctx.drawImage(c,cx-w/2,cy-.51*h,w,h,px+13,667,338,247)
   const k=rig.expressions.indexOf(f.previewExpression.name)
   text(k>=0&&f.previewExpression.amount>.04?rig.labels[k]:pet?(f.state==='pet'?'轻抚':'悬停'):move?'追视':'待机',mid,949,19,'#14665e')
   if(player.gl.getError()!==player.gl.NO_ERROR)throw Error(o.model+' GL')
  }
  return {data:canvas.toDataURL('image/jpeg',.962),still:n===0?canvas.toDataURL():null}
 }
}
