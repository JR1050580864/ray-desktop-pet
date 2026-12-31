// E fifth portrait, native pixel centres (before the crop). The four paths
// trace the painted line, not the first pixel that survived a colour key.
// Each column runs from the shorts to the top of the sock, screen left to right.
'use strict'
const lines = [
  [718,391.0,501.2,520.8,630.5],
  [725,391.1,500.7,520.6,630.3],
  [730,391.2,500.3,520.7,629.8],
  [744,392.6,499.8,520.2,627.3],
  [750,393.3,499.1,520.3,626.1],
  [753,391.2,499.0,520.3,625.5], // upper strap
  [758,391.1,499.7,520.4,624.5],
  [766,392.0,499.0,520.8,623.0],
  [769,393.0,498.8,520.9,622.3],
  [772,395.3,498.4,521.0,621.5],
  [775,395.7,496.8,521.1,620.6],
  [783,396.8,496.6,521.5,618.6],
  [791,398.7,495.9,522.0,616.6],
  [794,397.0,495.8,522.1,615.7], // lower strap
  [798,396.7,496.3,522.3,614.6],
  [805,397.8,495.9,522.9,612.8],
  [812,400.0,495.3,523.6,610.9],
  [815,403.0,495.0,523.9,610.0],
  [821,404.5,494.8,524.4,608.3],
  [830,407.0,494.3,525.0,605.9],
  [846,411.6,492.7,526.1,601.9],
  [866,417.5,491.1,527.1,597.0],
  [882,422.1,490.6,527.5,593.4],
  [900,427.0,491.1,527.2,589.8],
  [920,431.4,493.5,526.2,586.7],
  [932,433.2,495.2,525.4,585.8],
  [945,434.2,496.4,524.9,585.5],
  [953,434.3,496.1,525.4,586.0],
  [964,433.8,494.6,527.1,587.3],
  [980,431.4,491.4,530.6,590.5],
  [1000,426.3,486.0,535.3,595.6],
  [1014,422.3,483.8,537.1,599.4],
  [1030,417.8,483.0,537.7,603.6],
  [1050,413.1,482.8,537.6,607.8],
  [1070,410.1,482.1,537.8,610.2],
  [1086,409.4,480.7,538.8,610.8],
  [1100,409.9,478.6,540.9,610.0],
  [1120,412.3,475.0,544.3,607.5],
  [1150,417.1,470.1,549.3,602.5],
  [1180,422.0,466.4,552.9,598.0],
  [1200,424.9,464.7,554.2,595.3],
  [1220,427.3,463.8,555.0,592.9],
  [1236,428.9,463.6,555.1,591.3],
]
// Hair overlaps end on different rows. Up to there, the PSD must retain
// the opaque contact between two materials. Separate it for the moving rig.
const start = [718,729,729,718], clear = [830,840,824,857]
function outline(y,k){
  let j=1
  while(j<lines.length-1 && lines[j][0]<y)j++
  const a=lines[j-1],b=lines[j],lo=lines[j-2]||a,hi=lines[j+1]||b
  const n=k+1,h=b[0]-a[0],t=(y-a[0])/h
  const m0=(b[n]-lo[n])*h/(b[0]-lo[0]),m1=(hi[n]-a[n])*h/(hi[0]-a[0])
  return a[n]+(b[n]-a[n])*t*t*(3-2*t)+t*(1-t)*((1-t)*m0-t*m1)
}
const smooth=(a,b,t)=>{const f=Math.min(1,Math.max(0,(t-a)/(b-a)));return f*f*(3-2*f)}
// Integrate a smooth reconstruction filter over the row. In particular, do
// not promote a pale edge pixel to opaque just because its neighbour is dark.
function linePixels(k,y,source,put){
  const sign=k%2?-1:1,x0=outline(y,k)
  const samples=Array.from({length:8},(_,i)=>outline(y+(i+.5)/8-.5,k))
  const strap=k===0&&(y>=752&&y<=769||y>=793&&y<=813)||
    k===1&&(y>=756&&y<=773||y>=797&&y<=815)
  const skin=source(Math.round(x0)+sign*3,y)
  const light=smooth(784,948,y)
  // Blend the local shadow from the same leg into an ink colour sampled
  // from the original line. Never mix paper or the hair behind the thigh.
  const ink=strap?[104,66,56]:[143+36*light,64+28*light,74+19*light]
  for(let x=Math.round(x0)-3;x<=Math.round(x0)+3;x++){
    const d=sign*(x-x0)
    if(d>1.2)continue
    const alpha=Math.round(255*samples.reduce((a,q)=>a+smooth(-1.86,1.14,sign*(x-q)),0)/samples.length)
    if(!alpha){put(x,y,[0,0,0,0]);continue}
    const c=source(x,y)
    if(alpha<255){
      const inner=smooth(-.23,1.27,d)
      for(let i=0;i<3;i++){
        const line=ink[i]+(skin[i]-ink[i])*inner
        c[i]=Math.round(line+(c[i]-line)*smooth(.55,1.13,d))
      }
    }
    c[3]=alpha
    put(x,y,c)
  }
}
const read=(data,i)=>Array.from(data.subarray(i,i+4))
function matte(data,width,source,left,top){
  const sample=(x,y)=>read(source.data,4*(x+y*source.width))
  const put=(x,y,c)=>data.set(c,4*(x-left+(y-top)*width))
  for(let k=0;k<4;k++)for(let y=clear[k];y<=1235;y++)linePixels(k,y,sample,put)
}
// The old polygon cut through both brass straps and sometimes sent parts of
// the outline to the rear hair. Assign the exposed fringe to the leg too.
function allocate(owner,names,width){
  for(let k=0;k<4;k++)for(let y=start[k];y<893;y++){
    const x0=outline(y,k)-140,sign=k%2?-1:1
    const leg=k<2?names.legL:names.legR,hair=k<2?names.hairBackL:names.hairBackR
    // Include the leg interior. Dark hardware can have the same colour
    // as hair, especially the lower rim of the top buckle.
    const other=outline(y,k^1)-140
    const end=y<729?5:Math.ceil(Math.abs(other-x0)*.5)
    for(let j=-5;j<=end;j++){
      const x=Math.round(x0)+j*sign
      const i=x+(y+16)*width
      if(owner[i]===hair||owner[i]===leg)owner[i]=sign*(x-x0)>=(y<clear[k]?-.6:-2)?leg:hair
    }
  }
}
// Separate front and back coverage only after the rear locks have their
// own backing. Keep the original PSD, pivots and mesh bounds registered.
function movingThigh(p,side,full){
  const index=(x,y)=>4*(x-140+(y+16)*full.width)
  const sample=(x,y)=>read(full.data,index(x,y))
  const put=(x,y,c)=>{
    const u=x-140-p.x,v=y+16-p.y
    if(u<0||u>=p.width||v<0||v>=p.height)throw Error('Thigh contour leaves panel')
    p.data.set(c,4*(u+v*p.width))
  }
  for(const k of [2*side,2*side+1])for(let y=start[k];y<clear[k];y++)linePixels(k,y,sample,put)
}
module.exports={matte,allocate,movingThigh}
