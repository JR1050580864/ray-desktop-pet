"""Sculpted locks. Cross-sections follow a transported frame, with tapered edges
and a continuous color field for inner shadow, specular band and hair-line inlays.
"""
fiber=art('Hair • garnet satin','743046',.10,.09)
fur=art('Ears • gradient','642c46',.085,.07)
tones={'Violet':'562949','Deep':'612940','Root':'722c4d','Wine':'8c3652',
       'Berry':'a03d5e','Ruby':'ab4a66','Cherry':'bb5b75','Light':'ce7292','Silk':'f7aabc'}
def lock(m,w,path,highlight=None,S=4,N=10,guide=(0,-1,0),ear=0,etch=0):
    if m not in tones:
        tube(m,w,path,N=N,S=S,guide=guide)
        return
    path=[p if len(p)==5 else (*p,p[-1]) for p in path]
    size=max(p[3] for p in path)
    depth=max(p[4] for p in path)
    # Hair near the face receives denser loops for the fine seam and anisotropic ridge.
    near=max(p[2] for p in path)>1490 and min(p[1] for p in path)<-42
    n=max(N,32 if ear or (near and size>10) else 20 if size>=15 else 12 if size>5 else 8)
    if n%4:n+=4-n%4
    data=spline(path,max(S,10 if ear else 5 if near else 3))
    cs=[Vector(p[:3]) for p in data]
    ref=Vector(guide)
    prev=None
    pigment_name=tones[m]
    ink=tones['Violet'] if m in ('Root','Deep') else '53223d'
    top=tones[highlight] if highlight in tones else tones['Ruby']
    glint='ec9bb1' if near else 'd6809f'
    seed=(path[0][0]+path[-1][2]*.59)*.067
    lines=[[],[],[]]
    for i,c in enumerate(cs):
        v=i/(len(data)-1)
        t=(cs[min(i+1,len(cs)-1)]-cs[max(i-1,0)]).normalized()
        u=t.cross(ref)
        if u.length<.0001:u=t.orthogonal()
        u.normalize()
        d=t.cross(u)
        ref=-d
        a,b=max(.19,data[i][3]),max(.19,data[i][4])
        def point(side,face):
            # A gently ridged, broad foreplane reads as a cut lock even at thumbnail size.
            fn=math.copysign(abs(face)**.77,face)
            wave=(.042*sin(side*11+seed+v*2)+.012*sin(side*23-v*3))
            if ear:
                wave=(.05*cos(side*16+seed)-.42*exp(-(side/.58)**2)) if face>0 else .03
            return c+a*side*u+b*fn*(1+wave)*ref
        ids=[]
        for j in range(n):
            q=TAU*j/n
            side=cos(q)
            front_side=-sin(q)
            p=point(side,front_side)
            K=abs(side)
            if ear:
                # Dark outer rim, soft down toward the root, a tapered line of pale guard hair.
                col=blend('b95b78','522039',min(1,v**1.45+.42*K*K))
                col=blend(col,'402038',clamp((K-.87)*6)*.88)
                if front_side>0:
                    radius=.22+.34*(1-v)
                    g=K+sin(q*19+v*6)*.07
                    tmp=exp(-(max(0,g)/radius)**2)
                    col=blend(col,'f497aa',tmp*(1-v)**.8*.65)
                    if ear==1:
                        col=blend(col,'ffe0e6',tmp*clamp((.65-v+sin(q*17)*.065)/.26))
                    col=blend(col,'f6acc5',exp(-((side+.65)/.10)**2)*.46*sin(pi*v))
            else:
                col=blend(pigment_name,ink,clamp((K-.66)/.32)**1.3*.77)
                col=blend(col,'402033',clamp((K-.959)*24)*.68)
                col=blend(col,'53203a',.4*(clamp((v-.74)/.28)+clamp((.18-v)/.2)))
                col=blend(col,top,clamp((1-K)*.66)*(.67+.3*sin(9*v+seed)))
                shine=exp(-((p.z-(1594 if near else 1390)+8*sin(seed+side*4))/ (30 if near else 98))**2)
                shine+=.54*exp(-((p.z-(1538 if near else 1050)+12*cos(seed+side*5))/(11 if near else 61))**2)
                streak=clamp(cos(14.2*side+seed+v*.8))**2
                col=blend(col,glint,shine*(.08+.18*streak)*(1-.78*K))
                col=blend(col,ink,clamp(sin(9.2*side+seed-2.3*v))**2*.15)
                if front_side<0 and near:col=blend(col,'51213d',.25)
                # Darker, cooler masses along the nape and ends, retaining the raised streaks.
                if not near:
                    col=blend(col,'492843',.24+.17*clamp((p.y-80)/90)+.13*clamp((1150-p.z)/300))
                    col=blend(col,'dfa2b5',.075*clamp(sin(side*17-v*3+seed))**6*shine)
            ids.append(painted_point(tuple(p),w,col))
        mat=fur if ear else fiber
        if prev:
            for j in range(n):
                k=(j+1)%n
                G.f((prev[j],prev[k],ids[k],ids[j]),mat)
        if i==0 or i==len(cs)-1:
            center=painted_point(tuple(c),w,pigment_name)
            for j in range(n):
                k=(j+1)%n
                G.f((center,ids[k],ids[j]) if i==0 else (center,ids[j],ids[k]),mat)
        prev=ids
        if etch or ear:
            for j,r in enumerate([-.41,.39,.82]):
                x=r+.14*sin(pi*v+seed+j)*sin(pi*v)
                p=point(x,sqrt(1-x*x))
                thick=(.4+.31*etch)*sin(pi*v)**.85
                lines[j].append((*tuple(p),max(.13,thick),max(.1,thick*.66)))
    if etch:
        for j,path in enumerate(lines):
            if etch<2 and j!=0:continue
            start=len(G.verts)
            tube(fiber,w,path,N=5,S=1)
            tint=['ce8198','65203c','bd6882'][j]
            shade_from(start,lambda p:blend(pigment_name,tint,.72))
    if ear:
        # A few independent filaments trace the central hollow instead of painting a stripe.
        for j,side0 in enumerate([-.49,-.28,-.05,.19,.37,.59]):
            strand=[]
            extent=[.56,.45,.75,.57,.40,.54][j] if ear==1 else [.82,.68,.46,.75,.89,.55][j]
            end=max(5,int(extent*len(data)))
            for i in range(2,end):
                v=(i-2)/max(1,end-3)
                p=Vector(lines[0][i][:3]).lerp(Vector(lines[1][i][:3]),clamp(.42+side0*(.48+v*.56)))
                p.y-=.15+.28*j
                strand.append((*tuple(p),max(.17,(4.5 if ear==1 else 1.05)*sin(pi*v)**.75*(1.09-v))))
            start=len(G.verts)
            tube(fur,w,strand,N=5,S=1)
            shade_from(start,lambda p:blend('ba6682','ffe4ed',clamp((1777-p[2])/85)*(.98 if ear==1 else .16)))

