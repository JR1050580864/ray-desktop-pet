"""合成用户授权的两段原录屏和当前 Live2D 回放。只取桌宠附近画面，不带桌面音频。"""
import json
from pathlib import Path
from functools import lru_cache
from statistics import median
import av
import cv2
import numpy as np
from PIL import Image,ImageFont,ImageDraw

HERE=Path(__file__).resolve().parent
QA=HERE.parent/'runtime'/'.qa'
OUT=HERE.parent/'预览'
RAW=Path.home()/'Videos'
INK='#262638'
MUTED='#6d6771'
PAPER='#faf8f5'
RED='#a43254'
BLUE='#306c91'
RULE='#ddd8d6'
FOG='#eeebf0'
WIDTH,HEIGHT=1440,960
LEFT=(36,498,960)
COLORS=(MUTED,BLUE,RED)
def read(path):return json.loads((HERE/path).read_text(encoding='utf-8'))
@lru_cache(None)
def font(size,bold):
    return ImageFont.truetype('C:/Windows/Fonts/msyh'+('bd' if bold else '')+'.ttc',size)
def text(d,x,y,s,size,color=INK,b=False,right=False):
    d.text((x,y),s,anchor='rm' if right else 'lm',font=font(size,b),fill=color)
def rect(d,x,y,w,h,color):
    if w>0 and h>0:d.rectangle((x,y,x+w-1,y+h-1),fill=color)
def header(title,topic,face=False):
    im=Image.new('RGB',(WIDTH,HEIGHT),PAPER)
    d=ImageDraw.Draw(im)
    text(d,36,40,'莱伊',36,RED,True)
    text(d,147,42,'/    '+title,27,INK,True)
    text(d,1404,43,topic,24,MUTED,False,True)
    rect(d,36,79,1368,1,RULE)
    for x,col,name,legend in zip(LEFT,COLORS,('莱伊 · 第二版','大肥鱼','莱伊 · 第三版'),
        ('B  ·  交互演示','上次录屏','B  ·  交互演示') if face else ('D  ·  同屏原片','同屏原片','D  ·  指针回放')):
        rect(d,x,102,5,23,col)
        text(d,x+15,113,name,24,col,True)
        text(d,x+444,114,legend,19,MUTED,False,True)
    return im
def bottom(im,caption,seconds,frac):
    d=ImageDraw.Draw(im)
    text(d,36,927,caption,21,INK)
    text(d,1404,927,seconds,22,MUTED,True,True)
    rect(d,36,954,1368,5,RULE)
    rect(d,36,954,round(frac*1368),5,RED)
def decode(when):
    with av.open(str(RAW/('2026-12-27 '+when+'.mp4'))) as c:
        for n,f in enumerate(c.decode(video=0)):
            yield n,f
def sources(frame,n):
    pix=frame.to_ndarray(format='rgb24')
    raw=[Image.fromarray(cv2.resize(pix[241:683,x-130:x+130],(444,755),interpolation=cv2.INTER_CUBIC))
        for x in (834,1090)]
    name=QA/'turn'/f'{n}.png'
    pixels=cv2.imdecode(np.fromfile(name,dtype=np.uint8),cv2.IMREAD_UNCHANGED)
    if pixels.shape!=(1600,880,4):raise ValueError(name)
    img=Image.fromarray(cv2.cvtColor(cv2.resize(pixels,(425,774),interpolation=cv2.INTER_AREA),cv2.COLOR_BGRA2RGBA))
    third=Image.new('RGB',(444,755),FOG)
    third.paste(img,(10,3),img)
    return raw+[third]

def slow(part,frame,panels,tracks,window):
    horizontal=part=='right'
    axis=0 if horizontal else 1
    a,b=window['frames']
    im=header('右转时，腰跟着往哪走' if horizontal else '低头时，肩腰跟下多少','三分之一速     /     原片 %.2f 秒'%(frame/30))
    d=ImageDraw.Draw(im)
    keys=('eye','head','chest','waist')
    labels=('眼区','头饰','胸结','腰部')
    for x,c,p,t in zip(LEFT,COLORS,panels,tracks):
        im.paste(p.crop((0,0,444,494)),(x,143))
        rect(d,x,637,444,259,'#f3f0ed' if c!=RED else '#f2eef1')
        text(d,x+19,667,'向左   ←    横移    →   向右' if horizontal else '向上   ←    纵移    →   向下',18,MUTED)
        text(d,x+428,667,'像素',17,MUTED,False,True)
        for k,(key,label) in enumerate(zip(keys,labels)):
            y=716+47*k
            def center(i):
                points=[r[axis] for r in t[key][i-2:i+3] if r]
                return median(points) if len(points)>=3 else None
            dest=center(frame)
            text(d,x+19,y,label,21,INK)
            centerx=x+210
            rect(d,centerx-134,y-1,268,2,'#dcd6d7')
            rect(d,centerx,y-11,1,22,'#9e969c')
            if dest is None or center(a) is None:
                text(d,x+428,y,'—',21,MUTED,True,True)
                continue
            v=dest-center(a)
            right=centerx+round(max(-131,min(131,v*3.83)))
            rect(d,min(centerx,right),y-4,abs(right-centerx),8,c)
            d.ellipse((right-5,y-5,right+5,y+5),fill=c)
            text(d,x+428,y,'%+.1f'%v,23,c,True,True)
    bottom(im,('右转时留意腰部的方向。' if horizontal else '低头时留意胸结和腰部的下移。')+'各点取相邻 5 帧中位数，起点为原片 %.2f 秒。'%(a/30),
           '慢放   1 / 3',max(0,min(1,(frame-a)/(b-a))))
    return im

