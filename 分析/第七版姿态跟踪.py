"""Estimate visible head and torso pose from v6 spectacles and bow, without inferring OS events."""
from pathlib import Path
import numpy as np, json, cv2, av
ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'.tools'/'v7'
VID=Path.home()/'Videos'/'2026-12-27 23-16-22.mp4'
def decode():
    with av.open(str(VID)) as c:
        assert c.streams.video[0].width==1280
        for i,f in enumerate(c.decode(video=0)):
            assert abs(f.time-i/30)<.002
            yield f.to_ndarray(format='bgr24')[32:332,669:969].copy()
def match(img,temp,x,y,w,h):
    sim=cv2.matchTemplate(img[y:y+h,x:x+w],temp,cv2.TM_CCOEFF_NORMED)
    _,score,_,(u,v)=cv2.minMaxLoc(sim)
    def adjust(a,b,c):
        return float((a-c)/max(.01,2*(2*b-a-c)))*-1
    du=adjust(*sim[v,u-1:u+2]) if 0<u<sim.shape[1]-1 else 0
    dv=adjust(*sim[v-1:v+2,u]) if 0<v<sim.shape[0]-1 else 0
    return (x+u+temp.shape[1]*.5+du,y+v+temp.shape[0]*.5+dv,score)
def build():
    reference=[cv2.resize(cv2.imdecode(np.fromfile(WORK/f'old-{i}.webp',np.uint8),1),(355,645),interpolation=cv2.INTER_AREA) for i in range(5)]
    regions=[(85,56,130,70),(85,155,130,90)]
    neutral=reference[2]
    center=[neutral[82:99,155:195],neutral[188:219,165:195]]
    # Measure the displacement of each landmark in five independent renders.
    # Each yaw-specific patch is matched back to itself at the same scale.
    templates=[]
    for j,patch in enumerate(center):
        choices=[]
        for i,image in enumerate(reference):
            x,y,score=match(image,patch,*regions[j])
            h,w=(9,21) if j==0 else (14,14)
            lx,ly=round(x-w),round(y-h)
            sample=image[ly:ly+2*h,lx:lx+2*w].copy()
            choices.append((sample,lx+w,ly+h))
        templates.append(choices)
    # Screen centre of the D viewport from the midpoint of its unchanged shoes.
    x0=150; y0=.75
    rows=[]
    details=[]
    for n,im in enumerate(decode()):
        if n in list(range(756,780,2))+list(range(955,979,2)):
            img=im[117:232,75:225].copy()
            cv2.putText(img,str(n),(0,14),0,.43,(0,230,255),1,cv2.LINE_AA)
            details.append(img)
        record=[]
        for j,options in enumerate(templates):
            candidates=[]
            for i,(sample,px,py) in enumerate(options):
                x,y,score=match(im,sample,*regions[j])
                rx=(i-2)/2+(x-(px-177.5+x0))/(17.4 if j==0 else 19.8)
                ry=-(y-py-y0)/(14.2 if j==0 else 9.7)
                cost=score-.018*abs(rx-(i-2)/2)-.08*max(abs(rx)-1,0)-.08*max(abs(ry)-1,0)
                candidates.append((cost,rx,ry,score,x,y,i))
            record.append(max(candidates))
        rows.append(record)
    cv2.imencode(".jpg",cv2.resize(np.vstack([np.hstack(details[j:j+6]) for j in range(0,24,6)]),None,fx=1.4,fy=1.4),[1,96])[1].tofile(WORK/"seam.jpg")
    raw=np.array(rows)
    assert len(rows) in (1145,1146)
    def clean(column,threshold,what):
        q=raw[:,column,what]
        valid=np.flatnonzero((raw[:,column,3]>threshold)&(np.abs(q)<1.5))
        v=np.interp(np.arange(len(q)),valid,q[valid])
        med=np.median(np.lib.stride_tricks.sliding_window_view(np.pad(v,2,mode='edge'),5),axis=1)
        v=np.where(abs(med-v)>.17,med,v)
        return np.convolve(np.pad(v,2,mode='edge'),np.array([1,3,5,3,1])/13,'valid')
    head=clean(0,.54,1);chest=clean(1,.64,1)
    vertical=clean(0,.54,2)
    vals=np.array([.72*head+.28*chest,.76*chest+.24*head,vertical]).T.clip(-1,1)
    for j in [0,12,36,65,96,120,150,185,210,240,274,292,305,339,384,550,704,751,760,765,770,781,809,901,953,961,982,990,1010,1100]:
        print(j,np.round(vals[j],2),np.round(raw[j,:,3],2))
    print('confidence',np.round(np.percentile(raw[:,:,3],[1,10,50],axis=0),2))
    print('max step',np.max(abs(np.diff(vals,axis=0)),axis=0))
    info={'source':VID.name,'fps':30,'method':'以第六版五个水平朝向的镜框和胸结匹配原录屏，估计头转、身转和俯仰。最后两项为镜框、胸结模板相关峰值。弱匹配时段做邻近插值，不含真实指针或眨眼记录。','points':np.column_stack([vals,raw[:,:,3]]).round(5).tolist()}
    (ROOT/'分析'/'第七版姿态轨迹.json').write_text(json.dumps(info,ensure_ascii=False),encoding='utf8')
if __name__=='__main__':build()


