import {fade} from './shape4.mjs'
// Offset the scapular plane, shoulder peak and elbow on a shorter arc than
// the centre of the chest. Allow the closer upper arm to turn into view.
export function contour5(name,x,y,f,view,base){
  const a=view.body,sa=Math.abs(a),side=name.endsWith('R')?1:-1
  const far=Math.max(0,side*a),near=Math.max(0,-side*a)
  const [u,v]=base
  if(name==='neck'){
    const attach=fade((y-180)/42)
    return [u-a*(1-attach)*(x*.085*a+1.7),v+1.6*sa*attach]
  }
  if(/^(shoulder|forearm|wrist|hand|sleeve)/.test(name)){
    const arm=fade((Math.abs(x)-17)/37)
    const retract=1-fade((y-246)/218)
    const deltoid=fade((Math.abs(x)-25)/40)*(1-fade((y-230)/75))
    const group=(1-fade((y-268)/120))
    const root=1-fade((Math.abs(x)-8)/30)
    const roll=sa*sa*arm*retract
    const px=u-side*roll*(4.5*far+1.85*near)-side*arm*group*(3.6*far+2.5*near)+
      root*a*.6+near*group*3.1*a
    const py=v+arm*group*(near*1.7-1.7*far)-deltoid*(3.3*near+1.15*far)+
      roll*(1.9*near-.8*far)+arm*a*1.15*fade((y-300)/86)*retract
    return [px,py]
  }
  return base
}
export function formBody({rig}){
  const sides=['L','R'],part=rig.draw
  const S=s=>s==='L'?-1:1
  return (view,pose)=>{
    const a=view.body,yaw=view.yaw
    const far=s=>Math.max(0,S(s)*a)
    const near=s=>Math.max(0,-S(s)*a)
    const drawArm=(s,opacity)=>{
      for(const n of ['forearm','wrist','hand','sleeveFront'])
        part(n+s,opacity,(n==='sleeveFront'?.095:.081)*far(s))
    }
    const tuck=fade((a-.29)/.54)
    part('lockTipR',tuck,.055)
    for(const s of sides){
      part('shoulder'+s,1,.09*far(s))
      part('cap'+s,.23+.72*near(s),0,'shoulder'+s)
      drawArm(s,1)
    }
    part('neck')
    // Under-chin cast shadow, clipped to the neck. The light follows the
    // jaw even if vertical gaze and body lift are moving in opposite ways.
    part('skin',.22+.082*Math.abs(yaw),[.69,.42,.49],'neck',[-2.3*yaw,5.1-1.3*pose.turn.lookUp])
    part('waist');part('chest')
    part('swim')
    part('pendant');part('knot');part('shorts')
    for(const s of sides)drawArm(s,1-fade((far(s)-.13)/.49))
    part('tie')
    // Shadow of near loose strand or braid, clipped to its upper arm.
    for(const s of sides)part(s==='L'?'hairFrontL':'lockTipR',near(s)*.24,[.70,.49,.61],'shoulder'+s,[2.3*a,3.6])
  }
}
