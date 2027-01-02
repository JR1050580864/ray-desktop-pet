'use strict'
const {part,read,write,mix,split,clamp}=require('../Amiya/face.cjs').tools

// Columns are gaze X/Y, pitch/roll, brow, actor's left/right aperture, smile.
// The near hand never changes the meaning of the wink: his right eye closes.
const poses={
  laugh:[0,0,3,1,.30,0,0,.96],
  surprise:[.02,.11,2,-1,.83,1.25,1.25,-.06],
  concern:[.02,-.52,-4,0,.28,.78,.78,-.78],
  easySmile:[-.12,.16,3,1,.08,.98,.98,.56],
  wink:[.05,.08,2,-5,.30,.98,0,.89],
  alert:[.96,.09,0,1,-.59,.91,.91,-.55],
  confident:[-.24,.21,4,1,-.24,.95,.95,.83],
  remembrance:[-.38,-.78,-8,-2,.07,.51,.51,-.49],
  rally:[.68,.11,3,2,-.77,1.13,1.13,-.38],
  relaxed:[-.35,.36,5,-1,.04,.64,.64,.42],
  yawn:[0,.14,8,1,-.21,0,0,-.07],
  sheepish:[.91,.04,-1,3,.29,.85,.85,.61]
}

// Measurements from the actual colour plates, in unpadded pixel coordinates.
// Iris ellipse and slope. Lid knots: x, outer upper rim, sclera top, sclera
// bottom, outer lower rim. The separate brow stops at the fringe.
const atlas={
  A1:[
    [[464.3,263.3,4.6,5,-.245],
     [[449,266,267,267,268],[452,262,267,267,269],[455,259.8,264,267.7,270],
      [460,258.4,262,267.2,269.5],[465,257.5,261,266.7,268],[469,257.6,260.9,265,267],
      [473,259,262,263.6,265.5],[476,261,264,264,265]],
     [[446,256,259],[451,251.8,258],[461,252,258],[468,251,258],[472,252.7,258],[476,256,258]]],
    [[507.7,254.2,4.65,5,-.235],
     [[496,256,259,259,260],[499,251,256,258.5,260],[503,249.6,253,257.7,259.5],
      [509,248.8,251.8,256.6,258.6],[515,248.6,251.4,255,257.2],
      [518,248.7,251.4,253.8,255.6],[522,249,251,251,252.6]],
     [[490,250,254],[496,246.5,253],[501,245,250.5],[506,242,246.7],[513,241,244],[516,241,243]]]
  ],
  A2:[
    [[601.1,190.8,4.05,4.85,-.45],
     [[593,191.5,195,195,196],[595,188.5,193,195.1,197],[599,185,190.1,194.4,196],
      [603,184.4,187.9,192.3,194],[607,184.6,187,190.7,192.6],[611,185,187,187,189]],
     [[589,185.3,188],[594,181.6,186],[599,180.2,184.5],[605,179.7,184.6],[610,181,184.6],[612,182.5,184]]],
    [[636.5,173.5,4.4,5,-.31],
     [[628,175,178,178,179],[630,172,176.7,178.2,180],[635,168.9,173,178,179.1],
      [640,168.2,171.5,176,178],[645,168.2,171.3,174.5,176.5],[649,168.6,171.4,173.7,175],
      [653,169,171,171,172.5],[656,169,170,170,171.5]],
     [[621,172,175],[626,167.4,174],[633,164,170],[640,161.1,164.9],[645,161,163.8],[649,162,164.4]]]
  ],
  B1:[
    [[969.2,211.6,4.4,5.4,-.53],
     [[957,215,218,218,219],[960,210.6,217.3,218,220],[964,206.8,213.3,217,219],
      [968,204.4,210.3,215.5,217.5],[973,203.6,208.7,212.8,214.6],[977,204.6,208.4,211,213.1],
      [979,205.8,209,209,211]],
     [[952,206.2,210],[955,200,208],[961,197.8,204],[970,195.8,202.6],[974,196,203],[977,199,204.1]]],
    [[1013.3,191.2,5,5.4,-.32],
     [[1001,193,197,197,198],[1004,189,195,196.5,198],[1008,186,192.1,195.7,197.5],
      [1013,184.8,190,194.9,196.5],[1018,183.5,189,193.4,195],[1023,184,188.5,192,193.8],
      [1026,184.2,188.2,190,192],[1031,185,187.6,187.6,189]],
     [[990,187,193],[995,183,190.3],[1001,180.8,188],[1009,176.6,182.3],
      [1015,174.5,178.9],[1019,175,178.2],[1022,175,177.5]]]
  ]
}

