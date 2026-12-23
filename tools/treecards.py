# Near trees, second version: leaf sprays cut out of the real leaf geometry (whole leaves only, ragged outline) on many small cards
import sys; sys.path[:0]=['.']
from treebake import *
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
T=8
# species: half size of a spray in metres (along the twig, across), wanted cover, clusters near/middle, share of crossing cards in the middle distance
SP={'fir':dict(h=(.62,.50),cov=.50,K0=620,K1=300,x1=.75),'pine':dict(h=(.72,.62),cov=.46,K0=560,K1=290,x1=.75),
    'leaf':dict(h=(.78,.78),cov=.50,K0=1050,K1=880,x1=.12,s1=1.04,v=(.58,1.12)),'leaf2':dict(h=(.62,.62),cov=.48,K0=520,K1=420,x1=.18,s1=1.06,v=(.60,1.12)),'bush':dict(h=(.40,.40),cov=.40,K0=170,K1=100,x1=.30,dz=1.0,s1=1.1,v=(.55,1.1))}
KS={'fir_b':.82,'fir_s':.62,'pine_c':.9}
def comps(P,I):
    g=coo_matrix((np.ones(len(I)*2,np.int8),(np.r_[I[:,0],I[:,1]],np.r_[I[:,1],I[:,2]])),shape=(len(P),len(P))); nc,lb=connected_components(g,directed=False)
    cn=np.bincount(lb,minlength=nc); c=np.stack([np.bincount(lb,P[:,j],minlength=nc)/np.maximum(cn,1) for j in range(3)],1); return lb,c
def frame(sp,m,cen,rad,rng):
    q=(m-cen)/rad
    if sp in('fir','pine'):
        e1=np.array([m[0]-0,0,m[2]-0]); e1/=np.linalg.norm(e1)+1e-6; e1=e1+np.array([0,.10 if sp=='pine' else -.06,0]); e1/=np.linalg.norm(e1); e3=np.array([0,1.,0])-e1*e1[1]; e3/=np.linalg.norm(e3); return e1,np.cross(e3,e1),e3
    n=q/(np.linalg.norm(q)+1e-6)+rng.normal(size=3)*.28; n/=np.linalg.norm(n); up=np.array([0,1.,0])+rng.normal(size=3)*.35; e1=up-n*(up@n); e1/=np.linalg.norm(e1)+1e-6; return e1,np.cross(n,e1),n
