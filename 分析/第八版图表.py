"""Regression charts. Sky tiles are unretouched same-frame views from the local desktop."""
from pathlib import Path
import json
from PIL import Image, ImageFont, ImageDraw
from functools import lru_cache
root=Path(__file__).resolve().parents[1]
work=root/'.tools'/'v8'
out=root/'预览'
paper='#fcf9f6'
rose='#9d3557'
blue='#21667a'
ink='#302938'
grey='#716775'
@lru_cache(None)
def typeface(n,b):
    return ImageFont.truetype('C:/Windows/Fonts/msyh'+('bd' if b else '')+'.ttc',n)
def title(im,x,y,text,n,col=ink,b=False,anchor='lm'):
    ImageDraw.Draw(im).text((x,y),text,font=typeface(n,b),fill=col,anchor=anchor)
def rect(im,x,y,w,h,color):
    ImageDraw.Draw(im).rectangle((x,y,x+w-1,y+h-1),fill=color)
def canvas(w,h,label,desc):
    im=Image.new('RGB',(w,h),paper)
    title(im,36,54,label,37,rose,True)
    title(im,w-36,57,desc,23,grey,False,'rm')
    rect(im,36,100,w-72,2,'#e7dbe0')
    return im
def pic(im,file,x,y,w,h,crop=None):
    with Image.open(file) as f:
        r=f.convert('RGB')
        if crop:r=r.crop(crop)
        im.paste(r.resize((w,h),Image.Resampling.LANCZOS),(x,y))
def board():
    chart=canvas(1452,1164,'莱伊   /   D  晴湾逐浪','桌面实测     ·     每组取自同一屏幕、同一时刻')
    for i,(key,lab) in enumerate([('LT','左上'),('RT','右上'),('LB','左下'),('RB','右下')]):
        x=36+(i%2)*700
        y=112+(i//2)*476
        src=work/('corner-final'+key+'.jpg')
        title(chart,x,y+33,lab,25,ink,True)
        title(chart,x+325,y+34,'莱伊   /   第八版',21,rose,True,'rm')
        title(chart,x+612,y+34,'大肥鱼',21,blue,True,'rm')
        for j,cx in enumerate((204,745)):
            pic(chart,src,x+342*j,y+69,334,390,(cx-122,32,cx+122,317))
    title(chart,36,1114,'两只桌宠同时看向屏幕四角。窗口位置不同，实际转角会有差异。每张图只裁切和等比放大。',22,grey)
    chart.save(out/'莱伊-第八版四角同屏实测.png')
def contact():
    chart=canvas(1600,1174,'第七版与第八版   /   四角追视','相同姿态输入     ·     左右按画面方向')
    for k,(idx,label) in enumerate([(0,'左上'),(2,'右上'),(6,'左下'),(8,'右下')]):
        x=36+k*386
        title(chart,x+184,141,label,24,ink,True,'mm')
        for i,p in enumerate(('old','new')):
            y=176+i*454
            title(chart,x+2,y+17,'第七版' if not i else '第八版',22,rose if i else grey,True)
            pic(chart,work/f'{p}-{idx}.webp',x,y+47,370,388,(60,90,624,682))
    title(chart,36,1119,'对照眼角高度、瞳孔方向、前发交叠和下颌轮廓。上下两排均由项目本地运行时绘制。',22,grey)
    chart.save(out/'莱伊-第八版四角新旧对照.png')
    atlas=canvas(1512,1682,'第八版   /   九方向面部关键形状','D  晴湾逐浪     ·     运行时实绘')
    for i,k in enumerate(['左上','正上','右上','左转','正视','右转','左下','正下','右下']):
        x=36+(i%3)*484
        y=120+(i//3)*492
        pic(atlas,work/f'new-{i}.webp',x,y,472,472)
        rect(atlas,x+10,y+10,70,41,paper)
        title(atlas,x+45,y+30,k,21,rose,True,'mm')
    title(atlas,36,1630,'双眼、鼻尖、嘴角与下颌同步转向。额前发束保留独立的惯性和投影。',22,grey)
    atlas.save(out/'莱伊-第八版九向面部.png')
if __name__=='__main__':
    contact()
    if all((work/f'corner-final{k}.jpg').exists() for k in ['LT','RT','LB','RB']):board()
    for name in ['四角同屏实测','四角新旧对照','九向面部']:
        file=out/('莱伊-第八版'+name+'.png')
        if file.exists():
            with Image.open(file) as im:
                im.thumbnail((905,825),Image.Resampling.LANCZOS)
                im.save(work/(name+'.jpg'),quality=93)
    data=json.loads((work/'qa.json').read_text(encoding='utf8'))
    (root/'分析'/'第八版渲染复测.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')

