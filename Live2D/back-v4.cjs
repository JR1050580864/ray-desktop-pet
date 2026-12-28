// node Live2D/back-v4.cjs [A|B|C|D] [--preview] [--check]
// Back hair for A to D. Keep the original visible locks and replace the old
// rectangular bleed behind the shoulders, sleeves and wrists by tapered locks.
// Coordinates are in the registered rig. No change to v3 assets.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const clamp = n => Math.min(1,Math.max(0,n));
const byte = n => Math.round(clamp(n/255)*255);
const mix = (a,b,t) => a+(b-a)*clamp(t);
const smooth = (a,b,x) => {const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const bell = t => Math.exp(-t*t);
// A row contains y, outer and inner x distances from the respective canvas
// edge. Hermite interpolation allows independent turns along both edges.
function span(points,y) {
  if (y<points[0][0] || y>points.at(-1)[0]) return null;
  let i=1;
  while(points[i][0]<y) i++;
  const p0=points[Math.max(0,i-2)],p=points[i-1],q=points[i],q1=points[Math.min(points.length-1,i+1)];
  const len=q[0]-p[0], t=(y-p[0])/len;
  return [1,2].map(k => {
    const dp=len*(q[k]-p0[k])/(q[0]-p0[0]), dq=len*(q1[k]-p[k])/(q1[0]-p[0]);
    return mix(p[k],q[k],t*t*(3-2*t))+t*(1-t)*(dp*(1-t)-dq*t);
  });
}
// Three distinct plies continue behind each side. Outer tips turn towards the
// thighs. The fine open curls and all wisps beyond these spans are original.
const longBands = {
  L:[
    [[178,338,338],[213,316,380],[275,305,394],[343,272,390],[424,240,351],
     [527,215,319],[621,214,314],[722,231,303],[781,239,290],[811,251,278],[835,256,266],[848,260,260]],
    [[185,321,321],[224,297,354],[294,278,348],[366,259,328],[459,213,294],
     [564,171,278],[634,164,263],[714,192,254],[780,199,241],[811,228,242],[838,239,239]],
    [[166,306,306],[206,286,329],[255,284,318],[319,277,305],[367,263,297],
     [437,225,275],[511,202,242],[565,170,218],[619,148,207],[667,149,201],
     [705,153,203],[753,162,199],[790,187,203],[804,206,206]],
  ],
  R:[
    [[178,340,340],[220,315,382],[276,307,395],[344,277,385],[433,235,351],
     [523,212,316],[637,215,305],[723,231,300],[777,246,294],[812,258,281],[843,263,263]],
    [[194,328,328],[248,310,355],[298,296,347],[363,260,325],[451,223,299],
     [546,180,276],[655,167,269],[718,185,265],[775,209,249],[810,228,238],[824,238,238]],
    [[205,322,322],[245,300,334],[296,295,322],[362,267,299],[435,233,278],
     [512,201,243],[571,170,223],[616,156,210],[663,150,201],[697,155,194],
     [749,167,204],[788,194,207],[802,206,206]],
  ]
};
// Exclude very thin remnants of sleeve piping, the wrist elastic, jewellery
// and garment seams which the v3 ownership polygons left on the back layer.
// The shorter back locks are traced in the 500-wide rig. A has a large
// shoulder flap obscuring the outer strand. B has two looped ends exposed
// beyond the hands, C has a longer smooth contour behind the summer dress.
function shorter(key) {
  const A=key==='A', C=key==='C';
  return {
    L:[
      [[121,226,226],[150,206,251],[180,202,266],[225,185,261],[283,170,236],
       [350,149,212],[411,135,204],[465,143,191],[498,154,175],[520,165,172],[540,184,184]],
      [[115,213,213],[145,199,235],[188,194,222],[228,177,215],[284,155,200],
       [366,123,180],[425,110,167],[472,120,166],[503,143,162],[522,160,167],[533,178,178]],
      [[116,205,205],[149,193,214],[191,190,207],[235,179,195],[268,165,185],
       [302,A?142:147,177],[326,A?130:143,169],[375,C?125:117,155],[418,103,146],
       [458,101,137],[497,107,136],[522,111,145],[541,129,150],[552,145,155],[557,164,164]],
    ],
    R:[
      [[123,225,225],[150,215,253],[181,201,265],[226,184,258],[285,170,235],
       [351,154,213],[414,136,206],[479,150,186],[504,160,177],[526,174,180],[534,190,190]],
      [[129,216,216],[161,207,239],[188,198,230],[226,182,215],[286,155,197],
       [365,125,182],[424,110,168],[470,118,163],[504,139,157],[521,154,163],[535,181,181]],
      [[134,214,214],[166,200,219],[196,194,213],[231,178,199],[265,163,190],
       [297,149,179],[325,A?137:145,168],[375,C?126:118,155],[415,107,143],
       [468,100,132],[499,110,138],[523,126,146],[540,141,151],[549,158,158]],
    ],
  };
}
// Small loops cross the missing sections of the original foreground mask.
// Unlike the large hidden plies, these end in narrow, curving flyaways.
function curls(key,left) {
  if(key==='D') return left?[
    [[763,147,148],[780,153,159],[798,170,175],[809,189,192],[814,204,204]],
    [[765,225,226],[785,230,239],[811,244,254],[826,263,268],[830,276,276]],
    [[797,237,238],[810,236,245],[829,241,249],[840,249,253],[849,261,261]],
  ]:[
    [[760,153,155],[775,160,166],[793,176,181],[802,193,195],[805,206,206]],
  ];
  const ends=left?[
    [[480,105,105],[496,104,112],[514,106,114],[533,117,125],[551,146,152],[555,174,174]],
    [[505,131,132],[525,136,144],[540,151,156],[548,171,174],[550,183,183]],
    [[494,116,117],[509,115,123],[537,125,134],[558,143,151],[566,157,164],[569,174,174]],
    [[504,93,95],[519,99,103],[537,108,112],[546,121,124],[548,131,131]],
  ]:[
    [[481,107,109],[499,112,120],[521,127,134],[541,154,158],[545,171,171]],
    [[496,107,108],[506,105,110],[527,110,114],[538,122,125],[540,138,138]],
    [[495,117,118],[512,124,132],[535,137,143],[551,153,159],[556,170,170]],
  ];
  if(key==='A' && left) ends.push(
    [[271,162,163],[286,148,157],[298,138,148],[313,129,138],[331,120,121]],
    [[489,90,91],[505,95,103],[519,109,114],[529,120,120]],
    [[275,153,154],[289,144,147],[309,127,130],[323,114,114]],
  );
  if(key==='A' && !left) ends.push([[288,154,154],[308,139,145],[324,128,134],[336,116,116]]);
  if(key==='B' && left) ends.push(
    [[222,169,170],[232,164,169],[242,165,171],[250,172,173]],
    [[294,148,148],[303,142,149],[317,134,140],[332,127,132],[344,122,123]],
  );
  if(key==='B' && !left) ends.push(
    [[221,175,175],[229,169,174],[241,168,173],[249,174,176],[252,180,180]],
    [[264,168,170],[289,153,159],[309,141,147],[330,132,141],[349,125,129],[361,120,120]],
  );
  return ends;
}
function trimShort(key,left,u,y,r,g,b) {
  if (y<200) return left && u<188 && y>178 && g>135;
  if (key==='B' && !left && y>315 && y<355 && g>150) return true;
  if (key==='C' && y>410 && u>135 && u<175) return true;
  if (key==='C' && y>=496 && u>116) return true;
  if (key==='B' && y>=480 && u>=114) return true;
  if (key==='A' && left && y>=505 && y<551 && u>=96 && u<125) return true;
  if (key==='C' && y>410 && y<483 && u>=119) return true;
  if (key==='C' && y<244 && left && u>186) return true;
  if (y>202 && (g>135 && b>r || (r<g+9 && b<g+10))) return true;
  return false;
}
function remove(left,u,y) {
  if(y<570) return false;
  if(left) {
    if(y<684) return u>194-(y-570)*.27;
    if(y<760) return (u>=186-(y-685)*.05 && u<=194 && y<720) || u>=242 ||
      (u>166-(y-715)*.20 && u<187);
    if(y<798) return (u>=157 && u<=187) || (y<780 && u>244);
    if(y<836) return u>267 || (u>166 && u<189) || (u>242+.004*(y-801)**2 && u<249);
    if(y<=853) return u>270;
    if(y>=869 && y<=877) return u>281;
  } else {
    if(y<685) return u>204-(y-570)*.24;
    if(y<=714) return u>=167&&u<=222 || u>235;
    if(y<769) return (u>167 && u<193) || u>=250;
    if(y<797) return (u>164&&u<193) || u>261;
    if(y<806) return u>273 || u>=160 && u<185;
    if(y>=846 && y<=855) return u>278;
    if(y>=856 && y<=869) return u>286;
  }
  return false;
}
// The inner locks stay shaded. Their edges use the berry and plum values of
// the source locks, with a sharper trailing contour and a thin reflected edge.
function ribbon(u,y,edges,ply,left) {
  if (!edges) return null;
  const [a,b] = edges;
  const d = Math.min(u-a,b-u), alpha=clamp(d+.55);
  if (alpha<=0) return null;
  const w=Math.max(b-a,1), s=(u-a)/w;
  if (ply>2) {
    const c=25*Math.cos((s-.5)*6.28)+3*Math.cos(y*.043)+16*smooth(630,825,y);
    return [167+c,80+c,112+c*1.09,alpha];
  }
  const seed=ply*1.7+(left?0:2.6), v=y*.011+seed;
  const f=s*(2.2+.24*Math.sin(v))+.1*Math.sin(v*.69);
  const ridges=Math.sin(f*6.28)+.52*Math.sin(f*12+v*.61);
  const vein = (s-.63-.15*Math.sin(v*.94))*w;
  const shine = (s-.23-.09*Math.cos(v))*w;
  const fade = smooth(605,844,y);
  const light = 7*ridges+5*Math.cos(v*1.6)+3*Math.sin(27*s+.2*v)+
    (14+6*Math.cos(v))*bell(shine/3.3)-20*bell(vein/.95)+
    8*bell((vein+2)/1.4)-34*bell(d/1.2)+12*bell((d-2.55)/1.45);
  const tone=light+11*ply-9+15*fade;
  return [141+tone,63+tone*.78+7*fade,94+tone*.85+12*fade,alpha];
}
function blend(dest,offset,c,a) {
  if(a<=0) return;
  const b=(1-a)*dest[offset+3]/255;
  for(let k=0;k<3;k++) dest[offset+k]=byte((a*c[k]+b*dest[offset+k])/(a+b));
  dest[offset+3]=byte((a+b)*255);
}
function build(key) {
  const long=key==='D';
  const bands=long?longBands:shorter(key);
  const root = path.join(__dirname,key);
  const dst = path.join(root,'back4');
  const rig = require(path.join(root,'rig.json'));
  const check = process.argv.includes('--check');
  const preview = process.argv.includes('--preview');
  const load = file => PNG.sync.read(fs.readFileSync(path.join(root,file)));
  const original = load('full.png');
  const {width,height} = original;
  if (width !== (long?750:500) || height !== (long?1470:980)) throw Error(key+' registration changed');
  if (!check) fs.mkdirSync(dst,{recursive:true});
  function save(name, data) {
    const file = path.join(dst,name);
    if (check) {
      if (!fs.readFileSync(file).equals(Buffer.from(data))) throw Error('Rebuild differs from '+file);
    } else fs.writeFileSync(file,data);
  }
  const result={width,height,layers:[]};
  const sheet = preview ? new PNG({width,height:long?800:540}) : null;
  if(preview) for(let i=0;i<sheet.data.length;i+=4) sheet.data.writeUInt32LE(0xfff0eceb,i);
  for(const side of ['L','R']) {
    const left=side==='L', id='hairBack'+side;
    const ref=rig.layers.find(l=>l.id===id), source=load(ref.file);
    const [x,y,w,h]=long?[left?98:343,145,306,770]:[left?53:230,95,217,500];
    const out=new PNG({width:w,height:h});
    const keep=new Uint8Array(w*h);
    const paths=bands[side].concat(curls(key,left));
    let visible=0;
    for(let j=0;j<ref.h;j++) for(let i=0;i<ref.w;i++) {
      const X=ref.x+i, Y=ref.y+j, u=left?X:width-1-X;
      const p=4*(j*ref.w+i), q=4*(Y*width+X);
      if(!source.data[p+3] || source.data.readUInt32LE(p)!==original.data.readUInt32LE(q)) continue;
      if(long ? remove(left,u,Y) : trimShort(key,left,u,Y,...original.data.subarray(q,q+3))) continue;
      keep[(Y-y)*w+X-x]=1;
      visible++;
    }
    for(let j=0;j<h;j++) {
      const Y=y+j, sections=paths.map(points=>span(points,Y+.5));
      for(let i=0;i<w;i++) {
        const X=x+i, u=(left?X:width-1-X)+.5;
        const p=j*w+i;
        for(let k=0;k<sections.length;k++) {
          const lock=ribbon(u,long?Y:Y*1.5,sections[k],k,left);
          if(lock && !long) for(let c=0;c<3;c++) lock[c]-=key==="C"?2:8;
          if(lock) blend(out.data,p*4,lock,lock[3]);
        }
      }
    }
    // Measure distance to the hidden material, so the mix does not trace the
    // old hand and sleeve boundary. All exposed wisps remain antialiased.
    const dist=new Float32Array(w*h);
    for(let p=0;p<w*h;p++) dist[p]=(keep[p]||!out.data[p*4+3])?100:0;
    for(const dir of [1,-1]) {
      for(let p=dir>0?w+1:w*h-w-2; p>=w+1 && p<w*h-w-1; p+=dir) {
        dist[p]=Math.min(dist[p],dist[p-dir]+1,dist[p-w*dir]+1,
          dist[p-(w+1)*dir]+1.4142,dist[p-(w-1)*dir]+1.4142);
      }
    }
    for(let j=0;j<h;j++) {
      const Y=y+j;
      for(let i=0;i<w;i++) {
        const X=x+i, p=j*w+i, q=4*(Y*width+X);
        if(keep[p]) {
          const a=original.data[q+3]/255*mix(1,smooth(1,long?12:8,dist[p]),out.data[4*p+3]/255);
          blend(out.data,p*4,original.data.subarray(q,q+4),a);
        }
        if(preview) blend(sheet.data,((Y-(long?120:60))*width+X)*4,out.data.subarray(p*4,p*4+4),out.data[p*4+3]/255);
      }
    }
    if (!visible || x<0 || y<0 || x+w>width || y+h>height) throw Error('Bad crop '+key+' '+id);
    for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
      if(i && j && i!==w-1 && j!==h-1) continue;
      if(out.data[4*(j*w+i)+3]) throw Error('Clipped strand '+key+' '+id);
    }
    const file=id+'.png';
    result.layers.push({id,file,x,y,w,h});
    save(file,PNG.sync.write(out));
    console.log(key,id,'original samples',visible);
  }
  save('parts.json',JSON.stringify(result,null,2)+'\n');
  if(preview) {
    const tmp=path.resolve(__dirname,'../.tools/back4');
    fs.mkdirSync(tmp,{recursive:true});
    fs.writeFileSync(path.join(tmp,long?'isolated.png':key+'-isolated.png'),PNG.sync.write(sheet));
  }
}
const keys=process.argv.slice(2).filter(k=>!k.startsWith('--'));
for (const key of keys.length?keys:['A','B','C','D']) {
  if(!/^[ABCD]$/.test(key)) throw Error('Expected A, B, C or D');
  build(key);
}

