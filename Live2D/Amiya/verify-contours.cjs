'use strict'
// node Live2D/Amiya/verify-contours.cjs [--record] [--no-before]
// Independent raster checks. Do not import the contour generator or its knots.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {PNG} = require('pngjs')
const {readPsd,initializeCanvas} = require('ag-psd')
initializeCanvas(() => {throw Error('Expected raw PSD pixels')},
  (width,height) => ({width,height,data:new Uint8ClampedArray(width*height*4)}))

const repo = path.resolve(__dirname,'../..')
const current = path.join(repo,'Live2D')
const snapshot = path.join(repo,'.tools/amiya-legs-before/Live2D')
const flags = process.argv.slice(2)
for (const flag of flags) assert.ok(['--record','--no-before','--legs-only'].includes(flag),'Unknown option '+flag)
const legsOnly = flags.includes('--legs-only')
const compare = !flags.includes('--no-before') && fs.existsSync(snapshot)
assert.ok(!legsOnly || !flags.includes('--record'),'只测腿部时不覆盖完整记录')

// Inclusive y in the original plates. L/R are screen sides. Start each seam
// below the skirt or coat flap. Leave out cuffs, shoe openings, ear tips and
// hood contacts. Both the PNG and PSD must still match over the entire part.
const zones = {
  A1:{
    legL:{lining:[[1064,1100],[936,1100]],calf:[1128,1440],ankle:[1468,1493]},
    legR:{lining:[957,1094],calf:[1120,1490]},
    earL:{ear:[35,193]}, earR:{ear:[88,208]}
  },
  A2:{
    legL:{lining:[[926,978],[837,978]],calf:[1000,1265],ankle:[1294,1311]},
    legR:{lining:[865,978],calf:[1000,1311]},
    earL:{ear:[79,197]}, earR:{ear:[144,217]}
  },
  // B: the two sides meet each ornament at different heights. Omit the
  // hoop and tassel on the affected side while still testing the free rim.
  B:{
    earL:{upper:[111,121],ear:[[148,292],[219,274]]},
    earR:{ear:[[210,275],[231,299]]}
  }
}
const round = n => +n.toFixed(5)
const read = file => fs.readFileSync(file)
const failures = []
function load(root,id) {
  const dir = path.join(root,'Amiya'+id)
  const rig = JSON.parse(read(path.join(dir,'rig.json')))
  assert.equal(rig.id,'Amiya'+id)
  const psd = readPsd(read(path.join(dir,rig.id+'.psd')),{
    useImageData:true,skipCompositeImageData:true,skipThumbnail:true,throwForMissingFeatures:true
  })
  assert.deepEqual([psd.width,psd.height],[rig.width,rig.height],rig.id+' PSD 画幅')
  return key => {
    const matches = rig.layers.filter(l => l.id===key)
    assert.equal(matches.length,1,rig.id+'/'+key+' rig 图层')
    const {x,y,w,h,file,name} = matches[0]
    const png = PNG.sync.read(read(path.join(dir,file)))
    const layers = psd.children.filter(l => l.name===name)
    const label = rig.id+'/'+key+' '+name
    assert.equal(layers.length,1,label+' PSD 同名层')
    const {left,top,imageData} = layers[0]
    assert.deepEqual([left,top,imageData.width,imageData.height],[x,y,w,h],label+' PSD 定位')
    assert.deepEqual([png.width,png.height],[w,h],label+' PNG 尺寸')
    let alphaMismatch=0, rgbMismatch=0
    for (let i=0;i<png.data.length;i+=4) {
      const a=png.data,b=imageData.data
      if (a[i+3]!==b[i+3]) alphaMismatch++
      if (a[i]!==b[i] || a[i+1]!==b[i+1] || a[i+2]!==b[i+2]) rgbMismatch++
    }
    assert.equal(alphaMismatch+rgbMismatch,0,label+' PSD 与 PNG 通道不一致')
    const part={x,y,w,h,data:png.data,match:{name,x,y,w,h,pixels:w*h,alphaMismatch,rgbMismatch}}
    if (id==='B') {
      const accessory=rig.layers.find(l=>l.id==='tassel'+key.at(-1))
      const {data}=PNG.sync.read(read(path.join(dir,accessory.file)))
      part.underTassel=(u,v)=>{
        const dx=u-accessory.x,dy=v-accessory.y
        return dx>=0 && dy>=0 && dx<accessory.w && dy<accessory.h &&
          data[4*(dy*accessory.w+dx)+3]>0
      }
    }
    return part
  }
}

