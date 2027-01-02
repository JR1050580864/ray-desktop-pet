"""Build the three Humus bindings with the same isolated PSD2Live compiler as Amiya."""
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
    return dict(id=key, name=label, fade_in=.32, fade_out=.42, entries=data)

def humus(client, src, dest):
    rig = json.loads((src.parent / 'rig.json').read_text(encoding='utf-8'))
    outfit = rig['outfit']
    if src.stem != 'Humus'+outfit or outfit not in ('A1','A2','B1'):
        raise ValueError(src)
    poses = [expression(k, name, rig['poses'][k]) for k,name in zip(rig['expressions'],rig['labels'])]
    # Fit the triangular recess above the bent arm without a zero-area face.
    settings = {name: dict(outerMargin=2.0, maxEdgeDistance=7)
                for name in ('handwear_right','handwear_right 2','handwear_right 3')} if outfit == 'A2' else None
    compile_skin(client, src, dest, src.stem, poses, mesh_settings=settings,
                 travel={'A1':.0014, 'A2':.0011, 'B1':.00055}[outfit])

if __name__ == '__main__':
    main(*(Path(p).resolve() for p in sys.argv[1:]), runner=humus)
