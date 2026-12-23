import bpy,bmesh,math,numpy as np,ctypes,os,sys
from mathutils import Matrix,Vector
CARB,LABEL,PLAIN,METAL=19,20,10,21
bpy.ops.wm.read_factory_settings(use_empty=True)
parts={'body':[], 'cam':[], 'prop':[]}
def mesh_from(bm,name,group,mat,tint,bevel=0,seg=2,smooth=True,uv=None,rough=None,angle=35):
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob)
    if bevel: m=ob.modifiers.new('b','BEVEL'); m.width=bevel; m.segments=seg; m.limit_method='ANGLE'; m.angle_limit=math.radians(30); m.harden_normals=False
    parts[group].append((ob,mat,tint,uv,smooth,angle)); return ob
def box(cx,cy,cz,sx,sy,sz,group='body',mat=PLAIN,tint=(.05,.05,.055),bevel=.0006,rot=None,name='box',seg=2,uv=None):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(sx,sy,sz),verts=bm.verts)
    if rot is not None: bmesh.ops.transform(bm,matrix=rot,verts=bm.verts)
    bmesh.ops.translate(bm,vec=(cx,cy,cz),verts=bm.verts); return mesh_from(bm,name,group,mat,tint,bevel,seg,uv=uv)
def cyl(p,r0,r1,h,n=24,group='body',mat=PLAIN,tint=(.05,.05,.05),bevel=0,axis='y',name='cyl',seg=1,M=None):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r0,radius2=r1,depth=h); bmesh.ops.translate(bm,vec=(0,0,h/2),verts=bm.verts)
    R={'y':Matrix.Rotation(-math.pi/2,4,'X'),'z':Matrix.Identity(4),'x':Matrix.Rotation(math.pi/2,4,'Y'),'-z':Matrix.Rotation(math.pi,4,'X')}[axis]
    bmesh.ops.transform(bm,matrix=R,verts=bm.verts)
    if M is not None: bmesh.ops.transform(bm,matrix=M,verts=bm.verts)
    bmesh.ops.translate(bm,vec=p,verts=bm.verts); return mesh_from(bm,name,group,mat,tint,bevel,seg)
def plate(poly,y,th,mat=CARB,tint=(1,1,1),holes=(),bevel=.0004,name='plate'):
    """poly in xz plane"""
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'
    for q in (poly,*holes):
        s=cu.splines.new('POLY'); s.points.add(len(q)-1); s.use_cyclic_u=True
        for i,(x,z) in enumerate(q): s.points[i].co=(x,-z,0,1)
    cu.extrude=th/2; ob=bpy.data.objects.new(name,cu); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); bpy.data.objects.remove(ob)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6); bmesh.ops.transform(bm,matrix=Matrix.Rotation(-math.pi/2,4,'X'),verts=bm.verts); bmesh.ops.translate(bm,vec=(0,y,0),verts=bm.verts)
    return mesh_from(bm,name,'body',mat,tint,bevel,1)
mm=.001; ACC=(.95,.28,.05)
# y up, -z forward. motors at +-79.6 mm
MP=79.6
def arm(sx,sz):
    d=Vector((sx,sz)).normalized(); n=Vector((-d.y,d.x)); L=MP*math.sqrt(2); pts=[]
    prof=[(18,11.5),(34,8.6),(60,7.4),(90,7.2),(L-12,8.6),(L-7,13.2)]; a=[(d*u+n*w) for u,w in prof]; tip=[]
    c=d*L
    for k in range(9): t=math.radians(110-220*k/8); tip.append(c+d*(16.2*math.cos(t))+n*(16.2*math.sin(t)))
    b=[(d*u-n*w) for u,w in prof[::-1]]
    return [(p.x*mm,p.y*mm) for p in a+tip+b]
