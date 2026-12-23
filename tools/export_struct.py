import sys,os,time; from structures import *; from PIL import Image
f32=np.ctypeslib.ndpointer(np.float32,flags='C'); L=ctypes.CDLL(os.path.abspath('liblm.so')); ci=ctypes.c_int; cf=ctypes.c_float
L.scene.argtypes=[ci,f32,f32,cf,cf]; L.bake.argtypes=[ci,f32,f32,ci,f32,ci,f32]
sky=json.load(open('out/sky.json')); ROT=float(json.load(open('out/world.json')).get('skyrot',0))
W=json.load(open('out/world.json')); SKYROT={'sky0':W['rot'][0],'sky1':W['rot'][1]} if 'rot' in W else {'sky0':0,'sky1':0}
def sund(n):
    s=sky[n]; e=np.radians(max(s['sunEl'],9.5)); a=np.radians(s['sunAz']+SKYROT[n]); return np.array([np.cos(e)*np.sin(a),np.sin(e),-np.cos(e)*np.cos(a)])
def scene(tris,alb,gy,ga): P=np.ascontiguousarray(tris.reshape(-1,9),np.float32); L.scene(len(P),P,np.ascontiguousarray(alb,np.float32),gy,ga)
def bake(P,N,spp,suns,depth): O=np.zeros((len(P),3),np.float32); L.bake(len(P),np.ascontiguousarray(P,np.float32),np.ascontiguousarray(N,np.float32),spp,np.ascontiguousarray(suns,np.float32).ravel(),depth,O); return O
def arr(m): return dict(P=np.vstack(m.P),N=np.vstack(m.Nn),UV=np.vstack(m.UV),L=np.vstack(m.L),C=np.vstack(m.C),M=np.array(m.M),I=np.array(m.I),coll=np.array(m.collide))
out={}; LM=1024
def finish(name,a,sk,sb):
    """sk: per-vertex sky, sb: bounce; lm uv already final in a['uv2'] for charts"""
    o=np.argsort(~a['coll'],kind='stable'); I=a['I'][o]; lm=np.where(a['L'][:,:1]>=0,a['uv2'],np.stack([np.clip(sk,0,1),np.ones(len(sk))],1)); col=np.concatenate([a['C'][:,:3],np.clip(sb,0,1)[:,None]],1)
    out[name]=dict(P=a['P'].astype(np.float32),N=np.concatenate([np.clip(a['N'],-1,1)*127,a['M'][:,None]],1).round().astype(np.int8),T=np.clip(np.round(a['UV']*1024),-32767,32767).astype(np.int16),L=(np.clip(lm,0,1)*65535).round().astype(np.uint16),C=(np.clip(col,0,1)*255).round().astype(np.uint8),I=I.astype(np.uint32),nc=int(a['coll'].sum()))
