import json,numpy as np,os
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class G:
    def __init__(s,path):
        s.d=os.path.dirname(path); s.g=json.load(open(path)); s.b=[np.memmap(os.path.join(s.d,b['uri']),dtype=np.uint8,mode='r') for b in s.g['buffers']]
    def acc(s,i):
        a=s.g['accessors'][i]; v=s.g['bufferViews'][a['bufferView']]; dt=CT[a['componentType']]; n=NC[a['type']]
        off=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',0); sz=np.dtype(dt).itemsize*n
        buf=s.b[v['buffer']]
        if st and st!=sz:
            r=np.lib.stride_tricks.as_strided(buf[off:off+st*a['count']].view(np.uint8),shape=(a['count'],st),strides=(st,1))[:, :sz].copy().view(dt).reshape(-1,n)
        else: r=np.frombuffer(buf[off:off+sz*a['count']],dtype=dt).reshape(-1,n)
        if a.get('normalized'): r=r.astype(np.float32)/np.iinfo(dt).max
        return r
    def prims(s,mesh):
        for p in s.g['meshes'][mesh]['primitives']:
            at=p['attributes']; yield s.g['materials'][p['material']]['name'], s.acc(at['POSITION']), s.acc(at['NORMAL']), (s.acc(at['TEXCOORD_0']) if 'TEXCOORD_0' in at else np.zeros((s.g['accessors'][at['POSITION']]['count'],2),np.float32)), s.acc(p['indices']).reshape(-1,3).astype(np.int64), at
    def img(s,mat):
        m=[m for m in s.g['materials'] if m['name']==mat][0]
        def u(t):
            if not t: return None
            return os.path.join(s.d,s.g['images'][s.g['textures'][t['index']]['source']]['uri'])
        pbr=m.get('pbrMetallicRoughness',{})
        return dict(c=u(pbr.get('baseColorTexture')),mr=u(pbr.get('metallicRoughnessTexture')),n=u(m.get('normalTexture')),alpha=m.get('alphaMode','OPAQUE'),ds=m.get('doubleSided'))
