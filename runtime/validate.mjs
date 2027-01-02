import { operatorFor, outfitsFor } from './wardrobe.mjs'

function sample(model) {
  const {canvas,gl}=model, w=canvas.width, h=canvas.height
  const data=new Uint8Array(w*h*4)
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
  let x0=w,y0=h,x1=0,y1=0,count=0
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if (data[(y*w+x)*4+3]<50) continue
    count++
    x0=Math.min(x0,x);x1=Math.max(x1,x)
    y0=Math.min(y0,h-1-y);y1=Math.max(y1,h-1-y)
  }
  if (count<w*h*.04 || count>w*h*.81) throw Error('模型透明度或覆盖面积异常 ' + count)
  return {bounds:[x0,y0,x1,y1],coverage:+(count/(w*h)).toFixed(4),data}
}
export async function validate({sheet,select,Behavior,only}) {
  const report = {}
  const modes = only ? [only] : ['2D','3D']
  const operators = ['Ray',...Object.keys(sheet.operators ?? {})]
  for(const mode of modes) for(const operator of operators) for(const outfit of Object.keys(outfitsFor(sheet,mode,operator))) {
    const id = [mode,operator==='Ray'?'':operator,outfit].filter(Boolean).join('-')
    const model = await select(mode,outfit,operator)
    const state = {mode, operator, outfit, turn:0}
    const profile=operatorFor(sheet,operator,outfit)
    const behavior = new Behavior({...sheet,head:profile.head},()=>.4)
    let f
    function advance(frames,xy) {
      for(let i=0; i<frames;i++) f=behavior.step(1/30,...xy(i/30))
    }
    const shots = {}
    let original
    async function snap(pose,override={}) {
      if(['lemuen','humus','marcille','yao','dagda','lutuo','zhisong','meila','ensemble-pose','phantom'].includes(profile.driver) && ['hover','pet'].includes(pose) && f.state!==pose)
        throw Error(id+' '+pose+' 未触发，当前状态 '+f.state)
      const props = {...f,...override}
      for(let i=0;i<4;i++) model.draw(props,1/30,state)
      const {bounds,coverage,data} = sample(model)
      if(!original) original=data
      let changed=0
      for(let i=0;i<data.length;i+=4) if (Math.abs(data[i]-original[i])+Math.abs(data[i+3]-original[i+3])>14)changed++
      shots[pose] = {state:f.state,bounds,coverage,changed}
      if (pose !== 'front' && changed < 20) throw Error(id+' '+pose+' 姿态未变化')
      await pet.proof(id+'-'+pose,model.canvas.toDataURL())
    }
    // Work from the rendered image within the same paint cycle, before
    // the WebGL backbuffer is released. The test never edits source art.
    async function portrait(pose,override={}) {
      model.draw({...f,...override},1/30,state)
      const c=document.createElement('canvas')
      c.width=620;c.height=612
      const w=model.canvas.width,h=model.canvas.height
      const ctx=c.getContext('2d')
      ctx.fillStyle='#f6f3f0';ctx.fillRect(0,0,c.width,c.height)
      if(['amiya','lemuen','humus','marcille','yao','dagda','lutuo','zhisong','meila','ensemble-pose','phantom'].includes(profile.driver)){
        const span=Math.min(w,h*profile.aspect), tall=span/profile.aspect
        const side=tall*profile.head.radius*3.7
        ctx.drawImage(model.canvas,(w-span)/2+profile.head.x*span-side/2,(h-tall)/2+profile.head.y*tall-.89*tall*profile.head.radius,side,side,0,0,620,612)
      }else ctx.drawImage(model.canvas,(w-h*.36)/2,h*.006,h*.36,h*.355,0,0,620,612)
      await pet.proof(id+'-face-'+pose,c.toDataURL())
    }
    advance(3,()=>[0,0])
    await snap('front',{yaw:0,pitch:0,roll:0,gazeX:0,gazeY:0})
    await portrait('front')
    advance(30,()=>[.62,.49])
    await snap('gaze')
    await portrait('gaze')
    await snap('blink',{eyeL:0,eyeR:0})
    advance(30,()=>[0,.02])
    await snap('hover')
    await portrait('hover')
    advance(62,t=>[.05*Math.sin(t*3*Math.PI),.012])
    await snap('pet')
    await portrait('pet')
    if (mode === '3D') {
      advance(40,()=>[0,0])
      for(const angle of [35,90,180]) {
        state.turn=angle
        await snap('angle'+angle,{yaw:0,pitch:0,roll:0,gazeX:0,gazeY:0})
      }
    }
    report[id]={...model.info,shots}
  }
  if(!only) {
    const first = await select('2D','A')
    first.draw(new Behavior(sheet).step(1/30,0,0),1/30,{mode:'2D',outfit:'A',turn:0})
    sample(first)
  }
  await pet.proof('report',report)
}
