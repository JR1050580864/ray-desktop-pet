import {makeShape7} from './puppet7.mjs'
import {puppet as layered} from './puppet4.mjs?portrait=8'
import {drawShoulders,scapula,body7} from './torso7.mjs'
import {shoulderSurfaces} from './collar6.mjs'
import {portrait,surfaces6,panel} from './profile6.mjs?portrait=8'
import {backFlow} from './flow6.mjs'
import {fade} from './shape4.mjs'
import {place} from './keys8.mjs?revision=2'
import {complexion,features,glasses,locks} from './paint8.mjs?revision=2'

export function makeShape8(){
  const solve=makeShape7()
  return (id,f,dt)=>place(solve(id,f,dt),f)
}
const bounds=[-50,108,100,102],detail=[-50,121,100,84]
const frameBox=[-52,93,94,36],strands=[-56,102,112,86]
const mask={width:750,height:1470,layers:[panel('skin',bounds,12),panel('features',detail,10),panel('ink8',strands,10),panel('accessory',frameBox,3)]}
const sides=['L','R']
export function puppet(canvas,id){
  if(id!=='D')return layered(canvas,id)
  const trim={...shoulderSurfaces,layers:shoulderSurfaces.layers.filter(m=>!/^(round|backPeak)/.test(m.id))}
  const sets=['gaze5/parts.json','flow6/parts.json',surfaces6,trim,scapula,mask]
  function attach(ctx){
    const raw=ctx.rig.draw
    let pose,view
    const render=portrait(ctx,drawShoulders,{setup(paint){
      const skin=paint('skin',bounds,3),eyes=paint('features',detail,4)
      paint('accessory',frameBox,4)(glasses)
      const hair=paint('ink8',strands,3)
      return (v,f)=>{
        hair(c=>locks(c,v.face8,f,v.flow))
        skin(c=>complexion(c,v.face8,f))
        eyes(c=>features(c,v.face8,f))
      }
    }})
    const part=(id,...args)=>backFlow(raw,view,pose,id,...args)
    const body=body7({...ctx,rig:{...ctx.rig,draw:part}})
    function head(target,v,f){
      const a=v.yaw,t=v.face8
      raw('hairShell');raw('skin')
      const shadow=[.98,.62,.69],off=[.96*a,1.63+1.02*t.down]
      for(const n of ['templeL','templeR','featherL','featherR','wispL','wispR','curlL','curlR','fringe','ink8'])
        raw(n,.125+.073*a*a,shadow,'skin',off)
      raw('features',1,0,'skin')
      for(const s of sides){
        const far=Math.max(0,(s==='L'?-1:1)*a),shade=.068*far
        raw('thread'+s,1,shade)
        raw('temple'+s,1,shade)
        raw('feather'+s,1,shade)
        raw('hairFront'+s,1,shade)
        if(s==='R')raw('lockTipR',1-fade((v.body-.29)/.54),shade)
        raw('wisp'+s,1,shade)
      }
      raw('curlL');raw('curlR');raw('fringe');raw('ink8');raw('accessory')
      const screen=([x,y])=>[x+250,y]
      return {eyes:t.eyes.map(screen),pupils:t.pupils.map(screen),mouth:screen(t.frame(t.mx,t.my)),roll:t.roll}
    }
    return {prepare(v,f){pose=f;view=v;render(v,f)},body,head,back:(n,a,c)=>part(n,a,c)}
  }
  return layered(canvas,id,{version:8,vectorFace:true,sets,shape:makeShape8(),attach,
    landmarks:({face8:t})=>({nose:t.nose,chin:t.chin})})
}

