"""Build the three Zhisong bindings with the same isolated PSD2Live compiler as Amiya."""
from pathlib import Path
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'Amiya'))
from bind import compile_skin, main
import bind as compiler

class AngledPortrait:
    """The far eyebrow is behind the hair, beyond the visible face contour."""
    def __init__(self, client):
        self.client = client

    def call(self, *args, **kwargs):
        return self.client.call(*args, **kwargs)

    def edit(self, operation, **kwargs):
        if operation == 'rig_create_warp' and kwargs.get('id', '').startswith('BrowFollow'):
            kwargs['fit_local'] = False
        return self.client.edit(operation, **kwargs)


def fit_angled_eyes(client):
    # The pitched eye in the attack pose may get its smile axis only on
    # the eyelash. Preserve that fit, closing the sclera on its own axis.
    client.edit('modifier_freeze_ir')
    seeds, transforms = [], []
    for side in 'LR':
        opening, smile = 'ParamEye'+side+'Open', 'ParamEye'+side+'Smile'
        for part in ('Eyelash', 'Eyewhite'):
            target = 'mesh:ArtMesh'+part+side
            axes = client.call('workspace_inspect', {'scope':'objects','target':target})[0]['axes']
            for opened in axes[opening]:
                if opened >= 1:
                    continue
                for happy in axes.get(smile, [0]):
                    key = {opening:opened}
                    if smile in axes:
                        key[smile] = happy
                    seeds.append({'op':'copy', 'target':target, 'key':key,
                                  'from':{**key, opening:1.0}})
                    floor = .32 if part == 'Eyelash' else .045
                    transforms.append(dict(target=target,key=key,operations=[
                        dict(type='scale',factors=[1,floor+(1-floor)*opened],pivot=[.5,.663-.035*happy])]))
    client.edit('keyform_apply', changes=seeds)
    client.edit('rig_deform', changes=transforms)
    missing = client.call('workspace_audit', {'include_keyforms': True})[0]['parameters']['unbound']
    # The far side of this oblique portrait has no generated expression
    # deformer. Fit the native eye and brow under the fringe independently.
    controls = {
      'EyeRSmile': ('EyelashR', [0, 1], lambda t: dict(type='rotate',degrees=3.1*t,pivot=[.5,.53])),
      'EyeRForm': ('EyelashR', [0,-1,1], lambda t: dict(type='translate',delta=[0,-.018*t])),
      'EyeRSquint': ('EyewhiteR', [0,1], lambda t: dict(type='scale',factors=[1,1-.24*t],pivot=[.5,.44])),
      'EyeRBounce': ('EyelashR', [0,-1,1], lambda t: dict(type='translate',delta=[0,.012*t])),
      'BrowRAngle': ('EyebrowR', [0,-1,1], lambda t: dict(type='rotate',degrees=4*t,pivot=[.5,.5])),
    }
    for axis, (part, keys, op) in controls.items():
        param = 'Param' + axis
        if param not in missing:
            continue
        name = 'Far' + axis
        client.edit('rig_create_warp', id=name, name=name, rows=4, columns=4,
                    targets=['mesh:ArtMesh'+part], fit_local=False)
        target = 'warp:' + name
        client.edit('keyform_apply', changes=[dict(target=target,op='seed',key={param:u}) for u in keys])
        client.edit('rig_deform', changes=[dict(target=target,key={param:u},operations=[op(u)]) for u in keys if u])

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

def zhisong(client, src, dest):
    rig = json.loads((src.parent / 'rig.json').read_text(encoding='utf-8'))
    outfit = rig['outfit']
    if src.stem != 'Zhisong'+outfit or outfit not in ('A1','A2','B1'):
        raise ValueError(src)
    poses = [expression(k, name, rig['poses'][k]) for k,name in zip(rig['expressions'],rig['labels'])]
    # Narrow blue straps need closer contour fitting than the main garment.
    edges = {'A1': ['neckwear', 'neckwear 2']}
    settings = {layer: dict(outerMargin=2.0,maxEdgeDistance=7)
                for layer in edges.get(outfit, [])}
    if outfit == 'A1':
        # Avoid a collinear triple on the narrow hem and its overlapping flap.
        for layer in ('bottomwear 3', 'bottomwear 2', 'bottomwear 4', 'bottomwear'):
            settings[layer] = dict(outerMargin=1.5, maxEdgeDistance=8)
    normal = compiler.correct_eyes
    try:
        if outfit == 'A2':
            compiler.correct_eyes = fit_angled_eyes
            client = AngledPortrait(client)
        compile_skin(client, src, dest, src.stem, poses, mesh_settings=settings,
                     travel={'A1': .0006, 'A2': .00068, 'B1': .00075}[outfit])
    finally:
        compiler.correct_eyes = normal

if __name__ == '__main__':
    main(*(Path(p).resolve() for p in sys.argv[1:]), runner=zhisong)
