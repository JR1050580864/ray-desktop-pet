"""Four outfits sharing a single skeleton. Build only the exposed body zones.
Dimensions use the same reference-space millimetres as build.py.
"""
# Directional shadow and edge colors stay legible on a small desktop model.
# Use solid glTF-compatible material tints, including for gathered fabric.
for label,hexcode in {
    'Canvas':'dfc4ab', 'CanvasShade':'9c7b68', 'Binding':'654d48',
    'Graphite':'45414d', 'Gunmetal':'655f6d', 'Webbing':'32303c',
    'Cotton':'e5d8d2', 'Milk':'f6f0e8', 'Cuff':'d2bbb5',
    'Periwinkle':'b5c0e1','Breeze':'95a1c6','Pleat':'8593ba','Chiffon':'e7e1f2',
    'Ocean':'262b4c', 'Indigo':'454e7a','Surf':'646b95',
    'Azalea':'fd79a6', 'Mulberry':'b52362','Wisteria':'b8a8dc',
    'VioletEdge':'8d82b8', 'Denim':'728aaf','Seafoam':'b9d7eb',
    'Dusk':'84405d','Dawn':'ce7294'
}.items():
    m=materials['Blue'].copy()
    m.name=label
    col=color(hexcode)
    m.diffuse_color=col
    bs=m.node_tree.nodes.get('Principled BSDF')
    for socket in ['Base Color','Emission Color']:bs.inputs[socket].default_value=col
    materials[label]=m

def inset(m,w,rows,s=1):
    """Open fabric strip from cuff to yoke. Rows are left to right seen from front."""
    prior=None
    for row in rows:
        ids=[G.v((s*x,y,z),w) for x,y,z in row]
        if prior is not None:
            for j in range(len(ids)-1):
                q=(prior[j],prior[j+1],ids[j+1],ids[j])
                G.f(q if s==1 else q[::-1],m)
        prior=ids

def piping(m,w,path,r=.95,n=5):
    tube(m,w,path,r,n,1)

def placket(m,w,path,width,depth,s=1,line=None,fold=1.2):
    """Trimmed cut edge with a turned-under seam, continuous along the garment."""
    path=spline(path,4)
    rows=[]
    for x,y,z in path:
        rows.append([(x+width*q,y+depth*q*q+fold*sin(q*pi*2),z) for q in [0,.12,.35,.62,.86,1]])
    inset(m,w,rows,s)
    if line:piping(line,w,sx([row[0] for row in rows],s),1.45)
    return rows

def welt(m,w,center,half_width,half_height,angle,r=1.2):
    """Topstitch follows the same tilt as the rounded accessory it is sewn onto."""
    x,y,z=center
    row=[]
    for i in range(33):
        a=TAU*i/32
        dx=math.copysign(abs(cos(a))**.45,cos(a))*half_width
        dz=math.copysign(abs(sin(a))**.45,sin(a))*half_height
        row.append((x+dx*cos(angle)-dz*sin(angle),y,z+dz*cos(angle)+dx*sin(angle)))
    piping(m,w,row,r)

def ringkeys(k):return [(z,0,y,a,b,*v) for z,y,a,b,*v in k]
def trunk(m,k,N=32,S=2,mod=None,w=spine,caps=True):
    loft(m,w,ringkeys(k),N,S,mod,caps)
def sx(path,s):return [(s*x,*k) for x,*k in path]
def ax(path,s):return [(z,s*x,*k) for z,x,*k in path]
def torso(p,t):
    x,y,z=p
    # Profile correction for the sternum and the small of the back
    if sin(t)<0:
        y-=14*exp(-((z-1254)/47)**2)*exp(-((abs(x)-65)/35)**2)
    if sin(t)>0:y-=11*exp(-((z-1120)/69)**2)*sin(t)
    return (x,y,z)
block=[(949,2,143,96),(990,4,145,96),(1040,5,134,90),(1100,4,111,78),
    (1143,3,96,71),(1177,2,91,69),(1202,-3,95,73),(1235,-13,108,94),
    (1264,-19,108,101),(1300,-14,103,90),(1335,-4,110,73),(1351,-2,126,65),
    (1365,0,117,55),(1375,0,80,45),(1381,0,46,41)]
legcurve=[(97,65,-4,24,28),(112,65,-3,24,27),(151,66,0,25,28),
    (232,69,4,33,39),(330,73,10,43,52),(399,73,12,46,54),(451,68,6,42,47),
    (514,58,-7,40,40),(553,54,-12,42,43),(578,55,-14,44,46),
    (650,58,-9,49,55),(748,67,-2,58,67),(845,74,2,69,80),
    (899,74,4,72,86),(931,74,3,72,85),(966,71,3,68,83)]
armcurve=[(890,242,-41,20,21),(917,236,-35,19,20),(939,229,-32,20,21),
    (984,212,-20,24,26),(1039,188,-2,30,31),(1078,174,8,29,28),
    (1107,167,11,26,26),(1150,160,8,29,29),(1216,150,0,31,33),
    (1276,141,-4,35,36),(1322,132,-3,36,38),(1346,126,-2,33,34),
    (1352,119,-1,25,28),(1357,111,0,9,12)]
def hand(letter,s,h):
    w='Hand'+h
    mat='Ochre' if letter=='A' else 'Skin'
    loft(mat,arm(h),ax([(845,257,-49,15,20),(854,255,-49,18,28),(869,251,-46,19,30),
        (893,244,-41,20,24),(915,236,-35,18,19),(926,233,-33,17,18)],s),16)
    for j,(y,d,length,width) in enumerate([(-69,-13,49,7),(-56,-4,58,7.3),(-43,5,54,6.8),(-30,13,41,6.1)]):
        x=255+j*1.6
        z=851+(j==3)*4
        tube(mat,w,sx([(x,y,z+14,width+1),(x+4,y+d*.28,z-6,width),(x+8,y+d*.76,z-length*.46,width*.88),
            (x+4,y+d*.95,z-length*.82,width*.78),(x-3,y+d,z-length,width*.62),(x-5,y+d,z-length-1,.85)],s),N=8,S=2)
    tube(mat,w,sx([(241,-52,892,13),(237,-68,877,11),(230,-78,854,8.5),(225,-80,841,6),(225,-79,838,1.2)],s))
    if letter=='A':
        band('Khaki',w,s*244,-42,894,20,23,3)
        box('Khaki',w,(s*253,-71,872),(10,3,9),s*.33)
