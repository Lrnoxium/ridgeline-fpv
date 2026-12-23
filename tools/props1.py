import sys; sys.path[:0]=['.']
from gl import G; import numpy as np, json
M='assets/models'
S=[('rock_moss_set_01',[0,1,2,3,4,5],420),('boulder_01',[0],700),('tree_stump_01',[0],500),('dead_tree_trunk_02',[0],520),('Barrel_01',[0],420),('old_tyre',[0],360),('concrete_road_barrier',[0],260),('covered_car',[0,1,2,3,4],1500)]
out=[]
for name,ms,tt in S:
    g=G(f'{M}/{name}/1k/{name}_1k.gltf')
    if name=='covered_car': ms=range(len(g.g['meshes']))
    for mi in ms:
        for m,P,N,U,I,at in g.prims(mi):
            nd=[n for n in g.g['nodes'] if n.get('mesh')==mi]; tr=np.array(nd[0].get('translation',[0,0,0])) if name=='covered_car' and nd else np.zeros(3); rq=nd[0].get('rotation') if nd and name=='covered_car' else None
            if rq: x,y,z,w=rq; R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); P=P@R.T; N=N@R.T
            sc=nd[0].get('scale',[1,1,1]) if nd and name=='covered_car' else [1,1,1]
            i=len(out); np.asarray(P*np.array(sc)+tr,np.float32).tofile(f'out/tmp/p{i}.P'); np.asarray(N,np.float32).tofile(f'out/tmp/p{i}.N'); np.asarray(U,np.float32).tofile(f'out/tmp/p{i}.U'); np.asarray(I,np.uint32).tofile(f'out/tmp/p{i}.I'); out.append(dict(name=name,mi=mi,target=tt if name!='covered_car' else (900 if len(I)>3000 else 120),tex=g.img(m)))
json.dump(out,open('out/tmp/props.json','w')); print(len(out))
