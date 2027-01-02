'use strict'
// A local inspection reel. Each pane retains the full 576 x 720 playback.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const root=path.resolve(__dirname,'..'),catalog=require('../shared/operators.json')
const dir=path.join(root,'预览/五人Live2D'),temp=path.join(root,'.tools/ensemble-reel')
const ffmpeg=path.join(root,'runtime/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe')
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const scenes=[
 ['LapplandA1','PhantomA1','ExusiaiA1'],
 ['LogosA1','ThornsA1','LapplandA2'],
 ['ExusiaiA2','ThornsA2','LogosA2'],
 ['PhantomA2','ExusiaiD1','LapplandD1'],
 ['LapplandB1','PhantomB1','ThornsB1'],
 ['LogosB1','ExusiaiG1','ThornsE1'],
 ['LapplandC1','PhantomC1','ExusiaiC1'],
 ['ThornsC1','ExusiaiF2','LapplandC2'],
 ['PhantomD1','ExusiaiB1','ThornsD1'],
 ['ExusiaiF1','ThornsD2','PhantomD2'],
 ['LogosC1','PhantomE1','ExusiaiG2']
]
const {results}=JSON.parse(fs.readFileSync(path.join(dir,'渲染实测.json')))
assert.deepEqual(scenes.flat().sort(),Object.keys(results).sort())
fs.mkdirSync(temp,{recursive:true})
function run(args){
 const r=spawnSync(ffmpeg,['-y','-v','error','-xerror',...args],{windowsHide:true,encoding:'utf8',cwd:temp})
 if(r.status!==0)throw Error(r.stderr||r.error||'ffmpeg')
 return r.stdout
}
for(const suffix of ['','bd'])fs.copyFileSync(path.join(process.env.WINDIR,'Fonts/msyh'+suffix+'.ttc'),path.join(temp,'font'+suffix+'.ttc'))
const sheet=[]
for(const [index,models] of scenes.entries()){
 const inputs=[]
 const filters=['[0:v][1:v][2:v]hstack=inputs=3','pad=1728:972:0:104:color=0x242834']
 const rule=(x,y,w,h,c)=>filters.push('drawbox=x='+x+':y='+y+':w='+w+':h='+h+':color=0x'+c+':t=fill')
 const text=(s,x,y,px,bold=false,color='f9f7f3')=>{
  assert.ok(!/[':%,;]/.test(s))
  filters.push("drawtext=fontfile=font"+(bold?'bd':'')+".ttc:text='"+s+"':fontcolor=0x"+color+":fontsize="+px+":x="+x+":y="+y)
 }
 const page=('0'+(index+1)).slice(-2)
 rule(38,34,5,32,'f19b74')
 text('Live2D',61,34,30,true,'f5a680')
 text('服设与动作回放',194,34,29,true)
 text('追视折返     /     悬停轻抚     /     待机表情',634,39,23,false,'cbd0df')
 text(page+'   /   11',1540,36,25,true)
 rule(38,90,1652,1,'505764')
 rule(38,89,Math.round((index+1)*1652/scenes.length),3,'ec956d')
 for(const [i,model] of models.entries()){
  const op=model.slice(0,-2),id=model.slice(-2),name=catalog[op].name
  const v=results[model],clip=path.join(dir,v.video),x=288+i*576
  assert.equal(sha(clip),v.videoSHA256)
  inputs.push('-i',clip)
  if(i)rule(576*i,125,1,786,'383e4e')
  text(name+'   '+id,x+'-text_w/2',848,33,true)
  text(v.title,x+'-text_w/2',904,25,false,'d1d5df')
 }
 const file=page+'.mp4'
 run([...inputs,'-filter_complex',filters.join(','),'-threads','6','-an','-c:v','libx264','-crf','15','-preset','veryfast','-pix_fmt','yuv420p',file])
 sheet.push("file '"+file+"'")
 console.log(file,...models)
 if(index===0)run(['-ss','3','-i',file,'-vframes','1','-vf','scale=1152:648','sample.png'])
 if(process.argv.includes('--sample'))break
}
if(!process.argv.includes('--sample')){
 fs.writeFileSync(path.join(temp,'clips.txt'),sheet.join('\n')+'\n')
 const dest=path.join(dir,'五人动作总览.mp4')
 run(['-f','concat','-safe','0','-i','clips.txt','-c','copy','-movflags','+faststart',dest])
 const report=run(['-progress','pipe:1','-i',dest,'-f','null','-'])
 assert.match(report,/^frame=2112\s*$/m)
 fs.writeFileSync(path.join(dir,'总览分组.json'),JSON.stringify({frames:2112,fps:24,seconds:88,sha256:sha(dest),scenes},null,2)+'\n')
 console.log('88s / 2112 frames / 33 models')
}
