"""Compose panels from the local Electron render. Retain only the supplied pet crop, no desktop audio."""
from pathlib import Path
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont
import av, json, sys, base64
ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'.tools'/'v4'
OUT=ROOT/'预览'
FOG='#f4f1ee'
PAPER='#faf8f5'
RED='#9e3855'
INK='#302c3c'
GRAY='#716976'
@lru_cache(None)
def font(size,bold):
    return ImageFont.truetype('C:/Windows/Fonts/msyh'+('bd' if bold else '')+'.ttc',size)
def label(im,x,y,words,size,color=INK,bold=False,anchor='lm'):
    ImageDraw.Draw(im).text((x,y),words,font=font(size,bold),fill=color,anchor=anchor)
def view(im,s,i,x,y,w,h,start,stop):
    with Image.open(WORK/f'{s}-{i}.webp') as source:
        span=(stop-start)*w/h
        box=(440-span/2,start,440+span/2,stop)
        im.paste(source.crop(box).resize((w,h),Image.Resampling.LANCZOS),(x,y))
def board():
    data=json.loads((WORK/'qa.json').read_text(encoding='utf-8'))
    assert len(data['samples'])==36
    panels=[['data:image/webp;base64,'+base64.b64encode((WORK/f'{tag}-{i}.webp').read_bytes()).decode('ascii') for i in range(25)] for tag in ('before','after','volume')]
    template=(ROOT/'分析'/'第四版转身模板.html').read_text(encoding='utf-8')
    (OUT/'莱伊-第四版转身对照.html').write_text(template.replace('__PANELS__',json.dumps(panels)),encoding='utf-8')
    image=Image.new('RGB',(2064,1212),PAPER)
    label(image,40,56,'莱伊',43,RED,True)
    label(image,162,59,'/    D   晴湾逐浪',31,INK,True)
    label(image,2023,58,'第四版    /    五个转向关键姿态',26,GRAY,False,'rm')
    ImageDraw.Draw(image).line((40,104,2024,104),'#e6e0dd',2)
    for i,angle in enumerate(['−30°','−15°','0°','+15°','+30°']):
        x=40+400*i
        label(image,x+192,147,angle,30,RED if i==2 else INK,True,'mm')
        view(image,'D',i,x,182,384,337,144,454)
        view(image,'D',i,x,534,384,577,48,1005)
    label(image,40,1162,'上排看远侧眼睛、鼻尖和下巴。下排看胸前结、肩线和袖口的相对位置。',24,INK)
    label(image,2023,1162,'角度为设计值，图像均由桌宠实际渲染',22,GRAY,False,'rm')
    image.save(OUT/'莱伊-第四版五向转身.png')
    image=Image.new('RGB',(1728,1878),PAPER)
    label(image,40,55,'莱伊   /   第四版换装检查',36,RED,True)
    label(image,1688,56,'从上到下依次为左转、正面、右转',25,GRAY,False,'rm')
    outfits=json.loads((ROOT/'shared'/'ray.json').read_text(encoding='utf-8'))['outfits']
    for j,s in enumerate('ABCD'):
        x=40+j*416
        label(image,x+200,133,s+'   '+outfits[s],26,INK,True,'mm')
        for i in range(3):
            view(image,s,i*2,x,170+i*560,400,546,45,1020)
    image.save(OUT/'莱伊-第四版换装检查.png')
    q=[v for v in data['samples'] if v['id']=='D' and v['y']==0]
    for v in q:
        d=v['marks']
        v['sleeveSpacing']=d['right'][0]-d['left'][0]
    (ROOT/'分析'/'第四版姿态.json').write_text(json.dumps(data,indent=2,ensure_ascii=False),encoding='utf-8')
    print('D',[(v['x'],round(v['offset'],2),round(v['sleeveSpacing'],2)) for v in q])
    print('avg width normalized travel', (q[-1]['offset']-q[0]['offset'])*2/(q[-1]['sleeveSpacing']+q[0]['sleeveSpacing']))
    print([(x,m['meshes'],m['vertices']) for x,m in data['models'].items()])
def video():
    report=json.loads((WORK/'film.json').read_text(encoding='utf-8'))
    frames=report['frames']
    assert list(report['models'])==list('DABC') and frames==837
    source=Path.home()/'Videos'/'2026-12-27 20-58-54.mp4'
    path=OUT/'莱伊-第四版转身对比.mp4'
    with av.open(str(source)) as background,av.open(str(path),'w',options={'movflags':'+faststart'}) as encoder:
        stream=encoder.add_stream('libx264',rate=30)
        stream.width,stream.height=1440,960
        stream.pix_fmt='yuv420p'
        stream.options={'crf':'15','preset':'veryfast'}
        active=background.decode(video=0)
        for i in range(490): next(active)
        for n in range(frames):
            with Image.open(WORK/f'take-{n}.webp') as im:
                if 213<=n<369:
                    src=next(active)
                    assert abs(src.time-(490+n-213)/30)<.002 and src.width==1280
                    pet=src.to_image().crop((960,241,1220,683)).resize((444,749),Image.Resampling.LANCZOS)
                    im.paste(pet,(498,144))
                frame=av.VideoFrame.from_image(im)
                frame.pts=n
                for packet in stream.encode(frame):encoder.mux(packet)
        for packet in stream.encode():encoder.mux(packet)
    with av.open(str(path)) as check:
        assert not check.streams.audio
        count=0
        for i,f in enumerate(check.decode(video=0)):
            if i in (34,82,280,488,605,680,788):
                f.to_image().resize((864,576)).save(WORK/f'video-{i}.jpg',quality=94)
            count+=1
        assert count==frames
        print(count, 'frames verified, silent',round(count/30,2),'s')
if __name__=='__main__':
    (video if '--video' in sys.argv else board)()

