const {app,BrowserWindow}=require('electron')
const path=require('node:path')
const fs=require('node:fs/promises')
const out=path.join(__dirname,'..','.tools','v4')
app.setPath('userData',path.join(out,'pageTest'))
app.commandLine.appendSwitch('force-device-scale-factor','1')
app.whenReady().then(async()=>{
  const w=new BrowserWindow({show:false,frame:false,width:1150,height:850,webPreferences:{offscreen:true,nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  await w.loadFile(path.join(__dirname,'..','预览','莱伊-第四版转身对照.html'))
  const state=await w.webContents.executeJavaScript(`(async()=>{
    const click=s=>document.querySelector(s).click()
    const verify=async()=>{
      const a=Array.from(document.images)
      await Promise.all(a.map(im=>im.decode()))
      if(a.length!==3||a.some(im=>im.naturalWidth!==600))throw Error('missing image')
    }
    for(let i=0;i<25;i++) {
      const slide=document.querySelector('input')
      slide.value=i;slide.dispatchEvent(new Event('input'))
      await verify()
    }
    click('#face');click('.keys button:first-child')
    if(!document.querySelector('.strip.close')||document.querySelector('output').textContent!=='−30°')throw Error('select')
    click('#play')
    await new Promise(r=>setTimeout(r,350))
    click('#play')
    if(+document.querySelector('input').value<1)throw Error('animation')
    click('#full');click('.keys button:last-child')
    await verify()
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    return [document.querySelector('output').textContent,document.body.scrollWidth]
  })()`)
  if(state[0]!=='+30°'||state[1]>1150)throw Error('last pose or overflow')
  console.log(state)
  await new Promise(r=>setTimeout(r,1150))
  await fs.writeFile(path.join(out,'verify.png'),(await w.webContents.capturePage()).resize({width:800}).toPNG())
  app.quit()
}).catch(e=>{console.error(e);app.exit(1)})
