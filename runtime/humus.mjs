import {layeredPlayer} from './layered-player.mjs'
import {makePose,expressionPose} from './humus-pose.mjs'

export function puppet(canvas,model='HumusA1'){
 return layeredPlayer(canvas,model,{makePose,expressionPose,joy:'laugh'})
}
