const clamp = (x, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x))
const ease = (x,t,dt,tau) => t + (x-t)*Math.exp(-dt/tau)
const ramp = x => { x=clamp(x,0,1); return x*x*(3-2*x) }

// Angular springs are integrated in seconds. The substeps keep the same
// response at 24 Hz and 120 Hz and when a heavy garment is first loaded.
class Spring {
  constructor(rate,damping){this.k=rate;this.z=damping;this.v=0;this.x=0}
  move(goal,dt) {
    const n = Math.ceil(dt*150), h=dt/n, w=this.k
    for(let i=0;i<n;i++){
      this.v += (w*w*(goal-this.x) - 2*this.z*w*this.v)*h
      this.x += this.v*h
    }
    return this.x
  }
}
const blink = t => t < 0 ? 0 : t<.069 ? ramp(t/.069) : 1-ramp((t-.097)/.126)

export class Behavior {
  constructor(config, random = Math.random) {
    this.config=config
    this.random=random
    this.mode='idle'
    this.t=this.x=this.y=this.dwell=this.stroke=this.grace=this.distance=0
    this.pet=this.hover=this.smile=this.blush=this.rose=this.mouth=0
    this.gazeX=this.gazeY=this.sway=this.press=this.direction=0
    this.lastInside=false
    this.blinkAt=2.32
    this.extraBlink=-4
    this.reaction=-3
    this.earAt=1.67
    this.tick=-3
    this.nextGlance=.65
    this.glanceX=this.glanceY=0
    this.joints=Object.fromEntries(Object.entries({
      head:[11,.92], nod:[10,.86], roll:[14,.77], chest:[8.8,.86],
      hem:[8.9,.59], scarf:[7.4,.54], sleeve:[10.6,.68], ribbon:[12.5,.47],
      forelock:[17.5,.57], hair:[11.8,.71], tips:[10,.54], braid:[9.2,.65],
      tallEar:[18,.52], softEar:[13.8,.53], tip:[15,.55], dip:[12,.65],
      neck:[15.8,.97], thorax:[13.2,.98], pelvis:[11.8,1.02],
      lookUp:[14.4,.95], lift:[11.8,.98], support:[10.7,1],
      leeward:[10.6,.65], flyaway:[9.6,.61], pleat:[9.1,.72], elbow:[11.4,.78]
    }).map(([key,[w,z]])=>[key,new Spring(w,z)]))
  }
  step(dt,x,y,dragging=false) {
    dt=clamp(dt,.001,.1)
    const t=this.t+=dt, {timing,head}=this.config
    const dx=x-this.x,dy=y-this.y, d=Math.hypot(dx,dy)
    const inside=!dragging && Math.hypot(x,(y-.008)*.92)<head.radius*(this.lastInside?1.11:1)
    const moving=inside && this.lastInside && d/dt>.068 && d>.0007
    this.x=x;this.y=y
    if (dragging) {this.stroke=0; this.grace=0}
    if (inside && !this.lastInside && t>.26 && t-this.reaction>1.05) {
      this.reaction=t; this.tick=t
    }
    this.lastInside=inside
    this.dwell=inside? this.dwell+dt:0
    this.grace=moving?timing.pause:Math.max(0,this.grace-dt)
    if (inside && this.grace>0) {
      this.stroke+=dt
      if(moving){
        this.distance+=d
        this.direction=clamp(dx/Math.max(.0038,dt*.29))
      }
    } else if (!inside || this.grace<=0) {
      this.stroke=this.distance=this.direction=0
    }
    const next=(this.stroke>=timing.pet && this.distance>.16)?'pet':this.dwell>=timing.hover?'hover':'idle'
    if (this.mode!==next){
      if(next==='pet'||this.mode==='pet'){this.extraBlink=t;this.tick=t}
      if(next==='hover' && this.mode==='idle') {
        this.blinkAt=t+.96+.29*this.random()
        this.tick=t-.027
      }
      this.mode=next
    }
    if (t>this.blinkAt+.25) {
      if (this.random()<.155) this.extraBlink=t+.035
      this.blinkAt=t+1.95+this.random()*3.15
    }
    if(t>this.nextGlance){
      this.glanceX=this.random()*2-1; this.glanceY=this.random()*2-1
      this.nextGlance=t+.62+this.random()*1.38
    }
    if(t>=this.earAt){
      this.tick=t
      this.earAt=t+2.5+this.random()*3.6
    }
    const pet=this.pet=ease(this.pet,+(next==='pet'),dt,next==='pet'?.105:.22)
    const hover=this.hover=ease(this.hover,+(next==='hover'),dt,next==='hover'?.17:.145)
    const smile=this.smile=ease(this.smile,Math.min(1,.82*hover+pet),dt,inside?.095:.35)
    const blush=this.blush=ease(this.blush,.76*hover+pet,dt,inside?.205:.47)
    const rose=this.rose=ease(this.rose,hover*(1-pet),dt,.096)
    const mouth=this.mouth=ease(this.mouth,hover*(.85+.12*Math.sin(t*5.5))+pet*(.49+.13*Math.cos(t*6.4)),dt,.117)
    const tap=t-this.reaction
    const wide=Math.exp(-((tap-.27)**2)/.013)
    const closure=delay=>Math.max(blink(t-this.blinkAt-delay),blink(t-this.extraBlink-delay),.80*blink(tap-delay))
    const eye=delay=>clamp((1-closure(delay))*(1-.055*hover+.076*wide)*(1-.996*pet),0,1.08)
    // A short hold at reversal makes an intermittent stream of Windows
    // pointer coordinates behave like a continuous stroke.
    const swish=inside ? this.direction*ramp(this.grace/.10):0
    const sway=this.sway=ease(this.sway,swish*(pet+.28*hover),dt,.081)
    const pressure=this.press=ease(this.press,inside?clamp(.49-y*6.3,0,1):0,dt,.105)
    const breathe=Math.sin(t*2*Math.PI/timing.breath + .13*Math.sin(t*.7))
    const breath=.88*breathe+.12*Math.sin(3.36*t-.6)
    const idle=.056*Math.sin(.91*t)+.051*Math.sin(1.63*t+.15)
    const gazeX=this.gazeX=ease(this.gazeX,dragging?0:clamp(Math.tanh(x*3.85)+.070*this.glanceX),dt,.043)
    const gazeY=this.gazeY=ease(this.gazeY,dragging?0:clamp(Math.tanh(y*4.2)+.060*this.glanceY+hover*.22),dt,.054)
    const j=this.joints
    const yaw=j.head.move(.88*Math.tanh(3.15*(dragging?0:x))+idle+.17*sway,dt)
    const pitch=j.nod.move(.89*Math.tanh(3.03*(dragging?0:y))+.06*breath+.16*hover-.31*pet,dt)
    const roll=j.roll.move(.45*yaw+.82*sway+.60*hover+idle+.13*pet,dt)
    const chest=j.chest.move(.92*yaw+.84*sway+.22*hover+idle*.56,dt)
    const dip=j.dip.move(.19*hover+pet*(.60+.32*pressure+.17*Math.sin(7*t)),dt)
    // Follow-through in local coordinates. Near and far ends of a lock do
    // not hit their turning point together, nor do the two ears.
    const base=.84*chest+.29*roll
    const hair=j.hair.move(base,dt)
    const tips=j.tips.move(hair,dt)
    const lag=clamp(tips-base,-1.5,1.5)
    const forelock=j.forelock.move(.6*yaw+.68*roll-.046*j.roll.v,dt)
    const braid=j.braid.move(base-.072*j.chest.v,dt)
    const sleeve=j.sleeve.move(chest-.028*j.chest.v,dt)
    const hem=j.hem.move(.86*chest-.054*j.chest.v,dt)
    const scarf=j.scarf.move(sleeve-.043*j.sleeve.v,dt)
    const ribbon=j.ribbon.move(.64*hem+.28*sleeve,dt)
    const flick=s=>s<0?0:Math.sin(21*s)*Math.exp(-6.2*s)
    const tall=j.tallEar.move(.54*roll-.36*hover-.64*pet+.94*flick(t-this.tick)+.14*breath-.025*j.head.v,dt)
    const soft=j.softEar.move(.48*roll+.57*hover-.53*pet-.86*flick(t-this.tick-.078)-.115*breath,dt)
    const tip=j.tip.move(tall,dt)
    // Parallel targets prevent lag from accumulating down the spine. A glance
    // carries the rib cage and centre of mass in the same direction. Only
    // sustained touch can introduce a small balancing tilt at the belt.
    const tx=dragging?0:Math.tanh(3.36*x)
    const ty=dragging?0:Math.tanh(3.58*y)
    const neck=j.neck.move(.97*tx+.32*idle+.16*sway+.036*hover,dt)
    const thorax=j.thorax.move(.98*tx+.19*idle+.19*sway+.058*hover,dt)
    const pelvis=j.pelvis.move(.98*tx+.12*idle+.048*sway,dt)
    const lookUp=j.lookUp.move(.98*ty+.035*breath+.10*hover-.16*pet,dt)
    const lift=j.lift.move(.98*ty+.048*hover-.1*pet,dt)
    const support=j.support.move(.98*ty-.08*pet,dt)
    const leeward=j.leeward.move(.66*neck+.34*thorax,dt)
    const flyaway=j.flyaway.move(leeward,dt)
    const pleat=j.pleat.move(.75*pelvis+.25*thorax,dt)
    const elbow=j.elbow.move(thorax,dt)
    const turn={neck,thorax,pelvis,lookUp,lift,support,leeward,flyaway,pleat,elbow}
    return {time:t,state:next,eyeL:eye(.011),eyeR:eye(0),gazeX,gazeY,
      yaw,pitch,roll,chest,sway,breath,dip,hover,pet,blush,rose,smile,mouth,turn,
      wide,pressure,hair,lag,tips,forelock,braid,sleeve,hem,scarf,ribbon,
      ears:tall,softEar:soft,earTip:tip,stroke:clamp(this.stroke/timing.pet,0,1)}
  }
}
