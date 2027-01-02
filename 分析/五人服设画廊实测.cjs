const fs=require('fs'),path=require('path'),{spawn}=require('child_process')
if(!process.versions.electron){
 spawn(require('../runtime/engine.cjs')(),[__filename],{stdio:'inherit',windowsHide:true}).on('exit',c=>process.exitCode=c??1)
}else{
 const {app,BrowserWindow}=require('electron')
 const work=path.resolve(__dirname,'../.tools/offline-gallery-test')
 fs.mkdirSync(work,{recursive:true})
 app.setPath('userData',work)
 app.commandLine.appendSwitch('force-device-scale-factor','1')
 app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1370,height:988,show:false,webPreferences:{backgroundThrottling:false}})
 const wc=win.webContents,run=s=>wc.executeJavaScript(s)
 wc.on('console-message',(e,...args)=>{if((e.level==='error'||args[0]>1)&&e.message)console.warn(e.message)})
 await win.loadFile(path.resolve(__dirname,'../预览/五人Live2D/index.html'))
 const screen=async filename=>{
  await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
  await new Promise(r=>setTimeout(r,850))
  wc.invalidate()
  await new Promise(r=>setTimeout(r,250))
  fs.writeFileSync(path.join(work,filename+'.png'),(await wc.capturePage()).toPNG())
 }
 await screen('offline-gallery')
 console.log(await run('[current.base,el("movie").currentTime,el("movie").readyState,el("movie").error?.message]'))
 const results=await run('('+check.toString()+')()')
 if(results.poses!==33||results.videos!==33||results.expressions!==198)throw Error('Incomplete replay')
 console.log(results)
 await screen('offline-gallery-last')
 if(!(await run("current.base==='Phantom/E1'&&mode==='PhantomE1_06'")))throw Error('Unexpected navigation')
 fs.writeFileSync(path.resolve(__dirname,'../预览/五人Live2D/画廊实测.json'),JSON.stringify(results,null,2)+'\n')
 app.exit(0)
 }).catch(err=>{console.error(err);app.exit(1)})
}
async function check(){
 const verify=(ok,m)=>{if(!ok)throw Error(current.base+' '+m)}
 let expressions=0,poses=0,videos=0
 const loadImage=async url=>{const pic=new Image();pic.src=url;await pic.decode();verify(pic.naturalWidth>0,url)}
 for(const [i,op] of names.entries()){
  el('people').children[i].click()
  for(const [id,item] of Object.entries(data[op].skins)){
   el('choose').value=id
   el('choose').dispatchEvent(new Event('change'))
   verify(el('choose').value===id&&current===item,'wrong skin')
   const movie=el('movie')
   await new Promise((r,j)=>{
    movie.onloadeddata=r
    movie.onerror=()=>j(Error(movie.error?.message))
    setTimeout(()=>j(Error('timeout '+movie.src)),5000)
   })
   verify(movie.duration===8&&!movie.hidden,'clip')
   videos++
   await loadImage(el('art').href)
   await loadImage(item.base+'-expressions.png')
   for(const a of el('refs').children)await loadImage(a.href)
   for(const b of [...el('modes').children].slice(1).concat([...el('faces').children])){
    b.click()
    const pic=el('still')
    await pic.decode()
    verify(!pic.hidden&&pic.src===el('zoom').href&&pic.naturalHeight>800,b.dataset.mode)
    if(b.parentElement.id==='faces')expressions++
   }
   poses++
  }
 }
 el('next').click();verify(current.base==='Thorns/A1','next')
 el('prev').click();verify(current.base==='Thorns/E1','prev')
 el('background').click();verify(el('stage').className==='pale','background')
 select('Phantom','E1');el('faces').children[5].click()
 await el('still').decode()
 await loadImage(el('art').href)
 verify(el('still').getBoundingClientRect().height>0,'no stage image')
 const reel=document.createElement('video')
 reel.muted=true
 await new Promise((r,j)=>{
  reel.onloadedmetadata=r
  reel.onerror=()=>j(Error(reel.error?.message))
  reel.src=el('people').querySelector('a').href
 })
 verify(Math.abs(reel.duration-88)<.05,'reel duration '+reel.duration)
 return {poses,expressions,videos,reelSeconds:reel.duration}
}