def circ(x,z,r,n=12): return [((x+r*math.cos(2*math.pi*i/n))*mm,(z+r*math.sin(2*math.pi*i/n))*mm) for i in range(n)]
for sx,sz in((1,-1),(-1,-1),(-1,1),(1,1)): plate(arm(sx,sz),0,5.6*mm,bevel=.0005,name='arm')
body=[(-9,-86),(9,-86),(19,-74),(20,-40),(27,-26),(27,26),(20,40),(19,74),(12,86),(-12,86),(-19,74),(-20,40),(-27,26),(-27,-26),(-20,-40),(-19,-74)]
plate([(x*mm,z*mm) for x,z in body],4.2*mm,2.4*mm,holes=[circ(0,0,8),circ(0,58,6)],name='bottom'); plate([(x*mm*.92,z*mm) for x,z in body],-4.0*mm,2.0*mm,name='lower')
top=[(-10,-70),(10,-70),(19,-60),(19,-34),(15,-22),(15,22),(19,34),(19,72),(12,82),(-12,82),(-19,72),(-19,34),(-15,22),(-15,-22),(-19,-34),(-19,-60)]
slots=[[(-9,-14),(-6,-14),(-6,14),(-9,14)],[(9,-14),(9,14),(6,14),(6,-14)],[(-10,40),(-7,40),(-7,62),(-10,62)],[(10,40),(10,62),(7,62),(7,40)]]
plate([(x*mm,z*mm) for x,z in top],31.5*mm,2.4*mm,holes=[[(x*mm,z*mm) for x,z in s] for s in slots],name='top')
for x,z in((-15.2,-56),(15.2,-56),(-15.2,-30),(15.2,-30),(-15.2,34),(15.2,34),(-15.2,70),(15.2,70)):
    cyl((x*mm,5.4*mm,z*mm),2.6*mm,2.6*mm,25*mm,12,mat=METAL,tint=ACC,name='st'); cyl((x*mm,32.6*mm,z*mm),2.7*mm,2.3*mm,1.7*mm,12,mat=METAL,tint=(.12,.12,.13),name='sc')
# stack: esc, fc, vtx
for y,c,s in((9.5,(.03,.035,.03),36),(15.5,(.02,.05,.04),33),(22,(.055,.055,.06),32)):
    box(0,y*mm,0,s*mm,1.7*mm,s*mm,tint=c,bevel=.0002,name='pcb')
    r=np.random.default_rng(int(y)); 
    for i in range(9): box(r.uniform(-12,12)*mm,(y+1.6)*mm,r.uniform(-12,12)*mm,r.uniform(2,7)*mm,1.7*mm,r.uniform(2,7)*mm,tint=(.02,.02,.022) if i%3 else (.5,.42,.25),bevel=.0002,seg=1,name='chip')
for x in(-13,13):
    for z in(-13,13): cyl((x*mm,5*mm,z*mm),1.6*mm,1.6*mm,20*mm,8,mat=METAL,tint=(.55,.55,.57),name='bolt')
