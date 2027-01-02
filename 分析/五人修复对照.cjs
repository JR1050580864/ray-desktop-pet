'use strict'
// Matched QA crops, independent of the user's personal desktop background.
// Run after 五人缺损复验.cjs --compare. Store review media locally only.
const fs=require('node:fs'),path=require('node:path')
const {PNG}=require('../Live2D/node_modules/pngjs')
const root=path.resolve(__dirname,'..'),out=path.join(root,'预览'),dir=path.join(out,'五人Live2D实测','缺损对照')
const roster=require('../shared/operators.json')
const passed=JSON.parse(fs.readFileSync(path.join(out,'五人Live2D实测','缺损复验对照.json')))
if(passed.length!==14||passed.some(r=>r.now.fail.length||!r.before))throw Error('请先逐款完成五人缺损复验 --compare')
const checks=[
 ['YaoA1','front',218,65,135,118,'额发高光与眼角','保留白色额发和耳廓内的亮部。让睫毛与眼白完整露出。'],
 ['YaoA2','right',350,108,129,113,'睁眼追视','从原表情格提取睁眼状态，移开压住外眼角的耳片和侧发。'],
 ['DagdaA1','turn-42',240,530,130,213,'腿缘与后发','将内侧肤色收回腿层，头发与尾巴摆动时不再带出锯齿。'],
 ['LutuoA2','turn-25',305,670,119,151,'尾巴与石台','分离粉色尾巴，补齐下方石面和衣摆。检查尾端有没有重影。'],
 ['YaoA1','turn-19',448,147,124,121,'杖前气泡','保留玻璃边缘、白色高光和浅色的小泡。'],
 ['YaoA2','left',139,541,136,145,'腿侧高光','保留从膝部接到靴口的高光，去掉穿过腿的直线色差。'],
 ['YaoA2','turn-19',468,111,174,156,'伸手与发梢','将手套、指尖、手腕和卷发分开。'],
 ['YaoB1','turn-25',208,210,145,181,'珊瑚簪与珠链','珊瑚簪与头发同动，完整保留珠饰，检查簪头与环带。'],
 ['YaoB1','turn-25',452,277,155,114,'金鱼与环带','鱼尾和浅色飘带分开运动。'],
 ['DagdaA1','turn-19',142,162,223,140,'铆钉与肩带','保留银色铆钉和五金高光。'],
 ['DagdaA2','turn-19',318,367,206,139,'耳缘、后发与刃口','核对耳缘与侧发，检查转身时后发交界。'],
 ['LutuoA1','turn-22',445,622,148,209,'摆尾与衣摆','清除跟着尾巴移动的外套残片，保留尾巴摆动。'],
 ['LutuoA2','turn-22',70,325,176,179,'辫梢与金扣','检查双辫的交叉和发带末端。'],
 ['LutuoB1','turn-19',69,257,191,176,'袖口与抬手','恢复白袖与手指的高光，保留肩线原有的抗锯齿边缘。'],
 ['LutuoB1','front',355,361,151,155,'另一侧衣袖','核对白色织物与亮底相近处。'],
 ['ZhisongA1','front',51,149,158,140,'剑柄和布边','清除剑与饰带间的纸白，保留银色亮面。'],
 ['ZhisongA2','front',302,292,235,168,'衣带、握剑与银饰','检查金属高光、指缝和衣带交界。'],
 ['ZhisongB1','front',52,119,153,139,'白色袖口','清除袖缘外多余的白底，保留服装折面。'],
 ['MeilaA1','right',316,41,132,113,'眼角与侧发','睫毛外角归回眼层。闭眼时，侧发和眼窝颜色沿原稿过渡。'],
 ['MeilaA2','left',470,83,134,124,'斜侧眼窝','跟随原稿的脸部倾角复查远眼与侧发。'],
 ['MeilaA2','left',302,463,149,172,'腿带和腿间留空','清理两腿之间的纸白，将腿缘从摆动的尾巴层移回。'],
 ['MeilaB1','front',185,367,147,166,'礼服蕾丝','保留浅色蕾丝下的白色布料。'],
 ['MeilaB1','masked',98,84,240,247,'抬臂遮面','调整前臂和手腕的补色范围，核对原位置的肩头、袖口和肘尖。']
]
fs.mkdirSync(dir,{recursive:true})
const read=f=>PNG.sync.read(fs.readFileSync(f))
const cards=checks.map(([key,tag,x,y,w,h,title,note],i)=>{
 const op=key.slice(0,-2),id=key.slice(-2),who=roster[op].name,base=path.join(root,'Live2D',key)
 const r=require(path.join(base,'rig.json')),name=id+'-'+tag+'.png'
 const files=[path.resolve(base,r.source),path.join(root,'.tools','five-defects','before',op,name),path.join(root,'.tools',op.toLowerCase()+'-qa',name)]
 for(const [j,file] of files.entries()){
  const img=read(file),crop=new PNG({width:w,height:h})
  PNG.bitblt(img,crop,x-(j?r.origin[0]:0),y-(j?r.origin[1]:0),w,h,0,0)
  fs.writeFileSync(path.join(dir,i+'-'+j+'.png'),PNG.sync.write(crop))
 }
 const frame=({front:'原姿',left:'向左看',right:'向右看',masked:'隔面具侧望'})[tag]||'折返第 '+tag.split('-')[1]+' 帧'
 return {key,tag,title,note,who,id,i,frame}
})
const html=fs.readFileSync(path.join(__dirname,'五人缺损对照模板.html'),'utf8').replace('__CARDS__',JSON.stringify(cards))
fs.writeFileSync(path.join(out,'五人Live2D-缺损与残留复验.html'),html)
console.log(cards.length,'matched comparisons')