def shoe(letter,s,h):
    w='Foot'+h
    x=65*s
    if letter in 'AB':
        # Recessed tread, broad cap, ankle, tongue, laces and eyelets.
        loft('Black',w,[(3,x,-55,46,112),(8,x,-55,50,115),(25,x,-56,51,116),(36,x,-57,50,114),(41,x,-54,47,109)],24)
        band('Steel' if letter=='B' else 'Khaki',w,x,-55,33,50,115,2)
        for j in range(19):
            t=j*TAU/19
            tube('Graphite',w,[(x+50*cos(t),-55+115*sin(t),5),(x+51*cos(t),-55+116*sin(t),24)],2.6,6,1)
        for j in [0,1]:
            tube('Graphite' if j else 'Coal',w,[(x+35*k,-161+12*k*k,65+5*j-7*k*k) for k in [-1,-.5,0,.5,1]],2.2,5)
        for j in range(9):
            yy=-144+j*23
            a=46*sqrt(max(.15,1-((yy+55)/110)**2))
            box('Black',w,(x,yy,9),(a,9,8))
        loft('Leather',w,[(35,x,-58,48,111),(54,x,-57,49,112),(69,x,-49,47,106),
            (83,x,-21,42,74),(108,x,-4,37,50),(132,x,0,37,42),
            (163 if letter=='A' else 202,x,2,39,40)],24)
        ball('Coal',w,(x,-130,54),(42,44,22))
        z=161 if letter=='A' else 199
        loft('Coal',w,[(z-21,x,1,39,42),(z-4,x,1,43,46),(z+6,x,1,42,45)])
        band('Steel',w,x,1,z+5,40,44,1.6)
        box('Black',w,(x,-46,z-24),(23,6,29))
        if letter=='A':
            box('Gold',w,(x,-54,137),(10,3,24))
            for j in range(3):
                zz=[70,88,104][j]
                yy=[-129,-95,-69][j]
                tube('Black',w,[(x-36,yy+32,zz-12),(x-19,yy+4,zz+5),(x,yy,zz+9),(x+19,yy+4,zz+5),(x+36,yy+32,zz-12)],6)
            ball('Steel',w,(x,-173,55),(17,5,10))
            ball('Silver',w,(x,-177,56),(12,3,7))
            tube('Milk',w,[(x-8,-180,55),(x-1,-181,60),(x+5,-180,59)],1.4,5)
            welt('Steel',w,(x,-57,137),10,23,0,1.8)
            box('Linen',w,(x,-59,143),(6,2,12))
            for k in [-1,1]:
                tube('Graphite',w,[(x+k*16,-49,159,6,4),(x+k*33,-59,131,9,5),(x+k*43,-67,89,6,4)],N=7)
                tube('Steel',w,[(x+k*22,-53,146),(x+k*33,-65,126),(x+k*40,-70,93)],1.5,5)
                ball('Steel',w,(x+k*38,-71,100),3.1,7,5)
        else:
            welt('Steel',w,(x,-53,191),11,8,0,1.8)
            for k in [-1,1]:
                tube('Gunmetal',w,[(x+k*28,-42,194),(x+k*29,-49,150),(x+k*30,-60,106),(x+k*26,-102,78)],2.2,5,2)
            for j in range(7):
                z=91+j*14; yy=-51-37*exp(-j*.88)
                for k in [-1,1]:
                    ball('Silver',w,(x+21*k,yy,z),3.65,8,6)
                    tube('Cotton',w,[(x+21*k,yy-3,z),(x,yy-4,z+6),(x-21*k,yy-2+22*exp(-j*.8),z+14)],1.55,6,2)
                    if j==6:
                        tube('Graphite',w,[(x,yy-5,z),(x+45*k,-56,z-12),(x+39*k,-70,z-46),(x,-68,z-2)],3.4,6,4)
                        tube('Cotton',w,[(x,yy-8,z),(x+45*k,-59,z-12),(x+39*k,-73,z-46),(x,-71,z-2)],1.25,5,4)
    else:
        # Sandals have exposed toes on an actual foot, sole welt, heel straps and buckle.
        loft('Sky',w,[(2,x,-53,46,109),(6,x,-53,50,114),(33,x,-54,51,116),(44,x,-53,49,113),(47,x,-53,45,109)])
        band('Blue',w,x,-53,9,49,113,2)
        band('Pale',w,x,-53,42,49,114,2.8)
        band('Denim',w,x,-53,39,50,115,1.65)
        for side in [-1,1]:
            tube('Seafoam',w,[(x+side*39,-139,43,6,5),(x+side*36,-89,70,7,6),(x+side*33,-30,99,6,5)],N=7)
        loft('Skin',w,[(43,x,-37,36,91),(50,x,-44,40,98),(66,x,-43,40,90),
            (80,x,-26,34,71),(100,x,-6,26,41),(121,x,-2,24,27)],22)
        for j in range(5):
            ball('Skin',w,(x+s*(j*15-30),-147+4*j,55),(10-j*.8,16-j,10-j*.6),10,6)
        for j,(yy,z) in enumerate([(-124,74),(-63,98)]):
            width=46-j*4
            tube('Sky',w,[(x+k*width,yy+5*k*k,z+9-38*k*k,7,13) for k in (-1,-.85,-.55,0,.55,.85,1)],N=10,S=3)
            if j==1:
                box('Cream',w,(x+s*35,yy-13,z-12),(9,3,12),s*-.3)
                box('Steel',w,(x+s*35,yy-16,z-12),(5,2,8),s*-.3)
                welt('Denim',w,(x+s*35,yy-19,z-12),9.5,12,s*-.3,1.4)
                ball('Pearl',w,(x+s*35,yy-19,z-12),2.1,7,5)
        if letter=='C':
            loft('Pearl',leg(h),[(105,x,-2,27,30),(159,x,0,30,33),(187,x,2,31,34),(224,x,3,32,35),(232,x,4,32,37)],32)
            for j in range(2):
                band('Blue' if j==0 else 'Pale',leg(h),x,3,170+61*j,31+j*5,34+j*8,4)
            loft('Milk',leg(h),[(180,x,3,34,38,.7),(211,x,4,36,42,1),(237,x,4,39,45,1.65)],52,1,
                 lambda p,t:(p[0],p[1],p[2]+3*cos(13*t)*clamp((p[2]-213)/22)))
            band('Seafoam',leg(h),x,3,177,34,38,5)
            band('Denim',leg(h),x,3,175,34,39,2)
        else:
            for k in [-1,1]:
                band('Sky',leg(h),x,0,133,27,30,5,22*k)
                ball('Pearl',w,(x+15*k,-128,86),(17,10,10),12,8,.23*k)
            ball('Sky',w,(x,-132,87),8)
            if s==1:
                band('Pink',leg(h),x,0,171,28,32,3.5)
                for j in range(8):
                    t=TAU*j/8
                    ball('Pink',leg(h),(x+29*cos(t),32*sin(t),171),5,7,5)
            else:bow('Sky',leg(h),(x-27,-20,160),.51)

def legs(letter):
    part(letter+'_Legs')
    for s,h in SIDES:
        w=leg(h)
        mat={'A':'Hose','B':'HoseB'}.get(letter,'Skin')
        loft(mat,w,ax(legcurve if letter!='C' else legcurve[3:],s),24)
        if letter in 'AB':
            tube('Leather',w,[(s*x,y-b-1,z) for z,x,y,a,b in legcurve[2:-1]],1.7 if letter=='A' else 1,6,2)
    part(letter+'_Footwear')
    for s,h in SIDES:shoe(letter,s,h)
def arms(letter):
    part(letter+'_Arms')
    for s,h in SIDES:
        cut={'A':1200,'B':2000,'C':940,'D':0}[letter]
        exposed=[k for k in armcurve if k[0]>=cut or k[0]<{'A':940,'B':940,'C':1140,'D':1400}[letter]]
        if letter=='A':exposed=[k for k in armcurve if k[0]>=1150]
        if len(exposed)>2:
            loft('Skin',arm(h),ax(exposed,s),18)
        hand(letter,s,h)
def shorts(letter):
    main='Black' if letter in 'AB' else 'Sailor'
    part(letter+'_Shorts')
    top=1050 if letter in 'AB' else 1013
    for s,h in SIDES:
        loft(main,leg(h),ax([(886,74,2,78,93),(895,74,4,79,94),(941,74,5,78,96),(976,73,5,73,96),(1007,69,6,69,88)],s),24)
        if letter in 'AB':
            band('Leather',leg(h),74*s,2,892,77,93,3)
    trunk(main,[(921,0,99,77),(943,3,143,99),(971,3,151,103),(1001,5,148,102),(top,4,139,98)])
    if letter=='D':
        # Two tiers of scalloped ruffles. Lower tier follows each leg, upper tier follows the hips.
        def tier(w,x,y,z,a,b,h,count,phase):
            n=count*9
            rows=[]
            for j in range(7):
                row=[]
                u=j/6
                for i in range(n):
                    t=i*TAU/n
                    v=t*count+phase-.25*u
                    swing=(1-u)**1.6
                    d=10*sin(v)*swing
                    row.append((x+(a+d-18*u)*cos(t),y+(b+d-15*u)*sin(t),
                                z+h*u+swing*(12*cos(v+.8)+5*cos(t*3+.4))))
                rows.append(row)
            shell(rows,lambda i,j:('Ocean' if sin(j*TAU/9+phase)<-.55 else 'Navy' if sin(j*TAU/9+phase)>.42 else 'Sailor'),w,False)
            piping('Ocean',w,rows[0]+rows[0][:1],2.5)
            piping('Surf',w,rows[1]+rows[1][:1],1.4)
        for s,h in SIDES:tier(leg(h),s*74,2,882,87,110,74,7,.6*s)
        tier('Hips',0,4,935,168,120,63,12,.1)
        band('Ocean','Hips',0,4,1008,149,105,7)
        band('Mulberry','Hips',0,4,997,152,109,7)
        band('Pink','Hips',0,4,999,151,107,5)
        # Two interwoven cords visible above the frill.
        for side in [-1,1]:
            piping('Azalea','Hips',[(154*cos(i*TAU/240),4+113*sin(i*TAU/240),999+side*3*sin(i*TAU/8)) for i in range(241)],1.38)
        x=-106
        for j in range(3):
            a=[.17,pi-.17,-1.57][j]
            tube('Pink','Hips',[(x+cos(a)*27*(1-cos(t))+sin(a)*14*sin(t),-119-7*sin(t),998+sin(a)*27*(1-cos(t))-cos(a)*14*sin(t)) for t in [TAU*k/18 for k in range(19)]],5.3,8,2)
        ball('Pink','Hips',(x,-127,997),11)
        for k in [-1,1]:
            z=823+58*k
            tube('Pink','Hips',[(x,-121,996),(x+k*11,-128,911),(x+k*19,-123,z)],4.6,8)
            piping('Azalea','Hips',[(x-1,-126,993),(x+k*11-1,-133,911),(x+k*19-1,-128,z)],1.3)
            ball('Pink','Hips',(x+k*19,-123,z),(7,7,12))