box(0,25.5*mm,0,26*mm,4.5*mm,26*mm,tint=(.06,.06,.065),mat=METAL,bevel=.0005,name='vtxheat')
for i in range(6): box((-10+i*4)*mm,28*mm,0,1.2*mm,1.6*mm,24*mm,tint=(.06,.06,.065),mat=METAL,bevel=0,name='fin')
cyl((0,12*mm,37*mm),5*mm,5*mm,20*mm,18,tint=(.02,.02,.022),axis='z',bevel=.0006,name='cap')
# motors
for i,(sx,sz) in enumerate(((1,-1),(-1,-1),(-1,1),(1,1))):
    x,z=sx*MP*mm,sz*MP*mm
    cyl((x,2.8*mm,z),13.8*mm,13.8*mm,3.4*mm,28,mat=METAL,tint=(.045,.045,.05),bevel=.0005,name='mbase'); cyl((x,6.2*mm,z),12.0*mm,12.0*mm,2*mm,28,tint=(.45,.2,.08),mat=METAL,name='wind')
    cyl((x,7.6*mm,z),14.4*mm,14.4*mm,9.2*mm,36,mat=METAL,tint=(.05,.05,.056),bevel=.0006,name='bell'); cyl((x,16.8*mm,z),14.2*mm,9.5*mm,2.6*mm,36,mat=METAL,tint=(.05,.05,.056),name='belltop'); cyl((x,11.4*mm,z),14.55*mm,14.55*mm,1.5*mm,36,mat=METAL,tint=ACC,name='ring')
    for k in range(6): a=2*math.pi*k/6; box(x+11.7*mm*math.cos(a),18.0*mm,z+11.7*mm*math.sin(a),4.6*mm,1.6*mm,2.2*mm,tint=(.008,.008,.008),bevel=0,rot=Matrix.Rotation(-a,4,'Y'),name='slot')
    cyl((x,19*mm,z),2.5*mm,2.5*mm,12*mm,12,mat=METAL,tint=(.6,.6,.62),name='shaft'); 
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=6,radius1=4.6*mm,radius2=4.6*mm,depth=4.5*mm); bmesh.ops.transform(bm,matrix=Matrix.Rotation(-math.pi/2,4,'X'),verts=bm.verts); bmesh.ops.translate(bm,vec=(x,29.2*mm,z),verts=bm.verts); mesh_from(bm,'nut','body',METAL,ACC,.0004,1)
    # wires along the arm
    d=Vector((sx,sz)).normalized(); n=Vector((-d.y,d.x))
    for w in(-3.2,0,3.2):
        q=[d*u+n*w for u in(98,62,30)]; 
        for a,b in zip(q,q[1:]):
            L=(b-a).length*mm; ang=math.atan2(-(b-a).y,(b-a).x); box((a.x+b.x)/2*mm,4.4*mm,(a.y+b.y)/2*mm,L,1.9*mm,2.2*mm,tint=(.015,.015,.016),bevel=.0006,rot=Matrix.Rotation(ang,4,'Y'),seg=1,name='wire')
# battery + strap
box(0,54.5*mm,4*mm,39*mm,41*mm,78*mm,mat=LABEL,tint=(1,1,1),bevel=.0035,seg=3,name='bat',uv='bat'); box(0,33.2*mm,4*mm,30*mm,1.6*mm,60*mm,tint=(.03,.03,.03),bevel=.0002,name='pad')
for z in(-12,22):
    box(0,75.4*mm,z*mm,40.6*mm,1.2*mm,15*mm,tint=(.03,.03,.032),bevel=.0004,name='strapT')
    for s in(-1,1): box(s*20.1*mm,53*mm,z*mm,1.1*mm,45*mm,15*mm,tint=(.03,.03,.032),bevel=.0004,name='strapS')
box(6*mm,76.6*mm,-12*mm,16*mm,1.4*mm,12*mm,tint=(.75,.2,.04),bevel=.0004,name='tag')
# leads and connector at the back
box(0,40*mm,55*mm,16*mm,8*mm,17*mm,tint=(.85,.62,.05),bevel=.0012,name='xt60')
for s,c in((-1,(.55,.02,.02)),(1,(.015,.015,.015))):
    cyl((s*4.5*mm,40*mm,42*mm),2.2*mm,2.2*mm,10*mm,10,tint=c,axis='z',name='lead'); cyl((s*4.5*mm,40*mm,62*mm),2.3*mm,2.3*mm,12*mm,10,tint=c,axis='z',name='lead2'); cyl((s*4.5*mm,12*mm,72*mm),2.3*mm,2.3*mm,29*mm,10,tint=c,name='lead3')