part('Crown')
rows=[]
for j in range(17):
    row=[]
    for i in range(48):
        t=i*TAU/48
        angle=.012+(1.54+.82*sin(t)-.012)*(1-j/16)
        row.append((101*cos(t)*sin(angle),8+102*sin(t)*sin(angle),1544+124*cos(angle)))
    rows.append(row)
shell(rows,fiber,H,False)
shade_from(0,lambda p:blend('642647','a84365',clamp((p[2]-1562)/99)))
for s,h in SIDES:
    part('Fringe'+h)
    def fringe(path,m='Wine',highlight='Berry',etch=0,w=H):
        lock(m,w,[(s*x,y,z,a,b) for x,y,z,a,b in path],highlight,etch=etch)
    # Shell, temple feather and two shorter points turned in under the cheekbone.
    fringe([(10,-16,1660,7,6),(48,-44,1635,26,21),(73,-60,1597,26,16),
        (82,-55,1549,16,13),(73,-59,1493,10,8),(54,-65,1472,.4,.3)],'Wine','Berry',2)
    fringe([(5,-41,1656,7,7),(38,-75,1623,16,11),(59,-83,1576,15,9),
        (68,-80,1536,9,6),(63,-77,1508,5,3),(51,-76,1492,.32,.28)],'Berry','Ruby',2)
    fringe([(29,-30,1651,8,7),(67,-44,1626,19,14),(93,-32,1568,14,11),
        (86,-41,1499,13,9),(77,-52,1467,7,6),(62,-62,1442,.25,.3)],'Root','Wine',1)
    fringe([(36,-59,1640,3,2),(70,-72,1594,7,4),(82,-67,1542,6,3),
        (69,-69,1497,4,3),(49,-68,1480,.31,.24)],'Ruby','Cherry')
    fringe([(69,-70,1545,4,3),(66,-74,1520,4.8,3),(57,-75,1493,3,2),(44,-77,1483,.24,.23)],'Wine','Berry')
    fringe([(32,-50,1644,1,1),(83,-48,1602,4,4),(105,-45,1550,2.3,2),(113,-40,1508,.23,.24)],'Ruby','Cherry')
    fringe([(79,-51,1572,2,2),(98,-52,1512,3,3),(109,-34,1467,2,2),(105,-27,1449,.23,.24)],'Berry','Ruby')
    # Long face framing locks, blended from Head to the upper chest.
    fringe([(91,-18,1572,11,12),(94,-17,1496,13,11),(79,-57,1410,11,8),
        (88,-103,1340,9,6),(107,-142,1268,6,4),(102,-146,1223,.45,.43)],'Root','Berry',2,spine)
    fringe([(96,-32,1546,5,5),(88,-48,1459,7,6),(78,-83,1380,5,4),
        (97,-132,1317,4,4),(101,-152,1281,.4,.45)],'Berry','Ruby',1,spine)
