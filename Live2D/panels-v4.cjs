// Generate aligned, independently drawable D costume parts for the horizontal turn.
// Run node panels-v4.cjs from any directory. Coordinates use D/full.png pixels.
// L/R refer to the screen. Everything outside D/turn is read-only.
const fs=require('node:fs'),path=require('node:path'),{PNG}=require('pngjs')
const root=path.join(__dirname,'D'),dir=path.join(root,'turn')
fs.mkdirSync(dir,{recursive:true})
const load=p=>PNG.sync.read(fs.readFileSync(path.join(root,p)))
const save=(name,im)=>fs.writeFileSync(path.join(dir,name),PNG.sync.write(im))
const full=load('full.png'),{width:W,height:H}=full
const old=Object.fromEntries(require('./D/rig.json').layers.map(p=>[p.id,{...p,im:load(p.file)}]))
const layers=[],sprites={},clip=(a,l=0,h=1)=>Math.max(l,Math.min(h,a))
const mix=(a,b,t)=>{t=clip(t);return a.map((v,k)=>v+((b[k]??255)-v)*t)}
const roll=(a,b,x)=>clip((x-a)/(b-a))
const fx=(a,b,x)=>{const t=roll(a,b,x);return t*t*(3-2*t)}
const rgb=v=>[v>>>16&255,v>>>8&255,v&255,255]
function get(im,x,y) {
  x=Math.round(x); y=Math.round(y)
  if(x<0||x>=im.width||y<0||y>=im.height)return [0,0,0,0]
  const i=(x+im.width*y)*4
  return [im.data[i],im.data[i+1],im.data[i+2],im.data[i+3]]
}
const orig=(x,y)=>get(full,x,y)
const from=(id,x,y)=>{const s=old[id];return get(s.im,x-s.x,y-s.y)}
function put(im,x,y,c,a=1) {
  const i=(y*im.width+x)*4
  for(let k=0;k<3;k++)im.data[i+k]=Math.round(clip(c[k],0,255))
  im.data[i+3]=Math.round(clip((c[3]??255)*a,0,255))
}
// Piecewise interpolation for silhouette and fabric guides, keyed by y.
function line(y,A){
  for(let j=2;j<A.length;j+=2)
    if(y<=A[j])return A[j-1]+(A[j+1]-A[j-1])*roll(A[j-2],A[j],y)
  return A[A.length-1]
}
// Cubic and quadratic paths, with four by four subpixel winding coverage.
function shape(s){
  const a=s.match(/[MLQCZ]|-?\d*\.?\d+/g),pts=[]
  let j=0
  const point=()=>[+a[j++],+a[j++]],add=p=>pts.push(p)
  while(j<a.length){
    const op=a[j++]
    if(op==='Z')break
    if(op==='M'||op==='L'){add(point());continue}
    if(op!=='C'&&op!=='Q')throw Error('Invalid path at '+a.slice(j-3,j+5))
    const start=pts.at(-1),b=point(),c=point(),d=op==='C'?point():null
    for(let i=1;i<=32;i++){
      const t=i/32,u=1-t
      add([0,1].map(k=>d?u**3*start[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t**3*d[k]:u*u*start[k]+2*u*t*b[k]+t*t*c[k]))
    }
  }
  const x0=Math.floor(Math.min(...pts.map(p=>p[0]))), x1=Math.ceil(Math.max(...pts.map(p=>p[0])))
  const y0=Math.floor(Math.min(...pts.map(p=>p[1]))), y1=Math.ceil(Math.max(...pts.map(p=>p[1])))
  const w=x1-x0,h=y1-y0, m=new Uint8Array(w*h),L=[],R=[],T=[],B=[]
  for(let r=0;r<4*h;r++){
    const y=y0+(r+.5)/4,xx=[]
    for(let i=0;i<pts.length;i++){
      const [ax,ay]=pts[i],[bx,by]=pts[(i+1)%pts.length]
      if((ay>y)!==(by>y))xx.push(ax+(y-ay)*(bx-ax)/(by-ay))
    }
    xx.sort((a,b)=>a-b)
    for(let i=0;i<xx.length;i+=2){
      for(let q=Math.ceil(4*xx[i]-.5);q<4*xx[i+1]-.5;q++)
        m[(r>>2)*w+(q>>2)-x0]++
    }
  }
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    if(!m[(y-y0)*w+x-x0])continue
    if(L[y]==null)L[y]=x
    R[y]=x
    if(T[x]==null)T[x]=y
    B[x]=y
  }
  return {x0,y0,x1,y1,L,R,T,B,at:(x,y)=>x<x0||x>=x1||y<y0||y>=y1?0:m[(y-y0)*w+x-x0]/16}
}
function layer(id,mask,paint){
  let m=typeof mask==='string'?shape(mask):mask
  const x=m.x0-2,y=m.y0-2,w=m.x1-x+2,h=m.y1-y+2
  const im=new PNG({width:w,height:h})
  for(let v=m.y0;v<m.y1;v++)for(let u=m.L[v];u<=m.R[v];u++){
    const a=m.at(u,v); if(!a)continue
    const c=paint(u,v,m,orig(u,v))
    if(c)put(im,u-x,v-y,c,a)
  }
  const desc={id,file:id+'.png',x,y,w,h}
  save(desc.file,im); layers.push(desc); sprites[id]={...desc,im}
}
const ink=rgb(0x7d374f),shadow=rgb(0xe7a6a2),skin=rgb(0xfee1dd)
function skinShade(x,y,m,edge=.92,col=skin){
  const l=x-m.L[y]+m.at(m.L[y],y)-.68,r=m.R[y]-x+m.at(m.R[y],y)-.68,d=Math.min(l,r)
  const c=mix(col,shadow,.62*fx(19,0,d))
  return mix(c,ink,edge*fx(1.7,.08,d))
}
// All hidden cloth is rebuilt as lengths of the chiffon, graduating between
// dark violet occlusion, pale ridges and warm translucent inner folds.
function fabric(x,y,r,sh=0){
  const u=r?x:745-x
  const q=u-y*.22+6*Math.sin((y+u*.9)*.022)
  const f=.5+.27*Math.cos(q*.18)+.12*Math.cos(q*.09)+.08*Math.sin(q*.44)
  const v=mix(rgb(0xd1bccf),rgb(0xfffbfb),f)
  return mix(v,rgb(0x9c7796),sh)
}
const foreL=shape('M246 534 Q270 538 239.5 609 C232.5 647 210 665 192 710 L188 728 L165 738 Q163 721 177 692 Q190 652 204 622 Q222 561 246 534Z')
const foreR=shape('M501 531 Q512 528 521 588 Q530 605 538 621 Q550 652 561 689 L541 704 C529 679 511 647 503 628 Q491 597 483 553 Q485 535 501 531Z')
const backL=shape('M252 426 C285 426 372 410 437 413 Q441 472 441 560 C440 620 422 727 424 784 C384 788 328 790 305 783 L282 805 Q263 806 243 793 L243 783 Q224 779 216 770 L220 755 Q193 743 201 732 Q215 703 220 694 Q186 674 174 671 Q156 663 162 654 L170 640 L155 614 Q177 585 201 562 L189 554 Q258 498 252 426Z')
const backR=shape('M494 429 Q460 414 404 414 Q371 511 389 568 Q413 703 417 783 Q439 786 451 780 L467 805 Q480 803 493 793 Q502 790 499 781 Q520 775 524 765 Q522 740 510 715 Q523 712 531 692 L568 672 Q586 658 581 646 L572 633 Q583 621 581 608 L546 569 Q564 554 541 541 Q496 498 494 429Z')
function backing(r){
  const front=r?foreR:foreL
  layer('sleeveBack'+(r?'R':'L'),r?backR:backL,(x,y,m,c)=>{
    const d=r?m.R[y]-x:x-m.L[y],inside=r?x-m.L[y]:m.R[y]-x
    const k=r?line(y,[430,461,520,445,560,452,600,459,641,470,680,476,740,480,804,474]):line(y,[424,269,500,276,580,262,635,260,675,246,695,260,752,258,805,267])
    const visible=r?x-k:k-x
    const depth=fx(4,-52,visible)
    let col=fabric(x,y,r,depth*(.58+.15*Math.sin(.07*x+.86*Math.sin(y*.05)))+.2*fx(20,0,inside))
    if(y<558&&visible<2){
      const fold=fx(3,-23,visible)
      const wave=.42+.25*Math.sin(.36*x+.03*y)+.1*Math.sin(.22*x-.04*y)
      col=mix(col,mix(rgb(0x9d7793),rgb(0xc5a1ba),wave),fold*fx(558,532,y))
    }
    if(y>774&&visible<-10)col=mix(col,rgb(0xfaf0fe),fx(3,.5,m.B[x]-y))
    if(y>788||y>740&&d<=2) col=mix(col,rgb(0xf8e8ff),fx(2.8,.4,d))
    const arm=x>=front.L[y]-7&&x<=front.R[y]+7
    if(!arm&&visible>=0&&y>558&&c[3]===255&&c[2]>c[0]-15&&c[2]>145&&!(r&&y>667&&x>520))col=mix(col,c,fx(0,5,visible)*fx(562,570,y))
    return col
  })
}
backing(false);backing(true)

