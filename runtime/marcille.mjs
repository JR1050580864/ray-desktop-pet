import {layeredPlayer} from './layered-player.mjs'
import {makePose,expressionPose} from './marcille-pose.mjs'

export function puppet(canvas,model='MarcilleA1'){
 return layeredPlayer(canvas,model,{makePose,expressionPose,joy:'laugh'})
}