// Transparent voids use 4-connectivity so diagonal ink seals the outline.
// Detect disconnected paint with 8-connectivity, including one-pixel islands.
function topology({w,h,x,y,data,underTassel}) {
  const marks = new Int32Array(w*h),queue = new Int32Array(w*h)
  const islands=[],holes=[]
  let component=0,excludedTasselPixels=0
  for (let i=0;i<marks.length;i++) {
    if (marks[i]) continue
    const paint = data[i*4+3]>0
    let size=1,border=false,left=w,top=h,right=0,bottom=0
    queue[0]=i
    marks[i]=++component
    for(let k=0;k<size;k++) {
      const j=queue[k],u=j%w,v=Math.floor(j/w)
      left=Math.min(left,u); top=Math.min(top,v)
      right=Math.max(right,u); bottom=Math.max(bottom,v)
      if (!u||!v||u===w-1||v===h-1) border=true
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
        if ((!paint&&dx&&dy)||u+dx<0||u+dx>=w||v+dy<0||v+dy>=h) continue
        const p=j+dx+dy*w
        if (marks[p] || (data[p*4+3]>0)!==paint) continue
        marks[p]=component
        queue[size++]=p
      }
    }
    if (!paint && !border && underTassel) {
      let covered=0
      for(let k=0;k<size;k++) if(underTassel(x+queue[k]%w,y+Math.floor(queue[k]/w))) covered++
      excludedTasselPixels+=covered
      size-=covered
    }
    if (size && (paint||!border)) (paint?islands:holes).push({component,size,box:[left+x,top+y,right+x,bottom+y]})
  }
  islands.sort((a,b)=>b.size-a.size)
  const main=islands.shift()
  assert.ok(main,'裁片完全透明')
  return {marks,main,holes,islands,excludedTasselPixels}
}

// Recheck old opaque highlights in document coordinates, away from the AA
// band. A change of crop origin must not count as a change of the painting.
function checkHighlights(old,now,scans) {
  const {inner,outer}=scans.ear||scans.calf
  const start=Math.max(inner.from,outer.from),end=Math.min(inner.to,outer.to)
  const r=old.underTassel?5:3
  let sampled=0,unchanged=0
  for(let y=start;y<=end;y++) for(let x=old.x+r;x<old.x+old.w-r;x++) {
    const i=4*((y-old.y)*old.w+x-old.x),d=old.data
    if (d[i+3]!==255 || Math.max(d[i],d[i+1],d[i+2])<180) continue
    let solid=true
    for(let j=-r;j<=r;j++) if (d[i+j*4+3]!==255) solid=false
    if (!solid || old.underTassel?.(x,y)) continue
    sampled++
    const k=4*((y-now.y)*now.w+x-now.x)
    if (x>=now.x && x<now.x+now.w && d.readUInt32LE(i)===now.data.readUInt32LE(k)) unchanged++
  }
  return {start,end,margin:r,sampled,unchanged}
}

