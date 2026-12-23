import numpy as np,json,ctypes,cv2,sys,os
H=np.load('out/H.npy'); N=2048
def hgt(x,z):
    fx,fz=x/2+1024,z/2+1024; i,j=int(fx),int(fz); a,b=fx-i,fz-j; return float((H[j,i]*(1-a)+H[j,i+1]*a)*(1-b)+(H[j+1,i]*(1-a)+H[j+1,i+1]*a)*b)
CONC,DIRT,FLOOR,BRICK,PLAS,STONE,RUST,PAINT,RUBB,WOOD,PLAIN=range(11)
ALB=[.33,.34,.27,.22,.36,.28,.12,.35,.36,.12,.5,.25,.25,.3,.35,.2,.2,.1]+[.3]*10
TILE=[2.6,3.0,3.2,2.2,3.4,3.4,2.2,2.2,2.4,1.9,2.0]+[1.0,2.4]+[1.0]*13
v3=lambda *a: np.array(a,float)
class MB:
    def __init__(s): s.P=[];s.Nn=[];s.UV=[];s.L=[];s.C=[];s.M=[];s.I=[];s.n=0;s.ch=[];s.F=[];s.collide=[]
    def add(s,p,n,uv,mat,tint,lm=None,idx=((0,1,2),(0,2,3)),ao=1.0,flag=0,coll=True):
        p=np.asarray(p,float); k=len(p); s.P.append(p); s.Nn.append(np.broadcast_to(n,(k,3)).astype(float)); s.UV.append(np.asarray(uv,float)); s.M+= [mat]*k; s.C.append(np.tile(np.array([*tint,ao],float),(k,1)))
        s.L.append(np.tile([-1.,0,0],(k,1)) if lm is None else np.asarray(lm,float)); s.F+=[flag]*k
        for t in idx: s.I.append([t[0]+s.n,t[1]+s.n,t[2]+s.n]); s.collide.append(coll)
        s.n+=k
    def chart(s,o,U,V,w,h,n): s.ch.append(dict(o=o,U=U,V=V,w=w,h=h,n=n)); return len(s.ch)-1
    def rect(s,o,U,V,us,vs,solid,mat,tint=(1,1,1),lm=True,off=(0,0),coll=True,flag=0):
        """o + u*U + v*V, normal = UxV. us,vs cut positions, solid[i][j]"""
        n=np.cross(U,V); c=s.chart(o,U,V,us[-1],vs[-1],n) if lm else None; t=TILE[mat]
        for i in range(len(us)-1):
            for j in range(len(vs)-1):
                if not solid[i][j]: continue
                q=[(us[i],vs[j]),(us[i+1],vs[j]),(us[i+1],vs[j+1]),(us[i],vs[j+1])]; p=[o+U*a+V*b for a,b in q]
                s.add(p,n,[((a+off[0])/t,(b+off[1])/t) for a,b in q],mat,tint,None if c is None else [(c,a/us[-1],b/vs[-1]) for a,b in q],coll=coll,flag=flag)
    def grid(s,o,A,B,T,as_,bs,solid,th,mf,mb,ms,tint=(1,1,1),tintb=None,off=(0,0),lm=True):
        """panel in plane A,B with thickness th along T=AxB (front face +T at th, back face at 0)"""
        na,nb=len(as_)-1,len(bs)-1; tb=tintb or tint
        s.rect(o+T*th,A,B,as_,bs,solid,mf,tint,lm,off)
        # back: mirror along A
        am=[as_[-1]-a for a in as_[::-1]]; s.rect(o+A*as_[-1],-A,B,am,bs,[solid[na-1-i] for i in range(na)],mb,tb,lm,off)
        S=lambda i,j: 0<=i<na and 0<=j<nb and solid[i][j]
        for i in range(na):
            for j in range(nb):
                if not solid[i][j]: continue
                a0,a1,b0,b1=as_[i],as_[i+1],bs[j],bs[j+1]
                if not S(i+1,j): s.rect(o+A*a1+B*b0+T*th,-T,B,[0,th],[0,b1-b0],[[1]],ms,tb,lm)
                if not S(i-1,j): s.rect(o+A*a0+B*b0,T,B,[0,th],[0,b1-b0],[[1]],ms,tb,lm)
                if not S(i,j+1): s.rect(o+A*a0+B*b1+T*th,A,-T,[0,a1-a0],[0,th],[[1]],ms,tb,lm)
                if not S(i,j-1): s.rect(o+A*a0+B*b0,A,T,[0,a1-a0],[0,th],[[1]],ms,tb,lm)
    def box(s,c,X,Y,Z,hx,hy,hz,mat,tint=(1,1,1),skip=(),seg=1,ao=1.0,coll=True,off=(0,0),flag=0,lm=False):
        t=TILE[mat] if mat<len(TILE) else 1
        for k,(n,u,v,hn,hu,hv) in enumerate(((X,-Z,Y,hx,hz,hy),(-X,Z,Y,hx,hz,hy),(Y,X,-Z,hy,hx,hz),(-Y,X,Z,hy,hx,hz),(Z,X,Y,hz,hx,hy),(-Z,-X,Y,hz,hx,hy))):
            if k in skip: continue
            o=c+n*hn-u*hu-v*hv; su=max(1,int(np.ceil(2*hu/seg))) if seg!=1 and 2*hu>seg else 1; sv=max(1,int(np.ceil(2*hv/seg))) if seg!=1 and 2*hv>seg else 1
            if lm: s.rect(o,u,v,[0,2*hu],[0,2*hv],[[1]],mat,tint,True,off,coll,flag); continue
            for i in range(su):
                for j in range(sv):
                    q=[(2*hu*(i+a)/su,2*hv*(j+b)/sv) for a,b in((0,0),(1,0),(1,1),(0,1))]; s.add([o+u*a+v*b for a,b in q],n,[((a+off[0])/t,(b+off[1])/t) for a,b in q],mat,tint,ao=ao,coll=coll,flag=flag)
    def beam(s,a,b,w,mat,tint=(1,1,1),h=None,up=None,ends=False,coll=True,flag=0):
        a,b=np.asarray(a,float),np.asarray(b,float); d=b-a; L=np.linalg.norm(d)
        if L<1e-6: return
        d/=L; u=up if up is not None else (v3(0,1,0) if abs(d[1])<.9 else v3(1,0,0)); x=np.cross(u,d); x/=np.linalg.norm(x); y=np.cross(d,x); s.box((a+b)/2,x,y,d,w/2,(h or w)/2,L/2,mat,tint,skip=() if ends else (4,5),coll=coll,flag=flag)
    def tube(s,a,b,r0,r1,seg,mat,tint=(1,1,1),rings=1,inside=False,cap=False,ao=1.0,u0=0,coll=True,a0=0,a1=2*np.pi,flag=0):
        a,b=np.asarray(a,float),np.asarray(b,float); d=b-a; L=np.linalg.norm(d); d/=L; u=v3(1,0,0) if abs(d[0])<.8 else v3(0,0,1); x=np.cross(u,d); x/=np.linalg.norm(x); y=np.cross(d,x); t=TILE[mat] if mat<len(TILE) else 1; sg=-1 if inside else 1
        for k in range(rings):
            f0,f1=k/rings,(k+1)/rings; q0,q1=r0+(r1-r0)*f0,r0+(r1-r0)*f1
            for i in range(seg):
                t0,t1=a0+(a1-a0)*i/seg,a0+(a1-a0)*(i+1)/seg; D0,D1=x*np.cos(t0)+y*np.sin(t0),x*np.cos(t1)+y*np.sin(t1); rr=max(r0,r1)
                p=[a+d*L*f0+D0*q0,a+d*L*f0+D1*q0,a+d*L*f1+D1*q1,a+d*L*f1+D0*q1]; nn=np.array([D0,D1,D1,D0])*sg; uv=[(u0+t0*rr/t,L*f0/t),(u0+t1*rr/t,L*f0/t),(u0+t1*rr/t,L*f1/t),(u0+t0*rr/t,L*f1/t)]
                s.add(p,nn,uv,mat,tint,idx=((0,1,2),(0,2,3)) if not inside else ((0,2,1),(0,3,2)),ao=ao,coll=coll,flag=flag)
        if cap:
            for e,q,sg2 in ((b,r1,1),(a,r0,-1)):
                if q<1e-3: continue
                c=[e]+[e+(x*np.cos(a)+y*np.sin(a))*q for a in np.linspace(0,2*np.pi,seg,endpoint=False)]; s.add(c,d*sg2,[(p@x/t,p@y/t) for p in c],mat,tint,idx=[(0,1+i,1+(i+1)%seg) if sg2>0 else (0,1+(i+1)%seg,1+i) for i in range(seg)],ao=ao,coll=coll,flag=flag)
