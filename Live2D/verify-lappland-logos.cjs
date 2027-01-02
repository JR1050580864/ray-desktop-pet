'use strict'
// Read-only. Replay first with node 分析/五人服设实机.cjs Lappland and Logos.
// Then node --no-warnings Live2D/verify-lappland-logos.cjs [LapplandA1 ...] [--require-history]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {PNG}=require('pngjs')
const {Behavior}=require('../runtime/motion.mjs')
const {makePose,expressionPose}=require('../runtime/ensemble-pose.mjs')
const {timing}=require('../shared/ray.json')
const catalog=require('../shared/operators.json')
const source={Lappland:'拉普兰德设定',Logos:'逻各斯设定'}
const repo=path.resolve(__dirname,'..')
const read=f=>fs.readFileSync(f)
const png=f=>PNG.sync.read(read(f))
const hash=b=>createHash('sha256').update(b).digest('hex')

// All points are in full original sheet pixels. For an opening, the layer
// gives the transform of the neighbouring material that bounds the hole.
// The head, grip and support witnesses use the approved contact coordinates.
const witnesses={
 LapplandA1:{
  contacts:['fringe','handR','bootR'],
  solid:[['earL',278,50],['earR',423,54],['smoke',533,181],['handL',150,490],
   ['prop',478,258],['prop',522,526],['skirt',256,536],['tail',283,668]],
  open:[['prop',465,561],['rearL',208,200],['skirt',217,575]]
 },
 LapplandA2:{
  contacts:['fringe','handL','bootR'],
  solid:[['earL',287,85],['earR',417,45],['fringe',355,74],['weapon',333,303],
   ['prop',642,720],['skirt',598,460],['tail',555,616],['rearR',653,217]],
  open:[['weapon',220,556],['legR',429,703],['skirt',661,548]],
  old:['before-neutral',[355,74]]
 },
 LapplandB1:{
  contacts:['fringe','handR','bootR'],
  solid:[['earL',361,77],['earR',508,104],['prop',226,140],['prop',242,203],
   ['prop',272,85],['weapon',631,419],['skirt',258,600],['skirt',571,661]],
  open:[['prop',206,223],['weapon',557,459],['skirt',307,699]]
 },
 LapplandC1:{
  contacts:['fringe','handR','bootR'],
  solid:[['earL',274,81],['earR',398,61],['handL',185,250],['smoke',189,192],
   ['chain',192,313],['weapon',616,577],['train',150,570],['tail',379,806]],
  open:[['weapon',547,559],['rearR',492,298],['tail',314,747]],
  old:['previous',[492,298]]
 },
 LapplandC2:{
  contacts:['fringe','handL','bootR'],
  solid:[['earL',288,137],['earR',388,119],['weapon',275,70],['handR',506,477],
   ['prop',607,695],['train',204,626],['tail',470,635],['body',346,286]],
  open:[['prop',518,518],['train',144,506],['tail',415,715]],
  old:['before-neutral',[607,695]]
 },
 LapplandD1:{
  contacts:['fringe','handR','seat'],
  solid:[['earL',331,167],['earR',457,138],['glasses',407,175],['prop',195,234],
   ['handL',220,279],['weapon',655,196],['legR',340,466],['seat',644,688]],
  open:[['weapon',611,234],['bootR',245,769],['seat',655,688],['rearR',543,298]],
  old:['old-detail-neutral',[543,298]]
 },
 LogosA1:{
  contacts:['fringe','handR','bootR'],
  solid:[['earL',331,112],['earR',417,106],['weapon',389,213],['armL',312,252],
   ['handL',302,337],['train',150,541],['ribbon',572,370],['ribbon',578,736]],
  open:[['legR',388,785],['ribbon',530,402],['ribbon',552,413]]
 },
 LogosA2:{
  contacts:['earR','handR','bootL'],
  solid:[['earL',492,119],['earR',523,104],['weapon',614,114],['weapon',722,119],
   ['dropL',498,199],['ribbon',206,411],['train',69,573],['skirt',619,439]],
  open:[['rearL',191,271],['handR',601,137],['legL',450,759]],
  old:['previous',[191,271]]
 },
 LogosB1:{
  contacts:['fringe','handL','seat'],
  solid:[['earL',400,147],['earR',494,150],['armR',560,378],['train',174,595],
   ['handR',683,478],['armL',293,348],['collar',413,327],['seat',439,678]],
  open:[['rearL',283,235],['train',352,832],['train',58,595]],
  old:['previous',[174,595],[560,378],[283,235]]
 },
 LogosC1:{
  contacts:['fringe','handL','seat'],
  solid:[['earL',341,243],['earL',352,277],['earR',419,212],['weapon',212,167],['weapon',299,327],
   ['handR',642,414],['seat',613,574],['skirt',277,641],['belt',405,541]],
  open:[['weapon',319,364],['skirt',465,728],['train',621,340]],
  old:['previous',[465,728]]
 }
}

