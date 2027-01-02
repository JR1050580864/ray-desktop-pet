'use strict'
const {handoff}=require('../ensemble.cjs')
// Coordinates refer to the approved, unscaled plates. The edge skirts around
// each prop and stays clear of the equipment and expression thumbnails.
const specs={
 A1:{name:'战装 · 搭肩执刀',origin:[-3,-22],size:[604,1068],
  boundary:[502,0,502,340,575,340,575,495,581,525,581,553,558,570,558,1024],
  contact:{waistX:260,grip:[423,508],strap:[234,163],feet:[[193,1011],[419,1013]],hold:'右手扣住包带，左手压住黑金长刀护手。挎包垂带与刀刃分层。'}},
 A2:{name:'战装 · 托液迈步',origin:[-18,-20],size:[698,1064],
  boundary:[622,0,622,339,664,339,664,1024],
  contact:{waistX:309,grip:[556,453],palm:[113,195],feet:[[314,1006]],hold:'左手和刀柄同轴。右掌下的金液沿四指落下，光滴和外套分离。'}},
 B1:{name:'惬意 · 提袋扶镜',origin:[-5,-22],size:[682,1068],
  boundary:[577,0,577,130,644,130,644,401,674,527,674,618,550,651,550,1024],
  contact:{waistX:325,grip:[173,482],glasses:[384,114],feet:[[378,1011]],hold:'右手和购物袋提绳固定，左手指尖与镜框一起转头。长柄在腰背及购物袋后方。'}},
 C1:{name:'锋潮 · 凌空抓索',origin:[-20,-22],size:[856,1068],
  boundary:[756,0,756,328,821,367,821,572,795,594,795,1024],
  contact:{waistX:271,grip:[537,565],anchor:[249,120],feet:[],hold:'右手与顶端索环承重，双脚悬空。左手扣住弯刀，帽子与后方飘带分离。'}},
 D1:{name:'引星 · 提箱观滴',origin:[-15,-22],size:[576,1068],
  boundary:[493,0,493,266,554,266,554,1024],
  contact:{waistX:355,grip:[464,513],palm:[98,392],feet:[[360,1014]],hold:'左手和箱把一起摆动，箱穗接在箱底。右掌上方六滴与轨迹分层，腰间佩剑位于披风后。'}},
 D2:{name:'引星 · 托光前行',origin:[-25,-20],size:[736,1064],
  boundary:[624,0,624,310,673,367,685,394,685,428,695,446,684,461,661,473,661,1024],
  contact:{waistX:420,grip:[657,421],palm:[313,403],feet:[[416,1010]],hold:'左手与器械保持接触。右手掌上方保留水平蓝光，披风与垂珠分层。'}},
 E1:{name:'引星 · 无际之帆',origin:[-15,-21],size:[760,1066],
  boundary:[590,0,590,399,710,441,732,531,732,575,690,623,690,1024],
  contact:{waistX:349,grip:[556,531],seat:true,elbow:[131,204],support:[307,531],feet:[[223,1012]],hold:'右肘落在上杆，左手包住下杆。臀部和栏杆共同承重，彩绳从腰侧垂至透明吊坠。'}}
}
for(const s of Object.values(specs)){
 s.mainRegion=[0,0,...s.boundary,0,1024]
 delete s.boundary
}
if(require.main===module)handoff('Thorns','棘刺',specs)
module.exports=specs
