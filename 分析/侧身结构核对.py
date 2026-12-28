"""只读检查工坊 PSD 目录与 JSON，并用桌宠自己的 WASM 对四套莱伊做受控横转。

在项目根目录执行
uv run --offline --no-project --with psd-tools python -X utf8 分析/侧身结构核对.py
不读取大肥鱼的运行模型和贴图。仅在本脚本旁写入统计结果。
"""
from collections import Counter
from pathlib import Path
import argparse
import json
import subprocess

from psd_tools import PSDImage

PROJECT = Path(__file__).resolve().parents[1]
STEAM = Path(r"C:\Program Files (x86)\Steam\steamapps\workshop\content\3339420\3858258808")


def fish(root):
    doc = PSDImage.open(root / "psd" / "大肥鱼公皮分享拆分.psd")
    groups = {}
    targets = {"脸", "五官", "左眼", "右眼", "鼻子", "脖子", "胸衣", "领子", "腰部衣服",
               "袖子←", "袖子→", "手←", "手→", "下侧发", "侧发", "前发", "后发"}
    for layer in doc.descendants():
        if not layer.is_group() or layer.name not in targets:
            continue
        groups[layer.name] = sum(x.kind == "pixel" for x in layer.descendants())
    physics = json.loads((root / "DeepSeek" / "大肥鱼.physics3.json").read_text(encoding="utf-8-sig"))
    labels = {g["Id"]: g["Name"] for g in physics["Meta"]["PhysicsDictionary"]}
    counts = Counter()
    selected = {}
    for row in physics["PhysicsSettings"]:
        inputs = {e["Source"]["Id"]: [e["Weight"], e["Reflect"]] for e in row["Input"] if e["Weight"]}
        counts.update(inputs.keys())
        n = int(row["Id"].removeprefix("PhysicsSetting"))
        if n in {1, 4, 11, 13, 27, 50, 54, 59, 64, 72, 73, 76, 78}:
            selected[n] = dict(name=labels[row["Id"]], inputs=inputs,
                               outputs=[e["Destination"]["Id"] for e in row["Output"] if e["Weight"]])
    return {
        "scope": "原稿像素层计数包含隐藏层和参考层。子组嵌套，不能相加。模型是否实际显示这些片、怎样换序与遮挡，无法仅由此判断。",
        "psd_groups": groups,
        "direct_reader_groups": {k: counts[k] for k in ["ParamAngleX", "ParamBodyAngleX"]},
        "key": "物理组编号，输入数对为原文件中的权重和 Reflect 标志。输出仅列非零权重的参数，不推断实际转角或网格形状。",
        "physics": selected,
    }


