import {layeredPlayer} from './layered-player.mjs'
import {makePose,expressionPose} from './dagda-pose.mjs'

export function puppet(canvas,model='DagdaA1'){
 return layeredPlayer(canvas,model,{makePose,expressionPose,joy:model==='DagdaA1'?'relieved':'relief'})
}
