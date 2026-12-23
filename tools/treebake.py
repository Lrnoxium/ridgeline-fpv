import sys; sys.path[:0]=['.']
from gl import G; from rast import *; import cv2,time,json
from scipy.spatial import cKDTree
from sklearn.cluster import MiniBatchKMeans
import fast_simplification as fs
M='assets/models'
VAR=[ # name, model, mesh, scale, species, naz, K clusters, trunk tris, brightness, tint
 ('fir_a','fir_tree_01',0,1.0,'fir',8,300,900,1.25,(1.0,1.04,.92)),
 ('fir_b','fir_tree_01',1,1.0,'fir',8,240,800,1.25,(1.0,1.04,.92)),
 ('fir_s','fir_sapling_medium',0,.8,'fir',8,220,420,1.25,(1.0,1.04,.92)),
 ('pine_a','pine_tree_01',0,1.0,'pine',8,300,1000,1.75,(.93,1.10,.82)),
 ('pine_c','pine_tree_01',2,.95,'pine',8,300,1000,1.75,(.93,1.10,.82)),
 ('broad','jacaranda_tree',0,.72,'leaf',4,420,1700,1.35,(1.0,1.0,.8)),
 ('small','tree_small_02',0,2.1,'leaf2',4,300,1300,1.4,(1.08,1.0,.72)),
 ('bush','searsia_lucida',0,1.0,'bush',4,150,600,1.1,(1.0,1.02,.8)),
]
FOL=('twig','leaves')
ELS=[0,20,42,70]
s2l=lambda x: np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
l2s=lambda x: np.where(x<=.0031308,x*12.92,1.055*np.maximum(x,1e-9)**(1/2.4)-.055)
def load(v):
    name,model,mesh,sc=v[:4]; g=G(f'{M}/{model}/1k/{model}_1k.gltf'); parts=[];fol=[];masks=[]
    for m,P,N,U,I,at in g.prims(mesh):
        t=cv2.imread(g.img(m)['c'])[:,:,::-1].astype(np.float32)/255
        L_=t.max(2); masks.append(np.ascontiguousarray((cv2.GaussianBlur(L_,(3,3),0)>.17).astype(np.uint8)) if ('leaves' in m and model in('jacaranda_tree','searsia_lucida')) else None)
        f=any(k in m for k in FOL) and not (model=='searsia_lucida' and 'twigs' in m)
        if f: t=l2s(np.clip(s2l(t)*v[8]*np.array(v[9]),0,1))
        elif 'pine' in model or 'fir' in model: t=l2s(np.clip(s2l(t)*1.25,0,1))
        parts.append((P*sc,N,U,I,(t*255+.5).astype(np.uint8))); fol.append(f)
    return parts,fol,masks
def dilate(rgb,a,it=12):
    """fill colour under transparent pixels from neighbours"""
    c=rgb*a[...,None]; w=a.copy(); out=rgb.copy(); done=a>.02
    for k in range(it):
        s=2**min(k,6)+1; cb=cv2.blur(c,(s*2+1,s*2+1)); wb=cv2.blur(w,(s*2+1,s*2+1)); m=(~done)&(wb>1e-5)
        out[m]=cb[m]/wb[m][...,None]; done|=m
        if done.all(): break
    out[~done]=out[done].mean(0) if done.any() else 0
    return out
def axis(parts,fol,H):
    P=np.vstack([p[0][::7] for p,f in zip(parts,fol) if not f]); ys=np.linspace(0,H,24); ax=[]
    big=max((i for i,f in enumerate(fol) if not f),key=lambda i: 1 if 'x' else 0)
    return ys
def puff(P,N,cen,rad):
    q=(P-cen)/rad; r=np.linalg.norm(q,axis=-1,keepdims=True); rd=q/np.maximum(r,1e-5)
    n=.45*N+1.0*rd+np.array([0,.28,0]); return n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-6)
