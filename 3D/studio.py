"""Proof lighting and export. Executed from build.py."""
objects={n:b.bake(n) for n,b in batches.items()}
names={'Core':'00 · 莱伊 / Shared','A':'A · 砂岩行装','B':'B · 夜班巡线','C':'C · 风铃假日','D':'D · 晴湾逐浪','Blink':'05 · 闭眼 / Closed lashes','Eyes':'04 · 睁眼 / Open eyes'}
groups={}
for key,n in names.items():
    group=bpy.data.collections.new(n)
    groups[key]=group
    sc.collection.children.link(group)
for name,obj in objects.items():
    key='Blink' if name.startswith('Blink') else 'Eyes' if name.startswith(('Lids','Irises')) else name[0] if name[:2] in ('A_','B_','C_','D_') else 'Core'
    groups[key].objects.link(obj)
    sc.collection.objects.unlink(obj)
def wear(letter,closed=False):
    for key,group in groups.items():
        hide=(key in 'ABCD' and key!=letter) or (key=='Blink' and not closed) or (key=='Eyes' and closed)
        bpy.context.view_layer.layer_collection.children[group.name].exclude=hide
    bpy.context.view_layer.update()
def export(path,visible):
    # Write atomically. An open preview can keep displaying the old GLB while Blender builds.
    temp=path.with_name('build_'+path.name)
    bpy.ops.export_scene.gltf(filepath=str(temp),export_format='GLB',export_animations=False,export_skins=True,export_yup=True,use_visible=visible)
    os.replace(temp,path)
if '--draft' not in args:
    export(ROOT/'Ray.glb',False)
    print('Exported',len(objects),'objects',len(rig.data.bones),'joints')
    (ROOT/'outfits').mkdir(exist_ok=True)
    for letter in 'ABCD':
        wear(letter)
        export(ROOT/'outfits'/(letter+'.glb'),True)
sc.world=bpy.data.worlds.new('Milk')
sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs['Color'].default_value=(1.,.905,.85,1.)
sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.52
def aim(obj,xyz):
    obj.rotation_euler=(Vector(xyz)-obj.location).to_track_quat('-Z','Y').to_euler()
def area(n,p,power,tint,size):
    l=bpy.data.lights.new(n,'AREA')
    l.energy=power
    l.color=tint
    l.shape='DISK'; l.size=size
    ob=bpy.data.objects.new(n,l); sc.collection.objects.link(ob); ob.location=p
    aim(ob,(0,0,1.1))
area('Peach | key',(-2.1,-2.6,3.5),126,(1,.93,.92),2.1)
area('Iris | fill',(2,-2.3,1.6),76,(.88,.92,1),2)
area('Snow | rim',(.8,1.5,3.3),199,(1,.94,1),1.55)
cam=bpy.data.objects.new('Portrait',bpy.data.cameras.new('Portrait'))
sc.collection.objects.link(cam); sc.camera=cam
cam.data.type='ORTHO'
sc.render.engine='CYCLES'
sc.cycles.samples=5
sc.cycles.max_bounces=2
sc.cycles.use_denoising=True
sc.view_settings.view_transform='Khronos PBR Neutral'
sc.view_settings.exposure=-.42
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
def point(angle,portrait):
    target=1.56 if portrait else .909
    cam.location=(3.2*sin(angle),-3.2*cos(angle),target+.04)
    aim(cam,(0,0,target))
    cam.data.ortho_scale=.55 if portrait else 1.962
def shot(name,angle=0,portrait=False,size=960):
    point(angle,portrait)
    sc.render.resolution_y=size
    sc.render.resolution_x=size if portrait else int(size*.48)
    sc.render.filepath=str(ROOT/(name+'.png'))
    bpy.ops.render.render(write_still=True)
wear('C')
point(.12,False)
sc.render.resolution_y=1600
sc.render.resolution_x=850
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        vp=a.spaces.active
        vp.overlay.show_overlays=False
        vp.region_3d.view_distance=2.24
        vp.region_3d.view_location=(0,0,.91)
        vp.region_3d.view_rotation=Quaternion((1,0,0),pi/2)
        vp.shading.type='SOLID';vp.shading.color_type='MATERIAL';vp.shading.light='STUDIO'
if '--draft' not in args:
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Ray.blend'))
if '--face' in args:
    shot('Portrait',0,True,760)
if '--review' in args:
    for key in 'ABCD':
        wear(key)
        shot(key,0,False,1100)
    wear('C')
    shot('Profile',1.45,False,1100)
    shot('Back',pi,False,1100)
    shot('ThreeQuarter',.67,True,800)
    wear('B',True)
    shot('Blink',0,True,760)
    wear('B')
    shot('BProfile',pi/2,False,1200)
    # The approved facial sheet has an accessory-free front elevation.
    # Hide only the glasses and side braid for this close-up, retaining the C outfit.
    wear('C')
    for name in ('C_Eyewear','C_FlowerBraid'):
        if name in objects:objects[name].hide_render=True
    point(0,True)
    cam.location.z=1.53
    aim(cam,(0,0,1.53))
    cam.data.ortho_scale=.335
    sc.render.resolution_y=sc.render.resolution_x=900
    sc.cycles.samples=12
    sc.render.filepath=str(ROOT/'FacialStudy.png')
    bpy.ops.render.render(write_still=True)

