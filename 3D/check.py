"""Import the distributed GLB from disk. Check weights, rig response, outfit coverage."""
import bpy, json, math
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(disable_bone_shape=True,filepath=str(ROOT/'Ray.glb'))
rig,=[ob for ob in bpy.data.objects if ob.type=='ARMATURE']
objs={ob.name:ob for ob in bpy.context.scene.objects if ob.type=='MESH'}
required={'Hips','Spine','Chest','Neck','Head','Hair','HairTip'}
for s in 'RL':
    required|={x+s for x in ('Ear','Eye','Pupil','Hand','UpperArm','LowerArm','UpperLeg','LowerLeg','Foot')}
    assert 'Blink'+s in objs
assert required.issubset(set(rig.pose.bones.keys()))
report=dict(blender=bpy.app.version_string,bytes=(ROOT/'Ray.glb').stat().st_size,
    joints=rig.pose.bones.keys(),groups={},movement_mm={},zero_area={},unweighted={},invalid_weights={})
for key in ['_shared','A','B','C','D']:
    grp=[ob for n,ob in objs.items() if (n[:2] not in ['A_','B_','C_','D_'] if key=='_shared' else n.startswith(key+'_'))]
    assert len(grp)>3,key
    report['groups'][key]={'meshes':[ob.name for ob in grp],
        'vertices':sum(len(ob.data.vertices) for ob in grp),'triangles':sum(len(ob.data.loop_triangles) for ob in grp)}
def inspect_color(meshes):
    result={}
    for name in ('Face','Neck','LidsL','LidsR','IrisesL','IrisesR','Curl','Ears','FringeL','FringeR','Cascade','Flyaways','TempleSweep'):
        attrs=meshes[name].data.color_attributes
        assert attrs and len(attrs[0].data)>0,('missing COLOR_0',name)
        # A constant fallback white material must not be mistaken for an imported gradient.
        colors=attrs[0].data
        sample=[colors[k].color[:3] for k in range(0,len(colors),max(1,len(colors)//500))]
        contrast=max(sum(rgb) for rgb in sample)-min(sum(rgb) for rgb in sample)
        assert contrast>.035,('flat color',name,contrast)
        result[name]=len(colors)
    return result
report['vertex_colors']=inspect_color(objs)
for name,ob in objs.items():
    assert ob.find_armature()==rig,name
    zero=sum(1 for f in ob.data.polygons if f.area<1e-14)
    if zero:report['zero_area'][name]=zero
    unweighted=invalid=0
    for v in ob.data.vertices:
        assert all(math.isfinite(k) for k in v.co)
        if not v.groups:unweighted+=1
        elif abs(sum(g.weight for g in v.groups)-1)>.0006 or len(v.groups)>4:invalid+=1
    if unweighted: report['unweighted'][name]=unweighted
    if invalid: report['invalid_weights'][name]=invalid
def positions(name):
    bpy.context.view_layer.update()
    ob=objs[name].evaluated_get(bpy.context.evaluated_depsgraph_get())
    return [ob.matrix_world@v.co for v in ob.data.vertices]
for name,mesh in [('Head','Face'),('EarR','Ears'),('EarL','Ears'),('Hair','Cascade'),('HairTip','Cascade'),('EyeL','LidsL'),('EyeR','LidsR'),
        ('PupilL','IrisesL'),('PupilR','IrisesR'),('Chest','B_Jumper'),('LowerArmL','A_Arms'),('LowerLegR','D_Footwear')]:
    pb=rig.pose.bones[name]
    rest=positions(mesh)
    pb.rotation_mode='XYZ'
    if name.startswith('Pupil'):pb.location.x=.003
    elif name.startswith('Eye'):pb.scale.y=.07
    else:pb.rotation_euler.z=.12
    delta=max((a-b).length for a,b in zip(rest,positions(mesh)))*1000
    report['movement_mm'][name]=round(delta,4)
    assert delta>.2,(mesh,delta)
    pb.location.x=0
    pb.scale.y=1
    pb.rotation_euler.z=0
    bpy.context.view_layer.update()
report['total_triangles']=sum(g['triangles'] for g in report['groups'].values())
report['total_vertices']=sum(g['vertices'] for g in report['groups'].values())
report['passed']=not any(report[k] for k in ['zero_area','unweighted','invalid_weights'])
print({k:v for k,v in report.items() if k!='groups'})
assert report['passed']


report['variants']={}
for letter in 'ABCD':
    path=ROOT/'outfits'/(letter+'.glb')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path),disable_bone_shape=True)
    variant_rig,=[o for o in bpy.context.scene.objects if o.type=='ARMATURE']
    meshes={o.name:o for o in bpy.context.scene.objects if o.type=='MESH'}
    expected=set(report['groups'][letter]['meshes']+report['groups']['_shared']['meshes'])-{'BlinkL','BlinkR'}
    assert expected==set(meshes),(letter,expected.symmetric_difference(set(meshes)))
    assert inspect_color(meshes)==report['vertex_colors'],('gradient mismatch',letter)
    assert all(o.find_armature()==variant_rig for o in meshes.values())
    assert required.issubset(set(variant_rig.pose.bones.keys()))
    report['variants'][letter]=dict(bytes=path.stat().st_size,meshes=len(meshes),triangles=sum(len(o.data.loop_triangles) for o in meshes.values()))
(ROOT/'check.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
print('Standalone imports OK',report['variants'])

