// Run this as a separate Electron process. Never connects to the live pet.
// Each sample starts from the same cloth, expression and breathing state.
const path=require('node:path'),fs=require('node:fs/promises')
const {app,protocol,BrowserWindow,ipcMain}=require('electron')
const root=path.resolve(__dirname,'..'),work=path.join(root,'.tools','v6')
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
  const [{Behavior},{puppet},baseline,sheet]=await Promise.all([
    import('./motion.mjs'),import('./puppet6.mjs'),import('./puppet5.mjs'),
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
  // Diagnostic pass only, after the production frame has been copied. Read
  // coverage separately for the actual WASM iris (clipped by the moving
  // sclera) and every overlying front lock. No colour thresholding.
  function audit(list,view,tracked,{p,rig}){
    const gl=p.gl,res={},unit=p.height/980
    const read=(x,y,w,h)=>{
      const pix=new Uint8Array(w*h*4)
      gl.readPixels(x,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pix)
      return pix
    }
    const clear=()=>{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.SCISSOR_TEST);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.SCISSOR_TEST)}
    const center=m=>{
      const v=m.surface,xy=[[],[]]
      for(let j=0;j<v.length;j++)xy[j%2].push(v[j])
      return xy.map(axis=>(Math.max(...axis)+Math.min(...axis))/(2*unit))
    }
    for(const side of ['L','R']){
      const m=tracked.find(r=>r.id==='iris'+side),e=tracked.find(r=>r.id==='eye'+side)
      const [x0,y0,x1,y1]=p.meshRect(m.i),w=x1-x0,h=y1-y0
      clear()
      p.drawCommand(m.i,{framebuffer:null,used:null})
      const ink=read(x0,y0,w,h)
      clear()
      for(const name of ['templeL','templeR','hairFrontL','hairFrontR','wispL','wispR','fringe','accessory','curlL','curlR','threadL','threadR','featherL','featherR'])
        if(rig.parts[name])rig.draw(name)
      const over=read(x0,y0,w,h)
      let total=0,left=0
      for(let j=3;j<ink.length;j+=4){
        const a=ink[j]/255
        total+=a;left+=a*(1-over[j]/255)
      }
      const [x,y]=center(m),[cx,cy]=center(e)
      res[side]={irisX:x,whiteX:cx,dx:x-cx,dy:y-cy,visible:left/total,area:left,raw:total}
    }
    clear()
    gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE)
    return res
  }
  const report={samples:[],models:{},eyes:[]}
  let n=0
  for(const id of outfits){
    const model=await puppet(mount(),id)
    report.models[id]=model.info
    if(video){
      const old=await baseline.puppet(mount(),id)
      n=await animate({id,n,model,old,Behavior,sheet,trace})
      release(old)
    }else{
      const canvas=document.createElement('canvas')
      canvas.width=880;canvas.height=1600
      const c=canvas.getContext('2d',{alpha:false})
      c.imageSmoothingQuality='high'
      const old=await baseline.puppet(mount(),id)
      const states=[[-1,0],[-.5,0],[0,0],[.5,0],[1,0],[-1,.9],[1,-.9],[-1,-.9],[1,.9]]
      for(const [idx,[x,y]] of states.entries()){
        const f=pose(x,y);model.draw({...f,time:.3},0)
        for(let i=0;i<2;i++)model.draw(f,0)
        const out=model.draw(f,1/60)
        for(let n=0;n<4;n++)old.draw(f,1/60)
        const err=model.gl.getError()
        if(err)throw Error('GL '+err)
        const m=out.marks
        report.samples.push({id,x,y,...out,offset:m.knot[0]-(m.left[0]+m.right[0])*.5})
        c.fillStyle='#f4f1ee';c.fillRect(0,0,880,1600)
        c.drawImage(model.canvas,0,0,880,1600)
        await window.study.frame(id+'-'+idx,canvas.toDataURL('image/webp',.977))
        c.fillStyle='#f4f1ee';c.fillRect(0,0,880,1600)
        old.draw(f,1/60)
        c.drawImage(old.canvas,0,0,880,1600)
        await window.study.frame('old-'+idx,canvas.toDataURL('image/webp',.977))
        for(const [version,rig] of [[5,old],[6,model]]){
          let view
          rig.draw(f,1/60,{inspect:(...args)=>{view=audit(...args)}})
          report.eyes.push({version,x,y,...view})
        }
      }
      if(id==='D'){
        if(model.info.version!==6)throw Error('Missing D revision')
        for(const {x,y,L,R,version} of report.eyes.slice(-2*states.length)){
          if(version!==6||Math.abs(x)!==1)continue
          const far=x<0?L:R,near=x<0?R:L
          if(!(far.visible>.935&&near.visible>.935&&far.dx*x>1.45&&near.dx*x>3.6))
            throw Error('Gaze or clipping at '+[x,y]+' '+JSON.stringify({far,near}))
        }
      }
      const stress=report.stress={min:1,max:1,footDrift:0,frames:0,triangles:0,events:{},visibility:[]}
      function geometry(list,v,tracked){
        const u=model.info.height/980
        const feet=v.project('thighL',-40,938)
        stress.footDrift=Math.max(stress.footDrift,Math.hypot(feet[0]+40,feet[1]-938))
        for(const m of list){
          const {surface:p,nx,ny,base}=m
          if(/^(sclera|depth)/.test(m.id))continue
          const pitch=(nx+1)*2,dy=base[pitch+1]-base[1],dx=base[2]-base[0],area=dx*dy*u*u
          function check(i,j,k){
            const det=((p[j]-p[i])*(p[k+1]-p[i+1])-(p[k]-p[i])*(p[j+1]-p[i+1]))/area
            if(!Number.isFinite(det))throw Error('Bad projection '+m.id)
            if(det<stress.min){stress.min=det;stress.smallest=m.id}
            if(det>stress.max){stress.max=det;stress.largest=m.id}
            stress.triangles++
          }
          for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
            const h=pitch*row+col*2
            check(h,h+2,h+pitch)
            check(h+2,h+pitch+2,h+pitch)
          }
        }
        for(const e of tracked)if(!e.surface.every(Number.isFinite))throw Error(e.id+' invalid')
        stress.frames++
      }
      const quick=new Behavior(sheet,()=>.46)
      for(let j=0;j<330;j++){
        const t=j/60
        const x=t<2.55?.9*Math.sin(6.12*t):t<5?.058*Math.sin(11*t):-.68
        const y=t<2.55?.44*Math.cos(4.6*t):.025
        const f=quick.step(1/60,x,y)
        if(j%3===0){
          const out=model.draw(f,1/20,{inspect:geometry})
          stress.events[f.state]=(stress.events[f.state]||0)+1
          if(j<150&&j%6===0&&f.eyeL>.82&&f.eyeR>.82){
            let v
            model.draw(f,0,{inspect:(...args)=>{v=audit(...args)}})
            stress.visibility.push([j,f.turn.neck,v.L.visible,v.R.visible])
          }
        }
      }
      if(!stress.events.pet||!stress.events.hover||!stress.events.idle||stress.min<=0||stress.footDrift>1e-4)throw Error('Projection or gesture '+JSON.stringify(stress).slice(0,260))
      if(id==='D' && (stress.visibility.length<10 || stress.visibility.some(([, ,l,r])=>!(Math.min(l,r)>.85))))
        throw Error('Gaze lost during fast reversal')
      release(old)
    }
    release(model)
  }
  report.frames=n
  await window.study.complete(report)
}
async function animate({id,n,model,old,Behavior,sheet,trace}){
  const canvas=document.createElement('canvas')
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  const paper='#fbf9f7',plum='#9e3757',ink='#302c3c',grey='#726875'
  const box=(x,y,w,h,colour)=>{c.fillStyle=colour;c.fillRect(x,y,w,h)}
  const label=(str,x,y,size,colour,wt=500,align='left')=>{
    c.fillStyle=colour;c.font=wt+' '+size+'px "Microsoft YaHei",sans-serif'
    c.textAlign=align;c.fillText(str,x,y)
  }
  function show(src,x,y,w,h,top,span){
    const a=src.width,b=src.height,sw=b*span*w/h
    c.drawImage(src,(a-sw)/2,top*b,sw,b*span,x,y,w,h)
  }
  const send=(prefix,j)=>window.study.frame(prefix+'-'+j,canvas.toDataURL('image/webp',.97))
  const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
  for(const segment of ['face','upper','fabric','pet','record']){
    const b=new Behavior(sheet,()=>.46)
    const live=segment==='record',head=segment==='face',pet=segment==='pet'
    const fabric=segment==='fabric'
    const total=live?302:pet?145:head?156:fabric?192:204
    canvas.width=live?900:1440;canvas.height=live?660:900
    c.imageSmoothingQuality='high'
    const cursor=t=>{
      const ramp=(at,d)=>ease((t-at)/d)
      if(pet)return [-.42+.42*ramp(.21,.43)+.049*ramp(1.56,.18)*Math.sin(11*t)+.5*ramp(4.08,.54),.028]
      if(fabric||segment==='upper'){
        const x=-.82+1.64*ramp(.65,.50)-1.64*ramp(2.17,.34)+1.64*ramp(3.12,.46)-1.64*ramp(3.92,.48)+.89*ramp(5.08,.37)
        return [x,.11+.085*Math.sin(2.83*t)-.27*ramp(1.2,.67)+.22*ramp(3.31,.56)]
      }
      const x=-.82+1.64*ramp(.73,.86)-1.64*ramp(2.26,.55)+1.64*ramp(3.36,.59)-.82*ramp(4.36,.6)
      return [x,head?.07:.28-.57*ramp(1.76,.61)+.61*ramp(3.18,.68)]
    }
    const period=fabric?1/60:1/30
    const read=i=>trace.points[Math.max(0,Math.min(trace.points.length-1,i))]
    for(let j=-36;j<total;j++){
      let [x,y]=cursor(Math.max(0,j*period))
      if(live){
        // The clip reveals pose, not raw OS events. The auxiliary springs
        // follow a target estimated a few frames ahead of that measured pose.
        const [neck,,up]=read(j+3)
        const inverse=v=>Math.atanh(Math.max(-.99,Math.min(.99,v)))
        x=inverse(neck/.97)/3.36
        y=inverse(up/.98)/3.58
      }
      if(!fabric)b.step(1/60,x,y)
      const f=b.step(1/60,x,y)
      if(live){
        const [neck,thorax,up]=read(j)
        const [,pelvis]=read(j-1)
        Object.assign(f.turn,{neck,thorax,pelvis,lookUp:up,lift:up,support:read(j-1)[2]})
      }
      old.draw(f,period)
      model.draw(f,period)
      if(j<0)continue
      if(live){
        box(0,0,900,660,paper)
        for(const [i,m] of [old,model].entries()){
          box(i*450,0,450,660,i?'#efedf1':'#f2eeeb')
          show(m.canvas,i*450,0,450,660,.027,.638)
        }
        await send('live',j)
        continue
      }
      box(0,0,1440,900,paper)
      label('莱伊',34,54,35,plum,700);label('/   D  晴湾逐浪',147,53,25,ink,600)
      label(head?'同一输入    /    侧脸、眼角与刘海':pet?'同一输入    /    停留与轻抚':fabric?'半速回放    /    袖带、腰绳与长发':'同一输入    /    肩线与长发',1403,53,24,grey,500,'right')
      for(const [i,m] of [old,model].entries()){
        const xx=34+694*i
        box(xx,86,678,738,i?'#efedf1':'#f2eeeb')
        const span=head?.274:pet?.36:fabric?.442:.685
        show(m.canvas,xx,86,678,738,head?.059:fabric?.176:.012,span)
        label(i?'第六版':'第五版',xx+20,126,23,i?plum:grey,700)
      }
      label(head?'观察远侧眼角、鼻尖、下颌线和脸侧碎发':pet?({pet:'轻抚',hover:'停留',idle:'追视'})[f.state]:fabric?'比较粉绳、袖带和发梢在换向后的收势':'看肩峰的收放、辫梢的延迟和后发的回摆',34,871,21,grey)
      label('指针',1046,871,20,grey)
      box(1112,862,285,2,'#d9ced2');box(1253,856,2,14,'#b4a1a9')
      c.beginPath();c.arc(1254+157*x,863,7,0,2*Math.PI);c.fillStyle=plum;c.fill()
      await send('duet',n++)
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
  ipcMain.handle('settings',async()=>({trace:process.env.RAY_MOVIE?JSON.parse(await fs.readFile(path.join(__dirname,'第五版姿态轨迹.json'),'utf8')):null,outfits:process.env.RAY_OUTFITS||'D',video:!!process.env.RAY_MOVIE}))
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




