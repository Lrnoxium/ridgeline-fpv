// Small math + WebGL helpers
export const clamp=(x,a,b)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t, sstep=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)}, DEG=Math.PI/180;
export const V=(x=0,y=0,z=0)=>[x,y,z];
export const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], len=a=>Math.hypot(a[0],a[1],a[2]), norm=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]};
// quaternion [x,y,z,w], body -> world
export const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
export const qnorm=q=>{const l=Math.hypot(...q)||1;return q.map(v=>v/l)}, qaxis=(ax,an)=>{const s=Math.sin(an/2);return[ax[0]*s,ax[1]*s,ax[2]*s,Math.cos(an/2)]};
export const qmat=q=>{const[x,y,z,w]=q;return[1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)]}; // columns
export const qrot=(q,v)=>{const m=qmat(q);return[m[0]*v[0]+m[3]*v[1]+m[6]*v[2],m[1]*v[0]+m[4]*v[1]+m[7]*v[2],m[2]*v[0]+m[5]*v[1]+m[8]*v[2]]};
export const qslerp=(a,b,t)=>{let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],s=1;if(d<0){d=-d;s=-1}if(d>.9995)return qnorm(a.map((v,i)=>v+(b[i]*s-v)*t));const th=Math.acos(d),k=Math.sin(th);const u=Math.sin((1-t)*th)/k,w=Math.sin(t*th)/k*s;return a.map((v,i)=>v*u+b[i]*w)};
export const mat4={
  mul(a,b,o=new Float32Array(16)){const r=[];for(let c=0;c<4;c++)for(let i=0;i<4;i++)r[c*4+i]=a[i]*b[c*4]+a[4+i]*b[c*4+1]+a[8+i]*b[c*4+2]+a[12+i]*b[c*4+3];o.set(r);return o},
  persp(fx,fy,n,f){return new Float32Array([fx,0,0,0,0,fy,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0])},
  ortho(l,r,b,t,n,f){return new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1])},
  view(p,r,u,b){return new Float32Array([r[0],u[0],b[0],0,r[1],u[1],b[1],0,r[2],u[2],b[2],0,-dot(r,p),-dot(u,p),-dot(b,p),1])},
  trs(p,q,s=1){const m=qmat(q);return new Float32Array([m[0]*s,m[1]*s,m[2]*s,0,m[3]*s,m[4]*s,m[5]*s,0,m[6]*s,m[7]*s,m[8]*s,0,p[0],p[1],p[2],1])},
  yaw(a,p,s=1){const c=Math.cos(a)*s,n=Math.sin(a)*s;return new Float32Array([c,0,-n,0,0,s,0,0,n,0,c,0,p[0],p[1],p[2],1])},
  pt(m,v){return[m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]]}
};
export const planes=m=>{const P=[],r=i=>[m[i],m[4+i],m[8+i],m[12+i]],w=r(3);for(const[i,s]of[[0,1],[0,-1],[1,1],[1,-1],[2,1]]){const a=r(i),p=w.map((v,k)=>v+s*a[k]),l=Math.hypot(p[0],p[1],p[2]);P.push(p.map(v=>v/l))}return P};
export const inBox=(P,x0,y0,z0,x1,y1,z1)=>{for(let i=0;i<P.length;i++){const p=P[i];if(p[0]*(p[0]>0?x1:x0)+p[1]*(p[1]>0?y1:y0)+p[2]*(p[2]>0?z1:z0)+p[3]<0)return false}return true};
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
export function program(gl,name,vs,fs,def=''){
  const H='#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;precision highp sampler2DShadow;\n'+def+'\n';
  const mk=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,H+s);gl.compileShader(o);return o}, p=gl.createProgram(),a=mk(gl.VERTEX_SHADER,vs),b=mk(gl.FRAGMENT_SHADER,fs);gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);
  return{p,name,u:{},check(){
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost()){const e=(gl.getShaderInfoLog(a)||'')+(gl.getShaderInfoLog(b)||'')+(gl.getProgramInfoLog(p)||'');throw new Error('Shader '+name+': '+e.slice(0,900))}
    const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);let t=0;gl.useProgram(p);
    for(let i=0;i<n;i++){const f=gl.getActiveUniform(p,i),nm=f.name.replace(/\[0\]$/,''),l=gl.getUniformLocation(p,f.name);if(l===null)continue;this.u[nm]=l}
    const bi=gl.getUniformBlockIndex(p,'Fr');if(bi!==gl.INVALID_INDEX)gl.uniformBlockBinding(p,bi,0);gl.deleteShader(a);gl.deleteShader(b);return this}}
}
