// Original contour drawings for D in local head coordinates, x increases to the right.
// Each row describes one cubic. Corresponding handles interpolate before rasterisation,
// including the chin, so the profile always has a single ink edge and a single mask.
export const front=[
  [0,121.5],
  [23.9,121,36,137.4,36.1,155.1],
  [36.2,159,36.1,162.6,35,166.8],
  [34.2,171.4,31.6,176.2,27.2,181.6],
  [21.5,188,12,193.1,4.5,197.4],
  [3,198.25,2,198.85,1,198.85],
  [-.15,198.85,-1.3,198.1,-2.9,197.3],
  [-13,191.6,-20,187.4,-25.6,181.4],
  [-30,176.1,-32.8,171.8,-34.1,166.5],
  [-35.5,161.8,-35.5,157.8,-35.4,154.2],
  [-35,136,-22.8,121.3,0,121.5]
]
const toLeft=[
  [-8,119.8],
  [14,119.6,30.4,135,30.1,153.8],
  [30,158.7,29.2,162.1,27.2,166.9],
  [24.6,172.8,20.1,177.8,15.6,181.3],
  [6.9,187.4,-7.6,194.1,-15.2,196.5],
  [-16.7,197,-18.1,197.6,-19.6,197.5],
  [-21.1,197.4,-22.1,196.9,-23.3,195.8],
  [-28.6,191.4,-34.6,185.6,-37.9,179.6],
  [-40.7,174.4,-43.3,170.5,-43.4,166.3],
  [-43.6,162.5,-42.2,158.4,-42.8,154.1],
  [-44.7,134.5,-32.7,120.3,-8,119.8]
]
const toRight=[
  [9.1,119.5],
  [31,119.6,45.3,134,43.6,152],
  [43.1,157,44.6,160.9,44.4,164.8],
  [44.3,169.4,41.4,174.1,38.5,179.1],
  [35.2,185.9,29.3,191.4,24.7,195.8],
  [23.4,197,22.3,197.4,21.2,197.5],
  [19.7,197.7,18,197,16.6,196.5],
  [7,193.1,-5.9,187.2,-14.7,181.4],
  [-20.4,177.5,-24.3,172.4,-26.7,167.2],
  [-29,162,-29.6,157.7,-29.6,153.9],
  [-29.9,135,-13,119.3,9.1,119.5]
]
// Peak and highlight of the nose are separate from the edge of the cheek.
const tips=[
  [[-26.4,163.1],[-27.5,166.7,-29.55,167.6,-30.45,169.15],[-30.6,170.2,-29.4,170.9,-27.6,171.1]],
  [[27.3,161.9],[28.2,166.1,30.4,166.6,31.2,168.4],[31.6,169.25,30.1,170.1,28.4,170.7]]
]
export const profileRect=[-54,116,108,88]
export function panel(id,rect,step){
  const [x,y,w,h]=rect
  return {id,x:375+1.5*x,y:1.5*y,w:1.5*w,h:1.5*h,step,painted:true}
}
const ribbons={
  // A separate feather below each cheek lock and two free under-curls.
  featherL:[-54,118,40,76],featherR:[14,118,40,76],
  curlL:[-34,116,46,46],curlR:[-8,116,40,46],
  threadL:[-65,102,46,126],threadR:[19,102,46,126],
  loopL:[-160,160,138,248],loopR:[22,160,138,248],
  arcL:[-208,286,132,254],arcR:[76,286,132,254],
  endL:[-197,396,142,228],endR:[55,396,142,228],
}
export const surfaces6={width:750,height:1470,layers:[panel('skin',profileRect,4),panel('nose',[-42,158,84,20],4),
  ...Object.entries(ribbons).map(([n,r])=>panel(n,r,/^(loop|arc|end)/.test(n)?7.6:3.4))]}