def make():
    raw=read('同屏姿态.json')
    replay=read('回放复测.json')
    trace=read('回放轨迹.json')
    tracks=[raw['tracks']['ray'],raw['tracks']['fish'],replay['tracks']]
    sections={
        'right':(544,580),
        'down':(355,397),
    }
    hold={}
    container=av.open(str(OUT/'莱伊与大肥鱼-同屏动态对比.mp4'),'w',options={'movflags':'+faststart'})
    stream=container.add_stream('libx264',rate=30)
    stream.width,stream.height=WIDTH,HEIGHT
    stream.pix_fmt='yuv420p'
    stream.options={'crf':'15','preset':'veryfast'}
    counter=0
    def put(im,repeat=1):
        nonlocal counter
        for _ in range(repeat):
            f=av.VideoFrame.from_image(im)
            f.pts=counter
            counter+=1
            for packet in stream.encode(f):container.mux(packet)
    views={}
    for n,frame in decode('20-58-54'):
        panels=sources(frame,n)
        if any(l<=n<r for l,r in sections.values()):hold[n]=panels
        k=0 if n<161 or 264<=n<292 or n>=490 else 1
        if k not in views:
            views[k]=header('同屏追视对比',('左右换向     /     脸、肩、腰和发尾','上下追视     /     头部和躯干')[k])
        im=views[k].copy()
        for x,p in zip(LEFT,panels):im.paste(p,(x,143))
        interpolated=any(max(0,x) in trace.get('estimated',[]) for x in (n-1,n-2))
        label='指针位置估计' if interpolated else '指针轨迹回放'
        bottom(im,'左、中取自同一帧。右侧按录屏里的指针位置重新驱动，保留两只桌宠原有的站位差。',label+'    %05.2f s'%(n/30),(n+1)/raw['frames'])
        put(im)
    assert counter==raw['frames']
    for part,(l,r) in sections.items():
        for n in range(l,r):
            im=slow(part,n,hold[n],tracks,raw['windows'][part])
            if n==raw['windows'][part]['frames'][1]:
                im.save(OUT/('同屏-'+('右转' if part=='right' else '低头')+'位移.png'))
            put(im,3)
    for n,frame in decode('18-26-57'):
        if n<172:continue
        if n>=262:break
        j=n-172
        im=header('表情近景','半速     /     停留、眨眼和笑容',True)
        d=ImageDraw.Draw(im)
        with Image.open(QA/f'expression-{j}.png') as pair:
            for x,off in ((36,0),(960,444)):
                im.paste(pair.crop((off,0,off+444,444)),(x,185))
        crop=frame.to_ndarray(format='rgb24')[53:204,935:1086]
        im.paste(Image.fromarray(cv2.resize(crop,(444,444),interpolation=cv2.INTER_CUBIC)),(498,185))
        for x,c,title,line in zip(LEFT,COLORS,('第二版 · B 夜班巡线','大肥鱼 · 参考片段','第三版 · B 夜班巡线'),
            ('对照视线和眼睑的变化','眨眼时嘴角仍保持笑意','上眼睑随视线变化，笑容独立')):
            rect(d,x,682,444,152,'#f0eeed')
            text(d,x+22,726,title,23,c,True)
            text(d,x+22,782,line,21,INK)
        bottom(im,'中间取自上次录屏。两侧使用同一组悬停动作，供观察表情节奏。','表情对照    1 / 2',(j+1)/90)
        put(im,2)
    for packet in stream.encode():container.mux(packet)
    container.close()
    print(counter,'frames,',counter/30,'s')

if __name__=='__main__':make()