// Original leg textures from the lower thigh down, excluding stray hair, skirt
// fringes, the side laces, and the matte originally padded across both thighs.
const legL=shape('M259 697 Q271 636 319 638 C373 642 367 683 366 717 Q371 754 365 797 Q359 848 356 882 L365 883 L394 925 L394 1180 L360 1228 L360 1446 L245 1446 L246 912 L270 883 L285 882 Q275 839 270 811 Q254 737 259 697Z')
const legR=shape('M385 710 Q381 642 426 640 Q470 639 476 690 Q484 745 474 797 Q464 846 456 882 L473 883 L486 910 L488 1450 L380 1450 L380 1230 L350 1206 L350 927 L377 883 L388 882 Q388 844 383 800 Q377 738 385 710Z')
for(const r of [false,true]){
  const side=r?'R':'L',id='leg'+side
  layer('thigh'+side,r?legR:legL,(x,y,m,c)=>{
    if(y>=882)return from(id,x,y)
    let s=skinShade(x,y,m)
    s=mix(s,rgb(0xe2a39f),.57*fx(727,681,y)*fx(0,4,Math.min(x-m.L[y],m.R[y]-x)))
    if(!r&&y<840){
      const a=line(y,[680,275,772,274,795,284,830,287]),b=y<725?321:308
      if(x>a&&x<b){
        const l=orig(a,y),p=orig(b,y)
        c=mix(l,p,(x-a)/(b-a))
      }
    }
    const safe=c[0]>c[1]&&c[2]<c[1]+11&&c[0]>160
    const border=Math.min(x-m.L[y],m.R[y]-x)
    if(y>875&&border<6)s=mix(s,orig(x,y),fx(875,882,y))
    return mix(s,c,fx(673,706,y)*fx(0,4,border)*(safe?1:0))
  })
}
const shoulderL=shape('M261 430 C268 396 260 356 285 345 C301 337 329 340 348 331 Q363 324 385 333 C383 353 358 364 335 382 Q315 398 301 449 L292 466 L262 454Z')
const shoulderR=shape('M371 336 Q387 322 406 329 C422 336 451 331 467 343 C484 354 481 401 488 443 L458 462 Q454 418 431 391 C417 369 389 366 371 336Z')
for(const r of [false,true]){
  layer('shoulder'+(r?'R':'L'),r?shoulderR:shoulderL,(x,y,m,c)=>{
    const outer=r?m.R[y]-x:x-m.L[y],up=y-m.T[x]
    const bx=r?x:747-x
    const distance=Math.min(outer,up)
    let s=mix(rgb(0xfee3de),rgb(0xf8b9b5),.68*fx(10,0,distance))
    const crease=454+.064*(y-370)+.11*Math.max(0,384-y)
    s=mix(s,rgb(0xcd7376),fx(10,0,Math.abs(bx-crease))*.35*fx(363,382,y)*fx(429,395,y))
    s=mix(s,ink,.87*fx(1.85,.05,distance)*fx(395,425,bx))
    const safe=c[0]>184&&c[0]-c[1]>7&&c[1]>150&&c[2]<c[1]+6
    const limit=r?line(y,[338,437,360,441,397,460,429,466]):line(y,[338,283,381,279,429,272])
    const v=fx(-1,7,r?x-limit:limit-x)*fx(432,426,y)
    return mix(s,c,v*(safe?1:0)*fx(0,2,distance))
  })
}
const neckMask=shape('M356 254 Q372 250 400 254 C400 294 394 315 411 328 L420 343 Q377 374 334 344 Q357 326 356 307Z')
layer('neck',neckMask,(x,y,m,c)=>{
  const side=Math.min(x-m.L[y],m.R[y]-x)
  let s=skinShade(x,y,m,.9,mix(rgb(0xe4a8a4),skin,fx(300,331,y)))
  return mix(s,c,fx(300,306,y)*fx(327,320,y)*fx(0,4,side))
})
const waistMask=shape('M307 424 Q373 397 450 422 C438 463 429 498 436 521 C447 553 466 591 467 636 L275 641 C281 591 304 556 319 521 C327 498 316 470 307 424Z')
const chestMask=shape('M350 322 Q374 339 404 321 L414 328 Q421 346 435 375 C456 402 468 429 444 452 Q403 464 317 457 C295 441 307 403 328 376 L344 330Z')
const star=shape('M349 322 Q353 340 378 342 Q405 339 405 321 L409 326 Q406 338 391 358 Q388 362 383 363 L384 373 L386 384 L382 400 L378 400 L374 385 L377 373 L376 364 L368 361 Q351 340 347 326Z')
const swim=shape('M346 324 L333 377 Q345 388 362 396 L382 411 Q399 398 427 377 L405 323 L411 327 L433 378 C457 402 464 430 447 447 L443 460 C416 459 398 452 382 443 Q351 459 316 460 L313 447 Q295 426 327 380 L342 328Z')
const knot=shape('M376 434 Q380 432 388 435 L390 445 Q418 463 414 504 C399 486 382 495 382 452 L378 453 C376 494 358 484 345 504 Q344 464 373 446Z')
function baseSkin(x,y,m){
  const edge=Math.min(m.R[y]-x,x-m.L[y])
  const d=Math.abs(x-379)
  const s=mix(skin,rgb(0xfce9e4),fx(45,0,d)*.41)
  return skinShade(x,y,m,fx(336,349,y)*.86,s)
}
layer('waist',waistMask,(x,y,m,c)=>{
  const d=Math.min(m.R[y]-x,x-m.L[y])
  let s=baseSkin(x,y,m)
  s=mix(s,rgb(0xd59093),.47*fx(476,449,y)*fx(1,5,d))
  const clear=x>line(y,[460,321,500,325,530,316,570,304,590,282])&&x<line(y,[455,445,492,433,515,434,566,450,605,457])
  let opacity=fx(0,3,d)*fx(451,465,y)*fx(line(x,[279,599,345,617,412,622,460,610])+1,line(x,[279,599,345,617,412,622,460,610])-1,y)
  if(y<511){
    const wing=Math.abs(x-380)
    const hidden=fx(wing-6,wing+3,line(y,[444,13,466,32,492,38,506,39]))*fx(511,498,y)
    opacity*=1-hidden
  }
  const belt=line(x,[278,598,307,607,362,619,400,620,444,615,462,610])
  opacity*=fx(belt,belt-4,y)
  if(y<461)opacity*=1-swim.at(x,y)
  return mix(s,c,clear?opacity:0)
})
layer('chest',chestMask,(x,y,m,c)=>{
  const d=Math.min(m.R[y]-x,x-m.L[y])
  const hidden=swim.at(x,y)||star.at(x,y)||star.at(x+2,y)||star.at(x-2,y)||y<343||Math.abs(x-379)<9&&y<404
  return mix(baseSkin(x,y,m),c,hidden?0:fx(5,10,d)*fx(413,400,y)*fx(322,332,y))
})
layer('swim',swim,(x,y,m,c)=>{
  // Left cup under the braid is reconstructed from the corresponding right cup.
  const u=762-x,limit=line(y,[324,346,370,333,390,326,406,316,421,307,455,316])
  if(x<340){
    const mirror=orig(u,y)
    if(y>384&&mirror[2]>=mirror[0]-7&&mirror[2]>65&&mirror[0]-mirror[1]<22)
      c=mix(c,mirror,fx(limit+3,limit-3,x))
    if(y<384&&c[0]-c[1]>28) c=mix(rgb(0x353458),rgb(0x7878a3),fx(0,2,Math.min(x-m.L[y],m.R[y]-x)))
  }
  return c
})
layer('pendant',star,(x,y,m,c)=>c)
layer('knot',knot,(x,y,m,c)=>c)

