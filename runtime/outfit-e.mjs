// E fifth draft. The native 750 x 1470 artwork is projected in 980-high
// stage units with x measured from centre, just like D9.
// Eyes are [white x/y, iris x/y, horizontal travel, cross x/y, vertical travel].
// Cross terms cancel the native cross-axis travel measured in E.p2lrt.
import {shape,fade} from './shape4.mjs'
import {paintHead} from './face5.mjs'
import {portrait,surfaces6,panel} from './profile6.mjs'
import {backFlow} from './flow6.mjs'
import {materialsE} from './material-e.mjs'

export const profilesE={
  E:{cx:0,cy:159.5,lip:[0,186.3333],
    eyes:[[-22.0089,161,-20,162,2.3699,.1134,.1594,1.6861],
           [20.6818,158,17.6667,159.3333,2.2524,.1012,.1515,1.5041]],
    shoulder:230,waist:396,hand:510,whistle:[2,392/1.5],length:40/1.5}
}
const blend=([x,y],[u,v],t)=>[x+t*(u-x),y+t*(v-y)]
const clamp=x=>Math.min(1,Math.max(-1,x))

// Scale each cut around its *moving* centre, not about the head. The E
// irises are 21.7 × 17.7 and 20.7 × 15.7 px. D9 uses 21.7 × 18.7 on both.
// The widths below retain the native canthus on each side. Perspective,
// gaze lead, the nose, the jaw and every hair spring come from one D9 solve.
export function shapeE(id,f,v,c,motion){
  const P=v.project,body=clothE(id,f,v,c,motion)
  const gx=clamp(1.11*f.gazeX-.24*v.yaw),gy=v.nativeGazeY
  const eyes=c.eyes.map(([x,y,ix,iy,r,cx,cy,t],i)=>{
    const o=v.face9.sockets[i].src
    return {
      x,y,ix:ix+r*gx-cx*gy,iy:iy-t*gy-cy*gx,
      ox:o.x,oy:o.y,px:o.ix+2.26*gx,py:o.iy-1.93*gy,
      w:i?.93:.945,h:i?1.075:1.045,iw:i?21.7/20.7:1,ih:18.7/(i?15.7:17.7)
    }
  })
  function project(name,x,y){
    if(name==='mouth')return P(name,x-c.lip[0]+.67,y-c.lip[1]+183)
    if(/^(eye|iris|lash)/.test(name)){
      const e=eyes[+name.endsWith('R')]
      if(name.startsWith('iris'))return P(name,e.px+(x-e.ix)*e.iw,e.py+(y-e.iy)*e.ih)
      return P(name,e.ox+(x-e.x)*e.w,e.oy+(y-e.y)*e.h)
    }
    if(name==='fringe'){
      // Tuck the top of the curl behind E's curved brim, even looking down.
      const curl=P(name,x,y),root=1-fade((y-124)/23)
      if(!root)return curl
      const brim=crownE('accessory',x,y,P('accessory',x,y-7),()=>P('hairShell',x,y-7))
      return blend(curl,brim,.86*root)
    }
    if(name.startsWith('tress')){
      const side=name.at(-1),s=side==='L'?-1:1
      const p=P('hairFront'+side,x,y),t=fade((y-185)/82)
      // The root follows the temple. Only the point can slide over the strap.
      const q=body('body',x,y+2.84)
      q[0]+=9*v.flow6.lag[2]+2*Math.sin(2.42*f.time+s-1.2*t)
      return blend(p,q,t*.72)
    }
    if(/^(ear|hairShell|hairBack|accessory|temple|hairFront)/.test(name)){
      const X=x-c.cx+.67,Y=y-c.cy+156.66
      return crownE(name,x,y,P(name,X,Y),()=>P('hairShell',X,Y))
    }
    if(/^(body|skirt|leg|arm|tie)/.test(name))return body(name,x,y)
    // Face and secondary wisps are already registered in D9 space.
    return P(name,x,y)
  }
  return {...v,project,outfit:id}
}

const tresses={L:[-61,165,42,113],R:[19,165,42,113]}
export const surfacesE={...surfaces6,layers:[
  ...surfaces6.layers.filter(m=>!['skin','nose'].includes(m.id)),
  ...Object.entries(tresses).map(([s,r])=>panel('tress'+s,r,3.5))
]}