def world(yaw,pos): return dict(yaw=float(yaw),pos=[float(x) for x in pos])
def main(spp=144):
    t0=time.time(); place={}
    yb=np.radians(12); R,_=xf(yb,[0,0,0]); base=W['sites']['bando']+.42; pb=np.array([250,base,-95])-R@np.array([24,0,8]); place['bando']=[world(yb,pb)]
    loc=lambda x,z:(pb+R@np.array([x,0,z]))
    c=loc(-17,3); place['chimney']=[world(yb+np.radians(25),[c[0],hgt(c[0],c[2])-.15,c[2]])]
    c=loc(63,27.5); place['crane']=[world(yb+np.pi+.02,[c[0],hgt(c[0],c[2]),c[2]])]
    vc,vd=W['viaduct']['c'],W['viaduct']['d']; place['viaduct']=[world(np.arctan2(-vd[1],vd[0]),[vc[0],62,vc[1]])]
    py=[(-470,-250),(-250,-262),(-20,-275),(215,-292),(450,-312),(660,-345)]; place['pylon']=[]
    for i,(x,z) in enumerate(py): q=py[min(i+1,len(py)-1)]; r=py[max(i-1,0)]; an=np.arctan2(-(q[1]-r[1]),q[0]-r[0])+np.pi/2; place['pylon'].append(world(an,[x,min(hgt(x+dx,z+dz) for dx in(-3,3) for dz in(-3,3)),z]))
    tb=[(1000,170,.25),(1092,430,.18),(1185,692,.3)]; place['turb']=[world(-.6+q,[x,hgt(x,z)-.6,z]) for x,z,q in tb]
    suns=np.array([sund('sky0'),sund('sky1')])
    # --- bando + chimney share a scene
    b=arr(bando()); mb=bando.__globals__; 
    global rng; import structures as S; S.rng=np.random.default_rng(12); bm=S.bando(); b=arr(bm)
    alb=np.array(ALB)[b['M'][b['I'][:,0]]]; Rs=suns@R  # suns to local
    scene(b['P'][b['I']],alb,-.45,.13)
    ch=bm.ch; d=5.45
    while True:
        dims=[(int(np.ceil(x['w']*d))+3,int(np.ceil(x['h']*d))+3) for x in ch]; order=sorted(range(len(ch)),key=lambda i:-dims[i][1]); x=y=rowh=0; pos=[None]*len(ch); ok=True
        for i in order:
            w,h=dims[i]
            if x+w>LM: x=0; y+=rowh; rowh=0
            if y+h>LM-4: ok=False; break
            pos[i]=(x,y); x+=w; rowh=max(rowh,h)
        if ok: break
        d*=.97
    print('lightmap density %.2f/m used %.0f%%'%(d,100*(y+rowh)/LM))
    TP=np.zeros((LM,LM,3),np.float32); TN=np.zeros((LM,LM,3),np.float32); cid=np.full((LM,LM),-1,np.int32)
    for i,cc in enumerate(ch):
        (w,h),(x,y)=dims[i],pos[i]; s=np.clip((np.arange(w)-1+.5-.5+.0)/(w-3+1e-9),0,1); s=np.clip((np.arange(w)-1)/(w-3),0,1); t=np.clip((np.arange(h)-1)/(h-3),0,1); e=min(.03/cc['w'],.25); f=min(.03/cc['h'],.25); s=np.clip(s,e,1-e); t=np.clip(t,f,1-f)
        TP[y:y+h,x:x+w]=cc['o']+s[None,:,None]*cc['U']*cc['w']+t[:,None,None]*cc['V']*cc['h']; TN[y:y+h,x:x+w]=cc['n']; cid[y:y+h,x:x+w]=i
    O=bake(TP.reshape(-1,3),TN.reshape(-1,3),spp,Rs,4).reshape(LM,LM,3); bad=O[...,0]<0; print('baked %.0fs'%(time.time()-t0),'inside',bad[cid>=0].mean())
    # chart aware smoothing + dilation
    A=np.where(bad[...,None],0,O); Wt=(~bad).astype(np.float32); 
    acc=np.zeros_like(A); ww=np.zeros_like(Wt)
    for dy in(-1,0,1):
        for dx in(-1,0,1):
            k=[1,.6,.36][abs(dx)+abs(dy)]; r=np.roll(A*Wt[...,None],(dy,dx),(0,1)); w2=np.roll(Wt,(dy,dx),(0,1))*(np.roll(cid,(dy,dx),(0,1))==cid); acc+=k*r*(np.roll(cid,(dy,dx),(0,1))==cid)[...,None]; ww+=k*w2
    A=np.where(ww[...,None]>0,acc/np.maximum(ww,1e-6)[...,None],0); have=ww>0
    for _ in range(40):
        if have.all(): break
        s=np.zeros_like(A); n=np.zeros_like(Wt)
        for dy,dx in((0,1),(1,0),(0,-1),(-1,0)): h2=np.roll(have,(dy,dx),(0,1)); s+=np.roll(A,(dy,dx),(0,1))*h2[...,None]; n+=h2
        f=(~have)&(n>0); A[f]=s[f]/n[f][:,None]; have|=f
    enc=np.sqrt(np.clip(A*np.array([1,1.6,1.6]),0,1)); Image.fromarray((enc*255+.5).astype(np.uint8)).save('../a/lm.webp',quality=88,method=6); print('lm KB',os.path.getsize('../a/lm.webp')//1024,'mean',A[cid>=0].mean(0))
    cv2.imwrite('out/tmp/lm.jpg',(enc*255).astype(np.uint8)[:,:,::-1])
    uv=np.zeros((len(b['P']),2)); q=b['L'][:,0].astype(int); m=q>=0; dm=np.array(dims); ps=np.array(pos); uv[m]=(ps[q[m]]+1.5-.0+b['L'][m][:,1:]*(dm[q[m]]-3))/LM; b['uv2']=uv
    V=bake(b['P'][~m]+b['N'][~m]*.02,b['N'][~m],100,Rs,4); sk=np.ones(len(b['P'])); sb=np.zeros(len(b['P'])); sk[~m]=np.where(V[:,0]<0,.25,V[:,0]); sb[~m]=np.where(V[:,1]<0,.05,V[:,1]*1.6); finish('bando',b,sk,sb)
    def simple(name,m,yaw,gy,ga=.13,extra=None,spp=100):
        a=arr(m); a['uv2']=np.zeros((len(a['P']),2)); tr=a['P'][a['I']]; al=np.array(ALB)[a['M'][a['I'][:,0]]]
        if extra is not None: tr=np.concatenate([tr,extra]); al=np.r_[al,np.full(len(extra),.12)]
        RR,_=xf(yaw,[0,0,0]); scene(tr,al,gy,ga); V=bake(a['P']+a['N']*.03,a['N'],spp,suns@RR,3); finish(name,a,np.where(V[:,0]<0,.4,V[:,0]),np.where(V[:,1]<0,.05,V[:,1]*1.6)); print(name,'sky mean %.2f'%V[V[:,0]>=0,0].mean())
    simple('chimney',chimney(),place['chimney'][0]['yaw'],0); simple('crane',crane(),place['crane'][0]['yaw'],0)
    g=np.arange(-170,171,5.); T=[]; yaw=place['viaduct'][0]['yaw']; RR,_=xf(yaw,[0,0,0]); GH=np.array([[hgt(*( (np.array([vc[0],0,vc[1]])+RR@np.array([x,0,z]))[[0,2]] ))-62 for z in g] for x in g]); Pg=lambda i,j:(g[i],GH[i,j],g[j])
    for i in range(len(g)-1):
        for j in range(len(g)-1): T+= [[Pg(i,j),Pg(i,j+1),Pg(i+1,j+1)],[Pg(i,j),Pg(i+1,j+1),Pg(i+1,j)]]
    simple('viaduct',viaduct(vc,vd,62.,None)[0],yaw,-90,extra=np.array(T)); simple('pylon',pylon(),place['pylon'][0]['yaw'],0); t,r=turbine(); simple('turb',t,place['turb'][0]['yaw'],0); simple('rotor',r,0,-80)
    # wires between pylons: attachment points in pylon local coords
    wires=[]
    for i in range(len(py)-1):
        for (y,l) in((17.2,5.4),(20.6,4.4),(23.8,3.4)):
            for s in(-1,1):
                e=[]
                for k in(i,i+1): w=place['pylon'][k]; RQ,_=xf(w['yaw'],[0,0,0]); e.append(np.array(w['pos'])+RQ@np.array([s*l,y-1.15,0]))
                wires.append([e[0].round(2).tolist(),e[1].round(2).tolist()])
    np.savez('out/struct.npz',**{f'{n}|{k}':v for n,d in out.items() for k,v in d.items()}); json.dump(dict(place=place,wires=wires),open('out/place.json','w')); print({n:(len(d['P']),len(d['I'])) for n,d in out.items()},'%.0fs'%(time.time()-t0))
if __name__=='__main__': main(int(sys.argv[1]) if len(sys.argv)>1 else 144)