part('Curl')
# The rolled forelock is filled by a recessed central sweep. Its tip is hidden
# beneath the overlapping lower crescent, keeping the contour continuous in profile.
lock('Wine',H,[(2,-56,1650,7,6),(-5,-88,1632,16,9),(-7,-99,1615,19,9),
    (-3,-104,1597,18,8),(1,-109,1583,11,4),(9,-105,1579,.32,.24)],'Berry',etch=2)
lock('Berry',H,[(-5,-81,1641,4,3),(-11,-100,1627,6,4),(-9,-109,1609,8,4),
    (-3,-112,1593,5,3),(5,-110,1584,.3,.25)],'Ruby',etch=1)
# Inner roll wrapped in offset, flatter wisps. The point crosses the brow slightly off centre.
lock('Root',H,[(-6,-39,1655,16,12),(-4,-76,1618,43,17),(-1,-92,1586,41,13),
    (-1,-94,1558,31,9),(-4,-94,1544,17,6),(3,-94,1536,.27,.22)],'Wine',N=18)
lock('Wine',H,[(-5,-61,1646,9,7),(-16,-86,1620,26,10),(-17,-99,1581,19,7),
     (-10,-106,1551,13,5),(1,-105,1538,8,3),(14,-96,1531,.3,.3)],'Berry',etch=2)
lock('Berry',H,[(27,-75,1628,8,5),(28,-100,1599,12,6),(26,-105,1571,12,5),
    (14,-104,1547,9,4),(-1,-100,1537,4,3),(-11,-97,1537,.27,.24)],'Ruby',etch=2)
lock('Berry',H,[(-25,-87,1619,3,2),(-32,-102,1592,10,5),(-24,-109,1569,7,4),
    (-13,-112,1550,6,3),(1,-110,1535,3,2),(14,-98,1529,.18,.19)],'Ruby',etch=1)
lock('Wine',H,[(6,-48,1654,5,4),(-13,-82,1642,14,6),(-23,-104,1613,15,8),
    (-18,-114,1591,13,6),(-4,-118,1580,10,4),(17,-116,1578,7,4),(37,-100,1596,.32,.28)],'Berry',etch=2)
lock('Berry',H,[(-17,-110,1599,2,2),(-11,-98,1630,10,7),(4,-82,1643,12,8),
    (18,-99,1622,11,7),(17,-113,1596,10,5),(4,-113,1582,2,1)],'Ruby',etch=1)
lock('Ruby',H,[(-28,-103,1614,1,1),(-24,-116,1590,5,3),(-7,-121,1578,6,3),
    (12,-116,1571,3.8,2),(25,-106,1581,.23,.2)],'Cherry',etch=1)
lock('Wine',H,[(29,-104,1612,.2,.2),(20,-113,1581,6,3),(6,-116,1566,5,2),
    (-9,-113,1561,.21,.24)],'Berry',etch=1)
lock('Ruby',H,[(16,-112,1581,2,2),(4,-115,1559,4,2),(-6,-114,1548,1,1),(-12,-108,1547,.21,.21)],'Cherry')
lock('Berry',H,[(28,-8,1658,2,2),(7,-20,1676,4,4),(-16,-27,1680,3,3),(-34,-30,1667,.4,.5)])
part('Ears')
lock('Wine','EarR',[(-43,4,1631,11,9),(-60,5,1665,22,12),(-94,7,1715,30,13),
      (-119,8,1770,18,9),(-136,11,1821,.35,.35)],N=20,ear=1)
lock('Wine','EarL',[(51,7,1640,9,6),(82,7,1643,21,10),(116,10,1632,24,11),
      (160,14,1611,15,8),(194,17,1605,.31,.31)],N=20,ear=2)

