'use strict'
// Source coordinates follow the approved illustration, independent of the
// extracted alpha. Re-run each operator's render tests before this check.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {PNG}=require('../Live2D/node_modules/pngjs')
const root=path.resolve(__dirname,'..')
const data=path.join(root,'.tools','five-defects'),archive=path.join(data,'before')
const solid={
 YaoA1:[[280,120],[278,116],[283,128],[340,148],[493,181],[507,177],[427,186]],
 YaoA2:[[199,620],[193,630],[182,639],[172,647],[386,173],[444,138]],
 YaoB1:[[272,258],[269,296],[267,344],[340,328],[394,327],[454,652]],
 MeilaA1:[[342,101],[411,90],[375,100],[329,809]],
 MeilaA2:[[525,129],[562,150],[537,164],[352,575]],
 MeilaB1:[[255,451],[251,457],[249,459],[245,99],[273,85],[171,290]],
 DagdaA1:[[201,251],[328,203],[396,560],[242,710],[242,738],[457,396],[135,648]],
 DagdaA2:[[483,483],[383,432]],
 LutuoA1:[[458,641],[487,661],[546,748],[524,817]],
 LutuoA2:[[349,750],[351,755],[353,675],[397,802]],
 LutuoB1:[[140,369],[439,464],[336,299],[209,303]],
 ZhisongA1:[[188,164],[102,218],[165,388]],
 ZhisongA2:[[382,430],[400,409],[525,314],[558,266],[338,343]],
 ZhisongB1:[[284,370]]
}
const clear={
 YaoA1:[[435,138]],MeilaA1:[[203,537]],MeilaA2:[[403,521],[401,531]],
 ZhisongA1:[[164,491],[72,220],[106,353],[77,896]],ZhisongA2:[[311,113],[404,525]],
 ZhisongB1:[[91,186],[133,540]]
}
// These contacts are separated by paper or by a visible contour.
// Padding on a foreign layer can become visible only at full travel.
const ownership={
 YaoA1:[[461,288,'weapon'],[444,248,'lockR'],[503,182,'weapon']],
 YaoA2:[[575,133,'handR'],[609,218,'handR'],[627,198,'handR']],
 YaoB1:[[554,331,'ribbon'],[268,258,'bow'],[272,289,'earringL']]
}
const exclusive={
 YaoA1:[[456,271,476,298,'weapon']],
 YaoA2:[[534,131,634,214,'handR']],
 YaoB1:[[552,328,560,344,'ribbon']]
}
const img=file=>PNG.sync.read(fs.readFileSync(file))
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
function pixel(im,x,y){
 if(x<0||y<0||x>=im.width||y>=im.height)return 0
 return im.data[4*(y*im.width+x)+3]
}
function run(key,old){
 const op=key.slice(0,-2),id=key.slice(-2),base=old?archive:root
 const dir=path.join(base,'Live2D',key),cache=old?path.join(archive,op):path.join(root,'.tools',op.toLowerCase()+'-qa')
 const rig=require(path.join(dir,'rig.json')),[ox,oy]=rig.origin,{width:w,height:h,face:f}=rig
 const src=path.resolve(root,'Live2D',key,rig.source)
 const frames=['front','left','right','turn-19','turn-22','turn-25','turn-28','turn-32','turn-42','hover','pet','idle',...rig.expressions]
 const fail=[]
 if(hash(src)!==rig.sha256.toLowerCase()||rig.id!==key||new Set(frames).size!==18)throw Error(key+' source / rig / expressions')
 const layers=rig.layers.map(l=>({...l,img:img(path.join(dir,l.file))}))
 const layer=k=>layers.find(l=>l.id===k)
 const mat=img(path.join(cache,id+'.png'))
 const report={key,frames:frames.length,solid:solid[key].length,clear:clear[key]?.length??0,faceMin:255,holes:0,facePixels:0,fail}
 for(const [x0,y0,x1,y1,owner] of exclusive[key]||[]){
  let stray=0
  for(const l of layers)if(l.id!==owner)
   for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)
    if(pixel(l.img,x-ox-l.x,y-oy-l.y)>32)stray++
  report.stray=stray
  if(stray)fail.push('非目标层残留 '+owner+' '+stray)
 }
 for(const [x,y,owner] of ownership[key]||[]){
  const ink=layers.filter(l=>pixel(l.img,x-ox-l.x,y-oy-l.y)>160).map(l=>l.id)
  if(ink.length!==1||ink[0]!==owner)fail.push('材质归层 '+[x,y]+' '+ink+' / '+owner)
 }
 for(const [set,inside] of [[solid,true],[clear,false]])for(const [x,y] of set[key]||[]){
  const a=pixel(mat,x-ox,y-oy)
  if(inside?a<242:a>25)fail.push((inside?'去底缺口':'去底残留')+' '+[x,y,a])
 }
 // Input ink must belong to the eye. Check only overlying *paint* in
 // this pose's verified clear aperture, never the hidden far eye.
 if(op==='Meila'||op==='Yao'){
  let clipped=0
  const front=layers.slice(layers.indexOf(layer('head'))+1).filter(l=>/^(lock|ear|fringe|bow)/.test(l.id))
  for(const k of ['eyeL','eyeR','lashL','lashR']){
   const l=layer(k)
   for(let y=0;y<l.h;y++)for(let x=0;x<l.w;x++){
    if(pixel(l.img,x,y)<130)continue
    if(front.some(t=>pixel(t.img,l.x+x-t.x,l.y+y-t.y)>128))clipped++
   }
  }
  report.clipped=clipped
  if(clipped)fail.push('眼白或睫毛被前景盖住 '+clipped)
 }
 if(key==='DagdaA1'){
  let count=0
  for(const l of layers.filter(l=>['tail','rearL','rearR','curl'].includes(l.id))){
   for(let y=550;y<=730;y++)for(let x=269;x<=334;x++){
    const a=x-ox-l.x,b=y-oy-l.y,i=4*(a+b*l.w),d=l.img.data
    if(pixel(l.img,a,b)>150&&d[i]>146&&d[i]-d[i+1]>12&&d[i]-d[i+2]>12)count++
   }
  }
  report.skin=count
  if(count)fail.push('发尾层带出肤色 '+count)
 }
 // Track the rigid facial region by matching surrounding hair and cheek
 // pixels to the neutral frame. Static coordinates can hit empty space
 // when a narrow, oblique face turns. Do not align on moving pupils.
 let reference
 function track(d){
  if(!reference){reference=d;return 0}
  let best=Infinity,dx=0,dy=0
  const x0=Math.round(f.cx),y0=Math.round(f.cy)
  function score(x,y){
   let sum=0
   for(let v=-49;v<=45;v+=5)for(let u=-51;u<=51;u+=5){
    if(Math.abs(v)<14&&Math.abs(u)<37)continue
    const a=4*(x0+u+(y0+v)*w),b=a+4*(x+y*w)
    for(let c=0;c<4;c++)sum+=Math.min(80,Math.abs(d[b+c]-reference[a+c]))
   }
   if(sum<best){best=sum;dx=x;dy=y}
  }
  for(let j=-16;j<=16;j+=2)for(let i=-20;i<=20;i+=2)score(i,j)
  const x=dx,y=dy
  for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++)score(i,j)
  return 4*(dx+dy*w)
 }
 const radius=Math.floor(.60*f.r)
 const core=[]
 for(let y=Math.round(f.cy)-radius;y<=Math.round(f.cy)+radius;y++)
 for(let x=Math.round(f.cx)-radius;x<=Math.round(f.cx)+radius;x++)
  if((x-f.cx)**2+(y-f.cy)**2<=radius*radius)core.push(4*(x+y*w)+3)
 const interior=new Uint16Array(w*h)
 for(let i=w;i<w*h;i++)if(mat.data[4*i+3]>=250)interior[i]=1+Math.min(interior[i-1],interior[i-w])
 for(let i=w*(h-1)-1;i>=0;i--)interior[i]=Math.min(interior[i],1+Math.min(interior[i+1],interior[i+w]))
 const det={rows:0,broken:0,split:0}
 let coat=0
 let firstHole,firstFace
 const lastEdit=Math.max(...rig.layers.map(l=>fs.statSync(path.join(dir,l.file)).mtimeMs),
  fs.statSync(path.join(dir,'rig.json')).mtimeMs,fs.statSync(path.join(dir,'export',key+'.p2lrt')).mtimeMs)
 for(const tag of frames){
  const file=path.join(cache,id+'-'+tag+'.png')
  if(!old&&fs.statSync(file).mtimeMs<lastEdit-1000)fail.push('旧帧 '+tag)
  const view=img(file),d=view.data
  if(view.width!==w||view.height!==h)throw Error(key+' size '+tag)
  const offset=track(d)
  for(const base of core){
   const i=base+offset
   if(d[i]<report.faceMin){report.faceMin=d[i];firstFace=[tag,(i>>2)%w+ox,Math.floor((i>>2)/w)+oy]}
  }
  report.facePixels+=core.length
  if(tag==='front'){
   for(let i=0;i<interior.length;i++)if(interior[i]>=5&&d[4*i+3]<222){
    report.holes++
    firstHole??=[i%w+ox,Math.floor(i/w)+oy]
   }
   for(const [set,inside] of [[solid,true],[clear,false]])for(const [x,y] of set[key]||[]){
    const a=pixel(view,x-ox,y-oy)
    if(inside?a<235:a>36)fail.push((inside?'合成缺口':'合成残留')+' '+[x,y,a])
   }
  }
  if(key==='LutuoA1'){
   for(let y=758;y<765;y++)for(let x=529;x<=551;x++){
    const j=4*(x-ox+(y-oy)*w)
    if(d[j+3]>172&&d[j]<99&&d[j]-d[j+1]<10)coat++
   }
  }
  if(key==='LutuoB1'&&tag==='front'){
   report.shoulder=pixel(view,232-ox,271-oy)
   if(report.shoulder>40)fail.push('抬手肩缘补色越界 '+report.shoulder)
  }
  if(key==='LutuoA2'){
   let prev
   for(let y=584;y<796;y++){
    const xs=[]
    for(let x=y<640?362:329;x<413;x++){
     const j=4*(x-ox+(y-oy)*w),r=d[j]
     if(d[j+3]>=86&&r>96&&r-d[j+1]>23&&r-d[j+2]>14)xs.push(x)
    }
    det.rows++
    if(!xs.length||prev&&(prev.at(-1)+1<xs[0]||prev[0]-1>xs.at(-1)))det.broken++
    if(xs.length&&xs.at(-1)-xs[0]+1!==xs.length)det.split++
    prev=xs
   }
  }
 }
 if(key==='LutuoA1'){
  report.coat=coat
  if(coat>1)fail.push('衣摆残留 '+coat)
 }
 if(det.rows){
  report.tail=det
  if(det.broken||det.split)fail.push('尾部不连续或重复 '+JSON.stringify(det))
 }
 if(report.holes)fail.push('中立内部漏底 '+report.holes+' @'+firstHole)
 if(report.faceMin<240)fail.push('脸部内圈透明 '+report.faceMin+' @'+firstFace)
 return report
}
const compare=process.argv.includes('--compare')
const args=process.argv.slice(2).filter(a=>a!=='--compare')
const keys=args.length?args:Object.keys(solid)
const rows=[]
for(const key of keys){
 const before=compare?run(key,true):null,now=run(key,false)
 if(compare){
  const negative={YaoA1:before.faceMin===0,YaoA2:before.clipped>0,
   DagdaA1:before.skin>0,LutuoA2:before.tail?.split>0}
  if(negative[key]===false)throw Error('旧版已知缺陷未检出 '+key)
 }
 rows.push({key,before,now})
 console.log(key,compare?'修前 '+before.fail.length+' 项 /':'',now.fail.length?now.fail.join(' | '):'OK')
}
if(!args.length){
 const out=path.join(root,'预览','五人Live2D实测')
 fs.mkdirSync(out,{recursive:true})
 fs.writeFileSync(path.join(out,'缺损复验'+(compare?'对照':'')+'.json'),JSON.stringify(rows,null,2)+'\n')
}
if(rows.some(r=>r.now.fail.length))process.exitCode=1
