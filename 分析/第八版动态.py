"""Assemble the D outfit gaze film. The two left clips use one original recording frame."""
from pathlib import Path
from functools import lru_cache
import json
import sys
import av
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / '.tools' / 'v8' / 'film'
OUT = ROOT / '预览'
SOURCE = Path.home() / 'Videos' / '2026-12-27 23-16-22.mp4'
RED, BLUE, INK, GRAY, PAPER = '#9e3757', '#35657b', '#302c3c', '#716678', '#fbf9f7'
VIDEO = OUT / '莱伊-第八版四角追视.mp4'
PREVIEW = OUT / '莱伊-第八版转头预览.webp'
FPS, CONTROLLED, END = 30, 690, 930
RESAMPLE = Image.Resampling.LANCZOS

@lru_cache(None)
def font(size, bold):
    return ImageFont.truetype('C:/Windows/Fonts/msyh' + ('bd' if bold else '') + '.ttc', size)

def label(im, x, y, text, size, color=INK, bold=False, align='lm'):
    ImageDraw.Draw(im).text((x, y), text, fill=color, anchor=align, font=font(size, bold))

def read(kind, i):
    with Image.open(WORK / f'{kind}-{i}.webp') as im:
        assert im.size == ((1440, 900) if kind == 'duet' else (450, 660)), (kind, i, im.size)
        return im.convert('RGB')

def replay():
    template = Image.new('RGB', (1440, 900), PAPER)
    label(template, 32, 44, '莱伊', 35, RED, True)
    label(template, 139, 46, '/   D  晴湾逐浪', 25, INK, True)
    label(template, 1407, 46, '05     /     录屏对照', 25, GRAY, True, 'rm')
    for x, title, color in (
        (32, '莱伊第六版   /   原录屏', GRAY),
        (495, '大肥鱼   /   原录屏', BLUE),
        (958, '莱伊第八版   /   估计朝向重绘', RED)
    ):
        label(template, x+18, 106, title, 23, color, True)
        ImageDraw.Draw(template).rectangle((x, 97, x+4, 118), fill=color)
    label(template, 32, 841, '左、中取自录屏同一帧。右栏按镜框和胸结估计转向，眼神与回弹由第八版计算。', 21, GRAY)
    with av.open(str(SOURCE)) as src:
        index = 0
        for n, frame in enumerate(src.decode(video=0)):
            if n >= 1050:
                break
            if not (735 <= n < 855 or 930 <= n < 1050):
                continue
            assert abs(n/FPS-frame.time) < .001 and frame.width == 1280
            pix = frame.to_image()
            im = template.copy()
            for x, cx, top in [(32, 819, 78), (495, 1113, 86)]:
                im.paste(pix.crop((cx-91, top, cx+91, top+268)).resize((450, 660), RESAMPLE), (x, 141))
            im.paste(read('live', n), (958, 141))
            label(im, 1406, 841, '原片  %05.2f s' % (n/FPS), 21, GRAY, True, 'rm')
            index += 1
            draw = ImageDraw.Draw(im)
            draw.rectangle((32, 891, 1407, 894), fill='#eadee2')
            draw.rectangle((32, 891, 31+1376*index//240, 894), fill=RED)
            yield im
        assert index == 240

def film():
    report = json.loads((WORK / 'film.json').read_text(encoding='utf8'))
    assert report['frames'] == END and report['fps'] == FPS
    assert [s['start'] for s in report['segments']] == [0, 240, 390, 540, 690, 810]
    target = WORK / 'verified.mp4'
    with av.open(str(target), 'w', options={'movflags':'+faststart'}) as encoder:
        stream = encoder.add_stream('libx264', rate=FPS)
        stream.width, stream.height = 1440, 900
        stream.pix_fmt = 'yuv420p'
        stream.options = {'crf':'15', 'preset':'veryfast', 'threads':'5'}
        count = 0
        def put(im):
            nonlocal count
            frame = av.VideoFrame.from_image(im)
            frame.pts = count
            for packet in stream.encode(frame):
                encoder.mux(packet)
            count += 1
        for i in range(CONTROLLED):
            put(read('duet', i))
        for im in replay():
            put(im)
        for packet in stream.encode():
            encoder.mux(packet)
        assert count == END
    with av.open(str(target)) as check:
        assert not check.streams.audio
        assert check.streams.video[0].average_rate == FPS
        count = 0
        for n, f in enumerate(check.decode(video=0)):
            assert abs(n / FPS - f.time) < .0001 and (f.width, f.height) == (1440, 900)
            if n in (3, 51, 90, 128, 164, 198, 224, 282, 340, 426, 578, 646, 687, 720, 835, 929):
                f.to_image().resize((960, 600), RESAMPLE).save(WORK / f'check-{n}.jpg', quality=94)
            count += 1
        assert count == END
    target.replace(VIDEO)
    print('Verified', count, 'frames,', count/FPS, 'seconds, silent', VIDEO.name)

def loop():
    target = WORK / 'verified.webp'
    # Sample the entire first chapter, keeping the 30 Hz timing to a millisecond.
    indices = [round(i*FPS/14) for i in range(8*14)]
    delays = [round(b*1000/FPS)-round(a*1000/FPS) for a,b in zip(indices, indices[1:]+[240])]
    assert sum(delays) == 8000
    frames = [read('duet', i).resize((832, 520), RESAMPLE) for i in indices]
    for width, quality in [(832, 81), (752, 76), (688, 70), (608, 62)]:
        if frames[0].width != width:
            frames = [im.resize((width, width*5//8), RESAMPLE) for im in frames]
        frames[0].save(target, format='WEBP', save_all=True, append_images=frames[1:],
                       duration=delays, quality=quality, method=3, loop=0)
        if target.stat().st_size <= 5000000:
            break
    assert target.stat().st_size <= 5000000
    with Image.open(target) as check:
        assert check.is_animated and check.n_frames == len(frames)
        check.seek(check.n_frames-1)
        check.load()
        print('Verified', check.n_frames, 'preview frames,', check.size, target.stat().st_size, 'bytes')
    target.replace(PREVIEW)

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    if '--loop' not in sys.argv:
        film()
    if '--film' not in sys.argv:
        loop()