def blossom(w,x,y,z,size,petals='Flower'):
    # Curved single-piece petals with lower rim, veins, and a bead at each center.
    for i in range(5):
        a=TAU*i/5+.18
        def at(u,v,d):
            return x+size*(u*cos(a)-v*sin(a)),y+size*d,z+size*(u*sin(a)+v*cos(a))
        ball('Denim' if petals=='Flower' else 'Breeze',w,at(.63,0,.05),(size*.55,size*.13,size*.37),10,6,a)
        ball(petals,w,at(.63,0,-.03),(size*.5,size*.17,size*.32),10,6,a)
        tube('Seafoam' if petals=='Flower' else 'Milk',w,[(*at(.22,0,-.11),.4),(*at(.5,.04,-.20),1.1),(*at(.94,0,-.14),.32)],N=5,S=2)
    ball('Dusk',w,(x,y-size*.22,z),size*.25,10,6)
    ball('Cotton',w,(x,y-size*.32,z),size*.19,10,6)
def holiday_hair(letter):
    part(letter+'_Eyewear')
    for s,h in SIDES:
        ball('Glass',H,(s*42,-122,1611),(35,10,25),24,12,.09*s)
        # Pink polarized lens, tiny glint and brushed bridge.
        tube('Dawn',H,sx([(18,-129,1613,1),(29,-133,1624,4),(41,-134,1631,1)],s),N=7)
        tube('Dusk',H,sx([(23,-129,1598,.6),(39,-132,1595,3),(66,-129,1604,1)],s),N=6)
        ball('White',H,(s*59,-134,1621),2.4,8,6)
        ball('Gold',H,(s*78,-124,1618),4,8,6)
        tube('Cuff',H,[(s*(42+36*cos(t)), -128+6*cos(t),1610+26*sin(t)+3*cos(t)) for t in [TAU*i/32 for i in range(33)]],3.6,7,1)
        tube('Milk',H,[(s*(42+36*cos(t)), -130+6*cos(t),1611+26*sin(t)+3*cos(t)) for t in [TAU*i/32 for i in range(33)]],2.65,7,1)
        tube('Pearl',H,sx([(76,-119,1617),(88,-88,1602),(98,-42,1563),(91,1,1538)],s),3.2)
        tube('Silk',H,sx([(52,-130,1628,1),(61,-131,1619,2),(63,-131,1613,.5)],s),N=6)
    tube('Pearl',H,[(-8,-130,1620),(0,-129,1623),(8,-130,1620)],3)
    part(letter+'_FlowerBraid')
    blossom(H,-83,-100,1551,17)
    # French braid swept over the character's right shoulder.
    path=[(-94,-25,1498,18),(-90,-51,1447,22),(-110,-91,1390,25),(-126,-118,1331,23),
          (-128,-130,1277,20),(-136,-121,1211,16),(-131,-108,1162,13)]
    centers=spline(path,4)
    for i,m in enumerate(['Wine','Berry','Ruby']):
        tube(m,spine,[(x+cos(j*.95+i*TAU/3)*r*.54,y+sin(j*.95+i*TAU/3)*r*.48,z,r*.69) for j,(x,y,z,r) in enumerate(centers)],N=8,S=2)
    for i,m in enumerate(['Root','Light','Cherry','Ruby']):
        # Narrow strands wrap back into the braid. Keep them on the hair's actual radius.
        a=i*TAU/4
        tube(m,spine,[(x+cos(j*.95+a)*r*.76,y-r*(.76+.31*sin(j*.95+a)),z,
            .65+sin(pi*j/(len(centers)-1))*(1.2 if i else 2.1)) for j,(x,y,z,r) in enumerate(centers)],N=6,S=2)
    tube('Root',spine,[(-94,-63,1411,.35),(-136,-105,1367,1.3),(-151,-136,1307,1.4),
               (-158,-136,1224,1.6),(-144,-110,1126,.4)],N=6,S=5)
    for i,(x,y,z,r) in enumerate(path):
        if i in [1,3,5]:
            blossom(spine,x-7,y-r*1.45,z,r*.89,'Flower' if i!=3 else 'Pale')
    for i,m in enumerate(['Ruby','Wine','Berry']):
        lock(m,spine,[(-131+i*4,-113,1179,10,10),(-146+7*i,-113,1121,13,10),
                      (-147+11*i,-101,1070,9,7),(-164+i*22,-104,1034+9*i,.5,.5)])
def summer_jewelry(letter):
    part(letter+'_Jewellery')
    for s,h in SIDES:
        tube('Silver',spine,sx([(0,-99,1334),(26,-87,1350),(48,-65,1368),(41,-12,1389),(27,10,1394)],s),1.68,7)
        ball('Pearl',spine,(s*11,-96,1342),6)
        for i in range(11):
            t=i*TAU/11
            if s>0:
                ball('Lilac','LowerArmL',(232+23*cos(t),-32+24*sin(t),932+3*sin(2*t)),(11,11,14),10,7,t)
            else:
                ball('Silver','LowerArmR',(-232+22*cos(t),-32+23*sin(t),932),3.1,7,5)
        if s<0:band('Silver','LowerArmR',-232,-32,932,22,23,1.55)
    for j in range(3):ball('Gold',spine,(0,-101-j*4,1334-j*6),3)
    for s,h in SIDES:
        tube('Pearl',spine,sx([(0,-99,1340),(24,-88,1353),(48,-65,1369)],s),1.2,6,2)
    welt('Steel',spine,(0,-119,1313),7.3,10,0,1.15)
    ball('Pearl',spine,(-2,-122,1316),2.7,8,6)
    ball('Pale',spine,(0,-116,1313),(6,5,9))
    ball('Gold',spine,(0,-119,1301),2.6,7,5)
def flounce(m,w,keys,s,edge,detail=9,cut=15):
    # Low amplitude at the upper elastic, increasing fullness towards the open edge.
    N=60
    def mod(p,t):
        x,y,z=p
        return (x,y,z+cut*cos(detail*t*.5)*clamp((keys[-1][0]-z)/(keys[-1][0]-keys[0][0])))
    loft(m,w,ax(keys,s),N,2,mod)
    z,x,y,a,b,amp=keys[0]
    path=[]
    for j in range(N+1):
        t=j*TAU/N
        u=amp*sin(13*t+.3*cos(t))
        path.append(mod((s*x+(a+u)*cos(t),y+(b+u)*sin(t),z),t))
    tube(edge,w,path,2.05,5,2,(0,0,1))
