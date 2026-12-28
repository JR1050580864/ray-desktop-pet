// v4 cutout pass. Run node Live2D/head-v4.cjs [D|A|B|C] [--check] [--preview].
// All paths use screen-side L/R. Pixel coordinates are full rig space.
// The neutral skin curve is in x/y units of a 500-wide front view, relative
// to the centreline at eye level. D uses the same units with a 1.5x raster.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {PNG} = require('pngjs');
const options = process.argv.slice(2);
const check = options.includes('--check');
const preview = options.includes('--preview');
const outfits = options.filter(v => !v.startsWith('--'));
const dirs = {
  D: {cx:250.9, chin:42.8, width:1, dx:-.65, warm:true, brow:[-13.5,-16.2], nose:[-.6,11.4]},
  A: {cx:249.5, chin:41.8, width:.97, dx:-.75, brow:[-15.2,-16.2], nose:[-.5,11.8]},
  B: {cx:249.3, chin:42, width:.97, dx:-.85, brow:[-15.2,-16.1], nose:[.1,12.1]},
  C: {cx:252.1, chin:42, width:.98, dx:-1.5, brow:[-15.1,-16.1], nose:[-.7,12.2]},
};
const clamp = x => Math.max(0, Math.min(x,1));
const byte = n => Math.round(255 * clamp(n/255));
const mix = (a,b,t) => a+(b-a)*clamp(t);
const tint = (a,b,t) => [0,1,2].map(i=>mix(a[i],b[i],t));
const smooth = (x,a,b) => {const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const bell = (x,y) => Math.exp(-x*x-y*y);
const ramp = (n,pairs) => {
  for(let i=2;i<pairs.length;i+=2)
    if(n<pairs[i])return mix(pairs[i-1],pairs[i+1],(n-pairs[i-2])/(pairs[i]-pairs[i-2]));
  return pairs[pairs.length-1];
};
const transparent = [0,0,0,0];
const read = f => PNG.sync.read(fs.readFileSync(f));
const at = (p,x,y) => {
  x-=p.x||0; y-=p.y||0;
  if(x<0||x>=p.width||y<0||y>=p.height)return transparent;
  const n=(x+y*p.width)*4;
  return p.data.subarray(n,n+4);
};
const put = (p,x,y,color,alpha=1) => {
  if(alpha<=0)return;
  const n=(x+y*p.width)*4;
  for(let i=0;i<3;i++)p.data[n+i]=byte(color[i]);
  p.data[n+3]=byte(alpha*255);
};
function save(f,data){
  if(!check)fs.writeFileSync(f,data);
  else if(!fs.readFileSync(f).equals(Buffer.from(data)))throw Error('Rebuild differs from '+f);
}
// Continuous convex jaw. Separate the contour from the original neck,
// which used to be part of the skin fill below the chin.
function faceDist(x,y,cfg){
  const z=y*42.8/cfg.chin;
  const u=Math.abs(x-cfg.dx*smooth(39,z,0))/cfg.width;
  if(z<0)return (1-Math.hypot(u/36,z/35))*35;
  // Use the inverse of the jaw curve close to the cusp, where the
  // horizontal distance is a poor estimate of the antialiased outline.
  const curve=[0,36,7,35.4,14,33.6,20,30.45,24,27.35,28,23.4,32,18.7,35,14.3,38,9.5,41,4.3,42.35,1.8,42.8,0];
  for(let i=2;i<curve.length;i+=2)if(z<=curve[i]||i+2===curve.length){
    const slope=(curve[i+1]-curve[i-1])/(curve[i]-curve[i-2]);
    return (curve[i-1]+slope*(z-curve[i-2])-u)/Math.hypot(1,slope);
  }
}
function skinColor(x,y,d,c,cfg){
  const ax=Math.abs(x),warm=cfg.warm;
  const blush=bell((ax-24)/12,(y-10)/7)+.29*bell((ax-26)/9,(y+5)/15);
  const shadow=smooth(-y,4,35)+.5*smooth(ax,23,33)*smooth(-y,-22,2);
  const base=warm?[254,230,226]:[253,240,237];
  let color=tint(base,[246,172,178],shadow*.27);
  color=tint(color,[253,136,149],.19*blush);
  // Preserve source cheek gradients and mouth surround only where no
  // accessory, eye, nose or mouth pigment can bleed into the underpaint.
  const valid=smooth(c[0],237,251)*smooth(c[1],195,216)*smooth(d,1,4)
    * smooth(y,8.6,11.5)*smooth(ax,25,21)
    * Math.max(smooth(ax,3,6),smooth(y,17.5,21))
    * Math.max(smooth(ax,7,10),smooth(Math.abs(y-26),3,5));
  color=tint(color,c,valid);
  color=tint(color,[255,249,246],.78*bell((d-2.2)/1.5,0)*smooth(y,8,23));
  return tint(color,[136,66,71],smooth(d,1.32,.25));
}
// Hidden temporal hair and the rear of the cranium use strand widths
// and the deep burgundy underlayer of the original nape. No facial
// pixels or pale edge strokes are extrapolated below the side locks.
function darkHair(u,v){
  const a=Math.abs(u),f=a+.072*v+.0035*v*v+1.1*Math.sin(.056*v+.05*u);
  const h=8*Math.sin(.81*f)+4*Math.cos(1.65*f)+2*Math.cos(4.3*f);
  const streak=Math.pow((1+Math.cos(.81*f))*.5,7);
  const light=bell((v+49)/24,(a-40)/18);
  const base=tint([161,69,97],[98,48,71],smooth(v,-48,27));
  return [base[0]+h-20*streak+27*light,base[1]+.55*h-10*streak+19*light,base[2]+.74*h-12*streak+18*light];
}
function build(k){
  if(!Object.hasOwn(dirs,k))throw Error('Expected outfit D, A, B or C');
  const cfg=dirs[k],base=path.join(__dirname,k),dir=path.join(base,'head4');
  const rig=JSON.parse(fs.readFileSync(path.join(base,'rig.json'))),s=rig.width/500;
  const full=read(path.join(base,'full.png'));
  const src=Object.fromEntries(rig.layers.map(l=>[l.id,Object.assign(read(path.join(base,l.file)),{x:l.x,y:l.y})]));
  const cx=cfg.cx,cy=rig.eyeLine/s;
  if(!check)fs.mkdirSync(dir,{recursive:true});
  const layers=[],mounted={};
  const output=(id,p,replacement=false)=>{
    const file=id+'.png';
    mounted[id]=p;
    save(path.join(dir,file),PNG.sync.write(p));
    if(!replacement)layers.push({id,file,x:p.x,y:p.y,w:p.width,h:p.height});
  };
  const clip=(id,fn)=>{
    const x0=Math.floor((cx-74)*s),y0=Math.floor((cy-89)*s);
    const area=new PNG({width:Math.ceil(s*148),height:Math.ceil(s*139)});
    let left=area.width,top=area.height,right=-1,bottom=-1;
    for(let j=0;j<area.height;j++)for(let i=0;i<area.width;i++){
      const x=i+x0,y=j+y0,u=(x+.5)/s-cx,v=(y+.5)/s-cy;
      const p=fn(u,v,at(full,x,y),x,y);
      if(!p||p[1]<.5/255)continue;
      put(area,i,j,p[0],p[1]);
      left=Math.min(i,left);top=Math.min(j,top);right=Math.max(i,right);bottom=Math.max(j,bottom);
    }
    if(right<left)throw Error(k+': empty '+id);
    const p=new PNG({width:right-left+1,height:bottom-top+1});
    PNG.bitblt(area,p,left,top,p.width,p.height,0,0);
    p.x=x0+left;p.y=y0+top;
    output(id,p);
  };
  const eye=(x,y)=>at(src.eyeL,x,y)[3]||at(src.eyeR,x,y)[3];
  const match=(a,b)=>a[3]&&b[3]&&a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2];
  // The former head mesh also owned the first 15-25 pixels of each ear.
  // Trace the hidden bases once so the ear and its mobile tip are one cutout.
  const root=(x,v)=>{
    const u=(x+.5)/s-250;
    const edgeR=ramp(v,cfg.warm
      ?[-75,8,-71,12,-67,18,-63,23,-59,27,-55,31,-51,35,-46,38,-41,43,-35,53,-31,66]
      :[-75,10,-71,14,-67,21,-63,26,-59,30,-55,34,-51,37,-47,41,-43,46,-40,52,-36,67]);
    const edgeL=cfg.warm ? -71.5-.63*(u+27) : -73.5-.61*(u+20);
    return [Math.min(edgeL-v,(cfg.warm?-29:-19)-u,-49-v),Math.min(u-edgeR,(cfg.warm?-31:-36)-v)];
  };
  clip('hairShell',(u,v,c,x,y)=>{
    const head=at(src.head,x,y);
    const a=Math.abs(u);
    const nape=20+smooth(a,8,21)*24-10*smooth(a,29,53);
    const width=ramp(v,[-82,0,-78,12,-75,23,-71,31,-66,37,-55,46,-41,51,-24,55,-7,54,14,52,28,48,38,42,45,32])
      +(u<0?4.5*bell((v+25)/17,0):0);
    const inner=Math.min(nape-v,width-a);
    const under=smooth(v,-77,-73)*smooth(inner,-.75,.75);
    const front=at(src.accessory,x,y)[3]||at(src.fringe,x,y)[3];
    const exposed=match(head,c);
    const tip=exposed&&v<0||v < -55&&head[3]||u>44&&v<4&&head[3];
    const strand=(head[3]/255)*smooth(nape-v,-.3,3)*(tip?1:smooth(width-a,-4,3));
    const boundary=Math.max(...root(x,v));
    const seam=smooth(boundary,2,.2);
    const brim=u<0&&!cfg.warm?smooth(v,-50,-26)*smooth(v,-10,-22)*smooth(a,50,57):0;
    const alpha=Math.max(strand*(1-brim),under*smooth(nape-v,-1,2.7))*seam;
    // D has a long, isolated pair of strands outside the main hair mass.
    // Its original cut was split over three meshes. Carry the upper two
    // through the seam and taper into the mobile side hair below.
    if(cfg.warm&&u< -54&&v> -46&&v< -7&&c[3]&&c[0]-c[1]>34){
      const strandAlpha=smooth(v,-7,-24)*smooth(u,-54,-61)*smooth(v,-46,-36);
      return [c,Math.max(alpha,c[3]/255*strandAlpha)];
    }
    if(!alpha)return;
    let pigment=darkHair(u,v);
    // Retain the top contour (including the ahoge), black rear ribbon
    // and the visible side hairs. Exclude the original eye and temple
    // pixels entirely, even on hidden surfaces.
    if(exposed&&!front){
      const keep=Math.max(smooth(-v,43,52),smooth(a,37,42),smooth(a,26,30)*smooth(v,19,26));
      pigment=tint(pigment,c,keep);
    }else if(!front&&a>44&&v>-35&&v<23){
      const hair=smooth(c[1],165,121)*smooth(c[0]-c[1],25,47);
      const base=[c[0]*.84,c[1]*.82,c[2]*.84];
      pigment=tint(pigment,base,hair*smooth(a,44,50)*.78);
    }
    if(v< -31&&v> -71&&front&&a<49){
      // Continue the painted crown diagonally under the separate visor
      // or sunglasses. Anchor each ray at the first clear upstream hue.
      const step=Math.sign(u)*(.2+.014*a);
      for(let dy=1;dy<22*s;dy++){
        const yy=y-dy,xx=x-Math.round(step*dy);
        const sample=at(src.head,xx,yy);
        if(!match(sample,at(full,xx,yy))||sample[1]>148||sample[0]-sample[1]<37)continue;
        const t=smooth(dy/s,20,0)*smooth(a,49,40);
        pigment=tint(pigment,sample,Math.min(t,.92));
        break;
      }
    }
    return [pigment,alpha];
  });
  clip('skin',(u,v,c)=>{
    if(v < -36 || v>44 || Math.abs(u)>39)return;
    const d=faceDist(u,v,cfg),alpha=clamp(.5+d*s);
    if(alpha)return [skinColor(u,v,d,c,cfg),alpha];
  });
  clip('nose',(u,v,c)=>{
    const [nx,ny]=cfg.nose;
    const d=Math.hypot((u-nx)/4.4,(v-ny)/7.7);
    if(d<1)return [c,smooth(d,1,.58)];
  });
  for(const [i,side] of ['L','R'].entries()){
    clip('brow'+side,(u,v)=>{
      const x=(i?u:-u)+(i?1:-1);
      const t=(x-8.5)/22.5;
      if(t<0||t>1)return;
      const y=cfg.brow[i]+8.1*(t-.52)**2+.45*t;
      const width=(.42+.73*Math.pow(Math.sin(t*Math.PI),.55));
      return [[102,42,58],.92*clamp(.5+(width*.5-Math.abs(v-y))*s)*smooth(t,0,.15)*smooth(t,1,.79)];
    });
  }
  for(const [i,side] of ['L','R'].entries()){
    clip('lid'+side,(u,v)=>{
      const x=(i?u:-u)+(i?1:-1),t=(x-10.5)/19;
      if(t<0||t>1)return;
      const y=(i?-9.35:-7.65)+7.45*(t-.52)**2-.42*t;
      return [[149,81,87],.6*clamp(.5+(.415-Math.abs(v-y))*s)*smooth(t,0,.22)*smooth(t,1,.75)];
    });
  }
  const templeEdge=(right,v)=>right
    ?ramp(v,[-32,19,-24,21,-18,23.6,-12,26.7,-7,29,-2,30.6,2,30.8,7,29.4,11,26])
    :ramp(v,[-32,19,-24,24,-18,26.3,-12,28.3,-7,30,-2,31.8,2,32.2,7,30,11,28]);
  for(const [i,side] of ['L','R'].entries()){
    clip('temple'+side,(u,v,c,x,y)=>{
      const a=i?u:-u;
      if(v<-39||v>29||a<18||a>49)return;
      const inner=ramp(v,[-39,19,-31,20,-24,22,-13,25,-7,28,-3,30,3,30,10,26,15,21,23,19,27,21]);
      const outside=smooth(a,inner-.4,inner+1.1)*smooth(a,49,41)*smooth(v,29,24)*smooth(v,-39,-31);
      if(!outside||at(src.accessory,x,y)[3])return;
      let alpha=smooth(c[1],202,137)*smooth(c[0]-c[1],25,59);
      if(v>-30&&v<9){
        // Continue a smooth lock contour across the previous lash mask.
        const signed=a-templeEdge(i,v),over=smooth(signed,-.58,.55);
        if(!over)return;
        const dy=(v+14)*(v+14)<2.9?-2:0;
        const sample=at(full,x+(i?1:-1)*Math.max(0,Math.ceil((3-signed)*s)),y+dy);
        const fresh=sample[3]&&sample[1]<130?sample:darkHair(u,v);
        const col=tint(fresh,c,smooth(signed,1,3)*alpha);
        const seam=tint([97,41,58],col,smooth(signed,.2,1.15));
        return [seam,over*smooth(a,49,41)];
      }
      if(eye(x,y))return;
      return [c,alpha*outside];
    });
  }
  // Preserve original UVs of these ArtMeshes. Remove opaque eye-size
  // fills and feather old undercuts where accessory motion exposes them.
  for(const id of ['fringe','hairFrontL','hairFrontR','earL','earR']){
    const old=src[id];
    const p=new PNG({width:old.width,height:old.height});p.x=old.x;p.y=old.y;
    old.data.copy(p.data);
    const ear=id.startsWith('ear');
    for(let j=0;j<old.height;j++)for(let i=0;i<old.width;i++){
      const x=i+old.x,y=j+old.y;
      const u=(x+.5)/s-cx,v=(y+.5)/s-cy;
      if(v>39)continue;
      const c=at(p,x,y),orig=at(full,x,y);
      if(ear){
        const left=id==='earL';
        const d=root(x,v)[left?0:1];
        const visible=left?v>-78&&u<-15&&u>(cfg.warm?-47:-38):v>-72.4&&u<64&&u>8;
        if(visible&&d>=-.6&&orig[3]){c.set(orig);continue}
        if(visible&&d>=-9&&v>(left?-81:-70)&&v<(left?-52:-38)&&!match(c,orig)){
          const dx=left?0:Math.round((.7-d)*s),dy=left?-Math.round((.7-d)*s):0;
          const sample=at(full,x+dx,y+dy);
          if(orig[3]&&sample[3]&&sample[0]>103&&sample[0]-sample[1]>25){
            c.set(sample);c[3]=byte(255*smooth(d,-9,-5));continue;
          }
        }
      }
      if(!c[3])continue;
      if(eye(x,y)){c.fill(0);continue}
      if(!match(c,orig)){
        // Feather only a few texels past a source boundary. Never
        // repeat the large opaque extrapolations behind moving roots.
        let distance=Infinity,nearest;
        const max=Math.ceil((ear?6:3)*s);
        for(let dy=-max;dy<=max;dy++)for(let dx=-max;dx<=max;dx++){
          const d=dx*dx+dy*dy;
          if(d>=distance||d>max*max)continue;
          const pigment=at(old,x+dx,y+dy);
          if(match(pigment,at(full,x+dx,y+dy))){
            distance=d;nearest=pigment;
          }
        }
        if(!nearest){c.fill(0);continue}
        const alpha=smooth(Math.sqrt(distance)/s,ear?6:3,0);
        if(!ear&&nearest[1]>151)c.set(darkHair(u,v).map(byte));
        else c.set(tint(c,nearest,.62).map(byte));
        c[3]=byte(c[3]*alpha);
      }
      if(!ear&&id!=='fringe'){
        const a=Math.abs(u),left=id.endsWith('L');
        if(v>-28&&v<8){
          const margin=templeEdge(!left,v);
          c[3]=byte(c[3]*smooth(a,margin-.75,margin+.3));
        }
      }
    }
    if(id==='earL'){
      // Remove the crown tuft from the inner edge of the mobile left ear.
      for(let j=0;j<p.height;j++)for(let i=0;i<p.width;i++){
        const x=p.x+i,y=p.y+j,c=at(p,x,y);
        const u=(x+.5)/s-250,v=(y+.5)/s-cy;
        const edge=(cfg.warm?-28:-18)+.27*(v+76);
        const inner=smooth(u,edge+1.5,edge-.6);
        const base=smooth(v,cfg.warm?-54:-60,cfg.warm?-63:-67);
        c[3]=byte(c[3]*Math.max(smooth(v,-79,-89),inner*base));
      }
    }
    if(id==='earR'){
      // Cover the old sunglasses cutout and the turn-side gap from the
      // front illustration. The root is rounded, and remains underneath
      // the crown as the ear pivots independently.
      for(let j=0;j<p.height;j++)for(let i=0;i<p.width;i++){
        const x=p.x+i,y=p.y+j,c=at(p,x,y);
        const u=(x+.5)/s-250,v=(y+.5)/s-cy;
        if(u>=59)continue;
        const top=ramp(u,[7,-62,13,-66,19,-69.2,25,-70.1,30,-70.2,38,-69.5,46,-67.6,59,-63]);
        const bottom=ramp(u,[7,-61,15,-53,23,-49,34,-45.5,45,-42,59,-38]);
        const d=Math.min(v-top,bottom-v,u-8);
        const weight=smooth(u,55,32);
        const surface=clamp(.5+s*d);
        const oldAlpha=c[3]/255;
        let tone=tint([217,125,149],[132,56,83],smooth(v,top+1,bottom));
        tone=tint(tone,[95,45,64],smooth(d,1.15,0)*.85);
        const color=tint(c,tone,Math.max(weight*.7,1-oldAlpha));
        const support=surface*smooth(u,57,40);
        const alpha=mix(Math.max(oldAlpha,support),surface,smooth(u,33,24));
        if(alpha<.5/255)c.fill(0);else put(p,i,j,color,alpha);
      }
    }
    output(id,p,true);
  }
  // The body texture inherited a narrow trace of the source jawline.
  // The first three outfits still use the old torso UVs. Repaint just
  // the region of neck exposed under the mobile jaw, retaining collars.
  if(k!=='D'){
    const [left,right,collar,top]={
      A:[237.1,264.7,205,211],
      B:[235.3,262.7,202,209],
      C:[240.2,267.5,217,213]
    }[k];
    const old=src.body,p=new PNG({width:old.width,height:old.height});
    p.x=old.x;p.y=old.y;
    old.data.copy(p.data);
    for(let j=0;j<p.height;j++)for(let i=0;i<p.width;i++){
      const x=p.x+i+.5,y=p.y+j+.5;
      if(y>collar+48)continue;
      const edge=Math.min(x-left,right-x),dx=x-(left+right)*.5;
      const cap=smooth(y,181,187);
      const exposure=smooth(edge,-.6,.4);
      // Sloping shoulder contour, with a soft underlap behind moving
      // strands. The old wide rectangular pad was visible beside C's neck.
      const a=Math.abs(dx);
      const silhouette=k==='C'
        ?ramp(a,[0,214,14,215,21,220,29,229,41,235,65,249])
        :k==='A'?ramp(a,[0,203,19,204,28,207,33,222,43,231,68,237])
        :ramp(a,[0,200,17,201,26,206,37,211,62,230]);
      const recover=match(at(old,p.x+i,p.y+j),at(full,p.x+i,p.y+j))&&y>=collar-2;
      const keep=Math.max(smooth(y,silhouette-2.5,silhouette+2.5),exposure,recover?1:0)*cap;
      const amount=smooth(y,top,top-2.4)*smooth(edge,-1,.2);
      const fill=tint([205,142,144],[243,205,201],smooth(y,186,220)+.15*Math.abs(dx)/12);
      const neck=tint([92,46,60],fill,smooth(edge,.2,1.9));
      const original=at(p,p.x+i,p.y+j);
      let color=tint(original,neck,amount);
      if(!recover&&k==='C'&&a>12){
        const panel=smooth(a,12,17)*smooth(y,252,237);
        const navy=tint([44,40,62],[81,84,116],smooth(y,216,249));
        color=tint(color,navy,panel);
      }
      put(p,i,j,color,Math.max(original[3]/255,amount));
      p.data[(j*p.width+i)*4+3]=byte(Math.max(original[3],255*amount)*keep);
    }
    output('body',p,true);
    const arm=src.armR,patched=new PNG({width:arm.width,height:arm.height});
    patched.x=arm.x;patched.y=arm.y;
    arm.data.copy(patched.data);
    for(let j=0;j<Math.min(57,arm.height);j++)for(let i=0;i<arm.width;i++){
      const x=arm.x+i,y=arm.y+j,c=at(patched,x,y);
      if(!c[3]||match(c,at(full,x,y)))continue;
      let dist=Infinity;
      for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){
        if(dx*dx+dy*dy>=dist)continue;
        if(match(at(arm,x+dx,y+dy),at(full,x+dx,y+dy)))dist=dx*dx+dy*dy;
      }
      c[3]=byte(c[3]*Math.max(smooth(Math.sqrt(dist),4.5,1),smooth(j,30,52)));
    }
    output('armR',patched,true);
  }
  if(k==='C'){
    // The top edge of the sunglasses used to carry a narrow strip of bangs.
    // Keep the frame and bridge on the headwear mesh when the hair slides.
    const lens=src.accessory, glasses=new PNG({width:lens.width,height:lens.height});
    glasses.x=lens.x;glasses.y=lens.y;
    lens.data.copy(glasses.data);
    const rim=[0,12,3,9,6,7,12,5,23,5,30,6,34,8,36,11,43,11,47,8,52,7,62,8,69,10,74,13,79,19];
    for(let x=0;x<lens.width;x++)for(let y=0;y<lens.height;y++){
      const i=(y*lens.width+x)*4+3;
      const top=ramp(x+.5,rim);
      const keep=smooth(y+.5,top-1.4,top+.35)*smooth(x+.5,1,3);
      glasses.data[i]=byte(glasses.data[i]*keep);
    }
    output('accessory',glasses,true);
  }
  const manifest={width:rig.width,height:rig.height,layers};
  save(path.join(dir,'parts.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log(k, layers.map(l=>l.id+' '+l.w+'x'+l.h).join(', '));
  if(preview)inspect(k,s,rig,full,src,mounted);
}
function inspect(k,s,rig,full,src,mounted){
  const z=k==='D'?3:4,w=Math.round(s*136)*z,h=Math.round(s*134)*z;
  const sheet=new PNG({width:4*w,height:h});
  const names=rig.layers.map(l=>l.id);
  const prefix=names.slice(0,names.indexOf('head'));
  const right=names.slice(names.indexOf('head')+1);
  const ids=[...prefix,'hairShell','skin','nose','browL','browR',
     'lidL','lidR',...right.filter(id=>/^(eye|iris|lash|mouth)/.test(id)),
     'templeL','templeR',...right.filter(id=>!/^(eye|iris|lash|mouth)/.test(id))];
  for(const [column,shift] of [null,-14,0,14].entries()){
    const stack=shift===null?[[full,0]]:ids.map(id=>{
      const f=/^(eye|iris|lash|mouth|nose|brow|lid)/.test(id)?1:id==='skin'?.55:/^(temple|hairFront|fringe|accessory)/.test(id)?.42:0;
      return [mounted[id]||src[id],Math.round(s*f*shift)];
    });
    for(let j=0;j<h/z;j++)for(let i=0;i<w/z;i++){
      const x=Math.round(182*s)+i,y=Math.round((k==='D'?71:80)*s)+j;
      let color=[237,232,237];
      for(const [p,dx] of stack){
        const c=at(p,x-dx,y);
        if(c[3])color=tint(color,c,c[3]/255);
      }
      for(let jj=0;jj<z;jj++)for(let ii=0;ii<z;ii++)put(sheet,i*z+ii+column*w,j*z+jj,color);
    }
  }
  const target=path.join(__dirname,'..','.tools','headart4');
  fs.mkdirSync(target,{recursive:true});
  fs.writeFileSync(path.join(target,k+'preview.png'),PNG.sync.write(sheet));
}
for(const k of outfits.length?outfits:['D','A','B','C'])build(k);

