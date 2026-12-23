# Modular drone parts: one body and two arms per frame, motors, stacks, cameras, antennas, action cameras. Millimetres in, metres out.
# y up, -z forward. Bodies and arms share the frame's own origin (arm mid-plane, centre of the four motors); the rest have their own mounting point as origin.
import bpy,bmesh,math,numpy as np,ctypes,os,sys,json
from mathutils import Matrix,Vector
CARB,LABEL,PLAIN,METAL,LED,GLASS,PLAST,ACCM,ACCP=19,20,10,21,22,23,24,25,26
D=json.load(open('out/tmp/parts.json')); mm=.001
bpy.ops.wm.read_factory_settings(use_empty=True)
G={}; cur=['']
def reg(bm,mat,tint,bevel=0,seg=2,angle=35):
    me=bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new('o',me); bpy.context.scene.collection.objects.link(ob)
    if bevel: m=ob.modifiers.new('b','BEVEL'); m.width=bevel*mm; m.segments=seg; m.limit_method='ANGLE'; m.angle_limit=math.radians(30); m.harden_normals=False
    G.setdefault(cur[0],[]).append((ob,mat,tint,angle)); return ob
def box(c,s,mat=PLAIN,tint=(.05,.05,.055),bevel=.6,rot=None,seg=2):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=[v*mm for v in s],verts=bm.verts)
    if rot is not None: bmesh.ops.transform(bm,matrix=rot,verts=bm.verts)
    bmesh.ops.translate(bm,vec=[v*mm for v in c],verts=bm.verts); return reg(bm,mat,tint,bevel,seg)
AX={'y':Matrix.Rotation(-math.pi/2,4,'X'),'z':Matrix.Identity(4),'x':Matrix.Rotation(math.pi/2,4,'Y'),'-z':Matrix.Rotation(math.pi,4,'X')}
def cyl(p,r0,r1,h,n=24,mat=PLAIN,tint=(.05,.05,.05),bevel=0,axis='y',seg=1,M=None):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r0*mm,radius2=r1*mm,depth=h*mm); bmesh.ops.translate(bm,vec=(0,0,h*mm/2),verts=bm.verts); bmesh.ops.transform(bm,matrix=AX[axis],verts=bm.verts)
    if M is not None: bmesh.ops.transform(bm,matrix=M,verts=bm.verts)
    bmesh.ops.translate(bm,vec=[v*mm for v in p],verts=bm.verts); return reg(bm,mat,tint,bevel,seg)
def poly_mesh(poly,th,holes=()):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'
    for q in (poly,*holes):
        s=cu.splines.new('POLY'); s.points.add(len(q)-1); s.use_cyclic_u=True
        for i,(x,z) in enumerate(q): s.points[i].co=(x*mm,-z*mm,0,1)
    cu.extrude=th*mm/2; ob=bpy.data.objects.new('p',cu); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); bpy.data.objects.remove(ob)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6); return bm
def plate(poly,y,th,mat=CARB,tint=(1,1,1),holes=(),bevel=.4):
    bm=poly_mesh(poly,th,holes); bmesh.ops.transform(bm,matrix=Matrix.Rotation(-math.pi/2,4,'X'),verts=bm.verts); bmesh.ops.translate(bm,vec=(0,y*mm,0),verts=bm.verts); return reg(bm,mat,tint,bevel,1)
def side(poly,x,th,mat=PLAIN,tint=(.035,.035,.04),bevel=.7,holes=()):
    "poly in the (z,y) plane, extruded along x"
    bm=poly_mesh([(z,-y) for z,y in poly],th,[[(z,-y) for z,y in h] for h in holes]); bmesh.ops.transform(bm,matrix=Matrix(((0,0,1,0),(0,1,0,0),(1,0,0,0),(0,0,0,1))),verts=bm.verts); bmesh.ops.translate(bm,vec=(x*mm,0,0),verts=bm.verts); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); return reg(bm,mat,tint,bevel,1)
