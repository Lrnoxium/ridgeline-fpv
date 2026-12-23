import numpy as np,cv2,json
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
N=2048; c=2.0
H=np.fromfile('out/near.f32',np.float32).reshape(N,N); FL=np.fromfile('out/flow.f32',np.float32).reshape(N,N); W=np.fromfile('out/lake.f32',np.float32).reshape(N,N); FAR=np.fromfile('out/far.f32',np.float32).reshape(1024,1024)
H=np.where(W>0,np.clip(H,-15.5,2400),np.maximum(H,.25)); FAR=np.maximum(FAR,-15.5)
soft=lambda h:np.where(h<340,h,340+(h-340)*(.5+.5*150/(150+np.maximum(h-340,0)))).astype(np.float32)
H=soft(H); FAR=soft(FAR)  # calmer summits: about 1.4 km instead of 2.4 km
ax=(np.arange(N)-N/2)*c; X,Z=np.meshgrid(ax,ax)
def at(x,z): 
    fx,fz=x/c+N/2,z/c+N/2; i,j=int(fx),int(fz); a,b=fx-i,fz-j; return float((H[j,i]*(1-a)+H[j,i+1]*a)*(1-b)+(H[j+1,i]*(1-a)+H[j+1,i+1]*a)*b)
# canyon profile for the viaduct
cx,cz=-652,182; d=np.array([.917,-.398]); prof=[(t,round(at(cx+d[0]*t,cz+d[1]*t),1)) for t in range(-130,131,10)]
print('profile',prof)
np.save('out/H.npy',H.astype(np.float32)); np.save('out/FAR.npy',FAR.astype(np.float32))
rng=np.random.default_rng(3)
def noise(n,seed):
    r=np.random.default_rng(seed).standard_normal((n+3,n+3)).astype(np.float32); return cv2.resize(r,(N,N),interpolation=cv2.INTER_CUBIC)
def fb(n,o,seed): 
    s=0;a=1
    for i in range(o): s=s+a*noise(n*2**i,seed+i); a*=.5
    return s/np.std(s)
gx=np.gradient(gf(H,1.2),axis=1)/c; gz=np.gradient(gf(H,1.2),axis=0)/c; SL=np.hypot(gx,gz)
ss=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# roads: home->bando, home->race, home->north, race->viaduct->west
roads=[[(-8,26),(40,14),(95,-6),(150,-40),(205,-62),(228,-66)],[(-8,26),(-60,38),(-110,60),(-160,95),(-250,118),(-340,112),(-430,128),(-510,140),(-560,144)],[(40,14),(60,-60),(52,-160),(10,-290),(-40,-440),(-70,-640),(-40,-860),(40,-1100),(60,-1400),(0,-1750),(-40,-2040)],[(-8,26),(10,90),(40,170),(60,250),(48,318)],[(-745,220),(-830,250),(-930,330),(-1010,470),(-1040,640)]]
R=np.full((N,N),255,np.uint8)
def smooth(p):
    p=np.array(p,float)
    for _ in range(3): q=np.empty((2*len(p)-2+0,2)); q[0::2]=p[:-1]*.75+p[1:]*.25; q[1::2]=p[:-1]*.25+p[1:]*.75; p=np.vstack([p[:1],q,p[-1:]])
    return p
S=4; big=np.full((N*2,N*2),255,np.uint8)
rp=[]
for r in roads:
    p=smooth(r); w=np.interp(np.arange(len(p)),[0,len(p)-1],[0,0]); rp.append(p); q=((p/c+N/2)*2*16).astype(np.int32); cv2.polylines(big,[q.reshape(-1,1,2)],False,0,1,cv2.LINE_8,4)
