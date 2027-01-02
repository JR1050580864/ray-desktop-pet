import {layeredPlayer} from './layered-player.mjs'
import {makePose,expressionPose} from './zhisong-pose.mjs'

export function puppet(canvas,model='ZhisongA1'){
 const joy={ZhisongA1:'shy_smile',ZhisongA2:'relief',ZhisongB1:'blushing_laugh'}[model]
 if(!joy)throw Error('未登记的止颂姿势 '+model)
 return layeredPlayer(canvas,model,{makePose,expressionPose,hiddenEye:0,joy})
}
