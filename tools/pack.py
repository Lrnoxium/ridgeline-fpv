import numpy as np,json,os,cv2,sys; from PIL import Image; from extras import *; import export_struct as ES
O='../a/'; blob=bytearray(); man={}
def put(a):
    a=np.ascontiguousarray(a); 
    while len(blob)%4: blob.append(0)
    o=len(blob); b=a.tobytes(); 
    if a.itemsize>1 and a.dtype.kind in'ui': b=np.frombuffer(b,np.uint8).reshape(-1,a.itemsize).T.tobytes(); s=1   # byte planes
    else: s=0
    blob.extend(b); return [o,int(a.size),{'uint8':'u8','int8':'i8','uint16':'u16','int16':'i16','uint32':'u32','float32':'f32'}[str(a.dtype)],s]
def delta(a,axis=0): d=a.copy(); d[1:]=a[1:]-a[:-1]; return d
def static(P,N,T,L,C,I,nc=None):
    lo=P.min(0); sc=(P.max(0)-lo).max()/65535 or 1; q=np.round((P-lo)/sc).astype(np.uint16); I=I.astype(np.int64).ravel(); di=np.diff(I,prepend=0); zi=np.where(di<0,-2*di-1,2*di).astype(np.uint32); u16=zi.max()<65536
    return dict(n=len(P),lo=[round(float(x),5) for x in lo],sc=float(sc),P=put(delta(q)),N=put(N.astype(np.int8)),T=put(T.astype(np.int16)),L=put(L.astype(np.uint16)),C=put(C.astype(np.uint8)),I=put(zi.astype(np.uint16 if u16 else np.uint32)),ni=len(I),nc=int(nc if nc is not None else len(I)//3))
S=np.load('out/struct.npz'); names=sorted({k.split('|')[0] for k in S.files}); man['mesh']={}
for n in names: g=lambda k:S[f'{n}|{k}']; man['mesh'][n]=static(g('P'),g('N'),g('T'),g('L'),g('C'),g('I'),g('nc'))
def mb(m,yaw=0,gy=0,spp=100):
    a=ES.arr(m); a['uv2']=np.zeros((len(a['P']),2)); tr=a['P'][a['I']]; ES.scene(tr,np.full(len(tr),.3),gy,.13); V=ES.bake(a['P']+a['N']*.015,a['N'],spp,np.array([[.5,.7,.5],[.5,.3,-.7]]),3); ES.finish('x',a,np.where(V[:,0]<0,.5,V[:,0]),np.full(len(a['P']),.12)); return ES.out['x']
for n,m in (('gate',gate()),('flag',flag()),('cont',container(True)),('cont2',container(False,PAINT,(.25,.48,.62))),('pipe',pipe()),('stand',stand())): d=mb(m); man['mesh'][n]=static(d['P'],d['N'],d['T'],d['L'],d['C'],d['I'],d['nc'])
pj=json.load(open('out/tmp/props.json')); car=[]; LAY={'rock_moss_set_01':11,'boulder_01':None,'tree_stump_01':13,'dead_tree_trunk_02':14,'Barrel_01':15,'old_tyre':16,'concrete_road_barrier':17,'covered_car':18}; man['rocks']=[]
def rd(i): return [np.fromfile(f'out/tmp/q{i}.{k}',np.float32).reshape(-1,3 if k!='U' else 2) for k in 'PNU']+[np.fromfile(f'out/tmp/q{i}.I',np.uint32).reshape(-1,3)]
def prop(P,N,U,I,lay,name,center=True):
    if center: c=(P.min(0)+P.max(0))/2; P=P-np.array([c[0],P[:,1].min(),c[2]],np.float32)
    tr=P[I]; s=2.0/np.abs(P).max(); ES.scene(tr*s,np.full(len(tr),.3),-1e4 if name.startswith('rock') else 0,.13); V=ES.bake(P*s+N*.03,N,81,np.array([[.5,.7,.5],[.5,.3,-.7]]),2); sk=np.clip(np.where(V[:,0]<0,.4,V[:,0]),0,1)
    man['mesh'][name]=static(P,np.concatenate([np.clip(N,-1,1)*127,np.full((len(P),1),lay)],1).round(),np.clip(np.round(U*1024),-32767,32767),np.stack([sk*65535,np.full(len(P),65535)],1),np.tile([255,255,255,30],(len(P),1)),I)
k=0
for i,q in enumerate(pj):
    if LAY[q['name']] is None: continue
    P,N,U,I=rd(i)
    if q['name']=='covered_car': car.append((P,N,U,I)); continue
    nm={'rock_moss_set_01':f'rock{k}','tree_stump_01':'stump','dead_tree_trunk_02':'log','Barrel_01':'barrel','old_tyre':'tyre','concrete_road_barrier':'barrier'}[q['name']]; k+=q['name']=='rock_moss_set_01'; prop(P,N,U,I,LAY[q['name']],nm); print(nm,(P.max(0)-P.min(0)).round(2))
o=0; A=[[],[],[],[]]
for P,N,U,I in car: A[0].append(P);A[1].append(N);A[2].append(U);A[3].append(I+o); o+=len(P)
prop(*[np.vstack(a) for a in A],18,'car')
D=np.load('out/drone.npz')
for g in dict.fromkeys(k.split('|')[0] for k in D.files):
    f=lambda k:D[f'{g}|{k}']; man['mesh'][g]=static(f('P'),np.concatenate([np.clip(f('N'),-1,1)*127,f('M')[:,None]],1).round(),np.clip(np.round(f('U')*1024),-32767,32767),np.stack([np.clip(f('A'),0,1)*65535,np.full(len(f('A')),65535)],1),np.concatenate([np.clip(f('C'),0,1)*255,np.full((len(f('P')),1),25)],1).round(),f('I'))
# trees
T=json.load(open('out/trees.json')); order=['fir_a','fir_b','fir_s','pine_a','pine_c','broad','small','bush']; sp=['fir','pine','leaf','leaf2','bush']; VB=[];IB=[];man['trees']=[]; vo=io=0
for t in order:
    z=np.load(f'out/tree_{t}.npz'); m=T[t]; R=max(m['H'],2*m['hw'])*1.08; e=dict(name=t,naz=m['naz'],ctr=[round(x,4) for x in m['ctr']],hw=round(m['hw'],4),hh=round(m['hh'],4),H=round(m['H'],3),R=round(R,4),sp=sp.index(m['species']),trunk=[round(x,3) for x in m['trunk']],crown=[round(x,3) for x in m['crown']],cen=[round(x,3) for x in m['cen']],rad=[round(x,3) for x in m['rad']],lod=[])
    for l in(0,1):
        P,N,U,A,F,I=[z[f'{k}{l}'] for k in'PNUAFI']; v=np.zeros((len(P),16),np.uint8); v[:,0:6]=np.round(P/R*32767).astype(np.int16).view(np.uint8).reshape(-1,6); v[:,6:8]=(np.maximum(np.round(np.clip(A,0,1)*32766),1).astype(np.int16)*np.where(F>.5,1,-1).astype(np.int16)).view(np.uint8).reshape(-1,2); v[:,8:11]=np.round(np.clip(N,-1,1)*127).astype(np.int8).view(np.uint8).reshape(-1,3); v[:,12:16]=np.round(np.clip(U,0,1)*65535).astype(np.uint16).view(np.uint8).reshape(-1,4)
        VB.append(v); I=I.astype(np.int64).ravel(); IB.append(I); e['lod'].append([vo,io,len(I)]); vo+=len(P); io+=len(I)
    man['trees'].append(e)
v=np.vstack(VB); man['tv']=[len(v),put(v.T.copy())]; I=np.concatenate(IB); d=np.diff(I,prepend=0); man['ti']=[len(I),put(np.where(d<0,-2*d-1,2*d).astype(np.uint32))]
from treebake import dilate
for i,t in enumerate(order):
    im=cv2.imread(f'out/imp_{t}.png',-1)[:,:,[2,1,0,3]]; Image.fromarray(im).save(f'{O}ia{i}.webp',quality=78,method=6,alpha_quality=75,exact=True); n=cv2.imread(f'out/impn_{t}.png')[:,:,::-1]; Image.fromarray(n).save(f'{O}in{i}.webp',quality=72,method=6)
for i,t in enumerate(sp): im=cv2.imread(f'out/cards_{t}.png',-1)[:,:,[2,1,0,3]]; Image.fromarray(im).save(f'{O}tc{i}.webp',quality=80,method=6,alpha_quality=80,exact=True)
c=cv2.imread('out/ctl.png')[:,:,::-1]; Image.fromarray(c).save(O+'ctl.webp',quality=88,method=6)
for f in('hn','hf'): os.system(f'cp out/{f}.webp {O}{f}.webp')
pl=json.load(open('out/place.json')); W=json.load(open('out/world.json')); man['place']=pl['place']; man['wires']=pl['wires']; man['sky']=json.load(open('out/sky.json')); man['rot']=W['rot']; man['roads']=W['roads']; man['via']=dict(c=W['viaduct']['c'],d=W['viaduct']['d'])
while len(blob)%3072: blob.append(0)
b=np.frombuffer(bytes(blob),np.uint8).reshape(-1,1024,3); Image.fromarray(b).save(O+'geo.webp','WEBP',lossless=True,quality=100,method=6); man['geo']=[1024,b.shape[0]]
c=0
for v in b.reshape(-1)[:200000].tolist(): c=(c*31+v)&0xffffffff
man['ck']=c
json.dump(man,open(O+'data.json','w'),separators=(',',':')); print('blob',len(blob)//1024,'KB -> geo',os.path.getsize(O+'geo.webp')//1024,'KB json',os.path.getsize(O+'data.json')//1024,'KB'); s=0
for f in sorted(os.listdir(O)): s+=os.path.getsize(O+f)
print('total %.2f MB'%(s/1e6),{f:os.path.getsize(O+f)//1024 for f in os.listdir(O) if f[0] in'itc'})
