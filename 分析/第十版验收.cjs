// Run this as a separate Electron process. Never connects to the live pet.
// Each sample starts from the same cloth, expression and breathing state.
const path=require('node:path'),fs=require('node:fs/promises')
const {app,protocol,BrowserWindow,ipcMain}=require('electron')
const root=path.resolve(__dirname,'..'),work=path.join(root,'.tools','v10')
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
  const [{Behavior},{puppet},baseline,sheet]=await Promise.all([
    import('./motion.mjs'),import('./puppet10.mjs'),import('./puppet9.mjs'),
    fetch('/shared/ray.json').then(r=>r.json())
  ])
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

  const results={}
  const frame=document.createElement('canvas'),c=frame.getContext('2d',{alpha:false})
  frame.width=990;frame.height=1800
  const samples=[[-1,1],[0,1],[1,1],[-1,0],[0,0],[1,0],[-1,-1],[0,-1],[1,-1],[0,0],[0,0]]
  for(const id of 'ABCD'){
    const old=await baseline.puppet(mount(),id),model=await puppet(mount(),id)
    if(model.info.version!==(id==='D'?9:10))throw Error('Version '+id)
    const report=results[id]={samples:[],version:model.info.version,meshes:model.info.meshes}
  // Fraction of the visible iris region covered by the actual hair passes.
  function audit(list,v,tracked,{p,rig}){
    const gl=p.gl,u=p.height/980,raw=rig.draw
    const clear=()=>{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.SCISSOR_TEST);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.SCISSOR_TEST)}
    // Sample actual amethyst on the final framebuffer before clearing it.
    const xy={};const [tx,ty,bx,by]=p.transform
    for(const [i,side] of ['L','R'].entries()){
      const [x,y]=v.face9.pupils[i]
      const X=(1+bx+tx*(p.width/2+x*u))*gl.drawingBufferWidth*.5
      const Y=(1+by+ty*y*u)*gl.drawingBufferHeight*.5
      const scale=tx*u*gl.drawingBufferWidth*.5, r=Math.ceil(scale*7.5)
      const data=new Uint8Array(16*r*r),x0=Math.floor(X)-r,y0=Math.floor(Y)-r
      gl.readPixels(x0,y0,2*r,2*r,gl.RGBA,gl.UNSIGNED_BYTE,data)
      let sx=0,sy=0,cnt=0
      for(let row=0;row<2*r;row++)for(let col=0;col<2*r;col++){
        const j=(row*2*r+col)*4
        const red=data[j],green=data[j+1],blue=data[j+2]
        if(blue-red>9 && blue-green>15 && green>43 && red>40){
          cnt++;sx+=(col+x0+.5-X)/scale;sy-=(row+y0+.5-Y)/scale
        }
      }
      xy[side]=cnt?{cx:x+sx/cnt,cy:y+sy/cnt,count:cnt}:null
    }
    clear()
    for(const name of ['templeL','templeR','hairFrontL','hairFrontR','wispL','wispR','fringe','accessory','curlL','curlR','threadL','threadR','featherL','featherR'])
      if(rig.parts[name])raw(name)
    const [sx,sy,ox,oy]=p.transform,W=gl.drawingBufferWidth,H=gl.drawingBufferHeight
    const get=([x,y])=>[(1+ox+sx*(p.width/2+x*u))*W/2,(1+oy+sy*y*u)*H/2]
    const q={}
    for(const [i,side] of ['L','R'].entries()){
      const [x,y]=get(v.face9.pupils[i]),r=Math.ceil(7*sx*u*W/2),h=r*2
      const left=Math.floor(x-r),bot=Math.floor(y-r)
      const buf=new Uint8Array(h*h*4);gl.readPixels(left,bot,h,h,gl.RGBA,gl.UNSIGNED_BYTE,buf)
      let n=0,covered=0
      for(let j=0;j<h;j++)for(let k=0;k<h;k++){
        if(((left+k+.5-x)/(r*.65*v.face9.sockets[i].w))**2+((bot+j+.5-y)/(r*.49))**2<=1){
          n++;covered+=buf[(j*h+k)*4+3]/255
        }
      }
      q[side]={x,y,visible:1-covered/n,ink:xy[side]}
    }
    clear()
    return q
  }

    for(const [idx,[x,y]] of samples.entries()){
      const f=pose(x,y)
      if(idx===9)Object.assign(f,{hover:1,rose:1,mouth:.78,smile:.85,blush:.73})
      if(idx===10)Object.assign(f,{pet:1,eyeL:0,eyeR:0,mouth:.57,smile:1,blush:1})
      let image
      for(const m of [old,model]){
        m.draw({...f,time:.2},0)
        for(let k=0;k<3;k++)m.draw(f,1/60)
        const stats=m.draw(f,1/60)
        c.fillStyle='#f5f1ef';c.fillRect(0,0,990,1800)
        c.drawImage(m.canvas,0,0,990,1800)
        const data=frame.toDataURL('image/webp',.98)
        if(id==='D'){
          const pixels=c.getImageData(0,0,990,1800).data
          if(m===old)image=pixels
          else{
            let sum=0,max=0
            for(let i=0;i<pixels.length;i++){
              const d=Math.abs(pixels[i]-image[i]);sum+=d;max=Math.max(d,max)
            }
            if(max>3||sum>990*1800*.01)throw Error('D9 render regression '+idx)
            ;(report.pixelDelta??=[]).push({idx,mean:sum/(990*1800*3),max})
          }
        }
        if(m===model||id!=='D')await window.study.frame(id+(m===old?'old':'new')+'-'+idx,data)
        if(m===old&&id==='D')m.draw(f,0,{inspect:(...args)=>{audit(...args)}})
        if(m===model){
          let coverage
          m.draw(f,0,{inspect:(...args)=>{coverage=audit(...args)}})
          report.samples.push({x,y,...stats.face,coverage})
          if(idx<9&&Object.values(coverage).some(k=>!k.ink||k.visible<.91))throw Error('Eye occluded: '+id+' '+idx)
          if(m.gl.getError())throw Error('GL '+id)
        }
      }
    }
    if(id!=='D'){
      const stress=report.stress={min:1,max:1,footDrift:0,frames:0,triangles:0,events:{},visibility:[]}
      function geometry(list,v,tracked){
        const u=model.info.height/980
        const feet=v.project('legL',-40,938)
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
        const y=t<2.55?.89*Math.cos(4.6*t):.025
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
      console.log(id,stress.min,stress.smallest,stress.max,stress.largest)
      if(stress.min<=.08||stress.visibility.length<10||stress.visibility.some(([,,l,r])=>Math.min(l,r)<.81)||!stress.events.pet||!stress.events.hover||!stress.events.idle||stress.footDrift>1e-4)
        throw Error('Projection or gesture '+JSON.stringify(stress).slice(0,260))
    }
    release(old);release(model)
  }
  await window.study.complete(results)
}
async function main(){
  await fs.mkdir(work,{recursive:true})
  const pre=path.join(work,'preload.cjs')
  await fs.writeFile(pre,"const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('study',Object.fromEntries(['frame','complete','fail'].map(id=>[id,(...a)=>ipcRenderer.invoke(id,...a)])))")
  protocol.handle('study',serve)
  const win=new BrowserWindow({width:660,height:1200,enableLargerThanScreen:true,frame:false,show:false,webPreferences:{preload:pre,nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',ev=>ev.preventDefault())
  win.webContents.on('console-message',d=>{if(d.level==='error') console.error(d.message)})
  ipcMain.handle('frame',async(e,key,data)=>{
    if(!/^[A-Za-z]+-\d+$/.test(key))throw Error('Unexpected name')
    await fs.writeFile(path.join(work,key+'.webp'),Buffer.from(data.split(',')[1],'base64'))
  })
  ipcMain.handle('fail',(_,msg)=>{console.error(msg);app.exit(1)})
  ipcMain.handle('complete',async(_,data)=>{
    await fs.writeFile(path.join(work,'qa.json'),JSON.stringify(data,null,2))
    console.log('Measured', Object.keys(data))
    app.exit(0)
  })
  setTimeout(()=>{console.error('Timeout');app.exit(1)},360000).unref()
  await win.loadURL('study://ray/runtime/preview.html')
}
app.whenReady().then(main).catch(err=>{console.error(err);app.exit(1)})
