// node --no-warnings 分析/E2追视复验.cjs
// Keep runtime/*.mjs and Live2D/E2 from the preceding HD model under
// .tools/e2-hd-before-d9. Each version gets its own document and GL context.
const fs = require('node:fs/promises')
const path = require('node:path')
const root = path.resolve(__dirname,'..')
const work = path.join(root,'.tools/e2-gaze-check')
const before = path.join(root,'.tools/e2-hd-before-d9')
if (!process.versions.electron) {
  const {spawnSync} = require('node:child_process')
  const exe = require('../runtime/engine.cjs')()
  const result = spawnSync(exe,[__filename],{cwd:root,stdio:'inherit',windowsHide:true})
  if (result.error) throw result.error
  process.exit(result.status ?? 1)
}
const {app,protocol,BrowserWindow} = require('electron')
app.setPath('userData',path.join(work,'profile'))
app.commandLine.appendSwitch('force-device-scale-factor','1')
protocol.registerSchemesAsPrivileged([{scheme:'study',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
const mime={'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm',
  '.png':'image/png','.json':'application/json','.p2lrt':'application/octet-stream'}
const rows = {d9:'D',before:'E2',after:'E'}
const poses = {13:'正面待机',55:'折返向右',91:'折返向左',135:'左侧停稳',214:'悬停回应'}

async function serve(request) {
  const {hostname,pathname} = new URL(request.url), file = pathname.slice(1)
  const deny = () => new Response(null,{status:403})
  if (!Object.hasOwn(rows,hostname)||request.method!=='GET'||file.includes('..')) return deny()
  if (file==='runtime/gaze.html') {
    const args=JSON.stringify([rows[hostname],poses])
    return new Response('<!doctype html><style>*{margin:0}canvas{position:absolute;inset:0;visibility:hidden}</style>'+
      '<body><script type="module">window.report=('+render.toString()+')(...'+args+')</script>',
      {headers:{'Content-Type':'text/html;charset=utf-8'}})
  }
  if (!/^(runtime\/([a-z0-9-]+\.mjs|lib\/p2l(\.js|_runtime\.wasm))|shared\/ray\.json|Live2D\/(D|E|E2)\/[\w./-]+\.(json|png|p2lrt))$/.test(file)) return deny()
  if (file.startsWith('Live2D/')&&!file.startsWith('Live2D/'+rows[hostname]+'/')) return deny()
  const source=hostname==='before'&&(file.endsWith('.mjs')||file.startsWith('Live2D/'))?before:root
  return new Response(await fs.readFile(path.join(source,file)),
    {headers:{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'}})
}

async function render(id,poses) {
  const [{Behavior},{puppet},sheet]=await Promise.all([
    import('./motion.mjs'),import(id==='D'?'./puppet9.mjs':'./puppet10.mjs'),fetch('/shared/ray.json').then(r=>r.json())])
  const driver=new Behavior(sheet,()=>.5),canvas=document.body.appendChild(document.createElement('canvas'))
  const model=await puppet(canvas,id),gl=model.gl,images=[],samples=[]
  const crop=document.createElement('canvas')
  let standing
  crop.width=302;crop.height=248
  function inspect(frame,pose,view,tracked,p){
    const [sx,sy,ox,oy]=p.transform,u=p.height/980,W=p.targetWidth,H=p.targetHeight
    const sockets=view.face9.eyes.map(([x,y])=>[(1+ox+sx*(p.width/2+u*x))*W/2,(1+oy+sy*u*y)*H/2])
    // Follow the midpoint only. Keep roll, head shape and source pixels intact.
    if(poses[frame]){
      if(frame===13)standing=canvas.toDataURL()
      const x=(sockets[0][0]+sockets[1][0])/2,y=H-(sockets[0][1]+sockets[1][1])/2
      const ctx=crop.getContext('2d')
      ctx.clearRect(0,0,crop.width,crop.height)
      ctx.drawImage(canvas,Math.round(crop.width/2-x),Math.round(crop.height*.43-y))
      images.push(crop.toDataURL())
      if(frame===55||frame===91) {
        const sign=frame===55?1:-1
        if(pose.gazeX*sign<.45||view.yaw*sign>=0)throw Error('No gaze lead at '+frame)
      }
      if(frame===214&&pose.rose<.9)throw Error('Hover missing')
    }
    // The rose reflection has a different hue from the normal lavender iris.
    if(pose.rose>.01)return
    const c=Math.cos(view.eyeRoll),s=Math.sin(view.eyeRoll)
    const eyes=sockets.map(([x,y],i)=>{
      const side=i?'R':'L',idx=tracked.find(m=>m.id==='eye'+side).i
      const box=p.meshRect(idx),[l,b,r,t]=box,w=r-l,h=t-b
      const read=()=>{
        const a=new Uint8Array(4*w*h)
        gl.readPixels(l,b,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a)
        return a
      }
      // Sample the finished colours first. Render just this eye white a
      // second time to get its moving alpha mask, without advancing time.
      const rgba=read()
      gl.enable(gl.SCISSOR_TEST);p.scissor(box);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
      p.drawCommand(idx,{framebuffer:null,used:null})
      const mask=read()
      let mass=0,dx=0,dy=0,area=0
      for(let j=0;j<rgba.length;j+=4){
        const a=mask[j+3]/255
        const weight=a*Math.max(0,rgba[j+2]-Math.max(rgba[j],rgba[j+1]))
        area+=a;mass+=weight
        dx+=weight*(l+(j/4)%w+.5-x)
        dy+=weight*(b+Math.floor(j/4/w)+.5-y)
      }
      if(!mass||!area)throw Error('Missing iris '+side+' at '+frame)
      dx/=mass*u*sx*W/2;dy/=mass*u*sy*H/2
      return {x:(c*dx+s*dy)/view.k['span'+side],y:c*dy-s*dx,blue:mass/area}
    })
    gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE)
    samples.push({frame,gazeX:pose.gazeX,yaw:view.yaw,L:eyes[0],R:eyes[1],gap:eyes[1].x-eyes[0].x})
  }
  try{
    for(let i=0;i<=214;i++){
      const pointer=i<14?0:i<52?-.92:i<88?.92:i<136?-.92:0
      const pose=driver.step(1/60,pointer,0)
      const record=poses[i]||(i>=51&&i<=68)||(i>=87&&i<=104)
      model.draw(pose,1/60,record?{inspect:(_,view,tracked,{p})=>inspect(i,pose,view,tracked,p)}:{})
      if(gl.isContextLost()||gl.getError())throw Error('WebGL failure '+id+' frame '+i)
    }
    return {images,samples,standing}
  }finally{model.dispose()}
}

async function board(poses,images,standing=false){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})
  canvas.width=1760;canvas.height=980
  const ink='#372931',berry='#853950',gray='#705f68'
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function text(str,x,y,size,color=ink,bold=false,align='left'){
    ctx.fillStyle=color;ctx.textBaseline='middle';ctx.textAlign=align
    ctx.font=(bold?700:400)+' '+size+'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif'
    ctx.fillText(str,x,y)
  }
  rect(0,0,1760,980,'#faf8f7')
  text('莱伊   /   追视与眼神',38,51,35,ink,true)
  text('Live2D   ·   WebGL 受控渲染   /   60 Hz',1722,51,21,gray,false,'right')
  rect(38,91,1684,1,'#d8cdcc')
  const col=i=>180+310*i
  if(standing){
    canvas.width=1740;canvas.height=1350
    rect(0,0,1740,1350,'#faf8f7')
    text('莱伊   /   身形与肤色',48,55,36,ink,true)
    text('Live2D   ·   同一正面待机动作与显示倍率',1692,55,22,gray,false,'right')
    rect(48,101,1644,1,'#d8cdcc')
    ctx.imageSmoothingQuality='high'
    let first
    for(const [i,title] of ['D  晴湾逐浪','E2  轻便运动','E  轻便运动'].entries()){
      const cx=300+570*i
      text(title,cx,156,29,i===2?berry:ink,true,'center')
      text(['第九版参照','调整前','调整后'][i],cx,202,22,gray,false,'center')
      const img=new Image()
      img.src=images[i];await img.decode()
      first??=img
      if(img.naturalWidth!==first.naturalWidth||img.naturalHeight!==first.naturalHeight)
        throw Error('Different standing viewports')
      const w=1120*img.naturalWidth/img.naturalHeight
      ctx.drawImage(img,cx-w/2,216,w,1120)
    }
    return canvas.toDataURL()
  }
  Object.values(poses).forEach((name,i)=>text(name,col(i)+151,127,23,ink,false,'center'))
  for(const [j,pair] of [['D  九版','晴湾逐浪'],['E2','调整前'],['E','调整后']].entries()){
    const y=155+j*256
    text(pair[0],38,y+102,26,berry,true)
    text(pair[1],38,y+142,22,gray)
    for(const [i,url] of images[j].entries()){
      const img=new Image()
      img.src=url;await img.decode()
      rect(col(i),y,302,248,'#ede9e9')
      ctx.drawImage(img,col(i),y)
    }
  }
  text('两次折返均取换向后第 4 帧（约 67 毫秒）。此时视线已转向新目标，头部仍朝向上一侧。',38,947,20,gray)
  return canvas.toDataURL()
}

async function main(){
  await fs.access(path.join(before,'Live2D/E2/export/E2.p2lrt'))
  await fs.access(path.join(before,'runtime/puppet10.mjs'))
  await fs.mkdir(work,{recursive:true})
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:880,height:1600,enableLargerThanScreen:true,frame:false,
    show:false,focusable:false,skipTaskbar:true,webPreferences:{sandbox:true,contextIsolation:true,
      nodeIntegration:false,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.on('render-process-gone',(_,details)=>fail(details.reason))
  const images=[],standing=[],samples={},summary={}
  for(const id of Object.keys(rows)){
    await win.loadURL('study://'+id+'/runtime/gaze.html')
    const data=await win.webContents.executeJavaScript('window.report')
    if(data.images.length!==Object.keys(poses).length||data.samples.length!==38)throw Error('Incomplete '+id)
    images.push(data.images)
    standing.push(data.standing)
    samples[id]=data.samples
    const rms=values=>Math.sqrt(values.reduce((sum,v)=>sum+v*v,0)/values.length)
    const gap=data.samples.map((sample,i)=>{
      const ref=samples.d9[i]
      if(sample.frame!==ref.frame||Math.abs(sample.gazeX-ref.gazeX)>1e-6)throw Error('Different inputs')
      return sample.gap-ref.gap
    })
    // Ignore the short centre crossing where both eyes naturally converge.
    const lateral=data.samples.filter(r=>Math.abs(r.gazeX)>.5)
    const aligned=lateral.filter(r=>r.L.x*r.gazeX>0&&r.R.x*r.gazeX>0)
    summary[id]={gapRms:rms(gap),gapPeak:Math.max(...gap.map(Math.abs)),
      lateral:lateral.length,aligned:aligned.length}
  }
  const url=await win.webContents.executeJavaScript('('+board.toString()+')(...'+JSON.stringify([poses,images])+')')
  if(!url.startsWith('data:image/png;base64,'))throw Error('Invalid image')
  await fs.writeFile(path.join(work,'gaze.png'),Buffer.from(url.split(',')[1],'base64'))
  const full=await win.webContents.executeJavaScript('('+board.toString()+')(...'+JSON.stringify([poses,standing,true])+')')
  await fs.writeFile(path.join(work,'standing.png'),Buffer.from(full.split(',')[1],'base64'))
  const report={
    source:'桌宠 Electron WebGL 受控渲染。d9 为晴湾逐浪第九版，before 为本地 E2 五稿高清快照，after 为当前 E。',
    input:'60 Hz，从第 0 帧开始正视，14 帧看左，52 帧换向右，88 帧换向左，136 帧回中悬停。测量正视、两次换向前一帧及换向后各 17 帧、左侧停稳，共 38 帧。粉瞳只展示画面。',
    method:'以实际眼白透明度 × max(0, B − max(R, G)) 加权，计算成片可见蓝紫色重心。x、y 为相对本侧眼眶的偏移，按高 980 换算，去头部侧倾，x 再除以本眼透视宽度系数。blue 为眼白范围内平均蓝色超出量。gap 为右眼 x 减左眼 x，gapRms 与 gapPeak 为 gap 相对同帧 D9 的均方根误差与最大绝对误差。该指标受材质、眼睑和高光影响，只反映可见颜色分布。',
    direction:'lateral 为 |gazeX| 大于 0.5 的明显侧视帧数，aligned 为其中左右眼可见蓝紫色重心相对眼眶均偏向目标的帧数。',
    poses,summary,samples}
  await fs.writeFile(path.join(work,'gaze.json'),JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(5):v,2)+'\n')
  console.table(summary)
  if(summary.after.aligned!==summary.after.lateral||summary.after.gapRms>.5)
    throw Error('Inspect visible iris directions against the D9 reference')
  console.log(work)
  app.exit(0)
}
function fail(err){console.error(err);app.exit(1)}
setTimeout(()=>fail('Gaze QA timeout'),180000).unref()
app.whenReady().then(main).catch(fail)
