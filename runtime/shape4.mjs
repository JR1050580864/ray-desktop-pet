// Distances in a 500 x 980 canvas centred at x=0. L/R always screen sides.
// Five pose drawings expressed as offsets and scales. Projected offsets
// follow the near/far ordering of the Ray.glb turntable; they are controls,
// not claims of measured camera angles for the source illustrations.
const clamp=(x,lim=1)=>Math.max(-lim,Math.min(lim,x))
export const fade=x=>{x=clamp(x);return x<=0?0:x*x*(3-2*x)}
const mix=(a,b,k)=>a+(b-a)*k
const keys={
  //               -30    -15     0     15     30
  cranium:       [ -1.8,  -.7,    0,   .7,  1.8],
  hairline:      [-13.5, -7.8,    0,  7.8, 13.5],
  chin:          [-16.8, -9.1,    0,  9.2,   17],
  nose:          [-26.3,-13.9,    0, 14.0, 26.5],
  lip:           [-21.1,-11.4,    0, 11.4, 21.3],
  eyeL:          [-13.3, -8.9,    0, 11.6, 22.5],
  eyeR:          [-22.5,-11.6,    0,  8.9, 13.3],
  spanL:         [  .67,  .86,    1, 1.03, 1.01],
  spanR:         [ 1.01, 1.03,    1,  .86,  .67],
  templeL:       [ -5.4, -4.4,    0,  7.1, 15.8],
  templeR:       [-15.8, -7.1,    0,  4.4,  5.4],
  bridge:        [-15.6, -8.7,    0,  8.9, 15.9],
  earRoot:       [  5.8,  3.2,    0, -3.2, -5.8],
  bust:          [-24.0,-12.6,    0, 12.6, 24.0],
  ribs:          [  .86, .963,    1, .963,  .86],
  clavicle:      [  .88, .969,    1, .969,  .88],
  abdomen:       [-13.0, -6.9,    0,  6.9, 13.0]
}
export function curve(row,value) {
  const k=(clamp(value)+1)*2,i=Math.min(3,Math.floor(k)),t=k-i
  const a=row[i],b=row[i+1],d=i===0?b-a:(b-row[i-1])*.5,e=i===3?b-a:(row[i+2]-a)*.5
  return a+t*(d+t*(3*(b-a)-2*d-e+t*(2*(a-b)+d+e)))
}
export function shape(id,f){
  const D=id==='D',summer=D||id==='C',t=f.time
  const {neck,thorax,pelvis,lookUp,lift,support,leeward,flyaway,pleat,elbow}=f.turn
  const yaw=clamp(neck), body=clamp(thorax), hips=clamp(pelvis), nod=clamp(lookUp)
  const k={}
  for(const key in keys)k[key]=curve(keys[key],['bust','ribs','clavicle'].includes(key)?body:key==='abdomen'?hips:yaw)
  const b=f.breath,dip=f.dip,sway=clamp(f.sway),wind=clamp(leeward-neck),lag=clamp(flyaway-leeward)
  const tilt=clamp(.018*yaw+.075*(f.roll-.45*f.yaw)+.034*sway,.122)
  const co=Math.cos(tilt),si=Math.sin(tilt),ey=D?156:166
  const skull=9.1*body+1.9*yaw+2*sway,spine=8.6*body+1.5*sway,belt=5.8*hips+1.1*body
  const rise=-12*lift+3.4*dip-1.46*b, beltY=-10*support+1.9*dip-.53*b
  const skullY=rise-3.4*nod+2*nod*nod+3.7*dip
  const wave=.54*Math.sin(2.06*t+.15)+.26*Math.sin(3.3*t-.51)
  const Y=id==='C'?382:id==='B'?400:411
  const pitch=(z,dy)=>dy*(1-.044*nod*nod)-z*nod
  function cranial(x,y,z){
    const v=pitch(z,y-ey)
    return [skull+x*co-v*si,ey+skullY+x*si+v]
  }
  function project(name,x,y){
    const s=name.endsWith('L')?-1:1, side=s<0?'L':'R',edge=Math.abs(x)
    const d=y-ey,far=s*yaw,across=s*body,slack=clamp(elbow-body),flutter=clamp(pleat-hips)
    if(name==='skin'){
      // Chin and cheek slide on different arcs. Keep the outline of the
      // fuller cheek while turning the centreline towards the far eye.
      const jaw=fade((d+1)/43),wide=1/(1+(x/35)**2)
      const shift=mix(5.5*yaw+wide*10*yaw,k.chin,jaw)
      const rx=x*(1-.055*yaw*yaw)+shift
      return cranial(rx,y-.96*yaw*yaw*jaw+.026*x*yaw*nod,5+4*wide-1.8*jaw)
    }
    if(name==='nose'||name==='mouth'){
      const lip=name==='mouth'
      return cranial(x*(1-.132*yaw*yaw)+(lip?k.lip:k.nose),y+(lip?.7*f.mouth:0),lip?8.4:11.3)
    }
    if(/^(brow|eye|lash|iris|lid)/.test(name)){
      const center=s*21, brow=name.startsWith('brow')
      const xx=center+k['eye'+side]+(x-center)*k['span'+side]
      const yy=y-.8*far+.04*(x-center)*yaw*nod+(brow?
        -1.95*f.wide-1.14*f.hover+.86*f.pet-.6*far-.9*(f.attention||0):
        .35*dip-(name.startsWith('lash')?.44*f.smile:0))
      return cranial(xx,yy,8.4-1.6*far)
    }
    if(name==='hairShell'){
      const turn=fade((d+69)/50)
      return cranial(x*(1-.026*yaw*yaw)+k.cranium+turn*yaw*3.9,y,1.2+3*turn)
    }
    if(name==='fringe'||name==='accessory'){
      const bangs=name==='fringe',tip=fade((d+44)/43)
      const loose=bangs?tip*(1.78*clamp(f.forelock-.6*f.yaw-.68*f.roll)+1.8*wind+.6*wave):0
      const hinge=bangs?0:yaw*(3.3-.0031*x*x)
      const xx=x*(1-(bangs?.10:.118)*yaw*yaw)+(bangs?k.hairline+tip*2*yaw:k.bridge+hinge)+loose
      return cranial(xx,y+tip*(.86*dip-.46*b)+.024*x*yaw*nod,8.2+tip*1.6)
    }
    if(name.startsWith('ear')){
      const along=s<0?fade((ey-62-y)/75):fade((x-29)/63)
      const arc=.19*f.ears+.11*f.earTip+.091*wind+.064*f.pet
      const dx=s<0?arc*64+2.9*wave-4.4*yaw:-3.1*f.softEar**2-2*dip-3.8*yaw
      const dy=s<0?-arc*23+4.7*f.pet+3.2*nod:16*f.softEar+5*wind-3.8*f.hover+5.3*dip-2.4*wave+2*nod
      return cranial(x*(1-.071*yaw*yaw)+k.earRoot+along*dx,y+along*dy,-2.3)
    }
    if(/^(temple|hairFront)/.test(name)){
      const along=fade((d+3)/181), root=fade((d+47)/39)
      const knot=summer&&s<0,xx=x+(k['temple'+side]-2*yaw*(1-root))
      const [ax,ay]=cranial(xx,y,5.8+1.9*root)
      const swing=knot?8.3*clamp(f.braid-f.chest):6.1*wind
      return [mix(ax,x+spine+body*(knot?13:10)+swing+1.52*Math.sin(t*2.31+s),along),
              mix(ay,y+rise+.95*wave+1.9*nod-1.8*s*wind,along)]
    }
    if(name.startsWith('hairBack')){
      const u=fade((y-140)/394),outer=fade((edge-53)/107)
      const drift=Math.sin(2.16*t-4.9*u+s)+.38*Math.sin(3.51*t-6.1*u+s)
      const a=u*(.31+.69*outer)
      const wiggle=a*19*Math.tanh((23*wind+14*lag+6.3*drift+3.5*wave)/19)
      const [ax,ay]=cranial(x*(1-.046*yaw*yaw)+k.cranium,y,2)
      const v=fade((y-148)/160)
      return [mix(ax,x*(1-.04*body*body)+spine-(6+7*outer)*body+wiggle,v),
        mix(ay,y+rise+a*(6*nod-4.3*Math.abs(wind)-5.1*s*lag+2.8*drift),v)]
    }
    // Rib cage, belt and feet. Extra depth vanishes at a silhouette. The
    // centre seam travels in front of both sleeve anchors, never with them.
    const u=fade((y-288)/(Y-275)), foot=1-fade((y-Y-36)/(862-Y-36))
    const base=mix(spine,belt,u),up=mix(rise,beltY,u)
    const rib=1-Math.min(1,(x/86)**2)*.73
    const scale=mix(k.ribs,1-.041*hips*hips,u)
    const front=mix(k.bust,k.abdomen,u)*rib
    const line=y+up+(1-u)*(.022*x*body-.71*b-2.5*lift*rib)
    if(/^(shoulder|forearm|wrist|hand|sleeve|arm)/.test(name)){
      const a=fade((y-247)/187),w=fade((y-406)/140)
      const factor=D?1:.61
      const direction=clamp(across), elbowLag=8*slack+1.75*Math.sin(2.32*t+s)+s*(1.7*b+2*dip)
      const joint=s*(D?89:96),tail=fade((y-281)/181)
      const pivot=joint*(1+(k.clavicle-1)*factor)
      const width=1-factor*(.075*direction+.042*body*body)
      const cuff=name.startsWith('sleeve')?fade((y-280)/135):0
      // In a turn the far wrist recedes behind the hip. Keep the elbow at
      // the sleeve bow and pivot below it, without sweeping the shoulders.
      const farArm=Math.max(0,direction),reach=fade((y-333)/170)
      const retreat=D?reach*(5.4*body*body+17.5*farArm*farArm):0
      const flex=name.startsWith('hand')?(y-(s<0?487:466))*(.044*body+.064*slack):0
      const px=-retreat*s+flex+base+mix(x*k.clavicle,pivot+(x-joint)*width,fade((y-218)/69))+
        (D?1:4)*body+a*elbowLag+tail*body*3.8+w*(3*slack+1.9*body)+
        cuff*(4.3*slack+1.9*wave+s*1.3*b)
      const py=y+up-4.3*direction+a*(2.1*dip-1.7*b+2.6*lift-2.7*direction+2.7*s*slack)+
        w*(-3.5*direction-2.8*Math.abs(slack))-retreat*.19+cuff*(2.2*wave+s*2.6*slack)
      return [px,py]
    }
    if(/^(thigh|leg|tail)/.test(name)){
      const tail=name.startsWith('tail')?fade((y-525)/(id==='A'?209:84)):0
      return [x+foot*(belt-x*.033*hips*hips+3*hips)+tail*(id==='A'?19:8)*(clamp(f.scarf-f.chest)+.3*Math.sin(t*2.1+s)),
        y+foot*beltY+tail*2*wave]
    }
    if(/^(shorts|skirt|tie)/.test(name)){
      const yEnd={A:492,B:533,C:618,D:482}[id],a=fade((y-Y)/(yEnd-Y)),flare=fade((edge-22)/91)
      const twist=(1-.045*hips*hips)*x+belt+k.abdomen*(1-a*.61)*(1-.68*Math.min(1,(x/110)**2))
      const string=name==='tie'?fade((y-(D?420:477))/(id==='C'?188:D?102:46)):0
      const cloth=id==='C'?a*(9*flutter+flare*(10.7*flutter+3.7*wave)):a*(1.34*flutter+.43*wave)
      return [twist+cloth+string*(D?9:id==='C'?14:2)*(clamp(f.ribbon-f.chest)+.21*Math.sin(t*2.8+s)),
        y+beltY+a*(id==='C'?flare*(4.7*flutter+3*body+2.2*Math.sin(t*3+s)):.5*b+.013*x*body)+string*.62*b]
    }
    const start=fade((y-190)/81)
    const twist=D?front:front*.76
    const chest=x*scale+base+mix(6*body,twist,start)+x*.005*b*(1-u)
    const pendant=name==='pendant'||name==='knot'
    const drop=pendant?fade((y-(name==='knot'?289:224))/43):0
    return [chest+drop*(2.6*clamp(f.ribbon-f.chest)+.61*wave),
      line+drop*.84*wave]
  }
  return {project,k,yaw,body}
}
