"""Build the two Dagda bindings with the same isolated PSD2Live compiler as Amiya."""
from pathlib import Path
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'Amiya'))
from bind import compile_skin, main

# Left and right here refer to the character, as in the PSD2Live parameters.
def expression(key, label, v):
    x, y, pitch, roll, brow, left, right, mouth = v
    data = []
    def put(name, amount, mode='ADD'):
        data.append(dict(parameter='Param'+name, value=amount, blend=mode))
    put('EyeBallX', x)
    put('EyeBallY', y)
    put('AngleY', pitch)
    put('AngleZ', roll)
    put('MouthForm', mouth, 'OVERWRITE')
    for side, opening in [('L', left), ('R', right)]:
        put('Brow'+side+'Y', brow)
        put('Eye'+side+'Open', opening, 'MULTIPLY')
        put('Eye'+side+'Smile', max(0, mouth)*.85, 'OVERWRITE')
    # The preset already reserves 惊讶 under the separate key "surprised".
    if key == 'surprise':
        label = '达格达 · ' + label
    return dict(id=key, name=label, fade_in=.32, fade_out=.42, entries=data)

def dagda(client, src, dest):
    rig = json.loads((src.parent / 'rig.json').read_text(encoding='utf-8'))
    outfit = rig['outfit']
    if src.stem != 'Dagda'+outfit or outfit not in ('A1','A2'):
        raise ValueError(src)
    poses = [expression(k, name, rig['poses'][k]) for k,name in zip(rig['expressions'],rig['labels'])]
    # Keep extra vertices along the gauntlets and slender black knife edges.
    settings = {name: dict(outerMargin=2.0, maxEdgeDistance=7)
                for name in ('objects right','objects left','handwear_left 2')}
    if outfit == 'A2':
        settings['handwear_left'] = dict(outerMargin=1.5, maxEdgeDistance=6)
        settings['handwear_left 3'] = dict(outerMargin=2.5, maxEdgeDistance=7)
    compile_skin(client, src, dest, src.stem, poses, mesh_settings=settings,
                 travel={'A1':.0018, 'A2':.00145}[outfit])

if __name__ == '__main__':
    main(*(Path(p).resolve() for p in sys.argv[1:]), runner=dagda)
