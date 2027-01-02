'use strict'
// Run after 露托复验.cjs. For the optional matched before/after plates,
// render the archived models with that script's --before option first.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {PNG}=require('../Live2D/node_modules/pngjs')
const root=path.resolve(__dirname,'..'),cache=path.join(root,'.tools','lutuo-qa')
const before=path.join(cache,'baseline'),dest=path.join(root,'露托设定')
const read=filename=>PNG.sync.read(fs.readFileSync(filename))
const frame=(dir,key)=>read(path.join(dir,key+'.png'))
const report={},failures=[]
const out=(filename,png)=>fs.writeFileSync(filename,PNG.sync.write(png))
function check(dir,id){
 const {probe,sweep,exportHash}=JSON.parse(fs.readFileSync(path.join(dir,'露托渲染实测.json')))[id]
 let shoulderAlpha
 if(dir===cache){
  const name='Lutuo'+id
  const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'Live2D',name,'export',name+'.p2lrt'))).digest('hex')
  assert.equal(exportHash,hash,'Render after exporting the latest binding')
  if(sweep.frames!==180||sweep.minAlpha<250||sweep.splitRows||sweep.missingRows)failures.push({id,sweep})
 }
 if(id==='B1'){
  const img=frame(dir,'B1-front')
  shoulderAlpha=img.data[(img.width*303+264)*4+3]
  if(dir===cache&&shoulderAlpha>40)failures.push({id,shoulderAlpha})
 }
 assert.equal(probe.length,18)
 const standing=id==='A1',metrics=[]
 for(const {key,points} of probe){
  const {data:d,width:w}=frame(dir,key),index=(x,y)=>4*(Math.round(y)*w+Math.round(x))
  if(id==='B1'){
   const highlights=points.map(([,x,y,X,Y])=>{
    let min=255
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)min=Math.min(min,d[index(X+i,Y+j)+3])
    return {x,y,min,center:d[index(X,Y)+3]}
   })
   metrics.push({key,highlights})
   if(dir===cache&&highlights.some(p=>p.center<250||p.min<128))failures.push({id,key,highlights})
   continue
  }
  // Test the actual visible pink stroke in each scanline. The result
  // cannot pass by matching the outline of the opaque ledge underneath.
  let missing=0,duplicates=0,interrupted=0,minAlpha=255,oldCoat=0,previous=null
  for(let y=standing?613:584;y<(standing?810:796);y++){
   const a=standing?(y<658?420:y<705?455:506):(y<640?362:329)
   const b=standing?568:413
   const xs=[]
   for(let x=a;x<b;x++){
    const k=index(x+32,y+32),r=d[k],g=d[k+1],blue=d[k+2],alpha=d[k+3]
    if(!standing&&y>618)minAlpha=Math.min(minAlpha,alpha)
    if(alpha>=86&&(standing?r>88&&r-g>=13&&blue-g>=5:r>96&&r-g>23&&r-blue>14))xs.push(x)
    if(standing&&x>=529&&x<=551&&y>=758&&y<765&&alpha>172&&r<99&&r-g<10)oldCoat++
   }
   if(!xs.length){missing++;continue}
   if(xs.at(-1)-xs[0]+1!==xs.length)duplicates++
   if(previous&&(previous[1]+1<xs[0]||previous[0]-1>xs.at(-1)))interrupted++
   previous=[xs[0],xs.at(-1)]
  }
  const m={key,missing,duplicates,interrupted,minAlpha,oldCoat}
  metrics.push(m)
  if(dir===cache&&(missing||duplicates||interrupted||minAlpha<250||oldCoat>1))failures.push(m)
 }
 const xs=probe.map(v=>v.points[standing?4:id==='A2'?3:0][3])
 const travel=Math.max(...xs)-Math.min(...xs)
 if(dir===cache&&travel<3)failures.push({id,travel})
 return {travel,metrics,sweep,shoulderAlpha}
}
function paint(out,src,x0,y0,w,h,tx,ty,bg,scale=1){
 const d=out.data
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=4*((y+y0)*src.width+x+x0),a=src.data[k+3]/255
  for(let i=0;i<scale;i++)for(let j=0;j<scale;j++){
   const o=4*((y*scale+i+ty)*out.width+x*scale+j+tx)
   for(let c=0;c<3;c++)d[o+c]=Math.round(a*src.data[k+c]+(1-a)*bg[c])
   d[o+3]=255
  }
 }
}
function compare(id,rects){
 const w=rects[0][2],h=rects[0][3],gap=8,scale=2
 const outPng=new PNG({width:3*w*scale+2*gap,height:rects.length*h*scale+(rects.length-1)*gap})
 outPng.data.fill(255)
 const file=require('../露托设定/正式设定.json').skins[id].file
 const art=read(path.join(dest,file))
 for(const [row,[x,y,, ,n]] of rects.entries()){
  const key=id+'-probe-'+n,by=row*(h*scale+gap)
  for(const [col,src] of [art,frame(before,key),frame(cache,key)].entries()){
   const pad=col===0?0:32
   paint(outPng,src,x+pad,y+pad,w,h,col*(w*scale+gap),by,col===0?[255,255,255]:[15,104,105],scale)
  }
 }
 out(path.join(dest,'露托-'+id+'-动态修复对照.png'),outPng)
}
for(const id of ['A1','A2','B1']){
 const result=report[id]={current:check(cache,id)}
 if(fs.existsSync(path.join(before,'露托渲染实测.json'))){
  result.before=check(before,id)
  const rects={
   A1:[[396,576,226,253,70],[396,576,226,253,30],[370,114,226,253,70]],
   A2:[[293,563,177,261,70],[293,563,177,261,30],[31,301,177,261,70]],
   B1:[[102,215,280,251,70],[303,257,280,251,30],[73,47,280,251,130]]
  }
  compare(id,rects[id])
 }
 const n=frame(cache,id+'-probe-70')
 const proof=new PNG({width:n.width*3,height:n.height*2})
 for(const [j,t] of [30,70].entries()){
  const image=frame(cache,id+'-probe-'+t)
  for(const [i,bg] of [[30,34,43],[250,248,246],[22,125,129]].entries())
   paint(proof,image,0,0,n.width,n.height,i*n.width,j*n.height,bg)
 }
 out(path.join(cache,id+'-three-backgrounds.png'),proof)
}
fs.writeFileSync(path.join(cache,'内部复验.json'),JSON.stringify({report,failures},null,2)+'\n')
console.log(JSON.stringify(failures))
assert.equal(failures.length,0,'Visible discontinuity, paint loss or stalled motion')