circ=lambda x,z,r,n=12:[(x+r*math.cos(2*math.pi*i/n),z+r*math.sin(2*math.pi*i/n)) for i in range(n)]
def slot(x0,z0,x1,z1): return [(x0,z0),(x1,z0),(x1,z1),(x0,z1)]
mir=lambda P:P+[(-x,z) for x,z in P[::-1]]
GREY=(.55,.55,.57); DARK=(.02,.02,.022); MD={'m14':(14,17.9),'m22':(22,28.8),'m28':(28,35)}
LOOK={ # body style: outline half widths at nose, neck, centre, tail; accent use
 'evoque':dict(o=[(9,-.50),(19,-.43),(20,-.235),(27,-.15),(27,.15),(20,.235),(19,.43),(12,.50)],panel=1,led=1,tpu=1,cage='carb',low=1),
 'mario5d':dict(o=[(12,-.50),(18.5,-.45),(18.5,-.26),(24,-.17),(24,.14),(18,.23),(18,.44),(13,.50)],cage='cnc',tpu=1,low=1,nose=1),
 'mario5x':dict(o=[(12,-.50),(18.5,-.44),(18.5,-.25),(24,-.15),(24,.15),(18,.24),(18,.44),(13,.50)],cage='cnc',tpu=1,low=1,nose=1),
 'source5':dict(o=[(8,-.50),(17,-.45),(17,-.24),(26,-.16),(26,.16),(17,.24),(17,.46),(10,.50)],cage='carb',tpu=0,low=1),
 'wind5':dict(o=[(9,-.50),(15,-.42),(15,-.26),(21,-.18),(21,.18),(15,.26),(15,.42),(9,.50)],cage='carb',tpu=0,low=0),
 'vx35':dict(o=[(9,-.50),(15,-.43),(15,-.24),(20,-.15),(20,.15),(15,.24),(15,.43),(10,.50)],cage='cnc',tpu=1,low=0,nose=1),
 'aos35':dict(o=[(10,-.50),(15.5,-.43),(15.5,-.26),(20,-.17),(20,.12),(15,.22),(15,.43),(9,.50)],cage='cnc',tpu=1,low=0),
 'source7':dict(o=[(8,-.50),(17,-.45),(17,-.24),(27,-.15),(27,.15),(17,.24),(17,.46),(10,.50)],cage='carb',tpu=0,low=1),
 'chimera7':dict(o=[(11,-.50),(20,-.45),(21,-.25),(30,-.16),(30,.15),(22,.25),(21,.45),(13,.50)],panel=1,led=1,tpu=1,cage='carb',low=1)}
