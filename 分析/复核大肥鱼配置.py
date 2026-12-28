"""只读统计工坊版大肥鱼的 JSON，可按参数 ID 追踪有非零权重的上下游。"""

import argparse
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path


DEFAULT = Path(r"C:\Program Files (x86)\Steam\steamapps\workshop\content\3339420\3858258808\DeepSeek")


def inspect_layers(root):
    """只读取 PSD 的图层目录，包含隐藏层和参考层。"""
    try:
        from psd_tools import PSDImage
    except ImportError as error:
        raise ValueError("查图层需要 psd-tools。只复核 JSON 时不必加 --psd。") from error

    document = PSDImage.open(root.parent / "psd" / "大肥鱼公皮分享拆分.psd")
    layers = list(document.descendants())
    print("PSD 画幅", document.size, "对象类型", dict(Counter(v.kind for v in layers)))
    for group in layers:
        if group.is_group():
            count = sum(v.kind == "pixel" for v in group.descendants())
            print(group.name, "像素图层", count)


def inspect(root, parameters):
    def load(suffix):
        path = root / f"大肥鱼.{suffix}.json"
        return json.loads(path.read_text(encoding="utf-8-sig"))

    model = load("model3")["FileReferences"]
    display = load("cdi3")
    physics = load("physics3")
    digest = hashlib.sha256((root / "大肥鱼.physics3.json").read_bytes()).hexdigest()
    print("物理配置 SHA-256", digest)
    print("参数、分组", len(display["Parameters"]), len(display["ParameterGroups"]))
    print("贴图数", len(model["Textures"]), "显式表情", [e["Name"] for e in model.get("Expressions", [])])
    print("显式动作组", list(model.get("Motions", {})))
    print("目录中动作、表情文件数", *(sum(1 for _ in root.rglob(mask)) for mask in ("*.motion3.json", "*.exp3.json")))
    if (root / "大肥鱼.vtube.json").is_file():
        print("VTube 热键类型", dict(Counter(h["Action"] for h in load("vtube")["Hotkeys"])))

    settings = physics["PhysicsSettings"]
    print("物理帧率、设置数", physics["Meta"].get("Fps"), len(settings))
    print("输入、输出、物理节点条数", *(sum(len(s[k]) for s in settings) for k in ("Input", "Output", "Vertices")))
    names = {e["Id"]: e["Name"] for e in physics["Meta"]["PhysicsDictionary"]}
    readers, writers = defaultdict(list), defaultdict(list)
    for setting in settings:
        for key, target, index in (("Input", "Source", readers), ("Output", "Destination", writers)):
            ids = {e[target]["Id"] for e in setting[key] if e["Weight"] != 0}
            for param in ids:
                index[param].append(setting["Id"])
    print("非零权重的输入、输出、兼作输入输出的 ID 数", len(readers), len(writers), len(readers.keys() & writers.keys()))
    print("多个设置写同一参数", ", ".join(sorted(k for k, v in writers.items() if len(v) > 1)))
    print("有非零输出的 Divider 参数数", sum(k.startswith("Divider") for k in writers))
    for param in ("ParamEyeBallX", "ParamEyeBallY", "ParamBreath", "WingRotation"):
        print(param, "直接读取组数", len(readers.get(param, [])))
    for param in parameters:
        print(f"\n{param}")
        for label, mapping in (("写入", writers), ("读取", readers)):
            print(label, len(mapping.get(param, [])), "组")
            for group in mapping.get(param, []):
                print(" ", group, names.get(group, ""))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=DEFAULT, help="包含大肥鱼.model3.json 的 DeepSeek 文件夹")
    parser.add_argument("--psd", action="store_true", help="另查旁边 psd 文件夹的原画分层，需要 psd-tools")
    parser.add_argument("parameters", nargs="*", help="待定位的参数 ID，如 key4、key5")
    args = parser.parse_args()
    try:
        inspect(args.root, args.parameters)
        if args.psd:
            inspect_layers(args.root)
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f"检查配置失败，请核对 --root 路径与工坊版本。{error}\n")