def xf(yaw,pos):
    c,s=np.cos(yaw),np.sin(yaw); R=np.array([[c,0,s],[0,1,0],[-s,0,c]]); return R,np.asarray(pos,float)
X_,Y_,Z_=v3(1,0,0),v3(0,1,0),v3(0,0,1)
rng=np.random.default_rng(12)
def bando():
    m=MB(); FL=3.5; NF=5; TH=.28; cx=[i*6. for i in range(9)]; cz=[0,16/3,32/3,16.]; CW=.46
    HO={k:[(18.3,5.75,20.9,8.35),(24.4,5.7,29.7,10.3)] for k in range(1,6)}; HO[3]+= [(36.3,-9,41.7,10.35)]; HO[4]+=[(36.3,-9,41.7,10.35)]; HO[5]+=[(6.4,5.7,11.6,10.3)]; HO[2]+=[(42.4,10.9,47.4,15.4)]
    # ground slab
    m.grid(v3(-1.2,-.45,17.2),X_,-Z_,Y_,[0,50.4],[0,18.4],[[1]],.45,FLOOR,FLOOR,CONC)
    for k in range(1,NF+1):
        y=k*FL; xs=sorted({-.35,48.35,*[min(max(h[i],-.35),48.35) for h in HO[k] for i in (0,2)]}); zs=sorted({-.35,16.35,*[min(max(h[i],-.35),16.35) for h in HO[k] for i in (1,3)]})
        sol=[[not any(h[0]<=(xs[i]+xs[i+1])/2<=h[2] and h[1]<=(zs[j]+zs[j+1])/2<=h[3] for h in HO[k]) for j in range(len(zs)-1)] for i in range(len(xs)-1)]
        a=[x+.35 for x in xs]; b=[16.35-z for z in zs[::-1]]; sl=[r[::-1] for r in sol]
        m.grid(v3(-.35,y-TH,16.35),X_,-Z_,Y_,a,b,sl,TH,FLOOR if k<NF else DIRT,DIRT if k%2 else CONC,CONC,off=(k*1.7,k*.9))
    # columns, beams
    for k in range(NF):
        for i,x in enumerate(cx):
            for j,z in enumerate(cz):
                if k==3 and i in(6,7) and j==0: continue
                m.box(v3(x,k*FL+(FL-TH)/2,z),X_,Y_,Z_,CW/2,(FL-TH)/2,CW/2,CONC,skip=(2,3),lm=True,off=(i*1.3+j,k*2.1))
        for j,z in enumerate(cz):
            for i in range(8):
                if k in(2,3) and i==6 and j<2: continue
                m.box(v3(cx[i]+3,(k+1)*FL-TH-.19,z),X_,Y_,Z_,3-CW/2,.19,.15,CONC,skip=(0,1,2),seg=2.0,ao=1,off=(i*3,k))
    # facade walls
    def wall(o,A,T,L,kind,mf,mb,off,Hh=FL-TH):
        if kind=='open': return
        if kind=='par': a,b,s=[0,L],[0,1.05],[[1]]
        elif kind=='win': w=2.2; a=[0,(L-w)/2,(L+w)/2,L]; b=[0,.95,2.55,Hh]; s=[[1,1,1],[1,0,1],[1,1,1]]
        elif kind=='win2': a=[0,.7,2.3,L-2.3,L-.7,L]; b=[0,.95,2.55,Hh]; s=[[1,1,1],[1,0,1],[1,1,1],[1,0,1],[1,1,1]]
        elif kind=='door': w=2.0; a=[0,L/2-w/2,L/2+w/2,L]; b=[0,2.35,Hh]; s=[[1,1],[0,1],[1,1]]
        elif kind=='gap': a=[0,L*.28,L*.72,L]; b=[0,Hh]; s=[[1],[0],[1]]
        elif kind=='broken': a=[0,L*.3,L*.55,L*.8,L]; b=[0,.8,1.7,Hh]; s=[[1,1,1],[1,1,0],[1,0,0],[1,1,0]]
        else: a,b,s=[0,L],[0,Hh],[[1]]
        m.grid(o,A,Y_,T,a,b,s,.2,mf,mb,mb,off=off)
    L=6-CW; kinds=['win','win2','open','par','win','door','gap','broken','full','open']
    F=[['open','door','open','gap','open','open','open','broken'],['win','win2','par','win','open','win','open','gap'],['win2','open','win','par','win','open','open','win'],['par','win','win2','open','win','win','open','open'],['win','open','win','win2','par','open','broken','win']]
    Bk=[['full','win2','door','open','win2','open','win','full'],['win','win','open','win2','par','win2','win','open'],['open','win2','win','win','open','win','par','win'],['win2','par','win','open','win2','win','open','gap'],['win','win2','open','win','win','par','win2','open']]
    for k in range(NF):
        for i in range(8):
            m0=PLAS if (i*7+k*3)%5 else BRICK
            wall(v3(cx[i]+CW/2,k*FL,16-.02),X_,Z_,L,F[k][i],m0,BRICK if (i+k)%3 else DIRT,(i*2.3,k*3.5))
            wall(v3(cx[i+1]-CW/2,k*FL,.02),-X_,-Z_,L,Bk[k][i],m0,BRICK if (i+k)%2 else DIRT,(i*1.9,k*3.5))
        for j in range(3):
            LL=16/3-CW; a=['full','win','full'][j] if k else ['full','door','win'][j]; b=['win','open','win'][j] if k!=1 else ['full','full','gap'][j]
            wall(v3(48-.02,k*FL,cz[j+1]-CW/2),-Z_,X_,LL,b,PLAS,BRICK,(j*4,k*3.5)); wall(v3(.02,k*FL,cz[j]+CW/2),Z_,-X_,LL,a,PLAS,BRICK,(j*3,k*3.5))
        # partitions across, with door holes
        for i,j,kd in ((2,0,'door'),(2,2,'door'),(4,2,'gap'),(5,0,'door'),(5,2,'full' if k%2 else 'door'),(7,2,'door')):
            if k in(0,) and i in(4,5): continue
            m.grid if False else None; wall(v3(cx[i]+.1,k*FL,cz[j]+CW/2),Z_,-X_,16/3-CW,kd,BRICK,PLAS if k%2 else BRICK,(i+j*3.,k*2.))
        # elevator shaft walls (door openings on alternate sides)
        x0,z0,x1,z1=18.1,5.55,21.1,8.55
        wall(v3(x0,k*FL,z0),Z_,-X_,3.0,'full',DIRT,CONC,(1,k)); wall(v3(x1,k*FL,z1),-Z_,X_,3.0,'full' if k in(1,3) else 'gap',DIRT,CONC,(2,k)); wall(v3(x1,k*FL,z0),-X_,-Z_,3.0,'full',DIRT,CONC,(3,k))
        # stairs
        for fl in range(2):
            for q in range(10):
                yy=k*FL+(fl*10+q+.5)*FL/20; xx=(24.75+q*.38) if fl==0 else (28.25-q*.38); zz=6.8 if fl==0 else 9.2; m.box(v3(xx+.0,yy-.09,zz),X_,Y_,Z_,.19,.0875+.06,1.0,CONC,ao=1,skip=(),off=(q,fl))
        m.box(v3(29.1,k*FL+FL/2-.1,8.0),X_,Y_,Z_,.62,.1,2.2,CONC,off=(k,0))
    # roof: parapet, stair house, water tank, column stubs with rebar
    y=NF*FL
    for (o,A,T,L_,a) in ((v3(-.35,y,16.15),X_,Z_,48.7,[0,9,14,30,33,48.7]),(v3(48.35,y,-.15),-X_,-Z_,48.7,[0,12,18,40,43,48.7])): m.grid(o,A,Y_,T,a,[0,.55,.9],[[1,1],[1,0],[1,1],[0,0],[1,1]],.2,PLAS,CONC,CONC)
    for (o,A,T) in ((v3(48.15,y,16.15),-Z_,X_),(v3(-.15,y,-.15),Z_,-X_)): m.grid(o,A,Y_,T,[0,6,8.5,16.3],[0,.9],[[1],[0],[1]],.2,PLAS,CONC,CONC)
    hx0,hx1,hz0,hz1=23.8,30.2,5.2,10.8
    for (o,A,T,L_,kd) in ((v3(hx0,y,hz1),X_,Z_,6.4,'door'),(v3(hx1,y,hz0),-X_,-Z_,6.4,'win'),(v3(hx1,y,hz1),-Z_,X_,5.6,'full'),(v3(hx0,y,hz0),Z_,-X_,5.6,'win')): wall(o,A,T,L_,kd,PLAS,BRICK,(0,0),2.7)
    m.grid(v3(23.4,y+2.7,11.2),X_,-Z_,Y_,[0,7.2],[0,6.4],[[1]],.22,DIRT,CONC,CONC)
    m.tube(v3(14.6,y+.9,3.2),v3(14.6,y+2.7,3.2),1.05,1.05,18,PAINT,(.62,.72,.80),cap=True); 
    for sx,sz in((-.7,-.7),(.7,-.7),(.7,.7),(-.7,.7)): m.beam(v3(14.6+sx,y,3.2+sz),v3(14.6+sx,y+.9,3.2+sz),.1,RUST)
    m.beam(v3(40,y,13.5),v3(40,y+6.5,13.5),.07,RUST); 
    for q in range(5): m.beam(v3(39.3,y+4.6+q*.4,13.5),v3(40.7,y+4.6+q*.4,13.5),.025,RUST,coll=False)
    for i,x in enumerate(cx):
        for j,z in enumerate(cz):
            if (i*5+j*3)%4==0 or j in(1,2) and i in(3,4,5): continue
            hh=.35+.3*((i*3+j)%3); m.box(v3(x,y+hh/2,z),X_,Y_,Z_,CW/2,hh/2,CW/2,CONC,skip=(3,))
            for sx in(-.16,.16):
                for sz in(-.16,.16): t=v3(rng.normal(0,.09),0,rng.normal(0,.09)); m.beam(v3(x+sx,y+hh,z+sz),v3(x+sx,y+hh+.95+rng.uniform(-.2,.35),z+sz)+t,.022,RUST,coll=False)
    # collapsed slab pieces and rubble
    d=v3(.0,-.62,.785); d/=np.linalg.norm(d); up=np.cross(d,X_); m.box(v3(39.0,2*FL+2.0,5.0),X_,-up,d,2.6,.14,3.6,DIRT,seg=1.8); m.box(v3(37.4,3*FL+1.6,2.2),v3(.94,.1,.33),v3(-.1,.99,.05)/1,v3(-.33,0,.94),1.4,.14,1.9,DIRT)
    def rub(cxz,r,n,y0,smax=.5):
        for _ in range(n):
            a=rng.uniform(0,6.28); q=r*np.sqrt(rng.random())*rng.uniform(.4,1); s=rng.uniform(.08,smax)*(1-.5*q/r); Q,_r=np.linalg.qr(rng.normal(size=(3,3))); Q*=np.sign(np.linalg.det(Q)); m.box(v3(cxz[0]+q*np.cos(a),y0+max(0,(1-q/r))*.75*rng.random()+s*.25,cxz[1]+q*np.sin(a)),Q[0],Q[1],Q[2],s,s*rng.uniform(.25,.6),s*rng.uniform(.4,.9),RUBB if rng.random()<.7 else DIRT,ao=1)
        k=9; ring=[v3(cxz[0]+np.cos(a)*r*rng.uniform(.8,1.1),y0+.01,cxz[1]+np.sin(a)*r*rng.uniform(.8,1.1)) for a in np.linspace(0,2*np.pi,k,endpoint=False)]; mid=[(p-v3(cxz[0],y0,cxz[1]))*.5+v3(cxz[0],y0+.42*rng.uniform(.7,1.2),cxz[1]) for p in ring]; c=v3(cxz[0],y0+.72,cxz[1])
        for i in range(k):
            j=(i+1)%k
            for tr in((ring[i],mid[i],mid[j]),(ring[i],mid[j],ring[j]),(mid[i],c,mid[j])): 
                n=np.cross(tr[1]-tr[0],tr[2]-tr[0]); n/=np.linalg.norm(n)+1e-9; n=n if n[1]>0 else -n; m.add(tr,n*.4+v3(0,.6,0),[(p[0]/2.4,p[2]/2.4) for p in tr],RUBB,(1,1,1),idx=((0,1,2),))
    rub((39,4.5),3.2,70,2*FL); rub((39,-1.6),3.8,90,0,.6); rub((9,8),2.0,26,4*FL,.3); rub((-2.6,9),2.4,40,-.25,.4); rub((30,18.6),2.0,30,-.25,.35); rub((45,13),1.9,26,FL,.3)
    return m