def seaside():
    halter()
    part('D_Waistchain')
    chain=[]
    for i in range(49):
        a=TAU*i/48
        p=(141*cos(a),5+94*sin(a),1043+13*sin(a))
        chain.append(p)
        if i%3==0:ball('Pink' if i%12==0 else 'Silver',spine,p,3.2,7,5)
    tube('Steel',spine,chain,1.5,6,1,(0,0,1))
    for j in range(15):
        a=-pi*(.86-.72*j/14)
        ball('Azalea' if j%5==2 else 'Pearl',spine,(143*cos(a),2+96*sin(a),1043+13*sin(a)),2.45,7,5)
    tube('Silver',spine,[(81,-79,1034),(83,-87,1029),(82,-90,1019)],1.2,5)
    ball('Gold',spine,(82,-91,1016),3.8,8,6)
    part('D_Cover')
    # Gathered resort wrap. Rear panel connects the two off-shoulder sleeves.
    for s,h in SIDES:
        w=arm(h)
        flounce('Ivory',w,[(1072,186,-1,77,68,8),(1100,179,3,69,61,6),(1150,163,6,43,47,2),
            (1181,161,4,51,53,5),(1218,158,-4,63,58,7),(1235,154,-1,60,57,5)],s,'Lilac',8,14)
        band('VioletEdge',w,s*163,6,1150,47,48,7)
        band('Lilac',w,s*163,5,1150,48,49,4)
        for j in range(4):
            X=120+27*j
            tube('Chiffon',w,sx([(X,-37,1231,.9),(X+3,-61+4*abs(j-1),1219,3.6),
                                  (142+15*j,-50,1182,2.6),(154+11*j,-41,1155,.5)],s),N=5)
        tube('Lilac',w,sx([(102,-27,1233),(132,-52,1237),(170,-62,1235),(209,-43,1237)],s),2.1,6)
        tube('Wisteria',w,sx([(185,-52,1150,7,3),(207,-58,1108,9,4),(217,-61,1087,5,2)],s),N=8)
        bow('Lilac',w,(s*182,-56,1150),1.02)
        flounce('Ivory',w,[(993,205,-1,67,71,8),(1040,185,5,67,66,8),(1089,175,6,53,54,4),
                (1126,172,3,50,57,3)],s,'Lilac',8,13)
        # Long, gathered ruffle down the open sides. Edge runs in and out of the elbow silhouette.
        scarf=[]
        for i in range(48):
            u=i/47
            row=[]
            for j in range(8):
                f=j/7
                a=TAU*(3.4*u+.29*f)
                x=121+f*(101-13*u)+31*sin(a)*f**1.4+44*sin(pi*u)
                y=87-(54+42*u)*f+18*cos(a)*f
                z=773+u*430+9*f+12*cos(a+.25)*f
                row.append((x,y,z))
            scarf.append(row)
        inset('Chiffon',spine,scarf,s)
        piping('VioletEdge',spine,sx([row[-1] for row in scarf],s),2.4)
        piping('Pearl',spine,sx([row[-2] for row in scarf],s),3.1)
        piping('Lilac',spine,sx(scarf[0],s),1.9)
    loft('Ivory',spine,[(793,0,103,161,28,7),(864,0,114,204,35,8),(1009,0,113,205,26,6),
                        (1140,0,104,167,23,3),(1214,0,99,150,23,2)],64,2)
def holiday():
    part('C_Dress')
    trunk('Blue',[(1089,4,113,82),(1152,4,102,75),(1197,-3,100,81),(1235,-11,110,100),
                (1265,-15,111,106),(1300,-12,109,93),(1340,-5,120,73),(1355,1,131,61),(1370,1,86,48),(1377,0,56,43)],36,2,torso)
    # Continuous sailor inset seated above the shell
    trunk('Ivory',[(1264,-122,5,5),(1276,-118,21,11),(1301,-104,39,16),(1335,-78,59,15),(1364,-52,61,13),(1374,-34,48,14),(1377,-29,34,12)])
    band('Pale',spine,0,0,1375,55,45,4)
    band('Pale',spine,0,3,1106,113,80,10)
    for s,h in SIDES:
        tube('Sailor',spine,sx([(0,-140,1243,10,6),(40,-139,1280,18,8),(82,-84,1335,28,7),
              (104,-33,1365,23,7),(94,27,1364,21,8),(79,62,1333,25,7)],s),N=10)
        for j in range(2):
            tube('Pale',spine,sx([(0,-151,1248+j*4),(44-j*6,-148,1284+5*j),
                (83-j*6,-95,1335+j*5),(106-j*8,-42,1373+2*j),(86,45,1363)],s),2,6,3)
        for j in range(3):
            ball('Cream',spine,(s*20,-81-j*11,1141+j*33),5.4,8,6)
    # Pointed silk ends, center ridge and an offset highlight instead of a stiff tube bow.
    for s,h in SIDES:
        tube('Sailor',spine,sx([(3,-152,1240,9,5),(25,-154,1259,15,5),(49,-151,1265,12,6),
                             (42,-151,1250,14,5),(14,-156,1244,8,4)],s),N=9)
        tube('Navy',spine,sx([(5,-159,1240,5,3),(19,-164,1214,17,5),(29,-159,1178,20,5),(37,-139,1148,1,1)],s),N=10)
        tube('Ocean',spine,sx([(7,-163,1238,1),(20,-169,1215,4),(28,-164,1186,3),(36,-143,1154,.5)],s),N=6)
        tube('Surf',spine,sx([(14,-158,1249,1),(24,-160,1259,2.3),(40,-155,1265,.5)],s),N=6)
    ball('Sailor',spine,(0,-163,1242),(15,10,16))
    tube('Indigo',spine,[(-10,-171,1253,1),(-8,-174,1243,2),(-9,-170,1233,.5)],N=6)
    part('C_Pleats')
    # Knife pleats become narrower around the fitted waist. Vary depth and angle
    # around the skirt to break up an otherwise perfectly radial silhouette.
    def folds(p,t):
        x,y,z=p
        return x,y,z+(12*sin(5*t)-23*sin(t))*clamp((1080-z)/350)
    def pleat_ring(z,a,b,amp):
        pts=[]
        for i in range(144):
            t=i*TAU/144
            v=12*t+.65*cos(3*t)+.38*(z-680)/420
            q=amp*(.87*sin(v)+.32*sin(2*v+.5)+.16*cos(3*v))
            pts.append(folds(((a+q)*cos(t),4+(b+q)*sin(t),z),t))
        return pts
    def pleat_mat(i,j):
        t=(j+.5)*TAU/144
        k=sin(12*t+.65*cos(3*t)+.12)
        return 'Pleat' if k<-.79 else 'Breeze' if k<-.46 else 'Periwinkle' if k>.56 else 'Blue'
    trunk('Milk',[(660,4,221,159,11),(679,4,212,151,11),(746,3,190,134,9),(899,3,153,105,5)],104,3,folds)
    skirt=[(686,232,168,14),(706,226,164,14),(750,210,154,13),(828,187,137,12),
           (923,164,115,9),(1009,147,104,7),(1087,116,85,2),(1108,112,82,1)]
    rows=[pleat_ring(*q) for q in spline(skirt,3)]
    shell(rows,pleat_mat,spine,False)
    for j,(z,a,b,amp,wide) in enumerate([(687,232,168,14,4),(701,228,166,14,1.6),(708,226,164,14,2.8)]):
        row=pleat_ring(z,a,b,amp)
        piping('Pale' if j==1 else 'Sailor','Hips',row+row[:1],wide,7)
    # Broad side piping and tiny buttons follow the waist panel.
    for s,h in SIDES:
        path=[(38,-80,1107),(41,-77,1142),(44,-83,1176),(49,-101,1213)]
        piping('Pleat',spine,sx(path,s),2.1)
        piping('Pale',spine,sx([(x+4,y+1,z) for x,y,z in path],s),1.7)
        for j,(x,y,z) in enumerate(path):
            ball('Steel',spine,(s*(x-7),y-2,z+6),4.3,8,6)
            ball('Milk',spine,(s*(x-7),y-5,z+6),3.4,8,6)
    part('C_Blouse')
    for s,h in SIDES:
        w=arm(h)
        flounce('Ivory',w,[(1040,185,0,53,56,4),(1051,180,0,54,58,4),(1088,173,9,37,41,1),
            (1121,166,7,57,54,5),(1153,157,4,46,43,5),(1209,149,0,45,43,4),
            (1289,138,0,47,49,3),(1347,122,2,45,49,2),(1364,116,1,35,41,1),(1370,110,1,20,26,1)],s,'Pale',6,5)
        band('Pale',w,s*173,7,1089,39,44,4)
        band('Cotton',w,s*173,7,1096,43,46,3)
        tube('Chiffon',w,sx([(145,-42,1326,.7),(131,-48,1282,3),(139,-42,1214,3),
                             (159,-36,1148,2),(164,-46,1113,3),(175,-41,1092,.8)],s),N=6)
        for j in range(3):
            tube('Chiffon',w,sx([(134+j*6,-43,1168-j*15,.4),(160+6*j,-51,1140-j*14,2.7),
                                (197+6*j,-44,1130-j*20,.45)],s),N=6)
        # Visible facing along the open hem and subtle rolled cuffs.
        placket('Milk',spine,[(146,-73,829),(127,-77,940),(103,-67,1074),
                              (91,-70,1167),(97,-79,1278),(105,-49,1346)],31,9,s,'Cotton')
        tube('Ivory',spine,sx([(114,-26,1351,22,13),(108,-73,1282,24,14),(102,-62,1180,20,11),(117,-45,1085,23,12),
          (150,-51,971,32,15),(194,-54,818,45,16)],s),N=13)
        tube('Pale',spine,sx([(89,-61,1345),(89,-80,1280),(86,-69,1181),(97,-55,1089),(122,-61,973),(151,-57,819)],s),2)
    part('C_Camera')
    tube('Cream',spine,[(103,-43,1374,7,4),(85,-105,1335,7,4),(72,-142,1292,7,4),(60,-165,1245,7,4),(46,-154,1215,7,4),(32,-102,1163,7,4),(7,-98,1105,7,4),(-48,-109,1007,7,4),(-94,-121,953,7,4)],N=9)
    box('Sand','Hips',(-97,-114,968),(58,20,47),-.19)
    box('Cream','Hips',(-97,-124,969),(55,18,42),-.19)
    # Piped bag with quilt stitching, top controls and a double-ringed lens.
    welt('Khaki','Hips',(-97,-142,969),51,39,-.19,2.05)
    welt('Linen','Hips',(-97,-143,969),46,34,-.19,1.05)
    box('Silver','Hips',(-68,-148,987),(9,5,5),-.19)
    box('Khaki','Hips',(-133,-130,1018),(12,7,6),-.19)
    box('Steel','Hips',(-133,-131,1024),(8,5,3),-.19)
    box('Khaki','Hips',(-58,-141,969),(8,5,16),-.19)
    box('Milk','Hips',(-59,-147,970),(5,1,14),-.19)
    for dx in [-53,53]:
        ball('Gold','Hips',(-97+dx,-121,983-.19*dx),7,8,6)
    for j in range(10):
        t=j*TAU/10
        ball('Steel','Hips',(-108+23*cos(t),-157,968+23*sin(t)),1.55,6,5)
    for j,(r,m) in enumerate([(30,'Gold'),(27,'Linen'),(21,'Steel'),(15,'Black'),(9,'Iris')]):
        ball(m,'Hips',(-108,-144-6*j,968),(r,7,r))
    ball('White','Hips',(-111,-175,974),3)
    for s,h in SIDES:
        # Key leash hangs loose in front of the skirt and terminates in a metal ferrule.
        xx=-123+s*20
        zz=698+73*s
        path=[(-123,-139,926),(-125+s*14,-154,852),(xx,-181,775), (xx+5*s,-193,zz)]
        if s>0:path.pop(2)
        tube('Mulberry','Hips',path,4.2,7,4)
        tube('Azalea','Hips',[(x-1,y-3,z) for x,y,z in path],1.7,6,4)
        ball('Gold','Hips',(xx+5*s,-193,zz),5,8,6)
        ball('Pink','Hips',(xx+5*s,-193,zz-9),(5,5,9),8,6)
    bow('Pink','Hips',(-127,-138,911),.75)
