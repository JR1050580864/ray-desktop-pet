'use strict'
// Assemble the local, offline gallery only after matching the review sheets,
// installed models, renderer logs and capture timestamps.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto'),{spawnSync}=require('node:child_process')
const catalog=require('../shared/operators.json')
const root=path.join(__dirname,'..'),out=path.join(root,'预览','五人Live2D')
const ffmpeg=path.join(root,'runtime','node_modules','@ffmpeg-installer','win32-x64','ffmpeg.exe')
const manifest={},results={}
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const digest=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const tests=read(path.join(out,'多帧率实测.json')),wardrobe=read(path.join(out,'全衣柜实测.json'))
const notes={
 A1:'光环下保留指尖和刘海之间的空隙。握枪手和枪柄同步转动。',
 A2:'双眼随视线移动，光翼和枪阵跟随上身。',
 B1:'手指贴近护目镜，镜片和指尖之间留出空隙。',
 C1:'肩枪与托枪手一起移动，另一只手提住头盔。',
 D1:'腿和鞋随箱体保持坐姿，通讯器随头转动。',
 F1:'手势停在额侧，后束头发和披摆随转身回落。',
 F2:'屈膝腾空，身体整体起伏，枪带随举起的枪摆动。',
 G1:'低头垂目，手指与乐器的接触点固定。',
 G2:'帽子与耳饰随头转动，篮筐与提篮手同步。'
}
const expected={Lappland:[4,6],Phantom:[5,7],Exusiai:[6,9],Logos:[3,4],Thorns:[5,7]}
// Fail before copying any images if the raised hand is missing material,
// the V has been filled or the replay predates the layer being reviewed.
const {verify:verifyExusiai}=require('../Live2D/Exusiai/verify.cjs')
const {hands,checkHandFrames}=require('../Live2D/hand-opacity.cjs')
assert.ok(hands.ExusiaiF1,'Missing F1 hand inspection')
for(const [id,skin] of Object.entries(catalog.Exusiai.skins)){
 if(hands[skin.model])verifyExusiai(id)
}
for(const [op,[clothes,count]] of Object.entries(expected)){
 const {name,skins}=catalog[op],dir=name+'设定',frozen=read(path.join(root,dir,'正式设定.json'))
 assert.deepEqual(Object.keys(skins),Object.keys(frozen.skins))
 assert.equal(Object.keys(skins).length,count)
 const group=manifest[op]={name,clothes,skins:{}}
 for(const [id,{name:title,model}] of Object.entries(skins)){
  const art=frozen.skins[id],base=op+'/'+id,source=path.join(root,dir,art.file)
  const folder=path.join(root,'Live2D',model),rig=read(path.join(folder,'rig.json'))
  const staging=path.join(root,'.tools',op.toLowerCase()+'-qa',id)
  const capture=read(staging+'-metrics.json'),prefix=path.join(out,base)
  const {keys,labels,expressions:{rects}}=art
  assert.equal(rig.id,model)
  assert.equal(capture.model,model)
  checkHandFrames(model,capture)
  for(const hash of [rig.sha256,capture.sha256,art.expressions.sha256,digest(source)])assert.equal(hash,art.sha256,model)
  assert.equal(art.expressions.file,art.file)
  assert.deepEqual(rig.expressions,keys)
  assert.deepEqual(rig.labels,labels)
  for(const list of [keys,labels,rects])assert.equal(list.length,6)
  assert.equal(new Set(keys).size,6)
  const pix=fs.readFileSync(source)
  assert.equal(pix.readUInt32BE(16),1536)
  assert.equal(pix.readUInt32BE(20),1024)
  for(const [x,y,w,h] of rects)assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=1536&&y+h<=1024)
  assert.equal(capture.frames,206)
  assert.equal(capture.errors,0)
  assert.deepEqual(capture.flips,[])
  assert.ok(capture.hover&&capture.pet&&capture.release)
  assert.ok(capture.chin<.04&&capture.lip<.06&&capture.anchor>=245&&capture.faceAlpha>=245)
  assert.equal(capture.skipped,rig.contact.hiddenEye??null)
  for(const index of [0,1]){
   const t=capture.travel.map(q=>q[index])
   if(index===capture.skipped)assert.deepEqual(t,[null,null,null])
   else assert.ok(t.every(Number.isFinite)&&t[0]<t[1]&&t[1]<t[2],model+' gaze '+t)
  }
  assert.equal(wardrobe['2D-'+op+'-'+id].meshes,capture.meshes)
  assert.deepEqual(tests[model].map(t=>t.hz),[24,30,60,120])
  for(const r of tests[model]){
   assert.equal(r.timing.cycles,3)
   for(let i=0;i<18;i+=6)assert.deepEqual(r.timing.order.slice(i,i+6).sort(),[...keys].sort())
  }
  const exported=path.join(folder,'export',model)
  const latest=Math.max(...[folder+'/'+model+'.psd',folder+'/rig.json',exported+'.p2lrt'].map(f=>fs.statSync(f).mtimeMs))
  for(const ext of ['p2l','cmo3','can3','model3.json','moc3','physics3.json',...keys.map(k=>k+'.exp3.json')])
   assert.ok(fs.statSync(exported+'.'+ext).size>0,model+'.'+ext)
  for(const suffix of ['neutral','left','right','pet','hover','blink','edges','motion','nine','expressions',...keys]){
   const file=staging+'-'+suffix+'.png',dest=prefix+'-'+suffix+'.png'
   assert.ok(fs.statSync(file).mtimeMs>=latest,'stale '+file)
   if(!fs.existsSync(dest)||digest(file)!==digest(dest))fs.copyFileSync(file,dest)
  }
  const clip=prefix+'.mp4'
  assert.ok(fs.statSync(clip).mtimeMs>=latest,'stale '+clip)
  const decode=spawnSync(ffmpeg,['-v','error','-xerror','-progress','pipe:1','-i',clip,'-f','null','-'],{windowsHide:true,encoding:'utf8'})
  assert.equal(decode.status,0,model+' '+decode.stderr)
  assert.match(decode.stdout,/^frame=192\s*$/m)
  const item={base,title,art:'../../'+dir+'/'+art.file,rects,labels,keys,note:art.contact.note||art.contact.hold||notes[id]}
  group.skins[id]=item
  results[model]={...capture,title,source:item.art,video:base+'.mp4',videoSHA256:digest(clip),videoFrames:192,expressions:keys,rigSHA256:digest(exported+'.p2lrt')}
 }
}
const rows=Object.values(results),sum=k=>rows.reduce((s,r)=>s+r[k],0)
const total={operators:Object.keys(manifest).length,outfits:Object.values(manifest).reduce((s,v)=>s+v.clothes,0),
 poses:rows.length,expressions:rows.flatMap(r=>r.expressions).length,wardrobeModels:Object.keys(wardrobe).length,
 renderedFrames:sum('frames'),videoFrames:sum('videoFrames'),videoFPS:24,webglErrors:sum('errors'),
 flippedMeshes:rows.flatMap(r=>r.flips).length,maxEyeChin:Math.max(...rows.map(r=>r.chin)),maxMouthChin:Math.max(...rows.map(r=>r.lip)),
 minFaceAlpha:Math.min(...rows.map(r=>r.faceAlpha)),minTouchAlpha:Math.min(...rows.map(r=>r.anchor)),
 skippedEyes:rows.filter(r=>r.skipped!==null).map(r=>r.model)}
const template=fs.readFileSync(path.join(__dirname,'五人服设画廊模板.html'),'utf8')
assert.ok(template.includes('/*MANIFEST*/null'))
const html=template.replace('/*MANIFEST*/null',()=>JSON.stringify(manifest).replaceAll('<','\\u003c')).replaceAll('\r\n','\n')
const script=html.split('<script>')[1].split('</script>')[0]
const csp=createHash('sha256').update(script).digest('base64')
fs.writeFileSync(path.join(out,'index.html'),html.replace('__CSP__',csp))
fs.writeFileSync(path.join(out,'渲染实测.json'),JSON.stringify({total,results},null,2)+'\n')
console.log(total)
