import numpy as np,cv2; from PIL import Image,ImageDraw,ImageFont; import subprocess
O='../a/'; S=512
y,x=np.mgrid[0:S,0:S]; T=32; i,j=x//T,y//T; warp=((i+j)//2)%2==0; u=(x%T)/T-.5; v=(y%T)/T-.5
fib=.5+.5*np.sin(np.where(warp,x,y)*2*np.pi/4); r=np.random.default_rng(0).standard_normal((S,S))*.5
a=np.where(warp,.115,.075)+fib*.018+r*.008; nx=np.where(warp,u*.95,0.0); ny=np.where(warp,0.,-v*.95); e=np.maximum(np.abs(u),np.abs(v)); a=a*(1-.35*np.clip((e-.42)/.08,0,1))
Im=np.dstack([a,a,a*1.04]); N=np.dstack([.5+nx*.5,.5+ny*.5,np.where(warp,.30,.38)]); Image.fromarray((np.clip(np.hstack([Im,N]),0,1)*255).astype(np.uint8)).save(O+'m19.webp',quality=88,method=6)
F='/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'
f=lambda s: ImageFont.truetype(F,s)
im=Image.new('RGB',(S,S),(22,23,26)); d=ImageDraw.Draw(im)
def side(y0,h): 
    d.rectangle([0,y0,S,y0+h],fill=(24,25,29)); d.polygon([(0,y0),(150,y0),(92,y0+h),(0,y0+h)],fill=(226,84,24)); d.polygon([(158,y0),(172,y0),(114,y0+h),(100,y0+h)],fill=(236,236,232)); d.text((186,y0+h*.12),'6S LiPo',font=f(int(h*.27)),fill=(240,240,236)); d.text((188,y0+h*.47),'1480 mAh  22.2 V',font=f(int(h*.155)),fill=(226,84,24)); d.text((188,y0+h*.69),'150C  XT60  32.9 Wh',font=f(int(h*.115)),fill=(170,172,176)); d.text((14,y0+h*.30),'6S',font=f(int(h*.36)),fill=(24,25,29))
side(0,256); side(256,128); d.rectangle([0,384,S,S],fill=(26,27,31)); d.rectangle([0,384,S,392],fill=(226,84,24)); d.text((150,410),'22.2 V',font=f(60),fill=(236,236,232))
A=np.asarray(im).astype(np.float32)/255; r=np.random.default_rng(3); w=cv2.GaussianBlur(r.standard_normal((S,S)).astype(np.float32),(0,0),9); w/=w.std(); gx=np.gradient(w,axis=1)*3; gy=np.gradient(w,axis=0)*3
N=np.dstack([np.clip(.5+gx*.5,0,1),np.clip(.5-gy*.5,0,1),np.full((S,S),.36)]); Image.fromarray((np.hstack([A,N])*255).astype(np.uint8)).save(O+'m20.webp',quality=86,method=6)
