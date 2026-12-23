import cv2,numpy as np,os
from PIL import Image
D='assets/tex/'; O='../a/'
def adj(im,sat=1,gain=(1,1,1),gam=1,con=1,tgt=None):
    x=im.astype(np.float32)/255; g=x@np.array([.2126,.7152,.0722],np.float32); x=g[...,None]+(x-g[...,None])*sat; x=np.clip(x*np.array(gain,np.float32),0,1)
    if tgt is not None:
        m=x.mean(); gam=np.log(tgt)/np.log(m); 
    x=np.clip(x,1e-4,1)**gam; m=x.mean((0,1)); x=m+(x-m)*con; return np.clip(x,0,1)
L=[('Grass004',dict(sat=.92,gain=(1.0,1.0,.92),tgt=.335,con=1.05)),('forrest_ground_01',dict(sat=.85,gain=(.98,1.03,.80),tgt=.40,con=1.0)),('brown_mud_leaves_01',dict(sat=.62,gain=(.94,1.02,.9),tgt=.255,con=1.05)),('marble_cliff_05',dict(sat=.65,gain=(1.02,1.0,.97),tgt=.43,con=1.15)),('aerial_rocks_02',dict(sat=.62,gain=(.96,1.05,1.05),tgt=.32,con=1.05)),('aerial_rocks_01',dict(sat=.8,gain=(1,1,.94),tgt=.40,con=1.0)),('rocky_trail',dict(sat=.72,gain=(1,1,.98),tgt=.46,con=1.0)),('ganges_river_pebbles',dict(sat=.8,gain=(1,1,1),tgt=.40,con=1.0))]
if __name__!="__main__": L=[]
tot=0; prev=[]
for i,(t,k) in enumerate(L):
    c=adj(cv2.imread(D+t+'_col_1k.jpg')[:,:,::-1],**k); ao=cv2.imread(D+t+'_ao_1k.jpg',0) if os.path.exists(D+t+'_ao_1k.jpg') else np.full(c.shape[:2],255,np.uint8)
    c=c*(.62+.38*(ao.astype(np.float32)/255))[...,None]; c8=(np.clip(c,0,1)*255+.5).astype(np.uint8)
    Image.fromarray(c8).save(f'{O}ta{i}.webp',quality=80,method=6)
    n=cv2.imread(D+t+'_nor_1k.jpg')[:,:,::-1]; d=cv2.imread(D+t+'_disp_1k.jpg',0).astype(np.float32); d=(d-np.percentile(d,1))/(np.percentile(d,99)-np.percentile(d,1)); 
    nm=np.dstack([n[...,0],n[...,1],(np.clip(d,0,1)*255).astype(np.uint8)]); nm=cv2.resize(nm,(512,512),interpolation=cv2.INTER_AREA); Image.fromarray(nm).save(f'{O}tn{i}.webp',quality=82,method=6)
    s=os.path.getsize(f'{O}ta{i}.webp')+os.path.getsize(f'{O}tn{i}.webp'); tot+=s; print(i,t,os.path.getsize(f'{O}ta{i}.webp')//1024,os.path.getsize(f'{O}tn{i}.webp')//1024,c8.reshape(-1,3).mean(0).round()); prev.append(cv2.resize(c8,(480,480),interpolation=cv2.INTER_AREA))
if __name__=="__main__": print("total",tot//1024,'KB'); __name__=="__main__" and cv2.imwrite("out/tmp/tp.jpg",np.vstack([np.hstack(prev[:4]),np.hstack(prev[4:])])[:,:,::-1])