def arm(f,front,tipr):
    F=D['F'][f]; x,z=(F['xf'],-F['zh']) if front else (F['xr'],F['zh']); rt=Vector((5,(-9 if front else 9)+F['oz']*.55)); tp=Vector((x,z)); d=(tp-rt).normalized(); n=Vector((-d.y,d.x)); L=(tp-rt).length; w=F['w']/2; k=tipr/16.2
    prof=[(4,w*1.45),(20*k+4,w*1.12),(L*.50,w*.94),(L-17*k-4,w*.92),(L-12*k,w*1.10),(L-7*k,13.2*k)]; a=[rt+d*u+n*v for u,v in prof]; tip=[tp+d*(tipr*math.cos(t))+n*(tipr*math.sin(t)) for t in [math.radians(125-250*i/12) for i in range(13)]]; b=[rt+d*u-n*v for u,v in prof[::-1]]
    P=[(p.x,p.y) for p in a+tip+b]; holes=[]
    if F['cl']>=5: holes=[[(p.x,p.y) for p in (rt+d*(L*.44)+n*2.2,rt+d*(L*.66)+n*2.2,rt+d*(L*.66)-n*2.2,rt+d*(L*.44)-n*2.2)]] if f in('mario5d','mario5x','wind5') else []
    holes.append(circ(tp.x,tp.y,3.4*k,10)); plate(P,0,F['t'],holes=holes,bevel=.5)
    for i in range(4): # motor screws from below
        a_=math.pi/4+i*math.pi/2; r=(8 if F['cl']==5 else 9.5 if F['cl']==7 else 4.5); cyl((x+r*math.cos(a_),-F['t']/2-1.4,z+r*math.sin(a_)),2.4*k,2.4*k,1.5,8,METAL,(.10,.10,.11))
    # wires, taped down
    ww=1.0 if F['cl']<4 else 1.7
    for v in(-ww*1.75,0,ww*1.75):
        q=[tp-d*(tipr*.62)+n*v,rt+d*(L*.55)+n*v*.95,rt+d*(L*.22)+n*v]
        for a1,b1 in zip(q,q[1:]): e=(b1-a1); c=(a1+b1)/2; box((c.x,F['t']/2+ww*.5,c.y),(e.length+.6,ww,ww*1.15),PLAIN,(.013,.013,.014),.35,Matrix.Rotation(math.atan2(-e.y,e.x),4,'Y'),1)
    for u in(.42,.74): c=rt+d*(L*u); box((c.x,F['t']/2*0+.3,c.y),(5.5,F['t']+ww*2+.9,w*1.95),PLAIN,(.028,.028,.03),.5,Matrix.Rotation(math.atan2(-d.y,d.x),4,'Y'),1)
    if D['F'][f].get('side') or f in('evoque','chimera7','vx35','aos35'): # bumper round the motor pad
        P2=[tp+d*((tipr+1.6)*math.cos(t))+n*((tipr+1.6)*math.sin(t)) for t in [math.radians(78-156*i/10) for i in range(11)]]; P3=[tp+d*((tipr-.6)*math.cos(t))+n*((tipr-.6)*math.sin(t)) for t in [math.radians(-78+156*i/10) for i in range(11)]]; plate([(p.x,p.y) for p in P2+P3],-.6,F['t']+2.6,ACCP,(1,1,1),bevel=.7)
