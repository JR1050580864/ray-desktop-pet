// Keep one source texel per PSD pixel. Only the motion solver uses a 980-unit
// space. The 750 x 1470 stage puts the soles on the same line as D9.
const sheets = {
  E: {
    name: '轻便运动', src: 'E-矿区轻装-审稿/E2-莱伊-轻便运动-正面立绘五稿.png',
    size: [1024,1536], canvas: [750,1470], origin: [515,10], scale: 1, top: 26, split: 511,
    limits: [[6,218,805],[890,218,805],[960,355,657],[1428,355,657]],
    // The light skin, headlamp, whites and all speculars inside these
    // spans belong to the character. Leave air between individual locks.
    core: [[111,489,521],[139,457,541],[169,440,569],[188,438,574],[212,439,582],[244,438,583],[262,443,565],
      [298,455,564],[327,456,568],[344,425,605],[365,411,615],[418,405,621],
      [495,392,630],[550,372,650],[647,339,676],[699,319,697],[715,330,685],
      [727,397,622],[763,404,613]],
    arms: [[665,331,347,673,686],[711,321,329,691,700],[750,306,330,690,714],
      [785,301,305,716,720],[805,309,311,705,710]],
    legs: [[712,400,494,530,619],[780,403,491,531,613],[836,417,488,532,598],
      [892,430,485,533,586],[946,440,490,532,580],[1000,433,481,542,586],
      [1100,424,468,552,602],[1232,436,455,564,583],[1300,429,469,554,594],
      [1364,422,480,545,599],[1413,418,485,535,604]],
    shin: 889, floor: 1380, paper: [252,247,248],
  },
};
function at(lines,y) {
  if (y<lines[0][0]) return [];
  for(let j=1;j<lines.length;j++){
    const a=lines[j-1], b=lines[j];
    if(y<=b[0]) return a.slice(1).map((x,k)=>x+(b[k+1]-x)*(y-a[0])/(b[0]-a[0]));
  }
  return [];
}
function project(key, source) {
  const cfg=sheets[key], {width:w,height:h,data}=source;
  if(w!==cfg.size[0] || h!==cfg.size[1]) throw Error(key+' sheet size changed');
  const [cx,cy]=cfg.origin, [W,H]=cfg.canvas, left=cx-W/2, top=cy-cfg.top;
  if(cfg.scale!==1 || !Number.isInteger(left) || !Number.isInteger(top)) throw Error('Expected native portrait registration');
  const result=Buffer.alloc(W*H*4);
  const alpha=new Float32Array(w*h);
  for(let y=cfg.limits[0][0];y<=cfg.limits.at(-1)[0];y++){
    const [lo,hi]=at(cfg.limits,y), [a,b]=at(cfg.core,y);
    const [al,ar,bl,br]=at(cfg.arms,y), [l,k,m,r]=at(cfg.legs,y);
    const floor=y>=cfg.floor;
    for(let x=Math.ceil(lo);x<=hi;x++){
      const i=x+y*w, g=data[4*i+1];
      // Recover AA wisps only on the margins. A dark outline encloses each shin.
      const covered=(x>=a&&x<=b)||(x>=al&&x<=ar)||(x>=bl&&x<=br)||
        (x>=l&&x<=k)||(x>=m&&x<=r);
      const strength = floor ? ((y>=1424?111:151)-g)/46 : (240-g)/(y>=cfg.shin?46:78);
      alpha[i]=covered ? 1 : Math.min(1,Math.max(0,strength));
    }
    if(y<cfg.shin || (y>=1250 && y<1361)) {
      for(const [left,right] of [[a,b],[al,ar],[bl,br],[l,k],[m,r]]) {
        if(!left) continue;
        for(const [edge,direction] of [[left,-1],[right,1]]){
          const j=y*w+Math.round(edge);
          for(let q=1;q<=30;q++){
            const t=j+q*direction;
            if(data[t*4+1]>186) continue;
            alpha.fill(1,Math.min(j,t),Math.max(j,t)+1); break;
          }
        }
      }
    } else {
      for(const [x0,x1] of [[lo,cfg.split],[cfg.split,hi]]){
        let x=Math.ceil(x0), z=Math.floor(x1);
        while(x<z && alpha[y*w+x]<0.72) x++;
        while(z>x && alpha[y*w+z]<0.72) z--;
        if(z-x>=4) alpha.fill(1,y*w+x,y*w+z+1);
      }
    }
  }
  // The lighter stitches, trapped reflections and glove seams may be paler
  // than the matte threshold. Fill enclosed patches only if they contain no
  // paper. In particular, leave the lace loops and holes between locks open.
  const neighbors=[-1,1,-w,w,-w-1,-w+1,w-1,w+1];
  const visited=new Uint8Array(w*h), work=new Int32Array(w*h);
  for(let i=0;i<alpha.length;i++){
    if(visited[i]||alpha[i]===1)continue;
    let count=1, paper=false;
    visited[i]=1;work[0]=i;
    for(let k=0;k<count;k++){
      const p=work[k];
      if(!alpha[p] || data[4*p+1]>232)paper=true;
      for(const d of neighbors){
        const z=p+d;
        if(!visited[z] && alpha[z]<1){visited[z]=1;work[count++]=z;}
      }
    }
    if(!paper && count<=2400)for(let k=0;k<count;k++)alpha[work[k]]=1;
  }
  visited.fill(0);
  // Keep connected hair ends, discard paper grain. Only decontaminate edges.
  // Interior colour, especially the fine ribbing and iris glints, is a byte copy.
  for(let j=0;j<alpha.length;j++){
    if(!alpha[j]||visited[j]) continue;
    let count=1;
    work[0]=j; visited[j]=1;
    for(let k=0;k<count;k++) for(const offset of neighbors) {
      const i=work[k]+offset;
      if(alpha[i]>0 && !visited[i]) { visited[i]=1; work[count++]=i; }
    }
    if(count<1000) continue;
    for(let k=0;k<count;k++){
      const i=work[k], a=alpha[i], x=i%w-left, y=Math.floor(i/w)-top;
      if(a<.02)continue;
      if(x<0||x>=W||y<0||y>=H)throw Error('Portrait leaves the model canvas');
      const p=4*(y*W+x);
      if(a===1) {
        data.copy(result,p,4*i,4*i+4);
        continue;
      }
      for(let c=0;c<3;c++)
        result[p+c]=Math.round(Math.max(0,Math.min(255,(data[4*i+c]-(1-a)*cfg.paper[c])/a)));
      result[p+3]=Math.round(255*a);
    }
  }
  require('./legs-e.cjs').matte(result,W,source,left,top);
  return result;
}
module.exports={sheets,project};
