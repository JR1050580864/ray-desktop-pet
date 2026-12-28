"""Render and independently decode the A, B, C runtime comparisons."""
from pathlib import Path
import json
import sys

import av
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / '.tools' / 'v10' / 'film'
OUT = ROOT / '预览'
VIDEO = OUT / '莱伊-第十版三套动态对照.mp4'
PREVIEW = OUT / '莱伊-第十版转头预览.webp'
FPS = 30
SIZE = (1440, 900)
END = FPS * 30
RESAMPLE = Image.Resampling.LANCZOS
CHECKS = {i*300+j for i in range(3) for j in (0, 38, 68, 102, 134, 163, 191, 241, 267, 299)}


def read(n):
    with Image.open(WORK / f'duet-{n}.jpg') as im:
        assert im.size == SIZE, (n, im.size)
        return im.convert('RGB')


def film():
    target = WORK / 'verified.mp4'
    with av.open(str(target), 'w', options={'movflags': '+faststart'}) as enc:
        stream = enc.add_stream('libx264', rate=FPS)
        stream.width, stream.height = SIZE
        stream.pix_fmt = 'yuv420p'
        stream.options = {'crf': '15', 'preset': 'veryfast', 'threads': '5'}
        for i in range(END):
            frame = av.VideoFrame.from_image(read(i))
            frame.pts = i
            for packet in stream.encode(frame):
                enc.mux(packet)
        for packet in stream.encode():
            enc.mux(packet)
    with av.open(str(target)) as check:
        assert not check.streams.audio and len(check.streams.video) == 1
        assert check.streams.video[0].average_rate == FPS
        count = 0
        for i, frame in enumerate(check.decode(video=0)):
            assert abs(i / FPS - frame.time) < .0001 and (frame.width, frame.height) == SIZE
            if i in CHECKS:
                frame.to_image().resize((960, 600), RESAMPLE).save(WORK / f'check-{i}.jpg', quality=94)
            count += 1
        assert count == END
    target.replace(VIDEO)
    print('Verified', count, 'frames,', count/FPS, 'seconds, silent', VIDEO.name)


def loop():
    target = WORK / 'verified.webp'
    # Excerpt each turn without retiming it. Match the source frame times.
    rel = [15 + round(i*FPS/12) for i in range(48)]
    delays = [round(b*1000/FPS)-round(a*1000/FPS) for a, b in zip(rel, rel[1:]+[135])] * 3
    indices = [k*300+i for k in range(3) for i in rel]
    assert sum(delays) == 12000
    base = [read(i).resize((752, 470), RESAMPLE) for i in indices]
    for width, quality in [(752, 73), (672, 66), (576, 58)]:
        frames = base if width == 752 else [im.resize((width, width*5//8), RESAMPLE) for im in base]
        frames[0].save(target, format='WEBP', save_all=True, append_images=frames[1:],
                       duration=delays, quality=quality, method=3, loop=0)
        if target.stat().st_size <= 5000000:
            break
    with Image.open(target) as check:
        assert check.is_animated and check.n_frames == len(indices)
        check.seek(check.n_frames-1)
        check.load()
        print('Verified', check.n_frames, 'preview frames,', check.size, target.stat().st_size, 'bytes')
    target.replace(PREVIEW)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    report = json.loads((WORK / 'film.json').read_text(encoding='utf8'))
    assert report['frames'] == END and report['fps'] == FPS
    assert [s['outfit'] for s in report['segments']] == list('ABC')
    for index, clip in enumerate(report['segments']):
        assert clip['start'] == index*300 and clip['count'] == 300
        assert all(clip['events'][k] for k in ('idle', 'hover', 'pet'))
        assert len(clip['corners']) == 4
        for row in clip['corners']:
            assert row['open'] > .9 and row['neck'] * row['x'] > .75 and row['up'] * row['y'] > .57
    if '--loop' not in sys.argv:
        film()
    if '--film' not in sys.argv:
        loop()
