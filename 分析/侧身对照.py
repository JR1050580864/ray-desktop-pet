"""把原片测量和离线实验合成单文件交互报告，无需联网。"""
from pathlib import Path
from functools import lru_cache
from base64 import b64encode
import json
import av
from PIL import Image, ImageFont, ImageDraw
ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'.tools'/'side-study'
OUT=ROOT/'预览'
DATA=json.loads((ROOT/'分析'/'侧身测点.json').read_text(encoding='utf8'))
INK='#232030'
RED='#a02f54'
BLUE='#246685'
MUTED='#65616d'
WHITE='#ffffff'
PAPER='#f9f7f6'
@lru_cache(None)
def font(sz,bold):
    return ImageFont.truetype('C:/Windows/Fonts/msyh'+('bd' if bold else '')+'.ttc',sz)
def text(draw,x,y,content,size,color=INK,bold=False,align='l'):
    draw.text((x,y),content,font=font(size,bold),fill=color,anchor=align+'m')
def spot(d,x,y,col):
    d.ellipse((x-10,y-10,x+10,y+10),outline='#312936',width=6)
    d.ellipse((x-9,y-9,x+9,y+9),outline=col,width=4)

def film():
    frames={}
    with av.open(str(Path.home()/'Videos'/DATA['source'])) as c:
        for i,f in enumerate(c.decode(video=0)):
            if i in (210,440):
                assert abs(f.time-i/30)<.001
                frames[i]=f.to_image()
    page=Image.new('RGB',(1632,963),PAPER)
    d=ImageDraw.Draw(page)
    text(d,45,56,'侧身时，胸前的标志相对手臂移动了多少？',40,INK,True)
    text(d,1587,57,'同屏实录   /   7.00 秒与 14.67 秒',23,MUTED,False,'r')
    d.line((46,109,1587,109),fill='#cdc8ca',width=2)
    for who,x,tint,name in [('ray',46,RED,'莱伊  ·  第三版'),('fish',834,BLUE,'大肥鱼')]:
        series=DATA['samples'][who]
        delta=series['440']['offset']-series['210']['offset']
        text(d,x,153,name,30,tint,True)
        text(d,x+752,153,'相对移动约 '+str(round(delta+.001))+' 像素',25,tint,True,'r')
        for k,n in enumerate((210,440)):
            q=series[str(n)]
            key=q['frames'][1]
            mx=(key['left'][0]+key['right'][0])/2
            xx=int(mx)-93
            yy=235
            img=frames[n].crop((xx,yy,xx+186,yy+265)).resize((372,530),Image.Resampling.BICUBIC)
            px=x+380*k
            page.paste(img,(px,195))
            def xy(p):return (px+(p[0]-xx)*2+1,195+(p[1]-yy)*2+1)
            cx=xy([mx,0])[0]
            for row in range(195+196,195+392,13):
                d.line((cx,row,cx,row+6),fill='#282336',width=4)
                d.line((cx,row,cx,row+6),fill=WHITE,width=2)
            for keyname in ('left','right','front'):
                u,v=xy(key[keyname])
                spot(d,u,v,'#ffce54' if keyname=='front' else '#75f6ed')
            desc='左转' if not k else '右转'
            text(d,px+6,763,desc+'   '+format(n/30,'.2f')+' 秒',22,MUTED)
            text(d,px+363,763,format(q['offset'],'+.1f')+' px',25,tint,True,'r')
    d.line((46,811,1587,811),fill='#cdc8ca',width=2)
    spot(d,59,856,'#75f6ed')
    text(d,82,854,'左右袖结或臂饰',23,INK,True)
    spot(d,332,856,'#ffce54')
    text(d,356,854,'胸前结或衣扣',23,INK,True)
    text(d,610,854,'白色虚线穿过两臂饰的横向中点。向右为正，向左为负。',23,INK)
    text(d,45,913,'画面按臂饰中点对齐，数字取相邻 3 帧中位数。单点定位误差约 1–2 原片像素。服装与站位有差别，不能直接换算成转角。',22,MUTED)
    page.save(OUT/'莱伊与大肥鱼-侧身测量.png')

def still():
    out=Image.new('RGB',(1552,933),PAPER)
    d=ImageDraw.Draw(out)
    text(d,40,50,'莱伊 D   /   把转向参数调大，会发生什么？',36,INK,True)
    text(d,1508,52,'独立试验   ·   未改桌面版本',22,MUTED,False,'r')
    for i,(key,title,sub) in enumerate([('current','第三版','原生头部 1.30，身体 0，叠加额外变形'),
                                         ('native','单用原生大角度','头部 22，身体 7，关闭额外变形'),
                                         ('guide','已有 3D 模型','整体右转 24°，仅供轮廓与遮挡参考')]):
        x=40+496*i
        text(d,x,126,title,26,RED if i==1 else INK,True)
        im=Image.open(WORK/(key+'-16.webp'))
        out.paste(im.crop((0,4,620,815)).resize((480,628),Image.Resampling.LANCZOS),(x,162))
        if i==1:
            for xx,yy,rx,ry in [(250,268,35,65),(367,316,26,34),(235,446,48,43)]:
                u,v=x+xx*480/620,162+(yy-4)*628/811
                dx,dy=rx*.78,ry*.78
                d.ellipse((u-dx,v-dy,u+dx,v+dy),outline='#ffffff',width=5)
                d.ellipse((u-dx,v-dy,u+dx,v+dy),outline=RED,width=3)
        text(d,x,829,sub,21,MUTED)
    d.line((40,868,1512,868),fill='#c9c3c7')
    text(d,40,899,'中图的耳后、颈侧和袖口露出补色。参数值只描述模型输入，不能与右图三维旋转的角度直接比较。',22,INK)
    out.save(OUT/'莱伊-侧身参数试验.png')

def data(path):return b64encode(path.read_bytes()).decode('ascii')
def bundle():
    table={m:[data(WORK/(m+'-'+str(i)+'.webp')) for i in range(17)] for m in ['current','small','medium','native','sum','face','body','guide']}
    html=(ROOT/'分析'/'侧身对照模板.html').read_text(encoding='utf8')
    output=html.replace('__VIEWS__',json.dumps(table,separators=(',',':'))).replace('__MEASURE__',data(OUT/'莱伊与大肥鱼-侧身测量.png'))
    (OUT/'莱伊-侧身诊断.html').write_text(output,encoding='utf8')
if __name__=='__main__':
    film()
    still()
    bundle()
