import {layeredPlayer} from './layered-player.mjs'
import {makePose,expressionPose} from './portrait-pose.mjs'

export function puppet(canvas,model='YaoA1'){
 // Both crossed legs share the same light in the jumping pose.
 const directional=model==='YaoA2'?/^(arm|hand|rear)/:undefined
 return layeredPlayer(canvas,model,{makePose,expressionPose,joy:'greet',directional})
}
