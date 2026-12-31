'use strict'

// Coordinates are on the approved 1024 × 1536 sheet. L/R identify screen
// sides here, while the PSD detector uses the character's anatomical sides.
const eyes = {
  L: {
    cx:486.6, cy:214.5, closed:219.5,
    brow:[478,196.7,481,197,485,197.8,488,198.7,491,199.6],
    zone:[464,211,468,210,472,206,476,205,478,201,482,201,486,202,490,203,493,204,497,209,501,213,503,216],
    floor:[464,212,468,213,470,216,472,220,477,222,481,223,486,224,492,224,498,222,503,217],
    upper:[471,213,474,211.4,477,210,481,209.5,485,209.9,489,211.1,493,212.8,496,214,500,216.5],
    lower:[471,213,474,216,477,219.4,481,221.4,486,222.3,490,222,495,220.9,500,216.5],
    // Traced left/right iris rims as functions of artwork row. The lower
    // glint in the source is partly covered by the lower waterline.
    inner:[205,486,206,490,208,493,211,495.35,216,495.8,218,494.8,220,493.5,221,492.2,222,490.5,223,486.5],
    outer:[205,486,206,482,208,479.6,211,478.2,214,478.6,216,479.2,218,480,220,481.5,222,483.6,223,486.5]
  },
  R: {
    cx:546.3, cy:213.8, closed:218.6,
    brow:[534,200.9,537,200.2,540,199.4,544,197.7,547,196.6,550,195.9,552,195.4],
    zone:[530,216,533,211,534,206,538,202,544,201,548,202,554,203,558,203,562,204,566,207,569,210],
    floor:[530,217,534,218,539,222,545,223,552,223,556,222,562,216,566,212,569,211],
    upper:[534,215,538,212.2,542,210.2,545,208.8,551,208,555,207.8,559,209,563.5,211],
    lower:[534,215,537,217,541,219.5,545,220.7,549,221,553,220.6,557,219,561,215,563.5,211],
    inner:[204,547,205,543,207,540.6,209,539.4,212,538.5,216,538.9,218,540,220,541,221,544,222,547],
    outer:[204,547,205,550,207,553,209,554.6,212,555,215,554.5,217,553.6,219,552,221,549.6,222,547]
  }
}
const clamp = t => Math.min(1,Math.max(0,t))
const round = v => Math.min(255,Math.max(0,Math.round(v)))
const blend = (a,b,t) => a.map((v,k)=>v+(b[k]-v)*t)
function path(p,x){
  for(let n=2;n<p.length;n+=2)if(x<=p[n]){
    return p[n-1]+(p[n+1]-p[n-1])*clamp((x-p[n-2])/(p[n]-p[n-2]))
  }
  return p.at(-1)
}
function tile(id,name,x,y,w,h,runtimeOnly=false){
  return {id,name,x,y,w,h,data:Buffer.alloc(4*w*h),...(runtimeOnly?{runtimeOnly}: {})}
}
function read(t,x,y){
  const i=4*(x-(t.x??0)+(y-(t.y??0))*(t.w??t.width))
  return [t.data[i],t.data[i+1],t.data[i+2]]
}
function write(t,x,y,c,a=1){
  const i=4*(x-(t.x??0)+(y-(t.y??0))*(t.w??t.width))
  for(let k=0;k<3;k++)t.data[i+k]=round(c[k])
  t.data[i+3]=round(a*255)
}
// Invert straight-alpha over, keeping soft ink edges independently movable.
function isolate(t,x,y,ink,under,minimum=0){
  const cover=Math.max(...ink.map((c,k)=>{
    const d=c-under[k]
    return d<0 ? -d/(under[k]||1) : d/(255-under[k]||1)
  }))
  const a=clamp(Math.max(minimum,cover*1.09))
  if(a>0)write(t,x,y,blend(under,ink,1/a),a)
}
function splitEye(src,side){
  const e=eyes[side], l=side==='L', suffix=l?' right':' left'
  const x0=l?462:528
  const eye=tile('eye'+side,'eyewhite'+suffix,x0+6,201,39,26)
  const disk=tile('disk'+side,'continuous iris'+suffix,x0+6,201,39,26,true)
  const iris=tile('iris'+side,'irides'+suffix,x0+6,201,39,26)
  const lash=tile('lash'+side,'eyelash'+suffix,x0,198,44,28)
  const brow=tile('brow'+side,'eyebrow'+suffix,x0,191,44,15)
  const lid=tile('lid'+side,'closed lid'+suffix,x0,210,44,15,true)
  for(let x=e.brow[0];x<=e.brow.at(-2);x++){
    const line=path(e.brow,x+.5)
    for(let y=Math.floor(line)-2;y<=Math.floor(line)+2;y++){
      if(Math.abs(y+.5-line)>1.9)continue
      const orig=read(src,x,y)
      // Tiny gaps between hair strands stay hair-coloured where the brow
      // passes behind the lock. The two brow contours are not mirrored.
      const fade=l ? (x===478 ? .42 : x===491 ? .18 : 0) : (x>=550 ? .42 : x===534 ? .35 : 0)
      const base=blend([253,230,226],[107,76,90],fade).map(round)
      if(orig[1]>base[1]-16)continue
      isolate(brow,x,y,orig,base)
      write(src,x,y,base)
    }
  }
  for(let x=e.zone[0];x<=e.zone.at(-2);x++){
    const tx=x+.5,top=path(e.zone,tx),bottom=path(e.floor,tx)
    const cut=path(e.upper,tx),rim=path(e.lower,tx)
    const outer=(tx-e.cx)*(l?-1:1)
    for(let y=200;y<=223;y++){
      if(y<top-1||y>bottom)continue
      const ty=y+.5,orig=read(src,x,y)
      const temple=clamp((outer-4)/16)
      let base=blend([254,227,220],[235,185,172],temple*clamp((226-ty)/15))
      const skin=clamp((ty-top+.75)*1.4)*clamp((bottom-ty+.45)*1.6)
      let fill=blend(orig,base,skin)
      // At the temples the open lashes cross the very ends of two locks.
      // Taper them under the lash so that no squared-off ends appear in a blink.
      if(l&&tx<478){
        const edge=path([464,215,467,212,468,208,470,211.8,473,205,475,203,476,207,477,203,478,200],tx)
        fill=blend(fill,[73,57,88],clamp(.55+(edge-ty)*.58))
      }
      if(!l&&tx>=566.5)fill=blend(fill,[69,52,85],clamp((tx-566.5)/2.25))
      if(!l&&tx>=552&&tx<560){
        const edge=path([552,206.4,554,205,557,202,560,201],tx)
        fill=blend(fill,[73,55,86],clamp(.46+(edge-ty)*.67)*clamp((tx-551.5)+(ty-205)*.47))
      }
      fill=fill.map(round)
      write(src,x,y,fill)
      const mask=clamp(ty-cut+1.4)*clamp(rim-ty+1.05)*clamp((rim-cut)*1.3)
      const a=path(e.outer,ty),b=path(e.inner,ty)
      const diskAlpha=clamp(Math.min(tx-Math.min(a,b),Math.max(a,b)-tx)+.7)*clamp(Math.abs(b-a))
      const hidden=clamp((cut-ty+.25)/.7)
      const red=blend([120,40,49],[64,21,36],clamp((cut-ty)/3))
      let color=blend(orig,red,hidden)
      let underneath=fill
      if(mask>0){
        const refWhite=blend([252,238,239],[191,164,174],clamp((cut+5-ty)/6))
        const white=blend(orig,refWhite,Math.max(hidden,clamp(1.7*diskAlpha),clamp((rim-ty<1.7?9:0)-Math.abs(tx-e.cx))))
        write(eye,x,y,white,mask)
        underneath=blend(fill,white,mask)
        if(diskAlpha>0){
          color=blend(white,color,1/Math.max(.5,diskAlpha)).map(round)
          write(iris,x,y,color,diskAlpha*mask)
          underneath=blend(underneath,color,diskAlpha*mask)
        }
      }
      if(diskAlpha>0)write(disk,x,y,color,diskAlpha)
      const residual=Math.max(...orig.map((v,k)=>Math.abs(v-underneath[k])))
      if(residual>1)isolate(lash,x,y,orig,underneath,ty<cut&&orig[1]<86 ? .94 : 0)
    }
  }
  // A blink follows the lower curvature, with the outer end turning upwards.
  for(let x=x0;x<x0+44;x++)for(let y=210;y<225;y++){
    const u=(x+.5-e.cx)*(l?-1:1)
    if(u< -15||u>19)continue
    const axis=e.closed+.15-.0145*u*u-.082*u
    const k=clamp((u+15)/7)*clamp((19-u)/7)
    const dy=y+.5-axis
    const edge=clamp(1.32*k+.48-Math.abs(dy))
    const tip=clamp((u-9)/4)*clamp((18-u)/4)*clamp(1-Math.abs(dy+.46*(u-11)))
    const shade=.20*k*Math.exp(-(((dy+1.7)/2.5)**2))+.21*k*Math.exp(-(((dy+5-.017*u*u)/.82)**2))
    const alpha=Math.max(edge,tip)
    write(lid,x,y,blend([147,55,66],[47,23,37],clamp(alpha*1.4)),alpha+(1-alpha)*shade)
  }
  return [eye,iris,disk,lash,brow,lid]
}
function splitMouth(src){
  const lip=tile('mouth','mouth close',505,250,26,12)
  const smile=tile('smile','soft smile',505,250,26,12,true)
  for(let x=508;x<=527;x++){
    const top=read(src,x,252),bottom=read(src,x,259)
    for(let y=253;y<259;y++){
      const c=read(src,x,y),base=blend(top,bottom,(y-252)/7).map(round)
      if(Math.abs(c[1]-base[1])<7&&Math.abs(c[2]-base[2])<7)continue
      isolate(lip,x,y,c,base,.2)
      write(src,x,y,base)
    }
  }
  for(let y=250;y<262;y++)for(let x=505;x<531;x++){
    const u=(x+.5-517.7)/9.7,d=y+.5-256.4+2.1*u*u
    const a=clamp((1-Math.abs(u))*5)*(clamp(1.05-Math.abs(d))*.77+.13*Math.exp(-d*d*.6))
    write(smile,x,y,[169,69,72],a)
  }
  return [lip,smile]
}
function blush(){
  const cheek=tile('blush','cheeks',466,221,101,22,true)
  for(let x=466;x<567;x++)for(let y=221;y<243;y++){
    const r=Math.hypot((Math.abs(x+.5-517)-30)/15,(y+.5-231)/7.5)
    write(cheek,x,y,[244,84,90],.28*clamp(1-r*r)**2)
  }
  return cheek
}
module.exports=function face(src){
  if(src.width!==1024||src.height!==1536)throw new Error('Chen needs the approved 1024 × 1536 front artwork')
  return [blush(),...splitEye(src,'L'),...splitEye(src,'R'),...splitMouth(src)]
}
