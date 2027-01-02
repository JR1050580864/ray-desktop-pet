'use strict'
// Run after 遥玫拉复验.cjs. Read the actual WebGL frames, never a second
// rendering of the model. These checks do not rewrite the model or source.
const fs=require('node:fs'),path=require('node:path')
const {PNG}=require('../Live2D/node_modules/pngjs')
const op=process.argv[2]
if(!['Yao','Meila'].includes(op))throw Error('Expected Yao or Meila')
const profile=require('../shared/operators.json')[op],who=profile.name
const cache=path.resolve(__dirname,'../.tools/'+profile.driver+'-qa'),out=path.join(cache,'edges')
const files=['','-front','-left','-right']
const frames=['source','front','left','right']
const {skins}=require('../'+who+'设定/正式设定.json')
const sizes=Object.fromEntries(Object.entries(skins).map(([id,s])=>[id,s.size]))
const detail=op==='Yao'?{
 A1:[[276,132,'眼睛和耳侧'],[446,442,'握点和吊牌'],[239,745,'靴口与白裙摆'],[300,362,'腰带'],[544,232,'杖环与气泡']],
 A2:[[414,163,'眨眼和追视'],[245,345,'手杖'],[547,165,'托泡泡'],[217,722,'裙摆和屈膝'],[116,836,'靴侧']],
 B1:[[374,325,'额发与垂饰'],[308,589,'叠手和匣盖'],[522,780,'鞋底与台面'],[459,642,'前景金鱼'],[222,469,'衣袖和飘带']]
}:{
 A1:[[375,91,'发际和眼睑'],[220,327,'手与炮柄'],[547,310,'另一侧袖口和手掌'],[372,724,'腿带和尾巴'],[359,940,'鞋口和鞋跟']],
 A2:[[543,145,'斜视和耳坠'],[340,351,'承托处'],[159,123,'炮体'],[497,660,'尾环'],[322,925,'足踝和鞋底']],
 B1:[[263,103,'锁骨以上'],[145,156,'面具与手指'],[448,457,'提箱'],[301,531,'花边与腿带'],[397,921,'长裙拖尾和鞋底']]
}
const bg={dark:[25,35,49],light:[250,247,243]}
const ids=process.argv.length>3?[...new Set(process.argv.slice(3))]:Object.keys(sizes)
if(ids.some(id=>!Object.hasOwn(sizes,id)))throw Error('Expected A1, A2 or B1')
fs.mkdirSync(out,{recursive:true})
const save=(name,png)=>fs.writeFileSync(path.join(out,name+'.png'),PNG.sync.write(png,{deflateLevel:4}))
const read=(name)=>PNG.sync.read(fs.readFileSync(path.join(cache,name+'.png')))
const round=x=>+x.toFixed(6)