function paintTresses(paint){
  for(const [side,rect] of Object.entries(tresses))paint('tress'+side,rect,3)(c=>{
    const left=side==='L'
    if(left)c.scale(-1,1)
    const shape=new Path2D(left?
      'M 43 170 C 49 212 24 206 38 251 C 24 227 34 215 34 198 Q 39 187 43 170 Z':
      'M 41 171 C 35 215 24 213 48 268 C 41 239 32 235 43 195 Q 45 182 41 171 Z')
    const g=c.createLinearGradient(0,171,0,260)
    for(const [u,t] of [[0,'#70253f'],[.4,'#872f50'],[.72,'#bb5874'],[1,'#df819a']])g.addColorStop(u,t)
    c.fillStyle=g;c.fill(shape)
    c.lineWidth=.65;c.strokeStyle='#72223f';c.stroke(shape)
    c.lineWidth=.68;c.strokeStyle='#ee8ea6'
    c.stroke(new Path2D(left?'M 38 198 Q 34 209 34 219':'M 38 204 Q 32 223 39 242'))
    c.strokeStyle='#a34160'
    c.stroke(new Path2D(left?'M 40 183 C 47 216 25 213 29 239':'M 40 186 C 45 218 29 218 37 250'))
  })
}

// Bind the reference pigments to E's native moving irises. UVs are local
// to each cut, independent of where the exporter put it on the P2L atlas.
// Never draw ink as a second iris. Eye masks, lids and blink weights remain
// the evaluated E meshes.
function bindIrises({p,rig,eyes}){
  for(const {id,i} of eyes){
    if(!id.startsWith('iris'))continue
    const mesh=p.meshes[i],uv=mesh.uvs
    mesh.texture=p.meshes[rig.parts['ink'+id.at(-1)].index].texture
    for(let k=0;k<2;k++){
      let min=Infinity,max=-Infinity
      for(let j=k;j<uv.length;j+=2){
        min=Math.min(min,uv[j]);max=Math.max(max,uv[j])
      }
      const border=.15/(k?19:22)
      for(let j=k;j<uv.length;j+=2)uv[j]=border+(1-2*border)*(uv[j]-min)/(max-min)
    }
    p.gl.bindBuffer(p.gl.ARRAY_BUFFER,mesh.uvBuffer)
    p.gl.bufferSubData(p.gl.ARRAY_BUFFER,0,uv)
  }
}
export function attachE(ctx,prepare){
  const {p,rig}=ctx,raw=rig.draw
  bindIrises(ctx)
  const fabricLight=materialsE(p,rig)
  portrait(ctx,paintTresses,{setup:()=>null})
  // Reuse D9's eye-mask pass and hair shadows. Skip the glasses-specific
  // cuts and the long braid; E has its own visor and loose temple locks.
  function part(name,alpha=1,shade=0,mask,offset){
    if(/^(plane|ridge|wisp|lockTip)/.test(name))return
    if(name.startsWith('sclera'))alpha*=.96
    if(name.startsWith('depth'))alpha*=.34+.14*Math.abs(yaw)
    if(name.startsWith('temple')){
      const s=name.at(-1)
      if(!mask){
        raw('thread'+s,.81*alpha,shade)
        raw('tress'+s,alpha,shade)
      }
      raw(name,alpha,shade,mask,offset)
      raw('feather'+s,.91*alpha,shade,mask,offset)
      return
    }
    if(name==='fringe')for(const s of ['L','R'])raw('curl'+s,alpha,shade,mask,offset)
    raw(name,alpha,shade,mask,offset)
  }
  const paint=paintHead({...ctx,rig:{...rig,draw:part}})
  let yaw
  return {prepare(v,f){yaw=v.yaw;prepare(v,f)},
    back:(name,alpha,shade,v,f)=>backFlow(raw,v,f,name,alpha,shade),
    body(v){
      // Both shoulders sit behind the bound edge of the tank top. Occlusion
      // follows its silhouette throughout the turn, with no layer switch.
      for(const s of ['L','R']){
        const side=s==='L'?-1:1,far=Math.max(0,v.body*side)
        raw('arm'+s,1,.083*far)
        // Short, warm contact shadow, clipped to the arm beneath the seam.
        raw('body',.14+.09*far,[.62,.36,.42],'arm'+s,[side*1.1,1.75])
        raw('body',.056+.05*far,[.73,.52,.52],'arm'+s,[side*2.3,3.1])
      }
      raw('body');fabricLight(v.body);raw('skirt')
      // Follow the moving jaw. The mask keeps its shadow off the hair.
      raw('skin',.26,[.48,.26,.3],'body',[.4*v.yaw,5])
      raw('tie')
    },
    head(target,v,f){
      return {...paint(target,v,f),roll:v.eyeRoll,pupils:v.face9.pupils.map(([x,y])=>[250+x,y])}
    }}
}


