"""Pair the two pets from one local frame with a separate seventh-version render. No audio."""
from pathlib import Path
from PIL import Image,ImageFont,ImageDraw
from functools import lru_cache
import av, json, sys
ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'.tools'/'v7'
OUT=ROOT/'预览'
SOURCE=Path.home()/'Videos'/'2026-12-27 23-16-22.mp4'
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
    q=json.loads((WORK/'qa.json').read_text(encoding='utf-8'))
    assert q['models']['D']['version']==7
    (ROOT/'分析'/'第七版复测.json').write_text(json.dumps(q,ensure_ascii=False,indent=2),encoding='utf8')
    im=Image.new('RGB',(1664,1156),paper)
    label(im,38,54,'莱伊   /   D 晴湾逐浪',36,red,True)
    label(im,1626,54,'左右转向    ·    侧脸、肩根与上臂',25,gray,False,'rm')
    for j,(tag,idx,a) in enumerate([('old',0,-1),('D',0,-1),('old',4,1),('D',4,1)]):
        x=38+400*j
        label(im,x+194,128,('左转' if a<0 else '右转')+('    /    第六版' if tag=='old' else '    /    第七版'),25,gray if tag=='old' else red,True,'mm')
        frame=read(tag+'-'+str(idx))
        view(im,x,171,387,352,frame,440,156,264)
        view(im,x,535,387,518,frame,440,185,520)
    label(im,38,1100,'上下两排取自同一姿态。上排放大脸部，下排保留颈根、肩峰和袖口的连接。',22,gray)
    im.save(OUT/'莱伊-第七版肩颈与侧脸.png')
    im=Image.new('RGB',(1230,1050),paper)
    for n,idx in enumerate([5,0,7,1,2,3,8,4,6]):
        view(im,410*(n%3),350*(n//3),405,345,read('D-'+str(idx)),440,156,268)
    im.save(WORK/'face.png')
def loop():
    # One complete left-right-left sweep, sampled directly from the two
    # simultaneous WebGL views. Keep the source 30 Hz timing on playback.
    frames=[read('duet-'+str(i)).resize((864,540),Image.Resampling.LANCZOS) for i in range(156,308,2)]
    delays=[round(1000*(i+1)/15)-round(1000*i/15) for i in range(len(frames))]
    target=OUT/'莱伊-第七版折返预览.webp'
    frames[0].save(target,format='WEBP',save_all=True,append_images=frames[1:],duration=delays,quality=88,method=4,loop=0)
    with Image.open(target) as v:
        assert v.is_animated and v.n_frames==len(frames)
        v.seek(len(frames)-1)
        v.load()
        print(v.n_frames,'preview frames,',sum(delays),'ms')
def shoulders():
    ids=[758,761,763,765,767,770]
    sheet=Image.new('RGB',(1670,874),paper)
    label(sheet,36,54,'肩线复核   /   D 晴湾逐浪',35,red,True)
    label(sheet,1634,54,'同一次左右换向   ·   选取六个时间点',23,gray,False,'rm')
    label(sheet,38,137,'原录屏    /    第六版',23,ink,True)
    label(sheet,38,508,'姿态估计    /    第七版',23,red,True)
    for n,pix in fromclip():
        if n>ids[-1]:break
        if n not in ids:continue
        k=ids.index(n)
        x=37+267*k
        label(sheet,x+129,439,'%.2f s'%(n/30),22,ink,False,'mm')
        view(sheet,x,168,259,234,pix,819,140,128)
        view(sheet,x,540,259,234,read('live-'+str(n)),225,153,315)
    label(sheet,37,833,'对照肩峰轮廓与袖口位置。下排按上排镜框和胸结估计的转向重绘，眼神和回弹由新版驱动。',21,gray)
    sheet.save(OUT/'莱伊-第七版换向连帧.png')
def film():
    data=json.loads((WORK/'film.json').read_text(encoding='utf8'))
    assert data['frames']==697
    path=OUT/'莱伊-第七版肩线与上身动态.mp4'
    with av.open(str(path),'w',options={'movflags':'+faststart'}) as encoder:
        stream=encoder.add_stream('libx264',rate=30)
        stream.width,stream.height=1440,900
        stream.pix_fmt='yuv420p'
        stream.options={'crf':'15','preset':'veryfast','threads':'5'}
        counter=0
        def put(im):
            nonlocal counter
            f=av.VideoFrame.from_image(im)
            f.pts=counter
            for packet in stream.encode(f):encoder.mux(packet)
            counter+=1
        for i in range(360):put(read('duet-'+str(i)))
        for i in range(360,552):put(read('duet-'+str(i)))
        template=Image.new('RGB',(1440,900),paper)
        label(template,32,48,'莱伊',34,red,True)
        label(template,139,48,'/   D 晴湾逐浪',26,ink,True)
        label(template,1405,48,'录屏参照    /    转身和收势',24,gray,False,'rm')
        for x,title,col in [(32,'第六版    /    录屏',gray),(495,'大肥鱼    /    录屏',blue),(958,'第七版    /    模拟',red)]:
            label(template,x+13,110,title,23,col,True)
            ImageDraw.Draw(template).rectangle((x,99,x+4,121),fill=col)
        label(template,32,849,'左、中是录屏同帧裁剪。右栏使用镜框与胸结估计的朝向，眼神和惯性由新版计算。',20,gray)
        for n,pix in fromclip():
            if n>=1050:break
            if not (30<=n<150 or 735<=n<855 or 930<=n<1050):continue
            im=template.copy()
            view(im,32,145,450,660,pix,819,78,268)
            view(im,495,145,450,660,pix,1113,86,268)
            im.paste(read('live-'+str(n)),(958,145))
            label(im,1406,849,'原片  %05.2f s'%(n/30),21,gray,True,'rm')
            ImageDraw.Draw(im).rectangle((32,893,32+1376*(counter+1-552)/360,897),fill=red)
            put(im)
        for i in range(552,697):put(read('duet-'+str(i)))
        for packet in stream.encode():encoder.mux(packet)
    with av.open(str(path)) as check:
        assert not check.streams.audio
        count=0
        for n,f in enumerate(check.decode(video=0)):
            if n in (9,64,185,194,246,251,386,421,436,648,695,702,792,860,1011):
                f.to_image().resize((922,576)).save(WORK/f'film-{n}.jpg',quality=94)
            count+=1
        assert count==1057
        print('verified',count,'frames,',round(count/30,2),'seconds, silent')
if __name__=='__main__':
    if '--video' in sys.argv:film();loop();shoulders()
    elif '--shoulders' in sys.argv:shoulders()
    elif '--loop' in sys.argv:loop()
    else:still()