// Foreground is 8-connected. Holes are 4-connected background components
// disjoint from the canvas border. Keep tiny islands in the count as well.
function regions(mask,w,queue,holes=false){
 const dirs=holes?[1,-1,w,-w]:[1,-1,w,-w,w+1,w-1,-w+1,-w-1]
 const n=mask.length,list=[]
 for(let i=0;i<n;i++){
   if(!mask[i])continue
   mask[i]=0;queue[0]=i
   let x0=w,y0=n,x1=0,y1=0,border=false,total=1
   for(let j=0;j<total;j++){
     const k=queue[j],x=k%w,y=k/w|0
     if(x<x0)x0=x;if(x>x1)x1=x
     if(y<y0)y0=y;if(y>y1)y1=y
     const side=x===0||x===w-1
     if(side||k<w||k>=n-w)border=true
     for(const s of dirs){
       const p=k+s
       if(!mask[p]||side&&Math.abs(p%w-x)>1)continue
       mask[p]=0;queue[total++]=p
     }
   }
   if(!holes||!border)list.push({pixels:total,box:[x0,y0,x1,y1]})
 }
 return list.sort((a,b)=>b.pixels-a.pixels)
}
function summarize(groups){
 return {count:groups.length,pixels:groups.reduce((n,g)=>n+g.pixels,0),
   significant:groups.filter(g=>g.pixels>=4).length,largest:groups.slice(0,16)}
}
function scan({width:w,height:h,data:d},queue){
 const n=w*h,solid=new Uint8Array(n),holes=new Uint8Array(n),bright=new Uint8Array(n)
 let opaque=0,soft=0,edge=0,clip=0,margin=Math.min(w,h)
 for(let i=0;i<n;i++){
   const k=4*i,a=d[k+3]
   if(a>0&&a<255)soft++
   if(a<128){holes[i]=1;continue}
   solid[i]=1;opaque++
   const x=i%w,y=i/w|0,space=Math.min(x,y,w-x-1,h-y-1)
   if(space<margin)margin=space
   if(!space)clip++
 }
 for(let i=w;i<n-w;i++)if(solid[i]&&!(solid[i-1]&&solid[i+1]&&solid[i-w]&&solid[i+w])){
   edge++
   const k=4*i
   if(Math.min(d[k],d[k+1],d[k+2])>=225)bright[i]=1
 }
 const [body,...islands]=regions(solid,w,queue)
 return {opaque,soft,edge,clip,margin,body,islands:summarize(islands),
   holes:summarize(regions(holes,w,queue,true)),brightEdge:summarize(regions(bright.slice(),w,queue)),bright}
}
// Deliberate secondary motion shifts the tail, cloth ties and hair even in
// the neutral frame. Measure *both* exact overlap and differences beyond two
// pixels. Highlight the latter on a diagnostic matte for human review.
function compare(id,source,front,oldBright,newBright,queue){
 const {width:w,height:h,data:a}=source,b=front.data,n=w*h
 const missing=new Uint8Array(n),extra=new Uint8Array(n),white=new Uint8Array(n)
 const map=new PNG({width:w,height:h})
 let either=0,both=0,diff=0
 const near=(i,test)=>{
   const x=i%w,y=i/w|0
   for(let j=Math.max(0,y-2);j<=Math.min(h-1,y+2);j++)
     for(let u=Math.max(0,x-2);u<=Math.min(w-1,x+2);u++)if(test(j*w+u))return true
   return false
 }
 for(let i=0;i<n;i++){
   const p=i*4,s=a[p+3]>=128,t=b[p+3]>=128
   either+=+(s||t);both+=+(s&&t)
   diff+=Math.abs(a[p+3]-b[p+3])
   if(s&&!t&&!near(i,j=>b[4*j+3]>=128))missing[i]=1
   if(t&&!s&&!near(i,j=>a[4*j+3]>=128))extra[i]=1
   if(newBright[i]&&!near(i,j=>oldBright[j]))white[i]=1
   const c=missing[i]?0xff5653ff:extra[i]?0x23d2e5ff:white[i]?0xffc542ff:t?0x535e6dff:0x141c29ff
   map.data.writeUInt32BE(c,p)
 }
 save(id+'-delta',map)
 return {iou:round(both/(either||1)),alphaError:round(diff/(255*(either||1))),
   missing:summarize(regions(missing,w,queue)),extra:summarize(regions(extra,w,queue)),
   newBrightEdge:summarize(regions(white,w,queue))}
}
// Pixel-area averaging in premultiplied alpha, evaluated directly from the
// source. A desktop-sized proof simulates scaling; it is not a window capture.
function tile(board,src,color,x0,y0,w,h,sx=0,sy=0,sw=src.width,sh=src.height){
 const {width:W,data:d}=src,dx=sw/w,dy=sh/h,denom=255*dx*dy
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const x1=sx+x*dx,x2=sx+(x+1)*dx,y1=sy+y*dy,y2=sy+(y+1)*dy
   let r=0,g=0,b=0,a=0
   for(let v=Math.floor(y1);v<Math.min(src.height,y2);v++)
     for(let u=Math.floor(x1);u<Math.min(W,x2);u++){
       const k=4*(v*W+u)
       const weight=d[k+3]*(Math.min(u+1,x2)-Math.max(u,x1))*(Math.min(v+1,y2)-Math.max(v,y1))
       a+=weight;r+=weight*d[k];g+=weight*d[k+1];b+=weight*d[k+2]
     }
   const p=4*((y+y0)*board.width+x+x0),rest=denom-a
   board.data[p]=Math.round((r+rest*color[0])/denom)
   board.data[p+1]=Math.round((g+rest*color[1])/denom)
   board.data[p+2]=Math.round((b+rest*color[2])/denom)
   board.data[p+3]=255
 }
}
function sheet(id,images){
 const [W,H]=sizes[id],w=380,h=314,gap=4
 const cards=detail[id].map(([cx,cy,label])=>({label,
   x:Math.max(0,Math.min(W-w,cx-skins[id].origin[0]-w/2)),y:Math.max(0,Math.min(H-h,cy-skins[id].origin[1]-h/2))}))
 for(const [key,color] of Object.entries(bg)){
   const board=new PNG({width:(w+gap)*4-gap,height:(h+gap)*cards.length-gap})
   board.data.fill(255)
   cards.forEach(({x,y},j)=>images.forEach((src,i)=>tile(board,src,color,i*(w+gap),j*(h+gap),w,h,x,y,w,h)))
   save(id+'-'+key,board)
 }
 for(const height of [220,650]){
   const width=Math.round(W*height/H)
   const board=new PNG({width:width*4,height:height*2})
   Object.values(bg).forEach((color,j)=>images.forEach((src,i)=>tile(board,src,color,i*width,j*height,width,height)))
   save(id+'-'+height,board)
 }
 return {width:w,height:h,cards}
}
const report={}
for(const id of ids){
 const images=files.map(file=>read(id+file)),[w,h]=sizes[id]
 if(images.some(im=>im.width!==w||im.height!==h))throw Error(id+' expects '+w+' x '+h)
 const queue=new Int32Array(w*h),item=report[id]={width:w,height:h}
 const masks=images.map((image,i)=>{
   const {bright,...info}=scan(image,queue)
   item[frames[i]]=info
   if(info.clip||!info.body)process.exitCode=1
   return bright
 })
 item.neutral=compare(id,images[0],images[1],masks[0],masks[1],queue)
 item.crops=sheet(id,images)
 const m=item.neutral
 console.log(id,'IoU',m.iou,'missing / extra / bright',m.missing.pixels,m.extra.pixels,m.newBrightEdge.pixels,
   'islands',frames.map(key=>item[key].islands.significant),'holes',frames.map(key=>item[key].holes.significant))
}
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n')
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>${who}轮廓复验</title>
<style>body{margin:2em auto;width:min(95%,1560px);font:16px/1.6 'Microsoft YaHei',sans-serif;color:#213045}
img{max-width:100%;display:block;margin:1em 0}th,td{padding:.4em 1.5em;border-bottom:1px solid #ccc;text-align:right}
h2{margin-top:2em;border-top:2px solid #34465e;padding-top:1em}small{color:#556575}</style>
<h1>${who}轮廓复验</h1><p>各图从左至右为透明底原稿、正面、左转、右转。放大查看时点击图片打开原尺寸。</p>
<p>轮廓按透明度 128 分界。独立块和透孔只统计面积至少 4 像素的区域。高光包括原画中的白色材质。全部坐标与小区域记录见 <a href="report.json">测量明细</a>。</p>`
const pic=(id,suffix)=>`<a href="${id}-${suffix}.png"><img loading="lazy" src="${id}-${suffix}.png" alt="${id} ${suffix}"></a>`
const sections=ids.map(id=>{
 const it=report[id],m=it.neutral
 return `<h2>${id}　${it.width} × ${it.height}</h2><table><tr><th>画面</th><th>最小边距</th><th>独立块</th><th>透孔</th><th>亮边像素</th></tr>
 ${frames.map((key,i)=>`<tr><td>${['原稿','正面','左转','右转'][i]}</td><td>${it[key].margin}</td><td>${it[key].islands.significant}</td><td>${it[key].holes.significant}</td><td>${it[key].brightEdge.pixels}</td></tr>`).join('')}</table>
 <h3>桌宠小窗缩放模拟</h3><p>按预览画面等比缩放到 220 和 650 像素高，上排深底，下排浅底。</p>
 ${pic(id,220)}${pic(id,650)}
 <h3>原尺寸局部</h3><p>从上到下依次为${it.crops.cards.map(c=>c.label).join('、')}。</p>
 ${pic(id,'dark')}${pic(id,'light')}
 <h3>正面与原稿轮廓差异</h3><p>交并比 ${(100*m.iou).toFixed(3)}%。超过两像素容差的缺失处用红色标出（${m.missing.pixels} 像素），新增处用青色标出（${m.extra.pixels} 像素），新增亮边用黄色标出（${m.newBrightEdge.pixels} 像素）。正面保留极小的姿态差和边缘采样差。</p>
 ${pic(id,'delta')}`
})
fs.writeFileSync(path.join(out,'index.html'),html+sections.join('\n')+'</html>\n')
