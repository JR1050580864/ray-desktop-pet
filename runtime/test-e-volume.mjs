// node --no-warnings runtime/test-e-volume.mjs [--save]
// Check material widths separately from the moving silhouette. An arm may
// disappear behind the top, but the hidden cloth must retain its shape.
import assert from 'node:assert/strict'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {Behavior} from './motion.mjs'
import {makeShape9} from './puppet9.mjs'
import {makeShape10} from './puppet10.mjs'

const file=path=>new URL(path,import.meta.url)
const read=path=>JSON.parse(readFileSync(file(path)))
const sheet=read('../shared/ray.json')
const keys=read('../分析/E2扭肩输入.json')
const driver=()=>new Behavior({...sheet,head:{...sheet.head,radius:0}},()=>.5)
const initial=driver().step(1/60,0,0)
const rest=Object.fromEntries(Object.entries(initial).map(([k,v])=>[k,typeof v==='number'?0:v]))
function held(a){
  return {...rest,time:1.4,state:'idle',eyeL:1,eyeR:1,gazeX:a,yaw:.88*a,roll:.396*a,
    turn:{neck:a,thorax:a,pelvis:a,lookUp:0,lift:0,support:0,leeward:a,flyaway:a,pleat:a,elbow:a}}
}

// Rows use screen coordinates. D's chest cut is centred slightly right.
// Strip endpoints stay inside the painted contour on both sides.
const points={
  D:{chest:['chest',275,-44,4,52],arm:['shoulder',275,58,77],patch:[4,275,35,18]},
  E:{chest:['body',280,-60,0,60],arm:['arm',280,61,72],patch:[0,280,42,18]}
}
function widths(P,{chest,arm}){
  const [layer,y,l,c,r]=chest,[name,h,a,b]=arm
  const mid=P(layer,c,y)[0]
  return [mid-P(layer,l,y)[0],P(layer,r,y)[0]-mid,
    P(name+'L',-a,h)[0]-P(name+'L',-b,h)[0],
    P(name+'R',b,h)[0]-P(name+'R',a,h)[0]]
}

// Two triangles per cell, wound as in layers4. Compute the local deformation
// relative to the same triangle on the resting model, including any initial
// nonlinear registration. The singular value ratio ignores rigid rotation.
function patchProbe(front,{chest:[name],patch:[cx,cy,w,h]}){
  const nx=10,ny=6,stride=nx+1
  const sample=P=>Array.from({length:stride*(ny+1)},(_,i)=>
    P(name,cx+w*(2*(i%stride)/nx-1),cy+h*(2*Math.floor(i/stride)/ny-1)))
  const base=sample(front),triangles=[]
  function triangle(i,j,k){
    const [x,y]=base[i],[u,v]=base[j],[p,q]=base[k]
    const det=(u-x)*(q-y)-(v-y)*(p-x)
    assert(det>0,'Invalid frontal patch')
    triangles.push([i,j,k,(q-y)/det,(x-p)/det,(y-v)/det,(u-x)/det])
  }
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const i=y*stride+x
    triangle(i,i+1,i+stride)
    triangle(i+1+stride,i+stride,i+1)
  }
  return P=>{
    const v=sample(P)
    let minArea=Infinity,maxAspect=1
    for(const [i,j,k,e,f,g,h] of triangles){
      const [x,y]=v[i],[u,w]=v[j],[p,q]=v[k]
      const a=(u-x)*e+(p-x)*g,b=(u-x)*f+(p-x)*h
      const c=(w-y)*e+(q-y)*g,d=(w-y)*f+(q-y)*h
      const det=a*d-b*c,sum=a*a+b*b+c*c+d*d
      assert(det>0&&Number.isFinite(sum),'Fold or invalid central fabric triangle')
      minArea=Math.min(minArea,det)
      maxAspect=Math.max(maxAspect,(sum+Math.sqrt(Math.max(0,sum*sum-4*det*det)))/(2*det))
    }
    return {minArea,maxAspect}
  }
}
function measure(id,make){
  const front=make()(id,held(0),0).project,region=points[id==='E2'?'E':id]
  const neutral=widths(front,region),probe=patchProbe(front,region)
  assert(neutral.every(x=>x>0),'Invalid frontal widths')
  function pose(P){
    const ratios=widths(P,region).map((x,i)=>x/neutral[i])
    assert(ratios.every(x=>x>0&&Number.isFinite(x)),'Reversed width or invalid projection')
    return {chest:ratios.slice(0,2),arm:ratios.slice(2),...probe(P)}
  }
  const turns=[-1,-.5,0,.5,1].map(turn=>({turn,...pose(make()(id,held(turn),0).project)}))
  function reversal(hz){
    const solve=make(),motion=driver(),minChest=[Infinity,Infinity]
    let minArea=Infinity,maxAspect=1,j=1
    for(let i=0;i<keys.at(-1)[0]*hz/60;i++){
      const t=i*60/hz
      while(keys[j][0]<=t)j++
      const [a,x]=keys[j-1],[b,y]=keys[j],u=(t-a)/(b-a)
      const f=motion.step(1/hz,x+(y-x)*u*u*(3-2*u),0)
      const row=pose(solve(id,f,1/hz).project)
      for(let k=0;k<2;k++)minChest[k]=Math.min(minChest[k],row.chest[k])
      minArea=Math.min(minArea,row.minArea)
      maxAspect=Math.max(maxAspect,row.maxAspect)
    }
    return {minChest,minArea,maxAspect}
  }
  return {neutral,turns,reversal:Object.fromEntries([24,30,60,120].map(hz=>[hz,reversal(hz)]))}
}

