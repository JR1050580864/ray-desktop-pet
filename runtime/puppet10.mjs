// A-C and E registration. D9 owns the head solution and remains independently runnable.
// All distances are in the 980-high reference frame. Coordinates are screen sided.
import {puppet as accepted,makeShape9} from './puppet9.mjs'
import {puppet as layered} from './puppet4.mjs?portrait=9a'
import {shape,fade} from './shape4.mjs'
import {offset7} from './torso7.mjs'
import {profilesE,shapeE,makeInertiaE,attachE,surfacesE} from './outfit-e.mjs'

const clamp=x=>Math.max(-1,Math.min(1,x))
const mix=(x,y,t)=>x+t*(y-x)
const blend=([x,y],[u,v],t)=>[mix(x,u,t),mix(y,v,t)]
const shift=([u,v],x,y)=>[u+x,v+y]
// White and iris centres, then travel per unit of native gaze. Keep the
// white, lashes and folds together; remove only P2L's own pupil excursion.
const profiles={
 ...profilesE,
 A:{cx:-.65,cy:166,chin:[-.5,208.298],nose:[-1,178.296],lip:[0,192.5],
    eyes:[[-22.02,166.5,-21.5,168.51,2.35],[19.51,165.5,18,167.49,2.5]],
    crossX:.05,crossY:.066,travel:1.74,
    shoulder:230,waist:404,weight:.51,sleeve:5.1,tie:453,length:55,amplitude:6.6},
 B:{cx:-1,cy:166,chin:[-.5,208.447],nose:[-.603,178.601],lip:[-1,193.5],
    eyes:[[-21.51,166.5,-20.5,168.51,2.35],[19.03,165.5,18.5,167.51,2.35]],
    crossX:.05,crossY:.07,travel:1.74,
    shoulder:239,waist:386,weight:.32,sleeve:3.2,tie:482,length:50,amplitude:3.8},
 C:{cx:1.55,cy:167,chin:[2,209],nose:[1.396,179.2],lip:[2,193.5],
    eyes:[[-19.03,168.5,-18,169.49,2.56],[21.52,165.5,20,167.49,2.56]],
    crossX:.11,crossY:.16,travel:1.81,
    shoulder:231,waist:382,weight:.73,sleeve:7.4,tie:485,length:191,amplitude:26}
}
export function prepare10(v,f){
 if(profilesE[v.outfit]){
   // One lid phase through rapid reversals. The original asynchronous
   // blink could put just one eye below the closed-lash threshold.
   f.eyeL=f.eyeR=(f.eyeL+f.eyeR)*.5
 }
 const idle=(1-f.hover)*(1-f.pet)
 f.profileTurn=.5*v.yaw
 f.smile+=.105*idle
 f.mouth+=.068*Math.max(0,f.turn.lookUp)**2*idle
 const open=1+.06*Math.max(0,-f.gazeY)
 f.eyeL*=open;f.eyeR*=open
}

