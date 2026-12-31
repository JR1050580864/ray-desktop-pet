// Compare the archived E2-4 and current E-4 neutral framebuffers.
// Use one crop and one sampling method for both columns. No per-image fitting.
module.exports = function detail(previous,current) {
  const canvas=document.createElement('canvas')
  canvas.width=1400
  canvas.height=1312
  const ctx=canvas.getContext('2d',{alpha:false})
  const ink='#352b30', berry='#923a57', gray='#77696d'
  function box(x,y,w,h,color) {
    ctx.fillStyle=color
    ctx.fillRect(x,y,w,h)
  }
  function label(str,x,y,size,color,weight=400,align='left'){
    ctx.fillStyle=color
    ctx.font=weight+' '+size+'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif'
    ctx.textAlign=align
    ctx.textBaseline='middle'
    ctx.fillText(str,x,y)
  }
  box(0,0,1400,1312,'#faf8f7')
  label('莱伊    /    E 轻便运动',64,71,40,ink,700)
  label('Live2D    ·    五稿原版与 D9 校准版',1336,74,25,berry,500,'right')
  box(64,121,1272,1,'#dacdca')
  for (const [i,image] of [previous,current].entries()) {
    if(image.width!==990||image.height!==1800)throw Error('Unexpected size for '+(i?'E':'E2')+'-4.png')
    const x=64+648*i
    label(i?'高清校准版':'原版',x,171,29,i?berry:ink,700)
    label(i?'750 × 1470':'500 × 980',x+624,171,25,gray,500,'right')
    box(x,214,624,1004,'#ecebed')
    ctx.imageSmoothingEnabled=true
    ctx.imageSmoothingQuality='low'
    ctx.drawImage(image,339,164,312,502,x,214,624,1004)
  }
  label('同一正面姿态，画面局部等比放大 2 倍',64,1263,21,gray)
  label('桌宠受控渲染    /    990 × 1800',1336,1263,21,gray,400,'right')
  return canvas
}
