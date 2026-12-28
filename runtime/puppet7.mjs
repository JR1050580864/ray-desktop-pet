import {makeFlow,backFlow} from './flow6.mjs'
import {puppet as layered} from './puppet4.mjs'
import {paintHead} from './face5.mjs'
import {makeFringe} from './face6.mjs'
import {portrait,surfaces6} from './profile6.mjs'
import {shoulderSurfaces,contour6} from './collar6.mjs'
import {art7,sculpt,expression7,landmarks7} from './portrait7.mjs'
import {drawShoulders,scapula,upperBody,body7,thoraxDynamics} from './torso7.mjs'

export function makeShape7(){
  const forelock=makeFringe(),motion=makeFlow(),physics=thoraxDynamics()
  return (id,f,dt)=>{
    const mode=physics(f,dt)
    const view=sculpt(f,forelock(f,dt),mode,contour6)
    const P=upperBody(view,f,mode,view.project)
    view.mode=mode
    view.flow6=motion(f,dt)
    view.project=(name,x,y)=>view.flow6.project(name,x,y,P)
    return view
  }
}
export function puppet(canvas,id){
  if(id!=='D')return layered(canvas,id)
  const shape=makeShape7()
  const trim={...shoulderSurfaces,layers:shoulderSurfaces.layers.filter(m=>!/^(round|backPeak)/.test(m.id))}
  const sets=['gaze5/parts.json','flow6/parts.json',surfaces6,trim,scapula]
  function attach(ctx){
    const prepare=portrait(ctx,drawShoulders,art7)
    let pose,view
    const raw=ctx.rig.draw
    function part(name,alpha=1,shade=0,mask,offset){
      if(/^(plane|ridge)/.test(name))return
      const s=name.at(-1)
      if(name.startsWith('temple')){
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
    return {prepare(v,f){pose=f;view=v;expression7(v,f);prepare(v)},back:(name,a,c)=>part(name,a,c),
      head:paintHead(wrapped),body:body7(wrapped)}
  }
  return layered(canvas,id,{version:7,sets,shape,attach,landmarks:landmarks7})
}