// Groups 64–66 in 大肥鱼.physics3.json (workshop 3858258808) separate
// lateral follow-through (turn and opposing roll) from pitch and breath.
// The timing here is tuned to E's sports top, per puppet instance.
export function makeInertiaE(){
  const p=[0,0,0,0],v=p.slice()
  let px,py,last
  function link(i,target,w,z,h){
    v[i]+=h*(w*w*(target-p[i])-2*w*z*v[i])
    p[i]+=h*v[i]
  }
  return (f,dt)=>{
    const x=.8*clamp(f.turn.thorax)-.2*clamp(f.roll)
    const y=-12*f.turn.lift-2*f.turn.lookUp-1.5*f.breath+3.4*f.dip
    if(last===undefined||f.time<last||f.time-last>.25||dt<=0){
      px=x;py=y;p.fill(x);p[2]=y;v.fill(0)
    }
    const duration=Math.max(0,Math.min(.1,dt)),n=Math.ceil(duration*240)
    for(let k=1;k<=n;k++){
      const h=duration/n,u=px+(x-px)*k/n
      // The upper fabric catches up first. The curved lower seam follows
      // both the fabric and the rib cage. The cord hangs from the upper panel.
      link(0,u,21,.4,h)
      link(1,.23*u+.77*p[0],15.6,.4,h)
      link(2,py+(y-py)*k/n,18,.53,h)
      link(3,.76*u+.24*p[0],12.5,.39,h)
    }
    px=x;py=y;last=f.time
    return {upper:7*Math.tanh(15*(p[0]-x)/7),lower:8*Math.tanh(11*(p[1]-x)/8),
      rise:3.7*Math.tanh((p[2]-y)*.13),swing:2.6*Math.tanh(2*(p[3]-.76*x-.24*p[0]))}
  }
}

// Rest registration in 980-high stage units. Deform the material points
// before turning, so a shoulder or a stitched seam stays on its surface.
// The head moved up 2.84 units. The lower shoulder needs a further lift,
// with a gentler slope at the neck and no compression of the lamp or face.
function upperRest(x,y){
  const a=Math.abs(x),s=Math.sign(x)
  const top=1-fade((y-231)/62),arm=fade((a-50)/24)
  const chest=fade((y-227)/47)*(1-fade((y-294)/59))
  const waist=fade((y-310)/25)*(1-fade((y-341)/38))
  const width=1-.145*chest*(1-arm)-.101*waist*(1-arm)
  const shoulder=(5.2*top*fade((a-24)/38)+4.6*arm*(1-top))*(1-fade((y-290)/50))
  return [x*width+s*shoulder+.67,
    y-2.84-6.25*top*fade((a-10)/31)-1.35*chest]
}