def tiles2(sp,s,parts,fol,cen,rad,scale):
    """eight sprays seen from the front and from the side"""
    k=SP[sp]; rng=np.random.default_rng(4); h1,h2=k['h']; h3=h1*k.get('dz',.5)
    P2=[];F2=[];M2=[];C=[];TR=[]
    for p,f,mk in zip(parts,fol,MASK):
        P,N,U,I,tx=p; lb,c=comps(P,I); tc=lb[I[:,0]]
        if f:
            # three shades of leaf, picked per leaf group
            w=c+.07*np.sin(c[:,[1,2,0]]*9.); sid=np.floor(w/(h1*.30)).astype(np.int64); key=sid[:,0]*73856093^sid[:,1]*19349663^sid[:,2]*83492791; g=(key%997)/997.; sh=(np.random.default_rng(2).random(len(c))*.55+g*.45); gr=np.digitize(sh,[.34,.67])
            for j,b in enumerate(((.56,.62,.62),(.98,1,1),(1.42,1.36,1.10))):
                t2=(l2s(np.clip(s2l(tx.astype(np.float32)/255)*np.array(b),0,1))*255+.5).astype(np.uint8); ii=I[gr[tc]==j]; P2.append((P,N,U,ii,t2)); F2.append(1); M2.append(mk); C.append((c,key)); TR.append(lb[ii[:,0]])
        else:
            sz=np.zeros((len(c),3)); lo=np.full((len(c),3),1e9); hi=-lo
            for a in range(3): np.minimum.at(lo[:,a],lb,P[:,a]); np.maximum.at(hi[:,a],lb,P[:,a])
            small=(np.linalg.norm(hi-lo,axis=1)<h1*1.3) if sp in('leaf','leaf2','bush') else np.zeros(len(c),bool); ii=I[small[tc]]; P2.append((P,N,U,ii,tx)); F2.append(0); M2.append(mk); C.append((c,None)); TR.append(lb[ii[:,0]] if len(ii) else np.zeros(0,int))
    S2=Scene(P2,M2); S2.vox=s.vox
    allc=np.vstack([c for (c,key),f in zip(C,F2) if f][::3]); q=(allc-cen)/rad; r=np.linalg.norm(q,axis=1); shell=allc[(r>.55)&(r<1.0)&(q[:,1]>-.75)]
    out=[]
    for t in range(110):
        m=shell[rng.integers(len(shell))]; e1,e2,e3=frame(sp,m,cen,rad,rng); R=np.stack([e1,e2,e3],1); H=np.array([h1,h2,h3]); lim=1.0; keepk=1.0
        for it in range(6):
            sub=[]
            for (c,key),f,tr,p in zip(C,F2,TR,P2):
                d=(c-m)@R/H; rr=np.sqrt((d[:,0]*1.0)**2+(d[:,1]*1.0)**2)
                if f: a=((key*2654435761)%4093)/4093.; ok=(rr+(a-.5)*.46<.88*lim)&(np.abs(d[:,2])+(a-.5)*.3<.72)&(((key*40503)%1009)/1009.<keepk)
                else: ok=(rr<.62*lim)&(np.abs(d[:,2])<.8)
                ix=p[3]; mm=ok[tr]
                if mm.any():
                    # drop whole leaves that would be cut by the edge of the picture
                    ii=ix[mm]; tt=tr[mm]; v=((p[0][ii.reshape(-1)]-m)@R/H); bad=np.zeros(len(c),bool); bad[np.repeat(tt,3)[(np.abs(v)>.985).any(1)]]=True; ii=ii[~bad[tt]]; sub.append(ii)
                else: sub.append(ix[:0])
            nt=sum(len(x) for x in sub)
            if nt<(8 if sp=='bush' else 40): break
            a=S2.render(e2,e1,-e3,m,h2,h1,64,64,ss=6,subset=sub)[1]; cv=float((a).mean())
            if cv>k['cov']*1.10: keepk*=max(.45,k['cov']/cv)
            else: break
        if nt<(8 if sp=='bush' else 40) or cv<k['cov']*(.62 if t<60 else .45): continue
        if t>=60 and len(out)>=T+4: break
        yy,xx=np.mgrid[0:64,0:64]; cx,cy=(a*xx).sum()/a.sum(),(a*yy).sum()/a.sum(); off=np.hypot(cx-31.5,cy-31.5)/32; edge=np.abs(np.diff((a>.5).astype(int),axis=0)).sum()+np.abs(np.diff((a>.5).astype(int),axis=1)).sum()
        out.append((abs(cv-k['cov'])*2+off*1.2-edge/2600.,t,m,(e1,e2,e3),sub,cv))
    out.sort(key=lambda x:x[0]); out=out[:T]; print('  ',sp,'sprays',[round(o[5],2) for o in out],flush=True)
    at=np.zeros((1024,1024,4),np.float32)
    for i,(sc,t,m,(e1,e2,e3),sub,cv) in enumerate(out):
        for side in (0,1):
            if not side: C_,a,N,O,D=S2.render(e2,e1,-e3,m,h2,h1,256,256,ss=6,subset=sub)
            else: C_,a,N,O,D=S2.render(e1,e3,e2,m,h1,h3,256,128,ss=6,subset=sub)
            ok=a>.3; o=O/np.maximum(np.percentile(O[ok],90),1e-3); dd=np.clip((D-np.percentile(D[ok],4))/(np.percentile(D[ok],96)-np.percentile(D[ok],4)+1e-3),0,1); col=C_*((.34+.66*np.clip(o,0,1.15))*(1-.56*dd**1.15))[...,None]
            # leaves turned edge-on to the light read darker: a little of the real shape
            if side: n=np.abs(N@e2)
            else: n=np.abs(N@e3)
            col=col*(.80+.28*np.clip(n,0,1))[...,None]; col=dilate(col.astype(np.float32),a.astype(np.float32)); r=np.dstack([col,a]).astype(np.float32)
            if not side: at[(i//4)*256:(i//4)*256+256,(i%4)*256:(i%4)*256+256]=r
            else: at[512+(i//4)*128:512+(i//4)*128+128,(i%4)*256:(i%4)*256+256]=r
    np.save(f'out/cards2_{sp}.npy',at[:768])
def tube(ring,sides,cap=True):
    """ring: list of (centre, radius); returns vertices, normals, faces of a tapering tube"""
    C=np.array([r[0] for r in ring],float); R=np.array([r[1] for r in ring],float); n=len(C); T_=np.gradient(C,axis=0); T_/=np.linalg.norm(T_,axis=1,keepdims=True)+1e-9
    a=np.cross(T_[0],[0,0,1.] if abs(T_[0][2])<.8 else [1.,0,0]); a/=np.linalg.norm(a); V=[];N=[]
    for k in range(n):
        a=a-T_[k]*(a@T_[k]); a/=np.linalg.norm(a)+1e-9; b=np.cross(T_[k],a); th=np.arange(sides)/sides*2*np.pi; d=np.cos(th)[:,None]*a+np.sin(th)[:,None]*b; V.append(C[k]+d*R[k]); N.append(d)
    F=[]
    for k in range(n-1):
        for q in range(sides):
            x,y=k*sides+q,k*sides+(q+1)%sides; F+=[[x,y,x+sides],[y,y+sides,x+sides]]
    V=np.vstack(V);N=np.vstack(N);F=np.array(F)
    # outward faces
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); fl=(fn*N[F[:,0]]).sum(1)<0; F[fl]=F[fl][:,::-1]; return V,N,F
def deci(u,tri,target,cell):
    """weld to a grid, then collapse edges; keeps limbs that a plain collapse loses"""
    for _ in range(9):
        kk=np.round(u/cell).astype(np.int64); _,i2=np.unique(kk,axis=0,return_inverse=True); i2=i2.reshape(-1); cn=np.bincount(i2); cp=np.stack([np.bincount(i2,u[:,j])/cn for j in range(3)],1); f=i2[tri]; f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]; sf=np.sort(f,1); _,ix=np.unique(sf,axis=0,return_index=True); f=f[np.sort(ix)]
        if len(f)<=target: v2,f2=cp,f; break
        v2,f2=fs.simplify(cp.astype(np.float32),f.astype(np.int32),target_count=target,agg=3)
        if len(f2)<=target*1.35: break
        cell*=1.45
    f2=np.asarray(f2); f2=f2[(f2[:,0]!=f2[:,1])&(f2[:,1]!=f2[:,2])&(f2[:,0]!=f2[:,2])]; used,iv=np.unique(f2,return_inverse=True); v2=np.asarray(v2)[used]; f2=iv.reshape(-1,3); fn=np.cross(v2[f2[:,1]]-v2[f2[:,0]],v2[f2[:,2]]-v2[f2[:,0]]); vn=np.zeros_like(v2)
    for j in range(3): np.add.at(vn,f2[:,j],fn)
    vn/=np.maximum(np.linalg.norm(vn,axis=1,keepdims=True),1e-9); return v2+vn*min(cell*.32,.09),vn,f2
_BK={}
def bark(parts,fol,s,sp,lod):
    con=sp in('fir','pine'); L=[]
    if 'c' not in _BK:
        cc=[]
        for p,f in zip(parts,fol):
            if f: continue
            P,I=p[0],p[3]; u,inv=np.unique(np.round(P,4),axis=0,return_inverse=True); inv=inv.reshape(-1); tri=inv[I]; tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,0]!=tri[:,2])]; lb,c=comps(u,tri); tl=lb[tri[:,0]]; ta=.5*np.linalg.norm(np.cross(u[tri[:,1]]-u[tri[:,0]],u[tri[:,2]]-u[tri[:,0]]),axis=1); ca=np.bincount(tl,ta,minlength=len(c))
            for k in np.argsort(-ca)[:150]:
                m=tl==k
                if m.sum()<6: continue
                t=tri[m]; us,iv=np.unique(t,return_inverse=True); cc.append((ca[k],u[us],iv.reshape(-1,3)))
        cc.sort(key=lambda x:-x[0]); _BK['c']=cc
    cc=_BK['c']; tr=max(range(min(12,len(cc))),key=lambda i:-cc[i][1][:,1].min()*50+cc[i][0]) if sp!='bush' else -1; VP=[];VN=[];VF=[];base=0
    def put(v,n,f):
        nonlocal base
        VP.append(v);VN.append(n);VF.append(f+base);base+=len(v)
    if sp!='bush':
        a,u,t=cc[tr]
        if con:
            ys=np.r_[u[:,1].min(),.25,.7,np.linspace(1.6,u[:,1].max()-.15,13 if lod==0 else 6)]; ring=[]
            for y in ys:
                w=.18 if y<1 else .4; q=u[np.abs(u[:,1]-y)<w]
                if len(q)<12: continue
                c=np.array([np.median(q[:,0]),y,np.median(q[:,2])]); ring.append((c,max(.012,float(np.percentile(np.hypot(q[:,0]-c[0],q[:,2]-c[2]),62)))))
            put(*tube(ring,8 if lod==0 else 5))
        else: put(*deci(u,t,(900 if sp=='leaf' else 420) if lod==0 else (260 if sp=='leaf' else 130),.07 if sp=='leaf' else .035))
    nb={'fir':(64,14),'pine':(90,26),'leaf':(34,12),'leaf2':(60,16),'bush':(60,14)}[sp][lod]; got=0
    for i,(a,u,t) in enumerate(cc):
        if i==tr: continue
        if got>=nb: break
        got+=1
        if sp=='leaf': put(*deci(u,t,46 if lod==0 else 22,.10 if lod==0 else .16)); continue
        # a plain branch: three or four rings along its longest direction, thick end first
        m=u.mean(0); w,V=np.linalg.eigh(np.cov((u-m).T)); ax=V[:,2]; pr=(u-m)@ax; r0=np.hypot(*(m-ax*np.ptp(pr)/2)[[0,2]]); r1=np.hypot(*(m+ax*np.ptp(pr)/2)[[0,2]])
        if r1<r0: ax=-ax; pr=-pr
        k=5 if lod==0 else 3; e=np.linspace(np.percentile(pr,1),np.percentile(pr,99),k); ring=[]; ln=np.ptp(pr); r_=float(np.clip(a/(2*np.pi*ln),.006,.09))
        for h,q in enumerate(e):
            z=u[np.abs(pr-q)<ln/(k*2.2)]
            if len(z)<3: continue
            c=z.mean(0); ring.append((c-ax*((c-m)@ax-q),r_*np.interp(h/(k-1),[0,.5,1],[1.7,1.0,.35])))
        if len(ring)>1: put(*tube(ring,3))
    pv,vn,pf=np.vstack(VP).astype(np.float32),np.vstack(VN).astype(np.float32),np.vstack(VF).astype(np.int32); return pv,vn,pf,np.clip(s.aoat(pv+vn*.12),0,1)
