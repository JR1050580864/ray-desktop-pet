import {surface} from './surface.mjs'
const sm = v => {v=Math.min(1,Math.max(v,0)); return v*v*(3-2*v)}
const cap=(x,l=1)=>Math.max(-l,Math.min(l,x))
const profile={
  // waist, hem, sleeve freedom, hair weight, loose tie, scarf end
  A:[409,490,.78,1,2,749],
  B:[402,535,.72,.87,2,612],
  C:[386,623,1,.91,15,680],
  D:[413,514,1.05,1.06,8,560]
}
export function drape(p,outfit) {
  const unit=p.height/980, [waist,bottom,sleeve,hair,tie,scarfEnd]=profile[outfit]
  p.update(0)
  const list=p.meshIds.map((id,i)=>({
    id,i,sample:surface(p,i),
    earR:/EarsR/.test(id),earL:/EarsL/.test(id),back:/BackHair/.test(id),
    side:/FrontHair[LR]/.test(id),bang:/FrontHair$/.test(id),
    arm:/Handwear/.test(id),hem:/Bottomwear/.test(id),strap:/Objects[LR]/.test(id),
    string:/Objects$/.test(id),eye:/Eyelash|Eyewhite|Irides/.test(id),
    lash:/Eyelash/.test(id),lip:/Mouth/.test(id),face:/MeshFace$/.test(id)
  }))
  const marks={}
  const eyeY=outfit==='D'?156:166
  function apply(f) {
    const t=f.time, b=f.breath, sway=cap(f.sway)
    const {neck,thorax,pelvis,lookUp,lift,support,leeward,flyaway,pleat,elbow}=f.turn
    const yaw=cap(neck), nod=cap(lookUp), body=cap(thorax), hips=cap(pelvis)
    const incline=cap(.023*yaw+.078*(f.roll-.45*f.yaw)+.031*sway,.118)
    const cos=Math.cos(incline), sin=Math.sin(incline)
    const turns=.44*Math.sin(1.92*t+.31)+.25*Math.sin(3.11*t-.61)
    const cuff=cap(elbow-body), cloth=cap(pleat-hips)
    const ahead=cap(leeward-neck), trail=cap(flyaway-leeward)
    const fore=cap(f.forelock-.6*f.yaw-.68*f.roll)
    const neckX=16.2*body+2.9*yaw+2*sway
    const sternumX=15.1*body+1.4*sway
    const beltX=8.55*hips+1.22*body
    const nodDrop=2.45*nod*nod+f.dip*5.7
    const neckY=-13.5*lift-3.3*nod+nodDrop-1.2*b
    const chestY=-15.9*lift+3.4*f.dip-1.38*b
    const beltY=-13.15*support+1.9*f.dip-.48*b
    for (const m of list) {
      const v=m.sample()
      let ix=0, iy=0, n=0
      for(let j=0;j<v.length;j+=2) {
        const x=(v[j]-p.width*.5)/unit, y=v[j+1]/unit
        const side=x<0?-1:1, outer=Math.abs(x), q=side*.89
        // Continuous support from the ankles via the knee, belt and ribs.
        // Root travel comes from the spine. Surface depth adds parallax to
        // the painted details without pulling the whole silhouette sideways.
        const head=1-sm((y-eyeY-13)/95)
        const chest=1-sm((y-272)/(waist-255))
        const leg=sm((y-waist-35)/(867-waist-35))
        const foot=1-leg
        const u=sm((y-295)/(waist+32-295))
        const rib=sternumX+(neckX-sternumX)*head
        const rise=chestY+(neckY-chestY)*head
        let dx=(beltX+(rib-beltX)*chest)*foot
        let dy=(beltY+(rise-beltY)*chest)*foot
        // The face and jaw travel farther than the crown. Taper the far
        // cheek and eye together without detaching the hairline or glasses.
        if(head>0){
          const line=sm((y-eyeY+55)/55)
          const volume=1/(1+(x/61)**2)
          const depth=(.6+20.4*line)*volume
          const bias=y-eyeY
          const rx=x*(1-.042*yaw*yaw)+yaw*(depth-1.9*(1-line))
          const ry=bias*(1-.032*nod*nod)-nod*(1.2+7.9*line)*(.38+.62*volume)
          dx+=head*(rx*cos-ry*sin-x)
          dy+=head*(ry*cos+rx*sin-bias+.012*x*yaw*nod)
        }
        const torso=(1-head)*foot
        const depth=1/(1+(x/(63+10*u))**2)
        const front=(1-sm((y-waist+5)/120))
        const projection=(11.9*body*(1-u)+5.8*hips*u)*front
        const oval=(.067*body*body*(1-u)+.024*hips*hips*u)*front
        dx+=torso*(projection*depth-x*oval+.006*x*b*chest)
        dy+=torso*(x*(.033*body+.015*sway)*(1-u)-x*.012*sway*f.pet*u
          -depth*lift*(2.5*chest+1.3*front))
        if(m.face){
          const brow=sm((14-Math.abs(y-eyeY+11))/9)*sm((21-Math.abs(outer-20))/11)
          dy-=brow*(1.8*f.wide+1.05*f.hover-.65*f.pet+.45*side*yaw+.88*(f.attention||0))
        }
        if(m.eye){
          dy+=.35*f.dip
          if(m.lash)dy-=.44*f.smile
        }
        if(m.lip)dy+=.7*f.mouth
        if(m.earR){
          const along=sm(((outfit==='D'?89:96)-y)/76)
          const arc=.18*f.ears+.10*f.earTip+.086*ahead+.065*f.pet
          dx+=along*(arc*65+2.8*turns-4.8*yaw)
          dy+=along*(-arc*23+4.7*f.pet+3.2*nod)
        }
        if(m.earL){
          const along=sm((x-30)/62)
          dy+=along*(15.2*f.softEar+4.8*ahead-3.8*f.hover+4.8*f.dip-2*turns+2*nod)
          dx-=along*(3.1*f.softEar*f.softEar+1.9*f.dip+3.2*yaw)
        }
        if(m.bang){
          const a=sm((y-130)/33)
          dx+=a*(1.44*fore+1.08*ahead+.41*turns)
          dy+=a*(.84*f.dip-.38*b+.48*nod)
        }
        if(m.side){
          const tail=sm((y-178)/161)
          const braid=side<0 && (outfit==='C'||outfit==='D')
          dx+=tail*((braid?6.2*cap(f.braid-f.chest):5.1*ahead)+1.16*Math.sin(t*2.31+q)-3.65*body)
          dy+=tail*(.95*turns+.68*f.dip+2.15*nod-1.9*side*ahead)
        }
        // Hair tucked immediately behind a cuff moves with that cuff. Only
        // the outside strands and the ends below the hand are free to drift.
        const overlap=m.back?sm((y-306)/157)*sm((outer-43)/55)*sm((208-outer)/63)*(1-sm((y-548)/62)):0
        if(m.back) {
          const loose=sm((outer-67)/93), length=sm((y-146)/386)
          const wave=Math.sin(2.16*t-4.9*length+q)+.38*Math.sin(3.51*t-6.1*length+q)
          const a=length*(.32+.68*loose)*hair*(1-overlap)
          // The roots stay with the head. Free strands drift behind the
          // shoulder on the turn and continue briefly after it stops.
          dx+=a*18*Math.tanh((21*ahead+14*trail-11*body+5.8*wave+3.8*turns+3*side)/18)
          dy+=a*(5.8*nod-4.5*Math.abs(ahead)-4.4*side*trail+2.3*Math.sin(2.16*t-3*length+q))
        }
        if(m.arm || overlap>0){
          const along=sm((y-251)/286), seam=sm((outer-55)/55)
          const wrist=sm((y-408)/139)
          const arm=along*seam*sleeve
          const reach=sm((y-263)/207)
          const attached=m.arm?1:overlap
          dx+=attached*(arm*(10*cuff+side*(1.88*b+2.34*f.dip-3.3*body*body)+1.5*Math.sin(1.98*t+q))
            +reach*seam*(6.3*body+3.6*elbow)+wrist*seam*(4.1*elbow+2.5*side*Math.abs(cuff)-1.6*f.dip))
          dy+=attached*(along*(2.05*f.dip-1.8*b+side*(3.21*cuff+6.1*body)+3.2*lift)
            +wrist*(4.8*side*elbow-3.35*Math.abs(cuff)-3.85*body*body))
        }
        if(m.hem){
          const a=sm((y-waist)/(bottom-waist))
          const flare=sm((outer-32)/78)
          if(outfit==='C'){
            dx+=a*(7.5*cloth+flare*(11.6*cloth+3.6*turns+side*(2.2+b)))
            dy+=a*(flare*(-4.2*Math.abs(cloth)+side*(4.9*cloth+3.4*body)+2.2*Math.sin(t*3.2+q))-1.3*b)
          }else{
            dx+=a*(1.34*cloth+.44*turns)
            dy+=a*(.5*b+side*(.84*cloth+1.4*body))
          }
        }
        if(m.strap){
          const a=sm((y-540)/(scarfEnd-540)), A=outfit==='A'
          const throwX=cap(f.scarf-f.chest)
          dx+=a*((A?21:8)*throwX+(A?5.9:1.89)*Math.sin(t*2.32+q)+side*2.2)
          dy+=a*((A?-4:-1.7)*throwX*throwX+side*1.35*turns)
        }
        if(m.string){
          const a=sm((y-(outfit==='D'?424:478))/(outfit==='C'?184:outfit==='D'?100:39))
          dx+=a*tie*(cap(f.ribbon-f.chest)+.21*Math.sin(t*2.8+q))
          dy+=a*(-1.45*Math.abs(cloth)+.64*b)
        }
        v[j]+=dx*unit;v[j+1]+=dy*unit
        if(m.earR?y<34:m.back?outer>140&&y>365:m.strap?y>scarfEnd-36:m.hem?y>bottom-24:m.arm?y>495:m.lip||m.eye||y>903){
          ix+=dx;iy+=dy;n++
        }
      }
      p.meshes[m.i].relax?.()
      if(n)marks[m.id.slice(7)]=[ix/n,iy/n]
    }
    return marks
  }
  function restore(){for(const m of p.meshes)m.surface=null}
  return {apply,restore}
}
