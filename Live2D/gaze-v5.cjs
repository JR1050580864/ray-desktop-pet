// D-only masks and material passes; the original PSD, P2L bundle and v4 PNGs are immutable.
const {PNG}=require('pngjs')
const path=require('node:path'),fs=require('node:fs')
const root=path.join(__dirname,'D'),dir=path.join(root,'gaze5')
const rig=require('./D/rig.json'),h4=require('./D/head4/parts.json')
const manifest={width:rig.width,height:rig.height,layers:[]}
const check=process.argv.includes('--check')
if(!check)fs.mkdirSync(dir,{recursive:true})
const sat=v=>Math.max(0,Math.min(1,v))
function write(name,b){
  const file=path.join(dir,name)
  if(check){if(!Buffer.from(b).equals(fs.readFileSync(file)))throw Error('Changed '+file)}
  else fs.writeFileSync(file,b)
}
function sprite(id,rect,step,pixel){
  const {x,y,w,h}=rect,img=new PNG({width:w,height:h})
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const off=(i+j*w)*4,[r,g,b,a]=pixel(i,j,(x+i+.5-375)/1.5,(y+j+.5)/1.5)
    img.data.set([r,g,b,Math.round(255*sat(a))],off)
  }
  const file=id+'.png'
  write(file,PNG.sync.write(img))
  manifest.layers.push({id,x,y,w,h,file,step})
}
const cap=PNG.sync.read(fs.readFileSync(path.join(root,'head4','fringe.png')))
const fringe=rig.layers.find(p=>p.id==='fringe')
// The original curl ends at the valley between the two tapered temple tufts.
// Overlap roots only in the opaque part behind the glasses.
for(const side of [-1,0,1])sprite(['wispL','fringe','wispR'][side+1],fringe,2.75,(i,j,x,y)=>{
  const ix=(j*cap.width+i)*4
  const split=x<-26.4-.065*(y-133)?-1:x>20+.1*(y-133)?1:0
  const overlap=(y<137&&Math.abs(x-(x<0?-26.4:20))<2)
  const on=side===split||(!side&&overlap)
  return [...cap.data.subarray(ix,ix+3),on?cap.data[ix+3]/255:0]
})
const skin=h4.layers.find(m=>m.id==='skin')
for(const s of [-1,1]){
  const n=s<0?'L':'R'
  sprite('plane'+n,skin,3,(i,j,x,y)=>{
    const z=s*x,dy=y-158
    const outer=sat((z-9+.011*dy*dy)/28)
    const cheek=Math.exp(-(((z-25)/12)**2+((dy-11)/8.2)**2))
    const upper=sat((147-y)/15)
    return [190,90,109,.39*outer**2+.16*cheek+.12*upper]
  })
  // Two opposite nose accents. A short, curved warm line turns with the tip.
  sprite('ridge'+n,{x:361,y:241,w:28,h:24},1,(i,j,x,y)=>{
    const q=y-168.1,v=s*(x-.75)
    const crest=2.6-.127*(q+.6)**2
    const slope=Math.exp(-(((v-crest)/.58)**2+((q+.42)/2.65)**2))
    const soft=Math.exp(-(((v+.6)/2.8)**2+((q-1.8)/1.72)**2))
    return [189,99,97,.48*slope+.19*soft]
  })
}
// The original eye white contains baked fragments of the old iris at both
// sides. Lay a tinted white under the pupil and keep the native eye mask.
for(const side of ['L','R'])sprite('sclera'+side,{x:327,y:201,w:96,h:64},7,(i,j)=>{
  const x=(i-47.5)/48,y=(j-31.5)/32,dist=Math.hypot(x,y)
  const upper=sat((-y+.22)/.74),corner=sat((Math.abs(x)-.42)/.5)
  return [Math.round(255-upper*31-corner*7),Math.round(251-upper*45-corner*19),Math.round(253-upper*28-corner*14),.98*sat((1.12-dist)/.21)]
})
// A pupil and dark limbal ring over the original lavender iris, clipped by
// the actual animated sclera. Bounds are fitted to the iris in each frame.
for(const side of ['L','R'])sprite('depth'+side,{x:327,y:201,w:96,h:96},7,(i,j)=>{
  const x=(i-47.5)/48,y=(j-47.5)/48,r=Math.hypot(x,y)
  const core=sat((.45-Math.hypot(x,(y+.02)*.74))/.16)
  const ring=sat((r-.61)/.15)*sat((.946-r)/.095)
  const hue=sat((.77-r)/.18)
  const low=sat((y+.15)/.87)
  return [Math.round(62-29*core+43*low),Math.round(59-25*core+71*low),Math.round(126-42*core+72*low),Math.max(.68*core,ring*(.57-.35*low),hue*(.4-.19*low))]
})
// Split the thin lock at the collar. Its free end passes behind the far
// shoulder, without fading the roots over the forehead.
const lock=PNG.sync.read(fs.readFileSync(path.join(root,'head4','hairFrontR.png')))
const hair=rig.layers.find(m=>m.id==='hairFrontR')
for(const front of [false,true])sprite(front?'hairFrontR':'lockTipR',hair,4,(i,j,x,y)=>{
  const idx=(j*hair.w+i)*4
  return [...lock.data.subarray(idx,idx+3),(front?y<=203:y>203)?lock.data[idx+3]/255:0]
})
// Curvature accents are separate materials, restricted to the upper-arm
// silhouettes. The lateral highlight rides over the peak, not the sternum.
for(const s of [-1,1]){
  const side=s<0?'L':'R'
  const panel=require('./D/turn/parts.json').layers.find(m=>m.id==='shoulder'+side)
  sprite('cap'+side,panel,3,(i,j,x,y)=>{
    const u=x*s,v=y-(s<0?231:228)
    const peak=18-13*Math.exp(-(((u-55)/15)**2))
    const highlight=Math.exp(-(((u-56)/12)**2+((v-peak)/5)**2))
    const bone=12-.22*(u-20)+.009*(u-37)**2
    const collar=Math.exp(-(((u-32)/14)**2+((v-bone)/1.65)**2))
    const ridge=Math.exp(-(((u-32)/14)**2+((v-bone-2.65)/1.2)**2))
    const groove=48+.12*v+.0028*(v-36)**2
    const fold=Math.exp(-(((u-groove)/2.85)**2+((v-34)/15)**2))
    const halo=Math.exp(-(((u-groove-1)/5.1)**2+((v-34)/18)**2))
    const rim=sat((u-62)/14)**1.8
    const dark=.31*collar+.41*fold+.14*halo+.23*rim
    const white=.57*highlight+.48*ridge
    return dark>white?[177,80,97,dark]:[255,250,239,white]
  })
}
write('parts.json',JSON.stringify(manifest,null,2)+'\n')
console.log('D eye, shadow & fringe passes',manifest.layers.length)