def chimney():
    m=MB(); HH=30.0; R0,R1,r0,r1=2.25,1.7,1.72,1.38; seg=28; A=.62  # opening half angle at base (toward +z)
    for k in range(12):
        f0,f1=k/12,(k+1)/12; y0,y1=HH*f0,HH*f1; op=k<1
        for (qa,qb,ins) in ((R0,R1,False),(r0,r1,True)):
            a0,a1=(A,2*np.pi-A) if op else (0,2*np.pi)
            # tube axis up: x=cross(u,d) with u=X -> x=-Z.. angles measured from x axis
            m.tube(v3(0,y0,0),v3(0,y1,0),qa+(qb-qa)*f0,qa+(qb-qa)*f1,seg,BRICK,(.95,.9,.88) if not ins else (.42,.38,.36),inside=ins,a0=a0,a1=a1,u0=k*.13)
    # jambs of the opening
    x=np.cross(X_,Y_); x/=np.linalg.norm(x); y=np.cross(Y_,x)
    for sg in(1,-1):
        D=x*np.cos(A)+y*np.sin(A)*sg; n=np.cross(Y_,D)*(-sg)*-1; o=D*r0; w=R0-r0; p=[o,D*R0,D*(R0+(R1-R0)/12)+Y_*HH/12,D*(r0+(r1-r0)/12)+Y_*HH/12]; n=x*np.sin(A)*1.0-y*np.cos(A)*sg; n/=np.linalg.norm(n); q=np.cross(p[1]-p[0],p[2]-p[0]); m.add(p,n,[(0,0),(.25,0),(.25,1.1),(0,1.1)],BRICK,(1,1,1),idx=((0,1,2),(0,2,3)) if q@n>0 else ((0,2,1),(0,3,2)))
    for i in range(seg): # top ring + lintel
        t0,t1=2*np.pi*i/seg,2*np.pi*(i+1)/seg; D0,D1=x*np.cos(t0)+y*np.sin(t0),x*np.cos(t1)+y*np.sin(t1); m.add([D0*r1+Y_*HH,D0*R1+Y_*HH,D1*R1+Y_*HH,D1*r1+Y_*HH],Y_,[(0,0),(.15,0),(.15,.2),(0,.2)],CONC,(1,1,1),idx=((0,2,1),(0,3,2)) if np.cross(D0*R1-D0*r1,D1*R1-D0*r1)@Y_<0 else ((0,1,2),(0,2,3)))
    n0=8
    for i in range(n0):
        t0,t1=-A+2*A*i/n0,-A+2*A*(i+1)/n0; D0,D1=x*np.cos(t0)+y*np.sin(t0),x*np.cos(t1)+y*np.sin(t1); yy=Y_*HH/12; q0,q1=r0+(r1-r0)/12,R0+(R1-R0)/12; P=[D0*q0+yy,D0*q1+yy,D1*q1+yy,D1*q0+yy]; m.add(P,-Y_,[(0,0),(.2,0),(.2,.2),(0,.2)],BRICK,(1,1,1),idx=((0,1,2),(0,2,3)) if np.cross(P[1]-P[0],P[2]-P[0])@-Y_>0 else ((0,2,1),(0,3,2)))
    for y0 in(6,13,20,27): m.tube(v3(0,y0,0),v3(0,y0+.12,0),R0+(R1-R0)*y0/HH+.05,R0+(R1-R0)*y0/HH+.05,seg,RUST)
    for k in range(48): # ladder rungs on the back
        yy=1+k*.6; r=R0+(R1-R0)*yy/HH; m.beam(-x*(r+.16)-y*.22+Y_*yy,-x*(r+.16)+y*.22+Y_*yy,.03,RUST,coll=False)
    for sg in(-1,1): m.beam(-x*(R0+.16)+y*.22*sg+Y_*1,-x*(R1+.16)+y*.22*sg+Y_*HH,.045,RUST)
    return m