// Match the pose history in 分析/五人服设实机.cjs, including intermediate
// expression weights. Even the frames without saved PNGs can move a spring.
function replay(rig,head,check){
 const solve=makePose(rig)
 const f0=new Behavior({timing,head},()=>.491).step(1/60,0,0,true)
 function step(x,y,name='',amount=0,gazeX=x,open=1){
  const turn={...f0.turn,neck:x,thorax:x,pelvis:x,leeward:x,pleat:x,lookUp:y,lift:y,support:y}
  const input={...f0,turn,time:0,yaw:x,roll:.45*x,follow:true,gazeX,gazeY:y,breath:0,eyeL:open,eyeR:open}
  return solve(expressionPose(rig,input,{name,amount}),.4)
 }
 for(const x of [-1,0,1])step(0,0,'',0,x)
 for(const y of [1,0,-1])for(const x of [-1,0,1]){
  const view=step(x,y)
  if(y===0)check(['left','neutral','right'][x+1],view)
 }
 for(const x of [-.5,.5])for(const y of [-1,0,1])step(x,y)
 for(const name of rig.expressions)for(const amount of [.45,1,.6,0]){
  const view=step(0,0,name,amount)
  if(amount===1)check(name,view)
 }
 check('blink',step(0,0,'',0,0,0))
}
function pixel(image,x,y){
 return x<0||y<0||x>=image.width||y>=image.height?0:image.data[4*(x+y*image.width)+3]
}
function sample(image,x,y,solid,at){
 assert.ok(x>=0&&y>=0&&x<image.width&&y<image.height,at+' outside canvas')
 const a=pixel(image,x,y)
 assert.ok(solid?a>=190:a<32,at+(solid?' lost material':' filled opening')+' alpha '+a)
}
function checkBlink(rig,open,closed){
 for(const [side,[x,y,,,rx,ry]] of rig.face.eyes.entries()){
  let count=0,changed=0
  for(let v=Math.floor(y-ry);v<y+ry;v++)for(let u=Math.floor(x-rx);u<x+rx;u++){
   const i=4*(u+v*open.width)
   if([0,1,2].some(c=>Math.abs(open.data[i+c]-closed.data[i+c])>22))changed++
   count++
  }
  assert.ok(changed>count/2,rig.id+' blink unchanged at eye '+side+' '+changed+'/'+count)
 }
}
function verify(id){
 const spec=witnesses[id]
 assert.ok(spec,'Unknown model '+id)
 const operator=id.slice(0,-2),key=id.slice(-2),dir=path.join(__dirname,id)
 const sheet=path.join(repo,source[operator])
 const prefix=path.join(repo,'.tools',operator.toLowerCase()+'-qa',key)
 const file=name=>path.join(dir,name)
 const ref=require(path.join(sheet,'正式设定.json')).skins[key]
 const rig=require(file('rig.json')),{origin:[ox,oy],contact}=rig
 const art=read(path.join(sheet,ref.file)),src=PNG.sync.read(art)
 const audit=require(file('export/'+id+'.audit.json')),report=require(prefix+'-metrics.json')
 const latest=Math.max(...['rig.json',id+'.psd','export/'+id+'.p2lrt'].map(f=>fs.statSync(file(f)).mtimeMs))
 const fresh=f=>assert.ok(fs.statSync(f).mtimeMs>=latest,id+' needs a fresh WebGL replay for '+path.basename(f))
 assert.equal(rig.id,id);assert.equal(rig.outfit,key)
 assert.equal(hash(art),ref.sha256);assert.equal(rig.sha256,ref.sha256)
 assert.equal(audit.psd,hash(read(file(id+'.psd'))),id+' PSD needs re-export')
 assert.deepEqual(contact,ref.contact);assert.deepEqual(rig.origin,ref.origin)
 assert.deepEqual(rig.expressions,ref.keys);assert.deepEqual(rig.labels,ref.labels)
 assert.equal(rig.expressions.length,6)
 assert.equal(report.model,id);assert.equal(report.sha256,ref.sha256)
 assert.equal(report.meshes,audit.drawables);assert.equal(report.errors,0);assert.deepEqual(report.flips,[])
 assert.ok(report.hover&&report.pet&&report.release,id+' interaction')
 assert.ok(report.frames>=206&&report.faceAlpha>=245&&report.anchor>=245&&report.chin<.04&&report.lip<.06,id+' face or crown')
 for(const f of ['metrics.json','nine.png','motion.png','expressions.png','edges.png'])fresh(prefix+'-'+f)
 const parts=rig.layers.map(l=>({...l,im:png(file(l.file))}))
 for(const name of rig.expressions){
  const p=parts.find(l=>l.id==='lip_'+name)
  assert.ok(p?.runtimeOnly&&p.im.data.some((a,i)=>i%4===3&&a>48),name+' empty mouth')
 }
 const eyes=rig.face.eyes.map(([x,y],i)=>{
  const [a,b,c]=report.travel.map(pair=>pair[i])
  assert.ok(a<b&&b<c&&c-a>1.5,id+' eye '+i+' non-tracking '+[a,b,c])
  return [i?'irisR':'irisL',Math.floor(x)+ox,Math.floor(y)+oy]
 })
 const contacts=['crown','grip','anchor'].map((name,i)=>[spec.contacts[i],...contact[name]])
 const solids=[...eyes,...contacts,...spec.solid]
 const points=[...solids,...spec.open].map(([layer,x,y],i)=>({layer,x,y,u:x-ox,v:y-oy,solid:i<solids.length,where:id+' '+layer+' '+[x,y]}))
 const matte=png(prefix+'.png')
 for(const {x,y,u,v,layer,solid,where} of points){
  const k=4*(x+src.width*y)
  assert.ok(x>=0&&y>=0&&x<src.width&&y<src.height,where+' outside source')
  if(!solid)assert.ok(Math.min(...src.data.subarray(k,k+3))>233,where+' expected original paper')
  const owner=parts.findLast(l=>!l.runtimeOnly&&pixel(l.im,u-l.x,v-l.y)>144)
  assert.equal(owner?.id,solid?layer:undefined,where+' wrong uppermost owner')
  sample(matte,u,v,solid,where+' matte')
 }
 let samples=0,controls=0,neutral
 const frames=new Set()
 replay(rig,catalog[operator].skins[key].head,(name,view)=>{
  const f=prefix+'-'+name+'.png'
  fresh(f)
  const image=png(f)
  assert.deepEqual([image.width,image.height],ref.size,id+' canvas mismatch')
  frames.add(hash(image.data))
  if(name==='neutral')neutral=image
  if(name==='blink')checkBlink(rig,neutral,image)
  for(const {u,v,layer,solid,where} of points){
   // PSD uses irisL/R. The desktop projects diskL/R in the socket masks.
   const driver=layer.replace(/^iris/,'disk')
   const [a,b]=view.project(driver,u+.5,v+.5).map(Math.floor)
   sample(image,a,b,solid,where+' '+name+' -> '+[a,b])
   samples++
  }
 })
 assert.equal(frames.size,10,id+' repeated full-frame pose')
 if(spec.old){
  const [suffix,...regressions]=spec.old
  const f=prefix+'-'+suffix+'.png'
  const available=fs.existsSync(f)
  if(requireHistory)assert.ok(available,'Missing pre-repair capture '+f)
  const old=png(available?f:prefix+'-neutral.png')
  assert.deepEqual([old.width,old.height],ref.size)
  for(const [x,y] of regressions){
   const {u,v,solid,where}=points.find(p=>p.x===x&&p.y===y)
   // Fresh workspaces lack local pre-repair screenshots. Inject only the
   // measured fault in memory so the assertion still has a negative test.
   if(!available)old.data[4*(u+v*old.width)+3]=solid?0:255
   assert.equal(pixel(old,u,v),solid?0:255,where+' unexpected pre-repair alpha')
   assert.equal(pixel(neutral,u,v),solid?255:0,where+' unexpected repaired alpha')
   assert.throws(()=>sample(old,u,v,solid,where),solid?/lost material/:/filled opening/)
   controls++
  }
  console.log(id,controls,available?'historic defects detected':'in-memory defects detected')
 }
 console.log(id,solids.length,'solid,',spec.open.length,'clear,',samples,'projected samples,',report.frames,'frames')
 return {solid:solids.length,clear:spec.open.length,samples,controls,frames:report.frames}
}
const args=process.argv.slice(2),requireHistory=args.includes('--require-history')
const selected=args.filter(arg=>arg!=='--require-history')
const ids=selected.length?selected:Object.keys(witnesses)
const totals={solid:0,clear:0,samples:0,controls:0,frames:0}
for(const id of ids){
 const counts=verify(id)
 for(const k of Object.keys(totals))totals[k]+=counts[k]
}
console.log(ids.length,'models',totals)
