"""只读核对大肥鱼工坊配置与莱伊 D 套第七版四角眼位，结果写到终端。

python -X utf8 分析/第八版参考模型.py --v7
uv run --offline --no-project --with psd-tools python -X utf8 分析/第八版参考模型.py --psd
"""
import argparse
import hashlib
import json
import subprocess
from collections import defaultdict
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
DEFAULT = Path(r"C:\Program Files (x86)\Steam\steamapps\workshop\content\3339420\3858258808")


def trace(root, extra):
    config = root / "DeepSeek" / "大肥鱼.physics3.json"
    raw = config.read_bytes()
    data = json.loads(raw.decode("utf-8-sig"))
    labels = {v["Id"]: v["Name"] for v in data["Meta"]["PhysicsDictionary"]}
    rows = {int(v["Id"].removeprefix("PhysicsSetting")): v for v in data["PhysicsSettings"]}
    print("SHA256", hashlib.sha256(raw).hexdigest())
    print("标注频率", data["Meta"].get("Fps"), "物理组", len(rows))
    readers, writers = defaultdict(set), defaultdict(set)
    for n, row in rows.items():
        for k, port, table in [("Input", "Source", readers), ("Output", "Destination", writers)]:
            for e in row[k]:
                if e["Weight"]:
                    table[e[port]["Id"]].add(n)
    for term in ("AngleX", "AngleY", "AngleZ", "ParamAngleX", "ParamAngleY", "ParamAngleZ",
                 "PupilX", "PupilY", "ParamEyeLOpen", "ParamEyeROpen", "ParamEyeBallX",
                 "ParamEyeBallY", "ParamBreath", "EyeSmile", "AngleXbs2", "AngleXbs3"):
        print(term, "写", sorted(writers[term]), "读", sorted(readers[term]))
    for start, end in ((24, 33), (34, 41), (44, 45), (47, 49), (50, 55), (82, 89), (102, 105)):
        count = sum(any(start <= group <= end for group in groups) for groups in writers.values())
        print(f"第 {start}–{end} 组，非零输出参数去重后 {count} 个")
    print("格式  参数名@输入类型/权重，前缀 ! 表示 Reflect，# 为输出顶点序号")
    def port(e, name):
        sign = "!" if e["Reflect"] else ""
        idx = f"#{e['VertexIndex']}" if name == "Destination" else ""
        return f"{sign}{e[name]['Id']}@{e['Type']}/{e['Weight']:g}{idx}"
    selected = set(extra or [1, 2, 3, 4, 8, 9, 10, 11, *range(24, 56), 64, 65, 66, *range(82, 93),
                             *range(98, 106), 140, 141, 165, 176])
    for n in sorted(selected):
        row = rows[n]
        src = " ".join(port(e, "Source") for e in row["Input"] if e["Weight"])
        dst = " ".join(port(e, "Destination") for e in row["Output"] if e["Weight"])
        print(n, labels[row["Id"]], src, "→", dst or "无非零权重输出")
        if n in [50, 51, 54, 55]:
            print("    节点半径", [v["Radius"] for v in row["Vertices"][1:]])


def layers(root):
    from psd_tools import PSDImage
    # Only inspect layer labels, flags and parent relationships. No pixel rendering or export.
    doc = PSDImage.open(root / "psd" / "大肥鱼公皮分享拆分.psd")
    for g in doc.descendants():
        if not g.is_group() or g.name not in {
            "五官", "左眼", "右眼", "脸", "嘴", "鼻子", "前发", "侧发", "下侧发", "表情"
        }:
            continue
        leaves = [v for v in g.descendants() if v.kind == "pixel"]
        print(f"{g.parent.name}/{g.name}", "像素层", len(leaves),
              "可见标记", sum(v.is_visible() for v in leaves), "剪贴标记", sum(v.clipping for v in leaves))
        if g.name in {"左眼", "右眼"}:
            run = 0
            for v in leaves[1:]:
                if not v.clipping:
                    break
                run += 1
            print("   ", leaves[0].name, "之后的连续剪贴层", run,
                  "  命名明确的层", [v.name for v in leaves if not v.name.startswith("图层")])