function measure(plate,section,key) {
  const {x,y,w,h,data,match}=plate
  const {marks,main,holes,islands,excludedTasselPixels}=topology(plate)
  function sample(row,sign) {
    const start=(row-y)*w
    assert.ok(row>=y && row<y+h,'裁片缺行 '+row)
    let a=start,b=start+w-1
    while (a<=b && marks[a]!==main.component) a++
    while (b>=a && marks[b]!==main.component) b--
    assert.ok(b-a>=6,key+' 主轮廓过窄或中断 y='+row)
    // Effective edge = exterior pixel boundary plus the missing fractional
    // coverage on that side. Never round the edge to a threshold crossing.
    const edge=sign>0?a:b
    let position=x+edge-start-sign*.5,partial=0,first=-1
    for (let p=edge;sign*(2*p-a-b)<0;p+=sign) {
      const alpha=data[p*4+3]
      if (first<0 && alpha>=192) first=p
      if (alpha===255) break
      position+=sign*(1-alpha/255)
      if (alpha>0) partial++
    }
    // Only neutral, bright outer rims with a steep drop directly inward.
    // Warm highlights and highlights further inside the paint are not defects.
    let bright=null
    if (!plate.underTassel && first>=0) {
      const i=first*4,j=(first+sign)*4
      const lo=Math.min(data[i],data[i+1],data[i+2]),hi=Math.max(data[i],data[i+1],data[i+2])
      if (lo>=155 && hi-lo<=24 && data[j+3]>=220 && lo-Math.max(data[j],data[j+1],data[j+2])>=55)
        bright=[x+first-start,row]
    }
    return {position,partial,bright}
  }
  const scans={}
  for (const [zone,range] of Object.entries(section)) {
    scans[zone]={}
    for (const sign of [1,-1]) {
      const side=(key.endsWith('L')===(sign>0))?'outer':'inner'
      const [from,to]=Array.isArray(range[0])?range[sign>0?0:1]:range
      const positions=[],second=[],bright=[]
      let transitionPixels=0,transitionRows=0
      for (let row=from;row<=to;row++) {
        const {position,partial,bright:point}=sample(row,sign)
        positions.push(position)
        if (positions.length>=3) second.push(Math.abs(position-2*positions.at(-2)+positions.at(-3)))
        if (point) bright.push(point)
        if (partial) transitionRows++
        transitionPixels+=partial
      }
      const peak=Math.max(...second),peakY=from+1+second.indexOf(peak)
      second.sort((a,b)=>a-b)
      const sum=second.reduce((s,a)=>s+a,0)
      scans[zone][side]={from,to,rows:positions.length,transitionRows,transitionPixels,
        sumAbsD2:round(sum),meanAbsD2:round(sum/second.length),
        p95AbsD2:round(second[Math.ceil(second.length*.95)-1]),maxAbsD2:round(peak),peakY,
        brightRimRows:plate.underTassel?null:bright.length,examples:bright.slice(0,3)}
    }
  }
  return {match,holes,islands,excludedTasselPixels,scans}
}

