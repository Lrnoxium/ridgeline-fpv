import {MeshoptSimplifier as S,MeshoptEncoder as E} from 'meshoptimizer'; import fs from 'fs'; await S.ready; S.useExperimentalFeatures=true;
const L=JSON.parse(fs.readFileSync('out/tmp/props.json'));
const f=(p,T)=>{const b=fs.readFileSync(p);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
for(let i=0;i<L.length;i++){const P=f(`out/tmp/p${i}.P`,Float32Array),N=f(`out/tmp/p${i}.N`,Float32Array),U=f(`out/tmp/p${i}.U`,Float32Array),I=f(`out/tmp/p${i}.I`,Uint32Array);
 const A=new Float32Array(P.length/3*2);A.set(U); let [ix,err]=S.simplifyWithAttributes(I,P,3,A,2,[.35,.35],null,Math.min(L[i].target*3,I.length),.6,[]);
 const [rm,n]=S.compactMesh(ix); const np=new Float32Array(n*3),nn=new Float32Array(n*3),nu=new Float32Array(n*2); for(let v=0;v<rm.length;v++){const r=rm[v];if(r===0xffffffff)continue;for(let k=0;k<3;k++){np[r*3+k]=P[v*3+k];nn[r*3+k]=N[v*3+k];}nu[r*2]=U[v*2];nu[r*2+1]=U[v*2+1];}
 fs.writeFileSync(`out/tmp/q${i}.P`,Buffer.from(np.buffer));fs.writeFileSync(`out/tmp/q${i}.N`,Buffer.from(nn.buffer));fs.writeFileSync(`out/tmp/q${i}.U`,Buffer.from(nu.buffer));fs.writeFileSync(`out/tmp/q${i}.I`,Buffer.from(new Uint32Array(ix).buffer)); console.log(L[i].name,L[i].mi,I.length/3,'->',ix.length/3,'v',n,'err',err.toFixed(3));}