function knot(rows,x) {
  for(let j=1;j<rows.length;j++)if(x<=rows[j][0]){
    const a=rows[j-1],b=rows[j]
    return mix(a,b,clamp((x-a[0])/(b[0]-a[0])))
  }
  return rows.at(-1)
}
// Interpolate the skin from all four sides of each cut. A vertical stretch
// alone would carry stripes from the fringe and chin shadow into the face.
function skin(src,curves) {
  const x0=Math.min(...curves.map(c=>c[0][0]))-1
  const x1=Math.max(...curves.map(c=>c.at(-1)[0]))+1
  const y0=Math.floor(Math.min(...curves.flat().map(c=>c[1])))-1
  const y1=Math.ceil(Math.max(...curves.flat().map(c=>c.at(-1))))+1
  const stride=x1-x0,field=[],mask=[]
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const inside=curves.some(c=>{
      if(x<c[0][0]||x>=c.at(-1)[0])return false
      const row=knot(c,x+.5)
      return y>=Math.floor(row[1])&&y<row.at(-1)
    })
    if(inside)mask.push(field.length)
    field.push(read(src,x,y))
  }
  for(let n=0;n<42;n++)for(const j of mask)for(let k=0;k<3;k++){
    const avg=(field[j-1][k]+field[j+1][k]+field[j-stride][k]+field[j+stride][k])*.25
    field[j][k]+=1.45*(avg-field[j][k])
  }
  return (x,y)=>field[x-x0+stride*(y-y0)]
}
function separateEye(src,[iris,lids,brows],side){
  const [cx,cy,rx,ry,slope]=iris,dir=side==='L'?-1:1
  const suffix=dir<0?' right':' left'
  const x0=Math.min(lids[0][0],brows[0][0])-2,y0=Math.floor(cy)-23
  const width=Math.max(lids.at(-1)[0],brows.at(-1)[0])+2-x0
  const box=(prefix,name,extra=false)=>part(prefix+side,name+suffix,x0,y0,width,40,extra)
  const white=box('eye','eyewhite'),native=box('iris','irides'),disk=box('disk','full iris',true)
  const lash=box('lash','eyelash'),lid=box('lid','closed eyelid',true),brow=box('brow','eyebrow')
  const ground=skin(src,[brows,lids])
  for(let x=brows[0][0];x<brows.at(-1)[0];x++){
    const [,top,bottom]=knot(brows,x+.5)
    for(let y=Math.floor(top);y<bottom;y++){
      const orig=read(src,x,y)
      const k=clamp(Math.min(y+1-top,bottom-y))
      const bg=mix(orig,ground(x,y),k)
      split(brow,x,y,orig,bg)
      write(src,x,y,bg)
    }
  }
  const a=lids[0][0],b=lids.at(-1)[0],mid=(b+a)*.5
  for(let x=a;x<b;x++){
    const [,top,upper,lower,bottom]=knot(lids,x+.5)
    const u=x+.5-cx,rad=(x+.5-mid)/((b-a)/2)
    const close=cy+.4*ry+u*slope+1.05-2.1*rad*rad
    for(let y=y0;y<y0+40;y++){
      const v=y+.5
      const t=clamp((1-Math.abs(rad))*5)
      write(lid,x,y,[60,29,25],clamp(1.62+.27*dir*rad-Math.abs(v-close))*t)
      const orig=read(src,x,y),r=Math.hypot(u/rx,(v-cy)/ry)
      const opacity=clamp(.65+(1-r)*rx)
      // Preserve the visible iris and extend its dark limbus under the
      // eyelids. Only the runtime disk travels. Native iris is for PSD2Live.
      const outside=clamp(Math.max(upper-v+.65,v-lower+.35))
      const pigment=mix(orig,[81,38,25],outside)
      if(opacity)write(disk,x,y,pigment,opacity)
      if(v<top-.5||v>bottom+.5)continue
      const field=ground(x,y)
      const clean=mix(orig,field,clamp(Math.min(v-top+.5,bottom-v+.5)))
      write(src,x,y,clean)
      const opening=clamp(Math.min(v-upper+.55,lower-v+.55))*clamp(lower-upper)
      let under=clean
      if(opening){
        const paint=mix([254,236,218],[190,142,127],clamp((upper+2.8-v)/3.4))
        const backing=mix(orig,paint,clamp((1.4-r)*5))
        write(white,x,y,backing,opening)
        under=mix(clean,backing,opening)
        if(opacity){
          write(native,x,y,pigment,opacity*opening)
          under=mix(under,pigment,opacity*opening)
        }
      }
      // Avoid a stationary dark ring when the iris leaves its rest position.
      if(r<1.32&&v>upper+.1&&v<lower+.5)continue
      split(lash,x,y,orig,under)
    }
  }
  return [white,native,disk,lash,lid,brow]
}

