"""Section-based anime face with painted cheek, socket and iris gradients."""

complexion=art('Face • porcelain','ffd6ce',.235,.08)
neck_tone=art('Neck • porcelain','ffd8cb',.138,.08)
eyewhite=art('Eyes • limbal shadow','fdf8ff',.2,.055)
lilac=art('Eyes • iris','968acc',.095,.05)
lid_color=art('Eyes • liner','431c2a',.09,.04)
mouth_color=art('Mouth • rose','a14754',.115,.065)
part('Face')
# Reference landmarks in front elevation, measured from sole height.
# The front and occiput share a continuous horizontal section throughout.
sections=[(1434,0,-57,2.2,4.5),(1439,0,-46,14,18),(1447,0,-31,28,37),
    (1459,0,-20,45,51.2),(1472,0,-10,57,66.8),(1490,0,-5,70.5,76.5),
    (1504,0,-2,76,81.5),(1517,0,-1.5,79,84),(1537,0,0,83,87),
    (1572,0,1,86,89),(1603,0,2,81,82),(1635,0,4,64,67),(1657,0,8,36,37),(1662,0,8,5,7)]
face=spline(sections,7)
def nose(x,z):
    a=7.85*exp(-((z-1491)/6.65)**2-(x/5.05)**2)
    a+=3*exp(-((z-1502)/13.4)**2-(x/6.8)**2)
    a+=1.4*exp(-((z-1466)/6.5)**2-(x/12)**2)
    return a
def front(x,z):
    from bisect import bisect_right
    j=max(0,min(len(face)-2,bisect_right(face,(z,1e3))-1))
    a,b=face[j:j+2]
    _,_,y,rx,ry=mix(a,b,clamp((z-a[0])/(b[0]-a[0])))
    d=y-ry*max(.000001,1-(abs(x)/rx)**2.54)**(1/2.54)
    # Only a suggestion of the eye socket. Keep the lower lid open to light.
    return d-nose(x,z)+1.4*exp(-((abs(x)-36)/25)**2-((z-1520)/14)**2)
def sculpt(p,t):
    x,y,z=p
    return (x,front(x,z),z) if sin(t)<-.001 else p
def face_paint(p):
    x,y,z=p
    x=abs(x)
    def soft(cx,cz,dx,dz):return exp(-((x-cx)/dx)**2-((z-cz)/dz)**2)
    if y>-15:return pigment('f5bbba')
    c=blend('ffe9e4','ffc6c5',clamp((x-42)/35)*.68)
    c=blend(c,'f39ba9',soft(45,1496,23,10)*.49)
    c=blend(c,'efa3a9',soft(1,1492,8,7)*.23)
    c=blend(c,'df8a93',soft(3,1466,10,3.6)*.27)
    c=blend(c,'ab5d74',soft(43,1526,28,9.2)*.45)
    c=blend(c,'a64e66',soft(20,1518,9,7)*.2)
    c=blend(c,'d27984',soft(43,1506,26,3.5)*.27)
    c=blend(c,'dc858b',clamp((z-1544)/32)*.66)
    c=blend(c,'df8b94',soft(0,1539,23,7.5)*.29)
    c=blend(c,'f09097',clamp((1447-z)/17)*.47)
    return c
loft(complexion,H,face,108,1,sculpt)
shade_from(0,face_paint)
part('Neck')
loft(neck_tone,spine,[(1342,0,0,80,52),(1371,0,1,49,45),(1391,0,2,34,36),
        (1429,0,1,31,34),(1453,0,0,32,35),(1475,0,0,35,36)],36,3)
def throat(p):
    x,y,z=p
    fade=clamp((z-1398+abs(x)*.57)/37)
    return blend('ffdfd8','cb7784',fade*fade*(3-2*fade)*.85)
shade_from(0,throat)
part('Mouth')
def surface_line(points,m,d,w,side=1,tint=None,aspect=.64,n=7,S=3):
    start=len(G.verts)
    tube(m,w,[(side*x,front(x,z)-d,z,r,r*aspect) for x,z,r in points],N=n,S=S)
    if tint:shade_from(start,lambda p:pigment(tint) if isinstance(tint,str) else tint(p))
surface_line([(-8.7,1465.41,.17),(-6.4,1465.4,.55),(-3.4,1465.17,.48),
    (0,1464.95,.32),(4.65,1465.16,.41),(7.3,1465.43,.59),(8.65,1465.57,.16)],mouth_color,.65,H,
    tint=lambda p:blend('a0384c','e78186',1-min(1,abs(p[0])/7.5)))
