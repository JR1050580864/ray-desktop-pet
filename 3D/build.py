"""Ray • reference-space procedural model. Coordinates in mm, front = -Y.
Run with Blender in background. See README.md for the export / render pass.
"""
import bpy, sys, math, os, json
from pathlib import Path
from math import pi, sin, cos, sqrt, exp, atan2
from mathutils import Vector, Quaternion
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
TAU=2*pi
def mm(p):return Vector(p)*.001
def clamp(a):return max(0.,min(1.,a))
def mix(a,b,t):return tuple(x+(y-x)*t for x,y in zip(a,b))
def spline(ps,N):
    points=[]
    for i in range(len(ps)-1):
        a,b,c,d=[ps[min(len(ps)-1,max(0,j))] for j in [i-1,i,i+1,i+2]]
        for h in range(N):
            t=h/N
            points.append(tuple(B+.5*t*(C-A+t*(2*A-5*B+4*C-D+t*(3*(B-C)+D-A))) for A,B,C,D in zip(a,b,c,d)))
    return points+[ps[-1]]
palette=dict(
    Skin='ffdbd1',Lips='ce7579',Rose='f2a299',Shade='e8a499',Lash='482337',
    White='fffafa',Ink='251927',Sclera='fff8ff',Iris='9587b1',IrTop='57456f',IrMid='786c9d',IrLow='cdbdda',Glint='ffeaf8',
    Wine='81344e',Berry='933756',Ruby='a5425e',Cherry='b85070',Light='cd6789',Root='702d50',Deep='622846',Violet='572948',Silk='ffaaba',
    Black='292535',Leather='413949',Coal='373240',Hose='625056',HoseB='524552',Gold='dfb578',Silver='c0b7ba',Steel='8d8592',
    Fire='ff3447',Sand='c9a681',Khaki='a4846b',Linen='e9d2ae',Ochre='c6833f',Cream='fff1dc',Ivory='fff7ef',
    Blue='a5b5d9',Pale='d4d9ee',Sailor='31355f',Navy='414573',Sky='accde4',Pearl='fffafa',Glass='993d65',Pink='ef4481',Lilac='b3a2e5',Flower='88abed')
def color(hex):
    rgb=[int(hex[i:i+2],16)/255 for i in [0,2,4]]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in rgb)+(1,)
materials={}
for name,h in palette.items():
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    col=color(h)
    m.diffuse_color=col
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=col
    metal=name in ['Steel','Gold','Silver']
    p.inputs['Metallic'].default_value=.58 if metal else 0
    p.inputs['Roughness'].default_value=.38 if metal else .52 if name=='Glass' else .75
    p.inputs['Specular IOR Level'].default_value=.095 if not metal else .46
    p.inputs['Emission Color'].default_value=col
    p.inputs['Emission Strength'].default_value=.52 if name in ['Glint','IrLow'] else .12 if name in ['Skin','Sclera','White'] else .065 if name in ('Glass','Pearl','Ivory','Cream','Flower') else .095
    materials[name]=m
    m.use_backface_culling=False

bones={}
def joint(name,head,tail,parent=None):
    bones[name]=(head,tail,parent)
joint('Hips',(0,0,955),(0,0,1100))
joint('Spine',(0,0,1100),(0,0,1220),'Hips')
joint('Chest',(0,0,1220),(0,0,1370),'Spine')
joint('Neck',(0,0,1370),(0,0,1460),'Chest')
joint('Head',(0,0,1460),(0,0,1630),'Neck')
joint('Hair',(0,75,1540),(0,160,1190),'Head')
joint('HairTip',(0,160,1190),(0,190,864),'Hair')
joint('EarR',(-44,0,1640),(-136,3,1822),'Head')
joint('EarL',(58,3,1642),(188,15,1598),'Head')
SIDES=[(-1,'R'),(1,'L')]
for s,h in SIDES:
    joint('Eye'+h,(s*36,-85,1517),(s*36,-85,1532),'Head')
    joint('Pupil'+h,(s*36,-89,1517),(s*36,-89,1527),'Eye'+h)
    joint('UpperArm'+h,(s*115,0,1340),(s*168,8,1085),'Chest')
    joint('LowerArm'+h,(s*168,8,1085),(s*236,-35,917),'UpperArm'+h)
    joint('Hand'+h,(s*236,-35,917),(s*260,-48,803),'LowerArm'+h)
    joint('UpperLeg'+h,(s*73,0,945),(s*54,-14,567),'Hips')
    joint('LowerLeg'+h,(s*54,-14,567),(s*65,0,108),'UpperLeg'+h)
    joint('Foot'+h,(s*65,0,108),(s*65,-138,53),'LowerLeg'+h)