def bake(v,impost=('--mesh' not in sys.argv)):
    t0=time.time(); parts,fol,masks=load(v); name,model,mesh,sc,sp,naz,K,TT=v[:8]
    s=Scene(parts,masks); lo=np.min([p[0].min(0) for p in parts],0); hi=np.max([p[0].max(0) for p in parts],0); H=hi[1]
    s.ao(max(.05,H/170),k=.6)
    fp=[i for i,f in enumerate(fol) if f]; FP=np.vstack([parts[i][0][::29] for i in fp])
    cen=FP.mean(0); rad=np.maximum(np.percentile(np.abs(FP-cen),96,axis=0),.3)
    ctr=np.array([(lo[0]+hi[0])/2,H/2,(lo[2]+hi[2])/2]); hw=max(np.abs(np.array([lo[0]-ctr[0],hi[0]-ctr[0],lo[2]-ctr[2],hi[2]-ctr[2]])).max()*1.08,.1); hh=H/2*1.03
    hh=max(hh,(H*np.cos(np.radians(42))+2*hw*np.sin(np.radians(42)))/2*1.0 if naz==4 else hh)
    meta=dict(name=name,naz=naz,ctr=ctr.tolist(),hw=float(hw),hh=float(hh),H=float(H),cen=cen.tolist(),rad=rad.tolist(),species=sp)
    trunk_r=None
    if impost:
        A=np.zeros((1024,1024,4),np.float32); Nn=np.zeros((1024,1024,3),np.float32); fw=1024//naz; fh=256
        for j,e in enumerate(ELS):
            for i in range(naz):
                ph=2*np.pi*i/naz; th=np.radians(e); f=-np.array([np.cos(th)*np.sin(ph),np.sin(th),np.cos(th)*np.cos(ph)]); r=np.array([np.cos(ph),0,-np.sin(ph)]); u=np.cross(r,f)
                C,a,N,O,D=s.render(r,u,f,ctr,hw,hh,fw,fh,ss=4 if naz==8 else 3)
                # world pos for puffed normal (approx from depth)
                yy,xx=np.mgrid[0:fh,0:fw]; X=((xx+.5)/fw*2-1)*hw; Y=-((yy+.5)/fh*2-1)*hh
                Pw=ctr+X[...,None]*r+Y[...,None]*u+D[...,None]*f; pn=puff(Pw,N,cen,rad); pn[a<.02]=-f
                col=C*(np.clip(O,0,1)**.8*1.05)[...,None]
                col=dilate(col.astype(np.float32),a.astype(np.float32)); pn=dilate(pn.astype(np.float32),a.astype(np.float32)); pn/=np.maximum(np.linalg.norm(pn,axis=-1,keepdims=True),1e-5)
                ys,xs=j*fh,i*fw; A[ys:ys+fh,xs:xs+fw,:3]=col; A[ys:ys+fh,xs:xs+fw,3]=a; Nn[ys:ys+fh,xs:xs+fw]=pn
        rgb=l2s(np.clip(A[...,:3],0,1)); im=np.dstack([rgb[...,::-1],np.clip(A[...,3]*1.15,0,1)]); cv2.imwrite(f'out/imp_{name}.png',(im*255+.5).astype(np.uint8))
        nn=cv2.resize(Nn,(512,512),interpolation=cv2.INTER_AREA); nn/=np.maximum(np.linalg.norm(nn,axis=-1,keepdims=True),1e-5); cv2.imwrite(f'out/impn_{name}.png',((nn[...,::-1]*.5+.5)*255+.5).astype(np.uint8))
    # ---- cards from clusters
    P=np.vstack([parts[i][0] for i in fp]); off=0; I=[]
    for i in fp: I.append(parts[i][3]+off); off+=len(parts[i][0])
    I=np.vstack(I); a,b,c=P[I[:,0]],P[I[:,1]],P[I[:,2]]; ce=(a+b+c)/3; ar=.5*np.linalg.norm(np.cross(b-a,c-a),axis=1)
    rng=np.random.default_rng(5); pick=rng.choice(len(ce),min(90000,len(ce)),p=ar/ar.sum(),replace=True); S=ce[pick]; wy=np.array([1,1.5 if sp in('fir','pine') else 1.0,1])
    km=MiniBatchKMeans(K,batch_size=8192,n_init=2,random_state=3,max_iter=60).fit(S*wy); lab=km.predict(S*wy)
    cards=[]
    for k in range(K):
        q=S[lab==k]
        if len(q)<20: continue
        m=q.mean(0); w,V=np.linalg.eigh(np.cov((q-m).T)); e1,e2,e3=V[:,2],V[:,1],V[:,0]
        out=np.array([m[0]-0,0,m[2]-0]); out/=np.linalg.norm(out)+1e-6
        if e1@(out+np.array([0,.15,0]))<0: e1=-e1
        if e3[1]<0: e3=-e3
        e2=np.cross(e3,e1); d=(q-m)@np.stack([e1,e2,e3],1); lo_,hi_=np.percentile(d,2,axis=0),np.percentile(d,98,axis=0); m2=m+np.stack([e1,e2,e3],1)@((lo_+hi_)/2); hs=(hi_-lo_)/2*1.13
        cards.append(dict(m=m2,e=np.stack([e1,e2,e3]),h=hs,n=len(q),k=k))
    meta['ncards']=len(cards)
    return s,parts,fol,meta,cards,km,(P,I,ce,wy),dict(cen=cen,rad=rad,H=H),t0
