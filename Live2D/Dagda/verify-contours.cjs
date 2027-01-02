'use strict'
// Run from the repository root after the build and the controlled render.
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const {PNG}=require('pngjs')
const {readPsd,initializeCanvas}=require('ag-psd')
initializeCanvas(()=>{throw Error('Raw image data required')},
 (width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}))
const root=path.resolve(__dirname,'../..'),cache=path.join(root,'.tools','dagda-qa')
const png=file=>PNG.sync.read(fs.readFileSync(file))
const contacts={
 A1:[[143,506,'L'],[146,568,'L'],[402,506,'R'],[406,558,'R']],
 A2:[[63,211,'L'],[91,214,'L'],[637,702,'R'],[617,751,'R']]
}
const gaps={A1:[[344,671]],A2:[[512,445],[513,450]]}
const opaque={
 A1:[[201,251],[328,203],[396,560],[242,710],[242,738],[457,396],[135,648]],
 A2:[[483,483],[228,314],[260,337],[307,741],[611,697]]
}
const report={}
for(const id of Object.keys(contacts)){
 const name='Dagda'+id,folder=path.join(root,'Live2D',name)
 const rig=JSON.parse(fs.readFileSync(path.join(folder,'rig.json')))
 const {width,height,layers,origin:[ox,oy]}=rig
 const psd=readPsd(fs.readFileSync(path.join(folder,name+'.psd')),{useImageData:true,
    skipCompositeImageData:true,skipThumbnail:true,throwForMissingFeatures:true})
 assert.deepEqual([psd.width,psd.height],[width,height])
 const native=layers.filter(l=>!l.runtimeOnly)
 assert.equal(native.length,psd.children.length)
 const alphas={},parts={}
 let misplaced=0,peakSkinError=0
 for(const l of layers){
   const {data,width:w,height:h}=png(path.join(folder,l.file))
   assert.deepEqual([l.w,l.h],[w,h])
   let ink=0,partial=0
   for(let i=3;i<data.length;i+=4)if(data[i]){
     ink++
     if(data[i]<255)partial++
     if(['tail','rearL','rearR','curl'].includes(l.id)&&l.y+oy+Math.floor(i/(w*4))>=480&&
        data[i]>120&&data[i-3]>136&&data[i-2]>68&&data[i-3]-data[i-2]>=18&&data[i-3]-data[i-1]>=23)
        misplaced++
   }
   assert.ok(ink>0,name+' empty '+l.id)
   alphas[l.id]=(u,v)=>{
     const a=u-l.x-ox,b=v-l.y-oy
     return a>=0&&b>=0&&a<w&&b<h?data[4*(a+b*w)+3]:0
   }
   if(l.runtimeOnly)continue
   const child=psd.children.find(b=>b.name===l.name)
   assert.ok(child,name+' '+l.name)
   assert.deepEqual([child.left,child.top,child.imageData.width,child.imageData.height],[l.x,l.y,w,h])
   assert.ok(Buffer.from(child.imageData.data).equals(data),name+' PSD texture mismatch '+l.name)
   if(/^(ear|boot|blade|rear|tail|leg)/.test(l.id)){
     // A2's ears are in front of a continuous sheet of black hair. Only
     // the standing pose's ear tips border the transparent background.
     if(id==='A2'&&l.id.startsWith('ear')){
       const x=l.id==='earL'?380:471,y=l.id==='earL'?343:346
       assert.ok(alphas[l.id](x,y)>220&&
         Math.max(alphas.mane(x,y),alphas.rearR(x,y),alphas.rearL(x,y))>220,name+' unpainted ear root '+l.id)
     }else if(id==='A1'&&l.id==='legL'){
       // Both edges of the standing lead thigh are over black hair.
       // Check opaque shared pixels, not a silhouette against paper.
       for(const [x,y] of [[199,570],[261,568]])assert.ok(alphas.legL(x,y)===255&&
         Math.max(alphas.rearR(x,y),alphas.rearL(x,y))>220,name+' thigh lacks backing '+[x,y])
     }else assert.ok(partial>8,name+' missing edge coverage '+l.id)
     parts[l.id]={ink,partial}
   }
 }
 for(const [x,y,k] of contacts[id]){
   for(const part of ['blade','hand'])assert.ok(alphas[part+k](x,y)>220,name+' contact '+[x,y,k])
 }
 if(id==='A2')assert.equal(alphas.coatR(483,483),255,name+' collar stud')
 const preview=png(path.join(cache,id+'.png')),front=png(path.join(cache,id+'-front.png'))
 for(const pic of [preview,front])assert.deepEqual([pic.width,pic.height],[width,height])
 const alpha=(pic,x,y)=>pic.data[4*((x-ox)+(y-oy)*width)+3]
 assert.equal(misplaced,0,name+' skin carried by a moving hair or tail layer')
 for(const [x,y] of opaque[id])for(const pic of [preview,front])
    assert.ok(alpha(pic,x,y)>242,name+' lost metal/leather detail '+[x,y])
 const [x0,x1,y0,y1]=id==='A1'?[213,310,80,228]:[374,480,393,492]
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)
   assert.equal(alpha(preview,x,y),255,name+' lost ear or facial highlight '+[x,y])
 // Scan each side independently, on the original plate and at each
 // actual rendered frame. Whole-body IoU misses narrow moving edges.
 const plate=png(path.resolve(folder,rig.source))
 function span(pic,y,side){
   let visible=0
   for(let x=306;x>=265&&x<=348;x+=side){
     const i=4*(pic===plate?y*pic.width+x:(y-oy)*width+x-ox)
     if(pic.data[i]>154&&pic.data[i+1]>110&&pic.data[i+2]>71&&pic.data[i+3]>160)visible++
     else break
   }
   return visible
 }
 const holes=gaps[id].map(([x,y])=>[x,y,alpha(preview,x,y),alpha(front,x,y)])
 for(const [x,y,a,b] of holes)assert.ok(a<90&&b<90,name+' residual paper '+[x,y,a,b])
 const frames=['front','left','right','hover','pet','idle','turn-19','turn-22','turn-25','turn-28','turn-32','turn-42',...rig.expressions]
 // Across the whole tested yaw range these interior windows must remain
 // painted, including where a moving side lock crosses the near ear.
 const jawWindow=id==='A1'?[216,140,301,231]:[402,437,480,498]
 let edges=0,minOverlap=1
 for(const frame of frames){
   const snap=png(path.join(cache,id+'-'+frame+'.png'))
   const [l,t,r,b]=jawWindow
   for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
     const a=snap.data[4*(x+y*width)+3]
     if(a!==255)assert.fail(name+' '+frame+' unpainted face at '+[x,y,a])
   }
   if(id==='A1')for(let y=548;y<=725;y++)for(const side of [-1,1]){
     const err=Math.abs(span(snap,y,side)-span(plate,y,side))
     peakSkinError=Math.max(peakSkinError,err)
     assert.ok(err<=1,name+' skin edge drift '+frame+' y='+y+' side='+side+' error='+err)
   }
   assert.deepEqual([snap.width,snap.height],[width,height])
   let both=0,either=0
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
     const i=4*(x+y*width)+3,shown=snap.data[i]>40,original=preview.data[i]>40
     if(shown&&(x<2||x>=width-2||y<2||y>=height-2))edges++
     if(shown&&original)both++
     if(shown||original)either++
   }
   minOverlap=Math.min(minOverlap,both/either)
 }
 assert.equal(edges,0,name+' clipped')
 assert.ok(minOverlap>.83,name+' silhouette '+minOverlap)
 report[id]={psdMatched:native.length,textureCount:layers.length,parts,contacts:contacts[id],holes,misplaced,
   opaque:opaque[id],jawWindow,...(id==='A1'?{peakSkinError,skinRows:178}:{}),
   frames:frames.length,minSilhouetteIoU:+minOverlap.toFixed(4),clippedPixels:edges}
 console.log(name,'PSD textures matched',native.length,'minimum silhouette overlap',minOverlap)
}
if(process.argv.includes('--record'))
 fs.writeFileSync(path.join(root,'分析','达格达轮廓复验.json'),JSON.stringify(report,null,2)+'\n')
