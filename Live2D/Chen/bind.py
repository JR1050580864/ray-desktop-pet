"""Compile the approved Chen.psd to three local targets from one PSD2Live rig.

The bundled client is used only for a fresh local compiler process. Its scratch
store and preferences never overlap a running PSD2Live editor. No image editing.
"""
from pathlib import Path
import json
import os
import subprocess
import sys
import zipfile


def watch():
    # Gaze leads yaw, torso follows. Leave time for the hair and tail to settle.
    curves = []
    for param, frames in {
        'EyeBallX': [(0,0),(.2,0),(.38,.48),(.85,.33),(1.6,.33),(1.81,-.46),(2.4,-.31),(3.1,-.31),(3.58,.02),(4,0),(5,0)],
        'EyeBallY': [(0,0),(.37,.12),(1.7,.1),(2.2,-.13),(3.16,-.13),(3.8,0),(5,0)],
        'AngleX': [(0,0),(.3,0),(.78,6),(1.12,10),(1.63,10),(2.12,0),(2.67,-11),(3.15,-11),(3.58,-6),(4.1,0),(5,0)],
        'AngleY': [(0,0),(1,3),(1.68,2),(2.5,-3.2),(3.1,-2),(4,0),(5,0)],
        'BodyAngleX': [(0,0),(.55,0),(1.3,3),(1.8,3),(2.3,0),(2.85,-3.5),(3.27,-3.5),(4.35,0),(5,0)],
        'Breath': [(0,0),(1.1,.23),(2.4,0),(3.6,.25),(5,0)]
    }.items():
        curves.append(dict(parameter='Param'+param, keys=[dict(time=t,value=v) for t,v in frames]))
    return dict(id='Watch', name='Watch', loop=True, duration=5, fps=60, fade_in=.25,
                fade_out=.25, enabled=True, curves=curves)


def correct_lashes(client):
    # The fitted lashes can fold as they approach the lower lid. Retain the
    # open-eye mesh, with a finite thickness along every intermediate key.
    client.edit('modifier_freeze_ir')
    seeds, transforms = [], []
    for side in 'LR':
        target = 'mesh:ArtMeshEyelash'+side
        axes = client.call('workspace_inspect', {'scope':'objects','target':target})[0]['axes']
        opening = 'ParamEye'+side+'Open'
        smile = 'ParamEye'+side+'Smile'
        for opened in axes[opening]:
            if opened>=1:
                continue
            for happy in axes[smile]:
                key = {opening:opened, smile:happy}
                seeds.append({'op':'copy','target':target,'key':key,
                              'from':{opening:1.0, smile:happy}})
                # Coordinates are local to the eye warp.
                transforms.append(dict(target=target,key=key,operations=[
                    dict(type='scale',factors=[1,.32+.68*opened],pivot=[.5,.663-.035*happy])]))
    client.edit('keyform_apply', changes=seeds)
    client.edit('rig_deform', changes=transforms)


def tune(client):
    # Conserve input ratios while keeping each independent spring below its
    # saturation limit. Do not attenuate lightly loaded groups.
    groups = client.call('workspace_inspect', {'scope':'physics'})[0]['groups']
    edits = []
    for g in groups:
        total = sum(inp.get('weight',100) for inp in g['inputs'])
        if total<=100:
            continue
        normalized = [dict(inp,weight=round(inp.get('weight',100)*99.9/total,3))
                      for inp in g['inputs']]
        edits.append(dict(operation='physics_put', request=dict(id=g['id'], inputs=normalized)))
    if edits:
        client.edit('workspace_apply_edits',summary='Balance spring inputs',edits=edits)
    forms, moves = [], []

    def control(mesh, axis, operations):
        for u in (0,-1,1):
            key = {axis:u}
            forms.append(dict(target=mesh,op='seed',key=key))
            if u:
                moves.append(dict(target=mesh,key=key,operations=operations(u)))

    for side in 'LR':
        # Mask geometry alone can leave a sliver of red in a closed eye.
        for part in ('Irides','Eyewhite'):
            for u in (1,.4,.13,0):
                target = 'mesh:ArtMesh'+part+side
                key = {'ParamEye'+side+'Open':u}
                forms.append(dict(target=target,key=key,op='set',channels=dict(opacity=min(1,u*2.5))))
        # Hand and gauntlet share the body deformer and the elbow pivot.
        for suffix in ('','2'):
            target = 'mesh:ArtMeshHandwear'+side+suffix
            pivot = [.75 if side=='L' else .25,.235]
            control(target,'ParamArm'+side+'Swing',
                    lambda u: [dict(type='rotate',degrees=2.8*u,pivot=pivot)])

    target = 'mesh:ArtMeshMouthClose'
    vertices = client.call('mesh_get_topology',{'target':target})[0]['items']
    # Mouth-form controls the curvature of the closed line, not speech.
    bands = {}
    for idx,x,_ in vertices:
        bands.setdefault(round((x-.5)*20),[]).append(idx)

    def smile(u):
        return [dict(type='translate',delta=[.04*u*b/20,-.22*u*(b/6.8)**2],
                     selection=dict(indices=indices)) for b,indices in bands.items()]
    control(target,'ParamMouthForm',smile)
    client.edit('keyform_apply',changes=forms)
    client.edit('rig_deform',changes=moves)