# camera side plates, bumper
for s in(-1,1):
    bm=bmesh.new(); P=[(-90,4),(-88,24),(-76,30),(-58,30),(-58,6),(-70,4)]; v=[bm.verts.new((s*13.6*mm,y*mm,z*mm)) for z,y in P]; f=bm.faces.new(v); r=bmesh.ops.extrude_face_region(bm,geom=[f]); bmesh.ops.translate(bm,vec=(s*2.6*mm,0,0),verts=[e for e in r['geom'] if isinstance(e,bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); mesh_from(bm,'cside','body',PLAIN,(.035,.035,.04),.0008,2)
# antennas + rear tpu + leds
for s in(-1,1):
    M=Matrix.Rotation(-s*math.radians(32),4,'Z')@Matrix.Rotation(math.radians(38),4,'X'); cyl((s*10*mm,30*mm,80*mm),2.0*mm,1.6*mm,46*mm,10,tint=(.02,.02,.02),M=M,name='ant'); e=Vector((s*10*mm,30*mm,80*mm))+M@Vector((0,45*mm,0)); cyl(e,4.2*mm,3.8*mm,20*mm,14,tint=(.03,.03,.032),M=M,bevel=.0012,seg=2,name='anttip')
box(0,18*mm,84*mm,34*mm,24*mm,7*mm,tint=(.75,.19,.03),bevel=.002,name='tpu')
for i in range(6): box((-12.5+i*5)*mm,18*mm,88*mm,3.6*mm,3.6*mm,1.6*mm,tint=(1.0,.05,.03),mat=22,bevel=.0003,seg=1,name='led')
for s in(-1,1): M=Matrix.Rotation(-s*math.radians(58),4,'Z'); cyl((s*8*mm,8*mm,76*mm),.9*mm,.9*mm,62*mm,6,tint=(.02,.02,.02),M=M,name='rx')
# rubber feet
for sx,sz in((1,-1),(-1,-1),(-1,1),(1,1)): cyl((sx*MP*mm,-8*mm,sz*MP*mm),7*mm,9*mm,5.4*mm,16,tint=(.02,.02,.02),bevel=.001,name='foot')
# camera, pivot at origin (placed at 0,17,-74 mm)
box(0,0,2*mm,21*mm,21*mm,17*mm,'cam',mat=METAL,tint=(.05,.05,.055),bevel=.0016,name='camb',seg=3); cyl((0,0,-6.5*mm),8.6*mm,8.6*mm,5*mm,28,'cam',mat=METAL,tint=(.03,.03,.032),axis='-z',bevel=.0005,name='l1'); cyl((0,0,-11.3*mm),7.4*mm,7.0*mm,3.4*mm,28,'cam',mat=METAL,tint=(.09,.09,.1),axis='-z',name='l2'); cyl((0,0,-14.6*mm),5.8*mm,4.6*mm,1.1*mm,28,'cam',mat=23,tint=(.02,.03,.06),axis='-z',name='glass')
box(0,8*mm,-6.8*mm,9*mm,2.2*mm,.8*mm,'cam',tint=(.5,.5,.52),bevel=.0002,name='mark')
# propeller, 3 blades, CCW seen from above, R 64.8mm
R=64.8; bm=bmesh.new(); st=[(6.2,6.5,2.9,40,0),(11,10.5,2.4,38,.6),(18,14.6,1.9,33,1.2),(28,16.4,1.5,26.5,1.4),(38,15.8,1.2,21.5,1.0),(48,13.8,1.0,17.8,.2),(56,11.4,.85,15.6,-.9),(61.5,8.6,.7,14.4,-2.2),(64.8,3.6,.5,13.8,-4.4)]
af=[(.60,.0),(.42,.55),(.10,1.0),(-.20,.85),(-.40,.15),(-.20,-.12),(.10,-.02),(.42,.10)]
for b in range(3):
    th=2*math.pi*b/3; r=Vector((math.cos(th),0,-math.sin(th))); tn=Vector((-math.sin(th),0,-math.cos(th))) # direction of rotation (ccw from top)
    rings=[]
    for y,c,t,tw,sw in st:
        a=math.radians(tw); ce=r*y+tn*sw; rings.append([bm.verts.new((ce+(tn*math.cos(a)+Vector((0,1,0))*math.sin(a))*(-u*c)+(Vector((0,1,0))*math.cos(a)-tn*math.sin(a))*(v*t))*mm) for u,v in af])
    for q0,q1 in zip(rings,rings[1:]):
        for i in range(8): j=(i+1)%8; bm.faces.new((q0[i],q1[i],q1[j],q0[j]))
    bm.faces.new(rings[-1]); bm.faces.new(rings[0][::-1])
bmesh.ops.recalc_face_normals(bm,faces=bm.faces); mesh_from(bm,'blades','prop',24,(.10,.42,.50),0,angle=50)
cyl((0,-3.2*mm,0),6.9*mm,6.7*mm,6.6*mm,24,'prop',mat=24,tint=(.10,.42,.50),bevel=.0006,name='hub')
# ---- evaluate and collect
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); out={}
for g,L in parts.items():
    P=[];N=[];U=[];M_=[];C=[]
    for ob,mat,tint,uv,smooth,angle in L:
        me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); 
        if smooth: 
            me.shade_smooth(); 
            try: me.set_sharp_from_angle(angle=math.radians(angle))
            except Exception as e: print(e)
        me.calc_loop_triangles(); co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); li=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',li); vi=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('vertices',vi)
        nn=np.array([c.vector for c in me.corner_normals],np.float32)[li]; p=co[vi]
        a=np.abs(nn); fa=np.repeat(a.reshape(-1,3,3).mean(1).argmax(1),3)
        if uv=='bat': c=p-np.array([0,.0545,.004],np.float32); sx=np.where(p[:,0]<0,1.,-1.); sz=np.where(nn[:,2]<0,-1.,1.); q=np.where(fa[:,None]==0,np.stack([.5+sx*c[:,2]/.078,(.5-c[:,1]/.041)*.5],1),np.where(fa[:,None]==1,np.stack([c[:,2]/.078+.5,.5+(.5-c[:,0]/.039)*.25],1),np.stack([.5+sz*c[:,0]/.039,.75+(.5-c[:,1]/.041)*.25],1)))
        else: s=.016; q=np.where(fa[:,None]==0,p[:,[2,1]],np.where(fa[:,None]==1,p[:,[0,2]],p[:,[0,1]]))/s; 
        P.append(p);N.append(nn);U.append(q);M_.append(np.full(len(p),mat));C.append(np.tile(np.array(tint,np.float32),(len(p),1)))
    P,N,U,M_,C=map(np.concatenate,(P,N,U,M_,C)); key=np.concatenate([np.round(P*2e5),np.round(N*60),np.round(U*400),M_[:,None],np.round(C*255)],1).astype(np.int32); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); out[g]=dict(P=P[ix],N=N[ix],U=U[ix],M=M_[ix],C=C[ix],I=inv.reshape(-1,3)); print(g,'tris',len(inv)//3,'verts',len(ix),P.min(0).round(3),P.max(0).round(3))
# ambient occlusion
f32=np.ctypeslib.ndpointer(np.float32,flags='C'); L=ctypes.CDLL(os.path.abspath('liblm.so')); ci=ctypes.c_int; cf=ctypes.c_float; L.scene.argtypes=[ci,f32,f32,cf,cf]; L.bake.argtypes=[ci,f32,f32,ci,f32,ci,f32]
def ao(tr,P,N): 
    S=40.; q=np.ascontiguousarray(tr*S,np.float32).reshape(-1,9); L.scene(len(q),q,np.full(len(q),.25,np.float32),-1e6,0.); O=[]
    for sg in(1,-1): f=np.array([1,sg,1],np.float32); q2=np.ascontiguousarray((tr*f)*S,np.float32).reshape(-1,9); L.scene(len(q2),q2,np.full(len(q2),.25,np.float32),-1e6,0.); o=np.zeros((len(P),3),np.float32); L.bake(len(P),np.ascontiguousarray(P*f*S+N*f*.02,np.float32),np.ascontiguousarray(N*f,np.float32),144,np.array([0,1,0,0,1,0],np.float32),2,o); O.append(np.maximum(o[:,0],0))
    return np.clip(O[0]+O[1],0,1)
b=out['body']; b['A']=ao(b['P'][b['I']],b['P'],b['N']); c=out['cam']; c['A']=ao(c['P'][c['I']],c['P'],c['N']); p=out['prop']; p['A']=np.full(len(p['P']),.95)
np.savez('out/drone.npz',**{f'{g}|{k}':v for g,d in out.items() for k,v in d.items()})
