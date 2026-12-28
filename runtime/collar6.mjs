import {fade} from './shape4.mjs'
import {panel} from './profile6.mjs'
import {contour5,formBody} from './collar5.mjs'
// The left and right sleeve openings sit at slightly different heights.
// Local x runs outwards, starting at the centre of the neck.
const sides=['L','R']
const pieces={
  backPeak:[12,207,78,104],round:[12,207,78,104],
  clavicle:[0,218,54,48],fold:[28,266,70,60],lining:[64,332,52,54]
}
function box(name,s){
  const [x,y,w,h]=pieces[name]
  return [s==='L'?-x-w:x,y,w,h]
}
export const shoulderSurfaces={width:750,height:1470,layers:Object.keys(pieces).flatMap(n=>sides.map(s=>panel(n+s,box(n,s),4)))}
export function drawYoke(paint){
  for(const s of sides)for(const name in pieces)paint(name+s,box(name,s),3)(c=>{
    const L=s==='L'
    if(L)c.scale(-1,1)
    function fill(d,ink,alpha=1){
      c.globalAlpha=alpha;c.fillStyle=ink;c.fill(new Path2D(d))
    }
    function line(d,ink,w,alpha=1){
      c.globalAlpha=alpha;c.strokeStyle=ink;c.lineWidth=w;c.stroke(new Path2D(d))
    }
    function glow(x,y,w,h,color,alpha){
      c.save();c.translate(x,y);c.scale(w,h)
      const grad=c.createRadialGradient(0,0,0,0,0,1)
      grad.addColorStop(0,color);grad.addColorStop(1,color+'00')
      c.globalAlpha=alpha;c.fillStyle=grad;c.fillRect(-1,-1,2,2)
      c.restore()
    }
    if(name==='lining'){
      const t=c.createLinearGradient(68,348,110,366)
      for(const [at,col] of [[0,'#e9dcec'],[.27,'#fff4f5'],[.49,'#e9ddec'],[.71,'#faf2f4'],[1,'#e4d6e8']])t.addColorStop(at,col)
      const contour=L?'M 78 341 L 101 343 L 114 371 L 104 381 L 71 381 L 72 358 Z':'M 72 339 L 95 338 L 106 365 L 101 378 L 68 379 Z'
      fill(contour,t)
      c.clip(new Path2D(contour))
      fill('M 89 335 Q 81 357 78 383 L 74 383 Z','#c6b0d7',.43)
      line('M 87 338 C 91 348 90 361 96 379','#fffafa',1.5,.75)
    }else if(name==='backPeak'){
      const contour=L?'M 16 223 C 31 220 42 217 56 220 C 78 222 81 242 82 269 L 83 297 L 51 297 C 44 261 29 254 16 223 Z':
        'M 15 222 C 30 219 45 217 55 219 C 73 221 79 242 79.6 269 L 81 297 L 53 297 C 46 262 33 252 15 222 Z'
      const g=c.createLinearGradient(45,217,81,275)
      g.addColorStop(0,'#f9c8c6');g.addColorStop(.4,'#ffdfda');g.addColorStop(.8,'#ffdeda');g.addColorStop(1,'#edb4b6')
      fill(contour,g);line(contour.split(' L 5')[0],'#9d4d5f',.65,.96)
      c.clip(new Path2D(contour))
      glow(57,232,15,14,'#fffaf1',.81)
      glow(68,236,12,15,'#fff6ec',.69)
      glow(60,263,9,21,'#f4a5a1',.34)
      glow(52,265,6,20,'#a9586b',.32)
      glow(78,283,15,22,'#ac5471',.32)
    }else if(name==='round'){
      glow(59,234,15,11,'#fffaf3',.86)
      glow(63,262,8,19,'#f59b94',.21)
      glow(41,240,11,7,'#c06069',.24)
      fill('M 42 228 Q 64 221 70 243 Q 62 232 47 234 Z','#fff8ee',.36)
      line('M 43 234 C 50 236 52 246 52.4 254','#c77074',.76,.46)
      line('M 53 261 Q 56 274 62 278','#fffbf7',.95,.67)
      line('M 52 262 Q 54 269 55 270','#c76875',.62,.51)
    }else if(name==='clavicle'){
      glow(25,238,17,6,'#d57877',.25)
      fill('M 6 245 C 17 241 19 234 39 234 Q 25 235 20 240 Q 13 245 6 245','#c27176',.44)
      line('M 15 244 Q 23 238 30 238','#fffdf9',1.18,.75)
      line('M 5 241 L 7 244','#bd6870',.62,.43)
    }else{
      if(L)c.translate(3,-1)
      glow(66,285,20,6,'#ba6982',.25)
      fill('M 49 287 Q 58 276 87 287 L 82 291 Q 69 284 49 291 Z','#c8afce',.82)
      line('M 49 287 Q 61 277 86 287','#896682',.61,.8)
      line('M 52 286 Q 68 280 85 287','#fff8fa',1.72,.92)
    }
  })
}
export function contour6(name,x,y,f,r,base){
  const q=contour5(name,x,y,f,r,base)
  const s=name.endsWith('L')?-1:1,a=r.body,near=Math.max(-a*s,0),far=Math.max(s*a,0)
  if(!/^(shoulder|sleeve|forearm)/.test(name))return q
  const z=fade((Math.abs(x)-24)/43)
  const peak=fade((y-191)/36)*(1-fade((y-229)/67))
  const rim=fade((y-222)/63)*(1-fade((y-293)/75))
  const round=peak*Math.exp(-(((Math.abs(x)-52)/24)**2))
  q[0]+=s*z*((peak+rim)*(-3.8*far+2.4*near)+rim*(2.3*near-1.5*far))
  q[1]+=round*(-3.3*near+2.2*far)+rim*(near*1.85-far*1.5)
  return q
}
export function shoulderProjection(name,x,y,P){
  const s=name.at(-1)
  if(name.startsWith('backPeak')||name.startsWith('round'))return P('shoulder'+s,x,y)
  if(name.startsWith('fold'))return P('sleeveFront'+s,x,y)
  if(name.startsWith('clavicle'))return P('chest',x,y)
  return P(name,x,y)
}
export function formBody6({rig}){
  const draw=rig.draw
  let body
  function parts(name,alpha=1,shade=0,mask,offset){
    const s=name.at(-1)
    const near=Math.max(0,(s==='R'?-1:1)*body)
    
    if(name.startsWith('sleeveFront')){
      draw('fold'+s,alpha*(.5+.45*near),shade)
      draw('lining'+s,alpha,shade)
    }
    draw(name,alpha,shade,mask,offset)
    if(name.startsWith('sleeveFront')){draw('bowA'+s,alpha,shade);draw('bowB'+s,alpha,shade)}
    if(name.startsWith('shoulder'))draw('backPeak'+s,fade((near-.08)/.77),0)
    if(name.startsWith('cap'))draw('round'+s,.16+.82*near,0,'shoulder'+s)
    if(name==='chest')for(const k of sides){
      const front=Math.max(0,(k==='R'?-1:1)*body)
      draw('clavicle'+k,.42+.55*front,0,'chest')
    }
  }
  const drawBody=formBody({rig:{...rig,draw:parts}})
  return (view,pose)=>{body=view.body;drawBody(view,pose)}
}