def tiles(sp,s,parts,fol,cards,km,data,T=8):
    """render prototype cluster tiles: top (e1 up, e2 right, view along e3) and side (view along e2)"""
    P,I,ce,wy=data; full=km.predict((ce*wy).astype(S.dtype) if False else ce*wy)
    fp=[i for i,f in enumerate(fol) if f]
    sc=np.array([c['n']*(1+.0*c['h'][0]) for c in cards],float); order=np.argsort(-sc)[:len(cards)//2]; rng=np.random.default_rng(1); sel=rng.choice(order,T,replace=False)
    top=[];side=[]
    # per-part triangle subsets
    ofs=np.cumsum([0]+[len(parts[i][3]) for i in fp])
    for q in sel:
        c=cards[q]; m=full==c['k']; sub=[None]*len(parts)
        for j,i in enumerate(fp): sub[i]=parts[i][3][m[ofs[j]:ofs[j+1]]]
        e1,e2,e3=c['e']; h=c['h']
        res=[]
        for (r,f,hw,W,Hh) in ((e2,-e3,h[1],256,256),(e3,e2,h[2],256,128)):
            up=e1 if Hh==256 else e1
            if Hh==128: # side tile laid with e1 horizontal
                C,a,N,O,D=s.render(e1,e3,e2,c['m'],h[0],max(h[2],h[0]*.25),W,Hh,ss=6,subset=sub)
            else: C,a,N,O,D=s.render(r,up,f,c['m'],hw,h[0],W,Hh,ss=6,subset=sub)
            o=O/np.maximum(np.percentile(O[a>.3],90) if (a>.3).any() else 1,1e-3); col=C*(.45+.55*np.clip(o,0,1.2))[...,None]
            sh=np.clip((D-np.percentile(D[a>.3],5))/(h[2]*2+1e-3),0,1) if (a>.3).any() else 0
            col=col*(1-.35*sh)[...,None]; col=dilate(col.astype(np.float32),a.astype(np.float32)); res.append(np.dstack([col,a]))
        top.append(res[0]); side.append(res[1])
    at=np.zeros((1024,1024,4),np.float32)
    for i in range(T):
        at[(i//4)*256:(i//4)*256+256,(i%4)*256:(i%4)*256+256]=top[i]; at[512+(i//4)*128:512+(i//4)*128+128,(i%4)*256:(i%4)*256+256]=side[i]
    at=at[:768]; rgb=l2s(np.clip(at[...,:3],0,1)); im=np.dstack([rgb[...,::-1],np.clip(at[...,3]*1.25,0,1)]); cv2.imwrite(f'out/cards_{sp}.png',(im*255+.5).astype(np.uint8))
def mesh(v,s,parts,fol,meta,cards,info,T=8):
    """LOD0 and LOD1 vertex arrays: pos3 nrm3 uv2 ao flag(0 bark,1 foliage)"""
    name,model,mesh_,sc,sp,naz,K,TT=v[:8]; rng=np.random.default_rng(11)
    cen,rad,H=info['cen'],info['rad'],info['H']
    # bark
    BP=[];BI=[];o=0
    for p,f in zip(parts,fol):
        if f: continue
        BP.append(p[0]);BI.append(p[3]+o);o+=len(p[0])
    BP=np.vstack(BP);BI=np.vstack(BI)
    key=np.round(BP,4); u,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.reshape(-1); tri=inv[BI]; tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,0]!=tri[:,2])]
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    nn_=len(u); g=coo_matrix((np.ones(len(tri)*2),(np.r_[tri[:,0],tri[:,1]],np.r_[tri[:,1],tri[:,2]])),shape=(nn_,nn_)); nc,lb=connected_components(g,directed=False)
    ta=.5*np.linalg.norm(np.cross(u[tri[:,1]]-u[tri[:,0]],u[tri[:,2]]-u[tri[:,0]]),axis=1); ca=np.bincount(lb[tri[:,0]],ta,minlength=nc); order_=np.argsort(-ca)
    lods=[]
    for lod,(tt,frac,scl) in enumerate(((TT,1.0,1.0),(max(60,TT//7),.42,1.5))):
        keep=np.zeros(nc,bool); keep[order_[:(46 if lod==0 else 7)]]=True; tr=tri[keep[lb[tri[:,0]]]]; uq,iv=np.unique(tr,return_inverse=True)
        pv,pf=fs.simplify(u[uq].astype(np.float32),iv.reshape(-1,3).astype(np.int32),target_count=tt,agg=5)
        g_=.012
        while len(pf)>tt*1.35 and g_<.25:
            w=u[uq]; kk=np.round(w/g_).astype(np.int64); uk,i2=np.unique(kk,axis=0,return_inverse=True); i2=i2.reshape(-1); cn=np.bincount(i2); cp=np.stack([np.bincount(i2,w[:,j])/cn for j in range(3)],1)
            f2=i2[iv.reshape(-1,3)]; f2=f2[(f2[:,0]!=f2[:,1])&(f2[:,1]!=f2[:,2])&(f2[:,0]!=f2[:,2])]; f2=np.unique(np.sort(f2,1),axis=0,return_index=True)[1] if False else f2
            pv,pf=fs.simplify(cp.astype(np.float32),f2.astype(np.int32),target_count=tt,agg=7); g_*=1.5
        print('   bark',lod,len(pf),'weld %.3f'%g_)
        pf=pf[(pf[:,0]!=pf[:,1])&(pf[:,1]!=pf[:,2])&(pf[:,0]!=pf[:,2])]; fn=np.cross(pv[pf[:,1]]-pv[pf[:,0]],pv[pf[:,2]]-pv[pf[:,0]]); vn=np.zeros_like(pv)
        for j in range(3): np.add.at(vn,pf[:,j],fn)
        vn/=np.maximum(np.linalg.norm(vn,axis=1,keepdims=True),1e-9)
        ao=s.aoat(pv+vn*.12); VP=[pv];VN=[vn];VU=[np.zeros((len(pv),2))];VA=[np.clip(ao,0,1)];VF=[np.zeros(len(pv))];F=[pf]; base=len(pv)
        idx=np.arange(len(cards)); 
        if frac<1: idx=np.sort(rng.permutation(len(cards))[:int(len(cards)*frac)])
        for q in idx:
            c=cards[q]; e1,e2,e3=c['e']; h=c['h']*scl; t=rng.integers(T); fl=rng.random()<.5
            quads=[(e2*h[1],e1*h[0],((t%4)*.25,(t//4)*256/768,.25,256/768),False)]
            if lod==0 or rng.random()<.7: quads.append((e1*h[0],e3*max(h[2],h[0]*.25),((t%4)*.25,(512+(t//4)*128)/768,.25,128/768),True))
            for (r,up,(tx,ty,tw,th),sd) in quads:
                co=np.array([[-1,1],[1,1],[1,-1],[-1,-1]],float); p=c['m']+co[:,:1]*r+co[:,1:]*up
                uv=np.stack([tx+tw*(.5+.5*co[:,0]*(-1 if (fl and not sd) else 1)*.985),ty+th*(.5-.5*co[:,1]*.985)],1)
                n=np.cross(r,up); n/=np.linalg.norm(n)+1e-9; 
                if n@(c['m']-cen)<0: n=-n
                nn=puff(p,np.repeat(n[None],4,0),cen,rad); a=s.aoat(p*.8+c['m']*.2)
                VP.append(p);VN.append(nn);VU.append(uv);VA.append(np.clip(a**.8*1.05,0,1));VF.append(np.ones(4)); F.append(np.array([[0,1,2],[0,2,3]])+base); base+=4
        lods.append((np.vstack(VP).astype(np.float32),np.vstack(VN).astype(np.float32),np.vstack(VU).astype(np.float32),np.concatenate(VA).astype(np.float32),np.concatenate(VF).astype(np.float32),np.vstack(F).astype(np.int32)))
    return lods
if __name__=='__main__':
    only=[a for a in sys.argv[1:] if a[0]!='-']; metas=json.load(open('out/trees.json')) if os.path.exists('out/trees.json') else {}
    done=set()
    for v in VAR:
        if only and v[0] not in only: continue
        s,parts,fol,meta,cards,km,data,info,t0=bake(v)
        if v[4] not in done and '--mesh' not in sys.argv and v[0] in('fir_a','pine_a','broad','small','bush'): tiles(v[4],s,parts,fol,cards,km,data); done.add(v[4])
        lods=mesh(v,s,parts,fol,meta,cards,info); np.savez(f'out/tree_{v[0]}.npz',**{f'{k}{i}':a for i,l in enumerate(lods) for k,a in zip('PNUAFI',l)})
        # trunk radius for collision
        BP=np.vstack([p[0] for p,f in zip(parts,fol) if not f]); m=(BP[:,1]>.8*v[3])&(BP[:,1]<1.6*max(1,v[3])); c=np.median(BP[m],0) if m.any() else np.zeros(3); meta['trunk']=[float(c[0]),float(c[2]),float(np.percentile(np.hypot(BP[m,0]-c[0],BP[m,2]-c[2]),70)) if m.any() else .1]
        meta['crown']=[float(np.percentile(data[2][:,1],1)),float(np.percentile(np.hypot(data[2][:,0],data[2][:,2]),92))]
        meta['tris']=[len(l[5]) for l in lods]; metas[v[0]]=meta; json.dump(metas,open('out/trees.json','w'),indent=0); print(v[0],'%.1fs'%(time.time()-t0),meta['tris'],{k:meta[k] for k in('hw','hh','H','trunk','crown','ncards')},flush=True)
