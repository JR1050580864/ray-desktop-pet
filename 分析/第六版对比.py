"""Pair the two pets from one local frame with a separate fifth-version render. No audio."""
from pathlib import Path
from PIL import Image,ImageFont,ImageDraw
from functools import lru_cache
import av, json, sys
ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'.tools'/'v6'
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
    q=json.loads((WORK/'qa.json').read_text(encoding='utf-8'))
    assert q['models']['D']['version']==6
    (ROOT/'分析'/'第六版复测.json').write_text(json.dumps(q,ensure_ascii=False,indent=2),encoding='utf8')
    im=Image.new('RGB',(1664,1156),paper)
    label(im,38,54,'莱伊   /   D 晴湾逐浪',36,red,True)
    label(im,1626,54,'左右转向    ·    眼角、下颌与肩线',25,gray,False,'rm')
    for j,(tag,idx,a) in enumerate([('old',0,-1),('D',0,-1),('old',4,1),('D',4,1)]):
        x=38+400*j
        label(im,x+194,128,('左转' if a<0 else '右转')+('    /    第五版' if tag=='old' else '    /    第六版'),25,gray if tag=='old' else red,True,'mm')
        frame=read(tag+'-'+str(idx))
        view(im,x,171,387,352,frame,440,156,264)
        view(im,x,535,387,518,frame,440,119,787)
    label(im,38,1100,'上下两排取自同一姿态。上排放大脸部，下排保留肩膀、衣袖与头发的前后关系。',22,gray)
    im.save(OUT/'莱伊-第六版侧脸与肩线.png')
    im=Image.new('RGB',(1230,1050),paper)
    for n,idx in enumerate([5,0,7,1,2,3,8,4,6]):
        view(im,410*(n%3),350*(n//3),405,345,read('D-'+str(idx)),440,156,268)
    im.save(WORK/'face.png')
def loop():
    # One complete left-right-left sweep, sampled directly from the two
    # simultaneous WebGL views. Keep the source 30 Hz timing on playback.
    frames=[read('duet-'+str(i)).resize((864,540),Image.Resampling.LANCZOS) for i in range(156,308,2)]
    delays=[round(1000*(i+1)/15)-round(1000*i/15) for i in range(len(frames))]
    target=OUT/'莱伊-第六版折返预览.webp'
    frames[0].save(target,format='WEBP',save_all=True,append_images=frames[1:],duration=delays,quality=88,method=4,loop=0)
    with Image.open(target) as v:
        assert v.is_animated and v.n_frames==len(frames)
        v.seek(len(frames)-1)
        v.load()
        print(v.n_frames,'preview frames,',sum(delays),'ms')
def film():
    data=json.loads((WORK/'film.json').read_text(encoding='utf8'))
    assert data['frames']==697
    path=OUT/'莱伊-第六版侧转与飘带.mp4'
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
        for x,title,col in [(32,'大肥鱼    /    录屏',blue),(495,'第五版    /    模拟',gray),(958,'第六版    /    模拟',red)]:
            label(template,x+13,110,title,23,col,True)
            ImageDraw.Draw(template).rectangle((x,99,x+4,121),fill=col)
        label(template,32,849,'左为原录屏。中、右两栏根据同屏莱伊的镜框和胸结估计朝向，眼神与惯性由各版计算。',20,gray)
        for n,pix in fromclip():
            if n>=302:break
            im=template.copy()
            view(im,32,145,450,660,pix,1119,254,290)
            live=read('live-'+str(n))
            im.paste(live.crop((0,0,450,660)),(495,145))
            im.paste(live.crop((450,0,900,660)),(958,145))
            label(im,1406,849,'原片  %05.2f s'%(n/30),21,gray,True,'rm')
            ImageDraw.Draw(im).rectangle((32,893,32+1376*(n+1)/302,897),fill=red)
            put(im)
        for i in range(552,697):put(read('duet-'+str(i)))
        for packet in stream.encode():encoder.mux(packet)
    with av.open(str(path)) as check:
        assert not check.streams.audio
        count=0
        for n,f in enumerate(check.decode(video=0)):
            if n in (9,64,195,246,251,386,421,436,648,792,961):
                f.to_image().resize((922,576)).save(WORK/f'film-{n}.jpg',quality=94)
            count+=1
        assert count==999
        print('verified',count,'frames,',round(count/30,2),'seconds, silent')
if __name__=='__main__':
    if '--video' in sys.argv:film();loop()
    elif '--loop' in sys.argv:loop()
    else:still()

