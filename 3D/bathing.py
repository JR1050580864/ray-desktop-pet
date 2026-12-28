"""Generate a shaped neckline directly on the same torso section lattice."""
def halter():
    detail=spline(block,5)
    def at(t,z):
        for left,right in zip(detail,detail[1:]):
            if left[0]<=z<=right[0]:
                f=(z-left[0])/(right[0]-left[0])
                _,y,a,b=mix(left,right,f)
                return torso((a*cos(t),y+b*sin(t),z),t)
        raise ValueError(z)
    def edge(t):
        if sin(t)<0:
            return 1219 + 87*sin(min(pi*.5,abs(cos(t))*2.04))**1.7-36*clamp((abs(cos(t))-.73)/.27)
        return 1270-28*sin(t)
    angles=[TAU*i/88 for i in range(88)]
    # Build four contiguous patches. Add the narrow trim outside the cloth surface.
    for start,end,steps,mat,n in [
        (lambda t:981,lambda t:1193,13,'Skin','D_Torso'),
        (lambda t:1193,edge,13,'Ivory','D_Top'),
        (edge,lambda t:1381,17,'Skin','D_Torso')]:
        part(n)
        rows=[]
        for j in range(steps+1):
            row=[at(t,start(t)+(end(t)-start(t))*j/steps) for t in angles]
            rows.append(row)
        shell(rows,mat,spine,False)
    part('D_Top')
    for j in range(2):
        pts=[]
        for t in angles+[angles[0]]:
            x,y,z=at(t,edge(t)-12*j)
            pts.append((x+2*cos(t),y+2*sin(t),z))
        tube('Sailor',spine,pts,4.5 if j==0 else 2,8,2,(0,0,1))
    band('Sailor',spine,0,-2,1195,96,76,4)
    for s,h in SIDES:
        tube('Sailor',spine,sx([(79,-85,1303),(67,-66,1346),(52,-39,1376),(44,-16,1386),(43,6,1388),
             (54,42,1363),(68,61,1323),(82,60,1268)],s),4.3,8)
        def facing(b,z,offset):
            t=-pi/2+b
            x,y,z=at(t,z)
            return x,y-offset,z
        # Two crossing tapes, central knot and lower cups share the torso's moving surface.
        tube('Sailor',spine,sx([facing(b,1245+61*b,5) for b in [.54,.43,.24,.11,0,-.1,-.2,-.24]],s),2.2,7)
        tube('Navy',spine,sx([facing(b,1204+16*(1-b)**2,2) for b in [0,.1,.35,.62,.88,1.14,1.31]],s),1.8,6)
        tube('Pale',spine,sx([facing(b,z,1.5) for b,z in [(.84,1290),(.76,1267),(.70,1234),(.67,1210)]],s),1.23,5)
        tube('Pearl',spine,sx([facing(b,z,1.5) for b,z in [(.90,1290),(.82,1267),(.76,1234),(.73,1210)]],s),1.23,5)
        tube('Sailor',spine,sx([(0,-111,1221,5,5),(10,-119,1192,12,5),(26,-113,1162,14,5),(44,-112,1142,1,1)],s))
        tube('Surf',spine,sx([(3,-120,1212,.5),(11,-126,1193,2),(24,-119,1165,2),(42,-113,1145,.5)],s),N=6)
    ball('Navy',spine,(0,-115,1221),(10,9,15))
    tube('Surf',spine,[(-3,-124,1232,1),(-6,-125,1221,2),(-3,-123,1211,.8)],N=6)
    ball('Shade',spine,(0,-75,1100),(2.3,1.3,7))

