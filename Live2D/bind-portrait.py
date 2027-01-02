"""Compile the registered portrait poses in isolated PSD2Live workspaces."""
import json
import sys
from pathlib import Path

base = Path(__file__).resolve().parent
sys.path.insert(0, str(base / "Amiya"))
from bind import main, compile_skin

def expression(key, title, pose):
    gx, gy, pitch, tilt, brow, left, right, smile = pose
    entries = []
    def add(axis, value, mode="ADD"):
        entries.append(dict(parameter="Param"+axis, value=value, blend=mode))
    add("AngleY", pitch)
    add("AngleZ", tilt)
    add("EyeBallX", gx)
    add("EyeBallY", gy)
    add("MouthForm", smile, "OVERWRITE")
    for side, opening in (("L",left),("R",right)):
        add("Brow"+side+"Y", brow)
        add("Eye"+side+"Open", min(1.2, opening), "MULTIPLY")
        add("Eye"+side+"Smile", max(0,smile)*.8, "OVERWRITE")
    return dict(id=key, name=title, entries=entries, fade_in=.32, fade_out=.42)

def portrait(client, src, dest, adjustments=None):
    rig = json.loads((src.parent/"rig.json").read_text(encoding="utf8"))
    if rig["id"] != src.stem or rig["outfit"] not in ("A1","A2","B1","C1","C2","D1","D2","E1","F1","F2","G1","G2"):
        raise ValueError(src)
    poses = [expression(k,rig["title"]+" · "+label,rig["poses"][k])
             for k,label in zip(rig["expressions"],rig["labels"],strict=True)]
    edges = {
        "YaoA1": ("bottomwear", "bottomwear 2", "legwear_right"),
        "YaoA2": ("bottomwear", "bottomwear 2", "bottomwear 3"),
        "MeilaA2": ("objects right",),
        "MeilaB1": ("objects left",),
    }
    settings = {name: dict(outerMargin=2.0,maxEdgeDistance=7)
                for name in edges.get(src.stem,())}
    for name in rig.get('contact',{}).get('fineMesh',[]):
        settings[name] = dict(outerMargin=2.0,maxEdgeDistance=7)
    settings.update(adjustments or {})
    compile_skin(client,src,dest,src.stem,poses,travel=.00095,mesh_settings=settings)

def bind_checked(compiler, work, src):
    # A thin taper may land exactly on a triangle edge. Refit only those
    # outlines, using the compiler's own drawable-to-PSD mapping each time.
    adjustments = {}
    export = work / 'export'
    for margin, distance in [(2.4, 8), (1.8, 7), (3.4, 11), (1.25, 6), (None, None)]:
        main(compiler, work, src, runner=lambda c,s,d: portrait(c,s,d,adjustments))
        audit = json.loads((export / (src.stem+'.binding.json')).read_text(encoding='utf8'))
        targets = audit['geometry'].get('affected_targets', [])
        if not targets or margin is None:
            break
        model = json.loads((export / (src.stem+'.psd2live.json')).read_text(encoding='utf8'))
        names = [layer['source'] for layer in model['layers'] if 'mesh:'+layer['drawable'] in targets]
        if not names:
            break
        print('Refitting', src.stem, names, margin, distance)
        for name in names:
            adjustments[name] = dict(outerMargin=margin, maxEdgeDistance=distance)

if __name__ == '__main__':
    bind_checked(*(Path(s).resolve() for s in sys.argv[1:]))
