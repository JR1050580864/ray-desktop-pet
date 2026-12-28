"""在新版 D 原始回放帧上复测眼区、头饰、胸结、腰、裤缝、双鞋。
从项目根目录运行 python 分析/回放复测.py，依赖 numpy、opencv-python。
--frames 指向从 0 开始的连续 690 张 RGBA PNG，--front 为同一视图的正面截图。
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
QA = HERE.parent / "runtime" / ".qa"
# 将 880×1600 的透明原窗按观测窗口 249×453 缩放。
# 用原片第 630 帧的局部模板在 D 正面截图上重新定位，避免跨画面硬对齐。
# x、y、模板半宽、半高、允许横纵搜索距离、最低归一化相关峰。
ANCHORS = {
    "eye": (124, 82, 15, 11, 27, 20, .60),
    "head": (121, 63, 18, 9, 25, 20, .41),
    "chest": (126, 142, 18, 15, 25, 18, .53),
    "waist": (104, 198, 12, 9, 17, 14, .53),
    "shorts": (124, 218, 12, 14, 17, 14, .65),
    "foot": (123, 412, 28, 12, 12, 11, .72),
}
ORIGIN = (710, 243)
W, H = 249, 453


def read(path):
    # cv2.imread 在部分 Windows 环境不能直接读取中文路径。
    rgba = cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_UNCHANGED)
    if rgba is None or rgba.shape != (1600, 880, 4):
        raise ValueError(f"{path} 需要 880×1600 RGBA")
    view = cv2.resize(rgba, (W, H), interpolation=cv2.INTER_AREA)
    grey = cv2.cvtColor(view, cv2.COLOR_BGRA2GRAY)
    grey[view[:, :, 3] < 180] = 96
    return grey


def offset(a, b, c):
    den = 2.0 * (2.0 * b - a - c)
    return (c - a) / den if den > 1e-6 else 0.0


def measure(grey, ref, anchor):
    x, y, rx, ry, dx, dy, threshold = anchor
    template = ref[y - ry:y + ry + 1, x - rx:x + rx + 1]
    region = grey[y - ry - dy:y + ry + dy + 1, x - rx - dx:x + rx + dx + 1]
    score = cv2.matchTemplate(region, template, cv2.TM_CCOEFF_NORMED)
    peak, (u, v) = cv2.minMaxLoc(score)[1::2]
    if not (0 < u < 2 * dx and 0 < v < 2 * dy) or peak < threshold:
        return None
    sx = offset(*map(float, score[v, u - 1:u + 2]))
    sy = offset(*map(float, score[v - 1:v + 2, u]))
    return (ORIGIN[0] + x - dx + u + sx, ORIGIN[1] + y - dy + v + sy, peak)


def summarize(measured, start, end, axis, warnings, name):
    def center(track, frame, key):
        samples = [m[axis] for m in track[frame - 2:frame + 3] if m is not None]
        if len(samples) < 3:
            warnings.append(f"{name} {key} 帧 {frame} 附近有效匹配不足 3 帧，跳过该测点")
            return None
        return float(np.median(samples))

    delta = {}
    for key, track in measured.items():
        a = center(track, start, key)
        b = center(track, end, key)
        delta[key] = b - a if a is not None and b is not None else None
    movement = delta["eye"]
    return {
        "delta_px": {k: None if v is None else round(v, 2) for k, v in delta.items()},
        "relative_to_eye": {
            k: round(v / movement, 3) if v is not None and movement and abs(movement) > 1 else None
            for k, v in delta.items()
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--frames", type=Path, default=QA / "turn")
    parser.add_argument("--front", type=Path, default=QA / "2D-D-front.png")
    parser.add_argument("--original", type=Path, default=HERE / "同屏姿态.json")
    parser.add_argument("--trace", type=Path, default=HERE / "回放轨迹.json")
    parser.add_argument("--out", type=Path, default=HERE / "回放复测.json")
    args = parser.parse_args()
    raw = json.loads(args.original.read_text(encoding="utf-8"))
    count = raw["frames"]
    ref = read(args.front)
    inputs = [args.frames / f"{i}.png" for i in range(count)]
    missing = [p for p in inputs if not p.is_file()]
    if missing:
        parser.error(f"尚缺 {len(missing)}/{count} 帧，首个缺失文件为 {missing[0]}")

    def extract(path):
        gray = read(path)
        return {k: measure(gray, ref, a) for k, a in ANCHORS.items()}

    cv2.setNumThreads(1)
    with ThreadPoolExecutor(max_workers=4) as pool:
        samples = list(pool.map(extract, inputs))
    tracks = {k: [frame[k] for frame in samples] for k in ANCHORS}
    warnings, quality, windows = [], {}, {}
    for key, track in tracks.items():
        invalid = [i for i, row in enumerate(track) if row is None]
        jumps = [i for i in range(1, count) if track[i] and track[i-1] and
                 np.linalg.norm(np.subtract(track[i][:2], track[i-1][:2])) > 9]
        scores = [row[2] for row in track if row]
        quality[key] = {
            "valid": len(scores), "min_ncc": round(min(scores), 3) if scores else None,
            "failed_frames": invalid, "jump_over_9px": jumps,
        }
        if invalid or jumps:
            warnings.append(f"{key} 有 {len(invalid)} 帧未匹配，{len(jumps)} 帧单帧跳变超过 9 px，见 quality")
    for name, window in raw["windows"].items():
        a, b = window["frames"]
        v3 = summarize(tracks, a, b, "xy".index(window["axis"]), warnings, name)
        windows[name] = {
            "frames": [a, b], "seconds": window["seconds"], "axis": window["axis"],
            "ray_v2": window["ray"], "ray_v3": v3, "fish": window["fish"],
        }
        print(name, v3["delta_px"], v3["relative_to_eye"])
    result = {
        "source": raw["source"], "frames": count, "fps": raw["fps"],
        "protocol": "第二版莱伊与大肥鱼的原始测量数据见同屏姿态.json。新版回放按原片的 249×453 像素窗口重新采样，端点各取 5 帧中位数。右、下为正。",
        "calibration": {
            "xywh": [*ORIGIN, W, H],
            "motion_center": [ORIGIN[0] + .5 * W, ORIGIN[1] + .168 * H],
            "formula": "x = (px - 834.5) / 453, y = (319.104 - py) / 453",
            "limits": "根据正面截图与原片鞋底、腿部和服装图案估算窗口。回放无法还原所有系统采样时刻、初始呼吸相位或未被录屏捕捉的指针运动。",
        },
        "legend": "ray_v2、fish 来自原录屏，ray_v3 来自新版 D 回放。eye 为眼区图案，head 为头饰，chest 为胸结，waist 为腰饰，shorts 为裤缝，foot 为鞋。原片大肥鱼另有 thigh 腿环与 chest_wide 领结宽模板。单位为视频像素。relative_to_eye 表示同轴位移与眼区位移之比。",
        "quality": quality, "warnings": warnings, "windows": windows,
        "tracks_note": "新版回放各点为 [原屏幕估计 x, y, NCC 峰值]，从 0 开始，null 表示匹配失败。",
    }
    if args.trace.is_file():
        trace = json.loads(args.trace.read_text(encoding="utf-8-sig"))
        result["calibration"]["replay_settings"] = {
            "origin": trace["origin"], "height": trace["height"],
            "delay_frames": trace.get("delay", 0), "points": len(trace["points"]),
        }
        if len(trace["points"]) != count:
            raise ValueError("回放轨迹和原片帧数不一致")
    serial = {k: [None if v is None else [round(x, 3) for x in v] for v in t] for k, t in tracks.items()}
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2)[:-2] + ',\n  "tracks": ' +
                        json.dumps(serial, separators=(",", ":")) + "\n}\n", encoding="utf-8")
    for warning in warnings:
        print(warning, file=sys.stderr)
    if any(v is None for w in windows.values() for v in w["ray_v3"]["delta_px"].values()):
        raise SystemExit(2)


if __name__ == "__main__":
    main()

