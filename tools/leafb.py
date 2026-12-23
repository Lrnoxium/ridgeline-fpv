# leaves of the big broadleaf tree: same leaf shape as the small tree (leaflets of the source model are too fine to read), its own sprays and the big tree's colour
import sys; sys.path[:0]=['.']
import treecards as TC
from treecards import *
v=[v for v in VAR if v[0]=='small'][0]; parts,fol,M=load(v); TC.MASK=M; s=Scene(parts,M); H=max(p[0][:,1].max() for p in parts); s.ao(max(.05,H/170),k=.6); me=json.load(open('out/trees.json'))['small']; cen,rad=np.array(me['cen']),np.array(me['rad'])
keep=np.load('out/cards2_leaf2.npy'); SP['leaf2']={**SP['leaf2'],'h':(.74,.74),'cov':.52}
rg=np.random.default_rng; TC.np.random.default_rng=lambda k=0: rg(k+77)      # other sprays than the small tree's
tiles2('leaf2',s,parts,fol,cen,rad,2.1); a=np.load('out/cards2_leaf2.npy'); np.save('out/cards2_leaf2.npy',keep)
j=np.load('out/cards2_leafj.npy'); mj=j[...,:3][j[...,3]>.5].mean(0); ma=a[...,:3][a[...,3]>.5].mean(0); print('jakaranda',mj,'yeni',ma,'oran',mj/ma); a[...,:3]*=mj/ma; np.save('out/cards2_leaf.npy',a)
