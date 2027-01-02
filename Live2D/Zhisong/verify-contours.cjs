'use strict'
const {PNG}=require('pngjs')
const {readPsd,initializeCanvas}=require('ag-psd')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const cache=path.resolve(__dirname,'../../.tools/zhisong-qa')
const checks=require('./checkpoints.cjs')
const read=p=>PNG.sync.read(fs.readFileSync(p))
initializeCanvas(()=>{throw Error('Expected raw pixels')},(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}))
function verify(id){
 const dir=path.join(__dirname,'../Zhisong'+id)
 const rig=require(path.join(dir,'rig.json'))
 const plate=read(path.join(dir,rig.source))
 const geometry=require('./geometry-'+id+'.cjs').geometry(id,plate)
 require('./matte.cjs').matte(id,plate,geometry)
 const front=read(path.join(cache,id+'-front.png'))
 const psd=readPsd(fs.readFileSync(path.join(dir,rig.id+'.psd')),{useImageData:true,skipCompositeImageData:true,skipThumbnail:true,throwForMissingFeatures:true})
 const layers=rig.layers.filter(l=>!l.runtimeOnly)
 const [u,v]=rig.origin
 assert.deepEqual(psd.children.map(l=>l.name),layers.map(l=>l.name))
 assert.deepEqual([psd.width,psd.height,front.width,front.height],[rig.width,rig.height,rig.width,rig.height])
 for(const [i,l] of layers.entries()){
   const p=psd.children[i],data=p.imageData
   const png=read(path.join(dir,l.file))
   assert.deepEqual([p.left,p.top,data.width,data.height],[l.x,l.y,l.w,l.h])
   assert.equal(Buffer.compare(Buffer.from(data.data),png.data),0,id+' PSD/PNG mismatch '+l.id)
 }
 const pixel=(img,x,y)=>img.data.subarray(4*(img.width*y+x),4*(img.width*y+x+1))
 const {solid,clear,tips}=checks[id]
 for(const [layer,x,y] of solid){
   const label=id+' '+layer+' @'+x+','+y
   assert.equal(geometry.map[y*plate.width+x],geometry.ids[layer],label+' owner')
   assert.equal(pixel(plate,x,y)[3],255,label+' matte')
   assert.equal(pixel(front,x-u,y-v)[3],255,label+' render')
   const p=psd.children[layers.findIndex(l=>l.id===layer)]
   assert.equal(pixel(p.imageData,x-u-p.left,y-v-p.top)[3],255,label+' PSD')
 }
 for(const [x,y] of clear){
   const label=id+' opening @'+x+','+y
   assert.equal(pixel(plate,x,y)[3],0,label+' matte')
   assert.equal(pixel(front,x-u,y-v)[3],0,label+' render')
 }
 for(const [x,y] of tips){
   const [r,g,b,a]=pixel(front,x-u,y-v)
   assert.ok(a>0&&Math.max(r,g,b)<150,id+' strand @'+x+','+y)
 }
 return {layers:layers.length,solid:solid.length,clear:clear.length,tips:tips.length}
}
module.exports=verify
if(require.main===module)for(const id of Object.keys(checks))console.log(id,verify(id))