// Mouth centre, tilt, local bounds and intended width. These are per pose:
// the six source heads are not centred on exact 512-pixel boundaries.
const lips={
  A1:[[491.4,295.5,38,5,-.236],[
    [294,291,-.05,66,32,39],[773,295,0,27,18,14],[1260,312,0,45,10,30],
    [267,770,-.223,55,12,37],[784,778,-.32,63,23,39],[1289,807,-.19,45,9,31]]],
  A2:[[629.6,211.1,35,9,-.34],[
    [294,291,-.05,66,33,35],[773,295,0,27,19,14],[1259,312,0,46,10,27],
    [265,765,-.282,63,15,35],[757,819,-.15,47,10,28],[1303,796,.21,51,44,27]]],
  B1:[[999.5,237.2,45,9,-.368],[
    [285,290,-.078,79,38,47],[779,295,0,27,19,16],[1289,329,0,58,11,35],
    [247,776,-.16,72,14,44],[785,766,0,53,68,26],[1315,824,-.173,76,27,44]]]
}
function sample(sheet,x,y){
  const i=Math.floor(x),j=Math.floor(y)
  return mix(mix(read(sheet,i,j),read(sheet,i+1,j),x-i),mix(read(sheet,i,j+1),read(sheet,i+1,j+1),x-i),y-j)
}
function mouths(id,src,sheet,keys){
  const [[cx,cy,width,height,angle],marks]=lips[id],cos=Math.cos(angle),sin=Math.sin(angle)
  const ox=Math.floor(cx)-32,oy=Math.floor(cy)-28
  const regular=part('mouth','mouth close',ox,oy,65,57)
  const bounds=[Math.floor(cx-width/2)-1,Math.ceil(cx+width/2)+1].map(x=>{
    const center=cy+Math.tan(angle)*(x-cx)
    return [x,center-height/2-.55,center+height/2+.55]
  })
  const ground=skin(src,[bounds])
  for(let x=bounds[0][0];x<bounds[1][0];x++){
    const [,top,bottom]=knot(bounds,x+.5)
    for(let y=Math.floor(top);y<bottom;y++){
      const ink=read(src,x,y),bg=ground(x,y)
      if(Math.max(...ink.map((k,i)=>Math.abs(k-bg[i])))<3)continue
      split(regular,x,y,ink,bg)
      write(src,x,y,bg)
    }
  }
  return [regular,...keys.map((key,n)=>{
    const [sx,sy,rot,w,h,target]=marks[n],sc=w/target
    const layer=part('lip_'+key,key,ox,oy,65,57,true)
    const ref=(x,y)=>sample(sheet,sx+x*Math.cos(rot)-y*Math.sin(rot)-.5,sy+x*Math.sin(rot)+y*Math.cos(rot)-.5)
    for(let x=ox;x<ox+65;x++)for(let y=oy;y<oy+57;y++){
      const dx=x+.5-cx,dy=y+.5-cy,u=(dx*cos+dy*sin)*sc,v=(dy*cos-dx*sin)*sc
      if(Math.abs(u)>=w/2||Math.abs(v)>=h/2)continue
      const pigment=ref(u,v)
      const plane=mix(ref(u,-h/2-.5),ref(u,h/2+.5),clamp(.5+v/(h+1)))
      const difference=Math.max(...pigment.map((k,i)=>Math.abs(plane[i]-k)))
      const a=clamp((difference-4)/14)*clamp(Math.min(w/2-Math.abs(u),h/2-Math.abs(v)))
      if(a>0)write(layer,x,y,pigment,a)
    }
    return layer
  })]
}
function cheeks(f){
  const [[xL,yL],[xR,yR]]=f.eyes
  const x0=Math.floor(xL)-25,y0=Math.floor(yR)-4
  const t=part('blush','cheeks',x0,y0,Math.ceil(xR-xL)+51,Math.ceil(yL-yR)+42,true)
  const theta=Math.atan2(yR-yL,xR-xL),a=Math.cos(theta),b=Math.sin(theta)
  for(const [x,y,,h] of f.eyes)for(let j=y0;j<y0+t.h;j++)for(let i=x0;i<x0+t.w;i++){
    const dx=i+.5-x,dy=j+.5-y
    const q=Math.hypot((a*dx+b*dy)/(h*1.75),(-b*dx+a*dy-h*1.35)/(h*.93))
    if(q<1)write(t,i,j,[245,67,53],.43*(1-q*q)**2)
  }
  return t
}
function facial(id,src,f,sheet,keys){
  if(!atlas[id]||sheet.width!==1536||sheet.height!==1024||keys.length!==6||keys.some(k=>!poses[k]))throw Error('Unexpected Humus expression sheet: '+id)
  f.eyes=atlas[id].map(([[x,y,rx,ry,slope],rows])=>[x,y,rows.at(-1)[0]-rows[0][0],2*ry,rx,ry,rows[0][0],rows.at(-1)[0],slope])
  f.mouth=[...lips[id][0]]
  return [cheeks(f),...separateEye(src,atlas[id][0],'L'),...separateEye(src,atlas[id][1],'R'),...mouths(id,src,sheet,keys)]
}
module.exports={poses,facial}
