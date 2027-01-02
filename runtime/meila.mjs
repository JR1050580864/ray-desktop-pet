import {layeredPlayer} from './layered-player.mjs'
import {makePose,expressionPose} from './portrait-pose.mjs'

export function puppet(canvas,model='MeilaA1'){
 return layeredPlayer(canvas,model,{makePose,expressionPose,joy:model==='MeilaA2'?'relief':'smile',
   foreground:model==='MeilaB1'?['sleeveL','mask','handL']:[]})
}
