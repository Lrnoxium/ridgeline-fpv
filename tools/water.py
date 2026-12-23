import numpy as np,cv2; from PIL import Image; import os
N=256; L=24.; r=np.random.default_rng(5); k=np.fft.fftfreq(N,L/N)*2*np.pi; kx,ky=np.meshgrid(k,k); K=np.hypot(kx,ky)+1e-6; w=np.array([.8,.6]); c=(kx*w[0]+ky*w[1])/K
P=np.exp(-1/(K*1.1)**2)/K**3.6*(.35+.65*c**2)*np.exp(-(K*.035)**2); P[0,0]=0; h=np.fft.ifft2(np.sqrt(P)*(r.standard_normal((N,N))+1j*r.standard_normal((N,N)))).real; h/=h.std()
gx=np.fft.ifft2(1j*kx*np.fft.fft2(h)).real; gy=np.fft.ifft2(1j*ky*np.fft.fft2(h)).real; s=np.sqrt((gx**2+gy**2).mean()); gx/=s*2.6; gy/=s*2.6
im=np.dstack([.5+gx*.5,.5+gy*.5,.5+h*.16]); Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).save('../a/wn.webp',quality=90,method=6); print(os.path.getsize('../a/wn.webp')//1024)