function cloth(id,f,v,c){
 const C=id==='C',A=id==='A',P=shape(id,f).project
 const {body:b,mode:m,flow6:{lag}}=v
 const t=f.time,hip=clamp(f.turn.pelvis),abs=Math.abs
 const speed=lag[10]*.48+lag[11]*.52, hem=.49*lag[7]+.51*lag[8]
 // Shared attachment field, anchored all the way from neck to waistband.
 // The primary layer includes the metalwork; damp it on the heavier coats.
 function rib(x,y){
   const p=P('body',x,y),u=fade((y-c.shoulder+17)/68)
   const [dx,dy]=offset7(m,x,y-c.shoulder+225,b)
   const w=c.weight*(1-fade((y-308)/(c.waist-307)))*(1-.68*fade((abs(x)-39)/42))
   const side=clamp(x/71),edge=fade((abs(x)-20)/49)
   return [p[0]+w*dx+u*(1-u)*m.shoulder*2.9+1.8*v.yaw*(1-u),
     p[1]+w*dy-(1-fade((y-c.shoulder)/105))*edge*side*(3.8*b+.93*m.shoulder)]
 }
 function arm(name,x,y,s){
   const p=P(name,x,y),u=fade((y-c.shoulder-13)/144)
   const join=fade((abs(x)-(id==='B'?69:57))/54)
   const cuff=fade((y-293)/134)*(1-fade((y-452)/85))
   const v=fade((y-274)/211),side=fade((abs(x)-54)/58)
   const near=Math.max(0,-s*b),far=Math.max(0,s*b)
   const wave=Math.sin(2.9*t-3.8*v+s)
   // Interpolate the whole arm from the same shoulder as the jacket.
   // No switch of depth order at a discrete yaw threshold.
   const swing=c.sleeve*(.88*speed+.18*wave)*cuff*(.58+.42*side)
   const outer=shift(p,swing+s*(1.8*near-3.5*far*far)*v+.9*speed*v,
                        cuff*(2.1*s*speed+1.12*wave)-v*1.45*far)
   const a=1-(1-u)*(1-.65*join)
   return blend(rib(x,y),outer,a)
 }
 function skirt(x,y){
   const p=P('skirt',x,y),u=fade((y-c.waist+20)/65)
   if(C){
     const k=fade((y-431)/175),side=clamp(x/119)
     const wave=Math.sin(2.62*t+3.1*side-4.2*k)
     // Replace the broad cloth sway in shape4 with two linked pleat delays.
     const old=fade((y-382)/236),flare=fade((abs(x)-22)/91)
     const flutter=clamp(f.turn.pleat-hip)
     p[0]-=old*(9*flutter+flare*(10.7*flutter+3.7*(.54*Math.sin(2.06*t+.15)+.26*Math.sin(3.3*t-.51))))
     p[1]-=old*flare*(4.7*flutter+3*b+2.2*Math.sin(t*3+(x<0?-1:1)))
     const drift=16*k*mix(hem,lag[9],.46*k)
     p[0]+=drift*(.7+.41*flare)+k*(3.54*wave+1.8*side*abs(hem))
     p[1]+=k*(3.2*wave+3*side*hem+1.6*flare*b)-drift*drift/298
   }
   return blend(rib(x,y),p,u)
 }
 return (name,x,y)=>{
   const s=name.endsWith('L')?-1:1
   if(name==='body')return rib(x,y)
   if(name.startsWith('arm'))return arm(name,x,y,s)
   if(name==='skirt')return skirt(x,y)
   if(name==='tie'){
     const o=c.tie,r=fade((y-o)/c.length)
     const pivot=skirt(x,o),lagEnd=mix(lag[7],lag[9],r)
     const dx=c.amplitude*r*(lagEnd+.13*Math.sin(t*3.4-2.1*r))
     return shift(pivot,dx,y-o-dx*dx/(2*c.length)+.41*r*f.breath)
   }
   if(name.startsWith('tail')){
     const o=A?536:(s<0?524:510),length=A?205:85
     const r=fade((y-o)/length)
     const root=A?arm('arm'+name.at(-1),x,o,s):skirt(x,o)
     const drive=mix(speed,lag[s<0?9:8],r)
     const dx=(A?25:8.7)*r*(drive+.14*Math.sin(2.58*t+s-3*r))
     return shift(root,dx,y-o-dx*dx/(2*length)+r*(1.8*drive*s+.97*Math.sin(2.1*t+s)))
   }
   return P(name,x,y)
 }
}

export function makeShape10(){
 const solve=makeShape9()
 let inertiaE
 return (id,f,dt)=>{
   const v=solve('D',f,dt)
   if(!profilesE[id])inertiaE=undefined
   if(id==='D')return v
   const c=profiles[id],C=id==='C',E=profilesE[id],P=v.project
   if(E){
     inertiaE??=makeInertiaE()
     return shapeE(id,f,v,c,inertiaE(f,dt))
   }
   const body=cloth(id,f,v,c)
   const dx=c.cx-.67,dy=c.cy-156.66
   const put=p=>shift(p,dx,dy)
   const ref=v.face9,a=v.yaw,gy=v.nativeGazeY,gx=clamp(1.11*f.gazeX-.24*a)
   const face9={...ref,eyes:ref.eyes.map(put),pupils:ref.pupils.map(put),
     nose:put(ref.nose),chin:put(ref.chin),mouth:put(ref.mouth)}
   const regs=c.eyes.map(([x,y,ix,iy,r,crossX=c.crossX,crossY=c.crossY,travel=c.travel],i)=>{
     const o=ref.sockets[i].src
     return {x:o.x-x,y:o.y-y,ix:o.ix-ix+(2.26-r)*gx+crossX*gy,
       iy:o.iy-iy+(travel-1.93)*gy+crossY*gx}
   })
   function project(name,x,y){
     if(name.startsWith('edge_'))name=name.slice(5)
     const i=+name.endsWith('R')
     if(name==='skin')return put(P(name,x-c.chin[0]+.67,y-c.chin[1]+199.13))
     if(name==='nose')return put(P(name,x-c.nose[0]+.31,y-c.nose[1]+167.81))
     if(name==='mouth')return put(P(name,x-c.lip[0]+.67,y-c.lip[1]+183))
     if(name.startsWith('iris'))return put(P(name,x+regs[i].ix,y+regs[i].iy))
     if(/^(eye|lash|brow|lid)/.test(name))return put(P(name,x+regs[i].x,y+regs[i].y))
     if(/^(ear|hairShell|hairBack|accessory|fringe|temple|hairFront)/.test(name)){
       const X=x-dx,Y=y-dy
       const p=put(P(name,X,Y))
       if(name==='fringe'){
         // Both visors keep the top of this lock under the brim.
         const anchor=1-fade((y-(C?129:134))/(C?30:26))
         const q=put(P('accessory',X,Y))
         return blend(p,[q[0],q[1]-.65],anchor)
       }
       if(name.startsWith('hairFront')){
         const u=fade((y-193)/(C?180:i?125:74)),lag=v.flow6.lag
         const w=i?(C?13.7:id==='A'?11:5.2):0
         const d=w*u*(.46*lag[5]+.54*lag[6]+.16*Math.sin(2.88*f.time-3*u))
         p[0]+=d
         p[1]-=d*d/180
         if(id==='A'&&i){
           const w=.68*fade((y-214)/66)*(1-fade((y-300)/49))
           return blend(p,body('body',x,y),w)
         }
       }
       return p
     }
     return body(name,x,y)
   }
   return {...v,face9,project,outfit:id}
 }
}