def body(f):
    F=D['F'][f]; K=LOOK[f]; L=F['L']; oz=F['oz']; t=F['t']; ty=F['ty']; k=F['cl']/5 if F['cl']<5 else 1; th=1.6 if F['cl']<4 else 2.0
    out=lambda s=1,l=1:mir([(-x*s,z*L*l+oz) for x,z in K['o']])[::-1]
    yb=t/2+th/2; plate(out(),yb,th,holes=[circ(0,oz,7*k),circ(0,.33*L+oz,5*k),circ(0,-.33*L+oz,4*k)])
    if K['low']: plate(out(.92,.92),-t/2-th/2,th)
    hw=[x for x,z in K['o']]; w1=hw[1]*.80; zs=[-.335,-.185,.20,.415] if F['cl']>4 else [-.36,.18,.40]; top=ty-th
    # top plate with strap slots
    o2=[(x*(.88 if abs(z)>.2 else .60 if f not in('chimera7',) else .72),z*(.84 if z<0 else .96)) for x,z in K['o']]; sl=[]
    for s in(-1,1):
        for a,b in((-.10,.07),(.12,.26)): x0=s*hw[1]*.42; sl.append(slot(min(x0,x0+s*3),a*L+oz,max(x0,x0+s*3),b*L+oz))
    tp=mir([(-x,z*L+oz) for x,z in o2])[::-1]; plate(tp,ty-th/2,th,holes=sl)
    r=2.5 if F['cl']>4 else 1.9
    for z in zs:
        for s in(-1,1):
            x=s*w1; y0=yb+th/2; cyl((x,y0,z*L+oz),r,r,top-y0,12,ACCM,(1,1,1)); cyl((x,ty-.1,z*L+oz),r*1.05,r*.9,1.5,10,METAL,(.12,.12,.13)); cyl((x,-t/2-(th if K['low'] else 0)-1.3,z*L+oz),r*.9,r*1.05,1.4,10,METAL,(.12,.12,.13))
    # battery pad
    box((0,ty+.7,.02*L+oz),(hw[1]*1.35,1.4,L*.40),PLAIN,(.022,.022,.022),.3,seg=1)
    # camera cage: two cheeks around the camera
    cw=10.6 if 'L' in F['cam'] else 8.2; cy,cz=F['cy'],F['cz']; f0=cz-13*max(k,.72); b0=-.30*L+oz; ylo=yb+th/2
    P=[(b0,ylo),(b0,top),(cz+2,top),(f0+3,cy+12*k),(f0-1.5,cy+4*k),(f0,cy-6*k),(cz-4,ylo)]
    hol=[[(cz+6,cy+7*k),(b0-3,cy+7*k),(b0-3,cy-5*k),(cz+7,cy-5*k)]] if b0-cz>16 else []
    for s in(-1,1):
        if K['cage']=='cnc': side(P,s*(cw+1.9),3.2,ACCM,(.92,.92,.95) if f!='aos35' else (1,1,1),.8,hol)
        else: side(P,s*(cw+1.6),2.0,CARB,(1,1,1),.35,hol)
        cyl((s*(cw+3.6),cy,cz),2.4*k,2.4*k,1.6,12,METAL,(.10,.10,.11),axis='x' if s>0 else 'x',M=None if s>0 else Matrix.Rotation(math.pi,4,'Y'))
        box((s*(cw-.2),cy,cz),(1.4,15*k,14*k),ACCP,(1,1,1),.5) # soft inserts
    if K.get('nose'): box((0,ylo+2.6,f0+3),(cw*2+4,5.2,5),ACCP,(1,1,1),1.2)
    ze=.5*L+oz
    if K['tpu']:
        H=top-ylo; box((0,ylo+H/2,ze-1),(hw[-2]*1.62,H*.92,6*k),ACCP,(1,1,1),1.8)
        for s in(-1,1): box((s*hw[-2]*.62,ty+1.5,ze-3*k),(6*k,7*k,8*k),ACCP,(1,1,1),1.5)
    else:
        box((0,ylo+7*k,ze-4),(17*k,9*k,13*k),PLAIN,(.03,.03,.032),1.0)
    if K.get('led'):
        n=6
        for i in range(n): box(((i-(n-1)/2)*5*k,ylo+(top-ylo)*.5,ze+2.4*k),(3.5,3.5,1.6),LED,(1,.05,.03),.3,seg=1)
        box((0,ylo+(top-ylo)*.5,ze+1.6*k),(33*k,6.5,1.2),PLAIN,(.02,.02,.02),.2,seg=1)
    if K.get('panel'): # thin side covers between the plates
        for s in(-1,1):
            for z0,z1,x0,x1 in((-.285,-.17,hw[2]-1,hw[3]-1),(.17,.40,hw[5]-1.2,hw[6]-1.2)):
                a=Vector((s*x0,z0*L+oz)); b=Vector((s*x1,z1*L+oz)); e=b-a; c=(a+b)/2; box((c.x,(ylo+top)/2,c.y),(e.length,(top-ylo)*.94,1.4),PLAIN,(.022,.022,.025),.4,Matrix.Rotation(math.atan2(-e.y,e.x),4,'Y'),1); 
                box((c.x+s*.5,(ylo+top)/2+2,c.y),(e.length*.6,2.2,1.6),ACCP,(1,1,1),.3,Matrix.Rotation(math.atan2(-e.y,e.x),4,'Y'),1)
    # receiver aerials
    for s in(-1,1): M=Matrix.Rotation(-s*math.radians(58),4,'Z'); cyl((s*hw[-2]*.4,ylo+3,ze-9),.8,.8,(58 if F['cl']>4 else 34),6,PLAIN,DARK,M=M)
    # power lead out of the tail
    for s,c in((-1,(.45,.015,.015)),(1,(.012,.012,.012))): cyl((s*4*k,ylo+4,ze-6),2.1*k,2.1*k,ty-ylo-2,9,PLAIN,c)
