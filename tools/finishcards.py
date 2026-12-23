# leaf sprays to the picture files the packer reads; gains bring near trees to the brightness of the distant pictures
import numpy as np,cv2,json,os
from treebake import l2s
G=json.load(open('out/cardgain.json')) if os.path.exists('out/cardgain.json') else {}
for sp in ('fir','pine','leaf','leaf2','bush'):
    a=np.load(f'out/cards2_{sp}.npy'); g=np.array(G.get(sp,[1,1,1]),np.float32); rgb=l2s(np.clip(a[...,:3]*g,0,1)); im=np.dstack([rgb[...,::-1],np.clip(a[...,3]*1.2,0,1)]); cv2.imwrite(f'out/cards_{sp}.png',(im*255+.5).astype(np.uint8)); print(sp,g)