def mesh2(v,s,parts,fol,cen,rad):
    _BK.clear()
    name,sp,sc,TT=v[0],v[4],v[3],v[7]; k=SP[sp]; rng=np.random.default_rng(11); f_=KS.get(name,1)
    P=np.vstack([p[0] for p,f in zip(parts,fol) if f]); off=0; I=[]
    for p,f in zip(parts,fol):
        if f: I.append(p[3]+off); off+=len(p[0])
    I=np.vstack(I); a,b,c=P[I[:,0]],P[I[:,1]],P[I[:,2]]; ce=(a+b+c)/3; ar=.5*np.linalg.norm(np.cross(b-a,c-a),axis=1); pick=rng.choice(len(ce),120000,p=ar/ar.sum(),replace=True); S=ce[pick]; con=sp in('fir','pine'); wy=np.array([1,1.35 if con else 1.,1]); lods=[]; vr=k.get('v',(.70,1.10))
    for lod,(K,scl,x) in enumerate(((k['K0'],1.0,1.),(k['K1'],k.get('s1',1.22),k['x1']))):
        K=int(K*f_); km=MiniBatchKMeans(K,batch_size=8192,n_init=1,random_state=3+lod,max_iter=40).fit(S*wy); lab=km.labels_; cnt=np.bincount(lab,minlength=K)
        pv,vn,pf,ao=bark(parts,fol,s,sp,lod); VP=[pv];VN=[vn];VU=[np.zeros((len(pv),2))];VA=[ao];VF=[np.zeros(len(pv))];F=[pf]; base=len(pv); nq=0; od=np.argsort(lab); st=np.searchsorted(lab[od],np.arange(K+1)); h1,h2=k['h']
        for j in range(K):
            q=S[od[st[j]:st[j+1]]]
            if len(q)<14: continue
            m=q.mean(0); e1,e2,e3=frame(sp,m,cen,rad,rng); d=(q-m)@np.stack([e1,e2,e3],1); r=np.percentile(np.abs(d),88,axis=0)*1.30
            a1=np.clip(r[0]*1.1,h1*.55,h1*1.35)*scl; a2=np.clip(r[1]*1.1,h2*.55,h2*1.35)*scl; a1*=rng.uniform(.9,1.12); a2*=rng.uniform(.9,1.12); quads=[]; br=rng.uniform(*vr)
            if con:
                sg=1 if rng.random()<.5 else -1; a_=np.radians(rng.uniform(-14,22))*sg; b_=-np.radians(rng.uniform(42,72))*sg; w1=e2*np.cos(a_)+e3*np.sin(a_); w2=e2*np.cos(b_)+e3*np.sin(b_)
                quads.append((w1*a2,e1*a1,0)); 
                if rng.random()<x: quads.append((w2*a2,e1*a1,0))
            else:
                ro=rng.uniform(0,6.283); u1=e1*np.cos(ro)+e2*np.sin(ro); u2=np.cross(e3,u1); quads.append((u2*a2,u1*a1,0))
                if rng.random()<x: quads.append((u1*a1,e3*np.clip(r[2]*1.1,h1*.45,h1*.75)*scl,1))
            for (rt,up,sd) in quads:
                t=rng.integers(T); fl=-1 if rng.random()<.5 else 1; tx,ty,tw,th=((t%4)*.25,(512+(t//4)*128)/768,.25,128/768) if sd else ((t%4)*.25,(t//4)*256/768,.25,256/768)
                co=np.array([[-1,1],[1,1],[1,-1],[-1,-1]],float); p=m+co[:,:1]*rt+co[:,1:]*up; uv=np.stack([tx+tw*(.5+.5*co[:,0]*fl*.985),ty+th*(.5-.5*co[:,1]*.985)],1); n=np.cross(rt,up); n/=np.linalg.norm(n)+1e-9
                if n@(m-cen)<0: n=-n
                VP.append(p);VN.append(puff(p,np.repeat(n[None],4,0),cen,rad));VU.append(uv);VA.append(np.clip(s.aoat(p*.8+m*.2)**.8*1.05*br,0,1));VF.append(np.ones(4));F.append(np.array([[0,1,2],[0,2,3]])+base);base+=4;nq+=1
        lods.append((np.vstack(VP).astype(np.float32),np.vstack(VN).astype(np.float32),np.vstack(VU).astype(np.float32),np.concatenate(VA).astype(np.float32),np.concatenate(VF).astype(np.float32),np.vstack(F).astype(np.int32))); print('   ',name,'lod',lod,'bark',len(pf),'cards',nq,'tris',len(lods[-1][5]),'verts',base,flush=True)
    np.savez(f'out/tree_{name}.npz',**{f'{k_}{i}':a for i,l in enumerate(lods) for k_,a in zip('PNUAFI',l)}); return [len(l[5]) for l in lods]
if __name__=='__main__':
    only=[a for a in sys.argv[1:] if a[0]!='-']; metas=json.load(open('out/trees.json')); done=set()
    for v in VAR:
        if only and v[0] not in only: continue
        t0=time.time(); parts,fol,MASK=load(v); s=Scene(parts,MASK); H=max(p[0][:,1].max() for p in parts); s.ao(max(.05,H/170),k=.6); me=metas[v[0]]; cen,rad=np.array(me['cen']),np.array(me['rad'])
        if v[4] not in done and v[0] in('fir_a','pine_a','broad','small','bush') and '--mesh' not in sys.argv: tiles2(v[4],s,parts,fol,cen,rad,v[3]); done.add(v[4])
        if '--tiles' not in sys.argv: me['tris']=mesh2(v,s,parts,fol,cen,rad); json.dump(metas,open('out/trees.json','w'),indent=0)
        print(v[0],'%.0fs'%(time.time()-t0),flush=True)