def motor(v):
    d,od=MD[v]; r=od/2; h={'m14':12.4,'m22':19.6,'m28':21.8}[v]; q=h/19.6; b=(.045,.045,.05)
    if v=='m14':
        cyl((0,0,0),r*.92,r*.92,2.0,28,METAL,b,.35); cyl((0,2.0,0),r*.80,r*.80,1.4,24,METAL,(.45,.2,.08)); cyl((0,3.1,0),r,r,6.6,32,METAL,b,.4); cyl((0,9.7,0),r*.99,r*.62,1.8,32,METAL,b); cyl((0,5.6,0),r*1.012,r*1.012,1.1,32,ACCM,(1,1,1)); cyl((0,11.5,0),r*.56,r*.56,.9,20,METAL,b,.2); cyl((0,12.4,0),.8,.8,4.6,8,METAL,GREY)
        for i in range(6): a=2*math.pi*i/6; box((r*.80*math.cos(a),10.5,r*.80*math.sin(a)),(3.0,1.4,1.6),PLAIN,(.008,.008,.008),0,Matrix.Rotation(-a,4,'Y'))
        for s in(-1,1): cyl((s*2.5,14.0,0),1.1,1.0,3.0,8,METAL,(.12,.12,.13))
        return
    cyl((0,0,0),r*.96,r*.96,3.4*q,28,METAL,b,.5); cyl((0,3.4*q,0),r*.83,r*.83,1.6*q,28,METAL,(.45,.2,.08)); cyl((0,4.7*q,0),r,r,9.4*q,36,METAL,b,.6); cyl((0,14.1*q,0),r*.985,r*.66,2.6*q,36,METAL,b); cyl((0,8.6*q,0),r*1.01,r*1.01,1.5,36,ACCM,(1,1,1))
    n=6 if v=='m22' else 7
    for i in range(n): a=2*math.pi*i/n; box((r*.81*math.cos(a),15.3*q,r*.81*math.sin(a)),(4.6*r/14.4,1.7,2.3),PLAIN,(.008,.008,.008),0,Matrix.Rotation(-a,4,'Y'))
    cyl((0,16.7*q,0),6.4,6.4,h-16.7*q+.2,20,METAL,b,.3); cyl((0,h,0),2.5,2.5,12.5,12,METAL,(.6,.6,.62)); 
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=6,radius1=4.6*mm,radius2=4.6*mm,depth=4.4*mm); bmesh.ops.transform(bm,matrix=Matrix.Rotation(-math.pi/2,4,'X'),verts=bm.verts); bmesh.ops.translate(bm,vec=(0,(h+4.1+3.4+2.2)*mm,0),verts=bm.verts); reg(bm,ACCM,(1,1,1),.4,1); cyl((0,h+4.1+3.3,0),6.0,6.0,.8,18,METAL,GREY)
def board(y,s,tint,seed,n=9,rot=0,th=1.6):
    M=Matrix.Rotation(rot,4,'Y'); box((0,y,0),(s,th,s),PLAIN,tint,.25,M,1); R=np.random.default_rng(seed); e=s*.36
    for i in range(n):
        p=M@Vector((R.uniform(-e,e),0,R.uniform(-e,e))); box((p.x,y+th*.95,p.z),(R.uniform(2,s*.2),1.5,R.uniform(2,s*.2)),PLAIN,(.018,.018,.02) if i%3 else (.5,.42,.25),.2,M,1)
