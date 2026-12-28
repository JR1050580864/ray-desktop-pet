"""Pair the two pets from one local frame with a separate fifth-version render. No audio."""
from pathlib import Path
from PIL import Image,ImageFont,ImageDraw
from functools import lru_cache
import av, json, sys
ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'.tools'/'v5'
OUT=ROOT/'预览'
SOURCE=Path.home()/'Videos'/'2026-12-27 21-57-19.mp4'
red='#9e3757'
blue='#35657b'
ink='#302c3c'
gray='#726875'
paper='#fbf9f7'
@lru_cache(None)
def font(size,b):
    return ImageFont.truetype('C:/Windows/Fonts/msyh'+('bd' if b else '')+'.ttc',size)
def label(im,x,y,text,size,fg=ink,b=False,align='lm'):
    ImageDraw.Draw(im).text((x,y),text,fill=fg,anchor=align,font=font(size,b))
def fromclip():
    with av.open(str(SOURCE)) as c:
        for n,f in enumerate(c.decode(video=0)):
            assert abs(n/30-f.time)<.001 and f.width==1280
            yield n,f.to_image()
def read(k):
    with Image.open(WORK/(k+'.webp')) as im:return im.convert('RGB')
def view(im,x,y,w,h,src,cx,cy,span):
    width=span*w/h
    r=src.crop((round(cx-width/2),cy,round(cx+width/2),cy+span))
    im.paste(r.resize((w,h),Image.Resampling.LANCZOS),(x,y))
def still():
    report=json.loads((WORK/'qa.json').read_text(encoding='utf-8'))
    assert report['models']['D']['version']==5
    (ROOT/'分析'/'第五版眼部复测.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    im=Image.new('RGB',(1592,1286),paper)
    label(im,40,54,'莱伊   /   D 晴湾逐浪',36,red,True)
    label(im,1552,56,'极限转向    ·    同一输入，保持双眼睁开',25,gray,False,'rm')
    for j,(tag,idx,a,ver) in enumerate([('old',0,-1,4),('D',0,-1,5),('old',4,1,4),('D',4,1,5)]):
        x=39+382*j
        label(im,x+184,131,('左转' if a<0 else '右转')+('    /    第四版' if ver==4 else '    /    第五版'),25,gray if ver==4 else red,True,'mm')
        frame=read(tag+'-'+str(idx))
        view(im,x,173,368,316,frame,440,157,265)
        view(im,x,505,368,550,frame,440,58,924)
        eye=next(m for m in report['eyes'] if m['version']==ver and m['x']==a and m['y']==0)['L' if a<0 else 'R']
        label(im,x+184,1102,'%.1f%%'%((1-eye['visible'])*100),35,gray if ver==4 else red,True,'mm')
        label(im,x+184,1150,'远侧虹膜被前发遮住的比例',20,gray,False,'mm')
    label(im,40,1224,'先用眼白裁剪虹膜，再按上层发丝和头饰的透明度计算遮挡。下排可看肩线与衣袖。',23,gray)
    im.save(OUT/'莱伊-第五版端点对照.png')
    raw=Image.new('RGB',(1490,1050),paper)
    label(raw,38,51,'同屏原录屏    /    两次转向',34,red,True)
    label(raw,1453,52,'21-57-19    ·    局部放大',23,gray,False,'rm')
    for j,tx in enumerate(['第四版莱伊','大肥鱼']):
        label(raw,464+657*j,123,tx,26,ink if not j else blue,True,'mm')
    for n,pix in fromclip():
        if n not in [96,240]:continue
        y=164+(n==240)*410
        label(raw,82,y+165,'左转' if n==96 else '右转',27,red,True,'mm')
        label(raw,82,y+210,'%.2f s'%(n/30),22,gray,False,'mm')
        view(raw,147,y,636,395,pix,910,274,126)
        view(raw,804,y,636,395,pix,1119,284,126)
        if n==240:break
    label(raw,38,1005,'左右栏取自同一帧，裁切范围随两只桌宠的站位对齐。原片人物较小，放大仅供观察轮廓和遮挡。',22,gray)
    raw.save(OUT/'莱伊与大肥鱼-第五版优化前.png')
def film():
    data=json.loads((WORK/'film.json').read_text(encoding='utf8'))
    trace=json.loads((ROOT/'分析'/'第五版姿态轨迹.json').read_text(encoding='utf8'))
    assert data['frames']==457 and len(trace['points'])==612
    path=OUT/'莱伊-第五版追视与肩线.mp4'
    with av.open(str(path),'w',options={'movflags':'+faststart'}) as encoder:
        stream=encoder.add_stream('libx264',rate=30)
        stream.width,stream.height=1440,900
        stream.pix_fmt='yuv420p'
        stream.options={'crf':'15','preset':'veryfast','threads':'5'}
        counter=0
        def put(im):
            nonlocal counter
            frame=av.VideoFrame.from_image(im)
            frame.pts=counter
            for packet in stream.encode(frame):encoder.mux(packet)
            counter+=1
        for i in range(156):put(read('duet-'+str(i)))
        canvas=Image.new('RGB',(1440,900),paper)
        label(canvas,32,48,'莱伊',34,red,True)
        label(canvas,139,48,'/   D 晴湾逐浪',26,ink,True)
        label(canvas,1405,48,'新录屏对照    /    视线、脸颊与肩线',24,gray,False,'rm')
        for x,title,col in [(32,'第四版莱伊    /    原片',gray),(495,'大肥鱼    /    原片',blue),(958,'第五版莱伊    /    姿态估计',red)]:
            label(canvas,x+13,110,title,23,col,True)
            ImageDraw.Draw(canvas).rectangle((x,99,x+4,121),fill=col)
        label(canvas,32,849,'左、中为同帧原片。右侧按镜框和胸结估计转向，视线和眨眼由新版计算。',20,gray)
        for n,pix in fromclip():
            im=canvas.copy()
            for x,cx,cy in [(32,910,246),(495,1119,256)]:view(im,x,145,450,660,pix,cx,cy,250)
            im.paste(read('live-'+str(n)).resize((450,660),Image.Resampling.LANCZOS),(958,145))
            label(im,1406,849,'原片  %05.2f s'%(n/30),21,gray,True,'rm')
            ImageDraw.Draw(im).rectangle((32,893,32+1376*(n+1)/612,897),fill=red)
            put(im)
        assert counter==768
        for i in range(156,457):put(read('duet-'+str(i)))
        for packet in stream.encode():encoder.mux(packet)
    with av.open(str(path)) as check:
        assert not check.streams.audio
        count=0
        for n,f in enumerate(check.decode(video=0)):
            if n in (12,64,252,396,550,815,1038):
                f.to_image().resize((864,540)).save(WORK/f'film-{n}.jpg',quality=94)
            count+=1
        assert count==1069
        print('verified',count,'frames,',round(count/30,2),'seconds, silent')
if __name__=='__main__':
    (film if '--video' in sys.argv else still)()

