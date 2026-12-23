import ctypes,numpy as np,os
L=ctypes.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'librast.so'))
f32=np.ctypeslib.ndpointer(np.float32,flags='C'); i64=np.ctypeslib.ndpointer(np.int64,flags='C'); i32=np.ctypeslib.ndpointer(np.int32,flags='C'); u8=np.ctypeslib.ndpointer(np.uint8,flags='C')
ci=ctypes.c_int; cf=ctypes.c_float; cl=ctypes.c_int64
L.rast.argtypes=[ci,ci,f32,i64,cl,ci,f32,i32,f32,f32,ctypes.c_void_p,ci,ci]
L.shade.argtypes=[ci,i32,f32,ci,cl,i64,f32,f32,f32,u8,ci,ci,f32,f32,f32,f32]
L.voxarea.argtypes=[cl,i64,f32,f32,cf,ci,ci,ci,f32]
L.voxvis.argtypes=[ci,ci,ci,f32,cf,cf,ci,f32,f32,f32]
L.sample3.argtypes=[ci,f32,ctypes.c_void_p,f32,cf,ci,ci,ci,f32,f32]
def cont(a,t): return np.ascontiguousarray(a,dtype=t)
class Scene:
    """parts: list of (P,N,U,I,texRGB)"""
    def __init__(s,parts,masks=None):
        s.p=[]; b=0; s.mk=masks or [None]*len(parts)
        for P,N,U,I,t in parts: s.p.append((cont(P,np.float32),cont(N,np.float32),cont(U,np.float32),cont(I,np.int64),cont(t,np.uint8),b)); b+=len(I)
        s.vox=None
    def ao(s,vs=0.1,k=0.55,skip=()):
        lo=np.min([p[0].min(0) for p in s.p],0)-vs*2; hi=np.max([p[0].max(0) for p in s.p],0)+vs*2
        n=np.ceil((hi-lo)/vs).astype(int); G=np.zeros(int(n.prod()),np.float32); o=lo.astype(np.float32)
        for i,p in enumerate(s.p):
            if i in skip: continue
            L.voxarea(len(p[3]),p[3],p[0],o,vs,int(n[0]),int(n[1]),int(n[2]),G)
        # hemisphere directions
        m=40; i=np.arange(m)+.5; y=1-i/m*1.0; r=np.sqrt(1-y*y); ph=i*2.399963; D=np.stack([r*np.cos(ph),y,r*np.sin(ph)],1).astype(np.float32); W=(y+.25); W=(W/W.sum()).astype(np.float32)
        O=np.zeros_like(G); L.voxvis(int(n[0]),int(n[1]),int(n[2]),G,vs,k,m,D,W,O); s.vox=(o,vs,n,O,G)
    def aoat(s,P):
        P=cont(P,np.float32); R=np.ones(len(P),np.float32); o,vs,n,O,G=s.vox; L.sample3(len(P),P,None,o,vs,int(n[0]),int(n[1]),int(n[2]),O,R); return R
    def render(s,right,up,fwd,center,hw,hh,W,H,ss=4,subset=None):
        """ortho view: image x along right, y down along -up, looking along fwd. returns rgb(linear, premult avg /alpha), alpha, normal, ao, depth"""
        w,h=W*ss,H*ss; Z=np.full(w*h,1e9,np.float32); ID=np.full(w*h,-1,np.int32); B=np.zeros(2*w*h,np.float32)
        R=np.stack([np.asarray(right)*(w/2/hw),-np.asarray(up)*(h/2/hh),np.asarray(fwd)]).astype(np.float32); c=np.asarray(center,np.float32)
        for i,p in enumerate(s.p):
            I=p[3] if subset is None else subset[i]
            if I is None or len(I)==0: continue
            Q=(p[0]-c)@R.T; Q[:,0]+=w/2; Q[:,1]+=h/2
            mk=s.mk[i]; L.rast(w,h,cont(Q,np.float32),cont(I,np.int64),len(I),p[5],Z,ID,B,p[2],None if mk is None else mk.ctypes.data,1 if mk is None else mk.shape[1],1 if mk is None else mk.shape[0])
        C=np.zeros(3*w*h,np.float32); N=np.zeros(3*w*h,np.float32); Pw=np.zeros(3*w*h,np.float32); vd=np.asarray(fwd,np.float32)
        for i,p in enumerate(s.p):
            I=p[3] if subset is None else subset[i]
            if I is None or len(I)==0: continue
            t=p[4]; L.shade(w*h,ID,B,p[5],len(I),cont(I,np.int64),p[0],p[1],p[2],t,t.shape[1],t.shape[0],vd,C,N,Pw)
        A=np.zeros(w*h,np.float32)
        if s.vox is not None:
            o,vs,n,O,G=s.vox; L.sample3(w*h,Pw,ID.ctypes.data,o,vs,int(n[0]),int(n[1]),int(n[2]),O,A)
        m=(ID>=0).astype(np.float32)
        ds=lambda a,ch: a.reshape(H,ss,W,ss,ch).mean((1,3))
        al=ds(m,1); e=1/np.maximum(al,1e-6)
        Zm=np.where(ID>=0,Z,0)
        return ds(C,3)*e, al[...,0], ds(N,3)*e, (ds(A,1)*e)[...,0], (ds(Zm,1)*e)[...,0]
