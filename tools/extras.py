from structures import *
EM=22
def gate():
    m=MB(); w,h=1.25,2.35; y0=.28; O=(1.0,.36,.06); WT=(.93,.93,.92)
    for s in(-1,1): m.beam(v3(s*(w+.42),0,0),v3(s*(w+.42),y0+h+.45,0),.045,PLAIN,(.12,.12,.13)); m.beam(v3(s*(w+.42),.03,-.55),v3(s*(w+.42),.03,.55),.06,PLAIN,(.12,.12,.13)); m.beam(v3(s*w,y0-.05,0),v3(s*w,y0+h,0),.04,PLAIN,(.12,.12,.13))
    m.beam(v3(-w-.42,y0+h+.45,0),v3(w+.42,y0+h+.45,0),.045,PLAIN,(.12,.12,.13))
    def cloth(x0,y0_,x1,y1,c):
        for sg in(1,-1): p=[v3(x0,y0_,.012*sg),v3(x1,y0_,.012*sg),v3(x1,y1,.012*sg),v3(x0,y1,.012*sg)]; m.add(p,Z_*sg,[(x0*.5,y0_*.5),(x1*.5,y0_*.5),(x1*.5,y1*.5),(x0*.5,y1*.5)],PLAIN,c,idx=((0,1,2),(0,2,3)) if sg>0 else ((0,2,1),(0,3,2)))
    for s in(-1,1):
        a,b=sorted((s*(w+.02),s*(w+.41)))
        for k in range(4): cloth(a,y0+k*(h+.0)/4,b,y0+(k+1)*h/4,O if k%2==0 else WT)
    for k in range(6): cloth(-w-.41+k*(2*w+.82)/6,y0+h+.02,-w-.41+(k+1)*(2*w+.82)/6,y0+h+.43,O if k%2==0 else WT)
    for s in(-1,1): m.beam(v3(s*(w-.045),y0,0),v3(s*(w-.045),y0+h,0),.085,EM,(1,1,1),ends=True)
    m.beam(v3(-w+.045,y0+h-.045,0),v3(w-.045,y0+h-.045,0),.085,EM,(1,1,1),ends=True)
    return m
def flag():
    m=MB(); m.beam(v3(0,0,0),v3(0,4.2,0),.05,PLAIN,(.15,.15,.16)); m.tube(v3(0,.0,0),v3(0,.06,0),.32,.3,14,PLAIN,(.1,.1,.1),cap=True); n=8
    for k in range(n):
        y0,y1=.75+k*3.4/n,.75+(k+1)*3.4/n; f=lambda y:.72*np.sin(np.pi*min(1,(y-.55)/3.75))**.55; z=lambda y:.10*np.sin(y*2.4)
        for sg in(1,-1): p=[v3(.03,y0,0),v3(.03+f(y0),y0,z(y0)),v3(.03+f(y1),y1,z(y1)),v3(.03,y1,0)]; p=[q+Z_*.004*sg for q in p]; m.add(p,Z_*sg,[(0,y0*.5),(.35,y0*.5),(.35,y1*.5),(0,y1*.5)],PLAIN,(.95,.30,.05) if k%3 else (.95,.95,.94),idx=((0,1,2),(0,2,3)) if sg>0 else ((0,2,1),(0,3,2)))
    return m