def construct(letter):
    arms(letter)
    legs(letter)
    if letter in 'AD':shorts(letter)
    if letter in 'CD':
        holiday_hair(letter); summer_jewelry(letter)
        if letter=='C':holiday()
        else:seaside()
    else:workwear(letter)

for letter in 'CD':construct(letter)

def visor(letter):
    part(letter+'_Headlamp')
    mat='Khaki' if letter=='A' else 'Black'
    # Adjustable visor band sits clear of the rolled forelock.
    tube('Black',H,[(-101,-27,1596,13,5),(-77,-95,1613,15,11),(-42,-119,1628,19,10),
                 (0,-125,1632,19,11),(42,-119,1628,19,10),(77,-95,1613,15,11),(101,-27,1596,13,5)],N=10)
    tube(mat,H,[(-80,-90,1574,3,5),(-61,-126,1588,6,17),(-36,-147,1595,7,24),(0,-153,1599,8,26),
                 (36,-147,1595,7,24),(61,-126,1588,6,17),(80,-90,1574,3,5)],N=10)
    tube('Linen' if letter=='A' else 'Leather',H,[(-77,-100,1578),(-61,-144,1588),(-36,-171,1594),(0,-179,1598),
                (36,-171,1594),(61,-144,1588),(77,-100,1578)],2.5)
    for j,(r,m) in enumerate([(24,'Black'),(20,'Steel'),(17,'Leather'),(14,'Linen'),(10,'Cream')]):
        ball(m,H,(0,-136-4*j,1634),(r,8,r),18,10)
    ball('Pearl',H,(-4,-162,1638),4)
    box('Leather',H,(37,-127,1626),(15,8,10),-.13)
    box('Fire',H,(37,-138,1626),(10,3,5),-.13)
    for j in range(2):ball('Steel',H,(-34-15*j,-135+5*j,1623-j*3),5)
    for j in range(12):
        t=TAU*j/12
        ball('Silver',H,(18.6*cos(t),-146,1634+18.6*sin(t)),1.8,7,5)
    for s,h in SIDES:
        tube('Gunmetal',H,sx([(20,-133,1643),(56,-118,1635),(76,-100,1624),(94,-69,1609)],s),1.6,6)
        tube('Linen' if letter=='A' else 'Gunmetal',H,sx([(1,-178,1604),(39,-170,1600),(65,-140,1592)],s),1.6,5)
        box('Black',H,(s*60,-119,1621),(6,5,14),-.22*s)
        box('Gunmetal',H,(s*60,-125,1621),(3,2,9),-.22*s)
    tube('Cotton',H,[(-7,-158,1626),(4,-160,1643)],1.4,6)
    ball('White',H,(5,-158,1641),3,7,5)
def whistle(letter):
    part(letter+'_Whistle')
    for s,h in SIDES:
        tube('Leather',spine,sx([(51,-71,1357),(35,-123,1316),(8,-141,1277)],s),2.3)
        tube('Fire',spine,sx([(5,-143,1262,5),(9,-143,1273,4),(11,-143,1277,2)],s))
        ball('Gold',spine,(s*5,-149,1264),2,8,5)
    box('Fire',spine,(0,-143,1250),(9,5,17))
    box('Black',spine,(0,-149,1252),(5,2,3))
def package(m,w,x,y,z,width=40,length=70,angle=0):
    edge='Steel' if m=='Leather' else 'Khaki'
    box(m,w,(x,y,z),(width,20,length),angle)
    box(edge,w,(x,y-18,z+length*.61),(width+1,7,length*.29),angle)
    box(m,w,(x,y-21,z+length*.67),(width,6,length*.26),angle)
    box(edge,w,(x,y-21,z-length*.25),(width*.20,3,length*.49),angle)
    ball('Silver',w,(x,y-29,z+length*.47),5)
    box('Black',w,(x,y-26,z-length*.21),(width*.21,3,9),angle)
    welt('Gunmetal' if m=='Leather' else 'Binding',w,(x,y-20,z),width*.93,length*.94,angle,1.8)
    welt('Steel' if m=='Leather' else 'Linen',w,(x-length*.64*sin(angle),y-28,z+length*.64*cos(angle)),width*.87,length*.19,angle,1.05)
    welt('Steel',w,(x,y-30,z-length*.21),width*.24,10,angle,1.7)
    for side in [-1,1]:
        ball('Gold' if m=='Sand' else 'Steel',w,(x+width*.7*side,y-22,z-length*.77),2.7,7,5)
def pulls(w,x,y,z):
    box('Steel',w,(x,y,z),(5,5,11))
    tube('Fire',w,[(x,y-7,z-3),(x-1,y-10,z-20),(x-4,y-11,z-48)],5,8)
    ball('Leather',w,(x-4,y-15,z-40),2.2,7,5)
    welt('Silver',w,(x,y-6,z),5,9,0,1.6)
    tube('Azalea',w,[(x+2,y-11,z-10),(x,y-15,z-23),(x-2,y-16,z-44)],1.3,5)
