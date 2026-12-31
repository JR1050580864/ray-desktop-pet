// Landmarks and closed polygons in the approved front drawings. L/R = screen side.
const {sheets} = require('./sheets-e.cjs');
const raw = {
  E: {
    footY:1429, earP:[452,129,566,133], eyes:[485,225,544,221], mouth:[515,263],
    pivots:{body:[515,578],skirt:[515,588],legL:[450,708],legR:[575,708],
      armL:[425,353],armR:[601,353],tie:[518,376],hairFrontL:[438,177],hairFrontR:[579,172]},
    legs:[388,700,501,702,497,774,494,846,501,925,406,920,414,854,397,800],
    right:[517,700,634,702,618,792,601,851,609,925,516,925,523,832],
    torso:[493,270,535,270,536,308,552,318,576,327,611,378,612,448,576,489,574,517,581,541,
      601,589,422,591,439,555,450,535,455,512,453,492,414,430,424,374,453,329,476,319,491,307],
    skirt:[427,569,468,578,502,581,545,581,601,568,617,611,637,662,648,711,605,723,560,728,
      516,727,513,687,511,727,466,728,419,723,379,711,398,651,415,609],
    armL:[461,325,450,357,432,381,424,403,425,421,436,445,418,513,401,571,375,627,349,680,
      353,688,347,712,343,748,334,770,328,777,324,800,317,823,308,828,291,779,290,748,
      312,702,315,678,322,675,342,615,362,555,378,514,393,439,399,389,404,354,413,336,430,329],
    armR:[570,324,595,328,611,335,621,353,626,399,633,473,645,518,664,566,
      698,675,705,678,711,698,729,748,727,783,710,819,705,829,687,818,689,778,679,760,
      675,740,665,684,671,679,641,620,616,566,605,524,590,453,588,444,604,424,606,402,595,376,582,360],
    decoration:[506,371,513,369,519,379,525,369,532,370,532,378,527,387,528,416,525,418,510,418,509,388,506,379],
    earL:[372,1,416,2,464,120,453,131,439,139,381,123],
    earR:[543,121,589,105,674,155,675,186,601,180,565,154],
    head:[452,164,493,124,546,130,573,181,569,246,542,272,518,288,512,288,477,266,456,243],
    hairL:[440,148,470,172,468,200,463,227,472,250,486,268,477,265,489,277,466,267,456,309,
      440,332,442,291,428,262,427,224,405,253,421,208,422,167],
    hairR:[549,151,585,151,595,186,587,233,606,306,589,293,590,328,568,278,551,277,559,252,560,215],
    fringe:[441,168,457,123,496,101,533,105,571,145,558,201,548,198,533,212,521,224,
      512,219,509,224,501,214,489,203,475,196,466,208],
    accessory:[438,189,444,167,453,141,479,124,489,118,508,119,518,128,542,132,561,153,569,179,
      570,193,564,196,547,187,527,178,498,167,473,171,456,183,444,196,438,194],
    // Trace each iris up to the actual lash rather than clipping it with a
    // symmetric ellipse. The fold and outer corner must stay with the socket.
    eyeL:[463,218,469,217,473,215,486,215,492,216,498,220,501,224,
      497,230,490,235,481,236,474,233,469,230,466,224],
    eyeR:[527,221,532,215,539,212,551,211,558,212,565,215,
      561,221,557,226,551,229,544,231,536,229,530,226],
    irisL:[475,220,481,219,488,220,495,223,495,228,493,232,491,234,486,235,481,235,
      478,233,475,227],
    irisR:[532,220,540,216,551,216,551,224,549,228,546,230,540,230,536,229,533,226,532,223],
    lashL:[463,217,474,214,488,214,496,217,502,223,501,226,495,223,488,220,
      481,219,476,220,472,222,470,225,471,229,475,233,468,231,464,225],
    lashR:[527,221,532,214,539,211,554,210,565,214,565,222,560,226,553,229,
      556,225,556,220,553,217,550,216,540,216,533,220,528,222],
  },
};
function normalize(key) {
  const {name,origin:[x,y],canvas:[width,height],top,src}=sheets[key];
  const T=p=>p.map((v,i)=>i%2?top+v-y:width/2+v-x);
  const cfg={name,src,min:0,max:width,center:width/2,unit:height/980,pivots:{}};
  for(const [id,value] of Object.entries(raw[key])) {
    if(id==='pivots') for(const [part,pt] of Object.entries(value)) cfg.pivots[part]=T(pt);
    else if(id==='footY') cfg.footY=T([x,value])[1];
    else cfg[id]=T(value);
  }
  return cfg;
}
function refine(owner,names,matte,w) {
  const {body,armL,armR,legL,legR}=names;
  for(let i=0;i<owner.length;i++){
    const rank=owner[i];
    if(!rank || rank>=names.tie) continue;
    const x=i%w,y=Math.floor(i/w),u=Math.abs(x-w/2),left=x<w/2;
    const [r,g,b]=matte.subarray(4*i,4*i+3);
    const hair=left?names.hairBackL:names.hairBackR;
    if(y>=909) { owner[i]=left?legL:legR; continue; }
    if(y<329) continue;
    // The cool skin and pink highlights are very close to each other here.
    // Test the chroma of the red locks only near garment silhouettes.
    const berry=b>g+10 && r>g+33 && r>b && g<189;
    // At the knees the rose outline on the shin has the same hue as hair.
    if(berry && rank>2 && (u>95 || (y>744 && y<871))) {
      owner[i]=hair;
    } else if (rank<=2 && !berry && b<=g+3 && r>218 && g>148 && matte[4*i+3]===255) {
      if(y>732 && u<=128) owner[i]=left?legL:legR;
      else if(y<815 && u>(y<535?85:132)) owner[i]=left?armL:armR;
      else if(y<601 && u<92) owner[i]=body;
    }
  }
  require('./legs-e.cjs').allocate(owner,names,w);
}
// Disconnected specks at the cuff or hem belong to the locks behind it.
function islands(owner,names,w,queue,seen) {
  const dirs=[1,-1,w,-w,w+1,w-1,-w+1,-w-1];
  for(let i=0;i<owner.length;i++) {
    const rank=owner[i];
    if(rank<=2 || rank>=names.tie || seen[i]) continue;
    let n=1; queue[0]=i; seen[i]=1;
    for(let k=0;k<n;k++) for(const d of dirs) {
      const j=queue[k]+d;
      if(!seen[j] && owner[j]===rank) {queue[n++]=j;seen[j]=1;}
    }
    if(n<1250) for(let k=0;k<n;k++) {
      const j=queue[k]; owner[j]=j%w<w/2?names.hairBackL:names.hairBackR;
    }
  }
}
module.exports={refine,islands,configs:{E:normalize('E')}};
