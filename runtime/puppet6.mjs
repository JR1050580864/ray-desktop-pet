import {makeFlow,backFlow} from './flow6.mjs'
import {puppet as layered} from './puppet4.mjs'
import {paintHead} from './face5.mjs'
import {makeFringe,face6} from './face6.mjs'
import {portrait,surfaces6,landmarks6} from './profile6.mjs'
import {drawYoke,shoulderSurfaces,shoulderProjection,contour6,formBody6} from './collar6.mjs'

export function puppet(canvas,id){
  if(id!=='D')return layered(canvas,id)
  const forelock=makeFringe(),motion=makeFlow()
  const sets=['gaze5/parts.json','flow6/parts.json',surfaces6,shoulderSurfaces]
  function shape(id,f,dt){
    const view=face6(id,f,contour6,forelock(f,dt))
    const base=view.project,P=(name,x,y)=>shoulderProjection(name,x,y,base)
    view.flow6=motion(f,dt)
    view.project=(name,x,y)=>view.flow6.project(name,x,y,P)
    return view
  }
  function attach(ctx){
    const prepare=portrait(ctx,drawYoke)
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
    return {prepare(v,f){pose=f;view=v;prepare(v)},back:(name,a,c)=>part(name,a,c),
      head:paintHead(wrapped),body:formBody6(wrapped)}
  }
  return layered(canvas,id,{version:6,sets,shape,attach,landmarks:landmarks6})
}
