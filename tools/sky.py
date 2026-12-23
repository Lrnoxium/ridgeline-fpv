import cv2,numpy as np,json,os
from PIL import Image
S,M=8.0,12.0
def sh9(d): 
    x,y,z=d[...,0],d[...,1],d[...,2]; return np.stack([.282095*np.ones_like(x),.488603*y,.488603*z,.488603*x,1.092548*x*y,1.092548*y*z,.315392*(3*y*y-1) if False else .315392*(3*z*z-1),1.092548*x*z,.546274*(x*x-y*y)],-1)
out={}
cfg=[('sky0','assets/hdr/kloofendal_48d_partly_cloudy_puresky_4k.hdr',4096,86),('sky1','assets/hdr/kloppenheim_06_puresky_4k.hdr',4096,84),('sky2','assets/hdr/kloofendal_misty_morning_puresky_2k.hdr',1024,90)]
for n,f,W,q in cfg:
    im=cv2.imread(f,-1)[:,:,::-1].astype(np.float32); H0,W0=im.shape[:2]
    el=(90-(np.arange(H0)+.5)/H0*180)*np.pi/180; az=(np.arange(W0)+.5)/W0*2*np.pi; dw=(np.pi/H0)*(2*np.pi/W0)*np.cos(el)[:,None]*np.ones((1,W0))
    d=np.stack([np.cos(el)[:,None]*np.sin(az)[None],np.repeat(np.sin(el)[:,None],W0,1),-np.cos(el)[:,None]*np.cos(az)[None]],-1).astype(np.float32) # az=0 at -z
    lum=im@np.array([.2126,.7152,.0722],np.float32); y,x=np.unravel_index(np.argmax(cv2.GaussianBlur(lum,(11,11),0)),lum.shape); sd=d[y,x]; ca=(d@sd)
    up=d[...,1]>0; near=ca>np.cos(np.radians(4)); med=np.median(lum[up&~near]); base=np.minimum(lum,np.percentile(lum[(ca>np.cos(np.radians(7)))&(~near)],60)*1.5) 
    Esun=((im-np.minimum(im,base[...,None]*im/np.maximum(lum,1e-6)[...,None]))*(dw*near)[...,None]).sum((0,1)); sky=np.where(near[...,None],np.minimum(im,(base/np.maximum(lum,1e-6))[...,None]*im),im)
    Esky=(sky*(dw*up*np.maximum(d[...,1],0))[...,None]).sum((0,1)); k=1.0/((sky@np.array([.2126,.7152,.0722],np.float32))*dw*up).sum()*(2*np.pi) # mean radiance ->1
    sky=sky*k; Esun*=k; Esky*=k
    Eg=Esky+Esun*max(sd[1],0); gb=np.array([.115,.125,.07])*Eg/np.pi
    env=np.where(up[...,None],sky,gb.astype(np.float32)); sm=cv2.resize(env.astype(np.float32),(256,128),interpolation=cv2.INTER_AREA); dd=cv2.resize(d,(256,128),interpolation=cv2.INTER_AREA); dd/=np.linalg.norm(dd,axis=2,keepdims=True); w2=cv2.resize(dw.astype(np.float32),(256,128),interpolation=cv2.INTER_AREA)*(W0/256)*(H0/128)
    B=sh9(dd); C=np.einsum('ijk,ijc,ij->kc',B,sm,w2); A=np.array([np.pi]+[2*np.pi/3]*3+[np.pi/4]*5)/np.pi; C=C*A[:,None]   # irradiance/pi
    R=int(round(H0*(101.25/180))); crop=sky[:R]; crop=cv2.resize(crop,(W,int(W*.28125)),interpolation=cv2.INTER_AREA)
    enc=np.log2(1+np.clip(crop,0,M)*S)/np.log2(1+M*S); rng=np.random.default_rng(0); e8=np.clip(enc*255+rng.random(enc.shape[:2])[...,None]-.5+.5,0,255).astype(np.uint8)
    Image.fromarray(e8).save(f'../a/{n}.jpg',quality=q,subsampling=0 if n!='sky2' else 2,optimize=True)
    # horizon colour
    hz=sky[(np.abs(np.degrees(el))<3)].mean((0,1))
    out[n]=dict(sunEl=float(np.degrees(np.arcsin(sd[1]))),sunAz=float((x+.5)/W0*360),Esun=Esun.tolist(),Esky=Esky.tolist(),sh=C.round(5).tolist(),horizon=hz.tolist()); print(n,crop.shape,os.path.getsize(f'../a/{n}.jpg')//1024,'KB',{k:(np.round(v,2).tolist() if k!='sh' else '') for k,v in out[n].items()},'med',med*k, 'p99.5',np.percentile(crop,99.5))
json.dump(out,open('out/sky.json','w'))