def lattice(m,a,b,w0,w1,n,ch,br,mat,tint,x,y):
    """square lattice mast from a to b, side w0->w1"""
    a,b=np.asarray(a,float),np.asarray(b,float); C=[(-1,-1),(1,-1),(1,1),(-1,1)]; pt=lambda f,c:(a+(b-a)*f)+(x*c[0]+y*c[1])*(w0+(w1-w0)*f)/2
    for c in C: m.beam(pt(0,c),pt(1,c),ch,mat,tint,flag=2)
    for k in range(n):
        f0,f1=k/n,(k+1)/n
        for i in range(4):
            c0,c1=C[i],C[(i+1)%4]; m.beam(pt(f0,c0 if (k+i)%2 else c1),pt(f1,c1 if (k+i)%2 else c0),br,mat,tint,flag=2); m.beam(pt(f1,c0),pt(f1,c1),br,mat,tint,flag=2)
def crane():
    m=MB(); Yl=(1.0,.70,.13); HT=36.0
    m.box(v3(0,.35,0),X_,Y_,Z_,2.4,.6,2.4,CONC,seg=2.4); lattice(m,v3(0,.9,0),v3(0,HT,0),1.5,1.5,22,.16,.075,PAINT,Yl,X_,Z_)
    m.box(v3(0,HT+.35,0),X_,Y_,Z_,.95,.35,.95,PAINT,Yl); m.box(v3(1.55,HT-.7,.9),X_,Y_,Z_,.75,1.0,.7,PAINT,(.92,.92,.95)); 
    top=v3(0,HT+6.2,0); lattice(m,v3(0,HT+.7,0),top,1.1,.25,4,.12,.06,PAINT,Yl,X_,Z_)
    # jib (+x) triangular lattice
    J=38.0; n=24; y0=HT+.9; A=lambda f,k:(v3(1+J*f,y0,-.62),v3(1+J*f,y0,.62),v3(1+J*f,y0+1.15*(1-.35*f),0))[k]
    for k in range(3): m.beam(A(0,k),A(1,k),.11,PAINT,Yl,flag=2)
    for q in range(n):
        f0,f1=q/n,(q+1)/n; fm=(f0+f1)/2
        for a,b in((A(f0,0),A(fm,2)),(A(fm,2),A(f1,0)),(A(f0,1),A(fm,2)),(A(fm,2),A(f1,1)),(A(f0,0),A(f1,1)),(A(f1,0),A(f1,1))): m.beam(a,b,.055,PAINT,Yl,flag=2)
    for f in(.42,.86): m.beam(top,A(f,2),.05,RUST,flag=2)
    lattice(m,v3(-1,y0+.4,0),v3(-12,y0+.4,0),1.1,1.1,7,.12,.06,PAINT,Yl,Y_,Z_); m.beam(top,v3(-11,y0+.95,0),.05,RUST,flag=2)
    for i in range(4): m.box(v3(-9.2-i*.72,y0-.9,0),X_,Y_,Z_,.33,1.2,.75,CONC,off=(i,0))
    tx=24.0; m.box(v3(tx,y0-.25,0),X_,Y_,Z_,.8,.16,.75,PAINT,(.5,.5,.5)); hk=15.0
    for sz in(-.3,.3): m.beam(v3(tx,y0-.4,sz),v3(tx,hk+.5,sz*.5),.035,RUST,flag=2)
    m.box(v3(tx,hk+.2,0),X_,Y_,Z_,.16,.35,.28,PAINT,Yl); 
    # hanging concrete beam pack as a gap target
    for sx in(-1,1): m.beam(v3(tx,hk-.1,0),v3(tx+sx*1.9,hk-2.3,0),.03,RUST,flag=2)
    m.box(v3(tx,hk-2.55,0),X_,Y_,Z_,2.5,.22,.32,CONC)
    return m
