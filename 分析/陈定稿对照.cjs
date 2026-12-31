// Compare the actual desktop neutral frame with identical paper underneath.
// Frame 4 comes from 陈渲染实测.cjs. Only compare the documented screen ROIs.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {PNG}=require('../Live2D/node_modules/pngjs')
const front=require('../赤刃明霄陈设定/正式设定.json').front
const image=file=>PNG.sync.read(fs.readFileSync(path.resolve(__dirname,file)))
const u=image('../赤刃明霄陈设定/'+front),v=image('../.tools/chen-qa/dir4.png')
assert.equal(u.width,v.width);assert.equal(u.height,v.height)
const result={frame:'dir4',width:u.width,height:u.height,background:[244,244,254],areas:[]}
for(const [name,x0,y0,w,h] of [['面部',460,175,114,105],['胸肩与腰',426,320,180,238],['右腿绑带',389,730,90,275]]){
 let sum=0,num=0,max=0,nclose=0
 for(let j=y0;j<y0+h;j++)for(let i=x0;i<x0+w;i++){
  const k=(j*u.width+i)*4,a=v.data[k+3]/255
  let dev=0
  for(let c=0;c<3;c++){
   const d=Math.abs(u.data[k+c]-v.data[k+c]*a-(1-a)*result.background[c])
   sum+=d;dev=Math.max(dev,d);max=Math.max(max,d);num++
  }
  if(dev<=3)nclose++
 }
 result.areas.push({name,x:x0,y:y0,w,h,meanAbsChannelError:sum/num,maxAbsChannelError:max,allChannelsWithin3:nclose/(h*w)})
}
fs.writeFileSync(path.join(__dirname,'陈定稿对照.json'),JSON.stringify(result,null,2)+'\n')
console.table(result.areas)