def field():
    part('A_Inner')
    # Short tee with the narrow strip of midriff shown on the approved A sheet.
    trunk('Skin',[(1001,2,128,93),(1032,4,130,91),(1064,3,123,89),(1094,5,115,81)],36,2)
    trunk('Black',[(1064,2,126,90),(1072,3,124,90),(1082,3,119,86)]+block[3:],36,2,torso)
    band('Graphite',spine,0,2,1067,125,91,3)
    box('Cotton',spine,(72,-76,1079),(6,2,8))
    ball('Leather',spine,(72,-79,1079),2.8,6,5)
    for s,h in SIDES:
        loft('Coal',arm(h),ax([(1247,147,-3,39,42),(1258,144,-3,40,42),(1324,130,-2,42,44),
                                 (1354,120,0,35,39),(1362,112,0,21,25)],s),18)
        band('Leather',arm(h),s*147,-3,1251,38,43,3)
    part('A_Vest')
    trunk('Sand',[(1160,-2,99,79),(1183,-4,97,79),(1212,-11,105,90),(1240,-14,115,103),
           (1269,-19,113,105),(1304,-14,108,95),(1334,-6,114,81),(1350,0,119,68)],36,2,torso)
    band('Khaki',spine,0,-2,1167,99,80,5)
    for s,h in SIDES:
        tube('Coal',spine,sx([(95,-28,1356,14,7),(65,-114,1301,14,6),(58,-140,1258,13,5),
                       (69,-94,1201,10,5),(83,-58,1164,8,4)],s))
        tube('Linen',spine,sx([(111,-23,1355),(87,-96,1300),(75,-128,1258),(79,-85,1194),(89,-54,1168)],s),3)
        box('Gold',spine,(s*61,-140,1276),(13,3,8),s*.13)
        for j in range(3):ball('Silver',spine,(s*54,-146,1260-j*8),2,7,5)
    tube('Black',spine,[(56,-141,1251,9,5),(47,-115,1213,11,5),(28,-86,1166,10,5),(0,-88,1126,7,3)],N=9)
    box('Steel',spine,(34,-107,1177),(9,4,18),-.53)
    part('A_Scarf')
    trunk('Khaki',[(1327,0,67,61),(1360,0,69,63),(1386,0,58,53),(1396,0,54,50)])
    band('Linen',spine,0,0,1393,55,51,3)
    # Bias-cut scarf folds cross over the neck instead of lying in even hoops.
    for j in range(3):
        tube(['Canvas','Cotton','Milk'][j],spine,[(-76,-40,1361+j*16,20,14),(-46,-106,1323+j*20,19,13),
             (8,-130,1294+j*19,18,13),(55,-104,1323+j*10,20,12),(80,-49,1363+j*10,17,12)],N=10)
    tube('Cotton',spine,[(-70,-61,1387,11,8),(-54,-119,1362,19,9),(-10,-143,1337,15,8),(42,-134,1325,4,3)],N=10)
    tube('Cuff',spine,[(-59,-115,1367,1),(-35,-144,1336,4),(11,-153,1318,2.5),(41,-139,1324,.6)],N=6)
    tube('Milk',spine,[(-47,-120,1375,.4),(-14,-152,1347,4),(19,-150,1334,.4)],N=6)
    for s,h in SIDES:
        tube('Linen',mane,sx([(93,45,1371,27,8),(130,83,1190,28,8),(165,72,983,26,7),
               (213,24,761,31,7),(246,-14,583,47,8),(251,-21,536,50,9)],s),N=12)
        tube('Khaki',mane,sx([(199,-30,529),(249,-34,534),(299,-29,542)],s),3)
        for j in range(10):
            x=201+j*11
            tube('Linen',mane,sx([(x,-26,539),(x+3,-36,502),(x-5+13*cos(j),-30,445+20*sin(j))],s),3.3,6)
    part('A_Belt')
    band('Leather','Hips',0,4,1005,146,102,15,8)
    band('Silver','Hips',0,4,1006,149,111,9,8)
    diagonal=[(-133,-49,1044,13,6),(-89,-98,1018,14,7),(-8,-126,980,14,7),(69,-109,938,13,6)]
    tube('Cotton','Hips',diagonal,N=9)
    for sign in [-1,1]:
        tube('Binding','Hips',[(x+sign*5,y-4,z+sign*11) for x,y,z,a,b in diagonal],1.5,5)
    for i in range(6):
        x=-69+i*24
        ball('Steel','Hips',(x,-130-5*cos((i-2.5)*.8),1011-i*12.3),4.6,7,5)
        ball('Ink','Hips',(x,-134-5*cos((i-2.5)*.8),1011-i*12.3),3,7,5)
    box('Black','Hips',(-45,-131,1000),(8,5,24),-.1)
    for s,h in SIDES:
        tube('Graphite','Hips',sx([(6,-101,969,1),(27,-105,944,4.3),(93,-97,911,.9)],s),N=6)
        tube('Leather','Hips',sx([(15,-98,944,.7),(53,-101,912,2),(91,-95,908,.5)],s),N=5)
        tube('Khaki',spine,sx([(13,-99,1167),(23,-122,1220),(38,-138,1264),(49,-126,1300)],s),1.8,6)
        tube('Linen',spine,sx([(9,-97,1168),(19,-121,1222),(35,-141,1265),(45,-128,1301)],s),1.9,6)
        for k in range(3):
            ball('Binding',spine,(s*54,-145,1265-k*8),2.2,7,5)
    box('Steel','Hips',(54,-107,1006),(16,7,15))
    box('Black','Hips',(54,-115,1006),(9,3,9))
    part('A_Pouch')
    for z in [737,805]:
        w=leg('R')
        x=-66 if z==737 else -70
        a=61 if z==737 else 68
        loft('Linen',w,[(z-11,x,0,a,13+a),(z+11,x,0,a,13+a)])
        for k in [-1,1]:band('Khaki',w,x,0,z+k*10,a,13+a,2)
        box('Steel',w,(x,-15-a,z),(10,3,11))
    package('Sand',leg('R'),-137,-62,781,24,79,.14)
    tube('Leather',leg('R'),[(-140,-62,851),(-112,-92,939),(-84,-99,1007)],5)
def night():
    part('B_Jumper')
    trunk('Cream',[(1098,3,111,82),(1120,3,109,80)]+block[4:],36,2,torso)
    trunk('Ivory',[(1363,2,68,58),(1377,2,59,52),(1397,3,56,52),(1401,3,54,50)])
    for j in range(20):
        t=j*TAU/20
        tube('Linen',spine,[(60*cos(t),2+52*sin(t),1375),(56*cos(t),2+52*sin(t),1398)],1.5,6,1)
    for k in [-1,1]:
        band('Linen',spine,0,2,1387+k*11,58-k*2,52,3.5)
        band('Pale',spine,0,3,1120+k*12,111,82,3.5)
    part('B_Wrap')
    trunk('Coal',[(806,2,171,123),(825,2,171,123),(936,2,158,112),(1004,2,150,107),(1050,0,134,95),(1083,2,121,89)])
    band('Black','Hips',0,2,808,168,122,7)
    band('Black','Hips',0,1,1052,138,97,19)
    band('Graphite','Hips',0,2,1075,127,94,4)
    # Diagonal flap folds into the right side seam, one face in front of each leg.
    for path in [[(-136,-73,836,1),(-97,-101,892,8),(-65,-113,932,5),(0,-107,1035,.5)],
                 [(-95,-99,824,1),(-47,-117,866,6),(25,-123,962,1)]]:
        tube('Webbing','Hips',path,N=7)
        tube('Graphite','Hips',[(x+5,y-3,z,r*.44) for x,y,z,r in path],N=6)
    tube('Steel','Hips',[(-93,-96,1036,9,4),(-108,-96,1008,9,4),(-127,-90,976,8,4)],N=8)
    tube('Black','Hips',[(-91,-104,1039,4),(-104,-103,1007,4),(-126,-97,977,4)],N=6)
    for s,h in SIDES:
        piping('Gunmetal','Hips',sx([(148,-62,825),(121,-91,822),(72,-114,821),(11,-125,822)],s),1.6)
        for z in [698,713,728]:
            ball('Steel','Hips',(s*154,-57,z),2.4,7,5)
    tube('Silver','Hips',[(49,-91,1035,10,4),(52,-114,932,10,4),(-38,-120,809,9,4)],N=10)
    tube('Black','Hips',[(37,-98,1034,9,4),(39,-119,931,9,4),(-49,-120,809,9,4)],N=10)
    for j,(x,y,z) in enumerate([(45,-105,996),(50,-117,934),(16,-121,882)]):ball('Steel','Hips',(x,y-4,z),5)
    for s,h in SIDES:
        tube('Black','Hips',sx([(133,-56,1003,10,4),(155,-53,831,9,4),(154,-53,681,7,3)],s))
        box('Steel','Hips',(s*154,-53,694),(7,5,8))
    package('Leather','Hips',121,-92,912,36,66,.14)
    pulls('Hips',-105,-102,883)