const mix=(x,y,k)=>x+(y-x)*k
export function landmarks6(view){
  const a=Math.round(view.yaw*320)/320,z=Math.abs(a)
  const chin=(a<0?toLeft:toRight)[5],tip=tips[a<0?0:1][1]
  return {nose:view.project('nose',mix(.56,tip[4],z),tip[5]),
    chin:view.project('skin',mix(front[5][4],chin[4],z),mix(front[5][5],chin[5],z))}
}
function path(curves){
  const p=new Path2D()
  p.moveTo(...curves[0])
  for(let i=1;i<curves.length;i++)p.bezierCurveTo(...curves[i])
  return p
}
function soft(c,x,y,u,v,col,alpha){
  c.save();c.translate(x,y);c.scale(u,v)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,col);g.addColorStop(1,col+'00')
  c.globalAlpha*=alpha;c.fillStyle=g;c.fillRect(-1,-1,2,2)
  c.restore()
}
function line(c,p,ink,w,a=1){
  c.save();c.strokeStyle=ink;c.lineWidth=w;c.globalAlpha*=a;c.stroke(p);c.restore()
}
function fill(c,p,color,opacity=1){
  c.save();c.fillStyle=color;c.globalAlpha*=opacity;c.fill(p);c.restore()
}
export function drawProfile(c,a){
  const z=Math.abs(a),face=a<0?toLeft:toRight
  const controls=front.map((row,i)=>row.map((v,j)=>mix(v,face[i][j],z)))
  const outline=path(controls)
  outline.closePath()
  const wash=c.createLinearGradient(0,124,0,199)
  for(const [u,t] of [[0,'#fbd4d2'],[.45,'#ffe6e2'],[.84,'#ffe6e1'],[1,'#fff3eb']])wash.addColorStop(u,t)
  fill(c,outline,wash)
  c.save();c.clip(outline)
  const sg=a<0?-1:1,far=sg*21+a*13,near=-sg*21+a*23.9
  // Reflected warmth rolls across the broader, near cheek.
  soft(c,near-sg*3,168,17,8.2,'#ec8c99',.18+.12*z)
  soft(c,far+sg*1.5,167.7,14-6*z,8.6,'#f799a2',.19)
  soft(c,near-sg*7.3,165,5.4,1.8,'#fffcee',.38)
  soft(c,sg*(34+9*z),170,7+z*3,18,'#c76778',.21*z)
  soft(c,-sg*(36-9*z),155,13,28,'#b74a62',.15+.2*z)
  soft(c,21*a+1,191,9,3.7,'#fff4ef',.44)
  if(z>.02){
    // The slim cel shadow narrows into a point below the jaw hinge.
    c.save();c.scale(sg,1)
    const side=new Path2D('M -34 140 C -25 158 -25 171 -5 186 Q -20 182 -36 172 Z')
    fill(c,side,'#d67e83',z*.16)
    c.restore()
  }
  c.restore()
  line(c,outline,'#87444a',.72)
}
export function drawNose(c,a){
  const z=Math.abs(a),sg=a<0?-1:1,tip=tips[sg<0?0:1]
  const p=tip.map(row=>row.map((v,i)=>i%2?v:mix(.56,v,z)))
  const x=p[1][4],y=p[1][5]
  soft(c,x-sg*1.5*z,y-1.6,3.1,5.3,'#fffefa',.91)
  soft(c,x-1.6*sg*z,y+2.1,2+z,1.34,'#db7472',.25+.17*z)
  c.save();c.translate(x,y);c.scale(sg,1)
  fill(c,new Path2D('M -3.9 -4.7 Q -.5 -1.6 .05 .22 Q -2.1 2.1 -5.2 1.65 Q -2 .3 -3.9 -4.7'),'#dd8280',.34*z)
  line(c,new Path2D('M -2.1 -1.1 Q -1.7 -1 -1.36 -.23'),'#fffdf0',1,.82*z)
  line(c,new Path2D('M -1.5 2.85 Q -.95 2.78 -.73 3.3'),'#b56c63',.59,.8-.64*z)
  c.restore()
  line(c,path(p),'#ae585a',.59,.52*z)
}
// Thin paths carry their own highlight, occlusion and depth. The main curl
// still comes from the agreed artwork. All new tips are free to leave it.
function paintStrand(c,name){
  const right=name.endsWith('R'),type=name.slice(0,-1)
  const outline='#692237',light='#f290a7'
  const shape=(d,h,s)=>{
    const p=new Path2D(d),g=c.createLinearGradient(0,118,0,185)
    for(const [u,t] of [[0,'#933451'],[.35,'#b04964'],[.67,'#8a2946'],[1,'#c95d78']])g.addColorStop(u,t)
    fill(c,p,g);line(c,p,outline,.41,.88)
    line(c,new Path2D(h),light,.58,.77)
    if(s)line(c,new Path2D(s),'#601d39',.57,.74)
  }
  if(type==='curl'){
    if(right)shape('M 15 124 C 21 133 16 145 1 154 Q 21 147 19 128 Z','M 17 131 Q 19 140 10 148')
    else shape('M -24 122 Q -26 148 5 157 C -16 149 -17 134 -20 125 Z','M -22 129 Q -21 143 -9 150','M -18 140 Q -13 149 -2 154')
    return
  }
  if(!right)c.scale(-1,1)
  if(['loop','arc','end'].includes(type)){
    // From a fixed root to a tapered tip, the two edges follow different
    // cubic strokes. One thin counter-strand carries reflected sky light.
    const rows={
      loop:['M 39 171 C 75 264 182 295 133 364 C 177 294 64 256 39 171 Z',
        'M 51 197 C 81 255 165 305 139 352','M 46 187 C 96 272 168 307 127 372'],
      arc:['M 93 302 C 129 353 243 418 146 507 C 231 423 121 351 93 302 Z',
        'M 131 341 C 179 397 211 437 162 489','M 99 317 C 172 373 220 450 124 524'],
      end:['M 148 420 C 164 504 121 542 77 594 C 119 532 159 496 148 420 Z',
        'M 151 449 C 148 514 96 565 86 581','M 151 443 C 160 497 145 536 99 563']
    }[type]
    if(!right){c.translate(-1,5);c.transform(.994,.014,0,.984,0,0)}
    const g=c.createLinearGradient(0,195,0,588)
    g.addColorStop(0,'#81304d');g.addColorStop(.49,'#b05274');g.addColorStop(1,'#ce7392')
    fill(c,new Path2D(rows[0]),g);line(c,new Path2D(rows[0]),'#772945',.55,.88)
    line(c,new Path2D(rows[1]),'#ffadbe',.65,.89)
    line(c,new Path2D(rows[2]),'#a84966',.76,.96)
    return
  }
  if(type==='feather'){
    shape('M 37 128 C 35 147 44 165 23 180 Q 42 174 42 152 L 40 132 Z','M 39.6 147 Q 42 165 30.4 175.1','M 38 159 Q 36 171 28 177')
    line(c,new Path2D('M 39 158 Q 42 176 25 185.3'),'#722842',.66,.97)
    line(c,new Path2D('M 39.8 161 Q 40.8 173 32 179.5'),light,.39,.96)
  }else{
    shape('M 42 116 C 69 141 37 170 55 197 C 33 170 66 141 40 117 Z','M 49 127 Q 54 140 48 160')
    line(c,new Path2D('M 45 122 C 65 153 33 177 44 213'),'#89314d',.58,.83)
    line(c,new Path2D('M 46.5 173 Q 41.3 187 42 200'),light,.41,.82)
  }
}
export function portrait({p,rig},custom,art){
  const gl=p.gl
  function paint(id,rect,scale){
    const [x,y,w,h]=rect
    const canvas=document.createElement('canvas')
    canvas.width=w*scale;canvas.height=h*scale
    const c=canvas.getContext('2d',{willReadFrequently:true})
    c.setTransform(scale,0,0,scale,-x*scale,-y*scale)
    c.lineJoin=c.lineCap='round'
    const tex=p.textures[p.meshes[rig.parts[id].index].texture]
    let fresh=true
    return fn=>{
      c.clearRect(x,y,w,h)
      c.save();fn(c);c.restore()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D,tex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
      if(fresh)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas)
      else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,canvas)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
      fresh=false
    }
  }
  custom?.(paint)
  for(const [name,rect] of Object.entries(ribbons))paint(name,rect,3)(c=>paintStrand(c,name))
  if(art?.setup)return art.setup(paint)
  const skin=paint('skin',profileRect,3),nose=paint('nose',[-42,158,84,20],4)
  let last
  return view=>{
    const a=Math.round(view.yaw*320)/320
    if(a!==last){skin(c=>(art?.skin||drawProfile)(c,a));nose(c=>(art?.nose||drawNose)(c,a));last=a}
  }
}
