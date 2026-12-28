"""复核用户 20-58-54 同屏录屏中莱伊 D 和大肥鱼的局部位移。

运行 python 分析/同屏姿态.py
也可指定原片路径和 --out。依赖 numpy、av、opencv-python。
只读本地视频帧，存储像素位置与匹配分数，不输出桌面内容或声音。
"""
import argparse
import json
from pathlib import Path

import av
import cv2
import numpy as np

DEFAULT = Path.home() / "Videos" / "2026-12-27 20-58-54.mp4"
REF = 630
X0, Y0 = 740, 250
# 基于第 630 帧剪裁区的中心 x、y 及半宽、半高。
POINTS = {
    "ray": {
        "eye": (95, 74, 15, 11),
        "head": (92, 55, 18, 9),
        "chest": (95, 135, 18, 15),
        "waist": (75, 190, 12, 9),
        "shorts": (95, 210, 12, 14),
        "foot": (93, 405, 28, 12),
    },
    "fish": {
        "eye": (344, 69, 15, 12),
        "head": (345, 40, 24, 14),
        "chest": (345, 104, 14, 13),
        "waist": (345, 146, 25, 8),
        "thigh": (345, 245, 28, 11),
        "foot": (350, 392, 24, 14),
        # 第二种宽度复核胸结形变对模板匹配的影响。
        "chest_wide": (345, 104, 24, 16),
    },
}
WINDOWS = [
    ("right", 549, 573, 0),
    ("left", 525, 549, 0),
    ("left_again", 573, 609, 0),
    ("down", 360, 390, 1),
    ("up", 330, 360, 1),
    ("right_early", 51, 78, 0),
    ("left_early", 90, 150, 0),
]


def decode(path):
    with av.open(str(path)) as container:
        for i, f in enumerate(container.decode(video=0)):
            if (f.width, f.height) != (1280, 720) or abs(f.time - i / 30) > 0.0001:
                raise ValueError("分辨率或时间戳不符，请使用原始 20-58-54 录屏")
            roi = f.to_ndarray(format="bgr24")[Y0:680, X0:1210]
            yield cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)


def offset(trio):
    a, b, c = map(float, trio)
    d = 2 * (2 * b - a - c)
    return (c - a) / d if d > 1e-6 else 0.0


def locate(ref, gray, char, key, box):
    x, y, rx, ry = box
    dx, dy = (25, 21)
    if key == "foot":
        dx, dy = 6, 3
    elif char == "ray" and key not in ("eye", "head"):
        dx, dy = 13, 11
    template = ref[y - ry:y + ry + 1, x - rx:x + rx + 1]
    search = gray[y - ry - dy:y + ry + dy + 1, x - rx - dx:x + rx + dx + 1]
    corr = cv2.matchTemplate(search, template, cv2.TM_CCOEFF_NORMED)
    v, u = np.unravel_index(corr.argmax(), corr.shape)
    sx = offset(corr[v, u - 1:u + 2]) if 0 < u < 2 * dx else 0
    sy = offset(corr[v - 1:v + 2, u]) if 0 < v < 2 * dy else 0
    return X0 + x - dx + u + sx, Y0 + y - dy + v + sy, float(corr[v, u])


def summarize(tracks, a, b, axis):
    # 端点各取相邻 5 帧中位数，降低单帧编码噪声、衣料变形与眨眼的影响。
    def center(track, i):
        return np.median(track[i - 2:i + 3, axis])

    delta = {k: center(t, b) - center(t, a) for k, t in tracks.items()}
    relative = {k: v / delta["eye"] for k, v in delta.items()}
    return {
        "delta_px": {k: round(v, 2) for k, v in delta.items()},
        "relative_to_eye": {k: round(v, 3) for k, v in relative.items()},
    }


def report(path):
    frames = list(decode(path))
    if len(frames) != 690:
        raise ValueError("实际视频画面数量与本次分析的 690 帧不符")
    motion = {
        char: {key: np.array([locate(frames[REF], f, char, key, box) for f in frames])
               for key, box in points.items()}
        for char, points in POINTS.items()
    }
    result = {
        "source": path.name, "fps": 30, "frames": len(frames), "reference_frame": REF,
        "legend": {
            "ray": "莱伊 D。眼区、太阳镜、胸前结、腰绳结、短裤中缝、双鞋。",
            "fish": "大肥鱼。眼区、头饰、领结、腰封、腿环、双鞋。chest_wide 是同一领结的宽模板复核。",
            "axis": "录屏像素，原点左上，x 向右、y 向下为正。帧号从 0 开始。",
            "delta_px": "结束与起始位置之差。两个位置各取前后 2 帧与自身共 5 帧的中位数。",
            "relative_to_eye": "该角色同段局部位移除以眼区位移。负值代表反向。",
            "limitations": "局部图案有透视变形，各取点处于不同深度，眼区包含睫毛、发际与周围皮肤。数值近似，不代表瞳孔转角、骨骼坐标或原软件参数。两位角色相对鼠标的位置不同。",
            "tracks": "各点数组按视频帧号索引。每帧为 [x, y, 归一化相关峰值]。峰值用于复核局部匹配，不是置信概率。"
        },
        "windows": {},
        "ranges": {},
        "tracks": {},
    }
    for name, a, b, axis in WINDOWS:
        result["windows"][name] = {
            "frames": [a, b], "seconds": [round(a / 30, 3), round(b / 30, 3)], "axis": "xy"[axis],
            **{char: summarize(t, a, b, axis) for char, t in motion.items()},
        }
    for char, tracks in motion.items():
        result["ranges"][char] = {
            key: {"p95_minus_p05_xy": np.ptp(np.percentile(t[:, :2], [5, 95], axis=0), axis=0).round(2).tolist()}
            for key, t in tracks.items()
        }
        result["tracks"][char] = {k: t.round(3).tolist() for k, t in tracks.items()}
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?", default=DEFAULT)
    parser.add_argument("--out", type=Path, default=Path(__file__).with_suffix(".json"))
    args = parser.parse_args()
    data = report(args.source)
    for key, info in data["windows"].items():
        print(key, *(f"{c} {info[c]['delta_px']}" for c in ("ray", "fish")))
    tracks = data.pop("tracks")
    body = json.dumps(data, ensure_ascii=False, indent=2)
    args.out.write_text(body[:-2] + ',\n  "tracks": ' +
                        json.dumps(tracks, ensure_ascii=False, separators=(",", ":")) +
                        "\n}\n", encoding="utf-8")


if __name__ == "__main__":
    main()

