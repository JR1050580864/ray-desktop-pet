import {contour5,formBody} from './collar5.mjs'
import {puppet as layered} from './puppet4.mjs'
import {face5,paintHead} from './face5.mjs'
const fifth={
  version:5,sets:['gaze5/parts.json'],
  shape:(id,f)=>face5(id,f,contour5),
  attach(ctx){return {head:paintHead(ctx),body:formBody(ctx)}}
}
export function puppet(canvas,id){
  return layered(canvas,id,id==='D'?fifth:undefined)
}