// D9's calves and thighs taper about each leg axis, with the knees
// slightly to the right of E's. Keep the boots and foot anchors fixed.
function lowerRest(x,y){
  const thigh=fade((y-423)/84),knee=fade((y-530)/94)
  const calf=fade((y-652)/66),ankle=fade((y-777)/65)
  const s=clamp(x/12)
  const axis=(40-9*knee+12*calf)*s-4
  const narrow=.026-.007*knee+.018*calf
  const dx=thigh*(1-ankle)*(1.58-(1-knee)*1.36*s-(x-axis)*narrow)
  const belt=fade((y-353)/44)*(1-fade((y-413)/53))
  const hem=fade((y-423)/70)*(1-fade((y-491)/89))
  return [x+dx+.67*(1-thigh)-x*(.032*belt+.04*hem),
    y+5.7*belt-12.5*hem-2.84*(1-ankle)]
}
export function clothE(id,f,v,c,motion){
  const P=shape(id,f).project
  const {body,flow6:{lag},project:D}=v
  const hips=clamp(f.turn.pelvis),time=f.time
  // A single surface spans the waistband and the whole upper leg. This
  // keeps the stitched belt, leg straps and seams in register.
  function lower(x,y){
    const p=P('legL',...lowerRest(x,y))
    const edge=Math.min(1,(x/84)**2)
    const depth=1-fade((y-c.waist)/145)
    p[0]+=depth*hips*(9.5-7*edge)
    p[1]+=depth*hips*x*.016
    return p
  }
  // Project the front cloth around the rib cage, independently of the
  // shoulder silhouette. D's unadorned body already supplies the curved
  // depth term. Its 'chest' layer would add a second dose of fabric lag.
  function rib(x,y){
    const waist=fade((y-c.waist+66)/61)
    if(waist===1)return lower(x,y)
    const [X,Y]=upperRest(x,y)
    const p=D('body',X,Y)
    if(y<232){
      const neck=D('neck',X,Y)
      const amt=1-fade((y-197)/35)
      p[0]+=(neck[0]-p[0])*amt
      p[1]+=(neck[1]-p[1])*amt
    }
    // Keep the weave, piping, cord and whistle on the same moving surface.
    const free=fade((y-235)/38)*(1-fade((y-288)/32))*(1-fade((Math.abs(x)-24)/49))
    if(free){
      const flank=clamp(x/32),phase=fade((y-249)/41)
      const lag=motion.upper+phase*(motion.lower-motion.upper)
      const tilt=.2*(motion.upper-motion.lower)-.15*lag
      p[0]+=free*lag*(1-.13*flank*body)
      p[1]+=free*(motion.rise+flank*tilt-.023*lag*lag)
    }
    return waist?blend(p,lower(x,y),waist):p
  }
  // Carry each deltoid as its own rounded section. Use the displacement
  // of the D9 shoulder joint, not the width left between the shirt and
  // the shoulder tip. Skin hidden in the front pose can now come into view.
  const caps={}
  function shoulder(side,s,x,y){
    const [X,Y]=upperRest(x,y)
    const u=fade((y-228)/56)
    const joint=caps[side]??=D('shoulder'+side,s*67,228)
    const h=Math.max(280,Y),elbow=D('forearm'+side,s*78,h)
    const dx=(1-u)*(joint[0]-s*67)+u*(elbow[0]-s*78)
    const dy=(1-u)*(joint[1]-228)+u*(elbow[1]-h)
    const across=s*body,axis=s*(67+11*u)
    const width=.042*across+.06*body*body
    const round=(1-u)*fade((s*x-36)/24)
    return [X+dx-width*(X-axis),Y+dy+round*.85*across]
  }
  // The bare forearm has no sleeve to hide a bend in its middle. Interpolate
  // the motion of the elbow and wrist along the bone, retaining E's taper.
  const bones={}
  function arm(name,x,y){
    const u=fade((y-c.shoulder-81)/61)
    const side=name.at(-1),s=side==='L'?-1:1
    if(!u)return shoulder(side,s,x,y)
    const h=y-2.84-3*fade((y-363)/112)
    if(!bones[side]){
      const offset=(x,y)=>{
        const p=D('forearm'+side,s*x,y)
        return [p[0]-s*x,p[1]-y]
      }
      bones[side]=[offset(80,349),offset(118,466)]
    }
    const [joint,cuff]=bones[side]
    const reach=Math.max(0,Math.min(1,(h-349)/117))
    const [dx,dy]=blend(joint,cuff,reach)
    const axis=s*(80+38*reach)
    const width=.075*s*body+.042*body*body
    const p=[x+.67+dx-(x-axis)*width,h+dy]
    const elbow=c.shoulder+107
    const down=fade((y-elbow)/(c.hand-elbow))
    const drive=(1-down)*lag[10]+down*lag[11]
    const swing=down*(2.7*drive+.53*Math.sin(2.6*time+s-1.6*down))
    const wrist=fade((y-447)/41)
    p[0]+=swing+wrist*(h-468)*(.036*body+.042*clamp(f.turn.elbow-body))
    p[1]+=down*(1.7*s*drive-.025*swing*swing)
    return u===1?p:blend(shoulder(side,s,x,y),p,u)
  }
  // Keep the whistle rigid about the end of its cord.
  const [cx,cy]=c.whistle,pivot=rib(cx,cy)
  const travel=rib(cx,cy+c.length)[0]-pivot[0]+motion.swing+.23*Math.sin(3.4*time)
  const sine=.21*Math.tanh(travel/(.21*c.length))
  const cosine=Math.sqrt(1-sine*sine)
  function tie(x,y){
    return [pivot[0]+cosine*(x-cx)+sine*(y-cy),pivot[1]+cosine*(y-cy)-sine*(x-cx)]
  }
  return (name,x,y)=>{
    if(name==='body')return rib(x,y)
    if(name.startsWith('arm'))return arm(name,x,y)
    if(name==='skirt'||name.startsWith('leg'))return lower(x,y)
    if(name==='tie')return tie(x,y)
    return P(name,x,y)
  }
}

// Root positions come from the ear and crown cuts, before D9 registration.
export function crownE(name,x,y,p,shell){
  if(name==='earL')return blend(shell(),p,fade((91-y)/65))
  if(name==='earR')return blend(shell(),p,fade((x-43)/55))
  if(name==='accessory'){
    // The lamp sits against the crown. The former glasses depth made the
    // brim lift twice as far as the adjacent locks when looking upward.
    const [u,w]=shell()
    p[0]+=.1*(u-p[0])
    p[1]+=(.48-.16*fade((y-100)/37))*(w-p[1])
  }
  return p
}
