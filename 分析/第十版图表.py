"""Visual QA: compare the actual, unretouched render crops and the three supplied illustrations."""
from pathlib import Path
import json
from PIL import Image, ImageFont, ImageDraw
from functools import lru_cache
root=Path(__file__).resolve().parents[1]
work=root/'.tools'/'v10'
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
    im.save(out/('莱伊-第十版'+title+'.png'))
    im.thumbnail((1330,1110),Image.Resampling.LANCZOS)
    im.save(work/(title+'.jpg'),quality=96)
names={'A':'砂岩行装','B':'夜班巡线','C':'风铃假日','D':'晴湾逐浪'}
def photo(a,i,k,x,y,w,h,part='head',v='new'):
    top,span={'head':(181 if i!='D' else 163,343),'body':(30,865),'full':(0,1800),'torso':(302,745)}[part]
    if part=='head' and h/w>1.5:top,span=top-21,395
    sw=round(span*w/h)
    picture(a,work/(i+v+'-'+str(k)+'.webp'),(x,y),(w,h),(495-sw//2,top,495-sw//2+sw,top+span))
def charts():
    p=page(1792,1440,'莱伊    /    换装与转头','同一组追视输入     ·     等比例取景')
    for c,(j,s) in enumerate([(4,'正面'),(0,'左上'),(2,'右上'),(6,'左下'),(8,'右下'),(10,'摸头')]):
        text(p,311+c*264,141,s,25,grey,True,'mm')
        for row,i in enumerate('ABCD'):
            y=174+312*row
            if c==0:
                text(p,35,y+88,i,47,rose,True)
                text(p,35,y+145,names[i],25,ink,True)
                text(p,35,y+192,'第十版' if i!='D' else '原第九版',21,grey)
            photo(p,i,j,186+c*264,y,250,297)
    save(p,'四套同姿对照')
    p=page(1730,1425,'莱伊    /    四角转头前后','相同输入      ·      左侧为旧版，右侧为第十版')
    for row,i in enumerate('ABC'):
        y=119+434*row
        text(p,36,y+22,i+'    '+names[i],25,rose,True)
        for j,(k,s) in enumerate([(0,'左上'),(2,'右上'),(6,'左下'),(8,'右下')]):
            x=36+419*j
            for col,v in enumerate(['old','new']):
                text(p,x+100+col*201,y+73,s+'    '+('原版' if col==0 else '新版'),21,ink if not col else rose,True,'mm')
                photo(p,i,k,x+col*201,y+101,199,316,'head',v)
    save(p,'四角前后对照')
    p=page(1750,1475,'莱伊    /    肩线与衣摆','上排为左右转身，下排为正面近景')
    for j,i in enumerate('ABC'):
        x=36+j*568
        text(p,x,142,i+'   '+names[i],26,rose,True)
        for col,n in enumerate([3,5]):photo(p,i,n,x+col*270,180,268,595,'full')
        photo(p,i,4,x,786,539,651,'body')
    save(p,'三套衣装细节')
def proof():
    for part in ['head','full','torso']:
        w,h={'head':(285,294),'full':(246,470),'torso':(342,470)}[part]
        im=Image.new('RGB',(w*5,h*3),paper)
        for j,i in enumerate('ABC'):
            for col,n in enumerate([0,2,4,6,8] if part=='head' else [3,5,4,0,8]):
                photo(im,i,n,w*col,h*j,w-2,h-2,part)
        im.save(work/(part+'.jpg'),quality=96)
if __name__=='__main__':
    proof()
    charts()
    results=json.loads((work/'qa.json').read_text(encoding='utf8'))
    (root/'分析'/'第十版渲染检查.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
