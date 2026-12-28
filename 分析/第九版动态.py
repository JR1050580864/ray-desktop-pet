"""Assemble and verify the D portrait comparison. Frames 150..389 form the corner loop."""
from pathlib import Path
import json
import sys

import av
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / '.tools' / 'v9' / 'film'
OUT = ROOT / '预览'
VIDEO = OUT / '莱伊-第九版原貌与转头.mp4'
PREVIEW = OUT / '莱伊-第九版四角预览.webp'
FPS = 30
SIZE = (1440, 900)
END = FPS * 21
RESAMPLE = Image.Resampling.LANCZOS
CHECKS = {0, 24, 65, 117, 149, 192, 248, 302, 358, 390, 411, 417, 436, 462, 502, 524, 583, 600, 629}


def read(n):
    with Image.open(WORK / f'duet-{n}.webp') as im:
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
    # Sampling is anchored to the same 30 fps timeline as the full comparison.
    start, stop = 5*FPS, 13*FPS
    indices = [start + round(i*FPS/14) for i in range(8*14)]
    delays = [round(b*1000/FPS)-round(a*1000/FPS) for a, b in zip(indices, indices[1:]+[stop])]
    assert sum(delays) == 8000
    base = [read(i).resize((832, 520), RESAMPLE) for i in indices]
    for width, quality in [(832, 81), (752, 76), (688, 70), (608, 62)]:
        frames = base if width == 832 else [im.resize((width, width*5//8), RESAMPLE) for im in base]
        frames[0].save(target, format='WEBP', save_all=True, append_images=frames[1:],
                       duration=delays, quality=quality, method=3, loop=0)
        if target.stat().st_size <= 5000000:
            break
    assert target.stat().st_size <= 5000000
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
    assert [s['start'] for s in report['segments']] == [0, 150, 390, 480]
    assert all(report['events'][k] for k in ('idle', 'hover', 'pet'))
    assert len(report['corners']) == 4
    for row in report['corners']:
        assert row['open'] > .9 and row['neck'] * row['x'] > .75 and row['up'] * row['y'] > .57
    if '--loop' not in sys.argv:
        film()
    if '--film' not in sys.argv:
        loop()