const source=file('../.tools/e2-before-volume/runtime/puppet10.mjs')
const report={
  method:'各套装以自身正面为基准。neutral 是左右半胸、左右上臂的原始宽度，高度按 980 计。chest 和 arm 为对应横向宽度比，顺序均为画面左、右。turn 为负向左转，为正向右转。测量投影上的衣料和手臂，不含遮挡和光照。',
  patch:'points 中 chest 依次为图层、纵坐标、左端、中线、右端，arm 为图层前缀、纵坐标、内外端距中心的距离。patch 是中央衣料的中心、半宽和半高。10 × 6 格共 120 个采样三角形，minArea 为相对正面的最小有向面积比，maxAspect 为局部最大与最小拉伸之比，越接近 1 越均匀。',
  motion:'按 E2扭肩输入.json 的 9 秒轨迹缓转、停留、左右折返及归中，逐帧取两侧最小宽度比 minChest 和整块衣料的变形极值。',
  points,D9:measure('D',makeShape9)
}
if(existsSync(source)&&existsSync(new URL('lib/p2l.js',source)))
  report.before=measure('E2',(await import(source)).makeShape10)
report.after=measure('E',makeShape10)
const json=JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(5):v,2)+'\n'
process.stdout.write(json)

for(const row of report.after.turns){
  const far=row.turn<0?0:1
  assert(row.chest[far]>=.60,'Far chest collapsed at turn '+row.turn)
  if(Math.abs(row.turn)===1){
    assert(row.chest[far]+.05<row.chest[1-far],'Missing foreshortening at turn '+row.turn)
    assert(row.arm[far]>=.60,'Receding upper arm collapsed at turn '+row.turn)
  }
  assert(row.minArea>.4&&row.maxAspect<2,'Static fabric distortion at turn '+row.turn)
}
for(const [hz,row] of Object.entries(report.after.reversal)){
  assert(Math.min(...row.minChest)>=.60,hz+' Hz chest collapsed on reversal')
  assert(row.minArea>.25&&row.maxAspect<3,hz+' Hz transient fabric distortion')
}
if(process.argv.includes('--save'))writeFileSync(file('../分析/E2-D9侧转质感实测.json'),json)