def container(open2=True,mat=12,tint=(1,1,1)):
    m=MB(); L,w,h=6.06,2.44,2.59; t=.05
    def wall(o,A,B,T,la,lb,ti=(.8,.8,.8)): m.grid(o,A,B,T,[0,la],[0,lb],[[1]],t,mat,mat,PAINT if mat==PAINT else mat,tint,tuple(np.array(tint)*np.array(ti)),lm=False)
    wall(v3(-L/2,.14,w/2-t),X_,Y_,Z_,L,h-.14); wall(v3(L/2,.14,-w/2+t),-X_,Y_,-Z_,L,h-.14); m.grid(v3(-L/2,h-t,w/2),X_,-Z_,Y_,[0,L],[0,w],[[1]],t,mat,mat,mat,tint,lm=False); m.grid(v3(-L/2,.08,w/2),X_,-Z_,Y_,[0,L],[0,w],[[1]],.07,WOOD,RUST,RUST,lm=False)
    for x in(-L/2,L/2):
        for z in(-w/2,w/2): m.beam(v3(x,0,z*.97),v3(x,h,z*.97),.13,RUST,(.8,.8,.8))
        m.beam(v3(x,h-.06,-w/2),v3(x,h-.06,w/2),.11,RUST,(.8,.8,.8)); m.beam(v3(x,.07,-w/2),v3(x,.07,w/2),.12,RUST,(.8,.8,.8))
    for sx in((1,-1) if open2 else (1,)):
        for sz in(1,-1):
            a=np.radians(108); d=v3(np.cos(a-np.pi/2)*sx*-1*-1,0,np.sin(a-np.pi/2)*sz); d=v3(sx*np.sin(a)*1.0,0,sz*(-np.cos(a)))
            o=v3(sx*L/2,.16,sz*(w/2-.02)); c=o+d*(w/4)+Y_*(h-.3)/2; n=np.cross(d,Y_); m.box(c,d,Y_,n,w/4,(h-.3)/2,.028,mat,tint)
            for q in(.35,.75): m.beam(o+d*(w/2*q)+n*.05,o+d*(w/2*q)+Y_*(h-.3)+n*.05,.03,RUST)
    if not open2: wall(v3(-L/2+t,.14,-w/2),Z_,Y_,-X_,w,h-.14)
    return m
def pipe():
    m=MB(); L=2.6; m.tube(v3(-L/2,1.05,0),v3(L/2,1.05,0),1.05,1.05,26,CONC,rings=2); m.tube(v3(-L/2,1.05,0),v3(L/2,1.05,0),.88,.88,26,DIRT,rings=2,inside=True,tint=(.75,.75,.73))
    for s in(-1,1):
        for i in range(26): t0,t1=2*np.pi*i/26,2*np.pi*(i+1)/26; f=lambda t,r:v3(s*L/2,1.05+r*np.sin(t),r*np.cos(t)); P=[f(t0,.88),f(t0,1.05),f(t1,1.05),f(t1,.88)]; m.add(P,X_*s,[(0,0),(.1,0),(.1,.1),(0,.1)],CONC,(1,1,1),idx=((0,1,2),(0,2,3)) if np.cross(P[1]-P[0],P[2]-P[0])@(X_*s)>0 else ((0,2,1),(0,3,2)))
    return m
def stand():
    m=MB(); 
    for k in range(5): m.box(v3(0,.36,-.28+k*.14),X_,Y_,Z_,.38,.012,.066,WOOD,(1.5,1.4,1.25),off=(0,k*.31))
    for s in(-1,1):
        for k in range(3): m.box(v3(s*.36,.06+k*.115,0),X_,Y_,Z_,.012,.05,.34,WOOD,(1.35,1.25,1.1),off=(k*.4,.2)); m.box(v3(0,.06+k*.115,s*.33),X_,Y_,Z_,.35,.05,.012,WOOD,(1.35,1.25,1.1),off=(k*.3,.7))
    m.tube(v3(0,.372,0),v3(0,.378,0),.33,.33,32,PLAIN,(.95,.32,.05),cap=True); m.tube(v3(0,.378,0),v3(0,.380,0),.27,.27,32,PLAIN,(.05,.12,.30),cap=True)
    for a,b in(((-.09,-.13),(-.09,.13)),((.09,-.13),(.09,.13)),((-.09,0),(.09,0))): m.beam(v3(a[0],.381,a[1]),v3(b[0],.381,b[1]),.045,PLAIN,(.95,.95,.95),h=.002,coll=False)
    return m