def viaduct(c,d,deck,prof):
    """local x along the bridge, z across. arches of half-span a"""
    m=MB(); n=9; pw=3.0; a=6.95; pitch=2*a+pw; L=n*pitch+pw; W=2.6; ys=deck-1.7-a; x0=-L/2; k=14
    def gy(u): return hgt(c[0]+d[0]*u,c[1]+d[1]*u)-deck
    top=0.; spr=-1.7-a
    A=np.linspace(np.pi,0,k+1)
    for i in range(n):
        uc=x0+pw+a+i*pitch
        for z,nz in((W,1),(-W,-1)):   # spandrels
            P=[(uc-a,top)]+[(uc+a,top)]; arc=[(uc+a*np.cos(t),spr+a*np.sin(t)) for t in A]
            for j in range(k):
                p,q=arc[j],arc[j+1]; pp=[(p[0],top),(p[0],p[1]),(q[0],q[1]),(q[0],top)]; V=[v3(u,y,z) for u,y in pp]; m.add(V,v3(0,0,nz),[(u/3.4,y/3.4) for u,y in pp],STONE,(1,1,1),idx=((0,1,2),(0,2,3)) if nz>0 else ((0,2,1),(0,3,2)))
                # voussoir ring, slightly proud
                r=.62; pp=[p,((p[0]-uc)*(1+r/a)+uc,(p[1]-spr)*(1+r/a)+spr),((q[0]-uc)*(1+r/a)+uc,(q[1]-spr)*(1+r/a)+spr),q]; V=[v3(u,y,z+.07*nz) for u,y in pp]; s0,s1=j*a*np.pi/k,(j+1)*a*np.pi/k; m.add(V,v3(0,0,nz),[(s0/1.7,0),(s0/1.7,.3),(s1/1.7,.3),(s1/1.7,0)],CONC,(.92,.88,.80),idx=((0,2,1),(0,3,2)) if nz>0 else ((0,1,2),(0,2,3)))
        for j in range(k): # intrados
            p,q=(uc+a*np.cos(A[j]),spr+a*np.sin(A[j])),(uc+a*np.cos(A[j+1]),spr+a*np.sin(A[j+1])); n0,n1=v3(-np.cos(A[j]),-np.sin(A[j]),0),v3(-np.cos(A[j+1]),-np.sin(A[j+1]),0); s0,s1=j*a*np.pi/k,(j+1)*a*np.pi/k
            m.add([v3(p[0],p[1],-W),v3(p[0],p[1],W),v3(q[0],q[1],W),v3(q[0],q[1],-W)],np.array([n0,n0,n1,n1]),[(0,s0/3.4),(2*W/3.4,s0/3.4),(2*W/3.4,s1/3.4),(0,s1/3.4)],STONE,(1,1,1))
    for i in range(n+1):    # piers, tapered, down to the ground
        up=x0+pw/2+i*pitch; g=min(gy(up+s) for s in(-3,0,3))-3; Hh=spr-g; 
        if Hh<=0: Hh=4; 
        sg=max(1,int(np.ceil(Hh/6.5))); tp=.028
        for q in range(sg):
            y0,y1=spr-Hh*q/sg,spr-Hh*(q+1)/sg; e0,e1=(spr-y0)*tp,(spr-y1)*tp; hx0,hx1,hz0,hz1=pw/2+e0*.55,pw/2+e1*.55,W+e0,W+e1
            for (nx,nz) in((1,0),(-1,0),(0,1),(0,-1)):
                if nx: P=[v3(up+nx*hx1,y1,nx*hz1),v3(up+nx*hx1,y1,-nx*hz1),v3(up+nx*hx0,y0,-nx*hz0),v3(up+nx*hx0,y0,nx*hz0)]; w=hz1
                else: P=[v3(up-nz*hx1,y1,nz*hz1),v3(up+nz*hx1,y1,nz*hz1),v3(up+nz*hx0,y0,nz*hz0),v3(up-nz*hx0,y0,nz*hz0)]; w=hx1
                m.add(P,v3(nx,.02,nz),[(-w/3.4,y1/3.4),(w/3.4,y1/3.4),(w/3.4,y0/3.4),(-w/3.4,y0/3.4)],STONE,(1,1,1))
            if q and q%2==0: pass
        m.box(v3(up,spr+.05,0),X_,Y_,Z_,pw/2+.16,.2,W+.2,CONC,(.92,.88,.80))
        # pier part between arches up to the deck
        for z,nz in((W,1),(-W,-1)):
            P=[v3(up-pw/2,spr,z),v3(up+pw/2,spr,z),v3(up+pw/2,top,z),v3(up-pw/2,top,z)]; m.add(P,v3(0,0,nz),[((up-pw/2)/3.4,spr/3.4),((up+pw/2)/3.4,spr/3.4),((up+pw/2)/3.4,0),((up-pw/2)/3.4,0)],STONE,(1,1,1),idx=((0,1,2),(0,2,3)) if nz>0 else ((0,2,1),(0,3,2)))
    m.box(v3(0,.14,0),X_,Y_,Z_,L/2+6,.16,W+.32,CONC,(.92,.88,.80),seg=8); 
    for z in(-1,1): m.box(v3(0,.72,z*(W+.05)),X_,Y_,Z_,L/2+6,.42,.2,STONE,seg=8); m.box(v3(0,1.19,z*(W+.05)),X_,Y_,Z_,L/2+6,.07,.27,CONC,(.92,.88,.80),seg=10)
    m.box(v3(0,.38,0),X_,Y_,Z_,L/2+6,.12,1.7,RUBB,(.72,.70,.68),seg=8)
    for z in(-.72,.72): m.box(v3(0,.62,z),X_,Y_,Z_,L/2+6,.07,.035,RUST,seg=30)
    for q in range(int((L+12)/.65)): m.box(v3(-L/2-6+.3+q*.65,.51,0),X_,Y_,Z_,.12,.05,1.25,WOOD,skip=(3,),coll=False)
    # tunnel portals at both ends
    for s in(-1,1):
        xe=s*(L/2+6); m.box(v3(xe+s*.6,2.6,0),X_,Y_,Z_,.6,5.2,5.4,STONE,seg=4,skip=()); 
        for j in range(10):
            t0,t1=np.pi*j/10,np.pi*(j+1)/10; q=lambda t:(2.15*np.cos(t),2.6+2.15*np.sin(t)); p0,p1=q(t0),q(t1); P=[v3(xe-s*.02,2.6,0),v3(xe-s*.02,p0[1],p0[0]),v3(xe-s*.02,p1[1],p1[0])]; m.add(P,v3(-s,0,0),[(0,0)]*3,PLAIN,(.012,.012,.012),idx=((0,1,2),) if np.cross(P[1]-P[0],P[2]-P[0])@v3(-s,0,0)>0 else ((0,2,1),),ao=.2)
        P=[v3(xe-s*.02,.3,-2.15),v3(xe-s*.02,.3,2.15),v3(xe-s*.02,2.6,2.15),v3(xe-s*.02,2.6,-2.15)]; m.add(P,v3(-s,0,0),[(0,0)]*4,PLAIN,(.012,.012,.012),idx=((0,1,2),(0,2,3)) if np.cross(P[1]-P[0],P[2]-P[0])@v3(-s,0,0)>0 else ((0,2,1),(0,3,2)),ao=.2)
    return m,L