def jacket(letter):
    a=letter=='A'
    mat='Sand' if a else 'Coal'
    seam='Khaki' if a else 'Black'
    edge='Leather' if a else 'Steel'
    part(letter+'_Jacket')
    for s,h in SIDES:
        w=arm(h)
        keys=[(925,233,-34,31,33,0),(941,228,-30,35,36,0),(958,224,-27,40,42,1),
            (985,219,-22,53,57,3),(1018,208,-13,43,50,2),(1041,201,-12,56,60,5),
            (1094,179,2,52,54,4),(1128,174,4,45,47,2),(1156,168,4,51,57,3)]
        if a:keys.extend([(1203,166,3,54,59,2),(1212,168,3,60,61,1)])
        else:keys.extend([(1242,155,1,53,58,2),(1317,137,-1,51,56,2),(1359,115,2,43,46,1),(1374,103,2,25,38,0)])
        def crumple(p,t):
            x,y,z=p
            ripple=(sin((z-953)/11+3*s*t)+.37*sin((z-987)/5+4*t))
            r=5.3*ripple*clamp((z-940)/42)*clamp((1211-z)/114)
            return x+r*cos(t),y+r*sin(t),z
        loft(mat,w,ax(keys,s),52,4,crumple)
        loft(seam,w,ax([(911,238,-35,32,34),(923,235,-34,33,35),(960,224,-26,40,43)],s),18)
        for j in [0,1]:
            band(edge,w,s*(236-10*j),-33+7*j,916+30*j,33+5*j,36+6*j,2.6)
        if a:
            # Structured lapels. Fold line runs from shoulder to turned collar corner.
            tube('Khaki',w,sx([(118,-34,1177,35,13),(143,-44,1232,38,14),(190,-46,1243,36,13),(229,-31,1210,15,10)],s))
            tube('Canvas',w,sx([(122,-42,1178,28,10),(152,-46,1212,27,11),(198,-45,1230,25,8),(229,-42,1211,9,5)],s))
            lapel=[[(116,-58,1152),(145,-70,1175),(185,-65,1199),(237,-47,1212)],
                   [(113,-62,1173),(144,-80,1195),(185,-74,1214),(233,-47,1216)],
                   [(117,-62,1209),(150,-78,1220),(192,-71,1230),(223,-46,1227)],
                   [(138,-54,1253),(166,-62,1260),(190,-64,1263),(212,-52,1245)]]
            inset('Canvas',w,lapel,s)
            piping('Binding',w,sx(lapel[0],s),2.55)
            piping('Linen',w,sx(lapel[1],s),2.3)
            piping('CanvasShade',w,sx(lapel[-1],s),2.7)
            tube('CanvasShade',w,sx([(128,-75,1203,1),(158,-84,1211,3),(212,-66,1216,1)],s),N=5)
            if s>0:
                box('Leather',w,(175,-81,1209),(10,4,22),.2)
                welt('Steel',w,(175,-87,1212),7,10,.2,1.6)
                ball('Silver',w,(175,-88,1227),3.7,8,6)
            loft('Linen',w,ax([(989,215,-19,56,62),(1017,208,-14,55,61)],s),22)
            box('Khaki',w,(s*218,-83,1009),(25,4,14),s*.27)
            box('Cotton',w,(s*218,-88,1009),(21,2,11),s*.27)
            welt('Silver',w,(s*218,-91,1009),22,12,s*.27,1.95)
            box('Canvas',w,(s*229,-69,933),(19,4,14),s*.22)
            welt('Binding',w,(s*229,-74,933),19,14,s*.22,1.5)
            for j in range(2):
                tube('Leather',w,sx([(176,-50,1204),(187,-58,1145),(166+36*j,-66,1108),(223,-64,1070),(250,-34,1045)],s),4.4)
            if s<0:pulls(w,-202,-74,1087)
        else:
            package('Leather',w,s*174,-56,1191,36,55,s*.19)
            box('Black',w,(s*232,-71,932),(22,5,12),s*.23)
            welt('Gunmetal',w,(s*232,-78,932),21,11,s*.23,1.3)
            ball('Steel',w,(s*225,-79,932),3,7,5)
            tube('Graphite',w,sx([(111,-44,1355,1),(135,-54,1318,4.2),(173,-48,1280,1)],s),N=6)
            tube('Gunmetal',w,sx([(147,-41,1281,.4),(163,-53,1272,2),(193,-47,1253,.3)],s),N=6)
            box('Silver',w,(s*174,-87,1232),(24,2,6),s*.19)
            tube('Silver',w,sx([(154,-33,1142,8,4),(185,-55,1106,8,5),(233,-61,1069,8,5),(211,-77,1017,8,5)],s))
        # Full-volume side panels, piping, layered lapels and rear yoke.
        if a:
            panel=[(140,-33,1193,30,15),(128,-54,1104,29,17),(155,-65,991,37,21),(182,-62,863,38,19),(200,-40,774,27,17)]
            hem=[(117,-53,1194),(104,-77,1106),(126,-87,986),(157,-81,862),(184,-54,771)]
        else:
            panel=[(92,-30,1364,43,25),(93,-78,1306,46,23),(92,-95,1248,39,26),(88,-74,1144,37,27),(104,-65,1043,48,29)]
            hem=[(65,-51,1369),(56,-111,1308),(54,-125,1243),(54,-102,1145),(60,-96,1037)]
            tube('Coal',spine,sx([(95,-20,1358,35,26),(109,-54,1289,38,45),(113,-51,1211,35,47),
                                  (109,-34,1110,35,40),(126,-23,1051,32,38)],s),N=12)
            tube('Graphite',spine,sx([(64,-92,1321,3),(98,-124,1345,7),(146,-69,1355,4),(91,-35,1410,2)],s),N=7)
            for j in range(11):
                t=j/10
                x,y,z=mix((61,-132,1283),(100,-124,1342),t)
                box('Steel',spine,(s*x,y-3,z),(1.8,1.6,1.1),s*.54)
            tube('Fire',spine,sx([(57,-65,1364),(50,-110,1305),(48,-127,1244),(48,-103,1150),(52,-95,1045)],s),4)
            tube('Black',spine,sx([(53,-123,1267,10,7),(93,-103,1330,25,16),(144,-46,1349,18,13),(91,-14,1404,14,12)],s))
            tube('Steel',spine,sx([(54,-132,1277),(98,-124,1343),(142,-64,1356),(92,-35,1411)],s),2.5)
            tube('Steel',spine,sx([(94,-127,1247),(92,-118,1198),(96,-104,1116)],s),2.8)
            pulls(spine,s*96,-114,1157)
            box('Black',spine,(s*102,-73,1054),(47,23,16),s*.09)
        tube(mat,spine,sx(panel,s),N=14)
        tube(edge,spine,sx(hem,s),4)
        tube('Silver',spine,sx([(x+1,y-4,z) for x,y,z in hem],s),1.65,6)
    if a:
        loft(mat,spine,[(780,0,117,195,24),(858,0,123,213,33),(999,0,106,170,41),(1150,0,78,146,34),(1201,0,68,139,29)])
    else:
        loft(mat,spine,[(1043,0,75,143,43),(1117,0,77,141,45),(1297,0,70,149,40),(1351,0,57,138,35),(1390,0,44,88,29)])
def workwear(letter):
    visor(letter)
    if letter=='A':field()
    else:night()
    jacket(letter);whistle(letter)