rig=bpy.data.objects.new('Ray',bpy.data.armatures.new('Ray'))
sc.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for n,(a,b,p) in bones.items():
    e=rig.data.edit_bones.new(n)
    e.head,e.tail=mm(a),mm(b)
    if p:e.parent=rig.data.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
rig.data.display_type='STICK'
rig.select_set(False)
# Piecewise linear bone envelopes. Topmost control is listed first.
def weights(*keys):
    def fn(p):
        z=p[2]
        if z>=keys[0][0]:return {keys[0][1]:1.}
        for (hi,n),(lo,m) in zip(keys,keys[1:]):
            if z>=lo:
                if n==m:return {n:1.}
                a=(z-lo)/(hi-lo)
                return {n:a,m:1-a}
        return {keys[-1][1]:1.}
    return fn
spine=weights((1435,'Head'),(1405,'Neck'),(1365,'Chest'),(1275,'Chest'),(1165,'Spine'),(1040,'Hips'))
mane=weights((1530,'Head'),(1430,'Hair'),(1280,'Hair'),(1070,'HairTip'))
def arm(h):return weights((1390,'Chest'),(1310,'UpperArm'+h),(1145,'UpperArm'+h),(1035,'LowerArm'+h),(941,'LowerArm'+h),(887,'Hand'+h))
def leg(h):return weights((985,'Hips'),(868,'UpperLeg'+h),(630,'UpperLeg'+h),(508,'LowerLeg'+h),(154,'LowerLeg'+h),(95,'Foot'+h))

batches={}
class Batch:
    def __init__(self):
        self.tint={}; self.verts=[]; self.faces=[]; self.indices=[]; self.mats=[]; self.groups={}
    def v(self,p,w):
        i=len(self.verts)
        self.verts.append(tuple(x*.001 for x in p))
        for j,a in (w(p) if callable(w) else {w:1.}).items():
            a=round(a,4)
            if a:self.groups.setdefault((j,a),[]).append(i)
        return i
    def f(self,vs,m):
        if m not in self.mats:self.mats.append(m)
        self.indices.append(self.mats.index(m))
        self.faces.append(vs)
    def bake(self,n):
        mesh=bpy.data.meshes.new(n)
        mesh.from_pydata(self.verts,[],self.faces)
        if self.tint:
            layer=mesh.color_attributes.new('Color','FLOAT_COLOR','POINT')
            values=[v for i in range(len(self.verts)) for v in self.tint.get(i,(1.,1.,1.,1.))]
            layer.data.foreach_set('color',values)
            mesh.color_attributes.active_color=layer
        ob=bpy.data.objects.new(n,mesh)
        sc.collection.objects.link(ob)
        for m in self.mats:mesh.materials.append(materials[m])
        mesh.polygons.foreach_set("material_index",self.indices)
        mesh.polygons.foreach_set("use_smooth",[True]*len(self.faces))
        mesh.update()
        for (j,w),inds in self.groups.items():
            g=ob.vertex_groups.get(j) or ob.vertex_groups.new(name=j)
            g.add(inds,w,'REPLACE')
        mod=ob.modifiers.new('Ray • deformation','ARMATURE')
        mod.object=rig; ob.parent=rig
        return ob
def part(n):
    global G
    G=batches.setdefault(n,Batch())
def art(m,emission='000000',strength=.0,spec=.12):
    # Shared glTF vertex colors preserve illustrated gradients without external texture paths.
    mat=bpy.data.materials.new(m)
    mat.use_nodes=True
    tree=mat.node_tree
    attr=tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Color'
    attr.location=(-450,160)
    p=tree.nodes.get('Principled BSDF')
    tree.links.new(attr.outputs['Color'],p.inputs['Base Color'])
    p.inputs['Roughness'].default_value=.69
    p.inputs['Specular IOR Level'].default_value=spec
    p.inputs['Emission Color'].default_value=color(emission)
    p.inputs['Emission Strength'].default_value=strength
    materials[m]=mat
    mat.use_backface_culling=False
    return m
from functools import lru_cache
@lru_cache(maxsize=256)
def pigment(name):
    return color(palette.get(name,name))
def blend(a,b,k):
    return mix(pigment(a) if isinstance(a,str) else a,pigment(b) if isinstance(b,str) else b,clamp(k))
def shade_from(start,fn):
    for i in range(start,len(G.verts)):
        p=tuple(a*1000 for a in G.verts[i])
        G.tint[i]=fn(p)
def painted_point(p,w,c):
    i=G.v(p,w)
    G.tint[i]=pigment(c) if isinstance(c,str) else c
    return i