const shorts=shape('M279 599 C337 618 407 630 464 607 Q474 628 475 648 Q483 663 491 680 C473 694 455 706 437 702 L436 696 Q412 705 381 715 Q377 712 380 701 Q376 695 372 700 Q378 710 373 715 Q350 710 328 703 L327 695 L291 689 Q273 697 266 698 Q250 696 243 682 L258 669 Q253 649 266 642Z')
layer('shorts',shorts,(x,y,m,c)=>{
  const t=y-m.T[x],b=m.B[x]-y
  const d=Math.min(m.R[y]-x,x-m.L[y],t,b)
  let s=mix(rgb(0x35345a),rgb(0x666a96),.42+.35*Math.cos(x*.21-y*.043)+.16*Math.sin(x*.38))
  const cord=y-line(x,[272,604,300,615,327,623,349,628,390,630,420,629,445,626,464,621])
  if(Math.abs(cord)<4.5)s=mix(rgb(0xbb377a),rgb(0xf888ad),.5+.4*Math.cos(x*.74+cord*.55))
  s=mix(s,rgb(0x251d3a),fx(2,0,d))
  if(x<351){
    const u=750-x
    const other=orig(u,y)
    if(u>=397&&u<=450&&cord>5)s=mix(s,other,fx(5,10,cord)*fx(451,442,u))
    if(cord>6&&x<311&&x>253){
      const tex=orig(404+((x+21)%39),y+2)
      if(tex[1]<140&&tex[0]<tex[2])s=mix(s,tex,fx(9,20,cord)*fx(255,267,x)*fx(310,296,x)*fx(0,5,d))
    }
    if(x<343&&cord>3&&x>269){
      const inner=260+.95*(x-256),u=clip(746-inner,403,455)
      const tex=orig(u,y+2)
      if(tex[0]-tex[1]<30&&tex[2]>tex[1]&&tex[1]<143)s=mix(s,tex,.83*fx(4,15,cord)*fx(0,8,d))
      return mix(s,c,fx(323,343,x)*fx(652,663,y))
    }
    if(c[0]>c[1]+15&&cord>3)return s
  }
  if(x>446&&x>line(y,[607,456,650,457,664,474,696,473])){
    const sample=orig(430+(x-448)*.43,y)
    if(sample[0]<sample[1]+14&&sample[1]<150)s=mix(s,sample,.75*fx(0,6,d))
    return s
  }
  if(c[0]>c[2]+28||c[1]>160&&cord>5)return s
  if(t<=2&&c[1]>122)return s
  return c
})
const frontL=shape('M237 432 Q246 424 262 428 Q273 435 283 434 Q287 460 302 533 C307 547 263 554 282 572 C294 590 280 602 275 608 Q284 617 277 630 Q266 646 244 657 Q257 636 264 626 Q253 613 232 603 Q220 598 216 596 Q207 625 200 627 Q175 633 154 615 Q164 601 200 569 L187 551 L212 520 Q205 503 230 498 L238 499 L220 468 L236 442Z')
const frontR=shape('M458 430 Q477 426 504 430 L509 435 L508 452 L520 469 L508 496 Q535 498 530 517 L526 519 L556 553 L547 567 L582 608 Q564 630 534 619 Q530 604 520 589 Q496 588 484 605 Q500 619 495 624 Q466 642 464 649 L502 677 Q465 664 459 652 L454 609 L444 543 L453 481Z')
for(const r of [false,true]){
  const side=r?'R':'L',arm='arm'+side
  layer('forearm'+side,r?foreR:foreL,(x,y,m,c)=>{
    const edge=Math.min(x-m.L[y],m.R[y]-x)
    const safe=c[0]>175&&c[1]<c[0]-9&&c[2]<c[1]+4
    const q=fx(0,5,edge)
    let s=skinShade(x,y,m,.82,rgb(0xffe4e0))
    const stripe=r?y-604+.31*(x-507):y-613-.39*(x-229)
    s=mix(s,rgb(0xe6a09b),fx(2,-1,stripe)*.4*fx(1,6,edge))
    return mix(s,c,safe?q*fx(584,603,y)*fx(r?690:727,r?673:718,y):0)
  })
  const wrist=r?'M522 688 Q525 678 539 681 Q549 670 557 675 Q568 668 576 674 Q587 682 577 699 Q575 705 561 703 Q555 712 548 708 Q536 719 525 711 Q518 701 522 688Z':'M162 726 L192 717 L195 723 L162 734Z'
  layer('wrist'+side,wrist,(x,y)=>from(arm,x,y))
  const hand=r?'M547 698 L565 693 Q575 726 587 759 L588 829 L551 828 L543 761Z':'M166 725 L189 719 L194 756 L189 834 L155 834 L154 766Z'
  layer('hand'+side,hand,(x,y)=>{
    const c=from(arm,x,y)
    if(!r&&x<line(y,[801,155,807,158,815,163,827,172]))return null
    if(r&&y<710&&y<line(x,[544,709,553,700,561,702,567,699,571,701]))return null
    return c
  })
  layer('sleeveFront'+side,r?frontR:frontL,(x,y,m,c)=>{
    if(!r&&x>250){
      const edge=m.R[y]-x,q=fx(253,266,x)
      const bow=y>=499&&y<526&&x<268
      if(!bow){
        const fold=orig(746-x,y)
        let v=fabric(x,y,false)
        if(fold[1]>135&&fold[0]<fold[2]+13)v=mix(v,fold,.86)
        if(y>512)v=mix(v,rgb(0xccb9ef),.76*fx(3.4,.65,edge))
        v=mix(v,rgb(0x956aa2),.52*fx(1.5,0,edge))
        c=mix(c,v,q)
      }
    }
    if(r&&x>520&&y>530&&y<607&&c[1]<122)c=fabric(x,y,true)
    if(r&&x<452&&y<538&&c[1]<135)c=fabric(x,y,true)
    if(r&&x<464&&y>608&&c[1]<142)c=fabric(x,y,true)
    if(r&&x>464&&y>645&&c[1]<112)c=fabric(x,y,true)
    if(r&&y>613&&x>480&&x<534&&c[2]<c[0]-17)c=fabric(x,y,true)
    if(r&&x>520&&y>519&&c[0]>c[2]+22)c=fabric(x,y,true)
    return c
  })
}
const manifest={width:W,height:H,layers}
fs.writeFileSync(path.join(dir,'parts.json'),JSON.stringify(manifest,null,2)+'\n')
if(process.argv.includes('--qa')){
  const out=new PNG({width:1620,height:710})
  for(let i=0;i<out.data.length;i+=4)out.data.writeUInt32BE(0xf6f0ebff,i)
  for(const [idx,dir] of [0,-1,1].entries()){
    const draw=(id,offset=0)=>{
      const layer=sprites[id]||old[id]
      const {x,y,w,h,im}=layer
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const X=x+i-102+offset,Y=y+j-192
        if(X<0||Y<0||X>=540||Y>=710)continue
        const source=get(im,i,j)
        if(!source[3])continue
        const f=source[3]/255,col=mix(get(out,X+idx*540,Y),source,f)
        col[3]=255
        put(out,X+idx*540,Y,col)
      }
    }
    if(idx===0){draw('hairBackL');draw('hairBackR')}
    for(const p of layers){
      const d=/forearm|shoulder|sleeve|wrist|hand/.test(p.id)?0:/thigh|shorts/.test(p.id)?10:32
      draw(p.id,d*dir)
    }
    draw('tie',dir*10)
    if(idx===0){for(const id of ['head','fringe','hairFrontL','hairFrontR','accessory','eyeL','eyeR','irisL','irisR','lashL','lashR','mouth'])draw(id)}
  }
  save('preview.png',out)
}

