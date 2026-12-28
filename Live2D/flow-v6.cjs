// Source-space partitions for the D outfit. Keep the approved colours and linework.
// Source artwork remains in its original files. Each free end has its own mesh.
const fs=require('node:fs'),path=require('node:path'),{PNG}=require('pngjs')
const base=path.join(__dirname,'D'),out=path.join(base,'flow6')
const data={width:750,height:1470,layers:[]}
const test=process.argv.includes('--check')
function save(name,value){
  if(!test){fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,name),value)}
  else if(!fs.readFileSync(path.join(out,name)).equals(Buffer.from(value)))throw Error('Out of date: '+name)
}
function masks(input,name,ids,steps,split){
  const dir=input?input+'/':''
  const rect=require('./D/'+(input?dir+'parts.json':'rig.json')).layers.find(r=>r.id===name)
  const img=PNG.sync.read(fs.readFileSync(path.join(base,dir+rect.file)))
  for(let i=0;i<ids.length;i++){
    let lo=img.width,hi=0,top=img.height,end=0
    for(let y=0;y<img.height;y++)for(let x=0;x<img.width;x++){
      if(img.data[(y*img.width+x)*4+3]&&split(x,y)===i){
        lo=Math.min(lo,x);hi=Math.max(hi,x);top=Math.min(top,y);end=Math.max(end,y)
      }
    }
    lo--;hi++;top--;end++
    const w=hi-lo+1,h=end-top+1,part=new PNG({width:w,height:h})
    for(let j=0;j<h;j++)for(let k=0;k<w;k++){
      let x=lo+k,y=top+j
      if(x<0||y<0||x>=img.width||y>=img.height||split(x,y)!==i)continue
      const pos=(y*img.width+x)*4
      part.data.set(img.data.subarray(pos,pos+4),(j*w+k)*4)
    }
    const id=ids[i],file=id+'.png'
    save(file,PNG.sync.write(part))
    data.layers.push({id,file,x:rect.x+lo,y:rect.y+top,w,h,step:steps[i]})
  }
}
masks('','tie',['tie','cordL','cordM','cordR'],[3.8,2.75,2.75,2.5],(x,y)=>y<64?0:x<27?1:x<38?2:3)
masks('turn','knot',['knot','silkL','silkR'],[3,2,2],(x,y)=>y<20?0:x<37?1:2)
// Bind the lavender bow tails on the two cuff panels separately. The
// trapezoids follow the inked tips; the underside is drawn by collar6.
const cut=(k,x,y)=>{
  if(y<k[0][0])return false
  for(let i=1;i<k.length;i++){
    const [b,lo,hi]=k[i],[a,u,v]=k[i-1]
    if(y<=b){
      const t=(y-a)/(b-a)
      return x>=Math.floor(u+(lo-u)*t)&&x<=Math.ceil(v+(hi-v)*t)
    }
  }
  return false
}
const cuffs={
 L:[[[94,76,85],[101,72,81],[116,64,75],[127,59,71],[131,61,70],[139,65,67]],
    [[96,91,101],[106,92,103],[117,93,105],[127,93,106],[131,93,104],[141,93,96]]],
 R:[[[88,48,57],[103,44,54],[115,42,54],[123,43,54],[133,51,54]],
    [[90,64,72],[108,71,80],[121,75,86],[132,79,81]]]
}
for(const [side,[l,r]] of Object.entries(cuffs))
  masks('turn','sleeveFront'+side,['sleeveFront'+side,'bowA'+side,'bowB'+side],[6,2.1,2.1],
    (x,y)=>cut(l,x,y)?1:cut(r,x,y)?2:0)
save('parts.json',JSON.stringify(data,null,2)+'\n')
console.log('D waist / sailor knot / sleeve bows',data.layers.length)
