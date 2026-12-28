"""读取本次 1280×720 录屏，估计画面中各色块中心，零基帧号。只打印数值。"""
import sys
from pathlib import Path

import cv2
import numpy as np


VIDEO = Path.home() / 'Videos' / '2026-12-27 18-26-57.mp4'


def measure(image):
    def patch(x, y, right, bottom):
        return cv2.split(image[y:bottom, x:right].astype(np.int16))

    def center(mask, x, y):
        rows, cols = np.nonzero(mask)
        if not len(rows):
            return np.nan, np.nan
        return cols.mean() + x, rows.mean() + y

    # 暖色脸部。在转头时脸的可见面积也会变化。
    b, g, r = patch(933, 99, 1088, 158)
    face = center((r > 175) & (r - g > 6) & (r - b > 1), 933, 99)
    # 鞋尖的深色块与尾鳍所在右下区域的高饱和蓝块。
    b, g, r = patch(951, 582, 1064, 610)
    shoes = center((r < 72) & (g < 72), 951, 582)
    b, g, r = patch(1050, 360, 1200, 515)
    fin = center((b - r > 50) & (r < 100) & (b - g > 29), 1050, 360)
    # 仅作为核对表情的候选信号。颜色本身不能识别眼睛形状。
    b, g, r = patch(942, 108, 1080, 150)
    pink = np.count_nonzero((r-g > 50) & (b-g > 33) & (r > b-10) & (r > 92))
    return *face, *shoes, *fin, pink


def scan(path):
    video = cv2.VideoCapture(str(path))
    if not video.isOpened():
        raise FileNotFoundError(path)
    try:
        if tuple(video.get(i) for i in (3, 4, 5)) != (1280, 720, 30):
            raise ValueError("此脚本的取样区域仅适用于本次 1280×720、30 fps 原片")
        while True:
            ok, frame = video.read()
            if not ok:
                break
            yield measure(frame)
    finally:
        video.release()


if __name__ == '__main__':
    print('frame,time_s,face_x,face_y,shoe_x,shoe_y,fin_x,fin_y,pink_pixels')
    for i, values in enumerate(scan(Path(sys.argv[1]) if len(sys.argv)>1 else VIDEO)):
        print(i, f'{i/30:.3f}', *(f'{value:.1f}' for value in values), sep=',')
