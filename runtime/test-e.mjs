// node --no-warnings runtime/test-e.mjs [--save]
// Use test10.mjs --e for the independent P2L eye and mouth measurements.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {Behavior} from './motion.mjs'
import {makeShape10,prepare10} from './puppet10.mjs'
import {surfacesE} from './outfit-e.mjs'

const file=name=>new URL(name,import.meta.url)
const read=name=>JSON.parse(readFileSync(file(name)))
const sheet=read('../shared/ray.json')
const rig=read('../Live2D/E/rig.json')
assert.deepEqual([rig.width,rig.height],[750,1470],'E HD source dimensions')
const unit=rig.height/980
const stage=(x,y)=>[(x-rig.width/2)/unit,y/unit]
const pivots=Object.fromEntries(rig.layers.map(({id,pivot})=>[id,stage(...pivot)]))
const hook=pivots.tie
const delta=([x,y],[u,v])=>Math.hypot(x-u,y-v)
const report={
  units:'750 × 1470 原画按 1.5 折算至高 980 的驱动坐标，画面中心横坐标为零。各项测量直接取桌宠驱动投影，不含光栅化和像素遮挡。',
  reversal:'水平输入 −0.9 保持一秒后切至 +0.9，同时镜像颈部、胸廓和侧倾输入。扣除无历史的同姿态投影。upper、lower 为中线 y=257、291 的逆向滞后距离，rebound 为下部回弹距离，At 后缀为换向后秒数。band 为印字带中线 y=325 的最大横移，mirror 为左右镜像差，roll 为 x=±28、y=284 的左右高差，tail 为 0.8 秒后最大下部横向残差。',
  method:'连续快速折返、悬停、抚摸、拖动、移开，最后冻结输入两秒半。seams 中 shoulder 和 underarm 为肩颈与腋下可见断缝的最大宽度，其他项为共用锚点的最大偏差和红哨长度变化。cover 为肩臂与衣片在同一投影高度的最小重叠量。lag 为同姿势有无运动历史的距离峰值，settled 为末尾 0.2 秒的残余。relative 比较红哨底部与承载面的相对位移。area 为按 layers4 裁片网格每秒抽取约六帧的最小三角形有向面积比。'
}

// The sleeve opening is an occluding edge, not a weld: the cloth and skin
// at the same source x can now move to different depths. Read the actual
// opaque boundaries, projecting each edge on its own mesh triangle.
const {PNG}=createRequire(file('../Live2D/package.json'))('pngjs')
const layers=read('../Live2D/E/head4/parts.json').layers
function contour(name,sign){
  const m=layers.find(l=>l.id===name)
  const image=PNG.sync.read(readFileSync(file('../Live2D/E/head4/'+m.file)))
  const dx=m.w/Math.ceil(m.w/(unit*m.step)),dy=m.h/Math.ceil(m.h/(unit*m.step))
  const samples=[]
  for(let row=name==='body'?348:m.y;row<=(name==='body'?432:468);row+=name==='body'?3:1){
    const y=row-m.y
    let x=sign===1?m.w-1:0
    while(x>=0&&x<m.w&&image.data[(y*m.w+x)*4+3]<224)x-=sign
    if(x<0||x>=m.w)continue
    const u=(x+.5)/dx,v=(y+.5)/dy,i=Math.floor(u),j=Math.floor(v)
    const flip=u-i+v-j>1,a=flip?i+1:i,b=flip?j+1:j,step=flip?-1:1
    const weights=[Math.abs(u-a),Math.abs(v-b)]
    const nodes=[[a,b],[a+step,b],[a,b+step]].map(([k,l])=>stage(m.x+k*dx,m.y+l*dy))
    samples.push(P=>{
      const [A,B,C]=nodes.map(([X,Y])=>P(name,X,Y))
      return A.map((x,k)=>x+(B[k]-x)*weights[0]+(C[k]-x)*weights[1])
    })
  }
  return P=>samples.map(project=>project(P))
}
const contacts=[-1,1].map(s=>{
  const cloth=contour('body',s),skin=contour(s===1?'armR':'armL',-s)
  return (P,cover)=>{
    const edge=skin(P),divide=P('body',0,258)[1]
    for(const [x,y] of cloth(P)){
      const i=edge.findIndex(q=>q[1]>=y)
      assert(i>0,'Arm missing at '+[s,x,y]+' in '+[edge[0][1],edge.at(-1)[1]])
      const [a,b]=edge[i-1],[c,d]=edge[i]
      const width=s*(x-a-(c-a)*(y-b)/(d-b))
      const part=y<divide?'shoulder':'underarm'
      cover[part]=Math.min(cover[part],width)
    }
  }
})

