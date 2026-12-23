import cv2,numpy as np,os,json
from PIL import Image
D='assets/tex/'; O='../a/'; M='assets/models/'
from packtex import adj
def m(t): return dict(c=D+t+'_col_1k.jpg',n=D+t+'_nor_1k.jpg',r=D+t+'_rough_1k.jpg',ao=D+t+'_ao_1k.jpg')
import glob
def p(t):
    g=lambda *k: next((f for q in k for f in glob.glob(f'{M}{t}/1k/textures/*{q}*.jpg')),None); a=g('_arm'); 
    return dict(c=g('_diff','_col'),n=g('_nor_gl','_nor'),**({'arm':a} if a else {'ao':'x','r':g('_rough') or 'x'}))
L=[(m('concrete_layers_02'),dict(sat=.7,tgt=.50,con=1.25)),(m('dirty_concrete'),dict(sat=.8,tgt=.52,con=1.2)),(m('concrete_floor_02'),dict(sat=.6,tgt=.43,con=1.0)),(m('red_brick_plaster_patch_02'),dict(sat=.78,tgt=.42,con=1)),(m('worn_mossy_plasterwall'),dict(sat=.8,tgt=.52,con=1.15)),(m('castle_wall_varriation'),dict(sat=.62,tgt=.47,con=.95,gain=(1.03,1,.93))),(m('rusty_metal_04'),dict(sat=.9,tgt=.30)),(m('rusty_metal_02'),dict(sat=.75,tgt=.74,con=.8)),(m('concrete_debris'),dict(sat=.7,tgt=.50,con=1.3)),(m('weathered_planks'),dict(sat=.8,tgt=.33,con=1.2)),(None,None),
 (p('rock_moss_set_01'),dict(sat=.85,tgt=.37)),(m('rusty_painted_metal'),dict(sat=.8,tgt=.36)),(p('tree_stump_01'),dict(sat=.8,tgt=.33)),(p('dead_tree_trunk_02'),dict(sat=.8,tgt=.36)),(p('Barrel_01'),dict(tgt=.38)),(p('old_tyre'),dict()),(p('concrete_road_barrier'),dict(sat=.8,tgt=.5)),(p('covered_car'),dict(sat=.7))]
S=512; A=[];N=[];tot=0
for i,(f,k) in enumerate(L):
    if f is None:
        r=np.random.default_rng(1); g=__import__('scipy.ndimage').ndimage.gaussian_filter(r.standard_normal((S,S)),1.2,mode='wrap'); g/=g.std(); c=np.clip(.86+.02*g,0,1)[...,None]*np.ones(3); w=np.sin(np.arange(S)*np.pi/2)*.03; n=np.dstack([.5+.5*(w[None]*np.ones((S,1))),.5+.5*(w[:,None]*np.ones((1,S))),np.full((S,S),.62)]); a8=(c*255).astype(np.uint8); n8=(np.clip(n,0,1)*255).astype(np.uint8)
    else:
        rd=lambda q: cv2.resize(cv2.imread(q)[:,:,::-1],(S,S),interpolation=cv2.INTER_AREA)
        c=adj(rd(f['c']),**k); 
        if 'arm' in f: arm=rd(f['arm']); ao=arm[...,0]; ro=arm[...,1]
        else: ao=rd(f['ao'])[...,0] if os.path.exists(f['ao']) else np.full((S,S),255); ro=rd(f['r'])[...,0] if os.path.exists(f['r']) else np.full((S,S),200)
        c=c*(.55+.45*ao.astype(np.float32)/255)[...,None]; a8=(np.clip(c,0,1)*255+.5).astype(np.uint8); n=rd(f['n']); n8=np.dstack([n[...,0],n[...,1],ro]).astype(np.uint8)
    A.append(a8);N.append(n8)
# atlas strips: 19 layers stacked vertically in two files would be large; keep one file per layer pair packed side by side
os.makedirs(O,exist_ok=True)
for i in range(len(A)):
    Image.fromarray(np.hstack([A[i],N[i]])).save(f'{O}m{i}.webp',quality=80,method=6); tot+=os.path.getsize(f'{O}m{i}.webp')
print(len(A),'layers',tot//1024,'KB'); cv2.imwrite('out/tmp/mt.jpg',np.vstack([np.hstack([cv2.resize(a,(220,220)) for a in A[:10]]),np.hstack([cv2.resize(a,(220,220)) for a in (A[10:]+[A[0]])[:10]])])[:,:,::-1])
# bark
b=adj(cv2.resize(cv2.imread(D+'bark_Bark002.jpg')[:,:,::-1],(512,512),interpolation=cv2.INTER_AREA),sat=.55,tgt=.42,con=1.35); Image.fromarray((b*255).astype(np.uint8)).save(O+'bark.webp',quality=80,method=6)
# graffiti decals
c=cv2.imread(D+'graf_Color.jpg')[:,:,::-1]; o=cv2.imread(D+'graf_Opacity.jpg',0); c=cv2.resize(c,(1024,1024),interpolation=cv2.INTER_AREA); o=cv2.resize(o,(1024,1024),interpolation=cv2.INTER_AREA); k=(o>20).astype(np.uint8); Image.fromarray(np.dstack([c,o])).save(O+'graf.webp',quality=80,method=6,exact=True); print('graf',os.path.getsize(O+'graf.webp')//1024,'bark',os.path.getsize(O+'bark.webp')//1024)