# Run only the project's own V7 implementation, without starting the desktop program.
TEST7 = r"""
import {readFileSync} from 'node:fs'
import {Behavior} from './runtime/motion.mjs'
import {makeShape7} from './runtime/puppet7.mjs'
import {expression7} from './runtime/portrait7.mjs'

const mod = new WebAssembly.Module(readFileSync('runtime/lib/p2l_runtime.wasm'))
const file = readFileSync('Live2D/D/export/D.p2lrt')
const sheet = JSON.parse(readFileSync('shared/ray.json'))
const clamp = v => Math.max(-1,Math.min(1,v))
const mid = vs => [0,1].map(j=>{
  const a = vs.map(v=>v[j])
  return (Math.max(...a)+Math.min(...a))/2
})
const rounded = x => +x.toFixed(6)

function measure(x,y) {
  const a = new WebAssembly.Instance(mod,{}).exports
  const ptr = a.p2l_alloc(file.length), tmp = a.p2l_alloc(4096)
  new Uint8Array(a.memory.buffer,ptr,file.length).set(file)
  const rig = a.p2l_rig_load(ptr,file.length,tmp,4096)
  if(!rig)throw Error('D rig failed to load')
  const names = k => Array.from({length:a['p2l_'+k+'_count'](rig)},(_,i)=>{
    const s = new Uint8Array(a.memory.buffer,a['p2l_'+k+'_id'](rig,i))
    return new TextDecoder().decode(s.subarray(0,s.indexOf(0)))
  })
  a.p2l_canvas(rig,tmp,tmp+4)
  const [width,height] = new Float32Array(a.memory.buffer,tmp,2)
  const unit = height/980, meshes = names('mesh'), params = names('parameter')
  function index(labels,name){
    const i=labels.indexOf(name)
    if(i<0)throw Error('Missing '+name)
    return i
  }
  a.p2l_behaviors(rig,0)
  const b = new Behavior(sheet,()=>.5), shape = makeShape7(), dt=1/60
  let v
  for(let i=0;i<90;i++){
    const f = b.step(dt,x,y)
    const attention=Math.min(1,Math.abs(f.gazeX-f.turn.neck)*1.4)
    const lid=1-.125*Math.max(0,-f.gazeY)*(1-f.smile)+.038*attention
    const pose={...f,eyeL:f.eyeL*lid,eyeR:f.eyeR*lid,attention}
    v=shape('D',pose,dt)
    expression7(v,pose)
    const input={EyeLOpen:pose.eyeL,EyeROpen:pose.eyeR,
      EyeBallX:clamp(1.11*f.gazeX-.24*v.yaw),EyeBallY:.96*f.gazeY-.1*f.turn.lookUp}
    for(const [key,val] of Object.entries(input)){
      a.p2l_set_parameter(rig,index(params,'Param'+key),val)
    }
    a.p2l_update(rig,dt)
  }
  const P=v.project
  const p=P('skin',-20,156),q=P('skin',20,156)
  const theta=Math.atan2(q[1]-p[1],q[0]-p[0])
  const values={x,y,turn:rounded(v.yaw),skin_deg:rounded(theta*180/Math.PI)}
  for(const [raw,name] of [['Eyewhite','eye'],['Irides','iris'],['Eyelash','lash']]){
    const sides=['L','R'].map(side=>{
      const i=index(meshes,'ArtMesh'+raw+(side==='L'?'R':'L'))
      const n=a.p2l_mesh_vertex_count(rig,i)
      const u=new Float32Array(a.memory.buffer,a.p2l_mesh_vertices(rig,i),2*n)
      const pts=Array.from({length:n},(_,j)=>[(u[2*j]-width/2)/unit,u[2*j+1]/unit])
      return {base:mid(pts),screen:mid(pts.map(t=>P(name+side,...t)))}
    })
    const [l,r]=sides
    const dx=r.screen[0]-l.screen[0],dy=r.screen[1]-l.screen[1]
    values[name]={source:[...l.base,...r.base].map(rounded),dx:rounded(dx),dy:rounded(dy),
      perpendicular:rounded(dy*Math.cos(theta)-dx*Math.sin(theta))}
  }
  return values
}
const poses=[]
for(const y of [.9,0,-.9])for(const x of [-.9,0,.9]){
  if(!x&&!y)continue // head hover triggers another expression
  poses.push(measure(x,y))
}
console.log(JSON.stringify(poses))
"""


def measure7():
    output = subprocess.run(["node", "--input-type=module"], input=TEST7, text=True, encoding="utf-8",
                            cwd=PROJECT, stdout=subprocess.PIPE, check=True)
    print("v7 右减左。dy 为投影包围盒中心高度差，perpendicular 为沿脸部局部纵轴的差值。")
    print("source 为变形前左右网格中心 (xL, yL, xR, yR)。坐标在 980 高度画布上。")
    for row in json.loads(output.stdout):
        print(json.dumps(row, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=DEFAULT, help="工坊项目根目录，内含 DeepSeek 和 psd")
    parser.add_argument("--psd", action="store_true", help="另查 PSD 图层标记，依赖 psd-tools")
    parser.add_argument("--v7", action="store_true", help="用本地 Node 运行 D 套第七版眼区测点")
    parser.add_argument("groups", nargs="*", type=int, help="仅列指定物理组的非零输入输出")
    args = parser.parse_args()
    trace(args.root, args.groups)
    if args.psd:
        layers(args.root)
    if args.v7:
        measure7()