def bind(client, src, dest):
    client.edit('project_import_psd', path=str(src), modifiers='empty')
    # Threshold zero includes faint pixels. Wrap bridges tiny notches geometrically
    # without changing the actual source transparency or the outline artwork.
    settings = dict(meshSpacing=16, meshInteriorDensity=12, meshMaxEdgeDistance=10,
                    meshWrap=18, meshOuterMargin=3, meshTrace='TEXTURE',
                    meshAlphaCoverage=False, alphaThreshold=0,
                    meshSuppressBoundaryDiagonals=False, texturePadding=10, atlasSize=4096)
    client.edit('settings_update', changes=settings)
    layers = client.call('workspace_inspect', {'scope':'layers', 'limit':128})[0]['items']
    lashes = [layer['id'] for layer in layers if layer['name'].startswith('eyelash')]
    if len(lashes) != 2:
        raise ValueError('Expected two separate lash layers')
    client.edit('workspace_apply_edits', summary='Follow the thin lash contours',
                edits=[dict(operation='layer_mesh_update',request=dict(layer_id=i,
                            changes=dict(outerMargin=.65, maxEdgeDistance=10))) for i in lashes])
    client.edit('rig_generate', preset_group='modern-full')

    # No duplicate eyebrow or eyelid texture over the dark fringe. The closed
    # mouth of the approved art has no inner-mouth layers; omit the Talk preset.
    modifiers = client.call('modifier_stack')[0]['entries']
    edits = [dict(operation='modifier_enable', request=dict(id=m['id'],enabled=False))
             for m in modifiers if m['type'].endswith('.see-through')]
    edits.extend(dict(operation='motion_seed_builtin',request=dict(builtin=b))
                 for b in ('Idle','Blink','Nod','Shake'))
    edits.append(dict(operation='motion_put',request=dict(clip=watch())))
    client.edit('workspace_apply_edits', summary='Chen expression and motion set', edits=edits)
    correct_lashes(client)
    tune(client)

    project = dest / 'Chen.p2l'
    client.edit('project_save_as', path=str(project))
    with zipfile.ZipFile(project) as opened:
        bad = opened.testzip()
        if bad is not None:
            raise ValueError('Damaged project entry: '+bad)
    native = client.edit('project_export_target', target='p2lrt', output_directory=str(dest))
    cubism = client.edit('project_export_model', output_directory=str(dest))
    if native['revision'] != cubism['revision']:
        raise RuntimeError('Compiler revision changed between targets')
    audit = client.call('workspace_audit', {'include_keyforms':True})[0]
    report = {k:audit[k] for k in ('ok','summary','geometry','parameters','physics','quality')}
    report.update(settings=settings, preset='modern-full', revision=native['revision'])
    (dest/'Chen.binding.json').write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n',encoding='utf8')
    print('PSD2Live audit:',audit['summary'])


def main(compiler, work, src):
    sys.path.insert(0, str(compiler))
    from mcp_proxy import Client
    # Launch the bundled Java runtime exactly as psd2live-headless.bat does,
    # so our process handle owns the VM and its temporary native libraries.
    env = dict(os.environ, P2L_PREFS_DIR=str(work/'prefs'))
    args = [str(compiler/'runtime'/'bin'/'java.exe'), '-Djava.awt.headless=true',
            f'-Djava.io.tmpdir={work}', f'-Duser.home={work}', '--enable-native-access=ALL-UNNAMED',
            '-jar',str(compiler/'app'/'psd2live-headless.jar'),'mcp','--port','0','--shape','flat',
            '--no-register-instance','--idle-timeout','90','--store',str(work/'store')]
    proc = subprocess.Popen(args, env=env, stdout=subprocess.PIPE, text=True,
                            encoding='utf8', errors='replace', creationflags=subprocess.CREATE_NO_WINDOW)
    try:
        ready = {}
        for line in proc.stdout:
            key, _, value = line.strip().partition(' ')
            if key in ('endpoint','token'):
                ready[key] = value
            if len(ready)==2:
                break
        if len(ready)!=2:
            raise RuntimeError('Local PSD2Live compiler failed to start')
        with Client(**ready, timeout=150) as client:
            bind(client, src, work/'export')
    finally:
        if proc.poll() is None:
            proc.terminate()
        proc.wait()


if __name__ == '__main__':
    main(*(Path(p).resolve() for p in sys.argv[1:]))