const report={
  description:'原图像素坐标，闭区间。左右按画面，内侧朝向另一条腿或耳朵。轮廓由 PNG 实际透明度积分。D2 为逐行横坐标二阶差分绝对值，单位为像素。A1、A2 仅筛查近白且向内明显变暗的边缘。B 的白色高光不适用此项，孔洞检查排除流苏覆盖部分。高光抽样比较原不透明内区的亮色像素。',
  baseline:compare?'.tools/amiya-legs-before/Live2D':null,
  models:{}
}
const label={lining:'衣摆前',calf:'小腿',ankle:'脚环下',ear:'耳身',upper:'耳饰上方'}
for (const id of Object.keys(zones)) {
  if (legsOnly && id==='B') continue
  const after=load(current,id),before=compare&&fs.existsSync(path.join(snapshot,'Amiya'+id))?load(snapshot,id):null
  const model=report.models[id]={}
  for (const [key,section] of Object.entries(zones[id])) {
    if (legsOnly && key.startsWith('ear')) continue
    const png=after(key),previous=before?.(key)
    const now=measure(png,section,key)
    const old=previous?measure(previous,section,key):null
    const highlights=previous?checkHighlights(previous,png,now.scans):null
    model[key]={now,...(old?{before:old,highlights}:{})}
    const prefix=id+'/'+key
    console.log(prefix+'  PSD/PNG '+now.match.pixels+' 像素一致，孔洞 '+now.holes.length+'，孤点组 '+now.islands.length+
      (highlights?'，高光原样保留 '+highlights.unchanged+'/'+highlights.sampled:''))
    if (highlights && highlights.unchanged!==highlights.sampled) failures.push(prefix+' 内部高光像素改变')
    if (now.holes.length || now.islands.length)
      failures.push(prefix+' '+JSON.stringify({holes:now.holes,islands:now.islands}))
    for (const [zone,lines] of Object.entries(now.scans)) for (const [side,s] of Object.entries(lines)) {
      const prev=old?.scans[zone][side]
      const delta=k=>prev?prev[k]+'→'+s[k]:s[k]
      const area=label[zone]+(side==='outer'?'外侧':'内侧')+' y='+s.from+'–'+s.to
      console.log('  '+area+'  平均 |D2| '+delta('meanAbsD2')+'  P95 '+s.p95AbsD2+
        '  过渡行 '+delta('transitionRows')+'/'+s.rows+(s.brightRimRows===null?'  保留白色高光':'  疑似亮边 '+delta('brightRimRows')))
      if (s.brightRimRows>0) failures.push(prefix+' '+area+' 复查亮边 '+JSON.stringify(s.examples))
      if (s.meanAbsD2>.07 || s.p95AbsD2>.2 || s.transitionRows<s.rows*.95)
        failures.push(prefix+' '+area+' 轮廓不连续，重点检查 y='+s.peakY)
    }
  }
}

// Aggregate by sampled triples, not by averaging the means of unequal runs.
const entries=Object.values(report.models).flatMap(model=>Object.entries(model))
const total=(items,fn)=>items.reduce((sum,v)=>sum+fn(v),0)
function summary(kind,time) {
  const layers=entries.filter(([key])=>key.startsWith(kind)).map(([,pair])=>pair[time]).filter(Boolean)
  const scans=layers.flatMap(l=>Object.values(l.scans).flatMap(zone=>Object.values(zone)))
  const d2Samples=total(scans,s=>s.rows-2)
  if (!d2Samples) return null
  return {
    layers:layers.length,pixels:total(layers,l=>l.match.pixels),
    edgeRows:total(scans,s=>s.rows),transitionRows:total(scans,s=>s.transitionRows),
    transitionPixels:total(scans,s=>s.transitionPixels),
    brightRimTestedRows:total(scans,s=>s.brightRimRows===null?0:s.rows),
    brightRimRows:total(scans,s=>s.brightRimRows??0),
    holePixels:total(layers,l=>total(l.holes,h=>h.size)),
    detachedPixels:total(layers,l=>total(l.islands,i=>i.size)),
    d2Samples,meanAbsD2:round(total(scans,s=>s.sumAbsD2)/d2Samples)
  }
}
report.summary={layers:entries.length,pixels:total(entries,([,pair])=>pair.now.match.pixels),
  highlightSamples:total(entries,([,pair])=>pair.highlights?.sampled??0),
  unchangedHighlights:total(entries,([,pair])=>pair.highlights?.unchanged??0)}
for (const kind of legsOnly?['leg']:['leg','ear']) {
  const now=summary(kind,'now'),before=summary(kind,'before')
  report.summary[kind]={now,before}
  const prior=before?.layers===now.layers?before.meanAbsD2+'→':''
  console.log((kind==='leg'?'腿部':'耳部')+'合计  平均 |D2| '+prior+now.meanAbsD2+
    '  过渡行 '+now.transitionRows+'/'+now.edgeRows+'  孔洞像素 '+now.holePixels+
    '  游离像素 '+now.detachedPixels+'  疑似亮边行 '+now.brightRimRows+'/'+now.brightRimTestedRows)
}
if (failures.length) {
  for (const message of failures) console.error(message)
  process.exitCode=1
} else if (flags.includes('--record')) {
  fs.writeFileSync(path.join(repo,'分析','阿米娅轮廓实测.json'),JSON.stringify(report,null,2)+'\n')
}
