'use strict'
// Screen-side eye splines. Each section is [x, top, upper rim, lower rim, bottom].
// Hidden eyes under the fringe are derivatives of the exposed eye on this
// same plate. They are under the foreground lock in PSD and masked in WebGL.
const {facial:make}=require('../portrait-face.cjs')
const {eye}=require('../ensemble.cjs')

const {part}=require('../Amiya/face.cjs').tools
const config=require('./setup.cjs')
const exposed={
 A1:eye(315.9,100.1,4.1,3.2,304,328,.025,
  [[307,92,95],[315,92,95.6],[322,93,97],[330,94.5,97.5]],
  [[304,96,99,99,101],[309,96.5,99.6,100.7,102.3],[315,96.7,99.2,102.5,104],[320,96.8,99.1,101.5,103],[325,97.7,99.2,100.3,102],[328,99,100,100,101]]),
 A2:eye(514.8,246.1,4.3,3.6,504,526,-.31,
  [[500,245,248],[505,241.7,245],[512,239.2,242.3],[519,237.2,240],[522,237.6,240]],
  [[504,248,249,249,251],[510,245,247.9,249.9,251.6],[515,243,246.4,249.1,250.5],[520,242,245,247.8,249],[524,240,243.8,244.7,247],[526,240,242,242,244]]),
 B1:eye(391.2,141.2,4.3,3.8,381,403,-.37,
  [[377,138,141],[383,134.8,138],[393,131,134],[400,129,131]],
  [[381,142,144,144,146],[386,140,142.5,144.7,146.3],[391,138.4,141,144.1,145.6],[396,137.1,139.9,142,144],[400,135.4,138.4,139,142],[403,134,136,136,138]]),
 C1:eye(467.8,130.2,3.6,3,454,474,-.17,
  [[454,125,128],[459,122.8,125.8],[465,122,125.5],[472,122.5,126],[475,124,126.8]],
  [[454,129,131,131,132],[459,128,131.1,131.7,133],[464,126.9,129.6,132.3,134],[468,126.4,129.1,131.7,133],[471,126.6,129,130,132],[474,127.4,129,129,130]]),
 D1:eye(310.6,124.4,4,3.4,299,318,-.27,
  [[294,121,124],[300,119,122],[310,115,118.5],[317,114.6,117]],
  [[299,125,127,127,128],[304,122.8,125.9,127.5,129],[310,121,124,126.6,128],[314,120,123,125,127],[318,119.6,121.5,121.5,124]]),
 D2:eye(431.4,108.8,3.9,3.3,422,444,.23,
  [[420,99.8,102.7],[427,99,102],[434,99.7,102.6],[439,101.1,103.3]],
  [[422,107,108.8,108.8,110],[427,105.5,108.1,110.5,112.1],[431,105.2,108,111.5,113],[436,106,109.7,112.1,113.4],[440,108.4,111.6,112,114],[444,110.4,112,112,113.4]]),
 E1:eye(352.6,235.2,4.05,3.6,344,363,.4,
  [[350,224,227.1],[356,226,229.3],[363,229,233],[368,233,236]],
  [[344,229,232,232,234],[348,229.2,233,235.6,237],[353,230.7,234.1,237.8,239.1],[357,232.3,235.7,239.4,240.8],[361,235.4,238.1,239.4,241],[363,237,239,239,241]]),
 twin:eye(280,138.4,3.9,3.55,271,289,-.4,
  [[274,136,138],[279,132,135],[285,129.6,132.3],[289,128.6,131.4]],
  [[271,140,142,142,144],[275,137.6,140.7,142.7,144.2],[280,135.6,139,142.1,143.4],[285,134,137,140.5,142],[289,132,135,135,138]])
}
// Plate mouth centre, width, height and tilt, followed by the six cells'
// centres, tilt, traced dimensions and projected widths. For E1 only three
// cells belong to each person. Use their own resting mouth at other times.
const lips={
 A1:[[332.7,127.3,25,6,-.025],[[816,523,0,33,8,22],[1106,521,-.29,37,9,24],[1416,502,-.09,24,9,15],[812,853,-.11,36,10,22],[1111,853,-.04,32,8,20],[1422,795,-.13,27,12,16]]],
 A2:[[508.4,282.6,24,7,-.22],[[886,565,-.08,28,8,19],[1140,559,-.31,31,8,22],[1426,548,-.3,20,10,14],[871,865,-.21,22,7,17],[1150,871,-.12,32,9,23],[1393,818,-.19,23,16,16]]],
 B1:[[386,178.3,19,6,-.23],[[875,502,.0,28,7,17],[1141,499,-.18,36,9,22],[1429,486,-.3,23,10,14],[874,819,-.16,23,7,15],[1148,793,-.34,38,10,23],[1421,795,-.22,24,11,15]]],
 C1:[[484.8,148.7,12,5,-.29],[[851,596,.02,25,8,13],[1146,583,-.09,27,8,15],[1423,582,-.45,16,10,10],[892,826,-.25,17,8,11],[1141,880,-.1,23,7,13],[1454,825,.01,17,20,12]]],
 D1:[[298.5,154.9,16,5,-.13],[[798,532,-.13,24,7,17],[1092,532,-.32,30,8,21],[1410,529,-.37,22,8,14],[814,856,-.08,23,7,16],[1117,852,-.14,28,8,18],[1360,807,.19,23,8,15]]],
 D2:[[406.2,129.5,13,5,.32],[[825,592,0,27,8,15],[1099,592,0,32,8,18],[1348,569,.05,21,7,12],[785,816,.23,24,8,14],[1109,872,-.07,30,8,17],[1357,819,.12,24,17,14]]],
 E1:[[360,268.5,22,6,.42],[[845,548,.04,29,8,20],[1129,535,.38,35,9,23],[1409,524,-.1,22,9,15]]],
 twin:[[270,171,22,6,-.26],[[863,861,-.26,22,7,18],[1136,854,-.25,30,8,22],[1404,862,-.3,30,9,21]]]
}
const moods={
 A1:[[.09,.01,0,0,.02,1,1,.12],[-.44,-.31,-3,-2,.2,.62,.62,.72],[.83,.49,4,3,.16,1,1,-.24],[-.84,-.76,-6,-3,.16,.3,.3,.54],[.13,.06,-2,1,-.85,1.17,1.17,-.41],[.23,.76,8,-2,.17,0,0,.34]],
 A2:[[-.19,.06,0,-1,0,1,1,.05],[-.29,-.07,2,-3,.18,.75,.75,.8],[.92,.46,5,3,.51,1.2,1.2,.12],[-.87,-.74,-7,-3,-.18,.55,.55,.46],[-.18,-.89,-8,2,.26,0,0,.68],[-.86,.87,8,-4,.67,1.14,1.14,.66]],
 B1:[[.21,0,1,-1,0,1,1,.05],[.11,-.17,2,-1,.4,.77,.77,.75],[.94,.36,5,2,.53,1.11,1.11,.23],[-.87,-.85,-7,-3,-.04,.62,.62,.26],[.56,.32,2,-5,.71,.81,.81,.88],[.4,.38,1,1,.92,1.27,1.27,-.38]],
 C1:[[.09,0,-1,-1,0,1,1,.05],[.51,.04,1,2,.11,.81,.81,.8],[.86,.45,4,-3,.34,1.15,1.15,.02],[.86,.94,8,-2,.45,1.19,1.19,-.04],[-.24,-.39,-5,3,-.7,.86,.86,.47],[.48,.88,9,4,.41,0,0,.66]],
 D1:[[-.04,.07,0,-1,-.14,1,1,-.11],[-.36,.15,1,-3,.25,.74,.74,.74],[.72,.2,3,3,.26,1.14,1.14,.03],[-.81,-.89,-6,-4,-.28,.64,.64,-.13],[.29,-.27,-3,2,-.87,1.15,1.15,-.74],[-.63,.84,8,2,.39,0,0,-.07]],
 D2:[[.02,.11,0,0,-.2,1,1,0],[.26,-.19,1,-2,.15,.8,.8,.73],[-.84,.37,4,2,.31,1.14,1.14,-.1],[-.9,.44,5,3,.49,1.09,1.09,.15],[-.22,-.74,-7,-3,.15,.73,.73,.6],[-.63,.8,8,-2,.47,1.22,1.22,.44]],
 E1:[[.04,.11,0,0,-.11,1,1,.03],[.35,.2,2,3,.4,.74,.74,.82],[.89,.65,7,4,.56,1.22,1.22,.1],[.71,-.88,-6,-2,-.18,.71,.71,.31],[.86,-.12,1,-3,.43,1.13,1.13,.85],[.58,-.72,-4,1,.24,0,0,.6]]
}
const poses={}
for(const [id,rows] of Object.entries(moods))rows.forEach((p,i)=>poses['Phantom'+id+'_0'+(i+1)]=p)
const hidden={A1:[344,100],A2:[482,255],B1:[357,151],C1:[485,130],D1:[277,132],D2:[405,104]}
const far=eye(383.6,251.8,2.9,2.9,375,389,.36,
 [[378,241,244],[383,244,247],[388,246,249]],
 [[375,246,248,248,249],[380,247,250,252,254],[384,248.7,251.2,254,256],[387,250,253,254,256],[389,252,254,254,256]])
