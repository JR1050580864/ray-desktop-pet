"""Build the three Lemuen bindings with the same isolated PSD2Live compiler as Amiya."""
from pathlib import Path
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'Amiya'))
from bind import compile_skin, main

# Left and right here refer to the character, as in the PSD2Live parameters.
# The hand mask covers her right eye in C. Keep both eyes rigged underneath.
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

def lemuen(client, src, dest):
    rig = json.loads((src.parent / 'rig.json').read_text(encoding='utf-8'))
    outfit = rig['outfit']
    if src.stem != 'Lemuen'+outfit or outfit not in ('A','B','C'):
        raise ValueError(src)
    poses = [expression(k, name, rig['poses'][k]) for k,name in zip(rig['expressions'],rig['labels'])]
    compile_skin(client, src, dest, outfit, poses, travel={'A':.0007, 'B':.0018, 'C':.0006}[outfit])

if __name__ == '__main__':
    main(*(Path(p).resolve() for p in sys.argv[1:]), runner=lemuen)
