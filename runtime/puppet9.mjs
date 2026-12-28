// D uses its original, layered artwork, just like A-C. Rotation, pitch,
// gaze and eye opening are different channels; pitch must never rescale
// the eye-to-mouth and mouth-to-chin segments independently.
import {puppet as layered} from './puppet4.mjs?portrait=9a'
import {makeShape7} from './puppet7.mjs'
import {fade} from './shape4.mjs'
import {paintHead} from './face5.mjs'
import {backFlow} from './flow6.mjs'
import {portrait,surfaces6} from './profile6.mjs?portrait=9'
import {shoulderSurfaces} from './collar6.mjs'
import {drawShoulders,scapula,body7} from './torso7.mjs'

const clamp=(x,m=1)=>Math.max(-m,Math.min(m,x))
const mid=156.66,axis=.67
// Rest centres in the actual D.p2lrt rig, after the 1470 -> 980 conversion.
const source=[
  {x:-20.69,y:158,ix:-20,iy:159.67},
  {x:21.33,y:155.33,ix:19.33,iy:156.33}
]
export function makeShape9(){
  const solve=makeShape7()
  return (id,f,dt)=>{
    const v=solve(id,f,dt),a=v.yaw,b=clamp(f.turn.lookUp),P=v.project
    const old=clamp(.018*a+.075*(f.roll-.29*v.mode.head+.145*a+.085*a*b-.45*f.yaw)+.034*clamp(f.sway),.122)
    const roll=clamp(old-.03*a-.006*a*b-.044*a*Math.max(0,-b),.115)
    const c=Math.cos(roll),s=Math.sin(roll),co=Math.cos(roll-old),si=Math.sin(roll-old)
    const crown=P('hairShell',0,156),r=v.k.cranium+3.9*a
    const ox=crown[0]-r*Math.cos(old),oy=crown[1]-r*Math.sin(old)+4.2*b
    const head=(x,y)=>[ox+c*x-s*(y-156),oy+s*x+c*(y-156)]
    // Shallow rotation around the upper neck, projected from a common
    // sagittal profile. Pitch shifts the whole face under the hairline.
    const sinX=.413*a,cosX=Math.sqrt(1-sinX*sinX)
    const sinY=.194*b,cosY=Math.sqrt(1-sinY*sinY)
    const planeY=mid-6.45*b
    const rotate=(x,y,z)=>head(axis+(x-axis)*cosX+z*sinX,planeY+(y-mid)*cosY-.38*(z-36)*sinY*cosX)
    const point=(y,z)=>rotate(axis,y,z)
    const mouth=point(183,38),nose=point(168.7,45),chin=point(199.13,33)
    const gx=clamp(1.11*f.gazeX-.24*a),gy=clamp(.96*f.gazeY-.10*b)
    // P2L's gaze also reshapes the eyelids. Reduce only that coupling.
    const nativeGazeY=gy*(gy<0?.46:.69)
    const look=clamp(f.gazeX+.12*(f.gazeX-a))
    const sockets=source.map((t,i)=>{
      const dir=2*i-1,far=Math.max(0,dir*a),near=Math.max(0,-dir*a)
      const w=1-.176*far*far+.012*near
      const x=axis+(i?20.89:-20.89)*cosX+36*sinX
      const dx=w*((3.49-.77*far)*look-.69*dir*(1-a*a))
      const dy=1.17-2.18*gy
      return {x,y:planeY,w,dx,dy,src:t}
    })
    const eyes=sockets.map(t=>head(t.x,t.y)),pupils=sockets.map(t=>head(t.x+t.dx,t.y+t.dy))
    const face9={roll,eyes,pupils,mouth,nose,chin,sockets}
    const k={...v.k,spanL:sockets[0].w,spanR:sockets[1].w}
    function project(name,x,y){
      if(name==='skin'){
        // Interpolate *depth* from the sides to the chin. The jaw and
        // all its edge samples share the same scale, even on diagonals.
        const t=fade((y-161)/37)
        const z=19.5+13.5*t
        const width=1+.029*a*a*(1-t)
        return head(axis+(x-axis)*width+sinX*z,planeY+(y-mid)*cosY+1.14*sinY*cosX)
      }
      if(name==='nose')return rotate(x+.36,y+.89,45)
      if(name==='mouth')return rotate(x,y,38)
      if(/^(brow|eye|iris|lash|lid)/.test(name)){
        const t=sockets[name.endsWith('L')?0:1],o=t.src
        if(name.startsWith('iris')){
          // P2L includes its own 2.26 / 1.93 travel. Subtract before
          // applying our shared gaze so the movement is never counted twice.
          return head(t.x+t.dx+(x-o.ix-2.26*gx)*t.w,t.y+t.dy+(y-o.iy+1.93*nativeGazeY))
        }
        const brow=name.startsWith('brow')
        const lift=brow?-1.33*f.wide-.9*f.hover+.63*f.pet-.27*v.transient-.35*b:0
        return head(t.x+(x-o.x)*t.w,t.y+(y-o.y)+lift)
      }
      const p=P(name,x,y)
      if(!/^(hairShell|fringe|wisp|curl|hairFront|lockTip|temple|feather|thread|accessory|ear)/.test(name))return p
      const weight=1-fade((y-176)/84)
      if(weight<=0)return p
      const cx=p[0]-ox,cy=p[1]-oy,dir=name.endsWith('L')?-1:1
      const far=Math.max(0,dir*a),near=Math.max(0,-dir*a)
      let u=0,h=0
      if(name==='earL'){
        u=(4.4+5.65*a)*fade((y-48)/44);h=(2.92+2*b)*fade((y-48)/44)
      }else if(name==='earR'){
        u=-4.4*(1-fade((x-21)/64));h=(3.4-2.1*b)*(1-fade((x-21)/64))
      }else if(/^(fringe|wisp|curl)/.test(name)){
        const free=fade((y-115)/40)
        u=1.05*a+.65*free*a
        h=free*(1.87*b+.55*a*a-.33)
        // The cutout ends just underneath the lower rim. Share its
        // projection with the glasses there, not at the loose hair tips.
        const anchor=1-fade((y-125)/26)
        if(anchor>0&&!name.startsWith('curl')){
          const q=P('accessory',x,y)
          u+=anchor*(q[0]-p[0]+1.2*a-u)
          h+=anchor*(q[1]-p[1]-1.6*b+.014*a*x*b-h-.87)
        }
      }else if(name==='accessory'){
        u=1.2*a;h=-1.6*b+.014*a*x*b
      }else if(/^(temple|feather|thread|hairFront|lockTip)/.test(name)){
        const taper=Math.exp(-(((y-159)/24)**2))
        const rim=fade((y-119)/35)*(1-fade((y-182)/45))
        u=dir*(rim*far*(dir>0?3.4:1.72)-3.35*near*taper)
        if(/^(temple|feather)/.test(name))u-=dir*far*1.55*fade((y-164)/17)
        h=taper*(1.05*b-.42*near)
      }
      return [p[0]+weight*((co-1)*cx-si*cy+u),p[1]+weight*(si*cx+(co-1)*cy+h)]
    }
    return {...v,face9,k,project,nativeGazeY,eyeRoll:roll}
  }
}
export function puppet(canvas,id){
  if(id!=='D')return layered(canvas,id)
  const trim={...shoulderSurfaces,layers:shoulderSurfaces.layers.filter(m=>!/^(round|backPeak)/.test(m.id))}
  // Keep D's cheek, nose, glasses and all seven native expression meshes.
  const hair={...surfaces6,layers:surfaces6.layers.filter(m=>!['skin','nose'].includes(m.id))}
  const sets=['gaze5/parts.json','flow6/parts.json',hair,trim,scapula]
  function attach(ctx){
    const raw=ctx.rig.draw
    let view,pose
    portrait(ctx,drawShoulders,{setup:()=>null})
    function part(name,alpha=1,shade=0,mask,offset){
      if(/^(plane|ridge)/.test(name))return
      if(name.startsWith('depth'))alpha*=.34+.14*Math.abs(view.yaw)
      if(name.startsWith('sclera'))alpha*=.42
      if(name.startsWith('temple')){
        const s=name.at(-1)
        if(!mask)raw('thread'+s,alpha,shade)
        raw(name,alpha,shade,mask,offset)
        raw('feather'+s,alpha,shade,mask,offset)
        return
      }
      if(name==='fringe'){
        raw('curlL',alpha,shade,mask,offset)
        raw('curlR',alpha,shade,mask,offset)
      }
      backFlow(raw,view,pose,name,alpha,shade,mask,offset)
    }
    const wrapped={...ctx,rig:{...ctx.rig,draw:part}}
    const paint=paintHead(wrapped),body=body7(wrapped)
    function head(target,v,f){
      return {...paint(target,v,f),roll:v.eyeRoll,pupils:v.face9.pupils.map(([x,y])=>[250+x,y])}
    }
    return {prepare(v,f){
      view=v;pose=f
      f.profileTurn=.5*v.yaw
      const idle=(1-f.hover)*(1-f.pet)
      f.smile+=.105*idle
      f.mouth+=.068*Math.max(0,f.turn.lookUp)**2*idle
      f.eyeL*=1+.06*Math.max(0,-f.gazeY)
      f.eyeR*=1+.06*Math.max(0,-f.gazeY)
    },body,head,back:(n,a,c)=>part(n,a,c)}
  }
  return layered(canvas,id,{version:9,sets,shape:makeShape9(),attach,
    landmarks:({face9:t})=>({nose:t.nose,chin:t.chin})})
}
