"""Track visible bow centres in the two controlled renders. No runtime coordinates are used."""
import json
from pathlib import Path
from statistics import median
import cv2,numpy as np
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1]
def read(i):
    return cv2.imdecode(np.fromfile(ROOT/'.tools'/'v4'/f'take-{i}.webp',np.uint8),cv2.IMREAD_COLOR)
def measure():
    neutral=read(0)
    out={}
    pane=Image.new('RGB',(1500,870),'#faf8f5')
    d=ImageDraw.Draw(pane)
    def lab(x,y,s,sz=25,clr='#322836',b=False,anch='lm'):
        f=ImageFont.truetype('C:/Windows/Fonts/msyh'+('bd' if b else '')+'.ttc',sz)
        d.text((x,y),s,font=f,fill=clr,anchor=anch)
    lab(45,56,'莱伊    /    转身幅度',37,'#9e3855',True)
    lab(1455,58,'同一输入、同一画幅，按渲染像素测量',24,'#706875',False,'rm')
    for k,(name,centers) in enumerate([('第三版',[(256,605),(378,548),(482,600)]),('第四版',[(954,606),(1074,549),(1179,602)])]):
        shots=[]
        col='#716976' if not k else '#9e3855'
        xx=45+k*718
        lab(xx,125,name,29,col,True)
        for j,base in enumerate([45,93]):
            sample=[]
            for i in range(base-2,base+3):
                current=read(i)
                points=[]
                for h,(x,y) in enumerate(centers):
                    w=11 if h==1 else 13
                    ref=neutral[y-10:y+11,x-w:x+w+1]
                    radius=60 if h==1 else 48
                    field=current[y-37:y+38,x-radius:x+radius+1]
                    _,peak,_,(u,v)=cv2.minMaxLoc(cv2.matchTemplate(field,ref,cv2.TM_CCOEFF_NORMED))
                    points.append([int(x-radius+u+w),int(y-37+v+10),round(float(peak),3)])
                l,c,r=points
                sample.append(dict(frame=i,points=points,offset=c[0]-(l[0]+r[0])*.5,width=r[0]-l[0]))
            offset=median([x['offset'] for x in sample])
            width=median([x['width'] for x in sample])
            shots.append(dict(offset=offset,width=width,samples=sample))
            x0=172+696*k
            y0=460
            raw=read(base)[y0:y0+169,x0:x0+400]
            pane.paste(Image.fromarray(raw[:,:,::-1]).resize((692,292),Image.Resampling.LANCZOS),(xx,164+301*j))
            l,c,r=[(xx+(p[0]-x0)*1.73,164+301*j+(p[1]-y0)*1.73) for p in sample[2]['points']]
            axis=(l[0]+r[0])/2
            d.line([l,r],fill='#357888',width=2)
            d.line((axis,c[1]-26,axis,r[1]+24),fill='#357888',width=3)
            d.line((axis,c[1],c[0],c[1]),fill='#c14867',width=4)
            for (px,py),colour in zip([l,c,r],['#357888','#c14867','#357888']):
                d.ellipse((px-6,py-6,px+6,py+6),fill=colour,outline='#ffffff',width=2)
        motion=shots[1]['offset']-shots[0]['offset']
        ratio=motion*2/sum(s['width'] for s in shots)
        out[name]=dict(views=shots,travel=motion,relative=round(ratio,4),minNCC=min(p[2] for s in shots for q in s['samples'] for p in q['points']))
        lab(xx+685,125,f"相对行程   {motion:.1f} px    /    袖结间距的 {ratio:.1%}",23,col,True,'rm')
        print(name,[(a['offset'],a['width']) for a in shots],motion,ratio,out[name]['minNCC'])
    lab(45,811,'蓝线标出两侧袖结的中点，红点标出胸前结。上排左转，下排右转，取各自前后共五帧的中位数。',24,'#706875')
    pane.save(ROOT/'预览'/'莱伊-第四版转身测量.png')
    (ROOT/'分析'/'第四版实测.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf8')
if __name__=='__main__':
    measure()

