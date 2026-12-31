// node Live2D/verify-legs-e.cjs [--save]
// Read the actual leg layers (including overrides) without calling the contour
// generator. Scan the two sides of each leg separately so errors cannot cancel.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {PNG}=require('pngjs')
const read=p=>fs.readFileSync(p)
const json=p=>JSON.parse(read(p))
function measure(root,desktop){
  const rig=json(path.join(root,'rig.json')),layers=new Map()
  assert.deepEqual([rig.width,rig.height,rig.sourceTransform],[750,1470,1])
  for(const file of desktop?['rig.json','head4/parts.json','back4/parts.json']:['rig.json']){
    const list=path.join(root,file)
    for(const l of json(list).layers)if(/^leg[LR]$/.test(l.id))
      layers.set(l.id,{...l,png:path.join(path.dirname(list),l.file)})
  }
  assert.equal(layers.size,2)
  const edges={}
  for(const l of layers.values()){
    const {data,width,height}=PNG.sync.read(read(l.png))
    assert.deepEqual([width,height],[l.w,l.h])
    for(const dir of [1,-1]){
      const half=Math.floor(width/2)
      // y is always in the approved portrait, before the registration shift.
      function row(y){
        const v=y+rig.canvasOrigin[1]-rig.sheetOrigin[1]-l.y
        let widthSum=0,partial=0,prev=0,holes=0,paper=0
        for(let x=dir>0?0:width-1;x!==half;x+=dir){
          const i=4*(v*width+x),a=data[i+3]
          widthSum+=a/255
          if(a<prev)holes++
          if(a>0&&a<255)partial++
          // A low-opacity sample on an ink edge must not be pale paper.
          if(a>0&&a<160&&data[i+1]>165)paper++
          prev=a
        }
        return {widthSum,partial,holes,paper}
      }
      const name=l.id+(dir>0?'Left':'Right')
      const section=(start,end)=>{
        let hardRows=0,holes=0,paper=0,maxPartial=0,square=0,maxJump=0
        let last,delta
        for(let y=start;y<=end;y++){
          const r=row(y)
          if(!r.partial)hardRows++
          maxPartial=Math.max(maxPartial,r.partial)
          holes+=r.holes;paper+=r.paper
          if(last!=null){
            const slope=r.widthSum-last
            if(delta!=null){
              const change=slope-delta
              square+=change*change
              maxJump=Math.max(maxJump,Math.abs(change))
            }
            delta=slope
          }
          last=r.widthSum
        }
        return {rows:end-start+1,hardRows,holes,paper,maxPartial,maxJump,rms:Math.sqrt(square/(end-start-1))}
      }
      // Buckles have intentional corners. Measure their coverage, but do
      // not apply the curvature tolerance of the calf to a metal strap.
      edges[name]={shin:section(860,1235)}
      if(desktop)edges[name].thigh=section(730,859)
    }
  }
  return edges
}
const root=path.join(__dirname,'E')
const report={
  method:'原稿 y=730–859 为大腿及腿带，860–1235 为下段。逐行从透明区扫描至腿内。hardRows 为没有过渡像素的边行数。rms 为各行 Alpha 覆盖宽度二阶差分的均方根，单位为原稿像素。腿带拐角单独验收。',
  parts:measure(root,false),desktop:measure(root,true)
}
const previous=path.join(__dirname,'../.tools/e2-hd-before-aa/Live2D/E2')
if(fs.existsSync(path.join(previous,'rig.json')))report.before=measure(previous,true)
for(const [set,edges] of Object.entries(report)){
  if(set==='method')continue
  for(const [name,regions] of Object.entries(edges))for(const [region,r] of Object.entries(regions)){
    const tag=[set,name,region].join(' ')
    console.log(tag,'hard rows',r.hardRows+'/'+r.rows,'rms',r.rms.toFixed(4),'holes',r.holes)
    if(set==='before')continue
    assert.equal(r.hardRows+r.holes+r.paper,0,tag+' coverage or colour')
    assert(r.maxPartial<=4,tag+' broad blur')
    if(region==='shin')assert(r.rms<.025&&r.maxJump<.08,tag+' discontinuous contour')
  }
}
if(process.argv.includes('--save'))fs.writeFileSync(path.join(__dirname,'../分析/E2-腿部轮廓复验.json'),
  JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(6):v,2)+'\n')
