"""Visual QA: compare the actual, unretouched render crops and the three supplied illustrations."""
from pathlib import Path
import json
from PIL import Image, ImageFont, ImageDraw
from functools import lru_cache
root=Path(__file__).resolve().parents[1]
work=root/'.tools'/'v9'
out=root/'预览'
orig=root/'参考素材'/'角色'/'莱伊'
paper='#faf8f5'
rose='#95334f'
ink='#302936'
grey='#655f6a'
@lru_cache(None)
def font(n,b):
    return ImageFont.truetype('C:/Windows/Fonts/msyh'+('bd' if b else '')+'.ttc',n)
def text(a,x,y,t,n,col=ink,b=False,anchor='lm'):
    ImageDraw.Draw(a).text((x,y),t,font=font(n,b),fill=col,anchor=anchor)
def page(w,h,label,side):
    im=Image.new('RGB',(w,h),paper)
    text(im,36,55,label,38,rose,True)
    text(im,w-36,57,side,24,grey,False,'rm')
    ImageDraw.Draw(im).line((36,103,w-36,103),fill='#e6d9df',width=2)
    return im
def picture(im,path,xy,size,rect):
    with Image.open(path) as src:
        tile=src.convert('RGBA').crop(rect)
        tile=tile.resize(size,Image.Resampling.LANCZOS)
        im.paste(tile,xy,tile)
def save(im,title):
    im.save(out/('莱伊-第九版'+title+'.png'))
    im.thumbnail((1090,920),Image.Resampling.LANCZOS)
    im.save(work/(title+'.jpg'),quality=96)
def likeness():
    a=page(1560,1116,'莱伊   /   原立绘与四套服装','上排为立绘局部，下排为同一正视输入')
    refs=[('立绘_莱伊_1.png',(318,126,468,290)),('立绘_莱伊_2.png',(1313,649,1463,813)),('立绘_莱伊_skin2.png',(900,796,1050,960))]
    for j,(name,region) in enumerate(refs):
        x=36+376*j
        picture(a,orig/name,(x,166),(360,394),region)
        text(a,x,137,['原立绘   /   正面','原立绘   /   斜侧','原立绘   /   泳装'][j],23,ink,True)
    picture(a,root/'莱伊设定'/'D-晴湾逐浪-正面立绘.png',(1164,166),(360,394),(422,103,605,303))
    text(a,1164,137,'D 套定稿   /   正面',23,ink,True)
    for i,(name,s) in enumerate(zip(['A-0','B-0','C-0','new-4'],['A   砂岩行装','B   夜班巡线','C   风铃假日','D   晴湾逐浪   /   第九版'])):
        x=36+376*i
        text(a,x,613,s,24,rose if i==3 else ink,True)
        picture(a,work/(name+'.webp'),(x,644),(360,394),(154,182,530,593))
    text(a,36,1076,'上排按各自原画取景。下排使用相同缩放比例，仅按不同服装的眼线高度调整取景位置。',22,grey)
    save(a,'四套面部对照')
def angles():
    a=page(1736,1270,'D 晴湾逐浪   /   转头前后','固定姿态，保持相同大小和取景位置')
    for j,(i,cap) in enumerate([(0,'左上'),(2,'右上'),(4,'正面'),(6,'左下'),(8,'右下')]):
        x=36+336*j
        text(a,x+160,149,cap,25,ink,True,'mm')
        for row,p in enumerate(['old','new']):
            y=182+505*row
            text(a,x+2,y+21,'第八版' if not row else '第九版',22,rose if row else grey,True)
            picture(a,work/f'{p}-{i}.webp',(x,y+52),(320,430),(131,97,553,664))
    text(a,36,1220,'左右按画面方向。比较上下两排的眼形、鼻尖、嘴与下巴的距离，再看左右转头时侧发遮到哪里。',22,grey)
    save(a,'四角与正面对照')
    a=page(1488,1696,'D 晴湾逐浪   /   第九版','左右转向与俯仰组合')
    for i,s in enumerate(['左上','正上','右上','左转','正视','右转','左下','正下','右下']):
        x=36+i%3*476
        y=134+i//3*506
        text(a,x,y+13,s,23,ink,True)
        picture(a,work/f'new-{i}.webp',(x,y+39),(460,460),(35,45,649,659))
    save(a,'九向检查')
def desktop():
    a=page(1488,1045,'莱伊   /   桌面实测','D 晴湾逐浪     ·     四个屏幕方向')
    for j,side in enumerate(['LT','RT','LB','RB']):
        x=36+718*(j%2)
        y=125+418*(j//2)
        text(a,x,y+14,['左上','右上','左下','右下'][j],23,ink,True)
        path=work/('desk-'+side+'.jpg')
        with Image.open(path) as shot:
            for i,center in enumerate((214,765)):
                picture(a,path,(x+i*350,y+50),(342,342),(center-136,70,center+136,342))
        text(a,x+313,y+16,'莱伊   /   第九版',21,rose,True,'rm')
        text(a,x+659,y+16,'大肥鱼',21,grey,True,'rm')
    text(a,36,1000,'每组取自同一时刻的桌面画面，等比例放大。两只桌宠的位置和追视范围不同，实际转角会有差异。',22,grey)
    save(a,'桌面实测')
if __name__=='__main__':
    likeness()
    angles()
    if all((work/f'desk-{k}.jpg').exists() for k in ['LT','RT','LB','RB']):desktop()
    results=json.loads((work/'qa.json').read_text(encoding='utf8'))
    (root/'分析'/'第九版渲染检查.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
