// Drawing coordinates on the approved 1024 × 1536 plate. L/R are image sides.
// Bidirectional cuts follow the actual outlines. External boundaries come from
// the alpha matte, including holes in the ponytail, ribbons and narrow straps.
const W=1024,H=1536,N=W*H
function classify(src){
 const order=[],map=new Uint8Array(N)
 function part(id,name,pivot,parent,pad,step=9){
  order.push({id,name,pivot,parent,pad,step,rank:order.length+1})
  return order.length
 }
 const tail=part('tail','tail',[411,684],'hip',19,6)
 const locks=part('stream','back hair right',[439,228],'head',19,7)
 const backing=part('mane','back hair left',[509,195],'head',28,7)
 const cords=part('cord','bottomwear rear 3',[661,806],'rearR',13,8)
 const rearL=part('rearL','bottomwear rear 1',[435,541],'hip',22)
 const rearR=part('rearR','bottomwear rear 2',[589,541],'hip',22)
 const legL=part('legL','legwear_right',[441,677],'hip',14,7)
 const legR=part('legR','legwear_left',[577,677],'hip',14,7)
 const bootL=part('bootL','footwear_right',[412,1054],'legL',4,9)
 const bootR=part('bootR','footwear_left',[610,1054],'legR',4,9)
 const hip=part('hip','bottomwear 1',[513,515],'trunk',12)
 const neck=part('neck','neck',[516,308],'trunk',24,5)
 const trunk=part('trunk','topwear',[515,473],null,15,6)
 const apron=part('apron','bottomwear 2',[527,567],'hip',12,7)
 const belt=part('belt','topwear 2',[522,502],'trunk',7,6)
 const pack=part('pack','objects right',[479,504],'belt',6,6)
 const strap=part('strap','objects left',[581,514],'belt',6,5)
 const armL=part('armL','handwear_right',[415,337],'trunk',8,7)
 const armR=part('armR','handwear_left',[620,336],'trunk',8,7)
 const sleeveL=part('sleeveL','handwear_right 2',[384,463],'armL',7,7)
 const sleeveR=part('sleeveR','handwear_left 2',[650,463],'armR',7,7)
 const handL=part('handL','handwear_right 3',[306,644],'sleeveL',4,5)
 const handR=part('handR','handwear_left 3',[714,644],'sleeveR',4,5)
 const head=part('head','face',[517,253],'neck',22,3)
 const sideL=part('sideL','front hair side right',[454,178],'head',9,4)
 const sideR=part('sideR','front hair side left',[580,171],'head',8,4)
 const fringe=part('fringe','front hair',[514,134],'head',5,4)
 const hornL=part('hornL','headwear right',[453,127],'head',2,6)
 const hornR=part('hornR','headwear left',[570,127],'head',2,6)
 function poly(rank,v,only){
  let ys=v.filter((_,i)=>i%2),lo=Math.max(0,Math.min(...ys)),hi=Math.min(H,Math.max(...ys))
  for(let y=lo;y<hi;y++){
   const pts=[]
   for(let j=0,k=v.length-2;j<v.length;k=j,j+=2){
    const py=y+.5,y1=v[j+1],y2=v[k+1]
    if((py<y1)!=(py<y2))pts.push(Math.round(v[j]+(v[k]-v[j])*(py-y1)/(y2-y1)))
   }
   pts.sort((a,b)=>a-b)
   for(let j=0;j<pts.length;j+=2)
    for(let x=pts[j];x<pts[j+1];x++)if(!only||only(map[y*W+x]))map[y*W+x]=rank
  }
 }
 for(let i=0;i<N;i++){
  const x=i%W,y=Math.floor(i/W)
  map[i]=y<520?(x<419?locks:backing):x<510?rearL:rearR
 }
 // Tail passes behind the right hand, the bag, and the black train.
 poly(tail,[0,516,267,514,273,638,316,736,361,727,343,803,302,832,0,832])
 poly(cords,[714,970,744,1039,820,1155,823,1361,741,1361,722,1253,738,1217,723,1144,716,1075,705,998])
 poly(legL,[391,678,499,690,494,762,489,798,484,828,481,850,478,875,469,928,465,948,457,983,452,999,449,1021,448,1054,390,1072,378,1040,380,1024,390,987,396,969,401,939,401,920,398,885,393,839,390,796,391,780,387,739])
 poly(legR,[560,655,608,652,628,731,636,768,635,791,628,836,619,896,618,919,620,949,626,977,639,1027,644,1051,601,1093,568,1041,568,1004,559,971,554,952,558,902])
 poly(bootL,[376,1021,382,1043,398,1067,412,1080,443,1054,449,1029,453,1054,451,1092,461,1112,503,1135,510,1528,322,1528,315,1175,315,1125,357,1114,363,1091,369,1053])
 poly(bootR,[563,1037,576,1053,595,1065,611,1072,640,1058,646,1027,654,1078,657,1106,679,1121,675,1318,690,1523,553,1523,557,1200,556,1110,565,1108,567,1087])
 poly(hip,[425,528,577,504,623,578,641,694,612,702,556,716,495,721,442,718,394,699,381,639])
 poly(neck,[491,243,539,243,539,280,553,306,476,306,492,277])
 poly(trunk,[484,277,510,290,517,304,524,290,545,277,551,299,568,311,592,314,617,356,601,363,608,404,606,443,591,476,577,510,448,508,435,450,426,410,419,320,455,315,479,300])
 poly(apron,[482,547,581,548,612,647,607,702,584,766,570,816,563,874,555,955,552,1105,554,1291,511,1268,490,1225,508,1186,510,1148,516,1116,513,1038,504,882,499,792,495,697])
 poly(belt,[445,470,593,466,591,503,611,571,597,636,561,617,484,568,419,628,410,568,447,511])
 poly(pack,[466,490,481,492,463,525,428,574,419,587,428,596,395,693,385,731,360,735,335,719,343,666,357,624,375,572,401,572,412,567,434,532])
 poly(strap,[574,511,594,510,604,559,616,622,631,704,644,763,655,789,671,811,709,826,779,864,780,937,741,934,710,891,668,842,647,803,630,755,618,690,606,623,591,567])
 poly(armL,[420,320,430,361,432,380,426,438,412,493,352,462,377,444,383,430,390,370,392,352,398,337,407,328])
 poly(armR,[602,323,637,312,671,420,683,459,621,479,601,432,609,406,601,362,617,356])
 poly(sleeveL,[319,471,352,429,382,432,381,438,392,450,416,457,425,452,446,472,424,524,399,571,380,570,350,628,341,649,297,640,275,628,272,569])
 poly(sleeveR,[594,458,608,454,625,453,646,442,646,425,740,411,766,616,725,641,690,651,664,634,644,591,623,547,601,507])
 poly(handL,[293,626,315,633,340,639,340,700,315,744,306,773,325,830,258,838,266,764,266,744,272,715,273,700,249,706,252,660],n=>n!==pack)
 poly(handR,[680,641,729,624,775,657,770,826,708,834,682,779,694,716,683,678])
 poly(head,[452,191,488,157,542,156,584,210,571,237,557,247,550,256,538,266,521,278,516,279,499,269,484,257,471,239,452,227])
 poly(sideL,[405,150,476,120,469,199,473,212,467,213,472,225,461,218,457,227,450,220,454,245,478,278,485,272,488,303,458,305,434,283,418,227,387,219])
 poly(sideR,[558,116,649,130,665,321,642,344,606,321,606,333,616,344,596,352,560,350,550,323,571,295,579,265,551,274,547,257,560,239,551,239,565,232,570,212,565,202,562,199,560,207,552,204])
 poly(fringe,[439,104,480,70,537,75,584,137,590,176,580,199,568,211,561,194,554,204,542,165,540,183,534,197,522,212,510,222,502,222,508,211,504,216,497,197,498,209,491,199,487,168,474,204,471,208,465,203,463,214,446,182,436,149])
 poly(hornL,[386,0,432,0,447,83,455,86,455,103,470,118,449,141,437,118,412,107])
 poly(hornR,[548,118,578,83,583,58,599,0,627,0,610,108,590,115,576,141])
 for(let i=0;i<N;i++){
  const x=i%W,y=Math.floor(i/W),r=src[4*i],g=src[4*i+1],b=src[4*i+2]
  // Local pigment decisions at interlocked hair, gloves and neckline.
  if(y>159&&y<252&&x>447&&x<582&&map[i]>=head&&map[i]<=fringe){
   if(r>b+5&&r>121)map[i]=head
   if(b>r+13&&g<145&&y<244&&map[i]===head)map[i]=x<465?sideL:x>558?sideR:fringe
  }
  if(y>=251&&y<283&&x>=490&&x<540){
   const chin=278.6-Math.pow(Math.abs(x-517)/26,1.18)*17.4
   if(y<chin)map[i]=head
   else if(map[i]===head)map[i]=neck
  }
  if(y>=295&&y<351&&x>552&&x<619&&b-r>=22&&r<152&&b>68)map[i]=sideR
  if(y>323&&y<448&&x>376&&x<435&&r>b+8&&r>145)map[i]=armL
  if(y>324&&y<451&&x>605&&x<653&&r>b+8&&r>145)map[i]=armR
  if(y>752&&y<814&&x>=255&&x<=330){
   const skin=r>b&&r>132
   if(skin)map[i]=handL
   else if(y>734&&b-r>13&&g<160)map[i]=tail
  }
  if(y>502&&y<=633&&x>275&&x<367&&map[i]!==pack)map[i]=sleeveL
  if(y>522&&y<=605&&x>=367&&x<425&&map[i]!==pack&&map[i]!==belt){
   if(y<543||x<(y<559?420-(y-540)*1.16:407-(y-558)*.5))map[i]=sleeveL
   else map[i]=pack
  }
  if(y>460&&y<=522&&x>310&&x<436&&map[i]!==sleeveL&&map[i]!==armL)map[i]=sleeveL
  if(y>499&&y<=610&&x>628&&map[i]!==sleeveR)map[i]=sleeveR
  if(y>630&&y<=747&&x>=247&&x<=327&&map[i]!==sleeveL){
   if(x>268||y<716)map[i]=handL
  }
  if(y>=730&&y<=751&&x>260&&x<295&&r>107&&g>105)map[i]=handL
  if(y>746&&y<795&&x>305&&x<340&&b>r+10)map[i]=tail
  if(y>=730&&y<=809&&x>337&&x<372&&x>359-(y-732)*.292)map[i]=rearL
  if(y>765&&y<826&&x>=260&&x<315&&r>b+8&&r>115)map[i]=handL
  if(y>693&&y<764&&x>=615&&x<643&&r>b+20&&r>170)map[i]=legR
  if(y>717&&y<1040){
   if(x>373&&x<493&&r>153&&g>100&&r>g+9&&g>.52*r)map[i]=legL
   if(x>550&&x<646&&r>152&&g>100&&r>g+9&&g>.52*r)map[i]=legR
  }
 }
 // Separate the sole from the free ends of the coat at both sides.
 for(let i=0;i<N;i++){
  const x=i%W,y=i/W|0
  if(y>=1090&&y<1318){
   if(x<352)map[i]=rearL
   if(x>657&&map[i]===bootR)map[i]=rearR
   if(x>=554&&x<569&&y<1166)map[i]=rearR
  }
  if(y>1051&&y<1095&&x>=390&&x<449&&map[i]===rearL)map[i]=legL
  if(y>1360)map[i]=x>510?bootR:bootL
  if(y>=325&&y<528&&map[i]===backing)map[i]=x<361?locks:x<439?armL:x<599?trunk:armR
  if(y>535&&y<625&&x>=607&&x<650&&map[i]===sleeveR&&x<618+(y-551)*.43)map[i]=rearR
  if(y<143&&map[i]===backing)map[i]=fringe
  if(y<526&&x<303&&map[i]!==tail)map[i]=locks
  if(y>325&&y<434&&x<380&&map[i]===armL)map[i]=locks
  if(y<214&&x<411&&map[i]===sideL)map[i]=locks
  if(y<228&&y>193&&x>465&&x<503&&map[i]===fringe&&y>207)map[i]=head
 }
 // Tight contours where independent motion can reveal a cut.
 for(let y=0;y<1090;y++)for(let x=185;x<752;x++){
  const i=at(x,y),a=4*i,r=src[a],g=src[a+1],b=src[a+2]
  if(y>639&&y<730&&x>240&&x<329)map[i]=handL
  if(y>=730&&y<804&&x>239&&x<369){
   const left=y<747?271-(y-730)*.46:y<763?264.3:265+(y-763)*.15
   const right=y<779?308-(y-730)*.118:302-(y-779)*.98
   if(x<left||x>right)map[i]=tail
   else map[i]=handL
   if(y>=777&&x<321&&r>b+4)map[i]=handL
   if(y>=796&&x<328)map[i]=handL
   if(x>=333&&y>792||x>359.4-(y-732)*.32)map[i]=rearL
   if(y<735&&x>=338&&r>b)map[i]=pack
  }
  if(x>445&&x<589&&y>240&&y<305){
   const chin=278.65-Math.pow(Math.abs(x-517.3)/26,1.17)*17.4
   if(x>476&&x<558&&y+.45<=chin)map[i]=head
   else if(x>=492&&x<539&&y<280)map[i]=neck
   else if(x<492&&y<=277&&map[i]===head)map[i]=sideL
   else if(x>=539&&y<=277&&map[i]===head)map[i]=sideR
   if((x<491||x>539)&&map[i]===neck&&y<=280)map[i]=backing
  }
  if(y>=314&&y<427&&x>379&&x<433){
   if((y<330&&x>408||y>=330)&&x<421+Math.max(0,y-330)*.145&&x>391-.16*(y-375)&&r>155)map[i]=armL
  }
  if(x>=595&&x<=646&&y>=322&&y<412&&r>b+5&&r>136)map[i]=armR
  if(y>=436&&y<517&&x>323&&x<439&&map[i]===armL&&(b>r||g<120))map[i]=sleeveL
  if(x>585&&x<669&&y>497&&y<800&&map[i]===strap){
   const line= y<622?584+(y-511)*.214:y<716?608+(y-622)*.158:623+(y-716)*.31
   if(x>line+12||x<line-9)map[i]=y<622?belt:(x<line?apron:rearR)
  }
  if(y>694&&y<774&&x>636&&x<649&&r>b+29&&g>102)map[i]=legR
  if(y>=855&&y<=949&&x>534&&x<573&&map[i]===legR&&r>g*1.45&&g<96)map[i]=rearR
 }
 function at(x,y){return y*W+x}
 for(let y=1088;y<1290;y++)for(let x=506;x<=562;x++){
  const i=y*W+x
  if(y>1142||x>=515&&src[4*i+2]>src[4*i]+2)map[i]=apron
 }
 // Keep the two jagged amber spurs attached to the horn, including their
 // pale edges. Do not let their upper contour inherit fringe motion.
 for(let i=0;i<N;i++){
  const x=i%W,y=i/W|0
  if(y<97&&(x<458||x>=564))map[i]=x<510?hornL:hornR
  if(y>=97&&y<=118&&(x<455||x>=574))map[i]=x<510?hornL:hornR
  if(y<126&&y>=97&&x>452&&x<471&&src[i*4]>src[i*4+2])map[i]=hornL
  if(y<126&&y>=97&&x>547&&x<582&&src[i*4]>src[i*4+2])map[i]=hornR
  if(map[i]===sideR&&y>=321&&x>612)map[i]=armR
  if(map[i]===sideL&&x>479&&y<262&&y>241)map[i]=backing
  if(map[i]===sideL&&x>=473&&x<=476&&y>=241&&y<=246)map[i]=backing
  if(y>=935&&y<=1080&&map[i]===legL&&x>478)map[i]=rearL
  if(y>=1030&&x>654&&map[i]===bootR)map[i]=rearR
  if(x<315&&y>536&&y<623&&map[i]===rearL)map[i]=tail
  if(map[i]===armR&&y>=456)map[i]=sleeveR
  if(map[i]===armL&&y>=457)map[i]=sleeveL
  if(map[i]===handL&&x>=331&&y>=674)map[i]=pack
  if(map[i]===handL&&x<255&&y<654)map[i]=tail
  if(map[i]===rearR&&x>=663&&y>586&&y<671)map[i]=sleeveR
  if(x>=314&&y>=427&&map[i]===locks)map[i]=sleeveL
  if(map[i]===pack&&x>344&&x<370&&y>603&&y<633)map[i]=sleeveL
  if(map[i]===rearL&&x>=318&&x<=370&&y>=592&&y<=637)map[i]=sleeveL
  if(map[i]===tail&&x>335&&y<734)map[i]=pack
 }
 // Move the complete jaw outline with the face, including the short ink
 // segments between the ear and cheek. Hair in front has its own surface.
 for(let y=212;y<=268;y++)for(let x=451;x<=578;x++){
  const i=y*W+x,j=4*i
  const r=src[j],g=src[j+1],b=src[j+2]
  if(y<=240&&x>455&&x<574&&r>b&&r>118)map[i]=head
  if(x<493&&y>=239&&y<=263){
   const bound=y<=247?471.6+(y-239)*.55:476+(y-247)*.75+.012*(y-247)**2
   if(x>=bound)map[i]=head
   else if(map[i]===head||x>=bound-3)map[i]=backing
  }
  if(y>=239&&x>540){
   const bound=y<249?559.5-(y-239)*.44:555.1-(y-249)*1.02-.012*(y-249)**2
   if(x<=bound)map[i]=head
   else if(x<=bound+4||map[i]===head)map[i]=backing
  }
  if(y>=227&&y<=238&&x<471&&x>454&&r>95&&r>b-3)map[i]=head
  if(y>=216&&y<=234&&x>560&&r>105&&r>b+6)map[i]=head
 }
 return {order,map}
}
module.exports={classify,W,H,N}
