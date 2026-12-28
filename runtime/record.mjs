// Render from both live rigs in fixed time steps. The same behavior instance
// drives both sides. Only the 3D camera angle is added for the turntable.
const paper='#f9f7f4', ink='#2a2634', plum='#963653', grey='#686470', line='#dcd7d9'
const palette=['#ac825b','#4e4653','#8292bc','#5c99ab']
const mellow = x => {x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
function surface(w,h) {
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  const c=el.getContext('2d',{alpha:false,willReadFrequently:true})
  c.imageSmoothingQuality='high'
  return c
}
function fill(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function text(c,s,x,y,size,color=ink,align='left',weight=500,font='Microsoft YaHei'){
  c.textAlign=align
  c.font=weight+' '+size+'px "'+font+'","Microsoft YaHei",sans-serif'
  c.fillStyle=color;c.fillText(s,x,y)
}
function shadow(c,x,y,width) {
  c.save()
  c.translate(x,y)
  c.scale(1,.085)
  const g=c.createRadialGradient(0,0,0,0,0,width)
  g.addColorStop(0,'rgba(67,44,50,.17)')
  g.addColorStop(1,'rgba(67,44,50,0)')
  c.fillStyle=g
  c.fillRect(-width,-width,2*width,2*width)
  c.restore()
}
function draw(c,model,pose,settings,x,y,h,flat) {
  model.draw(pose,1/30,settings)
  const height=flat?h*.95/.927:h*1.009
  const top=y-(flat?(height-h)/2:h*.022)
  shadow(c,x,y+h*.956,h*.144)
  const width=height*model.canvas.width/model.canvas.height
  c.drawImage(model.canvas,x-width/2,top,width,height)
}
function lineup(sheet) {
  const c=surface(1752,1696)
  fill(c,0,0,1752,1696,paper)
  fill(c,0,940,1752,756,'#f0f2f5')
  text(c,'莱伊',56,89,57,plum,'left',700)
  text(c,'四套服饰 · 双路线实机对照',210,86,34,ink,'left',600)
  text(c,'R A Y     /     M O D E L   S T U D Y     0 2',1696,81,21,grey,'right',500,'Georgia')
  fill(c,56,128,1640,2,line)
  for (const [i,key] of Object.keys(sheet.outfits).entries()) {
    const x=368+i*386
    fill(c,x-105,167,9,29,palette[i])
    text(c,key,x-74,193,30,palette[i],'left',700,'Georgia')
    text(c,sheet.outfits[key],x-24,193,29,ink,'left',600)
    if(i>0)fill(c,x-193,159,1,1494,line)
  }
  text(c,'Live2D',48,293,33,plum,'left',700,'Georgia')
  text(c,'分层模型',49,333,21,grey)
  text(c,'3D',48,1025,39,plum,'left',700,'Georgia')
  text(c,'骨骼模型',49,1064,21,grey)
  fill(c,56,940,1640,1,line)
  return c
}
function path(i,t) {
  if(i===0) {
    // A broad first sweep, reverse twice, then hold. The long scarf gets
    // time to overshoot while the feet remain planted.
    const k=mellow(t/.84)-2*mellow((t-1.25)/.63)+2*mellow((t-2.23)/.54)-1.77*mellow((t-3.50)/.68)+.77*mellow((t-4.65)/.87)
    return [.61*k,.21*Math.sin(1.68*t)-.125]
  }
  if(i===1) {
    if(t<.63)return [.30*(1-mellow(t/.63)),.042]
    if(t<2.66)return [.004,.042]
    if(t<5.08)return [.053*Math.sin(9.6*(t-2.66)),.042]
    return [-.36*mellow((t-5.08)/.49),.041-.30*mellow((t-5.08)/.49)]
  }
  if(i===2)return [.51*Math.sin(2.67*t)*mellow(t/.35)*(1-mellow((t-4.76)/.8)),.18*Math.cos(2.04*t)-.115]
  if(t<.76)return [-.42*(1-mellow(t/.76)),.04]
  if(t<1.5)return [0,.04]
  if(t<4.22)return [.054*Math.sin((t-1.5)*8.8),.035+.017*Math.sin(6*t)]
  return [.45*mellow((t-4.22)/.46)-.7*mellow((t-5.10)/.76),.038-.25*mellow((t-4.22)/.72)]
}
function pointer(c,x,y,on) {
  c.save()
  c.strokeStyle=on?'#b22856':'#74495b'; c.lineWidth=1.9
  c.fillStyle='rgba(255,250,252,.46)'
  c.beginPath(); c.arc(x,y,on?10:7,0,2*Math.PI);c.fill();c.stroke()
  c.fillStyle=plum;c.beginPath();c.arc(x,y,2.5,0,2*Math.PI);c.fill()
  c.restore()
}
function layout(c,i,outfit,sheet,chapter,a,b,version) {
  fill(c,0,0,1440,960,paper)
  fill(c,720,97,720,807,version?'#f3f1f0':'#eff1f5')
  fill(c,720,97,1,807,line)
  fill(c,0,96,1440,1,line)
  fill(c,0,904,1440,1,line)
  text(c,'莱伊',47,64,38,plum,'left',700)
  text(c,'/   '+outfit+'    '+sheet.outfits[outfit],160,62,29,ink,'left',600)
  text(c,chapter,1390,61,27,grey,'right',500)
  for(const [side,name] of [a,b].entries()){
    const left=43+720*side
    fill(c,left,125,5,24,side===0&&version?'#a5979c':plum)
    text(c,name,left+17,146,24,side===0&&version?grey:plum,'left',600,'Segoe UI')
  }
}
function timeline(c,part,total,progress) {
  const seg=1380/total
  for (let k=0;k<total;k++){
    const x=39+k*seg
    fill(c,x,930,seg-68,4,line)
    fill(c,x,930,(seg-68)*(part>k?1:part===k?progress:0),4,part===k?plum:palette[k%4])
    text(c,'ABCD'[k%4],x+seg-54,940,21,k===part?plum:grey,'left',700,'Georgia')
  }
}
function renderSide(c,model,f,settings,flat,old,side,zoom,mouse) {
  const m=model.draw(f,1/30,settings)
  const base=796*zoom, factor=flat?(old?1:.95/.927):1.009
  const h=base*factor,w=h*model.canvas.width/model.canvas.height
  const x=360+720*side, top=108-(flat?(h-base)/2:base*.022)-(zoom-1)*20
  c.save();c.beginPath();c.rect(side*720+1,98,719,806);c.clip()
  if(zoom<1.08)shadow(c,x,108+base*.956,base*.144)
  c.drawImage(model.canvas,x-w/2,top,w,h)
  if(mouse){
    const [mx,my]=mouse
    pointer(c,x+mx*base,108-(zoom-1)*20+base*(.168-my),f.state==='pet')
  }
  c.restore()
  return m
}
function portraitSheet(){
  const p=surface(1800,1150)
  fill(p,0,0,1800,1150,paper)
  text(p,'莱伊',48,73,46,plum,'left',700)
  text(p,'Live2D    /    眼神与表情',178,70,31,ink,'left',600)
  text(p,'R A Y    /    0 2',1753,67,23,plum,'right',500,'Georgia')
  fill(p,48,102,1704,1,line)
  text(p,'3D    /    脸型与发束',48,656,32,ink,'left',600)
  fill(p,48,679,1704,1,line)
  return p
}
function crop(p,canvas,index,row,label){
  const x=45+432*index,y=row?695:117,w=canvas.width,h=canvas.height
  const f=row?.29:.304
  p.save();p.beginPath();p.rect(x,y,414,395);p.clip()
  fill(p,x,y,414,395,row?'#eeedf1':'#f2edea')
  p.drawImage(canvas,(w-h*f)/2,h*(row?.032:.017),h*f,h*f*395/414,x,y,414,395)
  p.restore()
  text(p,label,x+207,y+429,23,ink,'center',500)
}
function discard(model) {
  model.dispose()
  model.gl.getExtension('WEBGL_lose_context')?.loseContext()
  model.canvas.remove()
}
export async function record({sheet,solid,puppet,Behavior,canvas,compare}) {
  const board=lineup(sheet), c=surface(1440,960), faces=portraitSheet()
  const solid2=await solid(canvas(),sheet)
  const outfits=Object.keys(sheet.outfits)
  let old
  if(compare){
    const [motion,flat,three]=await Promise.all([import('./v1-motion.mjs'),import('./v1-puppet.mjs'),import('./v1-solid.mjs')])
    old={Behavior:motion.Behavior,puppet:flat.puppet,solid:await three.solid(canvas(),{...sheet,model:'baseline/Ray.glb'})}
  }
  const metrics={fps:30,height:980,unit:'横向位移，归一到高 980 的画布。网格内同一组顶点的平均值。',outfits:{}}
  const steps=compare?8:4
  for(let part=0;part<steps;part++){
    const i=part%4, outfit=outfits[i], turntable=part>=4
    const left=turntable?old.solid:compare?await old.puppet(canvas(),outfit):await puppet(canvas(),outfit)
    const right=turntable || !compare?solid2:await puppet(canvas(),outfit,true)
    const behavior=new Behavior(sheet,()=>.46)
    const baseline=compare?new old.Behavior(sheet,()=>.46):null
    const frames=turntable?120:180
    const settings={outfit,turn:0}
    if(!compare) {
      const idle=new Behavior(sheet).step(1/30,0,0)
      draw(board,left,idle,settings,368+i*386,210,716,true)
      draw(board,right,idle,settings,368+i*386,946,716,false)
    }
    for(let n=0;n<frames;n++){
      const t=n/30
      const [mx,my]=turntable?[.31*Math.sin(t*2),.085*Math.sin(t*3)-.035]:path(i,t)
      const f=behavior.step(1/30,mx,my)
      const prior=compare?baseline.step(1/30,mx,my):f
      let zoom=1
      if(turntable){
        settings.turn=i===1?360*mellow((t-.25)/3.55):[31,0,23,-30][i]*Math.sin(t*Math.PI/2)
        zoom=i===0||i===2?1+1.17*(1-mellow((t-2.04)/1.6)):1
      }else{
        if(i===1)zoom=1+1.32*mellow(t/.79)*(1-mellow((t-5.06)/.91))
        if(i===3)zoom=1+.49*mellow(t/.77)*(1-mellow((t-4.27)/.96))
        settings.turn=compare?0:i===2?360*mellow((t-.55)/4.86):i===3?23*Math.sin(t*Math.PI/3):0
      }
      const prefix=turntable?'3D':'Live2D'
      const label=turntable?['头灯、卷发与围巾','侧面轮廓与夹克','镜框、花辫与裙褶','罩衫与双层荷叶边'][i]:
        ['转头与发尾回摆','停留、眨眼与摸头',compare?'换向与裙摆惯性':'裙摆与三维转身','耳尖回弹与松手恢复'][i]
      layout(c,i,outfit,sheet,label,compare?prefix+'   初版':'Live2D',compare?prefix+'   第二版':'3D',compare)
      const mouse=!turntable && (i===1||i===3) && Math.hypot(mx,my)<.078?[mx,my]:null
      renderSide(c,left,prior,settings,!turntable,compare,0,zoom,mouse)
      if(!compare && i===1){
        const cols=[8,47,67,142], idx=cols.indexOf(n)
        if(idx!==-1)crop(faces,left.canvas,idx,0,['跟随视线','头顶停留','带笑眨眼','轻抚'][idx])
      }
      renderSide(c,right,f,settings,compare&&!turntable,false,1,zoom,mouse)
      if(!compare && n===(i===1?42:13))crop(faces,right.canvas,i,1,outfit+'  '+sheet.outfits[outfit])
      timeline(c,part,steps,(n+1)/frames)
      if(n===(i===1?43:65) || (i===1&&n===140))
        await pet.proof((compare?'version':'sample')+'-'+part+'-'+n,c.canvas.toDataURL())
      await pet.frame(c.getImageData(0,0,1440,960).data.buffer)
    }
    if(!turntable){
      if(compare){
        metrics.outfits[outfit]={v1:left.meter.summary(),v2:right.meter.summary()}
        discard(right)
      }
      discard(left)
    }
  }
  if(compare)await pet.proof('metrics',metrics)
  else{
    await pet.proof('comparison',board.canvas.toDataURL())
    await pet.proof('reactions',faces.canvas.toDataURL())
  }
  await pet.frame(null)
}
