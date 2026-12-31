// node --no-warnings Live2D/head-back-e.cjs [E] [--check] [--audit]
// E fifth front: (515, 10) -> (375, 26), 1:1 artwork on a 750 × 1470 canvas.
// Evaluate the fitted vector contours at native pixel centres. Only the curve
// coordinates use the earlier drafting grid. Both source portraits use
// registered HD cutouts, with no intermediate resize.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {PNG} = require('pngjs')
const check = process.argv.includes('--check')
const clamp = t => Math.min(1,Math.max(0,t))
const byte = n => Math.round(clamp(n/255)*255)
function smooth(a,b,x) {const t=clamp((x-a)/(b-a)); return t*t*(3-2*t)}
const mix = (a,b,t) => a+(b-a)*clamp(t)
const tint = (a,b,t) => [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const bell = (x,y=0) => Math.exp(-x*x-y*y)
const sides = ['L','R']
const read = file => PNG.sync.read(fs.readFileSync(file))
const pitch=.65
const curveX=x=>250+(x-375)*pitch,curveY=y=>21+(y-26)*pitch
const nativeX=x=>375+(x-250)/pitch,nativeY=y=>26+(y-21)/pitch
function pixel(p,x,y){
  x-=p.x||0; y-=p.y||0
  if(x<0||x>=p.width||y<0||y>=p.height)return [0,0,0,0]
  const i=4*(y*p.width+x)
  return p.data.subarray(i,i+4)
}
// Cubic interpolation of both edges of a lock. Compact spans have a common
// endpoint at the tips. Straight segments are used for fine, pointed ends.
function span(rows,t,linear=false){
  if(t<rows[0][0]||t>rows.at(-1)[0])return null
  let i=1
  while(t>rows[i][0])i++
  const p=rows[i-1],q=rows[i],r=rows[Math.max(0,i-2)],s=rows[Math.min(i+1,rows.length-1)]
  const len=q[0]-p[0],v=(t-p[0])/len
  return [1,2].map(k=>{
    if(linear)return mix(p[k],q[k],v)
    const a=len*(q[k]-r[k])/(q[0]-r[0]),b=len*(s[k]-p[k])/(s[0]-p[0])
    return mix(p[k],q[k],v*v*(3-2*v))+v*(1-v)*(a*(1-v)-b*v)
  })
}
const distance=(x,range)=>range?Math.min(x-range[0],range[1]-x):-1000
const band=(t,x,rows,w=.75,linear=false)=>smooth(-w,w,distance(x,span(rows,t,linear)))
function save(file,data){
  if(check){
    if(!fs.readFileSync(file).equals(Buffer.from(data)))throw Error('Rebuild differs from '+file)
  }else fs.writeFileSync(file,data)
}
function group(root,name,full){
  const dir=path.join(root,name),layers=[]
  if(!check)fs.mkdirSync(dir,{recursive:true})
  function output(id,p,override=true){
    const file=id+'.png'
    if(override)layers.push({id,file,x:p.x,y:p.y,w:p.width,h:p.height,step:id.startsWith('ear')?4:p.step})
    save(path.join(dir,file),PNG.sync.write(p))
  }
  // Pad crops with one transparent texel to avoid an edge smear on the mesh.
  function draw(id,[x0,y0,x1,y1],fn,cleanup){
    x0=Math.floor(nativeX(x0));x1=Math.ceil(nativeX(x1))
    y0=Math.floor(nativeY(y0));y1=Math.ceil(nativeY(y1))
    const p=new PNG({width:x1-x0,height:y1-y0})
    let a=x1,b=y1,c=0,d=0
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const v=fn(curveX(x+.5),curveY(y+.5),pixel(full,x,y),x,y)
      if(!v||v[1]<.5/255)continue
      const k=4*((y-y0)*p.width+x-x0)
      for(let j=0;j<3;j++)p.data[k+j]=byte(v[0][j])
      p.data[k+3]=byte(v[1]*255)
      a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)
    }
    if(a>c)throw Error('Empty '+name+'/'+id)
    if(cleanup)cleanup(p)
    const out=new PNG({width:c-a+3,height:d-b+3})
    PNG.bitblt(p,out,a-x0,b-y0,c-a+1,d-b+1,1,1)
    out.x=a-1;out.y=b-1
    output(id,out)
  }
  const write=()=>save(path.join(dir,'parts.json'),JSON.stringify({width:full.width,height:full.height,layers},null,2)+'\n')
  return {draw,output,write}
}
// Register only the D9 face and its eye materials. Both canvases are
// 750 × 1470. Native E eyes, eyelashes and mouth stay bound to E.p2lrt.
// Keeping the small reference layers in the build makes the outfit portable.
const face={E:{cx:250,cy:158.197,hair:[101,41,68],light:[185,85,119]}}
function registerFace(output){
  for(const [folder,select] of [['head4',/^(skin|nose|brow[LR]|lid[LR])$/],
                               ['gaze5',/^(fringe|(?:sclera|depth)[LR])$/]]){
    const dir=path.join(__dirname,'D',folder)
    const {width,height,layers}=JSON.parse(fs.readFileSync(path.join(dir,'parts.json')))
    const parts=layers.filter(m=>select.test(m.id))
    if(width!==750||height!==1470||parts.length!==(folder==='head4'?6:5))
      throw Error('D9 face registration changed: '+folder)
    for(const {id,file,x,y,w,h,step} of parts){
      const p=read(path.join(dir,file))
      if(p.width!==w||p.height!==h)throw Error('D9 face dimensions: '+file)
      // Cut away the old left lens rim and the short rectangular tab that
      // was hidden behind the glasses but shows under the curved visor.
      if(id==='fringe')for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const X=x+i+.5,Y=y+j+.5,k=4*(j*w+i)
        const edge=339+.022*(Y-191)**2
        const clip=smooth(edge-.65,edge+.65,X)
        const rim=smooth(185,180,Y)*smooth(361,349,X)
        p.data[k+3]=byte(p.data[k+3]*mix(clip,1,smooth(205,216,Y))*(1-rim))
      }
      output(id,Object.assign(p,{x,y,step}))
    }
  }
  // One transparent texel all round for the P2L mesh's 0.85 px bleed.
  for(const side of sides){
    const ink=read(path.join(__dirname,'D','parts','iris'+side+'.png'))
    if(ink.width!==20||ink.height!==17)throw Error('D9 iris dimensions')
    const atlas=new PNG({width:22,height:19})
    PNG.bitblt(ink,atlas,0,0,20,17,1,1)
    output('ink'+side,Object.assign(atlas,{x:side==='L'?334:393,y:side==='L'?230:225}))
  }
}
// Trace the exposed ear edges in the 750-wide canvas. Each row of the
// upright ear is [y,left,right]; on the soft ear it is [x,top,bottom].
// Continue the two roots under the crown. The matte is evaluated once,
// independent of the old white background and of neighbouring bow pixels.
const earsHD=[
  [[25.9,244.5,244.5],[27.5,243,246.8],[32,242,251],[43,241.5,262],
   [54,242.5,273],[71,246.3,288],[89,252.2,302],[107,260,313],[117,266,318],
   [128,274,324],[139,285,329],[148,295,334],[155,310,332],[160,322,322]],
  [[385,156,156],[400,137,165],[411,132.4,170],[423,132.8,172],
   [434,135.2,176.7],[446,140.3,182.6],[459,147.6,189.1],[472,156.9,193],
   [484,165.8,195.3],[497,174.4,195.9],[508,180.4,194.85],
   [517,184,193],[524,186.3,190.3],[526.6,188,188]]
]
function ears(id,draw){
  sides.forEach((s,i)=>{
    draw('ear'+s,[154,14,356,146],(_,__,c,X,Y)=>{
      const t=(i?X:Y)+.5,u=(i?Y:X)+.5
      const row=span(earsHD[i],t),d=distance(u,row)
      if(d<-.78)return
      const alpha=smooth(-.78,.78,d)
      const root=i?smooth(441,405,t)*smooth(132,153,u):smooth(135,157,t)*smooth(293,316,u)
      const v=(u-row[0])/(row[1]-row[0])
      const under=tint(i?face[id].light:[234,157,180],face[id].hair,v*v)
      const base=tint(c,under,Math.max(1-c[3]/255,root))
      return [tint(base,[117,46,72],.86*smooth(1.6,.15,d)),alpha]
    })
  })
}
// Trace both HD brim tips and the lamp face in native canvas pixels. The
// underside includes its dark rim; putting this rim in the curl texture too
// would leave a second line visible when the cap tilts away from the head.
const cap=[[297.4,205,205],[299,200,209.7],[301,197,210.8],[303,193.5,210.3],
  [306,178.8,207.9],[310,169,203.9],[316,163.2,199.1],[323,157.4,194.7],
  [331,153,190.3],[339,149.9,187.1],[346,143.6,185.1],[351,140.3,183.9],
  [358,138.5,183.4],[366,139.9,184.1],[373,144.2,185.9],[378,147.3,187.3],
  [391,150.5,191.8],[400,152.6,195.8],[407,157,199],[417,165.5,204.1],
  [420,168,205.3],[422,174,206.1],[424,183,206.2],[426,192,205.4],
  [428,197,203.9],[429,200.4,200.4]].map(([x,t,b])=>[curveX(x),curveY(t),curveY(b)])
