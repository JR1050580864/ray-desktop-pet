// Injected into the same isolated renderer as the numeric checks. Only live
// model draws are used here, including the enlarged portrait crops.
module.exports = async function preview(Behavior, puppet, sheet, video) {
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})
  canvas.width=1600; canvas.height=1000
  const colors=['#713747','#332934','#8a7372','#ccab9d']
  const fonts='"Microsoft YaHei UI","Microsoft YaHei",sans-serif'
  const box=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  function text(str,x,y,size,weight=500,col=colors[1],align='left'){
    ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=col
    ctx.font=weight+' '+size+'px '+fonts
    ctx.fillText(str,x,y)
  }
  function fill(){
    // Identical neutral backgrounds for judging both skin and costume colours.
    box(0,0,canvas.width,canvas.height,'#f8f8f8')
    ctx.imageSmoothingQuality='high'
  }
  const models=[]
  for(const id of ['D','E']){
    const target=document.body.appendChild(document.createElement('canvas'))
    const p=await puppet(target,id)
    if(p.info.version!==(id==='D'?9:10)) throw Error('Unexpected driver for '+id)
    models.push(p)
  }
  function paint(time, phase){
    fill()
    for(const [idx,model] of models.entries()){
      const center=idx?1375:225,source=model.canvas
      const shadow=ctx.createRadialGradient(center,0,2,center,0,104)
      shadow.addColorStop(0,'#ae786049');shadow.addColorStop(1,'#bd795100')
      // Both HD figures now share the same ground line.
      ctx.save();ctx.translate(0,949);ctx.scale(1,.135);box(center-110,-110,220,220,shadow);ctx.restore()
      ctx.drawImage(source,center-280,-12,560,1020)
      const x=idx?805:434,w=361,h=401
      ctx.save()
      ctx.beginPath();ctx.roundRect(x,285,w,h,13);ctx.clip()
      box(x,285,w,h,'#ececec')
      const scale=1.06
      const cw=source.width*scale,ch=source.height*scale
      const cy=.182
      ctx.drawImage(source,x+w/2-cw/2,285+h/2-cy*ch,cw,ch)
      ctx.restore()
      text(idx?'E':'D',x,729,23,700,colors[0])
      text(idx?'轻便运动':'晴湾逐浪',x+50,729,25,600)
      text(idx?'五稿高清   ·   D9 校准版':'第九版   ·   参照模型',x,771,18,400,colors[2])
    }
    text('莱伊',800,148,56,700,colors[1],'center')
    text('L I V E 2 D     /     运 行 对 照',800,215,19,600,colors[0],'center')
    box(434,825,732,1,colors[3])
    text(phase,800,869,22,600,colors[0],'center')
    if(time!==null) {
      box(594,919,412,3,'#e5d1c9')
      box(594,919,412*time,3,colors[0])
    } else {
      text('按 4 查看 D，按 5 查看 E 校准版',800,915,18,400,colors[2],'center')
    }
  }
  const input={...sheet,head:{...sheet.head,radius:0}},b=new Behavior(input,()=>.46)
  const curve=[[0,0,0],[.68,0,0],[1.14,-.83,.67],[1.72,-.83,.67],
    [2.27,.83,.67],[2.87,.83,.67],[3.43,.83,-.65],[4.03,.83,-.65],
    [4.6,-.83,-.65],[5.16,-.83,-.65],[5.74,0,0],[6.02,0,0],[6.37,.88,.1],
    [6.78,.88,.1],[7.14,-.88,.1],[7.58,-.88,.1],[7.98,0,.014],[10.79,0,.014],
    [11.13,-.29,.012],[11.49,0,0],[12,0,0]]
  const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
  function cursor(t){
    const i=curve.findIndex(p=>p[0]>=t)
    if(i<1)return [0,0]
    const [a,x,y]=curve[i-1],[z,u,v]=curve[i],r=ease((t-a)/(z-a))
    const touch=.056*ease((t-8.35)/.18)*ease((10.79-t)/.2)*Math.sin(11.4*(t-8.35))
    return [x+(u-x)*r+touch,y+(v-y)*r]
  }
  const frames=video?360:13,states={}
  for(let i=0;i<frames;i++){
    const t=i/30
    if(t>=7.9) input.head.radius=sheet.head.radius
    b.step(1/60,...cursor(t-1/60))
    const frame=b.step(1/60,...cursor(t))
    states[frame.state]=(states[frame.state]||0)+1
    for(const m of models) {
      m.draw({...frame,turn:{...frame.turn}},1/30)
      if(m.gl.getError()) throw Error('Draw failed on frame '+i)
    }
    if(i===12){
      paint(null,'正面待机')
      await window.study.frame('front.png',canvas.toDataURL())
    }
    if(!video)continue
    const phase=frame.state==='pet'?'轻抚头顶':frame.state==='hover'?'悬停回应':
      t<.65?'正面待机':t<5.82?'四角追视':t<7.99?'快速转身与回摆':t<10.7?'靠近头顶':'移开后回正'
    paint((i+1)/frames,phase)
    await window.study.frame('motion-'+i+'.jpg',canvas.toDataURL('image/jpeg',.975))
  }
  if(video&&(!states.pet||!states.hover))throw Error('Missing gesture')
  for(const m of models){m.dispose();m.gl.getExtension('WEBGL_lose_context')?.loseContext();m.canvas.remove()}
  return {states,frames}
}
