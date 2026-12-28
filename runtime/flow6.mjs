import {fade} from './shape4.mjs'
const clamp=x=>Math.min(1,Math.max(-1,x))
const u01=x=>Math.min(1,Math.max(0,x))
const mix=(x,y,t)=>x+(y-x)*t
// Momentum is measured relative to attachment points. An outer flyaway
// weighs less than the main mass, so its peak occurs later in a reversal.
export function makeFlow(){
  const q=Array(12).fill(0),w=q.slice()
  const rate=[19,15.7,12.7,10.75,9.9,12.8,10.2,14.65,11.9,9.7,18,15.3]
  const damp=[.77,.68,.61,.58,.53,.66,.55,.56,.52,.54,.58,.6]
  const parents=[-1,0,1,2,3,-1,5,-1,7,8,-1,10]
  let prev
  return (f,dt)=>{
    const t=f.time,b=clamp(f.turn.thorax),a=clamp(f.turn.neck)
    const head=.72*a+.28*b+.09*f.roll,hip=clamp(f.turn.pelvis)
    const targets=rate.map((r,i)=>i<5?head:i<7?b:i<10?hip:b)
    if(prev===undefined||t-prev>.3||t<prev){
      q.splice(0,q.length,...targets);w.fill(0)
    }
    prev=t
    const n=Math.ceil(180*Math.min(.1,dt))
    for(let j=0;j<n;j++){
      const h=Math.min(.1,dt)/n
      for(let i=0;i<q.length;i++){
        const p=parents[i],r=rate[i]
        const drive=p<0?targets[i]:mix(targets[i],q[p],.84)
        w[i]+=((drive-q[i])*r*r-2*damp[i]*r*w[i])*h
        q[i]+=h*w[i]
      }
    }
    const lag=q.map((v,i)=>Math.tanh(.97*(v-targets[i])))
    const [l0,l1,l2,l3,l4,braid,tip,mid,lo,long,bow,sleeve]=lag
    const rise=-12*f.turn.lift+3.4*f.dip-1.46*f.breath
    const anchor=8.6*b+1.5*f.sway
    function project(name,x,y,P){
      const s=name.endsWith('L')?-1:1
      if(/^(loop|arc|end|hairBack)/.test(name)){
        const u=u01((y-134)/442),outer=fade((Math.abs(x)-33)/120)
        const stratum=name.slice(0,-1),L=s<0
        const h=P('hairBack'+name.at(-1),x,y),d=fade((y-155)/120)
        if(!d)return h
        const idx=Math.min(3,Math.floor(u*4)),cut=fade(u*4-idx)
        const inertia=mix(lag[idx],lag[idx+1],cut)
        const wave=Math.sin(2.36*t-6.3*u+1.08*s)+.51*Math.sin(3.6*t-7.9*u-1.17*s)
        const roll=4.25*Math.sin(1.68*t-5*u+s)+3.72*wave
        const breeze=u*(.44+.56*outer)
        const shift=(11+23*u)*(inertia*.8+.2*l1)*(.79+.21*outer)+breeze*roll
        const spread=s*(4.4*u+u*(3.9*Math.abs(l4)+3.5*Math.abs(l1)))
        let x1=x*(1-.035*b*b)+anchor-(4.2+5*outer)*b+shift+spread
        let y1=y+rise+u*(3.7*f.turn.lookUp-4*s*inertia+2.8*wave)-.0095*shift*shift
        if(stratum!=='hairBack'){
          const [top,bot]=stratum==='loop'?[202,370]:stratum==='arc'?[315,516]:[423,599]
          const v=u01((y-top)/(bot-top)),amount=fade(v)
          const sweep=(stratum==='loop'?l2:stratum==='arc'?l3:l4)
          x1+=amount*(9.6*sweep+4.25*wave+2.4*s)
          y1+=amount*(1.6*wave-2.9*s*sweep)
        }
        return [mix(h[0],x1,d),mix(h[1],y1,d)]
      }
      if(name==='hairFrontL'&&y>190){
        const p=P(name,x,y),r=fade((y-191)/200)
        const pend=10.9*braid+12.2*tip+2.8*Math.sin(2.68*t-2*r)
        p[0]+=r*(pend-6.5*clamp(f.braid-f.chest))
        p[1]+=r*(-.019*pend*pend-2.5*tip+1.3*Math.sin(2*t-r))
        return p
      }
      if(name==='tie'||name.startsWith('cord')){
        // Pick the same point on the waist seam even at high yaw. The
        // tails swing below that point without distorting the bow loops.
        const [tx,ty]=P('tie',x,420)
        if(name==='tie'){
          const v=fade((y-420)/27)
          return [tx+v*mid*2.2,ty+(y-420)+v*.65*f.breath]
        }
        const i=name==='cordL'?0:name==='cordM'?1:2
        const r=u01((y-446)/[64,98,21][i]),baseShift=mid*2.2
        const p0=mid*.64+.36*lo,p1=i===0?lo:i===1?long:mid
        const amp=[18.8,32,7][i]
        const shift=amp*r*(mix(p0,p1,fade(r))+.13*Math.sin(2.9*t-r*2.6+i*.62))
        return [tx+baseShift+shift,ty+y-420+.65*f.breath-shift*shift/[128,196,44][i]-.95]
      }
      if(name.startsWith('silk')||name==='knot'){
        const u=fade((y-300)/34),v=fade((y-285)/16)
        const [xx,yy]=P('knot',x,y)
        return [xx+v*1.53*bow+u*(6.9*bow+1.84*Math.sin(2.76*t+s)-1.4*clamp(f.ribbon-f.chest)),
          yy+u*(2.33*s*bow-2.2*bow*bow)-(name==='knot'?0:.7)]
      }
      if(name.startsWith('sleeve')||name.startsWith('bow')||name.startsWith('lining')){
        const anim=name.startsWith('bow'),type=name[3]==='A'?1:-1
        if(anim||name.startsWith('lining'))name='sleeveFront'+name.at(-1)
        const [xx,yy]=P(name,x,y)
        const u=fade((y-301)/(name.startsWith('sleeveFront')?138:177))
        const outside=fade((Math.abs(x)-71)/63)
        const wave=Math.sin(3*t-4*u+s)+.45*Math.sin(4.8*t-5.6*u+.65*s)
        const force=(.41*bow+.59*sleeve)*(.7+outside*.3)
        const shift=u*(14*force+3.75*wave+s*(2*Math.abs(force)+3*outside))
        const rise=u*(3.3*s*force+2.54*wave-3.9*force*force)
        if(!anim)return [xx+shift,yy+rise]
        const r=u01((y-(s<0?345:343))/30)
        const bend=r*((type===1?6.7:8.5)*(.66*sleeve+.34*lo)+2.2*Math.sin(3.6*t+s+.61*type-2*r))
        return [xx+shift+bend,yy+rise-.68+type*.29*bend-bend*bend/72]
      }
      return P(name,x,y)
    }
    return {project,lag}
  }
}
export function backFlow(part,view,pose,name,...arg){
  if(name==='knot')for(const id of ['silkL','silkR'])part(id,...arg)
  if(name==='tie')for(const id of ['cordR','cordL','cordM'])part(id,...arg)
  if(name.startsWith('hairBack'))for(const id of ['loop','arc','end'])part(id+name.at(-1),...arg)
  part(name,...arg)
}
