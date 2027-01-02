import {layeredPlayer} from './layered-player.mjs'
import {makePose,expressionPose} from './lutuo-pose.mjs'

export function puppet(canvas,model='LutuoA1'){
 return layeredPlayer(canvas,model,{makePose,expressionPose,joy:'soft'})
}
