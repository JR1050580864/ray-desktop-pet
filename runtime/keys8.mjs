// D. Anatomical left is screen right. Every profile below is an independent
// drawing. Units are the same 980-high model space as the original wardrobe.
// Rows: L-up / up / R-up, L / centre / R, L-down / down / R-down.
// After the temples: cheek crest, hinge, jaw tangent, tip, then back up.
// Each side consists of three cubic curves. Skin, blush, and bangs' cast
// shadows share this outline, including during transitions through centre.
const drawings=[
 //      L, R, height, width-L/R, nose x/y, lip x/y, angle of brows, central lock x/y
 [[-32.4,  2.0,147.2,.67,1.07, -27.3,156.6,-22.8,171.5, .82,-20.8,146.5],
 [-42,144, -44,155,-43.2,163,-38.7,170.1, -35,175.6,-26.1,186.7,-22.6,188.8, -20.9,189.9,-19.7,190,-17.5,189.8,
   -9.1,188.9,6.4,183.7,16.2,177.3, 26.9,170.3,34,160.5,34,145]],
 [[-20.5,20.8,146.7,1,1, .4,156.7,.65,172.6,.7,.35,146],
 [-36,144, -36.8,155,-34.8,168,-25,177, -19.8,181.5,-8.9,187.9,-2.3,190, -.65,190.65,2.15,190.65,4.1,189.8,
   11,187.1,20.4,182.6,26.6,176.7, 34.2,169.5,36.7,156,36.4,144]],
 [[-1.1,33.1,147.1,1.07,.66, 28.5,156.4,24.1,171.2,.78,21.1,146.6],
 [-34.1,145, -34.2,159.9,-29.2,168.2,-15.5,177.6, -6.7,183.9,10.6,189,18.2,189.65, 20.7,189.91,22.1,189.4,23.6,188.31,
   27.8,185.5,36,175.7,39.5,169.5, 43.6,162.3,44.5,158.3,42.6,144]],
 [[-33.1,2.7,156.5,.626,1.055, -28.6,168.3,-22.25,181.7,0,-22.3,155.8],
 [-42.75,154, -41.9,160,-44.5,163.7,-41.1,172.8, -38.2,180.1,-27,193,-22.5,196.75, -21.1,198,-19.6,198.3,-17.35,197.78,
   -8.2,195.7,7.6,189.2,17.6,181.1, 28.9,172.3,34,163.6,33.1,153.5]],
 [[-20.65,20.8,156.55,1,1,.5,168.9,.8,182.1,0,.48,156.15],
 [-35.8,154.5, -36.2,163,-33.9,173.6,-25.5,181.6, -19.1,187.9,-8.7,193.85,-2.7,197.65, -.43,199,1.78,199.17,4.25,197.6,
   11,193.65,21.2,188.5,27,181.4, 34.4,172.75,36.7,164.1,36.25,154.5]],
 [[-1.85,33.4,156.3,1.052,.64, 29.6,168.2,23.64,181.5,-.12,22.8,155.8],
 [-33.5,153.4, -34,166.7,-27.9,173,-16.9,181.35, -6.9,189.1,9.2,195.8,18.47,197.75, 20.7,198.22,22.05,197.95,23.56,196.73,
   28.6,192.6,38.7,180.7,41.9,172.4, 45.4,163.6,42.46,159.8,43.46,153.55]],
 [[-32.1,1.7,165.4,.606,1.01, -26.7,178.65,-19.6,190.4,-.66,-20.5,167],
 [-42.4,163, -42,168.7,-43.4,173,-39.6,180.6, -35.4,188.6,-24.5,198.7,-20.24,201.71, -18.62,202.87,-17.6,203.1,-15.6,202.53,
   -6.1,199.6,10,190.25,19,183.15, 29.75,174.75,33.2,168.7,33.5,159.8]],
 [[-20.35,20.5,165.8,.986,.99,.5,179.65,.82,190.98,-.61,.15,167.6],
 [-35.61,164, -34.4,174.4,-32,179.6,-24.4,186.4, -16.5,193.45,-9.6,197.65,-1.86,202.1, .22,203.35,1.72,203.42,3.95,202.04,
   11,197.4,19.23,192.3,26.33,185.93, 32.52,180.12,35.72,172.2,35.99,163.8]],
 [[-1.3,32.8,165.35,1.02,.614, 27.87,178.5,21.42,190.3,-.74,21.65,166.65],
 [-33.3,159.35, -33.6,169,-28.7,174.9,-18.15,183.6, -8.29,191.8,6.9,199.97,16.61,202.49, 18.75,203.1,20.13,202.6,21.25,201.55,
   25.25,198.43,36.6,188.7,40.4,180.02, 44.42,171.35,42.38,169,43.1,162.5]]
]
const keys=drawings.map(([v,u])=>v.concat(u))
const clamp=x=>Math.max(-1,Math.min(1,x))
const curve=(l,c,r,t)=>c+.5*t*(r-l+t*(r+l-2*c))
export function evaluate(a,b){
  const v=keys[4].map((_,i)=>curve(...[6,3,0].map(k=>curve(keys[k][i],keys[k+1][i],keys[k+2][i],a)),b))
  const [left,right,y,wl,wr,nx,ny,mx,my,lift,tipX,tipY,...path]=v
  return {left,right,y,wl,wr,nx,ny,mx,my,lift,tipX,tipY,path}
}
export function place(view,f){
  const P=view.project,a=view.yaw,n=clamp(f.turn.lookUp)
  // Less travel available between eyes and the top edge of a desktop.
  const b=clamp(n+.51*Math.max(n,0)*(1-n*n))
  const key=evaluate(a,b),z=a*a,down=Math.max(0,-b),up=Math.max(0,b)
  key.y+=2.15*down*down
  key.ny+=1.2*down*down
  key.my+=.7*down*down
  key.tipY+=2.84*down*down
  const roll0=.018*a+.075*(f.roll-.29*view.mode.head+.145*a+.085*a*n-.45*f.yaw)+.034*clamp(f.sway)
  const old=clamp(roll0/.122)*.122
  // One ocular plane, one roll. In a downward turn the cheek nearest us
  // comes down with the entire face. Don't shear individual sockets.
  const roll=clamp((old-.027*a-.0064*a*n-.048*a*down+.004*a*up)/.124)*.124
  const C=Math.cos(roll),S=Math.sin(roll),c=Math.cos(roll-old),s=Math.sin(roll-old)
  const crown=P('hairShell',0,156),r=view.k.cranium+3.9*a
  const ox=crown[0]-r*Math.cos(old),oy=crown[1]-r*Math.sin(old)+4.2*n
  const frame=(x,y)=>[ox+C*x-S*(y-156),oy+S*x+C*(y-156)]
  const gaze=clamp(1.05*f.gazeX-.13*a+.08*(f.gazeX-a))
  const gy=clamp(1.22*f.gazeY-.12*b)
  const att=view.transient,rest=(1-f.pet)*(1-f.hover)
  const apertures=[f.eyeR,f.eyeL],irisY=-1.42*gy+.58*down+.12*(1-up)+.12*att
  const sockets=[key.left,key.right].map((x,i)=>{
    const side=2*i-1,w=i?key.wr:key.wl,far=Math.max(0,a*side)
    const open=Math.max(0,Math.min(1.17,apertures[i]*(1+rest*(.14*up+.064*down+.088*att-.028*far))))
    const dx=w*((4.08-.59*far)*gaze-.33*side*(1-z))
    return {x,y:key.y,side,w,far,open,dx,dy:irisY}
  })
  const eyes=sockets.map(t=>frame(t.x,t.y)),pupils=sockets.map(t=>frame(t.x+t.dx,t.y+t.dy))
  const smile=f.smile+rest*(.26+.22*z-.40*up-.53*down+.09*att+.034*Math.sin(2.55*f.time))
  const mouth=f.mouth+rest*(.21*up*up+.11*att+.018*up*Math.sin(f.time*3.9))
  const data={...key,sockets,a,b,up,down,att,smile,mouth,rest,eyes,pupils,gy,frame,roll,
    tip:[key.tipX,key.tipY],nose:frame(key.nx,key.ny),chin:frame((key.path[12]+key.path[14])/2,(key.path[13]+key.path[15])/2)}
  const fringe=view.flow
  const tip=P('fringe',1,156),desired=frame(key.tipX,key.tipY)
  const arcX=desired[0]-tip[0],arcY=desired[1]-tip[1]
  const project=(id,x,y)=>{
    if(id==='skin'||id==='features'||id==='nose'||id==='ink8')return frame(x,y)
    const p=P(id,x,y)
    if(!/^(hairShell|fringe|wisp|curl|hairFront|lockTip|temple|feather|thread|accessory|ear)/.test(id))return p
    const side=id.endsWith('L')?-1:1,far=Math.max(0,a*side),near=Math.max(0,-a*side)
    const cx=p[0]-ox,cy=p[1]-oy
    const weight=1-fade((y-178)/82)
    if(!weight)return p
    let du=0,dv=0
    if(id==='earL'){
      du=(4.65+5.8*a)*fade((y-48)/44)
      dv=(2.9+2*b)*fade((y-48)/44)
    }else if(id==='earR'){
      du=-4.4*(1-fade((x-21)/64));dv=(3.4-2.1*b)*(1-fade((x-21)/64))
    }else if(/^(fringe|curl|wisp)/.test(id)){
      const main=id==='fringe',q=fade((y-111)/43)
      const drift=main?fringe.root:fringe['cheek'+id.at(-1)]||0
      const free=q*(1-.44*Math.min(1,Math.abs(x)/30))
      du=free*(arcX+1.4*drift+.56*fringe.curl)+1.45*a
      dv=free*(arcY-.95*fringe.up-.52)-1.16*up
      if(!main){du+=2.2*q*side*far;dv-=1.28*q*far}
    }else if(/^(temple|feather|thread|hairFront|lockTip)/.test(id)){
      const u=Math.exp(-(((y-157)/26)**2))
      du=-side*u*(4.6*near+1.02*far)+a*1.72*fade((y-118)/47)
      dv=-2.34*b*u+side*u*fringe.up
    }else if(id==='accessory'){
      du=2.8*a+.00098*a*x*x
      dv=-2.55*b-.012*x*a+.039*x*a*b+2.64*down+.021*(y-110)*down
    }
    return [p[0]+weight*((c-1)*cx-s*cy+du),p[1]+weight*(s*cx+(c-1)*cy+dv)]
  }
  return {...view,face8:data,eyeRoll:roll,project,k:{...view.k,spanL:key.wl,spanR:key.wr}}
}
function fade(x){x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}



