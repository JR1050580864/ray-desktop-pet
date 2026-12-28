"""测量新录屏内同一角色的胸前标志相对左右臂饰中点的横向偏移。

python -X utf8 分析/侧身测点.py
也可在命令末附原录屏路径。需要 av、numpy、opencv-python。
只读取人物附近裁剪区，不写视频、音频和桌面截图。
"""
from pathlib import Path
import argparse
import json
from statistics import median

import av
import cv2
import numpy as np


ROOT = Path(__file__).resolve().parent
SOURCE = Path.home() / "Videos" / "2026-12-27 21-18-21.mp4"
ORIGIN = (780, 240)
SAMPLES = {"ray": [210, 440, 140, 100, 240], "fish": [210, 440, 140, 100, 52]}


def decode(path):
    keep = {i + k for sample in SAMPLES.values() for i in sample for k in (-1, 0, 1)}
    out = {}
    with av.open(str(path)) as c:
        for i, f in enumerate(c.decode(video=0)):
            if i not in keep:
                continue
            if (f.width, f.height) != (1280, 720) or abs(f.time - i / 30) > .001:
                raise ValueError("原录屏尺寸或帧时序不一致")
            x, y = ORIGIN
            out[i] = f.to_ndarray(format="bgr24")[y:y+250, x:x+460].copy()
    if set(out) != keep:
        raise ValueError("不完整的录屏")
    return out


def measure(frames, who, i):
    q = frames[i]
    b, g, r = q.astype(np.int16).transpose(2, 0, 1)
    if who == "ray":
        # 袖结局部紫色区域的中位位置，胸结用近正面模板。
        mask = (b - g > 20) & (b - r > 12) & (r > 90) & (g < 185)
        x0, x1, y0, y1 = 55, 91, 138, 163
        x, y, region = 75, 106, q[106:150, 75:148]
        template = frames[240][120:141, 101:122]
    else:
        # 上臂金色饰片及衣襟中间一枚深色衣扣。
        mask = (r > b + 4) & (g > 90)
        x0, x1, y0, y1 = 289, 319, 144, 161
        x, y, region = 302, 138, q[138:150, 302:370]
        template = frames[52][139:148, 333:344]
    marks = []
    for shift in (0, 72):
        v, u = np.where(mask[y0:y1, x0+shift:x1+shift])
        if len(u) < 8:
            raise ValueError(f"{i} 帧 {who} 上臂色块过小")
        marks.append([float(np.median(u))+x0+shift+ORIGIN[0], float(np.median(v))+y0+ORIGIN[1]])
    matches = cv2.matchTemplate(region, template, cv2.TM_CCOEFF_NORMED)
    score, (u, v) = cv2.minMaxLoc(matches)[1::2]
    if score < .43:
        raise ValueError(f"{i} 帧 {who} 胸前图案匹配不足，需人工复核")
    front = [x+u+template.shape[1]//2+ORIGIN[0], y+v+template.shape[0]//2+ORIGIN[1]]
    left, right = [pt[0] for pt in marks]
    return {
        "frame": i, "left": marks[0], "right": marks[1], "front": front,
        "match_ncc": round(score, 3), "span": right-left,
        "offset": front[0] - (left+right)/2
    }


def analyze(path):
    frames = decode(path)
    out = {
        "source": path.name, "size": [1280, 720], "fps": 30,
        "legend": "帧号从 0 开始。坐标为全屏 [x,y]，使用原片像素。left 和 right 表示画面左右。莱伊取两侧紫色袖结和胸结。大肥鱼取两侧上臂金色饰片和衣襟中间深色衣扣。",
        "method": "offset 为胸前标志的 x 减左右臂饰 x 的均值，向右为正。整体平移会抵消。span 为左右臂饰横距。每个姿态取中心帧及相邻各 1 帧的中位数，delta 为右转样本的 offset 减左转样本的 offset。",
        "caveat": "小色块、模板定位及压缩会带来误差，单个测点估计约 1–2 像素。match_ncc 是图案相关峰值。衣装、站位和输入角度不同，这个指标只描述局部图案相对移动，不能据此计算真实角度或反推出绑定参数。近正面样本分开选取。手的可见程度为人工观察，不能从原片确定是遮挡、换图还是透明度控制。",
        "hands": {"210": "大肥鱼画面左手明显露出，右手难以分辨。莱伊两手均可见。",
                  "440": "大肥鱼画面右手明显露出，左手难以分辨。莱伊两手均可见。"},
        "samples": {}, "pairs": []
    }
    for who, selections in SAMPLES.items():
        group = out["samples"][who] = {}
        for i in selections:
            rows = [measure(frames, who, j) for j in [i-1, i, i+1]]
            group[i] = {
                "seconds": round(i / 30, 3),
                "pose": "左转" if i in (140, 210) else "右转" if i in (100, 440) else "近正面",
                "offset": median(row["offset"] for row in rows),
                "span": median(row["span"] for row in rows),
                "frames": rows,
            }
    for left, right in [(210, 440), (140, 100)]:
        row = {"left_frame": left, "right_frame": right}
        for who in SAMPLES:
            a = out["samples"][who][left]["offset"]
            b = out["samples"][who][right]["offset"]
            row[who] = {"left_offset": a, "right_offset": b, "delta": b-a}
        out["pairs"].append(row)
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?", default=SOURCE)
    report = analyze(parser.parse_args().source)
    (ROOT / "侧身测点.json").write_text(json.dumps(report, indent=2, ensure_ascii=False)+"\n", encoding="utf-8")
    print(report["pairs"])
