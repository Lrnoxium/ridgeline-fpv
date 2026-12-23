import cv2
from PIL import Image
O='../a/'
for i,t in enumerate(('fir','pine','leaf','leaf2','bush')): im=cv2.imread(f'out/cards_{t}.png',-1)[:,:,[2,1,0,3]]; Image.fromarray(im).save(f'{O}tc{i}.webp',quality=80,method=6,alpha_quality=80,exact=True)
