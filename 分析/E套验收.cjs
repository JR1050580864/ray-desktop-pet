// Run via Electron, separate from the desktop app. Only the hidden QA
// window and the .tools/e2-v5-hd-check profile are used. No shared pet session.
const path = require('node:path')
const fs = require('node:fs/promises')
const { app, protocol, BrowserWindow, ipcMain } = require('electron')
const preview = require('./E套预览.cjs')
const detail = require('./E套精度对照.cjs')
const video = process.argv.includes('--video')
const root = path.resolve(__dirname, '..'), work = path.join(root, '.tools', 'e2-v5-hd-check')
app.setPath('userData', path.join(work, 'session'))
app.commandLine.appendSwitch('force-device-scale-factor', '1')
protocol.registerSchemesAsPrivileged([{scheme:'study', privileges:{standard:true,secure:true,supportFetchAPI:true}}])
const mime = {'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm',
  '.png':'image/png','.json':'application/json','.p2lrt':'application/octet-stream'}

async function serve(request) {
  const url = new URL(request.url), file = url.pathname.slice(1)
  const deny = () => new Response(null, {status:403})
  if (url.hostname !== 'ray' || request.method !== 'GET' || file.includes('..')) return deny()
  if (file === 'runtime/check.html')
    return new Response('<!doctype html><style>*{margin:0}canvas{position:absolute;inset:0;visibility:hidden}</style><body><script type="module" src="./check.mjs"></script>',
      {headers:{'Content-Type':'text/html; charset=utf-8'}})
  if (file === 'runtime/check.mjs')
    return new Response('('+run.toString()+')('+preview.toString()+','+detail.toString()+','+video+').catch(e=>window.study.fail(String(e.stack||e)))',
      {headers:{'Content-Type':mime['.mjs']}})
  if (file === 'runtime/previous.png') {
    // This local reference is optional. Fresh checkouts retain full D9 QA.
    try {
      const bytes=await fs.readFile(path.join(root,'.tools','e2-v5-check','E2-4.png'))
      return new Response(bytes,{headers:{'Content-Type':'image/png','Cache-Control':'no-store'}})
    } catch(e) {
      if(e.code==='ENOENT')return new Response(null,{status:204})
      throw e
    }
  }
  if (!/^(runtime\/([a-z0-9-]+\.mjs|lib\/p2l(\.js|_runtime\.wasm))|shared\/ray\.json|Live2D\/(D|E)\/[\w./-]+\.(json|png|p2lrt))$/.test(file))
    return deny()
  return new Response(await fs.readFile(path.join(root,file)),
    {headers:{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'}})
}

async function run(preview, detail, video) {
  const [{Behavior}, {puppet}, sheet] = await Promise.all([
    import('./motion.mjs'), import('./puppet10.mjs'), fetch('/shared/ray.json').then(r=>r.json())
  ])
  // Same controlled input and draw sequence as 第十版验收. A gesture here
  // is its target expression, independent of pointer dwell or stroke speed.
  const still = new Behavior(sheet,()=>.46).step(1/60,0,0)
  const zero = Object.fromEntries(Object.entries(still).map(([k,v])=>[k,typeof v==='number'?0:v]))
  const directions = [[-1,1],[0,1],[1,1],[-1,0],[0,0],[1,0],[-1,-1],[0,-1],[1,-1],[0,0],[0,0]]
  const names = ['up-left','up','up-right','left','front','right','down-left','down','down-right','hover','pet']
  function pose(a,y,i) {
    const s=.88*a,r=.45*s,shift=.92*s
    const f={...zero,state:'idle',time:1.4,eyeL:1,eyeR:1,gazeX:a,gazeY:y,yaw:s,roll:r,chest:shift,
      hair:.84*shift+.29*r,tips:.84*shift+.29*r,forelock:.6*s+.68*r,braid:shift,sleeve:shift,
      hem:.86*shift,scarf:shift,ribbon:.83*shift,ears:.54*r,earTip:.54*r,softEar:.48*r,
      turn:{neck:a,thorax:a,pelvis:a,lookUp:y,lift:y,support:y,leeward:a,flyaway:a,pleat:a,elbow:a}}
    if (i===9) Object.assign(f,{hover:1,rose:1,mouth:.78,smile:.85,blush:.73})
    if (i===10) Object.assign(f,{pet:1,eyeL:0,eyeR:0,mouth:.57,smile:1,blush:1})
    return f
  }
  const context = (w,h) => {
    const c=document.createElement('canvas')
    c.width=w;c.height=h
    return c.getContext('2d')
  }
  const full=context(990,1800),face=context(512,512)
  function capture(p) {
    const [sx,sy,ox,oy]=p.transform,{width:w,height:h}=p.canvas
    const unit=p.height/980,box=192*unit*sx*w/2
    const cx=(1+ox+sx*p.width/2)*w/2,cy=(1-oy-sy*150*unit)*h/2
    full.clearRect(0,0,990,1800)
    full.drawImage(p.canvas,0,0,990,1800)
    face.clearRect(0,0,512,512)
    face.drawImage(p.canvas,cx-box/2,cy-box/2,box,box,0,0,512,512)
    return [(cx-box/2)*990/w,(cy-box/2)*1800/h,box*990/w,box*1800/h]
  }

  // Read the exact clipped native iris alpha, then replay the same geometry
  // with only the post-eye passes on transparent ground. This preserves
  // fades, masks, the glasses on D and the visor on E.
  // No simulation time passes between framebuffer reads.
  function occlusion(p, tracked) {
    const gl=p.gl, W=p.targetWidth, H=p.targetHeight, u=p.height/980
    const [sx,sy,ox,oy]=p.transform
    const read=([l,b,r,t])=>{
      const data=new Uint8Array((r-l)*(t-b)*4)
      gl.readPixels(l,b,r-l,t-b,gl.RGBA,gl.UNSIGNED_BYTE,data)
      return data
    }
    const clear=()=>{
      gl.disable(gl.SCISSOR_TEST)
      gl.clearColor(0,0,0,0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.SCISSOR_TEST)
    }
    const areas=['L','R'].map(side=>{
      const i=tracked['iris'+side].i, rect=p.meshRect(i)
      if (!rect) throw Error('No iris bounds '+side)
      return {side,i,rect,final:read(rect)}
    })
    const command=p.drawCommand,mesh=p.drawMesh
    let afterEyes=false,cleared=false
    try {
      p.drawCommand=function(i,target) {
        command.call(this,i,target)
        if (i===tracked.lashR.i) afterEyes=true
      }
      p.drawMesh=function(i) {
        if (afterEyes && !cleared && !gl.getParameter(gl.FRAMEBUFFER_BINDING)) {
          clear()
          cleared=true
        }
        return mesh.call(this,i)
      }
      p.draw()
    } finally {
      p.drawCommand=command
      p.drawMesh=mesh
    }
    if (!cleared) throw Error('No foreground pass after the eye meshes')
    for (const a of areas) a.foreground=read(a.rect)
    const coverage={}
    for (const {side,i,rect,foreground,final} of areas) {
      clear()
      p.drawCommand(i,{framebuffer:null,used:null})
      const iris=read(rect),[l,b,r]=rect
      let area=0,seen=0,x=0,y=0
      const rgb=[0,0,0]
      for (let j=0;j<iris.length;j+=4) {
        const alpha=iris[j+3]/255, visible=alpha*(1-foreground[j+3]/255)
        area+=alpha;seen+=visible
        x+=visible*(l+(j/4)%(r-l)+.5)
        y+=visible*(b+Math.floor(j/4/(r-l))+.5)
        for (let k=0;k<3;k++) rgb[k]+=final[j+k]*visible
      }
      coverage[side]={pixels:area,visiblePixels:seen,visible:area?seen/area:null,
        center:seen?[((2*x/seen/W-1-ox)/sx-p.width/2)/u,(2*y/seen/H-1-oy)/sy/u]:null,
        rgb:seen?rgb.map(v=>v/seen):null}
    }
    gl.disable(gl.SCISSOR_TEST)
    gl.disable(gl.CULL_FACE)
    return coverage
  }

  // Coordinates are screen-sided, origin at top centre, in units of
  // 980-high artwork. Distances are measured after removing head roll.
  function inspect(v,list,p) {
    const tracked=Object.fromEntries(list.map(m=>[m.id,m])),u=p.height/980
    function center(name) {
      const a=tracked[name].surface
      let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
      for (let j=0;j<a.length;j+=2) {
        l=Math.min(l,a[j]);r=Math.max(r,a[j]);t=Math.min(t,a[j+1]);b=Math.max(b,a[j+1])
      }
      return [(l+r-p.width)/(2*u),(t+b)/(2*u)]
    }
    const {eyes:sockets,pupils,nose,chin}=v.face9
    const eyes=['eyeL','eyeR'].map(center),irises=['irisL','irisR'].map(center),mouth=center('mouth')
    const roll=v.eyeRoll,c=Math.cos(roll),s=Math.sin(roll)
    const dy=([x,y],[a,b])=>(b-y)*c-(a-x)*s
    const mid=sockets[0].map((a,j)=>(a+sockets[1][j])/2)
    const metrics={span:(sockets[1][0]-sockets[0][0])*c+(sockets[1][1]-sockets[0][1])*s,
      eyeNose:dy(mid,nose),eyeMouth:dy(mid,mouth),eyeChin:dy(mid,chin),mouthChin:dy(mouth,chin),
      socket:dy(...sockets),eye:dy(...eyes),iris:dy(...irises),rollDeg:roll*180/Math.PI}
    if (!Object.values(metrics).every(Number.isFinite)) throw Error('Invalid facial landmarks')
    const crop=capture(p), coverage=occlusion(p,tracked)
    if (p.gl.isContextLost() || p.gl.getError()) throw Error('WebGL inspection failed')
    return {eyes,irises,sockets,pupils,mouth,nose,chin,roll,metrics,crop,coverage}
  }
  // Contact sheet: one continuous row per model, identical crop across all poses.
  const ids=['D','E']
  const board=context(2260,206+228*ids.length)
  board.fillStyle='#f8f8f8';board.fillRect(0,0,board.canvas.width,board.canvas.height)
  function label(str,x,y,size,strong=false,align='left'){
    board.font=(strong?'700 ':'500 ')+size+'px "Microsoft YaHei",sans-serif'
    board.textAlign=align;board.textBaseline='middle'
    board.fillStyle=strong?'#672f43':'#46383b'
    board.fillText(str,x,y)
  }
  label('莱伊   /   九向追视与表情',46,57,37,true)
  label('Live2D     ·     D 第九版与 E 校准版运行对照',2210,58,22,false,'right')
  const labels=['左上','上','右上','左','正面','右','左下','下','右下','悬停','摸头']
  const column=i=>211+180*i+Math.floor(i/3)*13
  labels.forEach((t,i)=>label(t,column(i)+88,132,23,i===4,'center'))
  function cell(id,idx){
    const n=ids.indexOf(id),x=column(idx),y=162+228*n
    if(!idx){
      label(['D  九版','E  校准版'][n],46,y+85,24,true)
      label(['晴湾逐浪','轻便运动'][n],46,y+129,23)
    }
    board.fillStyle='#ececec';board.fillRect(x,y,175,216)
    board.drawImage(full.canvas,316,152,358,442,x,y,175,216)
  }
  const results={}
  for (const id of ids) {
    const canvas=document.body.appendChild(document.createElement('canvas'))
    const model=await puppet(canvas,id)
    try {
      const {version,meshes,width,height}=model.info
      if (version!==(id==='D'?9:10)) throw Error('Unexpected driver '+id+' v'+version)
      if(width!==750||height!==1470) throw Error('Unexpected canvas '+id+' '+width+'x'+height)
      const report=results[id]={version,meshes,width,height,reference:id==='D'?'晴湾逐浪第九版':'轻便运动五稿高清 · D9 校准版',samples:[]}
      for (const [idx,[x,y]] of directions.entries()) {
        const f=pose(x,y,idx)
        model.draw({...f,time:.2},0)
        for (let j=0;j<3;j++) model.draw(f,1/60)
        let data
        model.draw(f,1/60,{inspect:(_,v,list,{p})=>{data=inspect(v,list,p)}})
        const file=id+'-'+idx+'.png',faceFile=id+'-face-'+idx+'.png'
        cell(id,idx)
        await window.study.frame(file,full.canvas.toDataURL())
        await window.study.frame(faceFile,face.canvas.toDataURL())
        if(id==='E'&&idx===4) {
          const r=await fetch('./previous.png')
          report.detailComparison=r.status!==204
          if(report.detailComparison){
            const old=await createImageBitmap(await r.blob())
            try {
              await window.study.frame('detail.png',detail(old,full.canvas).toDataURL())
            } finally {old.close()}
          }
        }
        report.samples.push({idx,name:names[idx],x,y,file,faceFile,...data})
      }
      const nine=report.samples.slice(0,9),neutral=nine[4].metrics
      const change=key=>Math.max(...nine.map(s=>Math.abs(s.metrics[key]/neutral[key]-1)))
      report.summary={eyeChinDrift:change('eyeChin'),mouthChinDrift:change('mouthChin'),
        minVisible:Math.min(...nine.flatMap(s=>Object.values(s.coverage).map(a=>a.visible??0)))}
    } finally {
      model.dispose()
      model.gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    }
  }
  await window.study.frame('angles.png',board.canvas.toDataURL())
  const motion=await preview(Behavior,puppet,sheet,video)
  await window.study.complete(results,motion)
}

function fail(err) { console.error(err); app.exit(1) }
async function main() {
  await fs.mkdir(work,{recursive:true})
  const preload=path.join(work,'preload.cjs')
  await fs.writeFile(preload,"const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('study',Object.fromEntries(['frame','complete','fail'].map(k=>[k,(...a)=>ipcRenderer.invoke(k,...a)])))")
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:660,height:1200,enableLargerThanScreen:true,frame:false,
    show:false,focusable:false,skipTaskbar:true,webPreferences:{preload,nodeIntegration:false,
      sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.on('render-process-gone',(_,details)=>fail(details.reason))
  win.webContents.on('console-message',d=>{if (d.level==='error') console.error(d.message)})
  ipcMain.handle('frame',async(_,name,data)=>{
    if (video && /^motion-\d{1,3}\.jpg$/.test(name) && data.startsWith('data:image/jpeg;base64,')) {
      return fs.writeFile(path.join(work,name),Buffer.from(data.split(',')[1],'base64'))
    }
    if (!/^(D|E)-(face-)?([0-9]|10)\.png$/.test(name) && !['front.png','angles.png','detail.png'].includes(name) || !data.startsWith('data:image/png;base64,'))
      throw Error('Unexpected image '+name)
    await fs.writeFile(path.join(work,name),Buffer.from(data.split(',')[1],'base64'))
  })
  ipcMain.handle('fail',(_,err)=>fail(err))
  ipcMain.handle('complete',async(_,data,motion)=>{
    console.log('Gestures', motion)
    if(video) await fs.writeFile(path.join(work,'motion.json'),JSON.stringify(motion))
    await fs.writeFile(path.join(work,'qa.json'),JSON.stringify(data,null,2))
    for (const [id,item] of Object.entries(data)) console.log(id,item.version,item.samples.length,item.summary)
    app.exit(0)
  })
  setTimeout(()=>fail('E rendering timeout'),240000).unref()
  await win.loadURL('study://ray/runtime/check.html')
}
app.whenReady().then(main).catch(fail)
