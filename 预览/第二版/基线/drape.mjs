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
  const list=p.meshIds.map((id,i)=>({
    id,i,backup:new Float32Array(2*p.meshes[i].vertices),
    earR:/EarsR/.test(id),earL:/EarsL/.test(id),back:/BackHair/.test(id),
    side:/FrontHair[LR]/.test(id),bang:/FrontHair$/.test(id),
    arm:/Handwear/.test(id),hem:/Bottomwear/.test(id),strap:/Objects[LR]/.test(id),
    string:/Objects$/.test(id),eye:/Eyelash|Eyewhite|Irides/.test(id),
    lash:/Eyelash/.test(id),lip:/Mouth/.test(id),face:/MeshFace$/.test(id)
  }))
  const marks={}
  function apply(f) {
    const t=f.time, rise=f.breath*2.5-2*f.dip
    const sway=cap(f.sway), yaw=cap(f.yaw)
    const upper=cap(f.chest)*18.1 + 4.9*sway+f.breath*1.05
    const lower=-6.2*f.chest-5.2*sway
    const incline=cap(.119*f.roll+.03*yaw,.132)
    const delayed=cap(f.hair-.84*f.chest-.29*f.roll,1.3)
    const cloth=cap(f.hem-f.chest)
    const cuff=cap(f.sleeve-f.chest)
    const fore=cap(f.forelock-.6*yaw-.68*f.roll)
    const turns=.44*Math.sin(1.92*t+.31)+.25*Math.sin(3.11*t-.61)
    const breeze=cap(.24+.64*f.lag+.16*turns)
    for (const m of list) {
      const v=p.meshVertices(m.i)
      m.backup.set(v)
      let ix=0, iy=0, n=0
      for(let j=0;j<v.length;j+=2) {
        const x=(v[j]-p.width*.5)/unit, y=v[j+1]/unit
        const side=x<0?-1:1, outer=Math.abs(x), q=side*.89
        const head=1-sm((y-177)/117)
        const bust=1-sm((y-226)/(waist-212))
        const pelvis=(1-bust)*(1-sm((y-waist)/354))
        const turn=incline*head
        const u=1-Math.cos(turn), sn=Math.sin(turn)
        const face=sm((80-outer)/42)*sm((y-98)/41)*(1-sm((y-181)/36))
        const reach=head*(8.1*yaw+4.6*sway)
        let dx=(204-y)*sn - x*u + upper*bust + lower*pelvis + reach
        let dy=x*sn+(204-y)*u - head*(f.pitch*6.3-6.1*f.dip) - rise*bust
        // Shoulder girdle, hips and knees distribute weight in opposition.
        dx+=x*(.008*f.breath*bust*(1-head)-.019*yaw*yaw*head)
        dy+=x*(.044*f.chest+.033*sway)*bust*(1-head)-x*.028*f.chest*pelvis
        dx+=face*4.3*yaw
        dy-=face*2.3*f.pitch
        if(m.face){
          const browY=outfit==='D'?147:155
          const brow=sm((14-Math.abs(y-browY))/9)*sm((21-Math.abs(outer-20))/11)
          dy-=brow*(1.8*f.wide+1.05*f.hover-.65*f.pet+.43*side*yaw)
        }
        if(m.eye){
          dx+=.75*yaw
          dy+=.35*f.dip
          if(m.lash) dy-=.44*f.smile
        }
        if(m.lip)dy+=.7*f.mouth
        if(m.earR){
          const along=sm(((outfit==='D'?89:96)-y)/76)
          const arc=.18*f.ears+.11*f.earTip+.072*f.pet
          dx+=along*(arc*64+2.8*turns)
          dy-=along*(arc*29-4.7*f.pet)
        }
        if(m.earL){
          const along=sm((x-30)/62)
          dy+=along*(16.1*f.softEar-3.8*f.hover+4.8*f.dip-2*turns)
          dx-=along*(3.1*f.softEar*f.softEar+1.9*f.dip)
        }
        if(m.bang){
          const a=sm((y-130)/33)
          dx+=a*(1.63*fore+.38*turns)
          dy+=a*(.84*f.dip-.38*f.breath)
        }
        if(m.side){
          const tail=sm((y-179)/155)
          const braid=side<0 && (outfit==='C'||outfit==='D')
          dx+=tail*((braid?5.4*cap(f.braid-f.chest):4.6*delayed)+1.12*Math.sin(t*2.31+q))
          dy+=tail*(.93*turns+.68*f.dip)
        }
        if(m.back) {
          const loose=sm((outer-80)/91), length=sm((y-157)/400)
          const wave=Math.sin(2.16*t-4.9*length+q)+.38*Math.sin(3.51*t-6.1*length+q)
          // Free ends receive more angular inertia than the seams at the shoulder.
          const a=length*(.17+.83*loose)*hair
          dx+=a*(16*cap(f.lag)+6*delayed+8*cap(f.tips)+5.9*wave+5.1*turns+3.5*side)
          dy+=a*(-3.9*Math.abs(delayed)-3.5*side*breeze+2.3*Math.sin(2.16*t-3*length+q))
        }
        if(m.arm){
          const along=sm((y-258)/293), seam=sm((outer-62)/55)
          const wrist=sm((y-415)/134)
          const lift=sm((y-284)/198)
          const arc=cap(f.sleeve)*.62+cap(f.scarf)*.38
          dx+=along*seam*sleeve*(7*cuff+side*(2.15*f.breath+3.15*f.dip)+1.4*Math.sin(1.98*t+q))
          dx+=wrist*seam*(8.4*arc+3.2*side*Math.abs(cuff)-1.6*f.dip)
          dy+=lift*(2.05*f.dip-1.95*f.breath+1.46*side*cuff)+wrist*(3.25*side*arc-2.56*Math.abs(cuff))
        }
        if(m.hem){
          const a=sm((y-waist)/(bottom-waist))
          const flare=sm((outer-32)/78)
          if(outfit==='C'){
            dx+=a*(5.6*cloth+flare*(12.6*cloth+4.1*turns+side*(2.4+f.breath)))
            dy+=a*(flare*(-4.2*Math.abs(cloth)+side*4.9*cloth+2.2*Math.sin(t*3.2+q))-.77*rise)
          }else{
            dx+=a*(1.38*cloth+.48*turns)
            dy+=a*(.48*f.breath+side*.84*cloth)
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
          dy+=a*(-1.45*Math.abs(cloth)+.64*f.breath)
        }
        v[j]+=dx*unit;v[j+1]+=dy*unit
        if(m.earR?y<34:m.back?outer>140&&y>365:m.strap?y>scarfEnd-36:m.hem?y>bottom-24:m.arm?y>495:m.lip||m.eye||y>903){
          ix+=dx;iy+=dy;n++
        }
      }
      if(n)marks[m.id.slice(7)]=[ix/n,iy/n]
    }
    return marks
  }
  function restore(){ for(const m of list) p.meshVertices(m.i).set(m.backup) }
  return {apply,restore}
}
