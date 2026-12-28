// Two independent experiments: a measured cursor trace from the desktop,
// and fully controlled sweeps with matching input across software revisions.
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
function target(k,t){
  const ramp=(at,span)=>ease((t-at)/span)
  if(k===0)return [-.69+1.38*ramp(.62,.43)-1.38*ramp(2.04,.32)+1.38*ramp(3.03,.32)-.69*ramp(4.53,.61),.135]
  if(k===1)return [.115-.23*ramp(3.12,.79),.49-.99*ramp(.78,.63)+1.04*ramp(2.22,.55)-.94*ramp(3.56,.63)+.36*ramp(4.92,.51)]
  if(k===2)return [.62*Math.sin(3.35*t)*ramp(.12,.54)*(1-ramp(4.54,.82)),.22*Math.cos(2.24*t)-.113]
  if(t<.71)return [-.52*(1-ramp(0,.71)),.04]
  if(t<2.68)return [.008,.04]
  if(t<5.08)return [.056*Math.sin(8.8*(t-2.68)),.039+.008*Math.cos(5*t)]
  return [.44*ramp(5.08,.48),.041-.32*ramp(5.08,.48)]
}
const paper='#f8f6f3',ink='#252d3d',plum='#9f3453',grey='#656270'
function surf(w,h){
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  const ctx=el.getContext('2d',{alpha:false,willReadFrequently:true})
  ctx.imageSmoothingQuality='high'
  return ctx
}
function rect(c,x,y,w,h,fill){c.fillStyle=fill;c.fillRect(x,y,w,h)}
function label(c,s,x,y,size,color=ink,weight=500,align='left'){
  c.fillStyle=color;c.textAlign=align
  c.font=weight+' '+size+'px "Microsoft YaHei",sans-serif'
  c.fillText(s,x,y)
}
function show(c,image,x,y,w,h,top,span){
  const a=image.width,b=image.height,srcW=span*b*w/h
  c.drawImage(image,(a-srcW)/2,top*b,srcW,span*b,x,y,w,h)
}
function panel(c,source,rev,x,z,pose,mx,my,gesture){
  const k=x+360, h=786
  c.save();c.beginPath();c.rect(x,102,720,h);c.clip()
  rect(c,x,102,720,h,rev?'#efeef2':'#f2efeb')
  const span=.955/z, top=.018
  show(c,source,x,102,720,h,top,span)
  if(gesture && Math.hypot(mx,my)<.092){
    const cx=k+h*mx/span, cy=102+h*(.168-my-top)/span
    c.beginPath();c.arc(cx,cy,pose.state==='pet'?11:8,0,Math.PI*2)
    c.lineWidth=2;c.strokeStyle=plum;c.stroke();c.fillStyle='#ffffff66';c.fill()
  }
  rect(c,x+35,132,5,23,rev?plum:'#9b9295')
  label(c,rev?'第三版':'第二版',x+54,154,24,rev?plum:grey,600)
  c.restore()
}
function stamp(c,image,idx,row){
  const x=42+idx*414,y=155+row*635
  rect(c,x,y,398,612,row?'#efedf1':'#f1eeeb')
  show(c,image,x,y,398,612,.014,.651)
  if(idx===0)label(c,row?'第三版':'第二版',x+13,y+42,23,row?plum:grey,600)
}
function release(model){
  model.dispose();model.gl.getExtension('WEBGL_lose_context')?.loseContext()
  model.canvas.remove()
}
export async function replay({sheet,Behavior,puppet,canvas,trace}){
  if(trace){
    const model=await puppet(canvas(),'D'), b=new Behavior(sheet,()=>.46)
    const {points,origin,height,delay=0}=trace
    const read=i=>points[Math.min(points.length-1,Math.max(0,i))]
    for(let n=-30;n<points.length;n++){
      const k=n-delay,j=Math.floor(k),f=k-j,l=read(j),r=read(j+1)
      const x=(l[0]+(r[0]-l[0])*f-origin[0])/height,y=(origin[1]-l[1]-(r[1]-l[1])*f)/height
      b.step(1/60,x,y)
      const pose=b.step(1/60,x,y)
      model.draw(pose,1/30)
      if(n>=0)await pet.proof(String(n),model.canvas.toDataURL())
    }
    release(model)
    return
  }
  const old=await import('./v2/puppet.mjs'), prior=await import('./v2/motion.mjs')
  const c=surf(1440,960), proof=surf(1724,1450)
  rect(proof,0,0,1724,1450,paper)
  label(proof,'莱伊    /    转向与俯仰',45,70,39,plum,700)
  label(proof,'同一指针轨迹 · 实时渲染定格',1678,67,23,grey,500,'right')
  for(let i=0;i<4;i++)label(proof,['左转','右转','抬头','低头'][i],241+414*i,135,26,ink,600,'center')
  for(const [part,id] of [...'DACB'].entries()){
    const a=await old.puppet(canvas(),id), b=await puppet(canvas(),id)
    const v2=new prior.Behavior(sheet,()=>.46), v3=new Behavior(sheet,()=>.46)
    const chapter=['左右换向    /    肩、腰与重心','上下追视    /    抬头与俯身','连续折返    /    发丝与裙摆','停留与轻抚    /    眼神与表情'][part]
    for(let n=-19;n<180;n++){
      const t=n/30,[x,y]=target(part,Math.max(0,t))
      const before=v2.step(1/30,x,y),after=v3.step(1/30,x,y)
      a.draw(before,1/30); b.draw(after,1/30)
      if(n<0)continue
      if(part===3 && n>=10 && n<100){
        const duo=surf(888,444)
        rect(duo,0,0,444,444,'#f2efeb')
        rect(duo,444,0,444,444,'#efeef2')
        show(duo,a.canvas,0,0,444,444,.068,.239)
        show(duo,b.canvas,444,0,444,444,.068,.239)
        await pet.proof('expression-'+(n-10),duo.canvas.toDataURL())
      }
      rect(c,0,0,1440,960,paper)
      label(c,'莱伊',47,67,40,plum,700);label(c,'/    '+id+'   '+sheet.outfits[id],163,65,29,ink,600)
      label(c,chapter,1392,64,27,grey,500,'right')
      const z=[1.31,1.42,1,2.4][part]
      panel(c,a.canvas,0,0,z,before,x,y,part===3)
      panel(c,b.canvas,1,720,z,after,x,y,part===3)
      if(part<2 && (n===12 || n===(part===0?57:59))){
        const idx=part*2+(n===12?0:1)
        stamp(proof,a.canvas,idx,0);stamp(proof,b.canvas,idx,1)
      }
      if([12,44,55,72,105,143].includes(n))await pet.proof('turn-'+id+'-'+n,c.canvas.toDataURL())
      label(c,part===1?'视线上下':'指针左右',45,936,22,grey)
      rect(c,178,925,288,3,'#cbc5c8')
      rect(c,321,920,2,13,'#9c969c')
      const p=part===1?-y:x
      c.beginPath();c.arc(322+189*p,926,7,0,Math.PI*2);c.fillStyle=plum;c.fill()
      for(let j=0;j<4;j++){
        const pos=554+j*214
        label(c,'DACB'[j],pos,935,21,j===part?plum:grey,600)
        rect(c,pos+29,925,163,4,'#d7d2d0')
        rect(c,pos+29,925,163*(j<part?1:j===part?(n+1)/180:0),4,plum)
      }
      await pet.frame(c.getImageData(0,0,1440,960).data.buffer)
    }
    release(a);release(b)
  }
  await pet.proof('turnsheet',proof.canvas.toDataURL())
  await pet.frame(null)
}