// Match the layout and winding of the panel grids, including overwritten
// head and rear hair cuts. Test both triangles, including transparent edges.
function panels(id){
  const final=new Map()
  for(const path of ['rig.json','head4/parts.json','back4/parts.json']){
    const {layers,width,height}=read('../Live2D/'+id+'/'+path)
    assert(width===rig.width&&height===rig.height,path+' differs from E canvas')
    for(const a of layers){
      if(!/^(head|eye.|iris.|lash.|mouth)$/.test(a.id))final.set(a.id,a)
    }
  }
  for(const a of surfacesE.layers)final.set(a.id,a)
  return [...final.values()].map(({id,x,y,w,h,step})=>{
    const du=unit*(step||(/^(brow|skin|temple|fringe|hairFront|accessory|nose|hairShell)/.test(id)?4.5:11))
    const nx=Math.max(3,Math.ceil(w/du)),ny=Math.max(3,Math.ceil(h/du))
    const dx=w/nx/unit,dy=h/ny/unit,pitch=nx+1
    const [left,top]=stage(x,y)
    const rows=Array(pitch*(ny+1))
    const area=([a,b],[c,d],[e,f])=>((c-a)*(f-b)-(d-b)*(e-a))/(dx*dy)
    return {id,check(P){
      let least=Infinity
      for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
        const k=j*pitch+i
        rows[k]=P(id,left+dx*i,top+dy*j)
        if(i&&j){
          const a=rows[k-pitch-1],b=rows[k-pitch],c=rows[k-1],d=rows[k]
          least=Math.min(least,area(a,b,c),area(d,c,b))
        }
      }
      return least
    }}
  })
}
function check(id,hz,grids){
  const dt=1/hz,driver=new Behavior(sheet,()=>.46),solve=makeShape10()
  const sites={
    hair:['hairBackL',...stage(227,689)],chest:['body',...stage(386,426)],
    wrist:['armR',...stage(548,703)],trim:['tie',...stage(378,432)]
  }
  const lag=Object.fromEntries(Object.keys(sites).map(k=>[k,0]))
  const seams={shoulder:0,underarm:0,waist:0,legs:0,trim:0,ears:0,feet:0,trimLength:0}
  const cover={shoulder:Infinity,underarm:Infinity}
  const area=Object.fromEntries(grids.map(m=>[m.id,Infinity]))
  let held,settled=0,relative=0,frames=0,samples=0
  for(let i=0;i<hz*11;i++){
    const t=i*dt
    const f=t<3.5?driver.step(dt,Math.floor(t*2)%2?-.93:.93,Math.floor(t*3)%2?-.69:.69):
      t<4.75?driver.step(dt,0,0):t<7?driver.step(dt,.05*Math.sin(t*12),0):
      t<7.75?driver.step(dt,.9,-.8,true):t<8.5?driver.step(dt,-.9,.78):{...held,time:t+dt}
    held=f
    if(i===Math.floor(hz*4.6))assert(f.rose>.8&&f.smile>.7&&f.state==='hover')
    if(i===Math.floor(hz*6.95))assert(f.pet>.9&&f.eyeL<.1&&f.eyeR<.1)
    if(i===Math.floor(hz*7.7))assert(f.state==='idle'&&Math.abs(f.gazeX)<.01&&Math.abs(f.gazeY)<.01)
    const view=solve(id,f,dt),P=view.project,reset=makeShape10()(id,f,0).project
    if(!i){
      const neutral={...f,hover:0,pet:0,smile:0,eyeL:.21,eyeR:.41}
      prepare10(view,neutral)
      assert(neutral.smile<.13,'E idle smile is stronger than the approved neutral expression')
      assert.equal(neutral.eyeL,neutral.eyeR,'Split blink at the closed lash threshold')
    }
    const measure=(k,a,b,...point)=>{seams[k]=Math.max(seams[k],delta(P(a,...point),P(b,...point)))}
    for(const checkContact of contacts)checkContact(P,cover)
    for(const side of ['L','R']){
      const s=side==='L'?-1:1
      measure('waist','body','skirt',s*50,pivots.body[1])
      measure('legs','skirt','leg'+side,...pivots['leg'+side])
      measure('ears','ear'+side,'hairShell',...pivots['ear'+side])
      // Also pin the exposed rim of each root, not only the hidden pivot.
      measure('ears','ear'+side,'hairShell',...stage(s<0?303:437,s<0?139:161))
      const sole=stage(s<0?312:429,rig.footY-10)
      seams.feet=Math.max(seams.feet,delta(P('leg'+side,...sole),sole))
    }
    measure('trim','tie','body',...hook)
    const tip=sites.trim.slice(1)
    const length=delta(P('tie',...hook),P('tie',...tip))
    seams.trimLength=Math.max(seams.trimLength,Math.abs(length-delta(hook,tip)))
    relative=Math.max(relative,delta(P('tie',...tip),P('body',...tip)))
    for(const [key,point] of Object.entries(sites)){
      const d=delta(P(...point),reset(...point))
      lag[key]=Math.max(lag[key],d)
      if(t>=10.8)settled=Math.max(settled,d)
    }
    if(!(i%Math.round(hz/6))){
      for(const mesh of grids)area[mesh.id]=Math.min(area[mesh.id],mesh.check(P))
      samples++
    }
    frames++
  }
  for(const key of Object.keys(cover))seams[key]=Math.max(0,-cover[key])
  assert(Object.values(seams).every(v=>v<1e-5),id+' anchors '+JSON.stringify(seams))
  assert(Object.values(cover).every(n=>Number.isFinite(n)&&n>.5),id+' contact '+JSON.stringify(cover))
  assert(Object.values(lag).every(v=>v>.2&&Number.isFinite(v))&&settled<.12,id+' lag '+JSON.stringify(lag))
  assert(relative>.5&&relative<7,id+' trim '+relative)
  for(const [k,min] of Object.entries(area))assert(min>0,id+' '+hz+' Hz '+k+' mesh inversion '+min)
  return {frames,seams,cover,lag,settled,relative,samples,area}
}