// Registered mattes in rig coordinates. They trim the hidden bleed of
// the original flat cutouts only where rotation uncovers an old occluder.
// The crown matte samples a clean band of the same rear hair mesh.
function masks(id){
 const list=[]
 function add(src,x,y,w,h,path,step=7){
   list.push({id:'edge_'+src,x:x+250,y,w,h,path,painted:true,step})
 }
 if(id!=='C'){
   add('hairShell',-41,100,16,21,'M-40 118 Q-38 106 -31 103 L-27 106 Q-31 115 -40 118Z',3)
 }else{
   add('hairShell',-18,94,36,24,'M-16 109 Q-10 96 -3 98 Q13 97 15 107 Q9 105 6 109 Q-6 107 -16 109Z',3)
 }
 if(id==='A'){
   add('armL',-146,211,115,359,'M-146 260 L-65 240 Q-54 233 -32 235 L-32 570 H-146Z')
   add('body',-82,176,166,252,'M-17 176 H18 L20 203 L36 213 L39 230 Q57 232 83 242 V428 H-82 V246 L-39 230 L-35 211 L-17 201Z')
 }else if(id==='B'){
   add('hairFrontL',-49,119,40,144,'M-49 119 H-9 V174 Q-24 184 -29 207 Q-23 241 -14 263 H-49Z',4)
 }else{
   add('armL',-144,231,123,337,'M-49 243 Q-60 252 -63 277 Q-70 303 -81 322 Q-94 343 -98 359 L-144 409 V568 H-21 V251Z')
   add('skirt',-139,356,275,290,'M-139 356 H136 V483 L110 524 L107 548 L135 596 V644 H-137 V580 L-110 554 L-105 500 L-139 463 Z M-37 634 L-27 603 Q0 606 31 604 L34 634Z M-81 624 L-66 620 L-66 645 H-81Z')
 }
 return {layers:list,width:500,height:980}
}
function installMasks(p,rig,sets){
 const gl=p.gl
 for(const m of sets.layers){
   const cv=document.createElement('canvas')
   const scale=2
   cv.width=m.w*scale;cv.height=m.h*scale
   const ctx=cv.getContext('2d')
   ctx.setTransform(scale,0,0,scale,scale*(250-m.x),-scale*m.y)
   ctx.fillStyle='#fff';ctx.fill(new Path2D(m.path),'evenodd')
   gl.activeTexture(gl.TEXTURE0)
   gl.bindTexture(gl.TEXTURE_2D,p.textures[p.meshes[rig.parts[m.id].index].texture])
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,cv)
 }
}
function attach({p,rig,eyes,detail},id,sets){
 const part=rig.draw,gl=p.gl
 installMasks(p,rig,sets)
 const mask=name=>rig.parts['edge_'+name]?'edge_'+name:undefined
 return {prepare:prepare10,body(v){
   for(const name of ['body','skirt','armL','armR','tie']){
     const shade=name.startsWith('arm')?.095*Math.max(0,v.body*(name==='armL'?-1:1)):0
     part(name,1,shade,mask(name))
   }
 },head(target,view,f){
   const yaw=view.yaw
   part('hairShell')
   if(mask('hairShell'))part('hairShell',1,0,'edge_hairShell',id==='C'?[0,-16]:[-7,-13])
   part('skin');part('nose',1,0,'skin')
   for(const name of ['templeL','templeR','fringe'])
     part(name,.093+.045*yaw*yaw,[.98,.67,.73],'skin',[.86*yaw,1.4+.4*yaw*yaw])
   for(const side of ['L','R']){
     part('brow'+side,1,0,'skin')
     part('lid'+side,fade(f[side==='L'?'eyeR':'eyeL']),0,'skin')
   }
   for(const m of eyes)p.drawCommand(m.i,target)
   gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE)
   const face=detail.draw(f)
   p.current=null;gl.enable(gl.SCISSOR_TEST)
   for(const side of ['L','R']){
     const shade=.05*Math.max(0,(side==='L'?-1:1)*yaw)
     part('temple'+side,1,shade);part('hairFront'+side,1,shade,mask('hairFront'+side))
   }
   part('fringe')
   part('accessory')
   return {...face,roll:view.eyeRoll,pupils:view.face9.pupils.map(([x,y])=>[x+250,y])}
 }}
}

export function puppet(canvas,id){
 if(id==='D')return accepted(canvas,id)
 if(!profiles[id])throw new Error('Missing outfit registration: '+id)
 const E=profilesE[id],cuts=E?surfacesE:masks(id)
 return layered(canvas,id,{version:10,sets:[cuts],attach:ctx=>E?attachE(ctx,prepare10):attach(ctx,id,cuts),shape:makeShape10(),
   landmarks:({face9:t})=>({nose:t.nose,chin:t.chin})})
}
