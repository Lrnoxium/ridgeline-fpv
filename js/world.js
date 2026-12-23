// World data: heights, forest, static structures, collision queries. No drawing here.
import {clamp,mix,sstep,rng,mat4,DEG} from './util.js';
export const N=2048,C=2,NF=1024,CF=16;
export class World{
  constructor(){this.H=null;this.F=null}
  // ---- heights
  setHeights(h,f){this.H=h;this.F=f}
  far(x,z){const u=clamp(x/CF+NF/2,0,NF-1.001),v=clamp(z/CF+NF/2,0,NF-1.001),i=u|0,j=v|0,a=u-i,b=v-j,F=this.F,k=j*NF+i;return(F[k]*(1-a)+F[k+1]*a)*(1-b)+(F[k+NF]*(1-a)+F[k+NF+1]*a)*b}
  h(x,z){const u=x/C+N/2,v=z/C+N/2;if(u<1||v<1||u>N-2.01||v>N-2.01)return this.far(x,z);const i=u|0,j=v|0,a=u-i,b=v-j,H=this.H,k=j*N+i;return(H[k]*(1-a)+H[k+1]*a)*(1-b)+(H[k+N]*(1-a)+H[k+N+1]*a)*b}
  nrm(x,z,e=1,o=[0,0,0]){const a=this.h(x+e,z)-this.h(x-e,z),b=this.h(x,z+e)-this.h(x,z-e),l=Math.hypot(a,2*e,b);o[0]=-a/l;o[1]=2*e/l;o[2]=-b/l;return o}
  // ---- control map (forest, path, variation) as bytes
  ctl(x,z,c){const u=x/C+N/2|0,v=z/C+N/2|0;if(u<0||v<0||u>=N||v>=N)return 0;return this.K[(v*N+u)*4+c]/255}
  // ---- height range pyramid for terrain culling: level 0 = 16 m blocks over the 16 km square
  pyramid(){const n=1024,L=[];let mn=new Float32Array(n*n).fill(1e9),mx=new Float32Array(n*n).fill(-1e9);const F=this.F,H=this.H;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){let a=1e9,b=-1e9;for(let q=0;q<2;q++)for(let p=0;p<2;p++){const v=F[Math.min(j+q,NF-1)*NF+Math.min(i+p,NF-1)];if(v<a)a=v;if(v>b)b=v}mn[j*n+i]=a;mx[j*n+i]=b}
    const o=(NF-N/8)/2;for(let j=0;j<N/8;j++)for(let i=0;i<N/8;i++){let a=1e9,b=-1e9;for(let q=0;q<=8;q++)for(let p=0;p<=8;p++){const v=H[Math.min(j*8+q,N-1)*N+Math.min(i*8+p,N-1)];if(v<a)a=v;if(v>b)b=v}const k=(j+o)*n+i+o;mn[k]=Math.min(mn[k],a);mx[k]=Math.max(mx[k],b)}
    L.push([mn,mx]);for(let m=n>>1;m>=1;m>>=1){const[a,b]=L[L.length-1],w=m*2,c=new Float32Array(m*m),d=new Float32Array(m*m);for(let j=0;j<m;j++)for(let i=0;i<m;i++){const k=j*2*w+i*2;c[j*m+i]=Math.min(a[k],a[k+1],a[k+w],a[k+w+1]);d[j*m+i]=Math.max(b[k],b[k+1],b[k+w],b[k+w+1])}L.push([c,d])}this.pyr=L}
  // ---- forest: deterministic, so collisions and pictures agree
  plant(T,blockers){const R=rng(77),cs=this.cs=128,nc=this.nc=N*C/cs,S=5.0,out=[],m=cs/S|0,st=cs/m;this.cells=[];let total=0;
    const X=[],Y=[],Z=[],I=[];
    for(let cj=0;cj<nc;cj++)for(let ci=0;ci<nc;ci++){const start=total,x0=ci*cs-N*C/2,z0=cj*cs-N*C/2;let y0=1e9,y1=-1e9;const list=[];
      for(let j=0;j<m;j++)for(let i=0;i<m;i++){const x=x0+(i+.12+R()*.76)*st,z=z0+(j+.12+R()*.76)*st,r=R(),r2=R(),r3=R(),r4=R(),fd=this.ctl(x,z,0);if(r>fd*.94+.0025)continue;const y=this.h(x,z);if(y<1.4)continue;const e=1.6,sl=Math.hypot(this.h(x+e,z)-this.h(x-e,z),this.h(x,z+e)-this.h(x,z-e))/(2*e);if(sl>.95)continue;if(x*x+z*z>16e4&&y-.25*(this.h(x+22,z)+this.h(x-22,z)+this.h(x,z+22)+this.h(x,z-22))>3.2)continue;
        if(fd<.02&&(this.ctl(x,z,1)>.25))continue;let bad=false;for(const b of blockers)if((x-b[0])**2+(z-b[1])**2<b[2]*b[2]){bad=true;break}if(bad)continue;
        let v,s;const n=Math.sin(x*.0061+1.3)*Math.cos(z*.0053)+.5*Math.sin(x*.017+z*.013),low=sstep(330,60,y),edge=sstep(.62,.12,fd);
        if(fd<.02){if(r2<.45){v=7;s=.8+r3*.7}else if(r2<.8&&y<220){v=r3<.35?5:6;s=.8+r4*.4}else{v=2;s=.7+r3*.6}}
        else if(r2<edge*.34*low){v=r3<.30?5:6;s=.75+r4*.5}else if(r2<edge*.34*low+.16*edge+.04){v=7;s=.8+r3*.8}else if(r2>.86){v=2;s=.65+r3*.7}else{const pine=n+(r3-.5)*1.1>.12-.0008*(y-200);v=pine?(r4<.55?3:4):(r4<.55?0:1);s=(.78+r4*.42)*mix(1,.72,sstep(560,900,y))}
        list.push([x,y-.12*s,z,v,s,R()*256|0,(R()*70|0)+185,R()]);if(y<y0)y0=y;if(y+22>y1)y1=y+22}
      list.sort((a,b)=>a[7]-b[7]);for(const t of list){X.push(t[0]);Y.push(t[1]);Z.push(t[2]);I.push(clamp(Math.round(t[4]*100),0,255)|t[5]<<8|t[3]<<16|t[6]<<24)}total+=list.length;this.cells.push({s:start,n:list.length,x:x0,z:z0,y0:list.length?y0:0,y1:list.length?y1:0})}
    this.nt=total;const d=this.TD=new Float32Array(total*4),u=this.TU=new Uint32Array(d.buffer);for(let i=0;i<total;i++){d[i*4]=X[i];d[i*4+1]=Y[i];d[i*4+2]=Z[i];u[i*4+3]=I[i]>>>0}this.T=T;return total}
  tree(i){const u=this.TU[i*4+3];return{x:this.TD[i*4],y:this.TD[i*4+1],z:this.TD[i*4+2],s:(u&255)/100,r:(u>>>8&255)/256*Math.PI*2,v:u>>>16&255}}
  // ---- collision triangles
  buildBVH(tri){const n=tri.length/9,ix=new Uint32Array(n),ce=new Float32Array(n*3),bb=new Float32Array(n*6);for(let i=0,p=0,q=0,r=0;i<n;i++,p+=9,q+=6,r+=3){ix[i]=i;for(let k=0;k<3;k++){const a=tri[p+k],b=tri[p+3+k],c=tri[p+6+k];let lo=a<b?a:b,hi=a>b?a:b;if(c<lo)lo=c;if(c>hi)hi=c;bb[q+k]=lo;bb[q+3+k]=hi;ce[r+k]=(a+b+c)/3}}
    const N6=new Float32Array(n*12+12),lk=new Int32Array(n*4+4);let nn=0;const rec=(s,e)=>{const id=nn*2,o=nn*6;nn++;let x0=1e9,y0=1e9,z0=1e9,x1=-1e9,y1=-1e9,z1=-1e9,u0=1e9,v0=1e9,w0=1e9,u1=-1e9,v1=-1e9,w1=-1e9;
      for(let i=s;i<e;i++){const t=ix[i],q=t*6,r=t*3;let v=bb[q];if(v<x0)x0=v;v=bb[q+1];if(v<y0)y0=v;v=bb[q+2];if(v<z0)z0=v;v=bb[q+3];if(v>x1)x1=v;v=bb[q+4];if(v>y1)y1=v;v=bb[q+5];if(v>z1)z1=v;v=ce[r];if(v<u0)u0=v;if(v>u1)u1=v;v=ce[r+1];if(v<v0)v0=v;if(v>v1)v1=v;v=ce[r+2];if(v<w0)w0=v;if(v>w1)w1=v}
      N6[o]=x0;N6[o+1]=y0;N6[o+2]=z0;N6[o+3]=x1;N6[o+4]=y1;N6[o+5]=z1;if(e-s<=6){lk[id]=s;lk[id+1]=-(e-s);return id}
      let a=0,lo=u0,hi=u1;if(v1-v0>hi-lo){a=1;lo=v0;hi=v1}if(w1-w0>hi-lo){a=2;lo=w0;hi=w1}const m=(lo+hi)/2;let i=s,j=e-1;while(i<=j){if(ce[ix[i]*3+a]<m)i++;else{const t=ix[i];ix[i]=ix[j];ix[j]=t;j--}}if(i===s||i===e)i=(s+e)>>1;rec(s,i);lk[id]=rec(i,e);lk[id+1]=1;return id};
    rec(0,n);this.B={n:N6.slice(0,nn*6),l:lk.slice(0,nn*2),ix,tri}}
  // triangles whose box touches a sphere, copied into a flat list
  near(x,y,z,r,out){out.length=0;const B=this.B;if(!B)return out;const st=[0],n=B.n,l=B.l;while(st.length){const id=st.pop()/2|0,k=id*6;if(x+r<n[k]||y+r<n[k+1]||z+r<n[k+2]||x-r>n[k+3]||y-r>n[k+4]||z-r>n[k+5])continue;if(l[id*2+1]<0){for(let i=l[id*2],e=i-l[id*2+1];i<e;i++)out.push(B.ix[i]*9)}else st.push((id+1)*2,l[id*2])}return out}
  // first hit of a segment against structures: returns t or 1
  ray(a,d,tm=1){const B=this.B;if(!B)return tm;const n=B.n,l=B.l,T=B.tri,st=[0],ix=1/(d[0]||1e-9),iy=1/(d[1]||1e-9),iz=1/(d[2]||1e-9);while(st.length){const id=st.pop()/2|0,k=id*6;let t0=(n[k]-a[0])*ix,t1=(n[k+3]-a[0])*ix,lo=Math.min(t0,t1),hi=Math.max(t0,t1);t0=(n[k+1]-a[1])*iy;t1=(n[k+4]-a[1])*iy;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));t0=(n[k+2]-a[2])*iz;t1=(n[k+5]-a[2])*iz;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));if(hi<Math.max(lo,0)||lo>tm)continue;
      if(l[id*2+1]<0){for(let i=l[id*2],e=i-l[id*2+1];i<e;i++){const q=B.ix[i]*9,e1x=T[q+3]-T[q],e1y=T[q+4]-T[q+1],e1z=T[q+5]-T[q+2],e2x=T[q+6]-T[q],e2y=T[q+7]-T[q+1],e2z=T[q+8]-T[q+2],px=d[1]*e2z-d[2]*e2y,py=d[2]*e2x-d[0]*e2z,pz=d[0]*e2y-d[1]*e2x,det=e1x*px+e1y*py+e1z*pz;if(Math.abs(det)<1e-12)continue;const f=1/det,sx=a[0]-T[q],sy=a[1]-T[q+1],sz=a[2]-T[q+2],u=(sx*px+sy*py+sz*pz)*f;if(u<0||u>1)continue;const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=(d[0]*qx+d[1]*qy+d[2]*qz)*f;if(v<0||u+v>1)continue;const t=(e2x*qx+e2y*qy+e2z*qz)*f;if(t>1e-5&&t<tm)tm=t}}
      else st.push((id+1)*2,l[id*2])}return tm}
  // clear line of sight between two points (terrain + structures), 0 blocked .. 1 clear, soft near the ground
  los(a,b){const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],D=Math.hypot(dx,dy,dz);let c=1;const n=clamp(D/14|0,4,60);for(let i=1;i<n;i++){const t=i/n,x=a[0]+dx*t,y=a[1]+dy*t,z=a[2]+dz*t,g=this.h(x,z),fr=.6*Math.sqrt(D*t*(1-t)*.052)+.3;c=Math.min(c,clamp((y-g)/fr*.5+.5,0,1));if(this.ctl(x,z,0)>.35&&y<g+13)c-=.012*this.ctl(x,z,0)*(D/n)/14}
    // walls between the two points, counted surface by surface
    let w=0,o=a,d=[dx,dy,dz];for(let i=0;i<14;i++){const t=this.ray(o,d,1);if(t>=1)break;w++;const e=t+.02/D;o=[o[0]+d[0]*e,o[1]+d[1]*e,o[2]+d[2]*e];d=[b[0]-o[0],b[1]-o[1],b[2]-o[2]];if(e>=1)break}return[clamp(c,0,1),w/2]}
}
// binary blob reader (byte planes, deltas)
export function reader(bytes){const TY={u8:Uint8Array,i8:Int8Array,u16:Uint16Array,i16:Int16Array,u32:Uint32Array,f32:Float32Array};
  return([o,n,t,pl])=>{const A=TY[t],w=A.BYTES_PER_ELEMENT;if(!pl){const c=bytes.slice(o,o+n*w);return new A(c.buffer,0,n)}const r=new Uint8Array(n*w);for(let b=0;b<w;b++){const s=o+b*n;for(let i=0;i<n;i++)r[i*w+b]=bytes[s+i]}return new A(r.buffer)}}
export function meshArrays(m,rd){const q=rd(m.P),n=m.n,P=new Float32Array(n*3);for(let k=0;k<3;k++){let a=0;for(let i=0;i<n;i++){a=a+q[i*3+k]&65535;P[i*3+k]=a*m.sc+m.lo[k]}}const z=rd(m.I),I=new Uint32Array(m.ni);let a=0;for(let i=0;i<m.ni;i++){const v=z[i];a+=v&1?-(v+1)/2:v/2;I[i]=a}return{n,P,N:rd(m.N),T:rd(m.T),L:rd(m.L),C:rd(m.C),I,nc:m.nc}}
export function unheight(px,n,scale,a,off){const H=new Float32Array(n*n),q=new Int32Array(n*n);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i,r=px[k*4]<<8|px[k*4+1],d=r&1?-(r+1>>1):r>>1;const p=j===0?(i===0?0:q[k-1]):i===0?q[k-n]:q[k-1]+q[k-n]-q[k-n-1];const v=(p+d)&65535;q[k]=v;const t=v/scale;H[k]=t*t*a-off}return H}