// Bleed beyond the old lamp and brim footprint. The cap itself is drawn
// once; the crown and the temple locks below it must stay free of its rim.
function visorUnder(x,y){
  const v=Math.min(284.5,Math.max(202,x))
  const nearest=distance(y,span(cap,v))
  return smooth(-6,-1,nearest)*smooth(6,1,Math.abs(v-x))
}
// The same pale gap under the bow crosses two overlapping layers.
// Replace it on both or it becomes moving pinpoints on dark hair.
function templeSample(full,x,y,c){
  if(x<286||x>295||y<152||y>176||c[1]<135)return c
  const X=Math.floor(nativeX(x)),Y=Math.floor(nativeY(y))
  return [...tint(c,pixel(full,X-5,Y),smooth(135,175,c[1])),c[3]]
}
function hairPigment(cfg,x,y){
  const r=Math.abs(x-cfg.cx),t=r+.13*y+2.3*Math.sin(y*.053+r*.032)
  const light=bell((r-36)/21,(y-104)/40)
  const c=tint(cfg.hair,cfg.light,.84*light+.53*smooth(178,100,y))
  const v=6*Math.cos(.75*t)+3*Math.sin(1.7*t)+4*Math.sin(.26*t)
  return [c[0]+v,c[1]+v*.6,c[2]+v*.75]
}
function crown(id,draw,full){
  const cfg=face[id],area=[170,65,331,210]
  draw('accessory',area,(x,y,c)=>[c,band(x,y,cap,.59)])
  const silhouette=
    [[77,236,236],[80,227,248],[87,221,264],[93,216,272],[103,204,283],[116,192,293],
      [126,187,298],[143,181,300],[163,175,302],[174,176,304],[181,188,303],[195,198,300],[206,224,287]]
  draw('hairShell',area,(x,y,c)=>{
    const side=Math.abs(x-cfg.cx),margin=distance(x,span(silhouette,y))
    const nape=cfg.cy+13+33*smooth(12,29,side)-7*smooth(32,54,side)
    const ribbon=x>=296&&y>127&&y<188&&c[0]-c[1]<32&&c[0]<163
    if(!ribbon&&margin< -1.5)return
    const taper=smooth(nape+1,nape-6-14*smooth(29,47,side),y)
    // Taper the forward loop diagonally into the temple. Its continuation
    // belongs to the rear layer and lags when the head turns.
    const loop=smooth(189,181,x)*smooth(172,178,y)
    const clip=smooth(-.9,.9,margin)*taper*(1-loop)
    // Leave the loop above the lamp and the isolated wisp outside the
    // screen-left temple open through to the desktop.
    const inner=smooth(93,109,y)*smooth(1,10,margin)*taper
      *smooth(189,197,x)
    const alpha=Math.max(inner,c[3]/255*(ribbon?1:clip))
    if(!alpha)return
    const hidden=hairPigment(cfg,x,y)
    const visor=visorUnder(x,y)
    const top=smooth(133,111,y),rim=smooth(35,43,side)
    const keep=Math.max(top,rim,smooth(23,29,side)*smooth(180,187,y)*smooth(137,99,c[1]))
    const fresh=tint(hidden,templeSample(full,x,y,c),keep*(1-visor)*c[3]/255)
    return [fresh,alpha]
  })
}
// Keep the bangs, inner temple points, and long outer side locks independent.
// The two thin strands reach the shoulder straps, with a shorter pair of
// cheek tips above them. Their roots disappear under the lamp visor.
const hair={
  E:{
    temple:[
      [[109,222,222],[120,208,226],[136,203,224],[145,202,221],[151,202,218],[157,202,215],
        [162,202,216],[170,204,219],[178,207,222],[183,211,225],[193,222,222]],
      [[105,273,273],[116,265,284],[129,266,291],[143,274,292],[151,278,292],[157,281,291],
        [164,279,290],[172,277,288],[180,274,286],[191,274,281],[198,276,276]]
    ],
    tip:[
      [[159,212,213],[166,213,219],[172,217,222],[177,227,227]],
      [[156,283,284],[164,278,285],[169,275,281],[174,272,272]]
    ],
    front:[
      [[109,210,210],[126,199,208],[146,195,205],[161,195,205],[179,199,212],
        [195,208,217],[211,211,219],[219,214,220],[227,217,217]],
      [[105,279,279],[122,284,294],[136,290,297],[150,291,297],[165,288,294],
        [180,283,290],[195,280,286],[205,280,286],[218,282,287],[227,285,285]]
    ]
  },
}
function locks(id,draw,full){
  const cfg=face[id],h=hair[id],area=[184,80,310,258]
  function dab(x,y,c,alpha,contrasting=false){
    if(!alpha)return
    const covered=visorUnder(x,y)
    // Avoid carrying a de-matted scarlet fringe into the opaque hair fill.
    c=templeSample(full,x,y,c)
    const hair=smooth(190,135,c[1])*smooth(16,40,c[0]-c[1])
      *smooth(20,58,c[1])*smooth(16,140,c[3])
    const under=hairPigment(cfg,x,y)
    // Fill the painted-through brow where it crosses a loose hairline. The
    // brow is part of the moving socket and must not be baked into the hair.
    let sample=c
    if(contrasting){
      const X=Math.floor(nativeX(x)),Y=Math.floor(nativeY(y))
      const a=pixel(full,X,Y-3),b=pixel(full,X,Y+3)
      if(a[1]<144&&b[1]<144&&a[0]+b[0]>2*c[0]+20)sample=tint(a,b,.5)
    }
    const col=tint(under,sample,(1-covered)*hair)
    // A longer root hides the angle of the old visor cut when looking up.
    const root=smooth(102,118,y)
    return [col,alpha*root]
  }
  // The central D9 curl is already registered. Only the side locks
  // extend out from under the ends of E's lamp brim.
  sides.forEach((side,i)=>{
    draw('temple'+side,area,(x,y,c)=>{
      const tip=distance(x,span(h.tip[i],y)),lock=distance(x,span(h.temple[i],y))
      const d=Math.max(lock,tip)
      const q=dab(x,y,c,smooth(-.78,.78,d),y>139&&y<148)
      if(q){
        const inside=smooth(32,26,Math.abs(x-cfg.cx))*smooth(153,162,y)
        const edge=smooth(1.35,.2,d)*inside
        // One fine edge replaces the broken strand/skin transition where
        // the original cheek highlight grazes the tapered lock.
        q[0]=tint(q[0],[112,45,67],.84*edge)
      }
      return q
    })
    draw('hairFront'+side,area,(x,y,c)=>{
      // The final curl on each shoulder already travels with its strap.
      // Stop the independent strand before that contact to avoid a fork.
      const a=band(y,x,h.front[i],1.35)*smooth(226,211,y)
      return dab(x,y,c,a)
    })
  })
}
// Native fifth-draft sewing lines, measured on full.png. The PSD's torso
// includes the hidden arm backing. Keeping that backing in front of the
// shoulder would expose a grey wedge when the shoulder turns away.
const topEdges=[
  [339,321,428],[349,319,431.2],[360,316.3,434.8],[371,311.3,439.2],
  [380,305.2,445],[390,297.3,452.7],[400,290.2,459.8],[410,285.6,464.6],
  [420,283.4,466.8],[428,283.6,467.1],[436,284.8,465.8],[444,287.4,463],
  [451,292.1,458.7],[457,296.4,454.6],[465,300.1,449.7],[476,305.2,444.7],
  [483,307.6,441.8],[497,310.1,439.1],[505,312.2,437.2],[510,313.8,436.3]
]
function separateArms(p,full){
  for(let y=339;y<510;y++){
    const [l,r]=span(topEdges,y+.5)
    for(let x=p.x;x<p.x+p.width;x++){
      const c=pixel(p,x,y),side=x<375?-1:1
      const d=Math.min(x+.5-l,r-x-.5)
      if(d<-.8){c.fill(0);continue}
      if(d>5)continue
      // Recover the original seam ink from the composite, not the blurred
      // extension under the arm. At the armpit it runs right over the hair.
      const fade=smooth(339,344,y)*smooth(510,502,y)
      const base=pixel(p,x-side*3,y)
      const ink=tint([116,55,69],[73,42,60],smooth(360,415,y))
      const cloth=tint(pixel(full,x,y),base,smooth(448,461,y)*smooth(5,1.5,d))
      const color=tint(cloth,ink,smooth(1.35,.05,d)*.84)
      c.set(tint(c,color,fade).map(byte))
      c[3]=byte(mix(c[3],255*smooth(-.72,.72,d),fade))
    }
  }
  for(let y=510;y<520;y++)for(let x=p.x;x<p.x+p.width;x++)
    if(x<293||x>452)pixel(p,x,y).fill(0)
}
// The original inner-arm cut follows the shirt contour. Restore the hidden
// side of the upper arm so it can slide underneath a separately turned top.
// Only the concealed strip and the old edge ink need new coverage.
function armBacking(src,side){
  const extra=26,margin=9,p=new PNG({width:src.width+extra,height:src.height+margin})
  const offset=side<0?0:extra
  PNG.bitblt(src,p,0,0,src.width,src.height,offset,margin)
  p.x=src.x-offset;p.y=src.y-margin
  const back=[[340,344,406],[355,342,407],[380,331,419],[411,312,436],
    [430,303,444],[445,298,447],[459,295,449],[474,291.5,451.5],[489,288,454.5]]
  for(let y=346;y<487;y++){
    const inner=span(back,y+.5)[side<0?0:1]
    const seam=span(topEdges,y+.5)[side<0?0:1]
    const amount=smooth(345,350,y)*smooth(486,474,y)
    const edge=y<453?seam:side<0?Math.min(seam,295):Math.max(seam,451)
    const at=Math.floor(edge+side*(y<356?6:10))
    const skin=pixel(src,at,y)
    if(skin[3]<128)throw Error('Missing arm tone at '+at+'/'+y)
    for(let x=p.x;x<p.x+p.width;x++){
      const d=side*(x+.5-inner),dist=side*(x+.5-edge)
      const strength=amount*smooth(10,3,dist)
      if(!strength)continue
      const c=pixel(p,x,y)
      const tinting=.025+.26*smooth(18,0,d)+.1*smooth(400,454,y)
      const tone=tint(tint(skin,[193,99,112],tinting),[120,52,68],.71*smooth(1.8,0,d))
      const alpha=255*smooth(-.75,.75,d)
      c.set(tint(c,tone,c[3]?strength:1).map(byte))
      c[3]=byte(mix(c[3],alpha,strength))
    }
  }
  // Continue the shoulder crest smoothly inwards behind the collar.
  // A straight horizontal extension flashes a square corner on reversal.
  for(let x=p.x;x<p.x+p.width;x++){
    const radius=side*(x+.5-375)
    if(radius<31||radius>86)continue
    const top=340.2+.169*(radius-55)
    for(let y=p.y;y<360;y++){
      const d=y+.5-top,c=pixel(p,x,y)
      const strength=smooth(86,65,radius)*smooth(359,347,y)
      const alpha=255*smooth(-.82,.82,d)*smooth(31,38,radius)
      const skin=tint([255,224,218],[250,201,196],smooth(4,18,d)*.5)
      const tone=tint(skin,[145,69,80],.77*smooth(1.6,-.24,d))
      c.set(tint(c,tone,c[3]?strength:1).map(byte))
      c[3]=byte(mix(c[3],alpha,strength))
    }
  }
  return p
}
// Follow the original cutout to sub-pixel accuracy. Only adjust the exposed
// skin border. Keep the underarm seam, gloves and waistband intact.
function skinEdges(p,name){
  const waist=name==='body',top=waist?508:354,end=waist?580:687
  const edges=[]
  for(let y=top-4;y<=end+4;y++){
    let l=p.x,r=p.x+p.width
    while(l<r&&pixel(p,l,y)[3]<128)l++
    while(l<r&&pixel(p,r-1,y)[3]<128)r--
    if(r-l<12)throw Error('Missing contour '+name+' '+y)
    edges[y]=[l,r]
  }
  for(let y=top;y<=end;y++)for(const side of [0,1]){
    const inner=!waist&&(side===0?name==='armR':name==='armL')
    const amount=smooth(inner?476:top,inner?489:top+9,y)*smooth(end,end-9,y)
    if(!amount)continue
    let edge=0
    for(let d=-4;d<=4;d++)edge+=edges[y+d][side]*(5-Math.abs(d))/25
    const dir=side?-1:1,at=edges[y][side]-side
    const skin=pixel(p,at+3*dir,y)
    for(let i=-2;i<=2;i++){
      const x=at+i*dir,c=pixel(p,x,y),dist=(x+.5-edge)*dir
      const coverage=smooth(-.78,.78,dist)
      const tone=tint(skin,[158,77,92],(inner?.72:.56)*smooth(1.55,-.3,dist))
      c.set(tint(c,tone,amount*smooth(2.8,1.15,dist)).map(byte))
      c[3]=byte(mix(c[3],coverage*255,amount))
    }
  }
}
// Retain the body and arm mesh UVs from the rig. Fill in the neck line
// beyond the resting chin, whose original shadow is carried on the neck.
function neck(root,rig,output,full){
  for(const name of ['armL','armR','body']){
    const ref=rig.layers.find(l=>l.id===name)
    const p=read(path.join(root,ref.file))
    p.x=ref.x;p.y=ref.y
    if(name==='body'){
      separateArms(p,full)
      const center=250.4,top=181
      for(let j=0;j<p.height&&ref.y+j<nativeY(top+32);j++)for(let i=0;i<p.width;i++){
        const x=curveX(ref.x+i+.5),y=curveY(ref.y+j+.5),dx=Math.abs(x-center)
        const edge=13.9-dx+3.5*smooth(top+26,top+36,y)
        const fade=smooth(top+32,top+25,y)
        const visible=smooth(top,top+3.5,y)*smooth(-.55,.72,edge)
        const pigment=tint([205,134,136],[251,197,193],
          smooth(top+12,top+31,y)+.1*dx/15)
        const under=tint([105,47,63],pigment,smooth(-.4,1.75,edge))
        const c=pixel(p,ref.x+i,ref.y+j)
        c.set(tint(c,under,fade).map(byte))
        c[3]=byte(mix(c[3],255*visible,fade))
      }
    }
    skinEdges(p,name)
    const layer=name==='body'?p:armBacking(p,name==='armL'?-1:1)
    layer.step=name==='body'?4.2:5.5
    output(name,layer,true)
  }
}
// Continue behind the original arm and neckline instead of stretching pixels
// cut from the sleeve or the hand. Horizontal coordinates here are measured
// from the outside of the canvas to share the strand painter across sides.
const rear={
  E:[
    [[125,225,225],[158,208,257],[198,201,268],[253,191,259],[312,186,258],
      [395,164,257],[449,157,249],[476,173,245],[495,188,231],[509,210,224],[516,222,222]],
    [[127,221,221],[172,199,232],[225,185,232],[295,172,223],[349,150,216],
      [412,136,201],[460,131,191],[485,141,174],[507,153,164],[521,167,167]],
    [[180,197,197],[227,183,206],[286,165,196],[338,148,186],[396,123,170],
      [442,112,156],[464,110,151],[480,121,147],[498,126,137],[510,143,143]],
    [[410,145,145],[442,130,150],[479,123,149],[501,135,157],[528,149,160],[541,165,165]],
    [[415,212,212],[445,209,246],[477,220,254],[500,231,252],[514,236,247],[524,241,241]]
  ],
}
// At the thighs the ends run nearly horizontally. Trace upper and lower
// edges by x, continuing behind each moving leg and into a soft point.
// Each side also owns the tips that emerge in the gap between the legs.
const hemLocks=[
  [
    [[149,458,458],[161,467,501],[170,481,506],[180,488,510],[190,511,511]],
    [[152,501,501],[163,510,516],[173,516,520],[186,521,521]],
    [[156,514,514],[166,521,526],[173,525,530],[186,532,532]],
    [[157,534,534],[166,538,541],[174,538,541],[186,536,536]],
    [[159,543,543],[169,548,552],[178,550,554],[192,553,553]],
    [[169,561,561],[177,565,569],[184,568,570],[196,568,568]],
    [[224,547,547],[231,538,546],[238,512,542],[242,519,534],[244,524,524]],
    [[225,561,561],[234,554,558],[240,551,557],[244,554,554]]
  ],[
    [[297,535,535],[308,500,534],[317,484,531],[325,472,523],[338,471,501],[346,461,461]],
    [[297,551,551],[306,546,551],[314,541,546],[324,533,535],[326,530,530]],
    [[297,556,556],[305,552,556],[313,550,554],[322,548,548]],
    [[293,570,570],[302,569,572],[310,566,570],[317,562,565],[322,558,558]],
    [[299,554,554],[309,558,561],[315,561,564],[319,563,563]],
    [[245,540,540],[251,528,536],[255,519,533],[260,513,529],[267,508,508]],
    [[248,554,554],[254,545,551],[262,534,544],[269,530,530]]
  ]
]
function visibleHair(x,y,c){
  const edge=Math.min(x,500-x)
  // The crown already carries the open loop above the left temple and
  // the dark bow. A duplicate back copy splits off during fast turns.
  if(y<175 || (y<222&&edge>203))return false
  if(y<186&&x<188&&c[3]<58)return false
  if(y<190&&x>=296&&c[0]-c[1]<33)return false
  if(y>294&&edge>220&&(y<463||y>=590))return false
  if(y>398&&y<508&&edge>180&&edge<220)return false
  if(y>315&&edge>161&&c[0]-c[1]<23)return false
  if(y>415&&c[2]<c[1])return false
  if(y>519&&edge>164&&c[2]-c[1]<17)return false
  return c[0]>c[1]+16&&c[1]<200
}
// Specks of the finger outlines share the same dark-red pigment as the hair.
// Only prune detached groups after the longer strands have been restored.
function cleanWisps(p){
  const {width:w,height:h,data}=p
  const seen=new Uint8Array(w*h),queue=new Int32Array(w*h)
  const steps=[-1,1,-w,w,-w-1,-w+1,w-1,w+1]
  for(let i=0;i<w*h;i++){
    if(data[4*i+3]<16||seen[i])continue
    let n=1
    queue[0]=i;seen[i]=1
    for(let j=0;j<n;j++)for(const d of steps){
      const t=queue[j]+d
      if(!seen[t]&&data[4*t+3]>=16){queue[n++]=t;seen[t]=1}
    }
    if(n*pitch*pitch<36)for(let j=0;j<n;j++)data.writeUInt32LE(0,queue[j]*4)
  }
  for(let i=0;i<w*h;i++)if(data[4*i+3]>0&&data[4*i+3]<16
    &&!steps.some(d=>data[(i+d)*4+3]>=16))data.writeUInt32LE(0,i*4)
}
function backHair(id,root,rig,full){
  const back=group(root,'back4',full)
  const w=full.width,h=Math.ceil(nativeY(660))
  for(const [side,s] of sides.entries()){
    const name='hairBack'+s,ref=rig.layers.find(l=>l.id===name),source=read(path.join(root,ref.file))
    const keep=new Uint8Array(w*h)
    // Reject the PSD's extrapolated material and any seam pixels whose
    // colours belong to a neighbouring glove, thigh or hair accessory.
    for(let y=0;y<ref.h;y++)for(let x=0;x<ref.w;x++){
      const X=x+ref.x,Y=y+ref.y,c=pixel(source,x,y)
      if(!c[3]||source.data.readUInt32BE(4*(y*ref.w+x))!==full.data.readUInt32BE(4*(Y*w+X)))continue
      if(visibleHair(curveX(X+.5),curveY(Y+.5),c))keep[Y*w+X]=1
    }
    // Find the distance to the nearest hidden section. Ease in over a few
    // texels internally, keeping the thin flyaways and their original alpha.
    const dist=Float32Array.from(keep,k=>k?99:0)
    for(const step of [1,-1]){
      for(let i=step>0?w+1:dist.length-w-2;i>=w+1&&i<dist.length-w-1;i+=step){
        if(dist[i])dist[i]=Math.min(dist[i],dist[i-step]+pitch,dist[i-w*step]+pitch,
          dist[i-(w+1)*step]+pitch*Math.SQRT2,dist[i-(w-1)*step]+pitch*Math.SQRT2)
      }
    }
    // The left loop emerges below the temple. Continue its two sides into
    // the back mass so the moving temple never uncovers a flat cut.
    const bands=rear[id].slice()
    if(!side)bands.push([[146,211,211],[161,198,212],[175,185,203],[182,183,200],
      [189,190,199],[205,187,194],[216,190,190]],
      [[154,202,202],[166,189,199],[174,182,192],[181,176,184],[188,171,177],
       [197,169,174],[205,171,171]])
    const rows=Array.from({length:h},(_,y)=>bands.map(points=>span(points,curveY(y+.5))))
    const tails=Array.from({length:w},(_,x)=>hemLocks[side].map(points=>span(points,curveX(x+.5))))
    back.draw(name,side?[222,90,434,640]:[65,90,278,640],(x,y,c,X,Y)=>{
      const p=Y*w+X
      let rgb=[0,0,0],alpha=0
      for(const [i,row] of rows[Y].entries()){
        if(!row)continue
        const skew=side?5*Math.sin((y-175)/94):0
        const u=(side?500-x:x)+skew,d=distance(u,row)
        if(d<=-.8)continue
        const k=(u-row[0])/Math.max(1,row[1]-row[0]),v=y*.016+1.71*i+side*1.24
        const t=k*(3.23+.42*Math.sin(v))+.22*Math.sin(v*.74)+.09*Math.cos(v*1.76)
        const vein=7*Math.sin(6.28*t)+4*Math.sin(12.56*t+.37*v)+1.7*Math.cos(30*t+v)
        const glint=13*bell((k-.28-.13*Math.sin(v))/.1)-21*bell((k-.63-.18*Math.cos(v))/.03)
        const light=vein+glint-26*bell(d/1.3)+9*bell((d-2.4)/1.4)
        const shade=.16*Math.min(2,i)+.11*smooth(310,445,y)+.23*smooth(448,540,y)
        let tone=tint([102,41,69],[200,93,134],shade)
        if(!side&&i>=rear[id].length){
          // At the outside of the temple, the two connecting ribbons see
          // the same light as the thin, exposed curl crossing in front.
          const highlight=smooth(201,179,x)*smooth(157,179,y)*smooth(217,197,y)
          tone=tint(tone,[206,104,136],highlight)
        }
        const a=smooth(-.8,.8,d)
        const pigment=[tone[0]+light,tone[1]+light*.48,tone[2]+light*.57]
        rgb=tint(rgb,pigment,a/(alpha*(1-a)+a))
        alpha=alpha+(1-alpha)*a
      }
      if(y>=458){
        for(const row of tails[X]){
          const d=distance(y,row)
          if(d<=-.7)continue
          const a=smooth(-.7,.7,d)
          const base=tint([153,76,106],[227,132,167],smooth(474,553,y))
          const pigment=tint(base,[131,53,90],.46*smooth(1.4,0,d))
          rgb=tint(rgb,pigment,a/(alpha*(1-a)+a))
          alpha=alpha+(1-alpha)*a
        }
      }
      if(keep[p]){
        // Remove the outline of the shoulder and the old jaw from the rear
        // locks. On a turn either side may be fully exposed above the sleeve.
        const nape=smooth(166,191,y)*smooth(260,237,y)*smooth(96,58,Math.abs(x-250))
        const ordinary=.27+.73*smooth(1,5,dist[p])
        const crown=smooth(175,182,y)
        const a=c[3]/255*crown*mix(1,mix(ordinary,smooth(2,11,dist[p]),nape),alpha)
        rgb=tint(rgb,c,a/(alpha*(1-a)+a))
        alpha=alpha+(1-alpha)*a
      }
      if(alpha)return [rgb,alpha]
    },cleanWisps)
  }
  back.write()
}
function build(id){
  if(!Object.hasOwn(face,id))throw Error('Expected E')
  const root=path.join(__dirname,id)
  const full=read(path.join(root,'full.png'))
  const rig=JSON.parse(fs.readFileSync(path.join(root,'rig.json')))
  if(full.width!==750||full.height!==1470||rig.width!==full.width||rig.height!==full.height
     ||rig.sourceTransform!==1||rig.canvasOrigin[0]!==375||rig.canvasOrigin[1]!==26
     ||rig.sheetOrigin[0]!==515||rig.sheetOrigin[1]!==10)
    throw Error('Unexpected HD registration '+id)
  const head=group(root,'head4',full)
  registerFace(head.output)
  ears(id,head.draw)
  crown(id,head.draw,full)
  locks(id,head.draw,full)
  neck(root,rig,head.output,full)
  // Legs pass in front of moving locks. Match the alpha of the exposed
  // silhouette while keeping the PSD's opaque contact with the hair.
  for (const [side,s] of sides.entries()){
    const leg=rig.layers.find(l=>l.id==='leg'+s)
    const p=read(path.join(root,leg.file))
    p.x=leg.x;p.y=leg.y
    require('./legs-e.cjs').movingThigh(p,side,full)
    head.output(leg.id,p)
  }
  head.write()
  backHair(id,root,rig,full)
  console.log(id,check?'verified':'ready')
}
// Project the same triangle grid as runtime/layers4.mjs, including the
// transparent margins. This is a geometry check, separate from the native
// eye/mouth measurements in test10 and the graphical inspection in Electron.
async function audit(id){
  const {Behavior}=await import('../runtime/motion.mjs')
  const {makeShape10}=await import('../runtime/puppet10.mjs')
  const config=JSON.parse(fs.readFileSync(path.join(__dirname,'../shared/ray.json')))
  const behavior=()=>new Behavior(config,()=>.46)
  const zero=Object.fromEntries(Object.entries(behavior().step(1/60,0,0))
    .map(([k,v])=>[k,typeof v==='number'?0:v]))
  const meshes=[]
  for(const dir of ['head4','back4']){
    const root=path.join(__dirname,id,dir)
    const {layers,width,height}=JSON.parse(fs.readFileSync(path.join(root,'parts.json')))
    const unit=height/980
    for(const m of layers){
      const p=read(path.join(root,m.file))
      if(p.width!==m.w||p.height!==m.h||m.x<0||m.y<0||m.x+m.w>width||m.y+m.h>height)
        throw Error('Invalid texture bounds '+id+'/'+m.id)
      const d=unit*(m.step||(/^(brow|skin|temple|fringe|hairFront|accessory|nose|hairShell)/.test(m.id)?4.5:11))
      const nx=Math.max(3,Math.ceil(m.w/d)),ny=Math.max(3,Math.ceil(m.h/d)),nodes=[]
      for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)nodes.push([(m.x+m.w*i/nx-width/2)/unit,(m.y+m.h*j/ny)/unit])
      meshes.push({name:m.id,nx,ny,nodes,area:m.w*m.h/(unit*unit*nx*ny)})
    }
  }
  let min=Infinity,max=0,count=0,frames=0,smallest,largest
  function measure(P){
    frames++
    for(const {name,nx,ny,nodes,area} of meshes){
      const q=nodes.map(([x,y])=>P(name,x,y))
      function triangle(a,b,c){
        const [x,y]=q[a],[u,v]=q[b],[p,r]=q[c]
        const ratio=((u-x)*(r-y)-(p-x)*(v-y))/area
        if(!(ratio>0&&Number.isFinite(ratio)))throw Error('Invalid projection '+id+'/'+name+' frame '+frames)
        if(ratio<min){min=ratio;smallest=name}
        if(ratio>max){max=ratio;largest=name}
        count++
      }
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        const a=i+j*(nx+1),b=a+nx+1
        triangle(a,a+1,b);triangle(a+1,b+1,b)
      }
    }
  }
  for(let x=-1;x<=1;x+=.25)for(let y=-1;y<=1;y+=.25){
    const solve=makeShape10(),yaw=.88*x,roll=.45*yaw,spine=.92*yaw
    const f={...zero,state:'idle',eyeL:1,eyeR:1,gazeX:x,gazeY:y,yaw,pitch:.89*y,roll,
      chest:spine,forelock:.6*yaw+.68*roll,braid:spine,sleeve:spine,attention:0,
      turn:{neck:x,thorax:x,pelvis:x,lookUp:y,lift:y,support:y,leeward:x,flyaway:x,pleat:x,elbow:x}}
    for(let n=0;n<45;n++)solve(id,{...f,time:1.4+(n-45)/60},1/60)
    measure(solve(id,{...f,time:1.4},1/60).project)
  }
  const route=[[-1,1],[1,-1],[-1,-1],[1,1],[1,-1],[-1,1],[0,1],[0,-1]]
  for(const hz of [24,30,60,120]){
    const solve=makeShape10(),motion=behavior()
    for(let j=0;j<hz*9;j++){
      const t=j/hz,[x,y]=t<6?route[Math.floor(t/.75)]:[.93*Math.sin(5*t),.8*Math.cos(4*t)]
      measure(solve(id,motion.step(1/hz,x,y),1/hz).project)
    }
  }
  console.log(JSON.stringify({id,meshes:meshes.length,frames,triangles:count,min,smallest,max,largest}))
}
async function main(){
  const ids=process.argv.slice(2).filter(v=>!v.startsWith('--'))
  const selected=ids.length?ids:['E']
  for(const id of selected)build(id)
  if(process.argv.includes('--audit'))for(const id of selected)await audit(id)
}
main().catch(error=>{console.error(error);process.exitCode=1})
