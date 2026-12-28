// Parametric ink for the D portrait. All iris passes (including glints,
// light caustics, and hover hearts) are clipped by the same moving eyelid.
const path=d=>typeof d==='string'?new Path2D(d):d
function fill(c,d,col,alpha=1){
  c.save();c.globalAlpha*=alpha;c.fillStyle=col;c.fill(path(d));c.restore()
}
function stroke(c,d,col,width=.55,alpha=1){
  c.save();c.globalAlpha*=alpha;c.strokeStyle=col;c.lineWidth=width;c.stroke(path(d));c.restore()
}
function dot(c,x,y,w,h,col,alpha=1){
  const p=new Path2D();p.ellipse(x,y,w,h,0,0,Math.PI*2);fill(c,p,col,alpha)
}
function glow(c,x,y,w,h,col,alpha){
  c.save();c.translate(x,y);c.scale(w,h)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,col);g.addColorStop(.54,col+'80');g.addColorStop(1,col+'00')
  dot(c,0,0,1,1,g,alpha);c.restore()
}
function grad(c,y,Y,stops){
  const g=c.createLinearGradient(0,y,0,Y)
  for(const [u,col] of stops)g.addColorStop(u,col)
  return g
}
export function complexion(c,v,f){
  const {path:p,a,b,y,sockets,down,up}=v,outline=new Path2D()
  outline.moveTo(p[0],p[1])
  for(let i=2;i<p.length;i+=6)outline.bezierCurveTo(...p.slice(i,i+6))
  outline.bezierCurveTo(p.at(-2),111-4*b,p[0],107-4*b,p[0],p[1])
  outline.closePath()
  fill(c,outline,grad(c,y-34,y+41,[[0,'#f8bdc2'],[.34,'#ffdcdb'],[.68,'#ffe6e3'],[1,'#fff4ed']]))
  c.save();c.clip(outline)
  for(const e of sockets){
    const s=e.side,k=e.far,w=e.w
    const x=e.x+s*(4.15+1.3*(1-k))
    glow(c,x,y+10,17*w,8.6,'#ff8e9d',.26+.37*f.blush+.09*up)
    glow(c,x,y+8.5,7*w,1.5,'#fffdf8',.48)
    dot(c,x+s*2*w,y+8.6,1.1*w,.48,'#fffdfa',.94)
    dot(c,x+s*4.2*w,y+9.7,.52,.35,'#ffffff',.82)
    c.save();c.translate(x,y+10.9);c.scale(w,1)
    for(let j=-2;j<=2;j++)stroke(c,'M '+(j*2.3-1)+' 1.1 l 1.55 -2.45','#cf677c',.42,.09+.65*f.blush)
    c.restore()
    glow(c,e.x,y-5,12*w,5.7,'#c75969',.22+.15*down)
    glow(c,e.x+s*13*w,y+1.1,9.5*w,22,'#af4d67',.18+.21*Math.max(0,-a*s))
  }
  c.save();c.translate(0,-4.2*b)
  if(a<0)c.scale(-1,1)
  fill(c,'M -41 130 C -20 153 -29 170 -10 182 Q 2 191 17 194 L 2 203 L -48 172 Z','#c16b7b',.21*a*a)
  fill(c,'M -42 143 Q -25 173 -14 182 L -39 175 Z','#9b4b66',.14*a*a)
  c.restore()
  glow(c,v.mx*.81,v.my+9,11,5,'#fffdf5',.62)
  c.restore()
  stroke(c,outline,'#884556',.69,.92)
}
function iris(c,e,v,f){
  c.save();c.translate(e.dx/e.w,e.dy)
  const z=f.rose,r=1+.072*f.wide+.038*v.att+.025*f.hover
  c.scale((1-.015*e.far)*r,.956*r)
  const g=grad(c,-6.55,6.7,[[0,'#2f1834'],[.36,'#39213f'],[.53,'#60508a'],[.79,'#9997e0'],[1,'#f4e6fb']])
  dot(c,0,0,6.62,7.02,'#50304d')
  dot(c,0,.15,6.02,6.71,g)
  if(z>.001)dot(c,0,0,6.15,6.8,grad(c,-7,7,[[0,'#5d203c'],[.45,'#b95378'],[.9,'#ffb3bc']]),z)
  fill(c,'M -5.1 1 Q -.4 8 5 1.35 Q 4.4 6.39 .1 6.63 Q -4.4 6.22 -5.1 1','#f8dbff',.39)
  glow(c,-.3,4.05,4.25,1.74,'#fff4ef',.58)
  for(const x of [-4.5,-3.7,-2.9,3,4.3]){
    const y=4.95-x*x*.123
    stroke(c,'M '+x+' '+y+' l '+(-x*.135)+' -.75','#fff3e8',.34,.65)
  }
  dot(c,0,-.6,2.37,3.76,'#39233f',.84-.41*z)
  dot(c,-.23,-.21,1.35,2.52,'#31223f',.63-.35*z)
  dot(c,-.1,2.17,1.12,.66,'#edbfff',.32)
  fill(c,'M -5.9 -.78 Q -4.1 -6.6 0 -6.75 Q 5 -6.5 5.95 -.98 Q 1 -3.86 -5.9 -.78','#311c3c',.37)
  if(z>.01)fill(c,'M 0 2.35 C -6 -1.5 -2.55 -4.2 0 -1.92 C 2.7 -4.1 5.85 -1.5 0 2.35','#ffc7da',z)
  const gy=1.42*v.gy,off=-2.62-.45*v.a
  glow(c,off,-2.2+gy,2.54,2.15,'#fff5fb',.55)
  dot(c,off,-1.92+gy,1.31,1.42,'#fffefe')
  dot(c,off+1.88,-3.47+gy,.5,.58,'#ffeae3',.9)
  dot(c,3.84,.89+.47*gy,.92,.74,'#fffdf1')
  dot(c,-3.67,2.64,.48,.46,'#fffdf5',.8)
  c.restore()
}
function eye(c,e,v,f){
  const {smile,down,up,att,lift}=v,{x,y,side:s,open:o,far:k}=e
  c.save();c.translate(x,y);c.scale(e.w*s,1)
  const press=1-Math.min(1,o),happy=smile*press
  const brow=-12.43-1.46*lift-1.34*att-1.44*f.wide+.77*f.pet+1.04*k-1.29*f.hover
  c.save();c.translate(0,brow);c.transform(1,.057*down-.027*up+.023*k,0,1,0,0)
  fill(c,'M -10.35 .41 Q -5.3 -2.99 3.52 -2.42 Q 7.89 -2.13 10.52 -.63 Q 6.2 -1.51 3.33 -1.52 Q -3.45 -1.65 -9.48 1.16 Z','#7a3546',.94)
  stroke(c,'M -8 -.62 Q -2 -3.7 4 -2.7','#aa5e72',.36,.64);c.restore()
  const outer=-1.47-1.1*up+.57*down+.5*k,inner=1.29+.43*down
  const t0=1.22-2.67*happy+.25*down
  // Upper and lower edges meet at identical handles at full blink.
  const h1=t0-6.36*o+.51*down,k1=t0-7.03*o-.31*up
  const h2=h1+(13.32-.88*k)*o,k2=k1+(13.17-.66*k)*o
  const U='M -10.72 '+inner+' C -7.24 '+h1+' 4.38 '+k1+' 10.77 '+outer
  const D=' C 7.66 '+k2+' -7.71 '+h2+' -10.72 '+inner
  const mask=new Path2D(U+D+' Z')
  const fold='M -8.72 '+(inner-4.32)+' Q .62 '+(Math.min(h1,k1)-5.9)+' 8.69 '+(outer-3.67)
  stroke(c,fold,'#a2495e',.59,.69)
  stroke(c,'M -6.75 '+(inner-4.22)+' Q .01 '+(Math.min(h1,k1)-4.78)+' 5.36 '+(outer-4.25),'#fff6e9',.48,.85)
  if(o>.035){
    fill(c,mask,grad(c,-5,5,[[0,'#b1a2bd'],[.53,'#fffaff'],[1,'#fff8f6']]))
    c.save();c.clip(mask)
    c.scale(s,1)
    iris(c,e,v,f)
    c.scale(s,1)
    stroke(c,U,'#522534',2.75,.22)
    c.restore()
    stroke(c,'M 10.77 '+outer+D,'#b26271',.41,.55)
    const l=new Path2D()
    const pos=t=>outer*(1-t)**3+3*t*(1-t)**2*k2+3*t*t*(1-t)*h2+t*t*t*inner
    for(const [t,x] of [[.23,6.91],[.302,5.28]]){
      l.moveTo(x,pos(t)-.05);l.quadraticCurveTo(x+.69,pos(t)+.46,x+1.38,pos(t)+.35)
    }
    stroke(c,l,'#823d50',.42,.86*Math.min(1,o))
  }
  const lash=U+' L 14.04 '+(outer-2.08)+' Q 12.46 '+(outer+.64)+' 10.51 '+(outer+1.04)+
    ' C 4.01 '+(k1-4.03)+' -5.75 '+(h1-2.08)+' -10.72 '+inner+' Z'
  fill(c,lash,grad(c,-6,2,[[0,'#412034'],[.72,'#643243'],[1,'#8f4651']]))
  stroke(c,U,'#4c2036',.89)
  const j=outer
  fill(c,'M 8.02 '+(j-1.5)+' Q 10.41 '+(j-.94)+' 13.56 '+(j-4.48)+' Q 12.3 '+(j-.94)+' 9.6 '+(j-.25)+' Z','#462034')
  stroke(c,'M 7.14 '+(k1*.43-1.77)+' q 1.65 -.16 2.43 -1.78 M 4.12 '+(k1*.65-1.2)+' q 1 -.76 1.56 -1.87','#562335',.59,.93)
  stroke(c,'M -3.05 '+(h1*.7-.55)+' Q -1.25 '+(h1*.77-.92)+' .58 '+(k1*.72-.91),'#ba697c',.55,.81)
  c.restore()
}
function bridge(c,v){
  const {nx,ny,a,b}=v,z=Math.abs(a)
  c.save();c.translate(nx,ny);c.scale(a<0?-1:1,1)
  glow(c,-.91,-1.74,3.86,4.6,'#fffdf4',.98)
  fill(c,'M -4.2 -5.4 Q -1.75 -1 0 .23 Q -4.25 .9 -4.2 -5.4','#fffef8',z*.94)
  glow(c,-1.29,1.85,2.84,1.86,'#df7a78',.25+.13*z)
  stroke(c,'M -.51 .65 Q -.69 1.85 -2.08 '+(3.37-.76*b),'#ac5160',.63,.89*z)
  stroke(c,'M -.9 1.7 l -.19 .83','#ac5963',.58,.87*(1-z))
  dot(c,-.85,-1.6,1.01,.88,'#fffdf7')
  c.restore()
}
function lips(c,v){
  const {mx,my,smile:s,mouth:g,a,up}=v
  const w=3.89+2.57*s+g*1.13,depth=10.87*g+.87*up*up
  c.save();c.translate(mx,my);c.scale(a<0?-1:1,1)
  c.transform(1-.19*a*a,.044*Math.abs(a),-.085*Math.abs(a),1,0,0)
  const high=-1.84*s,mid=1.96*s-.27-.27*depth
  const edge='M '+(-w*1.12)+' '+high+' Q .84 '+mid+' '+w+' '+high
  glow(c,.47,1.18,5.72,2.1,'#ff888f',.21+.23*up)
  if(depth>.26){
    const l=new Path2D(edge+' C '+(.68*w)+' '+depth+' '+(-.91*w)+' '+depth+' '+(-w*1.12)+' '+high)
    fill(c,l,'#893149')
    c.save();c.clip(l);dot(c,-.4,depth*.82,w*.89,depth*.47,'#ff99a9')
    if(depth>1.1)dot(c,.32,-.27,w*.71,depth*.18,'#fff3ef')
    c.restore();stroke(c,l,'#973c56',.52)
  }
  stroke(c,edge,'#a24059',.6,.94)
  dot(c,.52,2+depth*.79,1.54,.51,'#fffaf2')
  c.restore()
}
export function features(c,v,f){
  for(const e of v.sockets)eye(c,e,v,f)
  bridge(c,v)
  lips(c,v)
}



