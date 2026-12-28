"""保留原始指针置信度并生成连续回放。首尾缺测沿用最近点，内部仅做线性插值。"""
import json
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parent
path=root.parent/'.tools'/'turn'/'pointer.json'
raw=json.loads(path.read_text(encoding='utf-8'))
points=raw['points']
valid=[i for i,p in enumerate(points) if p is not None]
assert len(points)==690 and len(valid)>500
xy=[np.interp(range(len(points)),valid,[points[i][j] for i in valid]) for j in [0,1]]
track={
    'note':'画面坐标，单位为屏幕像素。每项依次为 x、y、提取置信度。缺测时置信度为 0，区间内线性插值，首尾沿用最近位置。delay 是按第二版运动估计的画面延迟，单位为帧，仅用于录制。',
    'origin':[834.5,319.104],'height':453,'delay':1.125,'fps':30,
    'estimated':[i for i,p in enumerate(points) if p is None],
    'points':[[round(float(x),3),round(float(y),3),0 if points[i] is None else points[i][2]] for i,(x,y) in enumerate(zip(*xy))]
}
(root/'回放轨迹.json').write_text(json.dumps(track,ensure_ascii=False),encoding='utf-8')
print(len(valid),'detected,',len(track['estimated']),'estimated.')

