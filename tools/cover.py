import sys; sys.path[:0]=['.']
from gl import G; from rast import *; import cv2
from treebake import s2l,l2s,dilate
from PIL import Image
M='assets/models'
def pieces(model,sat=1,gain=(1,1,1),bright=1,thr=.09,hires=None):
    g=G(f'{M}/{model}/1k/{model}_1k.gltf'); out=[]
    for mi in range(len(g.g['meshes'])):
        for m,P,N,U,I,at in g.prims(mi):
            f=g.img(m)['c']; f=hires or f
            t=cv2.imread(f)[:,:,::-1].astype(np.float32)/255; L=t.max(2); mask=(L>thr).astype(np.uint8); mask=np.ascontiguousarray(mask)
            q=s2l(t); gr=q@np.array([.2126,.7152,.0722],np.float32); q=gr[...,None]+(q-gr[...,None])*sat; q=l2s(np.clip(q*bright*np.array(gain,np.float32),0,1)); c=P.mean(0); lo=P[:,1].min()
            out.append(dict(P=P-np.array([c[0],lo,c[2]]),N=N,U=U,I=I,t=(q*255+.5).astype(np.uint8),mask=mask,h=P[:,1].max()-lo,w=np.ptp(P[:,[0,2]],axis=0).max(),n=len(I)))
    return out
def compose(items,seed): # items: list of (piece, x,z,scale,rot)
    parts=[];masks=[]
    for p,x,z,s,r in items:
        c,sn=np.cos(r),np.sin(r); R=np.array([[c,0,sn],[0,1,0],[-sn,0,c]]); parts.append((p['P']@R.T*s+np.array([x,0,z]),p['N']@R.T,p['U'],p['I'],p['t'])); masks.append(p['mask'])
    return Scene(parts,masks)
def cell(items,w,h,W=256,H=256,k=1.0,tilt=8):
    s=compose(items,0); s.ao(max(w/40,.012),k=.35); t=np.radians(tilt); f=np.array([0,-np.sin(t),-np.cos(t)]); r=np.array([1.,0,0]); u=np.cross(r,f)
    C,a,N,O,D=s.render(r,u,f,[0,h/2,0],w/2,h/2,W,H,ss=5); yy=np.linspace(1,0,H)[:,None]
    o=O/max(np.percentile(O[a>.3],92),1e-3) if (a>.3).any() else O; col=C*(.34+.66*np.clip(o,0,1.15))[...,None]*(.62+.45*yy**.7)[...,None]*k; col=dilate(col.astype(np.float32),a.astype(np.float32)); return np.dstack([l2s(np.clip(col,0,1)),np.clip(a*1.5,0,1)])
rng=np.random.default_rng(4)
g1=pieces('grass_medium_01',sat=.95,gain=(1.0,1.0,.8),bright=1.35,hires=f'{M}/grass_medium_01/2k/textures/grass_medium_01_diff_2k.jpg'); g2=pieces('grass_medium_02',sat=.8,bright=1.3)
for n,g in (('g1',g1),('g2',g2)): print(n,[(i,round(p['h'],2),round(p['w'],2),p['n']) for i,p in enumerate(g)])
fern=pieces('fern_02',bright=1.25,sat=.9); fl=pieces('flower_heliophila',bright=1.3); dan=pieces('dandelion_01',bright=1.2); net=pieces('nettle_plant',bright=1.3,sat=.9); weed=pieces('weed_plant_02',bright=1.2)
for n,g in (('fern',fern),('fl',fl),('dan',dan),('net',net),('weed',weed)): print(n,[(i,round(p['h'],2),round(p['w'],2),p['n']) for i,p in enumerate(g)])
def tuft(src,n,w,smin,smax,hgt=None):
    it=[]
    for i in range(n):
        p=src[rng.integers(len(src))]; s=rng.uniform(smin,smax); 
        if hgt: s=hgt*rng.uniform(.7,1.05)/p['h']
        it.append((p,rng.normal(0,.2)*w,rng.normal(0,.16)*w,s,rng.uniform(0,6.28)))
    return it
big1=[p for p in g1 if p['h']>.13]; big2=[p for p in g2 if p['h']>.15]
cells=[cell(tuft(big1,12,.62,0,0,.36),.66,.42,k=1.0),cell(tuft(big1,16,.62,0,0,.28),.66,.34,k=1.0),cell(tuft(big1,8,.6,0,0,.38)+tuft(big2,5,.5,0,0,.4),.66,.44),cell(tuft(big2,10,.62,0,0,.36),.66,.42),
 cell(tuft(fern[:2],3,.5,0,0,.42)+tuft(fern[2:],3,.8,0,0,.3),1.0,.55),cell(tuft(fl[:2],2,.3,0,0,.36)+tuft(big1,6,.6,0,0,.22),.66,.42),cell(tuft(dan,8,.7,0,0,.22)+tuft(big1,7,.66,0,0,.22),.66,.34),cell(tuft(net,9,.55,0,0,.42)+tuft(weed,3,.5,0,0,.25),.62,.48)]
at=np.vstack([np.hstack(cells[:4]),np.hstack(cells[4:])]); im=(np.clip(at,0,1)*255+.5).astype(np.uint8); Image.fromarray(im).save('../a/cover.webp',quality=82,method=6,alpha_quality=80,exact=True); import os; print(os.path.getsize('../a/cover.webp')//1024,'KB')
a=at[...,3:]; cv2.imwrite('out/tmp/cov.jpg',((at[...,:3]*a+np.array([.55,.65,.78])*(1-a))*255).astype(np.uint8)[:,:,::-1])