// Frame and temples are redrawn without their old opaque patches of hair.
export function glasses(c){
  const rim='M -18.9 -3.3 C -18.7 -11.4 2.6 -14.53 13.74 -9.61 C 19.81 -6.93 19.05 4.2 12.39 9.91 C 5.36 15.72 -11.27 12.54 -16.07 4.72 Q -18.75 .79 -18.9 -3.3 Z'
  const g=grad(c,-10,13,[[0,'#fff6fb'],[.3,'#ffdfed'],[.6,'#ffe2ed'],[1,'#ffc7d7']])
  stroke(c,'M -11.21 108.85 Q -6 101.91 .27 108.14','#8a3f60',6.43)
  stroke(c,'M -11.21 108.85 Q -6 101.91 .27 108.14','#ffe6f1',5.4)
  for(const s of [-1,1]){
    c.save();c.translate(-5.6+21.2*s,110.1-.49*s);c.scale(s,1)
    fill(c,'M 12.5 -9.97 Q 19.3 -8.8 21.34 -5.8 L 22.66 -.7 L 17.29 1 L 15 -5 Z','#f2c0d0')
    dot(c,19.4,-4.24,.71,.79,'#a75468')
    stroke(c,rim,'#75213f',3.56)
    fill(c,rim,grad(c,-12,13,[[0,'#8b214c'],[.35,'#a1395a'],[1,'#e5809e']]),.94)
    c.save();c.clip(path(rim))
    fill(c,'M -14 -18 L -6 -17 L 6 14 L -.38 14 Z M -5 -15 L -2 -15 L 10 14 L 7.64 14 Z','#ffcfde',.19)
    fill(c,'M 5 -8 Q 12 -9 14 -5 L 11 -1 L 3 -6 Z','#ffecfa',.58)
    dot(c,-6.8,-7.44,2,.71,'#fff2f8',.49)
    glow(c,4,10.7,16,6,'#ffedf2',.25)
    c.restore()
    stroke(c,rim,g,2.36)
    stroke(c,'M -17.55 -6.73 Q -10.2 -13 4.01 -11.73','#fffdfc',.51)
    c.restore()
  }
}
// Narrow, swept point at each temple. Root, edge crossing the lash,
// and tip have independent motion. Roots stay behind the sunglasses.
export function locks(c,v,f,flow){
  const {a,b,up,down,tipX,tipY}=v
  for(const e of v.sockets){
    const {x,y,w,side:s,far}=e
    const lag=flow[s<0?'cheekL':'cheekR'],near=Math.max(0,-s*a)
    const xx=x+s*(w*11.96+.57+.55*far)
    c.save();c.translate(xx,y);c.scale(s,1)
    const h=flow.up*1.36,drift=lag*s*2.55+.39*Math.sin(f.time*2.5+s)
    const tip=-7.5+drift+3.76*far-1.15*near,end=13.12+1.36*down-.89*up+h
    const r=-10.9-3.1*near+4.72*far,ry=-35.23+1.5*b
    const u=3.74+drift*.42-.72*near
    const strand=new Path2D()
    strand.moveTo(r,ry);strand.bezierCurveTo(-4,-25,2.4,-11,.6,.7)
    strand.quadraticCurveTo(-.42,8,tip,end)
    strand.bezierCurveTo(u-1.2,end-3,u+5,1,u+4.2,-11)
    strand.quadraticCurveTo(u+2,-23,r,ry)
    const base=grad(c,-36,13,[[0,'#ac4860'],[.27,'#b14762'],[.62,'#8d314c'],[.8,'#a33855'],[1,'#cc6076']])
    fill(c,strand,base)
    stroke(c,strand,'#6c223e',.49,.94)
    c.save();c.clip(strand)
    glow(c,.29,-20,3.77,10,'#fe7b99',.34)
    stroke(c,'M -7 -33 Q 7 -17 3 -1','#ff96a8',.47,.76)
    stroke(c,'M -3 -29 Q 11 -12 3 5','#d0677c',.81,.75)
    stroke(c,'M 4.66 -12 Q 6.34 3.44 '+(tip+1)+' '+(end-.26),'#f696a9',.48,.85)
    c.restore()
    const fine=new Path2D()
    fine.moveTo(r+1,ry);fine.bezierCurveTo(-4,-22,6,-2.7,tip-.4,end-1.98)
    stroke(c,fine,'#7f253d',.41,.75)
    c.restore()
  }
  const root=tipX*.84+flow.root*1.45,tip=tipX+flow.curl*2.23
  const y=tipY+1.39*down-.8*flow.up
  // A crossing pair of tapered ending strokes, moving over the inner lid
  // rather than stretching the centre of the forehead as a single patch.
  for(const s of [-1,1]){
    const d=s*a
    const p=new Path2D(),X=tip-s*(s===1?3.34:5.68)-s*d*.68
    const end=y-1.49+s*.64
    p.moveTo(root+s*(16-2*d),y-27)
    p.bezierCurveTo(tip+s*14.8,y-13,tip+s*6,y-3.31,X,end)
    p.bezierCurveTo(tip+s*10,y-1.76,root+s*(16.62-2*d),y-17,root+s*(16-2*d),y-27)
    fill(c,p,grad(c,y-26,y,[[0,'#8e2e4a'],[.54,'#a4425a'],[1,'#c45b73']]))
    stroke(c,p,'#83263c',.41)
  }
}


