"""Compile an approved Amiya PSD to three local targets from one PSD2Live rig.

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
    # Gaze leads yaw, torso follows. Leave time for the ears and hair to settle.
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


def correct_eyes(client):
    # Fitted lashes and sclera can fold as they approach the lower lid. Retain the
    # open-eye mesh, with a finite thickness along every intermediate key.
    client.edit('modifier_freeze_ir')
    seeds, transforms = [], []
    for side, part in [(s, p) for s in 'LR' for p in ('Eyelash','Eyewhite')]:
        target = 'mesh:ArtMesh'+part+side
        axes = client.call('workspace_inspect', {'scope':'objects','target':target})[0]['axes']
        opening = 'ParamEye'+side+'Open'
        smile = 'ParamEye'+side+'Smile'
        for opened in axes[opening]:
            if opened>=1:
                continue
            for happy in axes.get(smile, [0]):
                key = {opening:opened}
                if smile in axes:
                    key[smile] = happy
                seeds.append({'op':'copy','target':target,'key':key,
                              'from':{**key, opening:1.0}})
                # Coordinates are local to the eye warp.
                floor = .32 if part=='Eyelash' else .045
                transforms.append(dict(target=target,key=key,operations=[
                    dict(type='scale',factors=[1,floor+(1-floor)*opened],pivot=[.5,.663-.035*happy])]))
    client.edit('keyform_apply', changes=seeds)
    client.edit('rig_deform', changes=transforms)


def tune(client, outfit, travel=None):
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
        # A2's hanging sleeve uses an additive arm shape with implicit neutral.
        implicit = mesh.startswith('warp:SleeveFollow')
        for u in ((1,-1) if implicit else (0,1) if axis.endswith("Squint") else (0,-1,1)):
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
    # Resolve all hand/sleeve meshes by generated target, not PSD draw order.
    # Vertical motion is common across the connected layers. Restrict motion
    # of the hands holding the rabbit and the one reaching for the moon.
    parts = client.call('workspace_inspect', {'scope':'objects', 'limit':256})[0]['items']
    if travel is None:
        travel = {'A1':.0038, 'A2':.0028, 'B':.0008, 'C':.00065}[outfit]
    for side in 'LR':
        hands = [p for p in parts if p['target'].startswith('mesh:ArtMeshHandwear'+side)]
        if not hands:
            raise ValueError('Missing handwear mesh for '+side)
        for part in hands:
            sign = -1 if side=='L' else 1
            target = part['target']
            if len(hands)==1 and ((outfit,side) in (('A2','L'), ('MeilaA2','R')) or
                                  outfit.startswith(('Logos','Lappland','Thorns','Phantom','Exusiai'))):
                # The receding sleeve is carried by a fitted hanging warp.
                # Keep its generated pose and apply small secondary travel
                # to a separate warp rather than its single rest form.
                warp = 'SleeveFollow' + (side if outfit.startswith(('Logos','Lappland','Thorns','Phantom','Exusiai')) else '')
                client.edit('rig_create_warp', name='Sleeve follow', id=warp,
                            rows=6, columns=6, targets=[target])
                target = 'warp:' + warp
            control(target,'ParamArm'+side+'Swing',
                    lambda u: [dict(type='translate',delta=[sign*travel*u,travel*u*.38])])

    # A tiny far eyebrow under the hood sometimes gets only a vertical
    # control. Keep that setting and fit each remaining axis separately.
    missing = client.call('workspace_audit', {'include_keyforms':True})[0]['parameters']['unbound']
    # A diagonal seated coat can leave the automatic chest channel empty.
    # Carry its fitted front panel with the breathing physics in that case.
    for axis, delta in [('ParamBustX', (.004, 0)), ('ParamBustY', (0, .004))]:
        if axis in missing:
            name = 'CoatFollow' + axis[-1]
            client.edit('rig_create_warp', name=name, id=name, rows=5, columns=5,
                        targets=['mesh:ArtMeshTopwear'])
            control('warp:'+name, axis, lambda u: [dict(type='translate',delta=[v*u for v in delta])])
    brow_ops = {
        'X': lambda u: [dict(type='translate', delta=[.026*u,0])],
        'Form': lambda u: [dict(type='rotate', degrees=3*u, pivot=[.5,.5])],
        'Angle': lambda u: [dict(type='rotate', degrees=4*u, pivot=[.5,.5])],
        'Spring': lambda u: [dict(type='translate', delta=[0,.014*u])],
    }
    for side in 'LR':
        smile_axis = 'ParamEye'+side+'Smile'
        if smile_axis in missing:
            name = 'SmileFollow'+side
            client.edit('rig_create_warp', name=name, id=name, rows=4, columns=4,
                        targets=['mesh:ArtMeshEyelash'+side], fit_local=False)
            for amount in (0, 1):
                key = {smile_axis:amount}
                forms.append(dict(target='warp:'+name, op='seed', key=key))
                if amount:
                    moves.append(dict(target='warp:'+name, key=key, operations=[
                        dict(type='translate', delta=[0, -.028])]))
        # On strongly foreshortened eyes the preset may omit the fine lid
        # controls. Attach the residual spring and squint to the actual lash.
        for suffix, op in {
            'Form': lambda u: [dict(type='rotate', degrees=2*u, pivot=[.5,.5])],
            'Squint': lambda u: [dict(type='scale', factors=[1,1-.12*u], pivot=[.5,.65])],
            'Bounce': lambda u: [dict(type='translate', delta=[0,.017*u])],
        }.items():
            key = 'ParamEye'+side+suffix
            if key in missing:
                name = 'LidFollow'+side+suffix
                client.edit('rig_create_warp', name=name, id=name, rows=4, columns=4,
                            targets=['mesh:ArtMeshEyelash'+side], fit_local=False)
                control('warp:'+name, key, op)
        for suffix, op in brow_ops.items():
            key = 'ParamBrow'+side+suffix
            if key in missing:
                name = 'BrowFollow'+side+suffix
                client.edit('rig_create_warp',name=name,id=name,rows=4,columns=4,
                            targets=['mesh:ArtMeshEyebrow'+side], fit_local=not outfit.startswith(('Phantom','Lappland','Thorns','Logos','Exusiai')))
                control('warp:'+name, key, op)

    target = 'mesh:ArtMeshMouthClose'
    vertices = client.call('mesh_get_topology',{'target':target})[0]['items']
    # Mouth-form controls the curvature of the closed line, not speech.
    bands = {}
    for idx,x,_ in vertices:
        bands.setdefault(round((x-.5)*20),[]).append(idx)

    # A gentle curve for the resting closed mouth. The seated portraits
    # already have parted lips; keep the positive key flatter on these.
    amount = .12 if outfit in ('A1','A2') else .078

    def smile(u):
        return [dict(type='translate',delta=[.032*u*b/20,-amount*u*(b/6.8)**2],
                     selection=dict(indices=indices)) for b,indices in bands.items()]
    control(target,'ParamMouthForm',smile)
    client.edit('keyform_apply',changes=forms)
    client.edit('rig_deform',changes=moves)


def portraits(outfit):
    """Set the expression entries on the project before any export."""
    def face(key, title, mouth, gaze, pitch, brows, opening, smile=0, lean=0, cheek=0):
        entries = []

        def add(param, value, mode='ADD'):
            entries.append(dict(parameter='Param'+param,value=value,blend=mode))

        add('MouthForm', mouth, 'OVERWRITE')
        add('EyeBallY', gaze)
        add('AngleY', pitch)
        add('AngleZ', lean)
        if cheek:
            add('Cheek', cheek)
        for side in 'LR':
            add('Brow'+side+'Y', brows)
            # Multiplication allows natural blinks during the expression.
            add('Eye'+side+'Open', opening, 'MULTIPLY')
            add('Eye'+side+'Smile', smile, 'OVERWRITE')
        return dict(id=key,name=title,fade_in=.32,fade_out=.44,entries=entries)

    return [
        face('smile', '微笑', .91, .02, 1, .14, .92, smile=.68, lean=2.7, cheek=.16),
        face('surprised', '微讶', -.18, .13, 2.5, .49, 1.12, lean=-1.1),
        face('focus', '凝望', -.12, 0, -.5, -.16, .95),
        face('lowered', '垂眸', .18, -.52, -8 if outfit=='B' else -6, -.05, .56, lean=-1.8),
        face('upward', '仰望', .08, .39, 5 if outfit=='C' else 7, .21, 1.02, lean=2),
    ]


def bind(client, src, dest):
    model = src.stem
    outfit = model.removeprefix('Amiya')
    if outfit not in ('A1','A2','B','C'):
        raise ValueError('Expected a registered Amiya model, got '+model)
    compile_skin(client, src, dest, outfit, portraits(outfit))


def compile_skin(client, src, dest, outfit, expressions, travel=None, mesh_settings=None):
    model = src.stem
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
    for name, changes in (mesh_settings or {}).items():
        layer_id, = [layer['id'] for layer in layers if layer['name'] == name]
        client.edit('workspace_apply_edits', summary=model+' fit '+name,
                    edits=[dict(operation='layer_mesh_update',request=dict(layer_id=layer_id,
                                changes=changes))])
    if model == 'AmiyaA1':
        # The refined A1 sclera contour produces a sliver triangle at the
        # default spacing. Fit this layer more closely before seeding blinks.
        sclera, = [layer['id'] for layer in layers if layer['name']=='eyewhite left']
        client.edit('workspace_apply_edits', summary='Fit A1 left sclera',
                    edits=[dict(operation='layer_mesh_update',request=dict(layer_id=sclera,
                                changes=dict(outerMargin=2.4, maxEdgeDistance=8)))])
    client.edit('rig_generate', preset_group='modern-full')

    # No duplicate eyebrow or eyelid texture over the dark fringe. The closed
    # mouth of the approved art has no inner-mouth layers; omit the Talk preset.
    modifiers = client.call('modifier_stack')[0]['entries']
    edits = [dict(operation='modifier_enable', request=dict(id=m['id'],enabled=False))
             for m in modifiers if m['type'].endswith('.see-through')]
    edits.extend(dict(operation='motion_seed_builtin',request=dict(builtin=b))
                 for b in ('Idle','Blink','Nod','Shake'))
    edits.append(dict(operation='motion_put',request=dict(clip=watch())))
    edits.extend(dict(operation='expression_put',request=dict(expression=e))
                 for e in expressions)
    client.edit('workspace_apply_edits', summary=model+' portraits and motions', edits=edits)
    correct_eyes(client)
    tune(client, outfit, travel)

    project = dest / (model+'.p2l')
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
    if audit['summary']['error_count'] or audit['summary']['warning_count']:
        print('Audit details:',report['geometry'],report['physics'],report['parameters'])
    (dest/(model+'.binding.json')).write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n',encoding='utf8')
    print('PSD2Live audit:',audit['summary'])


def main(compiler, work, src, runner=bind):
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
        with Client(**ready, timeout=240) as client:
            runner(client, src, work/'export')
    finally:
        if proc.poll() is None:
            proc.terminate()
        proc.wait()


if __name__ == '__main__':
    main(*(Path(p).resolve() for p in sys.argv[1:]))