def stack(v):
    if v=='s30' or v=='s30h':
        board(2.4,36,(.028,.030,.034),2); board(9.0,33,(.022,.05,.042),5)
        if v=='s30h': box((0,.2,0),(30,1.6,30),METAL,(.55,.56,.58),.4)
        for x in(-13,13):
            for z in(-13,13): cyl((x,-3,z),1.5,1.5,17,8,METAL,GREY); cyl((x,11.4,z),2.7,2.7,1.8,8,METAL,(.12,.12,.13))
    elif v=='s20':
        board(2.2,30,(.026,.026,.03),7,8); board(7.6,27,(.03,.035,.05),9,8)
        for x in(-10,10):
            for z in(-10,10): cyl((x,-2.5,z),1.1,1.1,14,8,METAL,GREY); cyl((x,9.6,z),2.0,2.0,1.4,8,METAL,(.12,.12,.13))
    else:
        board(3.0,28,(.025,.028,.034),11,12,math.pi/4)
        for i in range(4): a=i*math.pi/2; cyl((18*math.cos(a),-2.5,18*math.sin(a)),1.0,1.0,9,8,METAL,GREY)
def vtxbox(v):
    if v=='vD':
        box((0,6,0),(31,11,31),METAL,(.055,.055,.06),.8)
        for i in range(7): box((-12+i*4,12.2,0),(1.2,2.0,27),METAL,(.055,.055,.06),0)
    else: board(3,27,(.02,.035,.06),21,8); box((0,5.6,3),(15,3.4,14),METAL,(.42,.43,.45),.3)
def cam(v):
    B=(.05,.05,.055)
    if v=='cL': box((0,0,2),(20.5,21,17),METAL,B,1.6,seg=3); cyl((0,0,-6.5),8.6,8.6,5,28,METAL,(.03,.03,.032),.5,'-z'); cyl((0,0,-11.3),7.4,7.0,3.4,28,METAL,(.09,.09,.1),axis='-z'); cyl((0,0,-14.6),5.8,4.6,1.1,28,GLASS,(.02,.03,.06),axis='-z'); box((0,8.6,-6.8),(9,2,.8),PLAIN,(.45,.45,.47),.2,seg=1)
    elif v=='cM': box((0,0,2),(19,19,14),PLAIN,(.03,.03,.034),1.2,seg=2); cyl((0,0,-5),6.6,6.6,4,24,PLAIN,(.02,.02,.022),.4,'-z'); cyl((0,0,-9),7.0,7.0,5.5,24,PLAIN,(.025,.025,.028),.4,'-z'); cyl((0,0,-14.3),5.2,3.8,1.2,24,GLASS,(.02,.03,.05),axis='-z')
    else: box((0,0,1.5),(13.2,12,10),PLAIN,(.035,.035,.04),1.0,seg=2); cyl((0,0,-3.5),4.6,4.6,3,20,PLAIN,(.02,.02,.022),.3,'-z'); cyl((0,0,-6.5),4.2,3.8,2.2,20,PLAIN,(.03,.03,.033),axis='-z'); cyl((0,0,-8.6),3.2,2.4,.9,20,GLASS,(.02,.03,.05),axis='-z')
def ant(v):
    if v=='a2':
        for s in(-1,1): M=Matrix.Rotation(-s*math.radians(30),4,'Z')@Matrix.Rotation(math.radians(38),4,'X'); p=Vector((s*9,0,0)); cyl(p,1.8,1.5,40,10,PLAIN,DARK,M=M); e=p+M@Vector((0,38,0)); cyl(e,4.0,3.6,20,14,PLAIN,(.03,.03,.032),1.2,M=M,seg=2)
    elif v=='a1': M=Matrix.Rotation(math.radians(34),4,'X'); cyl((0,0,0),1.7,1.5,44,10,PLAIN,DARK,M=M); e=M@Vector((0,42,0)); cyl(e,8,8,11,20,ACCP,(1,1,1),2.6,M=M,seg=3)
    else: M=Matrix.Rotation(math.radians(30),4,'X'); cyl((0,0,0),1.0,.9,36,8,PLAIN,DARK,M=M); e=M@Vector((0,34,0)); cyl(e,2.4,2.2,13,10,PLAIN,(.03,.03,.032),.7,M=M)