def pylon():
    m=MB(); G=(.62,.65,.68); HT=27.; 
    lattice(m,v3(0,-.5,0),v3(0,17,0),5.2,1.7,7,.15,.07,PAINT,G,X_,Z_); lattice(m,v3(0,17,0),v3(0,HT,0),1.7,.5,6,.11,.055,PAINT,G,X_,Z_)
    for y,l in((17.2,5.4),(20.6,4.4),(23.8,3.4)):
        for s in(-1,1):
            for z in(-.6,.6): m.beam(v3(0,y,z),v3(s*l,y+.1,0),.075,PAINT,G,flag=2); m.beam(v3(0,y+1.3,z*.7),v3(s*l,y+.1,0),.06,PAINT,G,flag=2)
            m.beam(v3(s*l,y+.1,0),v3(s*l,y-1.15,0),.09,PLAIN,(.35,.22,.16))
    for sx in(-1,1):
        for sz in(-1,1): m.box(v3(sx*2.6,-.2,sz*2.6),X_,Y_,Z_,.45,.5,.45,CONC)
    return m
def turbine():
    m=MB(); w=(.93,.94,.95); m.tube(v3(0,-1,0),v3(0,78,0),2.15,1.25,20,PLAIN,w,rings=9); m.tube(v3(0,-1.5,0),v3(0,.4,0),4.2,3.8,20,CONC,cap=True)
    prof=[(-4.6,1.35,1.5),(-3.6,1.75,1.75),(0,1.9,1.9),(3.2,1.7,1.75),(4.3,1.25,1.35)]; k=14 # nacelle along z
    for (z0,a0,b0),(z1,a1,b1) in zip(prof,prof[1:]):
        for i in range(k):
            t0,t1=2*np.pi*i/k,2*np.pi*(i+1)/k; q=lambda t,a,b:v3(a*np.sign(np.cos(t))*abs(np.cos(t))**.6,79.4+b*np.sign(np.sin(t))*abs(np.sin(t))**.6,0); P=[q(t0,a0,b0)+Z_*z0,q(t1,a0,b0)+Z_*z0,q(t1,a1,b1)+Z_*z1,q(t0,a1,b1)+Z_*z1]; nn=[v3(np.cos(t),np.sin(t),0) for t in(t0,t1,t1,t0)]; m.add(P,np.array(nn),[(0,0),(.2,0),(.2,.5),(0,.5)],PLAIN,w)
    for (z,a,b),s in((prof[0],-1),(prof[-1],1)):
        c=[v3(0,79.4,z)]+[v3(a*np.sign(np.cos(t))*abs(np.cos(t))**.6,79.4+b*np.sign(np.sin(t))*abs(np.sin(t))**.6,z) for t in np.linspace(0,2*np.pi,k,endpoint=False)]; m.add(c,Z_*s,[(0,0)]*(k+1),PLAIN,w,idx=[(0,1+i,1+(i+1)%k) if s>0 else (0,1+(i+1)%k,1+i) for i in range(k)])
    b=MB(); # rotor around origin, axis z, blades in xy
    b.tube(v3(0,0,-.6),v3(0,0,.9),1.35,1.3,16,PLAIN,w); b.tube(v3(0,0,.9),v3(0,0,2.1),1.3,.35,16,PLAIN,w,cap=True)
    st=[(1.0,1.7,1.5,0),(4,1.9,1.4,14),(8,3.1,.85,12),(14,2.7,.6,8),(22,2.0,.42,5),(30,1.4,.28,2.5),(37,.85,.16,1),(40.5,.25,.05,0)]; af=[(.72,0),(.45,.38),(.05,.5),(-.22,.32),(-.28,0),(-.22,-.28),(.05,-.38),(.45,-.18)]
    for q in range(3):
        th=2*np.pi*q/3; r=v3(np.cos(th),np.sin(th),0); tn=v3(-np.sin(th),np.cos(th),0)
        def ring(s):
            y,c,t,tw=s; tw=np.radians(tw); return [r*y+(tn*np.cos(tw)+Z_*np.sin(tw))*(-u*c)+( -tn*np.sin(tw)+Z_*np.cos(tw))*(v*t) for u,v in af]
        for s0,s1 in zip(st,st[1:]):
            R0,R1=ring(s0),ring(s1)
            for i in range(8):
                j=(i+1)%8; P=[R0[i],R0[j],R1[j],R1[i]]; n=np.cross(P[1]-P[0],P[3]-P[0]); n/=np.linalg.norm(n)+1e-9; cc=r*(s0[0]+s1[0])/2; ok=n@((P[0]+P[2])/2-cc)>0; n=n if ok else -n; tint=(.78,.12,.10) if s0[0]>=36 else w; b.add(P,n,[(0,0),(.1,0),(.1,1),(0,1)],PLAIN,tint,idx=((0,1,2),(0,2,3)) if ok else ((0,2,1),(0,3,2)))
    return m,b