PROBE = r"""
import fs from 'node:fs'
import {Behavior} from './runtime/motion.mjs'
import {drape} from './runtime/drape.mjs'
const sheet=JSON.parse(fs.readFileSync('shared/ray.json'))
const wasm=new WebAssembly.Module(fs.readFileSync('runtime/lib/p2l_runtime.wasm'))
const driver=fs.readFileSync('runtime/puppet.mjs','utf8')
const bindings=[...driver.matchAll(/^\s*set\('([^']+)'/gm)].map(m=>'Param'+m[1])
if(!driver.includes("set('AngleX',f.turn.neck*1.34)") || bindings.includes('ParamBodyAngleX'))
  throw Error('The driver no longer matches the third revision. Review this test before rerunning.')
const round=x=>Math.round(x*1000)/1000
function inspect(id) {
 const a=new WebAssembly.Instance(wasm,{}).exports
 const buf=fs.readFileSync('Live2D/'+id+'/export/'+id+'.p2lrt')
 const ptr=a.p2l_alloc(buf.length), tmp=a.p2l_alloc(4096)
 new Uint8Array(a.memory.buffer,ptr,buf.length).set(buf)
 const rig=a.p2l_rig_load(ptr,buf.length,tmp,4096)
 if(!rig) throw Error('Load failed '+id)
 const names=k=>Array.from({length:a['p2l_'+k+'_count'](rig)},(_,i)=>{
   const s=new Uint8Array(a.memory.buffer,a['p2l_'+k+'_id'](rig,i))
   return new TextDecoder().decode(s.subarray(0,s.indexOf(0)))
 })
 const meshIds=names('mesh'), params=names('parameter')
 const meshes=meshIds.map((name,i)=>{
   const index=a.p2l_mesh_indices(rig,i,tmp)
   const length=new Uint32Array(a.memory.buffer,tmp,1)[0]
   return {name,vertices:a.p2l_mesh_vertex_count(rig,i),indices:new Uint32Array(a.memory.buffer,index,length).slice()}
 })
 a.p2l_canvas(rig,tmp,tmp+4)
 const [width,height]=new Float32Array(a.memory.buffer,tmp,2)
 const p={width,height,meshes,meshIds,update:dt=>a.p2l_update(rig,dt),meshVertices:i=>meshes[i].surface||
    new Float32Array(a.memory.buffer,a.p2l_mesh_vertices(rig,i),2*meshes[i].vertices)}
 a.p2l_behaviors(rig,0)
 const fabric=drape(p,id)
 const ranges={}
 const watched=['ParamAngleX','ParamBodyAngleX']
 for(const name of watched){
   a.p2l_parameter_range(rig,params.indexOf(name),tmp,tmp+4,tmp+8)
   ranges[name]=Array.from(new Float32Array(a.memory.buffer,tmp,2))
 }
 const orders=new Set(),opacities=[],positions=[],native=[],final=[]
 const spans=()=>meshes.map((m,i)=>{
   const v=p.meshVertices(i),x=v.filter((_,j)=>j%2===0)
   return Math.max(...x)-Math.min(...x)
 })
 const b=new Behavior(sheet,()=>.5)
 for(let n=0;n<300;n++){
   const t=n/60, x=n<60?0:n<120?-.9:n<180?.9:.9*Math.cos((t-3)*Math.PI*3)
   const f=b.step(1/60,x,-.13)
   const lid=1-.125*Math.max(0,-f.gazeY)*(1-f.smile)+.038*Math.min(1,Math.abs(f.gazeX-f.turn.neck)*1.4)
   const input={AngleX:f.turn.neck*1.34,AngleY:f.turn.lookUp*1.09-f.pet*.43,AngleZ:-.22*f.roll,
     EyeLOpen:f.eyeL*lid,EyeROpen:f.eyeR*lid,EyeBallX:Math.max(-1,Math.min(1,1.15*f.gazeX-.19*f.turn.neck)),
     EyeBallY:.96*f.gazeY-.1*f.turn.lookUp,Breath:.23+.18*f.breath}
   for(const [name,value] of Object.entries(input))a.p2l_set_parameter(rig,params.indexOf('Param'+name),value)
   p.update(1/60)
   const paramsNow=new Float32Array(a.memory.buffer,a.p2l_parameter_current(rig),params.length)
   positions.push(watched.map(k=>paramsNow[params.indexOf(k)]))
   const count=a.p2l_render_commands(rig,tmp,1024)
   orders.add(Array.from(new Int32Array(a.memory.buffer,tmp,count)).join(','))
   opacities.push(meshes.map((_,i)=>a.p2l_mesh_opacity(rig,i)))
   const frame=[59,119,179].includes(n)
   if(frame)native.push(spans())
   fabric.apply(f)
   if(frame)final.push(spans())
   fabric.restore()
 }
 const spansByPart={}
 for(const key of ['Face','EyewhiteR','EyewhiteL','Topwear','HandwearR','HandwearL','Bottomwear']){
   const idx=meshIds.indexOf('ArtMesh'+key)
   spansByPart[key]=[native,final].map(samples=>samples.slice(1).map(r=>round(r[idx]/samples[0][idx])))
 }
 return {mesh_count:meshes.length,parameter_count:params.length,ranges,
    observed: Object.fromEntries(watched.map((key,i)=>[key,[Math.min(...positions.map(x=>x[i])),Math.max(...positions.map(x=>x[i]))].map(round)])),
    render_orders:orders.size,opacity_changes:Object.fromEntries(meshIds.map((name,i)=>{
      const values=opacities.map(v=>v[i])
      return [name,[Math.min(...values),Math.max(...values)].map(round)]
    }).filter(([,r])=>r[0]!==r[1])),span_ratios:spansByPart,
    ...(id==='D'?{draw_sequence:[...orders][0].split(',').map(n=>meshIds[+n])}:{})}
}
console.log(JSON.stringify({bindings,outfits:Object.fromEntries([...'ABCD'].map(id=>[id,inspect(id)]))}))
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workshop", type=Path, default=STEAM)
    args = parser.parse_args()
    ray = subprocess.run(["node", "--input-type=module"], check=True, text=True, encoding="utf8",
                         cwd=PROJECT, input=PROBE, capture_output=True)
    data = {
        "fish": fish(args.workshop),
        "ray_protocol": "第三版本地桌宠的受控测试，每套 60 Hz 共 300 帧，正面、左转、右转各 1 秒，再连续折返 2 秒。此处不是录屏跟踪。ranges 为 WASM 参数范围，observed 为本测试中实际参数值，二者均不等于屏幕可见转角。render_orders 统计原生绘制顺序有多少种，opacity_changes 仅列原生不透明度变化的图层及极值，精度为千分之一。表情叠绘不在此列。",
        "span_ratios": "每个部位两行。第一行是模型原生求值，第二行叠加桌宠局部网格变形。每行依次为向左、向右时网格横向包围宽度与正面之比，含透明补边。各采样对应第 59、119、179 帧，呼吸等照常运行。宽度有变化不等同于发生遮挡或出现新侧面。",
        "ray": json.loads(ray.stdout),
    }
    path = Path(__file__).with_suffix(".json")
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(path)


if __name__ == "__main__":
    main()