# General sweep. Rings oriented counterclockwise along path. Use tip fans to cap.
def shell(rows,m,w,caps=True,loop=False,flip=False):
    prev=None
    for i,row in enumerate(rows):
        ids=[G.v(p,w) for p in row]
        N=len(ids)
        if prev is not None:
            for j in range(N):
                a=(j+1)%N
                f=(prev[j],prev[a],ids[a],ids[j])
                G.f(f[::-1] if flip else f,m(i,j) if callable(m) else m)
        if caps and (i==0 or i==len(rows)-1):
            center=tuple(sum(x)/N for x in zip(*row))
            k=G.v(center,w)
            for j in range(N):
                f=(k,ids[j],ids[(j+1)%N])
                G.f(f[::-1] if (i==0)^flip else f,m(i,j) if callable(m) else m)
        prev=ids
def loft(m,w,keys,N=28,S=2,mod=None,caps=True):
    # keys z, centre x, centre y, horizontal radius, depth, optional wave amplitude
    keys=sorted(keys)
    rows=[]
    for z,x,y,a,b,*h in spline(keys,S):
        row=[]
        for i in range(N):
            t=TAU*i/N
            amp=(h[0] if h else 0)*sin(13*t+.3*cos(t))
            p=(x+(a+amp)*cos(t),y+(b+amp)*sin(t),z)
            row.append(mod(p,t) if mod else p)
        rows.append(row)
    shell(rows,m,w,caps)
def ball(m,w,c,r,N=14,S=9,tilt=0):
    x,y,z=c
    if isinstance(r,(int,float)):r=(r,r,r)
    a,b,d=r
    rows=[]
    for j in range(S):
        u=(j+.1)/(S-.8)*pi-pi/2
        row=[]
        for i in range(N):
            t=TAU*i/N
            X=a*cos(u)*cos(t); Z=d*sin(u)
            row.append((x+X*cos(tilt)-Z*sin(tilt),y+b*cos(u)*sin(t),z+Z*cos(tilt)+X*sin(tilt)))
        rows.append(row)
    shell(rows,m,w)
def tube(m,w,path,r=None,N=9,S=3,guide=(0,-1,0)):
    # xyz + radius or width/depth pair. For fixed radius supply xyz and r.
    path=[(*p,r,r) if r!=None else (*p,p[-1]) if len(p)==4 else p for p in path]
    data=spline(path,S)
    cs=[Vector(p[:3]) for p in data]
    ref=Vector(guide); rows=[]
    for i,c in enumerate(cs):
        t=(cs[min(i+1,len(cs)-1)]-cs[max(i-1,0)]).normalized()
        u=t.cross(ref)
        if u.length<.0001:u=t.orthogonal()
        u.normalize()
        v=t.cross(u)
        ref=-v
        a,b=max(.17,data[i][3]),max(.17,data[i][4])
        rows.append([tuple(c+a*cos(TAU*k/N)*u+b*sin(TAU*k/N)*v) for k in range(N)])
    shell(rows,m,w)
def band(m,w,x,y,z,a,b,r,dz=0):
    tube(m,w,[(x+a*cos(i*pi/16),y+b*sin(i*pi/16),z+dz*cos(i*pi/16)) for i in range(33)],r,8,1,(0,0,1))
def box(m,w,c,r,tilt=0):
    x,y,z=c; a,b,d=r
    rows=[]
    for v,s in [(-d,.94),(-d*.88,1),(d*.88,1),(d,.94)]:
        row=[]
        for i in range(20):
            t=TAU*i/20
            X=s*a*math.copysign(abs(cos(t))**.35,cos(t))
            Y=s*b*math.copysign(abs(sin(t))**.35,sin(t))
            row.append((x+X*cos(tilt)-v*sin(tilt),y+Y,z+v*cos(tilt)+X*sin(tilt)))
        rows.append(row)
    shell(rows,m,w)
def bow(m,w,c,size=1):
    x,y,z=c
    for s,h in SIDES:
        tube(m,w,[(x+s*size*a,y+size*b,z+size*d,k*size,l*size) for a,b,d,k,l in [(0,0,0,6,5),(18,0,8,12,7),(32,1,10,15,9),(35,0,7,11,8),(18,-3,5,5,3),(2,-5,0,4,5)]],N=8,S=2)
        tube(m,w,[(x+s*size*a,y+size*b,z+size*d,k*size,2*size) for a,b,d,k in [(2,0,-4,6),(10,2,-23,10),(25,-4,-47,9)]])
    ball(m,w,(x,y-7*size,z),(9*size,7*size,10*size))
H='Head'


for name in ('face.py','hair.py','mane.py','bathing.py','garments.py','studio.py'):
    file=ROOT/name
    exec(compile(file.read_text(encoding='utf-8-sig'),str(file),'exec'),globals())