def extra(v):
    if v=='xA': # generic action camera on a soft mount; origin at its centre
        box((0,0,0),(71,48,30),PLAIN,(.045,.047,.052),4.2,seg=3); box((20,6,-17),(25,25,6),PLAIN,(.03,.03,.033),2.6,seg=2); cyl((20,6,-20),9.6,9.6,1.6,28,GLASS,(.02,.03,.05),axis='-z'); box((-15,3,-15.2),(24,20,1.2),GLASS,(.02,.02,.025),.4); box((0,-4,2),(74,40,24),ACCP,(1,1,1),3.0); box((0,-27,3),(38,10,26),ACCP,(1,1,1),2.0)
    elif v=='xP': box((0,0,0),(26,24,54),PLAIN,(.62,.62,.60),9,seg=4); cyl((0,1,-27),9,8.4,3,24,PLAIN,(.03,.03,.033),axis='-z'); cyl((0,1,-29.6),6.8,5.6,1.2,24,GLASS,(.02,.03,.05),axis='-z'); box((0,-13,2),(30,6,34),ACCP,(1,1,1),1.8)
    else: box((0,0,0),(19,4,19),PLAIN,(.02,.05,.04),.4); box((0,3.6,0),(17,4,17),PLAIN,(.55,.46,.30),.5); box((0,-5,2),(13,8,10),ACCP,(1,1,1),1.2)
# ---- build all groups
FR=list(D['F']); TIP={3.5:9.8,5:16.2,7:19.0}
for f in FR:
    cur[0]='f_'+f; body(f)
    for i in(0,1): cur[0]=f'a_{f}_{i}'; arm(f,i==0,TIP[D['F'][f]['cl']])
for v in MD: cur[0]=v; motor(v)
for v in('s30','s30h','s20','s25'): cur[0]=v; stack(v)
for v in('vD','vA'): cur[0]=v; vtxbox(v)
for v in('cL','cM','cS'): cur[0]=v; cam(v)
for v in('a2','a1','a0'): cur[0]=v; ant(v)
for v in('xA','xP','xG'): cur[0]=v; extra(v)
# ---- evaluate and collect
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); out={}
for g,L in G.items():
    P=[];N=[];U=[];M_=[];C=[]
    for ob,mat,tint,angle in L:
        me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); me.calc_loop_triangles(); co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); li=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',li); vi=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('vertices',vi)
        nn=np.array([c.vector for c in me.corner_normals],np.float32)[li]; p=co[vi]; fa=np.repeat(np.abs(nn).reshape(-1,3,3).mean(1).argmax(1),3); s=.016
        q=np.where(fa[:,None]==0,p[:,[2,1]],np.where(fa[:,None]==1,p[:,[0,2]],p[:,[0,1]]))/s
        P.append(p);N.append(nn);U.append(q);M_.append(np.full(len(p),mat));C.append(np.tile(np.array(tint,np.float32),(len(p),1)))
    P,N,U,M_,C=map(np.concatenate,(P,N,U,M_,C)); key=np.concatenate([np.round(P*2e5),np.round(N*60),np.round(U*400),M_[:,None],np.round(C*255)],1).astype(np.int32); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); out[g]=dict(P=P[ix],N=N[ix],U=U[ix],M=M_[ix],C=C[ix],I=inv.reshape(-1,3))