function facial(id,src,face,sheet,keys){
 const e=exposed[id],side=config[id].contact.hiddenEye
 const main=side===1?0:1
 // Duplicate into an unprinted region for the operating eye that is
 // entirely behind a lock. This leaves the hair on the portrait untouched.
 let restore=()=>{}; const eyes=id==='E1'?[e,far]:[e,e]
 if(id!=='E1'){
  const [cx,cy]=e.iris,delta=side===0?-120:120,source=Buffer.from(src.data)
  const shift=values=>values.map(([x,...tail])=>[x+delta,...tail])
  for(let y=Math.floor(cy)-23;y<cy+18;y++){
   const a=(y*src.width+Math.floor(cx)-21)*4
   src.data.copy(src.data,a+4*delta,a,a+42*4)
  }
  restore=()=>{for(let y=Math.floor(cy)-23;y<cy+18;y++){const a=(y*src.width+Math.floor(cx)+delta-21)*4;source.copy(src.data,a,a,a+42*4)}}
  eyes[side]={iris:[cx+delta,...e.iris.slice(1)],ink:shift(e.ink),arch:shift(e.arch)}
 }
 const result=make({[id]:{eyes,lips:lips[id]}},poses)(id,src,face,sheet,keys)
 if(id!=='E1'){
  restore(); const [hx,hy]=hidden[id],i=face.eyes[side]
  const dx=Math.round(hx-i[0]),dy=Math.round(hy-i[1])
  for(const l of result.slice(1+side*6,7+side*6)){
   l.x+=dx;l.y+=dy;l.pivot[0]+=dx;l.pivot[1]+=dy
   for(let y=0;y<l.h;y++)for(let x=0;x<l.w/2;x++){
    const a=4*(y*l.w+x),b=4*(y*l.w+l.w-1-x),pixel=l.data.readUInt32LE(a)
    l.data.writeUInt32LE(l.data.readUInt32LE(b),a);l.data.writeUInt32LE(pixel,b)
   }
  }
  const [x0,y0,w,h,rx,ry,left,right,slope]=face.eyes[main]
  face.eyes[side]=[hx,hy,w,h,rx,ry,hx-(right-x0),hx+(x0-left),-slope]
  result[0]=require('../Marcille/face.cjs').tools.cheeks(face)
  // Preserve visible locks above the reconstructed hidden eye in the editable
  // document as well as the desktop application. Use actual plate pixels.
  const cover=part('shroud','front hair 2',hx-19,hy-19,38,37)
  for(const layer of result.slice(1+side*6,7+side*6)){
   if(layer.runtimeOnly)continue
   for(let y=0;y<layer.h;y++)for(let x=0;x<layer.w;x++){
    if(!layer.data[4*(y*layer.w+x)+3])continue
    const u=layer.x+x,v=layer.y+y,slot=((v-cover.y)*cover.w+u-cover.x)*4
    if(slot<0||slot>=cover.data.length)throw Error('Occlusion coverage '+id)
    cover.data.writeUInt32LE(sheet.data.readUInt32LE((u+v*sheet.width)*4),slot)
   }
  }
  result.push(cover)
  return result
 }
 // The second performer has a separate eye, closed lid and three live lip
 // layers. A clean PSD retains his resting pose baked into his own head.
 const partner={...face},copy={...src,data:Buffer.from(src.data)},twin=exposed.twin
 // A temporary copy supplies the second input socket for the two-eye
 // extractor without touching the other performer. Discard this socket.
 const translate=curve=>curve.map(([x,...tail])=>[x+65,...tail])
 const extra={iris:[345,...twin.iris.slice(1)],ink:translate(twin.ink),arch:translate(twin.arch)}
 for(let y=115;y<161;y++){
  const pos=(y*src.width+260)*4
  src.data.copy(copy.data,pos+65*4,pos,pos+40*4)
 }
 const twinLayers=make({twin:{eyes:[twin,extra],lips:lips.twin}},poses)('twin',copy,partner,sheet,[...keys.slice(3),...keys.slice(0,3)])
 const base=part('twinFace','partner skin',253,122,44,61,true)
 for(let y=0;y<base.h;y++)for(let x=0;x<base.w;x++){
  const a=((y+base.y)*src.width+(x+base.x))*4
  if(src.data.readUInt32LE(a)!==copy.data.readUInt32LE(a))base.data.writeUInt32LE(copy.data.readUInt32LE(a),4*(x+y*base.w))
 }
 // Restrict the extra foreground to one eye. Never borrow the sitting actor's gaze.
 const live=[base,...twinLayers.filter(l=>['eyeL','diskL','lashL','lidL','browL','mouth'].includes(l.id)||l.id.startsWith('lip_'))]
 for(const l of live){
  if(l!==base){l.id='twin_'+l.id;l.name='partner '+l.name}
  l.parent='partner';l.runtimeOnly=true
  if(l.id==='twin_diskL')l.mask='twin_eyeL'
 }
 // The seated actor's lips stay in their ordinary rest position for the
 // other three expressions (the host blends one active facial strip).
 for(const key of keys.slice(3)){
  const l=result.find(p=>p.id==='mouth')
  result.push({...l,id:'lip_'+key,name:key,runtimeOnly:true,data:Buffer.from(l.data)})
 }
 return [...result,...live]
}
module.exports={poses,facial,lips}