surface_line([(-3,1461.6,.17),(-.35,1461.9,.55),(3.8,1461.9,.12)],'Pearl',.69,H)
surface_line([(-.55,1489.8,.2),(.06,1487.9,.52),(.25,1486.7,.17)],'Rose',.32,H)
ball('Glint',H,(-.54,front(0,1492.6)-.09,1492.6),(1.12,.62,1.78),12,7)
for s,h in SIDES:
    part('Temple'+h)
    ball('Skin',H,(s*82,-3,1507),(13,11,22),14,12,-.28*s)
    ball('Rose',H,(s*88,-12,1507),(5,3,12),12,10,-.28*s)
    part('Brows'+h)
    # Long, quiet brows with a thin tail. Slight asymmetric lift.
    surface_line([(11,1542-.45*s,.19),(22,1545-.4*s,.87),(39,1547,1.04),
        (54,1545,.72),(66,1542,.16)],lid_color,1.15,H,s,tint='763449')
    eye='Eye'+h
    pupil='Pupil'+h
    part('Lids'+h)
    # Horizontal almond. The upper edge has a much flatter curvature than a sphere.
    def lids(x):
        u=clamp((x-15.2)/46.6)
        bell=max(0,sin(pi*u))
        return (1516+5.25*u-12.3*bell**.71,1516+5.25*u+8.45*bell**.69)
    def cornea(x,z,d=0):
        depth=2.8*clamp(1-((x-38)/24)**2-((z-1517)/15)**2)
        return (s*x,front(x,z)-2.15-depth-d,z)
    prev=None
    for i in range(35):
        x=15.22+i*46.56/34
        a,b=lids(x)
        ids=[]
        for j in range(13):
            z=a+(b-a)*j/12
            ink=blend('fffaff','8d7a92',clamp((z-b+9)/8)**1.42*.67)
            ink=blend(ink,'f1c9c8',clamp((abs(x-38)-14)/9)*.65)
            ids.append(painted_point(cornea(x,z),eye,ink))
        if prev:
            for j in range(12):
                q=(prev[j],ids[j],ids[j+1],prev[j+1])
                G.f(q if s>0 else q[::-1],eyewhite)
        prev=ids
    # Iris is curved, with a raised limbal ring. Local colors encode the shadow of the lid,
    # radial striations, a mauve caustic and the pupil. Additional curved glints stay parented.
    part('Irises'+h)
    center=36.8
    def iris_ink(t,r):
        y=sin(t)*r; x=cos(t)*r
        c=blend('473a5e','998db7',clamp((.73-y)/.92))
        c=blend(c,'e3dafa',clamp((-y-.04)*1.38)**1.18)
        gl=clamp((sin(21*t+.22*sin(13*t))*sin(6*t)*.13+.054))*clamp((.68-y)*1.1)
        c=blend(c,'fcf7ff',gl)
        c=blend(c,'776793',clamp((r-.78)/.23)*.65)
        c=blend(c,'322842',clamp((r-.91)/.08)*(.68+.31*y))
        pupil_r=sqrt((x/.255)**2+((y-.09)/.458)**2)
        c=blend(c,'4e415e',clamp((1.52-pupil_r)/.6)*.55)
        c=blend(c,'32273f',clamp((1.08-pupil_r)/.28)*.88)
        c=blend(c,'ab98c0',exp(-((x-.015)/.18)**2-((y+.165)/.16)**2)*.72)
        return c
    def iris_disk(cx,cz,rx,rz,offset,m,radii,N=18,paint=None):
        prev=None
        for radius in radii:
            ids=[]
            for i in range(N):
                a=TAU*i/N
                x=cx+radius*rx*cos(a)
                z=cz+radius*rz*sin(a)
                pos=cornea(x,z,offset+.43*(1-radius**2))
                ids.append(painted_point(pos,pupil,paint(a,radius)) if paint else G.v(pos,pupil))
            if prev:
                for i in range(N):
                    j=(i+1)%N
                    q=(prev[i],ids[i],ids[j],prev[j])
                    G.f(q if s>0 else q[::-1],m)
            else:G.f(ids if s>0 else ids[::-1],m)
            prev=ids
    iris_disk(center,1517.2,11.32,11.64,.95,lilac,
        [.013,.15,.21,.25,.3,.35,.4,.45,.5,.56,.63,.69,.74,.8,.86,.91,.968,1],56,iris_ink)
    for x,z,rx,rz,m in [
       (-5.3,1521.35,1.83,1.7,'Glint'),(-3.2,1523.1,.72,.5,'Glint'),
       (5.2,1512.3,.73,1.08,'Glint'),(-6.2,1512.8,.55,.74,'Glint'),
       (.1,1509.32,1.25,.43,'Glint')]:
        iris_disk(center+x*s,z,rx,rz,1.89,m,[.05,.62,1],11)
    part('Lids'+h)
    def stroke(points,depth,tint):
        surface_line(points,lid_color,depth,eye,s,tint,.45,8,4)
    stroke([(14.5,1515.3,.23),(19,1520.2,1.05),(27,1525,1.88),(37,1527.5,2.25),
            (49,1528.1,2.53),(58,1526.34,2.78),(62,1525.05,2.52),(69.1,1528.02,.16)],6.32,
           lambda p:blend('331b2b','774354',clamp((p[2]-1528)/3)))
    stroke([(55,1526.2,1.38),(62,1527.44,1.22),(66,1531.32,.17)],5.2,'3f2334')
    stroke([(47,1528,1.2),(52.7,1530,.75),(55.6,1532.08,.18)],5.2,'613146')
    stroke([(61.1,1525,2.51),(61.1,1520.35,2.12),(57.9,1514.6,1.19),(53.65,1510.7,.28)],4.2,'402337')
    stroke([(59.5,1518,1.2),(61.8,1516.33,.7),(64,1516.1,.14)],4.2,'442335')
    stroke([(21.7,1508.96,.16),(31,1506.28,.5),(41,1506.1,.46),(51.4,1509.1,.17)],3.5,'9c5364')
    stroke([(24,1507.4,.24),(22.6,1505.7,.52),(20.8,1505.2,.19)],2.75,'aa646f')
    stroke([(23,1529,.18),(34.2,1533.22,.57),(48,1533.5,.7),(55,1532.6,.14)],1.6,'bd757a')
    part('Blink'+h)
    surface_line([(15,1515.8,.2),(25,1513.35,1.12),(38,1512.6,1.83),(52,1514.25,2.47),
        (60,1517.2,2.04),(66.42,1522.4,.21)],lid_color,2.78,H,s,'422333')
    surface_line([(51,1514.7,1.22),(58,1516,.96),(66.2,1515.47,.16)],lid_color,3.14,H,s,'4d2538')

