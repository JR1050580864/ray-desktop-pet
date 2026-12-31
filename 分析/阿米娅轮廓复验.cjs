// Replays both revisions at native resolution and at the desktop's 2x
// backing scale. --compare needs the local pre-repair model snapshot.
'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process')
const root=path.resolve(__dirname,'..'),old=path.join(root,'.tools/amiya-legs-before')
const cache=path.join(root,'.tools/amiya-qa/edges')
const compare=process.argv.includes('--compare')
if(!process.versions.electron){
 const exe=require('../runtime/engine.cjs')()
 spawn(exe,[__filename,...process.argv.slice(2)],{stdio:'inherit',windowsHide:true}).on('exit',n=>process.exitCode=n??1)
}else{
 const {app,BrowserWindow,protocol}=require('electron')
 fs.mkdirSync(cache,{recursive:true})
 app.setPath('userData',path.join(cache,'session'))
 app.commandLine.appendSwitch('force-device-scale-factor','1')
 protocol.registerSchemesAsPrivileged([{scheme:'edgeqa',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
 app.whenReady().then(async()=>{
   const mime={'.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.json':'application/json','.wasm':'application/wasm'}
   protocol.handle('edgeqa',async req=>{
     const file=new URL(req.url).pathname.slice(1)
     if(file==='index.html')return new Response('<body style="margin:0"></body>',{headers:{'Content-Type':'text/html'}})
     const m=/^(old|new)\/(runtime\/(?:[\w-]+\.mjs|lib\/p2l(?:\.js|_runtime\.wasm))|Live2D\/Amiya(?:A1|A2|B)\/(?:parts\/[\w-]+\.png|rig\.json|export\/Amiya(?:A1|A2|B)\.p2lrt))$/.exec(file)
     if(!m)return new Response('denied',{status:403})
     const folder=m[1]==='old'&&!m[2].startsWith('runtime/lib/')?old:root
     return new Response(await fs.promises.readFile(path.join(folder,m[2])),{headers:{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}})
   })
   const win=new BrowserWindow({width:960,height:860,show:false,webPreferences:{sandbox:true,backgroundThrottling:false}})
   const wc=win.webContents,run=s=>wc.executeJavaScript(s)
   await win.loadURL('edgeqa://local/index.html')
   const report=await run('('+paint.toString()+')('+JSON.stringify({compare,timing:require('../shared/ray.json').timing})+')')
   for(const name of await run('Object.keys(shots)')){
     const img=await run('shots['+JSON.stringify(name)+']')
     const file=name==='comparison'?path.join(root,'预览/阿米娅-腿部与耳缘修复对照.png'):path.join(cache,name+'.png')
     fs.writeFileSync(file,Buffer.from(img.split(',')[1],'base64'))
   }
   fs.writeFileSync(path.join(cache,'report.json'),JSON.stringify(report,null,2))
   console.log(report)
   app.exit(0)
 }).catch(e=>{console.error(e);app.exit(1)})
}
async function paint({timing,compare}){
 const shots=window.shots={},dark='#172638',light='#faf7f1',info={}
 const ctx=(w,h,color)=>{
   const c=document.createElement('canvas');c.width=w;c.height=h
   const g=c.getContext('2d')
   g.fillStyle=color;g.fillRect(0,0,w,h);return g
 }
 function title(g,s,x,y,size,c='#172638'){
   g.font='600 '+size+'px "Microsoft YaHei UI",sans-serif';g.fillStyle=c;g.fillText(s,x,y)
 }
 const cards=[
  ['A1','A1 · 小腿内缘',483,1238],['A2','A2 · 膝盖外缘',595,1012],
  ['A1','A1 · 直耳',357,59],['A2','A2 · 斜耳高光',585,146],
  ['B','B · 直耳缺口',435,126],['B','B · 耳尖与挂饰',656,174]
 ]
 const board=ctx(1306,798,light)
 title(board,'阿米娅   /   轮廓修复对照',25,43,27)
 title(board,'同姿势 WebGL 局部放大   × 3',974,41,18,'#167383')
 board.imageSmoothingEnabled=false
 for(const [j,card] of cards.entries()){
   const x=24+j%3*424,y=84+Math.floor(j/3)*354
   title(board,card[1],x,y+7,19)
   board.fillStyle=dark
   board.fillRect(x,y+17,198,288);board.fillRect(x+202,y+17,198,288)
   title(board,'修前',x+75,y+326,16)
   title(board,'修后',x+276,y+326,16,'#167383')
 }
 for(const rev of compare?['old','new']:['new']){
  const {puppet}=await import('./'+rev+'/runtime/amiya.mjs')
  const {Behavior}=await import('./'+rev+'/runtime/motion.mjs')
  for(const id of ['A1','A2','B']){
   const c=document.body.appendChild(document.createElement('canvas'))
   const player=await puppet(c,'Amiya'+id),{width:w,height:h}=player.rig
   const data=info[rev+id]={frames:0,errors:0,clip:0}
   const b=new Behavior({timing,head:{radius:.05}},()=>.49)
   function render(frame,step){
     const v=player.update({...frame,previewExpression:{name:'',amount:0}},step)
     data.frames++
     const gl=player.gl
     if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)data.errors++
     const top=new Uint8Array(c.width*4)
     gl.readPixels(0,c.height-1,c.width,1,gl.RGBA,gl.UNSIGNED_BYTE,top)
     if(top.some((e,i)=>i%4===3&&e>80))data.clip++
     return v
   }
   c.style='width:'+w+'px;height:'+h+'px'
   const initial=b.step(1/60,0,0,true)
   const front={...initial,time:0,yaw:0,roll:0,breath:0,eyeL:1,eyeR:1,ears:0,softEar:0,earTip:0,
    turn:Object.fromEntries(Object.keys(initial.turn).map(k=>[k,0]))}
   render(front,.4)
   for(const [j,[outfit,,sx,sy]] of cards.entries())if(outfit===id){
     board.drawImage(c,sx,sy,66,96,24+j%3*424+(rev==='old'?0:202),101+Math.floor(j/3)*354,198,288)
   }
   for(const height of [220,650,1200]){
     const width=Math.round(w/h*height),factor=Math.min(2,2200/height)
     c.style='width:'+width*factor+'px;height:'+height*factor+'px'
     const timeline=ctx(6*width,2*height,light)
     timeline.fillStyle=dark;timeline.fillRect(0,0,width*6,height)
     timeline.imageSmoothingQuality='high'
     const motion=new Behavior({timing,head:{radius:.05}},()=>.49)
     const steps=[0,12,23,28,37,58]
     for(let j=0;j<=58;j++){
       const f=j?motion.step(1/30,j<24?-.76:j<39?.76:0,j<24?.58:j<39?-.61:0):front
       render(f,j?1/30:.4)
       if(steps.includes(j))for(let row=0;row<2;row++)
         timeline.drawImage(c,steps.indexOf(j)*width,row*height,width,height)
     }
     shots[rev+id+height]=timeline.canvas.toDataURL()
   }
   if(data.errors||data.clip)throw Error(rev+id+' '+JSON.stringify(data))
   player.dispose();player.gl.getExtension('WEBGL_lose_context')?.loseContext();c.remove()
  }
 }
 if(compare)shots.comparison=board.canvas.toDataURL()
 return info
}