# ---- ambient occlusion with the neighbours in place
f32=np.ctypeslib.ndpointer(np.float32,flags='C'); LB=ctypes.CDLL(os.path.abspath('liblm.so')); ci=ctypes.c_int; cf=ctypes.c_float; LB.scene.argtypes=[ci,f32,f32,cf,cf]; LB.bake.argtypes=[ci,f32,f32,ci,f32,ci,f32]
def ao(tr,P,N,rays=144):
    S=40.; O=[]
    for sg in(1,-1): f=np.array([1,sg,1],np.float32); q=np.ascontiguousarray((tr*f)*S,np.float32).reshape(-1,9); LB.scene(len(q),q,np.full(len(q),.25,np.float32),-1e6,0.); o=np.zeros((len(P),3),np.float32); LB.bake(len(P),np.ascontiguousarray(P*f*S+N*f*.02,np.float32),np.ascontiguousarray(N*f,np.float32),rays,np.array([0,1,0,0,1,0],np.float32),2,o); O.append(np.maximum(o[:,0],0))
    return np.clip(O[0]+O[1],0,1)
T=lambda g,off=(0,0,0),flip=1,yaw=0:(lambda p:np.ascontiguousarray((p*np.array([flip,1,1],np.float32)) if not yaw else p,np.float32)+np.array(off,np.float32)*mm)(out[g]['P'][out[g]['I']])
MV={3.5:'m14',5:'m22',7:'m28'}
def boxtri(c,s):
    v=np.array([[x,y,z] for x in(-.5,.5) for y in(-.5,.5) for z in(-.5,.5)],np.float32)*np.array(s,np.float32)*mm+np.array(c,np.float32)*mm; f=[(0,1,3),(0,3,2),(4,6,7),(4,7,5),(0,4,5),(0,5,1),(2,3,7),(2,7,6),(0,2,6),(0,6,4),(1,5,7),(1,7,3)]; return v[np.array(f)]
for f in FR:
    F=D['F'][f]; mv=MV[F['cl']]; arms=[T(f'a_{f}_{i}',flip=s) for i in(0,1) for s in(1,-1)]; mots=[T(mv,(s*x,F['t']/2,z)) for s in(1,-1) for x,z in((F['xf'],-F['zh']),(F['xr'],F['zh']))]; st=T('s30' if F['cl']>4 else 's20',(0,F['t']/2+5,F['oz']*.4)); bat=boxtri((0,F['ty']+20,F['oz']*.3),(38,36,76) if F['cl']>4 else (30,28,58))
    allt=np.concatenate([T('f_'+f)]+arms+mots+[st]); b=out['f_'+f]; b['A']=ao(np.concatenate([allt,bat]),b['P'],b['N'])
    for i in(0,1): a=out[f'a_{f}_{i}']; a['A']=ao(allt,a['P'],a['N'])
pl=boxtri((0,-1.2,0),(60,2,60)); 
for v in MD: q=out[v]; q['A']=ao(np.concatenate([T(v),boxtri((0,-3,0),(34 if v!='m14' else 19,6,34 if v!='m14' else 19))]),q['P'],q['N'])
for v in('s30','s30h','s20','s25','vD','vA'): q=out[v]; q['A']=ao(np.concatenate([T(v),boxtri((0,-6,0),(44,2,60)),boxtri((0,21,0),(40,2,70))]),q['P'],q['N'])
for v in('cL','cM','cS'): q=out[v]; w=12.5 if v!='cS' else 9; q['A']=ao(np.concatenate([T(v),boxtri((w,0,4),(1.5,22,30)),boxtri((-w,0,4),(1.5,22,30)),boxtri((0,-14,6),(26,1.5,30))]),q['P'],q['N'])
for v in('a2','a1','a0','xA','xP','xG'): q=out[v]; q['A']=ao(np.concatenate([T(v),boxtri((0,(-34 if v=='xA' else -18 if v=='xP' else -11 if v=='xG' else -3),6),(40,2,60))]),q['P'],q['N'])
tv=tt=0
for g,q in out.items(): tv+=len(q['P']); tt+=len(q['I']); print(g,'v',len(q['P']),'t',len(q['I']),'x',(q['P'].min(0)*1000).round(0),(q['P'].max(0)*1000).round(0),'ao %.2f'%q['A'].mean())
print('total',tv,tt); np.savez('out/drone.npz',**{f'{g}|{k}':v for g,d in out.items() for k,v in d.items()})