for letter in 'AB':construct(letter)


# Small details remain in material batches so that they do not introduce individual
# draw calls for every stud and seam.
part('A_Belt')
for x,y,z in [(-99,-94,1003),(23,-121,1000),(83,-94,1005)]:
    box('Black','Hips',(x,y,z),(7,4,21))
    ball('Steel','Hips',(x,y-5,z+11),2.2,7,5)
tube('Leather','Hips',[(-112,-70,1010),(-99,-89,971),(-89,-93,948)],3.1)
tube('Gold','Hips',[(-89,-94,948),(-84,-100,915),(-88,-101,886)],4.4)
tube('Leather',spine,[(-83,-51,1090,1),(-47,-68,1089,4),(1,-80,1084,4),(76,-57,1068,1)])
part('A_Scarf')
tube('Khaki',spine,[(-37,-60,1391,5,4),(-32,-67,1368,8,5),(-27,-96,1354,5,4)])
box('Gold',spine,(-27,-73,1388),(5,4,6))
for s,h in SIDES:
    tube('Khaki',spine,sx([(82,-122,1281),(85,-98,1225),(77,-78,1156),(82,-74,1127)],s),2)
    tube('Sand',mane,sx([(198,-5,670),(202,-18,595),(206,-30,535)],s),2.4)
part('B_Wrap')
tube('Black','Hips',[(-122,-67,827,1),(-102,-97,885,6),(-46,-111,953,6),(3,-105,1033,2)])
tube('Leather','Hips',[(-126,-70,830,1),(-103,-103,884,2),(-43,-117,957,2),(-9,-111,1018,1)])
for s,h in SIDES:
    ball('Silver','Hips',(s*120,-88,830),3.8)
part('B_Jumper')
for j in range(-3,4):
    tube('Linen',spine,[(j*12,-83+abs(j)*1.7,1109),(j*12,-79+abs(j)*1.9,1151),
        (j*12,-83-abs(j)*.7,1197),(j*12,-113-abs(j)*2,1237),(j*12,-122-abs(j)*1,1274)],1.15,5,2)
for letter in 'AB':
    part(letter+'_Jacket')
    for s,h in SIDES:
        if letter=='A':
            for i in range(12):
                k=i/11
                x,y,z=mix((125,-93,985),(154,-89,867),k)
                box('Gold',spine,(s*x,y,z),(2.7,2,1.4))
            tube('Khaki',arm(h),sx([(169,-53,1163,1),(183,-60,1137,5),(224,-44,1116,1)],s))
            tube('Khaki',arm(h),sx([(179,-70,985,1),(202,-83,970,4),(246,-72,973,1)],s))
        else:
            for i in range(18):
                k=i/17
                x,y,z=mix((54,-132,1243),(54,-109,1147),k)
                box('Steel',spine,(s*x,y,z),(2.3,2,1.3))
            tube('Leather',arm(h),sx([(165,-55,1123,1),(203,-61,1102,5),(226,-50,1088,1)],s))
            tube('Black',arm(h),sx([(176,-75,1030,1),(197,-81,1002,4),(241,-74,982,1)],s))
part('C_Dress')
for s,h in SIDES:
    tube('Pale',spine,sx([(42,-100,1214),(39,-73,1162),(43,-73,1111)],s),2)
    for j in range(3):
        ball('Silver',spine,(s*28,[-73,-72,-92][j],1132+39*j),3.8,8,6)
    tube('Pale',spine,sx([(98,-66,1094),(115,-70,1031),(130,-76,960)],s),2)
part('C_Pleats')
for s,h in SIDES:
    tube('Pearl','Hips',sx([(128,-73,956),(156,-107,861),(170,-132,776)],s),1.7)
    bow('Ivory','Hips',(s*147,-89,929),.66)
part('C_Camera')
box('Sand',spine,(43,-146,1193),(8,4,12),-.36)
box('Cream',spine,(43,-152,1193),(5,2,7),-.36)
part('D_Arms')
for s,h in SIDES:
    tube('Shade',spine,sx([(5,-66,1349,.5),(29,-62,1359,1.2),(63,-50,1366,.3)],s),N=6)
for letter in 'CD':
    part(letter+'_Footwear')
    for s,h in SIDES:
        tube('Blue','Foot'+h,sx([(20,-132,49,3),(36,-139,74,3),(65,-140,82,3),(93,-139,74,3),(109,-132,49,3)],s),N=7)
        tube('Sky','Foot'+h,sx([(26,-36,50),(31,-8,79),(42,21,92),(67,36,93),(93,21,88),(105,-36,49)],s),6)


# Lined visor, backed zippers and a gusseted boot tongue tie the trims into the
# main volumes also in profile. All sit behind the visible piping.
for letter in 'AB':
    part(letter+'_Headlamp')
    tube('Black',H,[(-86,-70,1595,12,12),(-68,-103,1599,14,17),(-35,-119,1609,18,19),(0,-124,1610,18,22),
                    (35,-119,1609,18,19),(68,-103,1599,14,17),(86,-70,1595,12,12)],N=12)
    part(letter+'_Whistle')
    tube('Leather',spine,[(0,-117,1275),(0,-141,1260)],4,7)
part('B_Footwear')
for s,h in SIDES:
    w='Foot'+h
    loft('Black',w,ax([(74,65,-75,24,30),(87,65,-69,30,36),(95,65,-57,30,33),
        (105,65,-47,30,25),(119,65,-40,30,20),(134,65,-36,29,18),(163,65,-34,29,17),
        (182,65,-33,27,17),(191,65,-32,26,17)],s),18)
part('B_Jacket')
for s,h in SIDES:
    tube('Coal',spine,sx([(62,-48,1365,12,16),(63,-98,1308,15,16),(59,-107,1248,14,21),
        (62,-80,1151,19,19),(65,-78,1049,12,18)],s))
    tube('Black',spine,sx([(93,-7,1392,15,15),(90,-28,1360,19,19),(84,-58,1333,16,14)],s))
part('B_Wrap')
tube('Leather','Hips',[(46,-85,1033,12,10),(52,-103,934,13,10),(16,-111,875,12,10),(-38,-111,809,10,9)])
# Facing and lining are separate, with soft creases and a narrow contrast seam.
for label in 'AB':
    part(label+'_Jacket')
    for s,h in SIDES:
        if label=='A':
            path=[(171,-69,785),(141,-91,879),(116,-97,985),(100,-84,1104),(112,-79,1181)]
            rows=placket('Khaki',spine,path,24,5,s,'Binding')
            piping('Linen',spine,sx([row[2] for row in rows],s),1.45)
            for i in range(16):
                t=i/15
                x,y,z=mix((105,-84,1100),(113,-99,995),t)
                box('Gold',spine,(s*x,y-3,z),(2.7,2,1.2))
            tube('CanvasShade',spine,sx([(182,-74,790,.7),(165,-96,914,4),(143,-90,994,2),(124,-86,1104,.7)],s),N=6)
            # Secondary cloth strip under the long jacket, visible just below the hem.
            tube('Cotton',spine,sx([(160,-31,867,13,5),(160,-26,797,16,6),(172,-32,701,17,5),
                                    (186,-31,641,16,5)],s),N=8)
            tube('Leather',spine,sx([(168,-38,661),(200,-38,668)],s),3)
            tube('Binding',spine,sx([(149,-33,782),(157,-36,702),(171,-36,645)],s),1.8)
        else:
            piping('Gunmetal',spine,sx([(74,-101,1053),(106,-106,1054),(143,-85,1059)],s),2.2)
            tube('Gunmetal',spine,sx([(93,-126,1247,1.2),(83,-119,1189,2),(88,-107,1135,1.5)],s),N=5)
            tube('Black',spine,sx([(82,-105,1069,.5),(114,-104,1116,5.6),(140,-84,1138,.8)],s),N=6)
            tube('Graphite',spine,sx([(85,-106,1063,.5),(110,-107,1105,3),(129,-96,1119,.4)],s),N=6)
part('A_Scarf')
for s,h in SIDES:
    for i in [-1,0,1]:
        tube('Canvas',mane,sx([(209+13*i,15,738,.5),(232+20*i,-14,652,3),(247+31*i,-29,542,.8)],s),N=6)