// Use one motion history and reflect its lateral inputs. Two independent
// cursor runs would also differ in idle motion and obscure directional bias.
function reversal(hz){
  const dt=1/hz,driver=new Behavior(sheet,()=>.5)
  const solves=[makeShape10(),makeShape10()]
  const peak={upper:0,upperAt:0,lower:0,lowerAt:0,rebound:0,reboundAt:0,band:0,tail:0,mirror:0,roll:0}
  for(let i=0;i<2*hz;i++){
    const base=driver.step(dt,i<hz?-.9:.9,0),t=(i+1-hz)/hz
    const pair=solves.map((solve,j)=>{
      const s=j?-1:1
      const f={...base,roll:s*base.roll,turn:{...base.turn,thorax:s*base.turn.thorax,neck:s*base.turn.neck}}
      const P=solve('E',f,dt).project
      if(t<=0)return
      const Q=makeShape10()('E',f,0).project
      function residual(x,y){
        const [a,b]=P('body',s*x,y),[u,v]=Q('body',s*x,y)
        return [s*(a-u),b-v]
      }
      return {upper:residual(0,257),lower:residual(0,291),band:residual(0,325),
        left:residual(-28,284),right:residual(28,284)}
    })
    if(t<=0)continue
    const [a,b]=pair,upper=a.upper[0],lower=a.lower[0]
    if(-upper>peak.upper){peak.upper=-upper;peak.upperAt=t}
    if(-lower>peak.lower){peak.lower=-lower;peak.lowerAt=t}
    if(lower>peak.rebound){peak.rebound=lower;peak.reboundAt=t}
    peak.band=Math.max(peak.band,Math.abs(a.band[0]))
    for(const key of Object.keys(a))for(let j=0;j<2;j++)
      peak.mirror=Math.max(peak.mirror,Math.abs(a[key][j]-b[key][j]))
    peak.roll=Math.max(peak.roll,Math.abs(a.right[1]-a.left[1]))
    if(t>=.8)peak.tail=Math.max(peak.tail,Math.abs(lower))
  }
  const {upper,upperAt,lower,lowerAt,rebound,reboundAt,mirror,band,roll,tail}=peak
  const context=hz+' Hz '+JSON.stringify(peak)
  assert(upper>1&&lower>upper&&lower<8&&lowerAt>upperAt&&lowerAt<=.23,context)
  assert(reboundAt>lowerAt&&reboundAt<.5&&rebound>.15*lower&&rebound<.55*lower,context)
  assert(mirror<1e-5&&band<.05&&roll>.5&&roll<3.5&&tail<.25,context)
  return peak
}

const grids=panels('E')
report.E={}
for(const hz of [24,30,60,120]){
  const row=report.E[hz]=check('E',hz,grids)
  row.reversal=reversal(hz)
  console.log('E',hz+' Hz','lag',row.lag,'settled',row.settled,'min area',Math.min(...Object.values(row.area)),'reversal',row.reversal)
}
for(const {reversal:r} of Object.values(report.E)){
  const ref=report.E[120].reversal
  for(const key of ['upper','lower','rebound'])assert(Math.abs(r[key]/ref[key]-1)<.12,'E frame rate drift '+key)
  for(const key of ['upperAt','lowerAt','reboundAt'])assert(Math.abs(r[key]-ref[key])<=1/24,'E phase drift '+key)
}
if(process.argv.includes('--save'))writeFileSync(file('../分析/E2-D9校准动作复验.json'),
  JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(5):v,2)+'\n')
