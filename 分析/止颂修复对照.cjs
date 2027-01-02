'use strict'
// Run after 止颂复验.cjs has rendered all three outfits.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process')
const root=path.resolve(__dirname,'..'),dir=path.join(root,'止颂设定')
const result=path.join(dir,'止颂-建模修复对照.png')

if(!process.versions.electron){
  const exe=require('../runtime/engine.cjs')()
  spawn(exe,[__filename],{cwd:root,windowsHide:true,stdio:'inherit'})
    .on('error',e=>{console.error(e);process.exitCode=1})
    .on('exit',code=>process.exitCode=code??1)
}else{
  const {app,BrowserWindow}=require('electron')
  const cache=path.join(root,'.tools','zhisong-qa','audit-session')
  fs.mkdirSync(cache,{recursive:true})
  app.setPath('userData',cache)
  app.whenReady().then(async()=>{
    const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
    await win.loadURL('about:blank')
    const run=js=>win.webContents.executeJavaScript(js)
    async function load(file){
      const bytes=fs.readFileSync(file)
      await run(`(async()=>{const img=new Image();img.src="data:image/png;base64,${bytes.toString('base64')}";await img.decode();return window.images.push(img)})()`)
    }
    await run('window.images=[]')
    // Locations on the signed plates, in original pixels. Always compare
    // actual WebGL frames, including motion, at identical alignment and scale.
    const rows=[
      ['A1','front',157,115,83,82,'剑柄亮面'],
      ['A1','front',125,351,103,80,'剑身包布'],
      ['A1','right',179,282,134,124,'右转时的交叉饰带'],
      ['A1','front',251,129,137,93,'两侧发尖与领口'],
      ['A2','front',330,373,115,102,'双手握柄'],
      ['A2','front',478,224,129,110,'剑首与腰带'],
      ['A2','front',283,59,120,92,'耳角间隙'],
      ['A2','left',444,35,148,130,'转身时的肩带'],
      ['B1','front',231,307,114,109,'夹克白袖'],
      ['B1','front',55,147,112,83,'肩线外缘'],
      ['B1','left',166,83,163,103,'转头时的发梢'],
      ['B1','turn-25',317,424,137,111,'折返时的红色袖带']
    ]
    for(const row of rows){
      const [id,key]=row
      const rig=require('../Live2D/Zhisong'+id+'/rig.json')
      row[2]-=rig.origin[0];row[3]-=rig.origin[1]
      const name=id+'-'+key+'.png'
      await load(path.join(root,'.tools','five-defects','before','Zhisong',name))
      await load(path.join(root,'.tools','zhisong-qa',name))
    }
    const data=await run('('+compose.toString()+')('+JSON.stringify(rows)+')')
    fs.writeFileSync(result,Buffer.from(data.split(',')[1],'base64'))
    console.log(result)
    app.exit(0)
  }).catch(e=>{console.error(e);app.exit(1)})
}
function compose(rows){
 const c=document.createElement('canvas')
 c.width=1620;c.height=92+362*6
 const g=c.getContext('2d')
 g.fillStyle='#faf8f3';g.fillRect(0,0,c.width,c.height)
 const text=(s,x,y,n,colour='#19293f')=>{
   g.fillStyle=colour;g.font='600 '+n+'px "Microsoft YaHei UI",sans-serif';g.fillText(s,x,y)
 }
 text('止颂   /   建模修复对照',40,56,32)
 text('两侧取自同一动作帧，按相同比例放大',1198,54,20,'#41566d')
 for(const [i,[id,key,x,y,w,h,label]] of rows.entries()){
   const left=40+(i%2)*787,top=94+362*Math.floor(i/2)
   text(id+'    '+label,left,top+26,23,'#235779')
   text('修复前',left+310,top+26,19,'#806454')
   text('修复后',left+686,top+26,19,'#235779')
   const k=Math.max(372/w,297/h)
   const sw=372/k,sh=297/k
   for(let j=0;j<2;j++){
     const d=left+j*378
     g.fillStyle=[3,6,10].includes(i)?'#191b2a':'#16cabb'
     g.fillRect(d,top+43,372,297)
     g.drawImage(window.images[i*2+j],x+(w-sw)/2,y+(h-sh)/2,sw,sh,d,top+43,372,297)
   }
 }
 return c.toDataURL()
}
