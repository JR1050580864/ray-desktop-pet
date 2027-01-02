'use strict'
// Measured in the original 1536 x 1024 plate, screen left to right.
const {handoff}=require('../ensemble.cjs')
function pose(name,width,right,waistX,grip,extra){
 const h=1024,margin=32,mainRegion=[0,0,...right,0,h]
 const contact={grip,waistX,seat:false,...extra}
 return {name,origin:[-margin,-margin],size:[width+margin*2,h+margin*2],mainRegion,contact}
}
const config={
 A1:pose('傀影 · 精英零',656,[547,0,560,318,651,429,655,1024],326,[404,133],
   {hiddenEye:1,anchor:[203,1014],mask:[371,140],cat:[202,171],note:'猫伏肩，半面具枝杈与手指共转，耳尖在兜帽里面。'}),
 A2:pose('傀影 · 精英二',734,[677,0,683,197,710,264,711,411,734,480,734,1024],493,[599,550],
   {hiddenEye:0,seat:true,anchor:[617,942],seatPad:[463,701],mask:[573,616],cat:[299,467],note:'扶手、坐垫与椅脚不动，指尖勾住半面具。'}),
 B1:pose('梦魇之梦',732,[660,0,675,261,721,277,731,460,731,1024],398,[297,245],
   {hiddenEye:0,seat:true,anchor:[379,846],seatPad:[352,519],fineMesh:['eyewhite right','eyelash right'],cards:[294,232],hat:[578,503],cat:[492,946],note:'右手拈双牌，另一手和帽子压在锚上，猫立在前景。'}),
 C1:pose('焦点',696,[685,0,685,266,694,288,693,1024],504,[336,525],
   {hiddenEye:1,anchor:[361,991],sword:[23,971],hat:[501,76],note:'右手连剑柄、护手圈与长刃，左手随帽檐。'}),
 D1:pose('酒神 · 精英零',696,[552,0,556,399,655,562,686,652,696,695,696,1024],306,[234,424],
   {hiddenEye:0,anchor:[261,1000],stack:[231,404],cat:[404,177],note:'双手在杖首上下叠合，杖底触地，白绸穿过细杖。'}),
 D2:pose('酒神 · 精英二',688,[665,0,661,410,688,484,688,805,656,915,656,1024],391,[166,187],
   {hiddenEye:0,anchor:[449,1009],cup:[149,180],staff:[494,222],note:'左手承金杯，右掌在细杖前张开，胸前蓝白绦带分层交叠。'}),
 E1:pose('真我自扼',713,[673,0,670,383,711,525,713,1024],350,[562,279],
   {seat:true,anchor:[539,1003],seatPad:[383,603],cup:[70,394],staff:[553,286],overlap:[395,312],
    partner:{eye:[280,138],mouth:[270,171],head:[257,131],brow:[282,133],chin:186},
    note:'上排三格给坐者，下排三格给白衣俯身者。短柄与上方手臂在坐者之前，长杖和杯随持手，猫和月弧承台保持支撑。'})
}
if(require.main===module)handoff('Phantom','傀影',config)
module.exports=config
