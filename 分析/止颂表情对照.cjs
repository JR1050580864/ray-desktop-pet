'use strict'
// Run after 止颂复验.cjs has rendered all three outfits.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process')
const {createHash}=require('node:crypto')
const root=path.resolve(__dirname,'..'),dir=path.join(root,'止颂设定')
const result=path.join(dir,'止颂-表情原稿与模型对照.png')

if(!process.versions.electron){
  const exe=require('../runtime/engine.cjs')()
  spawn(exe,[__filename],{cwd:root,windowsHide:true,stdio:'inherit'})
    .on('error',e=>{console.error(e);process.exitCode=1})
    .on('exit',code=>process.exitCode=code??1)
}else{
  const {app,BrowserWindow}=require('electron')
  const cache=path.join(root,'.tools','zhisong-qa','comparison-session')
  fs.mkdirSync(cache,{recursive:true})
  app.setPath('userData',cache)
  app.whenReady().then(async()=>{
    const {skins}=JSON.parse(fs.readFileSync(path.join(dir,'正式设定.json'),'utf8'))
    const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
    await win.loadURL('about:blank')
    const run=js=>win.webContents.executeJavaScript(js)
    async function load(file,hash){
      const bytes=fs.readFileSync(path.join(dir,file))
      if(hash&&createHash('sha256').update(bytes).digest('hex')!==hash.toLowerCase())
        throw Error('表情原稿与正式设定不一致 '+file)
      await run(`(async()=>{const img=new Image();img.src="data:image/png;base64,${bytes.toString('base64')}";await img.decode();return window.images.push(img)})()`)
    }
    await run('window.images=[]')
    await load('止颂-表情与互动.png')
    const rows=[]
    for(const id of ['A1','A2','B1']){
      const {name,keys,labels,actions,expressions:{file,sha256,regions}}=skins[id]
      if(![keys,labels,actions,regions].every(v=>v.length===6))throw Error(id+' 表情表须有六格')
      await load(file,sha256)
      rows.push({id,name,labels,actions,regions})
    }
    const data=await run('('+compose.toString()+')('+JSON.stringify(rows)+')')
    if(!data.startsWith('data:image/png;base64,'))throw Error('无法生成对照图')
    fs.writeFileSync(result,Buffer.from(data.split(',')[1],'base64'))
    console.log(result)
    app.exit(0)
  }).catch(e=>{console.error(e);app.exit(1)})
}

function compose(rows){
  const [model,...originals]=window.images
  if(model.width!==1812||model.height!==899)throw Error('表情与互动图版尺寸变化，请核对 faceSheet 的裁剪坐标')
  // Match the actual faceSheet portrait pixels exactly. Its first and last
  // columns show neutral and petting, which have no expression-sheet cells.
  const w=211,h=215,gutter=8,pair=2*w+gutter,margin=36,gap=26,step=269,section=592
  const canvas=document.createElement('canvas')
  canvas.width=2*margin+3*pair+2*gap
  canvas.height=90+3*section+margin
  const g=canvas.getContext('2d'),ink='#302427',accent='#235779',muted='#76605b'
  g.imageSmoothingQuality='high'
  g.fillStyle='#faf8f3'
  g.fillRect(0,0,canvas.width,canvas.height)
  function text(value,x,y,size,colour=ink,align='left',weight=600){
    g.fillStyle=colour;g.textAlign=align
    g.font=weight+' '+size+'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif'
    g.fillText(value,x,y)
  }
  text('止颂   /   表情原稿与模型对照',margin,56,32)
  text('每组左图为表情原稿，右图为 Live2D 渲染',canvas.width-margin,55,20,muted,'right',500)
  for(const [i,{id,name,labels,actions,regions}] of rows.entries()){
    const image=originals[i],base=90+i*section
    g.fillStyle='#d8c7bd';g.fillRect(margin,base,canvas.width-2*margin,2)
    text(id,margin,base+39,25,accent)
    text(name,margin+60,base+39,24)
    for(const [j,[sx,sy,sw,sh]] of regions.entries()){
      if(sx<0||sy<0||sw<=0||sh<=0||sx+sw>image.width||sy+sh>image.height)
        throw Error(id+' 第 '+(j+1)+' 格超出原稿')
      const x=margin+j%3*(pair+gap),y=base+90+Math.floor(j/3)*step
      text(labels[j],x,y-13,21,accent)
      text(actions[j],x+pair,y-13,17,muted,'right',400)
      // A2's main figure has two ribbon ends at the outer left of cell 1.
      // On the B1 sheet the neighbouring horns overlap the review boxes.
      const inset=id==='A2'&&j===0?23:0
      const crop=sw-inset
      const scale=Math.min(w/crop,h/sh),dw=crop*scale,dh=sh*scale
      g.save()
      g.translate(x+(w-dw)/2,y+(h-dh)/2)
      g.scale(scale,scale)
      if(id==='B1'){
        // Same seam for each pair, running between the two horn tips.
        const edge=j%2?crop:0,split=[110,118,120][j>>1]
        g.beginPath();g.moveTo(edge,0)
        for(const [u,v] of [[1186,0],[1186,split-5],[1157,split+4],[1157,sh]])
          g.lineTo(u-sx,v)
        g.lineTo(edge,sh);g.closePath();g.clip()
      }
      g.drawImage(image,sx+inset,sy,crop,sh,0,0,crop,sh)
      g.restore()
      g.drawImage(model,83+(j+1)*215,112+i*268,w,h,x+w+gutter,y,w,h)
    }
  }
  return canvas.toDataURL('image/png')
}