dist=edt(big>0).astype(np.float32)*(c/2); dist=cv2.resize(dist,(N,N),interpolation=cv2.INTER_AREA)
path=np.clip(1-dist/9.0,0,1)
# forest density
n1=fb(14,5,10); n2=fb(60,3,40); fd=.10+.62*n1*.55+.25*n2*.35
fd+= .55*ss(.10,.34,SL)                       # slopes are wooded
hd=np.hypot(X,Z); fd-=1.6*ss(150,60,hd); fd-=2.2*ss(190,125,np.hypot(X+235,Z-30)); fd-=1.8*ss(62,34,np.hypot(X-250,Z+95))
fd+=.75*ss(150,85,np.hypot(X-250,Z+95))*ss(150,250,X+60)   # woods hug the ruin
fd+=.5*np.exp(-((X+20)**2/(2*150**2)+(Z+230)**2/(2*70**2)))  # grove north of home
fd-=ss(.72,1.05,SL)*2; fd-=ss(720,1000,H+60*n2); fd-=ss(3.2,1.2,H)*2; fd-=ss(5.5,2.2,dist)*2
# keep viaduct and canyon floor clear
u=(X-cx)*d[0]+(Z-cz)*d[1]; v=-(X-cx)*d[1]+(Z-cz)*d[0]; fd-=1.6*((np.abs(v)<17)&(np.abs(u)<150)); 
fd=np.clip(gf(np.clip(fd,0,1),1.0),0,1)
fl=np.log1p(FL); fl=gf(fl,.8); fl=np.clip((fl-np.percentile(fl,60))/(np.percentile(fl,99.7)-np.percentile(fl,60)),0,1)
var=np.clip(.5+.17*fb(24,5,70)-.25*fl+.12*ss(.15,.5,SL),0,1)
ctl=np.dstack([fd,path,var]); cv2.imwrite('out/ctl.png',(ctl[:,:,::-1]*255+.5).astype(np.uint8))
np.save('out/ctl.npy',ctl.astype(np.float32))
# --- encode heights
def enc(q,out):
    q=q.astype(np.int32); L=np.zeros_like(q);U=np.zeros_like(q);UL=np.zeros_like(q); L[:,1:]=q[:,:-1];U[1:]=q[:-1];UL[1:,1:]=q[:-1,:-1]
    p=L+U-UL; p[0,1:]=L[0,1:]; p[1:,0]=U[1:,0]; p[0,0]=0; r=(q-p)&0xffff; r=np.where(r>=32768,(65535-r)*2+1,r*2); im=np.zeros(q.shape+(3,),np.uint8); im[...,1]=r&255; im[...,2]=(r>>8)&255  # G lo, R hi (cv2 BGR)
    from PIL import Image; Image.fromarray(im[:,:,::-1]).save(out,'WEBP',lossless=True,quality=100,method=6)
    import os; print(out,os.path.getsize(out)//1024,'KB', 'resid p95',np.percentile(r,95))
A=2430.0; qn=np.round(np.sqrt((H+16)/A)*65535); sl8=cv2.resize(cv2.resize(np.maximum(SL,gf(SL,3)),(N//8,N//8),interpolation=cv2.INTER_AREA),(N,N),interpolation=cv2.INTER_NEAREST)
stp=np.where(sl8<.16,1,np.where(sl8<.34,4,np.where(sl8<.6,12,24))); stp=np.where((hd<420)&(stp>4),stp//3,stp); qn=np.round(qn/stp)*stp; enc(qn,'out/hn.webp'); Hq=(qn/65535)**2*A-16; print('err max',np.abs(Hq-H).max(),'near home',np.abs(Hq-H)[hd<300].max()); np.save('out/H.npy',Hq.astype(np.float32))
qf=np.round(np.sqrt((np.maximum(FAR,-15.9)+16)/3000)*4096); enc(qf,'out/hf.webp'); FQ=(qf/4096)**2*3000-16; np.save('out/FAR.npy',FQ.astype(np.float32))
print('max',H.max(),FAR.max()); info=dict(home=at(0,0),race=at(-235,30),bando=at(250,-95),peak=at(840,-800),t1=at(1000,170),t2=at(1096,430),t3=at(1190,690)); print(info)
json.dump(dict(viaduct=dict(c=[cx,cz],d=d.tolist(),prof=prof),rot=[25.0,-30.0],sites=info,roads=[p.round(1).tolist() for p in rp]),open('out/world.json','w'))
v=cv2.resize((ctl[:,:,[2,1,0]]*255).astype(np.uint8),(1000,1000),interpolation=cv2.INTER_AREA); cv2.imwrite('out/tmp/ctl.jpg',v)
