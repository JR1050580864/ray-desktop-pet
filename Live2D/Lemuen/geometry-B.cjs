'use strict'

// Approved B sheet, in untrimmed pixels. Suffixes L/R are screen sides.
// Only the narrow face of the upright rifle is visible in this pose.
function geometry(id,{width:W,height:H,data}) {
 if(id!=='B'||W!==1024||H!==1536)throw Error('Unexpected Lemuen B plate')
 const face={cx:664,cy:187.5,r:59,chin:232,top:95,neck:241,shoulder:265,
   waist:407,hip:503,foot:1060,halo:[653.5,76,71.5,12.5,0],
   eyes:[[643,188,21,10],[683.5,187.5,21,10]],mouth:[663.5,216,16,3]}
 const layers=[],plane=new Uint8Array(W*H),bounds=new Uint8Array(W*H),opaque=new Uint8Array(W*H)
 function fill(dst,value,p) {
   const ys=p.filter((_,i)=>i%2)
   for(let y=Math.min(...ys),end=Math.max(...ys);y<end;y++){
     const row=y+.5,r=[]
     for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
       const a=p[j+1],b=p[i+1]
       if((row<a)!==(row<b))r.push(Math.round(p[j]+(p[i]-p[j])*(row-a)/(b-a)))
     }
     r.sort((a,b)=>a-b)
     for(let k=0;k+1<r.length;k+=2)dst.fill(value,y*W+r[k],y*W+r[k+1])
   }
 }
 const include=p=>fill(bounds,1,p),cover=p=>fill(opaque,1,p)
 function part(id,name,kind,pivot,parent,pad,step,...shapes){
   const rank=layers.length+1
   layers.push({id,name,kind,pivot,parent,pad,step,hit:(x,y)=>plane[y*W+x]===rank})
   for(const p of shapes)fill(plane,rank,p)
 }
 // Exclude the sheet rule even at the two scanlines where it touches the
 // muzzle. The boots, especially both heel notches, overlap the cast shadow.
 include([333,93,760,93,768,116,945,137,945,740,808,759,805,1009,489,1009,491,690,332,631])
 include([766,13,807,13,807,47,798,47,798,50,809,50,809,152,766,152,766,50,776,50,776,47,766,47])
 include([534,1007,588,1007,588,1033,584,1036,580,1037,577,1037,577,1049,574,1053,
  568,1057,557,1060,540,1060,531,1058,524,1054,522,1051,522,1045,524,1041,525,1034,529,1024])
 include([715,1007,779,1007,781,1015,785,1024,791,1032,794,1039,797,1045,797,1055,793,1059,
  787,1060,768,1060,755,1058,745,1054,738,1050,736,1047,736,1040,726,1040,719,1038,715,1035])

 // Pale shards are almost the color of the backing. Trace the cores so
 // their white tops remain solid while the colored edge still antialiases.
 const shardsL=[[412,172,488,193,532,227,476,218],
   [431,245,482,238,523,244,480,258],[469,282,489,266,516,262,492,278]],
   shardsR=[[822,248,862,211,931,186,876,235],
   [827,266,868,258,912,263,868,280],[834,288,865,297,889,326,855,308]]
 for(const p of [...shardsL,...shardsR])cover(p)
 part('wingL','light right','wing',[538,233],'body',3,6,[397,146,533,146,542,229,531,258,517,279,484,282,458,287,397,281])
 part('wingR','light left','wing',[817,254],'body',3,6,[819,160,944,156,945,346,821,344])

 // Airborne hair: separate the outer arc, trailing curl, and upper sheet
 // along the inner shadows. The loose tie crosses the foremost lock.
 part('mane','back hair','back',[662,169],'head',17,6,
    [609,95,699,97,766,139,763,325,744,420,627,485,553,442,551,318,531,301,550,182])
 part('streamL','back hair right','hair',[590,261],'mane',13,6,
    [605,228,632,265,630,421,543,478,498,450,437,422,410,365,362,379,334,312,425,286,
     484,286,499,285,509,280,524,264,540,249,560,242,585,241])
 part('curlL','back hair right 2','hair',[523,305],'streamL',10,5,
    [346,281,383,264,427,264,459,278,495,304,473,305,447,301,428,306,422,318,448,317,464,323,
     445,335,435,331,415,333,421,349,449,344,429,379,400,422,337,417])
 part('tipsL','back hair right 3','hair',[509,322],'streamL',10,5,
    [536,324,497,341,482,359,468,385,474,405,492,411,524,403,550,392,542,403,507,422,477,417,
     496,433,531,459,527,477,508,470,505,507,460,527,369,507,342,472,361,428,381,403,401,378,
     422,360,441,343,470,324,482,307,508,312])
 part('ribbonHair','back hair right 4','hair',[618,243],'mane',9,5,
    [344,259,421,252,461,278,502,289,541,292,566,286,582,268,593,245,612,238,610,253,587,271,
     582,296,564,319,548,327,529,329,508,323,486,312,461,296,429,281,409,278,385,282,355,304])
 // The back edges of each boot opening lie behind the knees. The visible
 // front folds overlap the shin panels and stop at their stitched rims.
 part('legL','legwear_right','leg',[623,533],'body',14,7,[567,509,672,515,666,665,648,707,547,704,551,561])
 part('legR','legwear_left','leg',[716,537],'body',14,7,[671,515,761,507,782,660,779,705,682,704,670,674])
 part('bootL','footwear_right','leg',[614,710],'legL',9,8,[541,710,660,709,657,960,622,1066,485,1066,500,907])
 part('bootR','footwear_left','leg',[720,710],'legR',9,8,[667,708,778,709,815,939,820,1065,667,1065])
 part('foldL','footwear_right 2','leg',[618,696],'bootL',8,5,
    [556,673,591,673,591,690,604,694,619,697,636,697,639,683,663,686,652,739,637,754,
      626,755,603,753,580,749,560,743,552,733])
 part('foldR','footwear_left 2','leg',[720,696],'bootR',8,5,
    [680,686,695,684,697,696,709,697,724,696,743,691,743,676,769,676,774,741,758,749,
     735,753,708,755,692,753,682,741])
 part('shorts','bottomwear','body',[670,423],'body',15,7,
    [622,403,722,401,763,482,782,540,765,569,755,560,755,541,679,557,680,570,
     659,570,659,557,583,537,583,561,557,552,556,503,585,454,606,442])
 part('body','topwear','body',[670,406],null,18,6,
    [598,265,617,255,650,236,682,233,734,263,739,373,726,400,714,405,
     687,408,667,408,638,405,612,409,620,383,607,355,589,307])
 part('armL','handwear_right','arm',[602,275],'body',14,6,
    [603,263,610,280,611,310,610,329,619,348,620,367,613,396,590,447,560,489,
     521,492,530,462,535,451,536,434,546,424,552,410,561,395,571,386,575,373,
     578,346,581,308,587,282,593,269])
 part('armR','handwear_left','arm',[733,274],'body',14,6,
    [735,265,762,296,766,356,764,370,781,379,785,414,772,430,746,437,722,414,725,392,
     718,380,721,355,728,336,733,315,732,297])
 part('cuffL','handwear_right 2','arm',[539,487],'armL',6,4,
    [516,467,528,466,539,469,547,475,553,481,557,489,562,500,551,514,525,506,509,493])
 part('cuffR','handwear_left 2','arm',[755,402],'armR',6,4,
    [726,401,733,390,744,384,754,382,769,384,780,395,781,409,768,422,763,430,741,435,733,429])
 part('handL','handwear_right 3','arm',[528,489],'armL',5,4,
    [524,482,532,485,539,489,543,495,521,524,503,573,506,610,448,611,450,548,493,515])
 part('palmR','handwear_left 3','arm',[763,414],'armR',7,3,
    [750,417,751,410,757,404,764,400,771,400,777,405,787,415,801,429,789,444,779,439,768,429])
 part('strap','topwear 2','body',[665,352],'body',6,5,
    [619,349,635,344,652,341,686,340,687,336,704,337,705,342,721,347,724,348,720,362,
     708,357,704,356,704,359,685,356,685,352,661,352,642,355,630,360,624,365])
 part('belt','bottomwear 2','body',[666,417],'body',8,5,
    [611,405,624,404,628,403,655,405,691,403,707,401,722,402,736,416,733,440,706,441,
     687,431,673,425,655,426,652,449,630,445,629,439,599,448,603,428])
 part('meter','objects left','body',[717,416],'belt',4,3,
    [696,406,702,402,705,396,723,397,728,402,737,405,740,410,741,437,737,442,704,443,698,439])
 part('chain','objects left 2','body',[661,430],'belt',5,4,
    [657,425,668,427,680,436,698,448,717,459,739,469,758,475,768,493,765,503,743,495,
     724,487,703,477,685,466,667,453,654,443])
 part('neck','neck','body',[664,241],'body',13,4,
    [650,215,681,216,681,240,667,245,650,241])
 part('collar','topwear 3','body',[665,245],'body',8,4,
    [639,240,650,237,650,241,665,245,681,240,681,234,687,237,694,255,687,270,
     675,259,658,259,650,270,640,258])
 part('tie','objects right','cloth',[666,268],'body',5,4,
    [661,255,673,255,678,262,673,275,670,289,664,300,656,307,640,313,614,315,601,317,
     584,325,573,335,566,351,557,350,547,353,535,360,541,347,550,335,563,326,581,319,
     606,310,633,301,645,292,656,281,659,274,655,263])
 // Occlusion stack at the left grip: forearm behind the stock, four
 // fingertips in front of it, thumb hooked around the far edge.
 part('gun','objects left 3','gun',[800,439],'palmR',6,5,
    [767,12,809,12,811,237,817,336,818,405,839,432,848,745,790,745,783,471,762,469,
     762,446,783,446,783,422,786,417,783,412,782,397,779,393,779,388,775,383,769,330,777,309])
 part('grip','handwear_left 4','gun',[800,439],'gun',4,3,
    [798,428,799,425,805,420,811,417,815,410,832,415,837,453,818,470,816,465,815,455,
     811,454,800,455,797,453,799,450,793,449,792,446,794,443,792,441,797,436,809,430,
     815,430,813,425,808,425,802,429])
 part('charm','objects left 4','gun',[809,263],'gun',3,3,[808,257,819,257,819,278,809,278])
 // All original eye and lip texels, including their margins, belong to
 // the face. The mouth and blink cuts are registered by face.cjs.
 part('head','face','head',[664,221],'neck',16,3,
    [621,178,641,141,674,136,701,149,708,189,706,199,700,207,695,209,689,218,
      679,226,666,233,662,233,650,227,641,221,634,210,627,206,622,199])
 part('earringL','earring right','head',[630,207],'head',3,3,[628,206,632,207,631,219,628,220])
 part('earringR','earring left','head',[698,206],'head',3,3,[696,206,700,205,700,221,698,223,696,221])
 part('sideL','front hair side right','hair',[604,174],'head',7,4,
    [589,152,624,155,621,183,620,199,625,208,629,218,636,222,643,220,635,226,
     620,223,606,220,595,229,582,230,576,202])
 part('sideR','front hair side left','hair',[712,170],'head',7,4,
    [699,157,722,148,736,173,744,206,733,226,719,247,738,266,711,261,697,247,693,235,
     702,234,713,224,694,228,707,219,712,207,706,195,705,184,700,181])
 part('fringe','front hair','fringe',[669,137],'head',9,3,
    [551,143,596,93,708,91,738,152,746,213,716,187,704,177,697,164,691,155,682,150,
     671,148,659,150,649,153,641,158,635,164,631,172,627,183,623,191,618,198,606,204,
     591,203,573,212,553,232,539,220,538,176])

 // Protect paper-toned surfaces that are contiguous with dark outlines.
 cover([607,265,642,252,650,220,680,219,682,238,731,268,741,281,749,330,757,356,756,368,
    766,375,767,388,775,394,777,402,772,424,751,430,740,425,732,402,719,396,692,415,
    620,421,625,385,620,352,612,390,599,420,579,452,560,485,545,508,514,491,521,472,
    530,468,535,453,537,435,552,422,565,395,576,385,582,343,586,291,597,270])
 cover([624,164,644,141,684,141,705,167,705,198,690,213,676,227,658,229,635,209,624,198])
 cover([588,534,657,545,657,568,641,648,636,697,594,693,589,625,584,553])
 cover([685,540,752,532,752,577,742,646,740,693,699,696,692,621,683,570])
 cover([751,412,760,403,772,402,804,425,789,441])
 cover([799,426,805,420,817,416,821,422,825,425,827,433,824,447,820,458,812,451,798,452,794,448,805,441,796,441,808,434,818,432,815,423,809,424])
 cover([525,481,541,496,518,522,510,537,494,554,474,564,480,545,497,527])
 // Restore islands on either side of the tie to the correct moving part.
 // Otherwise the cheek turn can drag stray pixels from the opposite sleeve.
 const ids=Object.fromEntries(layers.map((l,i)=>[l.id,i+1]))
 for(let y=90;y<610;y++)for(let x=333;x<845;x++){
   const i=y*W+x,p=plane[i]
   if(x<548&&y>248&&y<293&&x>456){
     if(x+y>779&&p===ids.wingL)plane[i]=ids.streamL
     if(x+y<=779&&x>488&&y<272)plane[i]=ids.wingL
     if(y>278&&x<485&&data[4*i]-data[4*i+1]>19)plane[i]=ids.ribbonHair
   }
   if(p===ids.mane&&y>405)plane[i]=ids.streamL
   if(p===ids.armR&&x>755&&y>385)plane[i]=ids.cuffR
   if(!plane[i]){
     if(x<558&&y>430)plane[i]=x>510?ids.cuffL:ids.tipsL
     else if(x<578&&y>458)plane[i]=ids.armL
     else if(x<555&&y<290)plane[i]=ids.streamL
     else if(x>775&&y>419)plane[i]=ids.gun
     else if(x>759&&y>390)plane[i]=ids.cuffR
   }
 }
 // Discard near-white sharpening overshoot *outside* the painted line,
 // preserving the white specular marks inside the gun, buckles and shoes.
 const paper=new Uint8Array(W*H),queue=new Int32Array(W*H),adj=[1,-1,W,-W]
 for(let i=W;i<paper.length-W;i++)if(bounds[i]&&!opaque[i]&&data[4*i+1]>231
    &&plane[i]!==ids.wingL&&plane[i]!==ids.wingR)paper[i]=1
 // The upper and lower locks almost meet across this small paper hole.
 fill(paper,1,[458,306,469,307,481,310,481,311,464,318])
 for(let i=W;i<paper.length-W;i++)if(paper[i]===1){
   let n=1,outside=false
   paper[i]=2;queue[0]=i
   for(let j=0;j<n;j++)for(const d of adj){
     const k=queue[j]+d
     if(!bounds[k])outside=true
     if(paper[k]===1){queue[n++]=k;paper[k]=2}
   }
   const x=i%W,y=i/W|0
   const lock=y<511&&(x<590||y<154||x>715&&x<753&&y<280)
   if(!outside&&n<(lock?18:140))for(let j=0;j<n;j++){opaque[queue[j]]=1;paper[queue[j]]=0}
 }
 // Suppress tiny detached bright flecks inside the hair loops. Each
 // intentional light shard has its own contour of at least sixty texels.
 const seen=new Uint8Array(W*H)
 for(let i=W;i<paper.length-W;i++)if(bounds[i]&&!paper[i]&&!seen[i]){
   let n=1
   seen[i]=1;queue[0]=i
   for(let j=0;j<n;j++)for(const d of adj){
     const k=queue[j]+d
     if(bounds[k]&&!paper[k]&&!seen[k]){queue[n++]=k;seen[k]=1}
   }
   if(n<27)for(let j=0;j<n;j++)paper[queue[j]]=2
 }
 const holes=(x,y)=>!!paper[y*W+x]
 return {layers,face,keep:(x,y)=>!!bounds[y*W+x],protect:(x,y)=>!!opaque[y*W+x],holes}
}
module.exports={geometry}
