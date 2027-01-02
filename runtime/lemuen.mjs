import {layeredPlayer} from './layered-player.mjs'
import {makePose,expressionPose} from './lemuen-pose.mjs'

export function puppet(canvas,model='LemuenA'){
 return layeredPlayer(canvas,model,{makePose,expressionPose,joy:'joy',hiddenEye:model==='LemuenC'?0:-1})
}
