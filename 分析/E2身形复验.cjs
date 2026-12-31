// 先用 E套验收.cjs 渲染相同的正面姿态，再运行 node 分析/E2身形复验.cjs。
// 只读取原始透明截图，不缩放、不合成底色、不修改模型。
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {PNG} = require('node:module').createRequire(require.resolve('../Live2D/package.json'))('pngjs')
const root = path.resolve(__dirname, '..', '.tools')
const work = 'e2-v5-hd-check'
const previous = 'e2-hd-before-d9/preview/E2-4.png'
const inputs = {D9:work+'/D-4.png'}
if (fs.existsSync(path.join(root,previous))) inputs.E2原版 = previous
inputs.E当前 = work+'/E-4.png'

// 双侧等宽取样。避开鼻尖、下唇、肚脐、腰饰、腿带、轮廓和后发。
const patches = {
  双颊:[[469,355,487,370],[504,355,522,370]],
  腹部:[[448,648,483,708],[512,648,547,708]],
  右大腿:[[516,928,586,977]],
  右小腿:[[546,1280,580,1330]]
}
// 以种子点所在的肤色连续段为准。肩臂跨距取左右两段的外边界。
const bands = {
  肩臂外缘跨距:[475,485,387,598],
  腰部:[650,669,495],
  右大腿:[940,960,555],
  左膝:[1150,1170,440],
  右膝:[1150,1170,545],
  左小腿:[1290,1310,420],
  右小腿:[1290,1310,566]
}
const shoulders = {左肩:[390,398],右肩:[584,592]}
const range = (a,b) => Array.from({length:b-a+1},(_,i)=>a+i)
function median(data) {
  const sorted=data.slice().sort((a,b)=>a-b), k=sorted.length>>1
  return sorted.length%2?sorted[k]:(sorted[k-1]+sorted[k])/2
}
const map = (obj,fn) => Object.fromEntries(Object.entries(obj).map(([key,val])=>[key,fn(val,key)]))

function inspect(file) {
  const {width,height,data}=PNG.sync.read(fs.readFileSync(path.join(root,file)))
  if (width!==990||height!==1800) throw Error(file+' 需要 990 × 1800 的正面截图')
  const index=(x,y)=>4*(y*width+x)
  function skin(x,y) {
    const i=index(x,y),r=data[i],g=data[i+1],b=data[i+2]
    return data[i+3]>=240 && r>=215 && g>=150 && g-b>=-5 && g-b<16 && r-g>=4
  }
  function tone(boxes,key) {
    const sum=[0,0,0]
    let count=0,matched=0
    for(const [x0,y0,x1,y1] of boxes) for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) {
      const i=index(x,y)
      for(let c=0;c<3;c++)sum[c]+=data[i+c]
      if (skin(x,y)) matched++
      count++
    }
    if (matched<count*.98) throw Error(file+' '+key+' 取色框可能被遮挡，请核对截图')
    return sum.map(v=>v/count)
  }
  function heightAt([a,b],key) {
    return median(range(a,b).map(x=>{
      for(let y=425,n=0;y<=490;y++) {
        n=skin(x,y)?n+1:0
        if(n===6)return y-5
      }
      throw Error(file+' '+key+' 未找到稳定的肩缘，x='+x)
    }))
  }
  function span([top,bottom,left,right=left],key) {
    const widths=range(top,bottom).map(y=>{
      if(!skin(left,y)||!skin(right,y)) throw Error(file+' '+key+' 测点偏离可见肤区，y='+y)
      let l=left,r=right
      while(l>0&&skin(l-1,y))l--
      while(r+1<width&&skin(r+1,y))r++
      return r-l+1
    })
    return median(widths)
  }
  const 宽度=map(bands,span)
  return {肩缘纵坐标:map(shoulders,heightAt),宽度,
    腰肩比:宽度.腰部/宽度.肩臂外缘跨距,肤色RGB:map(patches,tone)}
}

const data=map(inputs,inspect)
const report={
  标题:'莱伊 · E 与 D 第九版正面身形及肤色实测',
  来源:inputs,
  方法:[
    '受控 WebGL 正面截图，990 × 1800 像素。源路径相对 .tools，坐标原点在画面左上，左右按画面方向。',
    '肩缘在指定各列从 y=425 向下找连续六个肤色像素的起点，取中位纵坐标。横截面记录起止行及肤色种子列，每行测连续肤区后取宽度中位数。行列均含两端。',
    '肩臂外缘跨距从左上臂外侧量至右上臂外侧，包含中间的衣装。其余宽度只量可见肤区。腰肩比为腰部宽度除以肩臂外缘跨距。',
    '肤区判定采用 8 位通道，A≥240、R≥215、G≥150、−5≤G−B<16、R−G≥4。取色框为 [左,上,右,下]，不含右、下边界，按框内所有像素计算 RGB 均值。',
    '测量受发丝、服饰遮挡、明暗和边缘混色影响，反映固定画面下的可见轮廓，不能推算骨点、被遮挡部分或其他角度的实际尺寸。'
  ],
  肩缘列:shoulders,横截面:bands,取色框:patches,实测:data
}
const output=JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(3):v,2)
fs.writeFileSync(path.join(root,work,'shape.json'),output+'\n')
for(const [name,result] of Object.entries(JSON.parse(output).实测))console.log(name,result)
// Leave room for subpixel rasterisation differences across graphics drivers.
for(const metric of ['肩缘纵坐标','宽度','肤色RGB']){
  for(const [key,value] of Object.entries(data.D9[metric])){
    const current=[].concat(data.E当前[metric][key])
    if([].concat(value).some((v,i)=>Math.abs(v-current[i])>(metric==='肤色RGB'?4:5)))
      throw Error('请对照 D9 核查 E 的'+key+metric)
  }
}
