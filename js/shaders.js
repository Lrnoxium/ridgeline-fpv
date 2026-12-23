// All GLSL. Shared frame block, lighting, fog and tone curve first, then one entry per pass.
const COMMON=`
layout(std140) uniform Fr{mat4 uVP;mat4 uS0;mat4 uS1;vec4 uCam;vec4 uSun;vec4 uSunC;vec4 uFog;vec4 uWind;vec4 uMisc;vec4 uSkyUp;vec4 uDrone;vec4 uSH[9];vec4 uDq;vec4 uDs;vec4 uDp;vec4 uDr;};
const float PI=3.14159265;
float sat(float x){return clamp(x,0.,1.);}
vec3 irr(vec3 n){return max(uSH[0].rgb*.282095+.488603*(uSH[1].rgb*n.y+uSH[2].rgb*n.z+uSH[3].rgb*n.x)+1.092548*(uSH[4].rgb*n.x*n.y+uSH[5].rgb*n.y*n.z+uSH[7].rgb*n.x*n.z)+uSH[6].rgb*.315392*(3.*n.z*n.z-1.)+uSH[8].rgb*.546274*(n.x*n.x-n.y*n.y),vec3(.02));}
vec3 skyDec(vec3 e){return (exp2(e*6.59991)-1.)*.125;}
vec2 skyUV(vec3 d){return vec2((atan(d.x,-d.z)-uFog.w)*.15915494,(1.5707963-asin(clamp(d.y,-1.,1.)))*.56588424);}

// slow cloud shadows drifting with the wind; uWind.w: how much light they take
float cloud(vec2 p){if(uWind.w<.01)return 1.;p-=uWind.xy*uCam.w*(3.+uWind.z*1.4);vec2 q=p*.0047;float a=sin(q.x+1.7*sin(q.y*.83+.4))*sin(q.y*1.07+1.4*sin(q.x*.71+2.1)),b=sin(q.x*2.7+q.y*1.9+1.6*sin(q.y*2.3))*.32+sin(q.y*5.3-q.x*4.1+1.2*sin(q.x*3.7))*.13;return 1.-uWind.w*smoothstep(.16,.52,a+b);}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
`;
const FOGV=`
uniform sampler2D uSky;
vec3 fogCol(vec3 w){vec3 d=normalize(w-uCam.xyz);d.y=max(d.y,.02)*.6+.012;d=normalize(d);return skyDec(textureLod(uSky,skyUV(d),5.).rgb);}
`;
const LIGHT=`
uniform highp sampler2DShadow uSh0,uSh1;in float vCl;
const vec2 PD[6]=vec2[6](vec2(-.62,-.35),vec2(.55,-.62),vec2(-.18,.72),vec2(.78,.32),vec2(-.88,.28),vec2(.05,-.02));
float pcf(sampler2DShadow s,vec3 p,float r){float a=hash(gl_FragCoord.xy)*6.283,c=cos(a),n=sin(a);mat2 m=mat2(c,n,-n,c)*r;float v=0.;
#ifdef LOWSH
 for(int i=0;i<3;i++)v+=texture(s,vec3(p.xy+m*PD[i*2],p.z));return v/3.;
#else
 for(int i=0;i<6;i++)v+=texture(s,vec3(p.xy+m*PD[i],p.z));return v/6.;
#endif
}
float shadow0(vec3 w,vec3 n){vec3 p=(uS0*vec4(w+n*uDs.z,1.)).xyz;vec2 q=abs(p.xy-.5);float e=max(q.x,q.y);float s=1.;if(e<.485&&p.z<1.){s=pcf(uSh0,p,uMisc.x);if(e<.43)return s;}
 p=(uS1*vec4(w+n*.22,1.)).xyz;q=abs(p.xy-.5);float f=max(q.x,q.y);if(f>.49||p.z>1.)return s;float t=mix(pcf(uSh1,p,uMisc.y),1.,smoothstep(.40,.49,f));return e<.485?mix(s,t,smoothstep(.43,.485,e)):t;}
// the quad's own shadow comes from its outline instead of a texture, so it stays sharp on the ground; penumbra grows with distance.
// uDp: front and rear motor places (xf,xr,zf,zr), uDr: rotor radius, half arm width, half body width and length. The garage uses a real shadow map instead (uDs.w)
float quadSh(vec3 p){vec3 d=uDrone.xyz-p;float t=dot(d,uSun.xyz);if(uDs.x<.5||uDs.w>.5||t<0.||t>30.)return 1.;vec3 m=d-uSun.xyz*t;vec2 e=vec2(max(uDp.x,uDp.y),max(uDp.z,uDp.w))+uDr.x;if(dot(m,m)>dot(e,e))return 1.;
 vec4 q=uDq;vec3 X=vec3(1.-2.*(q.y*q.y+q.z*q.z),2.*(q.x*q.y+q.w*q.z),2.*(q.x*q.z-q.w*q.y)),Y=vec3(2.*(q.x*q.y-q.w*q.z),1.-2.*(q.x*q.x+q.z*q.z),2.*(q.y*q.z+q.w*q.x)),Z=cross(X,Y);
 float c=dot(uSun.xyz,Y);c=abs(c)<.2?(c<0.?-.2:.2):c;vec3 h=uSun.xyz*(dot(d,Y)/c)-d;vec2 G=vec2(dot(h,X),dot(h,Z)),g=abs(G),mo=G.y<0.?uDp.xz:uDp.yw;float w=.0022+t*.0047,ml=length(mo);vec2 ax=mo/ml;
 float arm=length(g-ax*clamp(dot(g,ax),0.,ml))-uDr.y,body=max(g.x-uDr.z,g.y-uDr.w),mt=length(g-mo)-uDr.y*1.75,pr=length(g-mo)-uDr.x;
 float k=1.-smoothstep(-w,w,min(min(arm,body),mt));k=max(k,(1.-smoothstep(-w,w,pr))*uDs.y);return 1.-k*min(1.,.024/w);}
float quadAo(vec3 p,vec3 n){vec3 d=uDrone.xyz-p;float h=dot(d,n);if(uDs.x<.5||h<0.||h>.8)return 1.;vec3 m=d-n*h;float s=.1126/length(uDp.yw),r=length(m)*s;return 1.-.60*exp(-h*6.5*s)*(1.-smoothstep(.02,.18,r));}
float shadow(vec3 w,vec3 n){if(uSun.w<.5)return 1.;float cl=vCl;
#if defined(DYN)||defined(REFL)
 return cl*shadow0(w,n);
#else
 return cl*shadow0(w,n)*quadSh(w);
#endif
}
// leaves and grass hide the grain of a coarse shadow: two reads are enough there
float shadowL(vec3 w,vec3 n){if(uSun.w<.5)return 1.;vec3 p=(uS0*vec4(w+n*uDs.z,1.)).xyz;vec2 q=abs(p.xy-.5);float r=uMisc.x;bool a=max(q.x,q.y)<.47&&p.z<1.;if(!a){p=(uS1*vec4(w+n*.22,1.)).xyz;q=abs(p.xy-.5);float f=max(q.x,q.y);if(f>.48||p.z>1.)return vCl;r=uMisc.y;}
 float g=hash(gl_FragCoord.xy)*6.283;vec2 d=vec2(cos(g),sin(g))*r*.55;if(a)return vCl*.5*(texture(uSh0,vec3(p.xy+d,p.z))+texture(uSh0,vec3(p.xy-d,p.z)));return vCl*.5*(texture(uSh1,vec3(p.xy+d,p.z))+texture(uSh1,vec3(p.xy-d,p.z)));}
float ign(vec2 p){return fract(52.9829189*fract(.06711056*p.x+.00583715*p.y));}
#ifdef REFL
vec3 tone(vec3 c){return sqrt(clamp(c*.125,0.,1.));}
#else
vec3 tone(vec3 c){c*=uSunC.w;c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=clamp(c,0.,1.);return pow(c,vec3(.4545));}
#endif
vec3 fogT(vec3 w){vec3 v=w-uCam.xyz;float d=length(v),y=v.y/max(d,1e-3),k=uFog.y*y,a=uFog.x*exp(-max(uCam.y-uFog.z,-40.)*uFog.y)*(abs(k)>1e-5?(1.-exp(-min(d*k,60.)))/k:d);return exp(-max(a,0.)*vec3(.80,1.,1.34));}
vec4 fin(vec3 c,vec3 w,vec3 fc){vec3 t=fogT(w);float d=distance(w,uCam.xyz);
#ifdef REFL
 return vec4(tone(c*t+fc*(1.-t)),1.);
#else
 return vec4(tone(c*t+fc*(1.-t)),1./(1.+.25*d));
#endif
}
vec3 bump(vec3 N,vec3 p,vec2 uv,vec2 b,float s){vec3 a=dFdx(p),c=dFdy(p);vec2 u=dFdx(uv),v=dFdy(uv);vec3 x=cross(c,N),y=cross(N,a),T=x*u.x+y*v.x,B=x*u.y+y*v.y;float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));b=(b*2.-1.)*s;return normalize(N*sqrt(max(1.-dot(b,b),.05))+T*k*b.x+B*k*b.y);}
float ggx(vec3 N,vec3 V,vec3 L,float r){vec3 H=normalize(V+L);float a=r*r,a2=a*a,h=sat(dot(N,H)),d=h*h*(a2-1.)+1.;float l=sat(dot(L,H));return a2/(4.*d*d*max(.1,l*l)*(r+.5));}
`;
const HEIGHT=`
uniform highp sampler2D uH,uHF;
float hTex(highp sampler2D s,vec2 u,int n){u=clamp(u,vec2(0.),vec2(float(n)-1.001));ivec2 i=ivec2(u);vec2 f=u-vec2(i);float a=texelFetch(s,i,0).r,b=texelFetch(s,i+ivec2(1,0),0).r,c=texelFetch(s,i+ivec2(0,1),0).r,d=texelFetch(s,i+ivec2(1,1),0).r;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float hNear(vec2 w){return hTex(uH,w*.5+1024.,2048);}
float hFar(vec2 w){return hTex(uHF,w*.0625+512.,1024);}
float height(vec2 w){return max(abs(w.x),abs(w.y))<2044.?hNear(w):hFar(w);}
`;
const FSQ=`void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`;
export const S={};
// ---------------------------------------------------------------- terrain
S.terrain=[COMMON+FOGV+HEIGHT+`
in vec2 aG;in vec4 iN;uniform float uK;out vec3 vW;out vec3 vF;out float vCl;
void main(){float n=iN.w,cell=iN.z/n;vec2 g=aG,w=iN.xy+g*cell;float d=length(vec3(w-uCam.xz,uMisc.z)),e=2.*iN.z*uK,m=clamp((d-e*.8)/(e*.2),0.,1.);vec2 odd=fract(g*.5)*2.;w-=odd*cell*m;
 float h=cell>11.?hFar(w):cell>5.?mix(height(w),hFar(w),m):height(w);vW=vec3(w.x,h,w.y);vF=fogCol(vW);vCl=cloud(w);gl_Position=uVP*vec4(vW,1.);}`,
COMMON+LIGHT+`
in vec3 vW;in vec3 vF;out vec4 o;uniform sampler2D uTN,uTF,uCtl,uMQ,uMF;uniform sampler2DArray uTA,uTM;uniform vec3 uAv[8];uniform float uClipY;
vec2 gx,gy,bw;vec3 px,py;
vec3 al(int l,vec2 u,float s){return textureGrad(uTA,vec3(u*s,float(l)),gx*s,gy*s).rgb;}
// a texture whose grain is too small to see from here is only its average colour: no fetch
vec3 fi(int l,vec2 u,float s,float k){return k<.01?uAv[l]:mix(uAv[l],al(l,u,s),k);}
// cliffs: seen from the side the wall faces, both sides only near the diagonal
vec3 tri(int l,float s,float k){if(k<.01)return uAv[l];vec3 r=vec3(0.),p=vW*s,a=px*s,b=py*s;if(bw.x>0.)r+=textureGrad(uTA,vec3(p.z,-p.y,float(l)),vec2(a.z,-a.y),vec2(b.z,-b.y)).rgb*bw.x;if(bw.y>0.)r+=textureGrad(uTA,vec3(p.x,-p.y,float(l)),vec2(a.x,-a.y),vec2(b.x,-b.y)).rgb*bw.y;return mix(uAv[l],r,k);}
void main(){vec2 q=vW.xz;px=dFdx(vW);py=dFdy(vW);gx=px.xz;gy=py.xz;
#ifdef REFL
 if(vW.y<uClipY)discard;
#endif
 bool nr=max(abs(q.x),abs(q.y))<2040.;vec4 g=nr?texture(uTN,q/4096.+.500244):texture(uTF,q/16384.+.5+.00049);vec3 N;vec2 e=g.xy*2.-1.;N.xz=e*abs(e);N.y=sqrt(max(1.-dot(N.xz,N.xz),.02));
 float dist=distance(vW,uCam.xyz),t=length(N.xz)/N.y;vec4 c=nr?texture(uCtl,q/4096.+.500244):vec4(0.,0.,.5,0.);
 // broad patches of colour, worked out once: x, y, z slow, w finer
 vec4 mq=nr?texture(uMQ,q/4096.+.5):texture(uMF,q/16384.+.5);vec3 mac=mq.xyz;float mid=mq.w;
 if(!nr)c.r=smoothstep(.42,.62,mac.z)*smoothstep(1050.,700.,vW.y+mac.y*250.)*smoothstep(.95,.6,t);
#ifdef REFL
 float kf=0.,kc=0.,nb=0.;
#else
 float kf=1.-smoothstep(110.,240.,dist),kc=1.-smoothstep(900.,1900.,dist),nb=1.-smoothstep(28.,85.,dist);
#endif
 float far=smoothstep(60.,260.,dist),v=(mac.x-.5)*.45+(mac.y-.5)*.5;vec3 col,b=vec3(.5,.5,.5);float ro=.92;
 // meadow: green to dry, two scales to hide the tiling
 float dry=smoothstep(.38,.80,c.b+v*1.25+(mid-.5)*.45),wf=smoothstep(.22,.62,c.r+v*.45),alt=smoothstep(430.,820.,vW.y+v*260.),wm=smoothstep(.44,.80,t+v*.45+alt*.12),wr=smoothstep(.84,1.22,t+v*.55+alt*.14);
 vec3 A=vec3(0.);if(wm<.99&&wr<.99){if(dry<.98)A=mix(fi(0,q,.36,kf),fi(0,q.yx,.047,kc),.35+.35*far);if(dry>.02){vec3 D=mix(fi(1,q,.24,kf),fi(1,q.yx,.031,kc),.35+.35*far);A=mix(A,D,dry);}
#ifndef REFL
  float fz=smoothstep(14.,40.,dist)*(1.-smoothstep(150.,420.,dist))*(1.-smoothstep(40.,160.,uMisc.z)*.5);if(fz>.01){float t1=textureGrad(uTM,vec3(q*.115,0.),gx*.115,gy*.115).b,t2=kf<.01?.5:mix(.5,textureGrad(uTM,vec3(q.yx*.41,1.),gx.yx*.41,gy.yx*.41).b,kf),tu=smoothstep(.25,.80,t1*.62+t2*.38+v*.3);A*=mix(1.,.66+.62*tu,fz);A=mix(A,A*vec3(1.10,1.06,.82),fz*smoothstep(.55,.85,tu)*.6);}
#endif
 }
 // one bump map per pixel, that of the strongest layer
 int bl=dry>.5?1:0;float bs=dry>.5?.24:.36;vec2 bu=q,ba=gx,bb=gy;col=A;
 if(wf>.01){vec3 f=mix(fi(2,q,.27,kf),fi(2,q.yx,.043,kc),.4)*.86;col=mix(col,f,wf);if(wf>.5){bl=2;bs=.27;}}
 float ws=alt*smoothstep(.16,.44,t+v*.3)*(1.-wm);
 if(ws>.01){col=mix(col,fi(5,q,.066,kc),ws);if(ws>.5){bl=5;bs=.066;}}
 if(wm>.01&&wr<.99){vec3 r=fi(4,q,.052,kc);r=mix(r,vec3(dot(r,vec3(.33)))*vec3(1.05,1.02,.98),.35+.4*alt);col=mix(col,r,wm);if(wm>.5){bl=4;bs=.052;}}
 if(wr>.01){bw=N.xz*N.xz;bw*=bw;bw/=bw.x+bw.y;bw=max(bw-.10,0.);bw/=bw.x+bw.y;vec3 r=mix(tri(3,.105,1.-smoothstep(420.,900.,dist)),tri(3,.021,1.),.45)*1.06;
  if(far>0.){float k2=dot(tri(4,.0042,1.),vec3(.33))/.105*.55+dot(tri(3,.0013,1.),vec3(.33))/.17*.45;r*=mix(1.,clamp(k2,.45,1.6),far*.85);}
  r*=mix(vec3(.80,.78,.75),vec3(.98,.98,1.),mac.y);col=mix(col,r,wr);if(wr>.4){bl=3;bs=.105;if(bw.x>bw.y){bu=vec2(vW.z,-vW.y);ba=vec2(px.z,-px.y);bb=vec2(py.z,-py.y);}else{bu=vec2(vW.x,-vW.y);ba=vec2(px.x,-px.y);bb=vec2(py.x,-py.y);}}}
 float wp=smoothstep(.695,.765,c.g+(mac.x-.5)*.14);if(wp>.01){vec3 r=fi(6,q,.30,kf);float mr=smoothstep(.93,.985,c.g);r=mix(r,col*.9,mr*.6*smoothstep(.35,.6,mac.x));col=mix(col,r,wp);if(wp>.5){bl=6;bs=.30;bu=q;ba=gx;bb=gy;}}
 float shore=smoothstep(2.1,.75,vW.y+v*1.6)*step(vW.y,4.);if(shore>.01&&nr){vec3 r=fi(7,q,.46,kf);col=mix(col,r,shore);if(shore>.5){bl=7;bs=.46;bu=q;ba=gx;bb=gy;}float wet=smoothstep(.55,.12,vW.y);col*=1.-.5*wet;ro=mix(ro,.35,wet);}
 if(nb>0.)b=textureGrad(uTM,vec3(bu*bs,float(bl)),ba*bs,bb*bs).rgb;
 col*=(.62+.42*mac.y+.40*mac.x)*mix(1.,.72+.60*mid,.75*(1.-wr));{float gl=dot(col,vec3(.25,.65,.10));col=mix(vec3(gl),col,mix(.86,1.,wr));}col=mix(col,col*vec3(1.08,1.0,.80),smoothstep(.35,.75,mac.z)*.45*(1.-wr));
 float tuf=(1.-wf*.55)*(1.-wm)*(1.-wr)*(1.-wp)*(1.-shore)*(1.-smoothstep(11.,24.,dist))*(1.-smoothstep(18.,34.,uMisc.z));col*=1.-.40*tuf;
 float cano=c.r*smoothstep(uMisc.w*.55,uMisc.w,dist);if(cano>0.)col=mix(col,vec3(.022,.034,.013)*(.7+.8*mac.x),cano*.9);
 float snow=smoothstep(930.,1190.,vW.y+(mac.y-.5)*420.+N.z*-120.)*smoothstep(1.25,.62,t+v*.3);if(snow>.0)col=mix(col,vec3(.80,.84,.90),snow);
 if(nb>0.){vec2 z=(b.xy*2.-1.)*nb*(1.-snow);N=normalize(N+vec3(z.x,0.,-z.y)*(.75+.35*wr));col*=mix(1.,.62+.62*b.b,nb*.8);}
#ifdef REFL
 float ndl=dot(N,uSun.xyz),sh=g.z*vCl;
#else
 float ndl=dot(N,uSun.xyz),sh=ndl>-.34&&g.z>.004?shadow(vW,N)*g.z:0.;
#endif
 float wdl=mix(sat(ndl),sat(ndl*.75+.25),(1.-wr)*(1.-wp)*.6);float ao=g.w*(1.-.52*c.r*smoothstep(0.,.7,c.r))*quadAo(vW,vec3(0.,1.,0.));sh*=1.-.42*c.r*smoothstep(70.,190.,dist);
 vec3 L=irr(N)*ao+uSunC.rgb*wdl*sh;vec3 V=normalize(uCam.xyz-vW),r=col*L;
 if(ro<.8){float f=.03+.5*pow(1.-sat(dot(N,V)),5.);r+=uSunC.rgb*PI*ggx(N,V,uSun.xyz,ro)*f*sat(ndl)*sh+uSkyUp.rgb*f*.5;}
 o=fin(r,vW,vF);}`];
// ---------------------------------------------------------------- sky
S.sky=[`out vec2 vP;out float vCl;void main(){vCl=1.;vP=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(vP,.99999994,1.);}`,COMMON+LIGHT+`
in vec2 vP;out vec4 o;uniform sampler2D uSky;uniform mat3 uRay;
void main(){vec3 d=normalize(uRay*vec3(vP,1.));vec2 u=skyUV(vec3(d.x,max(d.y,-.12),d.z));vec3 c=skyDec(textureLod(uSky,u,0.).rgb);float m=dot(d,uSun.xyz);vec3 hz=skyDec(textureLod(uSky,skyUV(normalize(vec3(d.x,.024,d.z))),5.).rgb);
 c+=uSunC.rgb*uSkyUp.w*(smoothstep(.99994,.99997,m)*900.+pow(max(m,0.),1800.)*7.+pow(max(m,0.),180.)*.35);
 float f=uFog.x*exp(-max(uCam.y-uFog.z,0.)*uFog.y)/max(uFog.y*max(d.y,.004),1e-5);vec3 t=exp(-f*vec3(.80,1.,1.34)*.55);t=mix(t,vec3(1.),smoothstep(-.02,.30,d.y)*.35);c=c*t+hz*(1.-t);o=vec4(tone(c),0.);}`];
// ---------------------------------------------------------------- static and moving solid meshes
const MESHV=COMMON+FOGV+`
in vec3 aP;in vec4 aN;in vec2 aT;in vec2 aL;in vec4 aC;out vec3 vW;out vec3 vN;out vec2 vT;out vec2 vL;out vec4 vC;flat out int vM;out vec3 vF;out float vCl;
#ifdef INST
in vec4 i0;in vec4 i1;in vec4 i2;in vec4 iT;out vec4 vI;
#endif
#ifdef DYN
uniform mat4 uM;
#endif
void main(){vec4 p=vec4(aP,1.);vec3 n=aN.xyz;
#ifdef INST
 mat4 m=transpose(mat4(i0,i1,i2,vec4(0.,0.,0.,1.)));p=m*p;n=mat3(m)*n;vI=iT;
#endif
#ifdef DYN
 p=uM*p;n=mat3(uM)*n;
#endif
 vW=p.xyz;vN=n;vT=aT/1024.;vL=aL;vC=aC;vM=int(aN.w*127.+.5);vF=fogCol(vW);vCl=cloud(vW.xz);gl_Position=uVP*p;}`;
S.mesh=[MESHV,COMMON+LIGHT+`
in vec3 vW;in vec3 vN;in vec2 vT;in vec2 vL;in vec4 vC;flat in int vM;in vec3 vF;out vec4 o;uniform sampler2DArray uMA,uMN;uniform sampler2D uLM,uSky;uniform vec4 uEm;uniform vec4 uAl;uniform vec4 uAcc;
#ifdef INST
in vec4 vI;
#endif
void main(){int id=vM;float l=float(id==27?20:id>20?10:id);vec4 a=texture(uMA,vec3(vT,l));vec3 b=texture(uMN,vec3(vT,l)).rgb,al=a.rgb*vC.rgb*vC.rgb,V=uCam.xyz-vW;float dist=length(V);V/=dist;vec3 N=normalize(vN);if(!gl_FrontFacing&&dot(N,V)<0.)N=-N;vec3 G=N;
#ifdef DYN
 if(id>23)al=(id==27?vec3(1.):a.rgb*1.16)*uAcc.rgb*vC.rgb*vC.rgb;
#endif
 float ro=b.b,me=0.,sp=.04;if(id==21){ro=.34;me=.85;}else if(id==23){ro=.06;sp=.08;}else if(id==24){ro=.22;}else if(id==25){ro=.30;me=.88;}else if(id==26){ro=.55;}else if(id==27){ro=.30;}else if(id==19){sp=.055;}else if(id==7){ro=.45;}else if(id==10){ro=.82;}
#ifdef INST
 al*=vI.w>0.?vec3(1.):vec3(1.);if(id==22){o=vec4(tone(vI.rgb*vI.w),1./(1.+.25*dist));return;}
#else
 if(id==22){o=vec4(tone(uEm.rgb*uEm.w*vC.rgb),1./(1.+.25*dist));return;}
#endif
 if((id<21||id==27)&&dist<45.)N=bump(N,vW,vT,b.xy,id==20||id==27?.35:1.);
 float s,k;if(vL.y>.9995){s=vL.x;k=vC.a*.625;}else{vec3 m=texture(uLM,vL).rgb;m*=m;s=m.r;k=(uMisc.x>0.&&uSun.y>.45?m.g:m.b)*.625;}
 float ndl=dot(N,uSun.xyz),sh=dot(G,uSun.xyz)>-.05&&ndl>0.?shadow(vW,G):0.;
#ifdef DYN
 vec3 am=irr(N)*mix(s*1.7,1.,.2)*min(1.,s*2.+.1);
#else
 vec3 am=(mix(uSkyUp.rgb*s,irr(N)*min(1.,s*(1.6-.6*G.y)),.35)*1.25+uSunC.rgb*k*vec3(1.3,1.21,1.06))*quadAo(vW,G);
#endif
 vec3 df=al*(1.-me),r=df*(am+uSunC.rgb*sat(ndl)*sh);
#ifdef DYN
 if(id==24)r+=al*(irr(-N)*.34+uSunC.rgb*sat(-ndl)*.42*s);
#endif
 float nv=sat(dot(N,V));vec3 F0=mix(vec3(sp),al*2.2,me),F=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.);
 if(ro<.7){vec3 R=reflect(-V,N);float oc=min(1.,s*1.8);vec3 e=R.y>-.05?skyDec(textureLod(uSky,skyUV(R),1.+ro*7.5).rgb):irr(vec3(0.,-1.,0.));r+=e*F*oc*(1.-ro*.6)+uSunC.rgb*PI*ggx(N,V,uSun.xyz,max(ro,.12))*F*sat(ndl)*sh;}
 o=fin(r,vW,vF);
#ifdef DYN
 o.a=uAl.x>0.?uAl.x:o.a;
#endif
}`];
S.decal=[COMMON+FOGV+`in vec3 aP;in vec3 aN;in vec2 aT;in vec4 aC;out vec3 vW;out vec3 vN;out vec2 vT;out vec4 vC;out vec3 vF;out float vCl;void main(){vW=aP;vN=aN;vT=aT;vC=aC;vF=fogCol(aP);vCl=cloud(aP.xz);gl_Position=uVP*vec4(aP,1.);gl_Position.z-=.00002*gl_Position.w;}`,COMMON+LIGHT+`
in vec3 vW;in vec3 vN;in vec2 vT;in vec4 vC;in vec3 vF;out vec4 o;uniform sampler2D uTex;void main(){vec4 t=texture(uTex,vT);float a=t.a*vC.a*.9;if(a<.02)discard;vec3 N=normalize(vN),c=t.rgb*.55;float sh=shadow(vW,N);vec4 r=fin(c*(uSkyUp.rgb*vC.r+uSunC.rgb*(sat(dot(N,uSun.xyz))*sh+vC.g)),vW,vF);o=vec4(r.rgb,a);}`];
// ---------------------------------------------------------------- trees: near meshes
const TWIND=`vec3 sway(vec3 w,float h,float ph){float t=uCam.w,g=uWind.z*(.6+.4*sin(t*.7+w.x*.021+w.z*.017));float b=h*h*.00085*g;w.xz+=uWind.xy*b*(1.+.35*sin(t*1.7+ph))+vec2(uWind.y,-uWind.x)*b*.35*sin(t*1.3+ph*1.7);return w;}`;
S.tree=[COMMON+FOGV+TWIND+`
in vec4 aP;in vec4 aN;in vec2 aT;in vec3 iP;in uvec4 iS;uniform vec4 uT0;out vec3 vW;out vec3 vN;out vec3 vO;out vec2 vT;out vec3 vA;out vec3 vF;flat out float vFo;out float vFade;out float vCl;uniform vec4 uFd;
void main(){float s=float(iS.x)*.01,r=float(iS.y)*.0245437,c=cos(r),n=sin(r);vec3 p=aP.xyz*uT0.x*(32768./32767.);float f=aP.w>0.?1.:0.;mat3 R=mat3(c,0.,-n,0.,1.,0.,n,0.,c);vO=p;vec3 w=iP+R*p*s;float ph=iP.x*.7+iP.z;w=sway(w,p.y*s,ph);
 if(f>.5){float k=uWind.z*.012+.008;w+=vec3(sin(uCam.w*3.1+p.x*4.+p.y*3.+ph),sin(uCam.w*2.7+p.z*5.+p.x*2.),cos(uCam.w*3.4+p.y*4.+ph))*k;vec3 q=w-uDrone.xyz;float d=length(q);w+=q/max(d,.1)*uDrone.w*.10*exp(-d*d*.5);}
 vW=w;vN=R*aN.xyz;vT=aT;float d=distance(iP,uCam.xyz);vA=vec3(abs(aP.w),float(iS.w)/255.,p.y/uT0.y);vFo=f;float fi=uFd.x>0.?smoothstep(uFd.x-2.,uFd.x+2.,d):1.,fo=1.-smoothstep(uFd.y-uFd.z,uFd.y+uFd.z,d);vFade=fi<1.?-fi:fo;vF=fogCol(w);vCl=cloud(iP.xz);gl_Position=abs(vFade)<=.001?vec4(0.,0.,-9.,1.):uVP*vec4(w,1.);}`,COMMON+LIGHT+`
in vec3 vW;in vec3 vN;in vec3 vO;in vec2 vT;in vec3 vA;in vec3 vF;flat in float vFo;in float vFade;out vec4 o;uniform sampler2DArray uTC;uniform sampler2D uBark;uniform float uLay;uniform vec3 uBk;
void main(){vec3 N=normalize(vN),V=normalize(uCam.xyz-vW),c;float a=1.,tr=0.,ao=vFo>.5?.20+.80*vA.x:.42+.58*sqrt(vA.x);
 if(vFo>.5){vec4 t=texture(uTC,vec3(vT,uLay));vec2 z=vT*vec2(1024.,768.);float lod=max(0.,.5*log2(max(dot(dFdx(z),dFdx(z)),dot(dFdy(z),dFdy(z)))));a=t.a*(1.+lod*.14);a=sat((a-.42)/max(fwidth(a),mix(.14,.72,sat(lod*.45)))+.5+(ign(gl_FragCoord.xy+vT*977.)-.5)*.30*sat(lod));c=t.rgb*vA.y*(.98+.34*vA.z);tr=.55;a*=smoothstep(.05,.30,abs(dot(normalize(cross(dFdx(vW),dFdy(vW))),V)));}
 else{vec3 n=abs(vN);vec2 u=n.x>n.z?vec2(vO.z,vO.y):vec2(vO.x,vO.y);c=texture(uBark,u*vec2(1.1,.8)).rgb*uBk;}
 float ig=ign(gl_FragCoord.xy);a*=vFade<0.?step(1.+vFade,ig):vFade>.999?1.:step(ig,vFade);if(a<.12)discard;float nl=dot(N,uSun.xyz),sh=vFo>.5?shadowL(vW,N*.4):shadow(vW,N);
 if(vFo>.5)sh=mix(.16*ao,1.,sh);float d=mix(sat(nl),sat(nl*.6+.4),tr);vec3 L=irr(N)*ao*(vFo>.5?1.12:.85)+(vFo>.5?irr(-N)*.30*ao:vec3(0.))+uSunC.rgb*d*sh*mix(1.,ao*1.25+.1,.75);if(tr>0.)L+=uSunC.rgb*vec3(1.05,1.25,.42)*pow(sat(dot(-V,uSun.xyz)),3.)*sh*.75*(.35+.65*ao);
 o=fin(c*L,vW,vF);o.a=a;}`];
// ---------------------------------------------------------------- trees: distant picture boards
S.imp=[COMMON+FOGV+TWIND+HEIGHT+`
in vec3 iP;in uvec4 iS;uniform vec4 uV0[8];uniform vec4 uV1[8];uniform vec4 uFd;out vec3 vW;out vec2 vT;out vec2 vT2;out vec4 vD;flat out vec3 vL;out vec3 vF;flat out vec2 vR;out float vCl;
void main(){int v=int(iS.z);float s=float(iS.x)*.01,r=float(iS.y)*.0245437,c=cos(r),n=sin(r);vec4 A=uV0[v],B=uV1[v];vec2 q=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)*2.-1.);vec3 ct=vec3(A.x*c+A.z*n,A.y,-A.x*n+A.z*c)*s,ip=iP;{float d0=length(ip.xz-uCam.xz),k=smoothstep(300.,620.,d0*uFd.y);if(k>0.)ip.y=mix(ip.y,min(ip.y,hFar(ip.xz)-.3)-1.6*smoothstep(1000.,1500.,d0*uFd.y),k);}vec3 b=ip+ct,D=uCam.xyz-b;float dist=length(D);D/=dist;
 float f=smoothstep(uFd.x-4.,uFd.x+4.,dist);vec3 rt=normalize(vec3(D.z,0.,-D.x)+vec3(1e-5,0.,0.)),up=cross(D,rt);float el=asin(clamp(D.y,-1.,1.))*57.2958,row=el<10.?0.:el<31.?1.:el<56.?2.:3.;float az=(atan(D.x,D.z)-r)*.15915494;az=fract(az)*B.z;float i0=floor(az),fr=az-i0;vec2 uv=vec2(.5+.5*q.x*.985,(row+.5-.5*q.y*.992)*.25);
 vT=vec2((mod(i0,B.z)+uv.x)/B.z,uv.y);vT2=vec2((mod(i0+1.,B.z)+uv.x)/B.z,uv.y);float of=min(B.x*s*.35,dist*.5),ks=1.-of/dist;vec3 w=b+rt*q.x*B.x*s*ks+up*q.y*B.y*s*ks;w=sway(w,max(w.y-ip.y,0.),iP.x*.7+iP.z);vW=w+D*of;vD=vec4(smoothstep(.25,.75,fr),f,float(iS.w)/255.,sat((w.y-ip.y)/(B.w*s)));vL=vec3(float(v),0.,0.);vR=vec2(c,n);vF=fogCol(b);vCl=cloud(b.xz);gl_Position=f<.004?vec4(0.,0.,-9.,1.):uVP*vec4(vW,1.);}`,COMMON+LIGHT+`
in vec3 vW;in vec2 vT;in vec2 vT2;in vec4 vD;flat in vec3 vL;in vec3 vF;flat in vec2 vR;out vec4 o;uniform sampler2DArray uIA,uIN;
void main(){vec4 a=texture(uIA,vec3(vT,vL.x)),b=texture(uIA,vec3(vT2,vL.x));vec4 t=mix(a,b,vD.x);vec2 z=vT*1024.;float lod=max(0.,.5*log2(max(dot(dFdx(z),dFdx(z)),dot(dFdy(z),dFdy(z)))));float al=t.a*(1.+lod*.32);al=sat((al-.40)/max(fwidth(al),.14)+.5);al*=vD.y>.996?1.:step(1.-vD.y,ign(gl_FragCoord.xy));if(al<.10)discard;
 vec3 n=mix(texture(uIN,vec3(vT,vL.x)).rgb,texture(uIN,vec3(vT2,vL.x)).rgb,vD.x)*2.-1.;n=normalize(vec3(n.x*vR.x+n.z*vR.y,n.y,-n.x*vR.y+n.z*vR.x));vec3 V=normalize(uCam.xyz-vW);float nl=dot(n,uSun.xyz),low=mix(.38,1.,smoothstep(.0,.75,vD.w));
 vec3 L=irr(n)*(.45+.55*low)+uSunC.rgb*vCl*(sat(nl*.68+.32)*low+pow(sat(dot(-V,uSun.xyz)),4.)*.5*low*vec3(1.,1.2,.4));o=fin(t.rgb*vD.z*1.12*L,vW,vF);
#ifdef REFL
 if(al<.45)discard;
#else
 o.a=al;
#endif
}`];
S.shImp=[COMMON+TWIND+`in vec3 iP;in uvec4 iS;uniform vec4 uV0[8];uniform vec4 uV1[8];uniform mat4 uL;uniform vec2 uRg;out vec2 vT;flat out float vL;void main(){int v=int(iS.z);float s=float(iS.x)*.01,r=float(iS.y)*.0245437,c=cos(r),n=sin(r);vec4 A=uV0[v],B=uV1[v];vec2 q=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)*2.-1.);vec3 ct=vec3(A.x*c+A.z*n,A.y,-A.x*n+A.z*c)*s,b=iP+ct,D=uSun.xyz;vec3 rt=normalize(vec3(D.z,0.,-D.x)),up=cross(D,rt);float el=asin(D.y)*57.2958,row=el<10.?0.:el<31.?1.:el<56.?2.:3.;float az=fract((atan(D.x,D.z)-r)*.15915494)*B.z;float i0=mod(floor(az+.5),B.z);vT=vec2((i0+.5+.5*q.x*.985)/B.z,(row+.5-.5*q.y*.992)*.25);vL=float(v);vec3 w=b+rt*q.x*B.x*s+up*q.y*B.y*s;gl_Position=uL*vec4(w,1.);gl_Position.z=max(gl_Position.z,-.999);}`,`in vec2 vT;flat in float vL;uniform sampler2DArray uIA;void main(){if(texture(uIA,vec3(vT,vL)).a<.36)discard;}`];
// ---------------------------------------------------------------- grass, ferns, flowers around the camera
S.cover=[COMMON+FOGV+HEIGHT+`
in vec4 aI;in vec3 aQ;uniform vec4 uTile,uIn;uniform sampler2D uCtl,uTN,uGC;uniform vec4 uBox[4];out vec3 vT;out vec3 vW;out vec4 vD;out vec3 vF;flat out vec3 vN;flat out vec4 vG;flat out vec2 vK;out float vCl;
const float ML[8]=float[8](.064,.057,.081,.151,.074,.150,.070,.055);
void main(){float t=uTile.x,far=uTile.w>1.01?1.:0.;vec2 c=uTile.yz,w=t*(aI.xy+floor(c/t-aI.xy+.5));gl_Position=vec4(0.,0.,-9.,1.);float ed=length(w-c)/(t*.5),r1=aI.z,r2=aI.w;if(ed>.98)return;
 // the cheap tests first: most blades end here without another fetch
 float in1=far>.5?smoothstep(.45,.80,length(w-uIn.xy)/uIn.z):1.;if(r2>1.34*in1)return;vec2 nu=w/4096.+.500244;vec4 k=textureLod(uCtl,nu,0.);float r3=fract(r1*57.3+r2*19.7),r4=fract(r1*91.7),ht=uCam.y;
 float den=in1*mix(1.,.42,smoothstep(.2,.7,k.r))*(1.-smoothstep(.60,.70,k.g+(r3-.5)*.08));float nz=sin(w.x*.071+1.7*sin(w.y*.043))*sin(w.y*.083+1.3*sin(w.x*.037));den*=.84+.30*nz+.20*smoothstep(.6,.2,k.b);den*=1.-.70*smoothstep(.35,1.,ed);if(r2>=den||max(abs(w.x),abs(w.y))>2030.)return;
 for(int i=0;i<4;i++){vec2 q=w-uBox[i].xy;if(max(abs(q.x*uBox[i].z+q.y*uBox[i].w),abs(-q.x*uBox[i].w+q.y*uBox[i].z))<1.)return;}
 vec4 g=textureLod(uTN,nu,0.);vec2 e=g.xy*2.-1.;vec3 N;N.xz=e*abs(e);N.y=sqrt(max(1.-dot(N.xz,N.xz),.02));float sl=length(N.xz)/N.y;if(r2>=den*(1.-smoothstep(.50,.78,sl)))return;float h=hNear(w);if(h<.75)return;
 float fade=(1.-smoothstep(.62,.98,ed))*(1.-smoothstep(18.,34.,uMisc.z));vec4 G=textureLod(uGC,nu,0.);G.rgb*=G.rgb;
 float cell=r3<.46?0.:r3<.80?1.:2.;if(G.a+(r1-.5)*.5>.70)cell=r3<.45?3.:2.;float fl=sin(w.x*.043+2.)*sin(w.y*.037+.7)+.35*sin(w.x*.21+w.y*.17),fw=0.;if(fl>.74&&r1>.80){cell=5.;fw=1.;}else if(fl<-.74&&r1>.80){cell=6.;fw=1.;}if(k.r>.35){fw=0.;cell=r1<.42?4.:r1<.55?7.:cell;}
 bool gs=cell<3.5;float tall=.80+.45*sin(w.x*.19+w.y*.07)*sin(w.y*.23-w.x*.05);
 float s=fade*(.66+.55*r1)*(cell==4.?1.35:cell==5.?.80:1.)*(1.-.20*G.a)*(.82+.32*r4);if(s<.05)return;float a=r1*6.2832+aQ.z*1.0472;vec2 vv=w-uCam.xz;float vd=length(vv)+.01;vv/=vd;
 if(far>.5)a=atan(vv.y,vv.x)+1.5708+(r4-.5)*1.1+aQ.z*1.3;
 vec2 dir=vec2(cos(a),sin(a));
 // a few metres off, blades turn their face towards the eye: edge-on they would be bare sticks
 if(far<.5){vec2 fc=vec2(-vv.y,vv.x);if(dot(fc,dir)<0.)fc=-fc;dir=normalize(mix(dir,fc,.72*smoothstep(1.2,5.,vd))+vec2(1e-4,0.));}
 float hw=(gs?.42:.38)*s*(far>.5?1.55:1.),hh=(gs?.38*tall:.42)*s*(far>.5?1.05:1.);vec3 p=vec3(w.x,h-.03,w.y);p.xz+=dir*aQ.x*hw*2.;p.y+=dot(-N.xz/N.y,dir)*aQ.x*hw*2.;
 // seen from above an upright picture would shrink to a stripe: lean it away from the eye
 float y=aQ.y,up=clamp((ht-h)/length(vec2(vd,ht-h)),0.,1.);p.xz+=vv*hh*y*up*1.7;
 p.y+=y*hh*(1.-.30*up);float T=uCam.w,gst=.5+.5*sin(T*1.1+w.x*.11+w.y*.07);vec2 b=uWind.xy*uWind.z*(.012+.022*gst+.012*sin(T*5.+r1*20.+w.x))*y*y;vec2 q=p.xz-uDrone.xz;float dd=dot(q,q),dy=uDrone.y-p.y;if(dy>-.2&&dy<4.&&dd<9.)b+=q/sqrt(dd+.02)*uDrone.w*exp(-dd*.55)*exp(-max(dy,0.)*.8)*(.22+.10*sin(T*31.+r1*40.))*y;p.xz+=b;p.y-=dot(b,b)*.6*y;
 int ci=int(cell+.5);vW=p;vT=vec3((mod(cell,4.)+.5+aQ.x*.985)*.25,(floor(cell*.25)+1.-y*.985-.006)*.5,aQ.x+.5);vN=N;vD=vec4(y,g.z,(1.-.5*k.r)*g.w,r1);vG=vec4(G.rgb*(.84+.30*r4),1./ML[ci]);vK=gs?vec2(.42,.94):vec2(.10,.45);if(fw>.5)vK.y=-.55;vF=fogCol(p);vCl=cloud(w);gl_Position=uVP*vec4(p,1.);}`,COMMON+LIGHT+`
in vec3 vT;in vec3 vW;in vec4 vD;in vec3 vF;flat in vec3 vN;flat in vec4 vG;flat in vec2 vK;out vec4 o;uniform sampler2D uCov;
void main(){vec4 t=texture(uCov,vT.xy);float di=distance(vW,uCam.xyz),df=smoothstep(8.,30.,di);vec2 z=vT.xy*vec2(1024.,512.);float lod=max(0.,.5*log2(max(dot(dFdx(z),dFdx(z)),dot(dFdy(z),dFdy(z)))));float a=t.a*(1.+lod*.10);
 // far away a picture shrinks to a box: give it a ragged top and thin ends
 float cx=vT.z,hc=.60+.20*sin(cx*17.+vD.w*43.)+.15*sin(cx*39.+vD.w*91.);a*=mix(1.,(1.-smoothstep(hc-.22,hc+.14,vD.x))*smoothstep(0.,.22,min(cx,1.-cx)),df);
 a=sat((a-.42)/max(fwidth(a),mix(.18,.66,sat(lod*.42)))+.5);if(a<.12)discard;vec3 V=normalize(uCam.xyz-vW);float sh=shadowL(vW,vN)*quadSh(vW)*vD.y;
 // blades take the colour of the ground they stand on; the picture adds light, dark and flowers
 float lm=dot(t.rgb,vec3(.3,.6,.1)),de=clamp(pow(lm*vG.w,1.12),.22,2.3),k=mix(vK.x,abs(vK.y),smoothstep(3.,24.,di));de=mix(de,1.,.60*df);if(vK.y<0.)k*=1.-smoothstep(1.7,2.6,lm*vG.w);
 vec3 own=t.rgb*mix(1.,.105/max(lm,.105),.55)*mix(vec3(1.),vec3(1.12,1.16,.92),df),c=mix(own,vG.rgb*de,k);
 float g=mix(mix(.46,.82,df),mix(1.20,1.06,df),vD.x);vec3 N=normalize(vN+vec3(0.,.6,0.));
 vec3 L=irr(N)*g*vD.z+uSunC.rgb*sh*(sat(dot(N,uSun.xyz)*.7+.3)*g*mix(1.,.90,df)+pow(sat(dot(-V,uSun.xyz)),4.)*.55*vec3(1.,1.15,.45)*vD.x);o=fin(c*L,vW,vF);o.a=a;}`];
// the meadow's colour without its fine detail, one texel per four metres: grass cards take their colour from it
S.gMac=[FSQ,`out vec4 o;uniform sampler2DArray uTM;uniform vec2 uSz;void main(){vec2 q=(gl_FragCoord.xy/uSz.x-.5)*uSz.y;float s=uSz.y/uSz.x;vec2 a=vec2(s,0.),b=vec2(0.,s);o=vec4(textureGrad(uTM,vec3(q*.0127,1.),a*.0127,b*.0127).b,textureGrad(uTM,vec3(q.yx*.0031,5.),a*.0031,b*.0031).b,textureGrad(uTM,vec3(q*.00071+.3,4.),a*.00071,b*.00071).b,textureGrad(uTM,vec3(q.yx*.046,1.),a*.046,b*.046).b);}`];
S.gAvg=[FSQ,`out vec4 o;uniform sampler2DArray uTA;void main(){o=vec4(sqrt(textureLod(uTA,vec3(.5,.5,floor(gl_FragCoord.x)),12.).rgb),1.);}`];
S.gCol=[FSQ,`out vec4 o;uniform sampler2DArray uTA,uTM;uniform sampler2D uCt;
void main(){vec2 u=gl_FragCoord.xy/1024.,q=(u-.500244)*4096.;vec4 c=texture(uCt,u);vec3 mac=vec3(texture(uTM,vec3(q*.0127,1.)).b,texture(uTM,vec3(q.yx*.0031,5.)).b,texture(uTM,vec3(q*.00071+.3,4.)).b);float mid=texture(uTM,vec3(q.yx*.046,1.)).b,v=(mac.x-.5)*.45+(mac.y-.5)*.5,dry=smoothstep(.38,.80,c.b+v*1.25+(mid-.5)*.45);
 vec3 A=mix(textureLod(uTA,vec3(.5,.5,0.),10.).rgb,texture(uTA,vec3(q.yx*.047,0.)).rgb,.35),D=mix(textureLod(uTA,vec3(.5,.5,1.),10.).rgb,texture(uTA,vec3(q.yx*.031,1.)).rgb,.35),F=textureLod(uTA,vec3(.5,.5,2.),10.).rgb*.86,k=mix(mix(A,D,dry),F,smoothstep(.22,.62,c.r+v*.45));
 k*=(.62+.42*mac.y+.40*mac.x)*mix(1.,.72+.60*mid,.75);k=mix(vec3(dot(k,vec3(.25,.65,.10))),k,.86);k=mix(k,k*vec3(1.08,1.,.80),smoothstep(.35,.75,mac.z)*.45);o=vec4(sqrt(k),dry);}`];
// ---------------------------------------------------------------- lake
S.water=[COMMON+`in vec2 aG;uniform vec4 uRc;out vec3 vW;out vec4 vC;out float vCl;void main(){vCl=1.;vW=vec3(mix(uRc.x,uRc.z,aG.x),0.,mix(uRc.y,uRc.w,aG.y));vC=uVP*vec4(vW,1.);gl_Position=vC;}`,COMMON+LIGHT+HEIGHT+`
in vec3 vW;in vec4 vC;out vec4 o;uniform sampler2D uWN,uSky,uRef;uniform sampler2DArray uTA;uniform float uHasR;
void main(){float dep=-hNear(vW.xz);if(dep<0.)discard;vec3 V=uCam.xyz-vW;float d=length(V);V/=d;float t=uCam.w;vec2 w=uWind.xy;float ws=.35+uWind.z*.075;
 vec2 p=vW.xz;vec3 a=texture(uWN,p*.071-w*t*.035).rgb*2.-1.,b=texture(uWN,p.yx*.0193+w*t*.011+.3).rgb*2.-1.,c=texture(uWN,p*.33-w.yx*t*.10).rgb*2.-1.,e=texture(uWN,p*.0043+t*.0015).rgb*2.-1.;float k=1./(1.+d*.006);vec2 n=(a.xy*.42+b.xy*.42+c.xy*.30*k)*(.55+.7*(e.z*3.+.5))*ws;
 vec2 q=p-uDrone.xz;float r=length(q),hy=uDrone.y;if(hy<3.5&&r<6.){float g=uDrone.w*exp(-r*.85)*exp(-hy*.75);n+=q/max(r,.05)*g*(sin(r*13.-t*21.)*.75+.35*sin(r*29.-t*40.));}
 vec3 N=normalize(vec3(n.x*.42,1.,n.y*.42));float nv=max(dot(N,V),.02),F=.02+.98*pow(1.-nv,5.);vec3 R=reflect(-V,N);R.y=max(R.y,.02);vec3 sk=skyDec(textureLod(uSky,skyUV(R),1.5+min(d*.004,2.)).rgb);
 vec2 uv=vC.xy/vC.w*.5+.5;uv+=n*vec2(.045,.085)*(.25+.75*k);vec4 m=uHasR>.5?texture(uRef,clamp(uv,.002,.998)):vec4(0.);vec3 rf=mix(sk,m.rgb*m.rgb*8.,m.a);
 vec3 bed=texture(uTA,vec3(p*.46+n*.06*dep,7.)).rgb*exp(-dep*vec3(1.15,.62,.70));vec3 deep=vec3(.0065,.028,.027);vec3 amb=uSkyUp.rgb+uSunC.rgb*max(uSun.y,0.)*.8;vec3 body=(bed*exp(-dep*.5)+deep*(1.-exp(-dep*.55)))*amb;
 float sh=shadow(vW,vec3(0.,1.,0.))*cloud(vW.xz);vec3 col=mix(body,rf,F)+uSunC.rgb*PI*ggx(N,V,uSun.xyz,.09+min(d*.0002,.08))*.02*4.*sh;vec3 vf=skyDec(textureLod(uSky,skyUV(normalize(vec3(-V.x,.03,-V.z))),5.).rgb);float al=smoothstep(.0,.10,dep);vec4 z=fin(col,vW,vf);o=vec4(z.rgb,al);}`];
// ---------------------------------------------------------------- spinning props, wires, particles
S.disc=[COMMON+FOGV+`uniform mat4 uM;uniform vec4 uA;out vec2 vP;out vec3 vW;out vec3 vF;out float vCl;void main(){vCl=1.;vP=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)*2.-1.);vec4 p=uM*vec4(vP.x*.0655,0.,vP.y*.0655,1.);vW=p.xyz;vF=vec3(0.);gl_Position=uVP*p;if(uA.w>.5)gl_Position.z=0.;}`,COMMON+LIGHT+`
in vec2 vP;in vec3 vW;out vec4 o;uniform vec4 uC;uniform vec4 uA;void main(){float r=length(vP);if(r>1.||r<.11)discard;float an=atan(vP.y,vP.x);float ch=.5*(1.-smoothstep(.55,1.,r)*.55)/max(r,.18);float st=.5+.5*cos(uC.w*(an-uA.x-(r-.4)*.35));float b=mix(1.,pow(st,3.)*2.4,uA.z);float a=ch*uA.y*b*smoothstep(1.,.965,r);vec3 V=normalize(uCam.xyz-vW);vec3 c=uC.rgb*(uSkyUp.rgb*.8+uSunC.rgb*.55)+uSunC.rgb*.035*pow(sat(1.-abs(dot(normalize(V+uSun.xyz),vec3(0.,1.,0.)))),2.);o=vec4(tone(c),clamp(a,0.,.92));}`];
S.wire=[COMMON+FOGV+`in vec4 aA;in vec4 aB;uniform vec2 uPx;out vec3 vW;out float vA;out vec3 vF;out float vCl;void main(){vCl=1.;float s=float(gl_VertexID>>1),e=float(gl_VertexID&1)*2.-1.;vec4 a=uVP*vec4(aA.xyz,1.),b=uVP*vec4(aB.xyz,1.);float n=.02;if(a.w<n&&b.w<n){gl_Position=vec4(0.,0.,-9.,1.);return;}if(a.w<n)a=mix(b,a,(b.w-n)/(b.w-a.w));if(b.w<n)b=mix(a,b,(a.w-n)/(a.w-b.w));vec2 d=normalize((b.xy/b.w-a.xy/a.w)*uPx.yx+1e-6),m=vec2(-d.y,d.x);vec4 p=s<.5?a:b;vW=mix(aA.xyz,aB.xyz,s);float w=aA.w*uMisc.x*0.+aA.w*uPx.x*.5*abs(uVP[1][1])*0.;float px=aA.w*uPx.y*.62/max(p.w,.05),hp=max(px,1.1);vA=clamp(px/hp,.10,1.);p.xy+=m*e*hp/uPx*p.w;vF=fogCol(vW);gl_Position=p;}`,COMMON+LIGHT+`in vec3 vW;in float vA;in vec3 vF;out vec4 o;void main(){o=fin(vec3(.028)*(uSkyUp.rgb+uSunC.rgb*.6),vW,vF);o.a=vA*.95;}`];
S.part=[COMMON+`in vec4 aA;in vec4 aB;uniform vec2 uPx;out vec4 vC;out vec2 vP;out float vCl;void main(){vCl=1.;vP=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)*2.-1.);vec4 p=uVP*vec4(aA.xyz,1.);float s=aA.w*uPx.y*.62/max(p.w,.05);s=min(s,uPx.y*.35);p.xy+=vP*s/uPx*p.w;vC=aB;gl_Position=p;}`,COMMON+LIGHT+`in vec4 vC;in vec2 vP;out vec4 o;void main(){float r=dot(vP,vP);if(r>1.)discard;o=vec4(tone(vC.rgb*(uSkyUp.rgb+uSunC.rgb*.5)),vC.a*(1.-r)*(1.-r));}`];
// ---------------------------------------------------------------- depth-only passes
S.shMesh=[COMMON+`in vec3 aP;uniform mat4 uL;
#ifdef INST
in vec4 i0;in vec4 i1;in vec4 i2;
#endif
#ifdef DYN
uniform mat4 uM;
#endif
void main(){vec4 p=vec4(aP,1.);
#ifdef INST
 p=transpose(mat4(i0,i1,i2,vec4(0.,0.,0.,1.)))*p;
#endif
#ifdef DYN
 p=uM*p;
#endif
 gl_Position=uL*p;gl_Position.z=max(gl_Position.z,-.999);}`,`void main(){}`];
S.shTree=[COMMON+TWIND+`in vec4 aP;in vec2 aT;in vec3 iP;in uvec4 iS;uniform vec4 uT0;uniform mat4 uL;out vec2 vT;flat out float vFo;void main(){float s=float(iS.x)*.01,r=float(iS.y)*.0245437,c=cos(r),n=sin(r);vec3 p=aP.xyz*uT0.x;vec3 w=iP+mat3(c,0.,-n,0.,1.,0.,n,0.,c)*p*s;w=sway(w,p.y*s,iP.x*.7+iP.z);vT=aT;vFo=aP.w>0.?1.:0.;gl_Position=uL*vec4(w,1.);gl_Position.z=max(gl_Position.z,-.999);}`,`in vec2 vT;flat in float vFo;uniform sampler2DArray uTC;uniform float uLay;void main(){if(vFo>.5&&textureLod(uTC,vec3(vT,uLay),2.).a<.42)discard;}`];
// ---------------------------------------------------------------- one-off terrain precomputation
S.gNrm=[FSQ,HEIGHT+`out vec4 o;uniform float uFar;uniform sampler2D uLt;void main(){ivec2 i=ivec2(gl_FragCoord.xy);float n=uFar>.5?1023.:2047.;vec2 p=vec2(i);float s=uFar>.5?16.:2.;
#define Q(a,b) (uFar>.5?hTex(uHF,p+vec2(a,b),1024):hTex(uH,p+vec2(a,b),2048))
 float l=Q(-1.,0.)*2.+Q(-1.,-1.)+Q(-1.,1.),r=Q(1.,0.)*2.+Q(1.,-1.)+Q(1.,1.),d=Q(0.,-1.)*2.+Q(-1.,-1.)+Q(1.,-1.),u=Q(0.,1.)*2.+Q(-1.,1.)+Q(1.,1.);vec3 N=normalize(vec3((l-r)/(8.*s),1.,(d-u)/(8.*s)));vec2 e=sign(N.xz)*sqrt(abs(N.xz));vec2 L=texture(uLt,(p+.5)/(n+1.)).rg;o=vec4(e*.5+.5,L);}`];
S.gLit=[FSQ,HEIGHT+`out vec4 o;uniform float uFar;uniform vec3 uSd;uniform vec2 uSz;void main(){vec2 f=gl_FragCoord.xy/uSz-.5;float W=uFar>.5?16384.:4096.;vec2 w=f*W;
#define HH(q) (uFar>.5||max(abs((q).x),abs((q).y))>2040.?hFar(q):hNear(q))
 float h=HH(w)+(uFar>.5?6.:.8),v=1.;if(uSd.y<.98){vec2 d=normalize(uSd.xz);float sl=uSd.y/length(uSd.xz),t=uFar>.5?24.:4.;for(int i=0;i<64;i++){float y=h+sl*t,g=HH(w+d*t);v=min(v,.5+.5*(y-g)/(t*.02+.6));if(v<=0.||y>2900.)break;t*=1.095;t+=1.2;}v=clamp(v,0.,1.);v=v*v*(3.-2.*v);}
 float ao=0.;for(int k=0;k<8;k++){float a=float(k)*.7853982+.3;vec2 d=vec2(cos(a),sin(a));float m=0.,t=uFar>.5?30.:5.;for(int j=0;j<7;j++){m=max(m,(HH(w+d*t)-h)/t);t*=1.75;}ao+=1.-m/sqrt(1.+m*m);}ao/=8.;o=vec4(v,mix(ao,1.,.12),0.,1.);}`];
// ---------------------------------------------------------------- post
S.down=[FSQ,`out vec4 o;uniform sampler2D uT;uniform vec2 uP;uniform float uF;void main(){vec2 u=gl_FragCoord.xy*uP;vec2 d=uP*.5;vec3 c=texture(uT,u+d*vec2(-1.,-1.)).rgb+texture(uT,u+d*vec2(1.,-1.)).rgb+texture(uT,u+d*vec2(-1.,1.)).rgb+texture(uT,u+d).rgb;c*=.25;if(uF>.5){float l=max(c.r,max(c.g,c.b));c*=c;c*=smoothstep(.80,1.,l);}o=vec4(c,1.);}`];
S.up=[FSQ,`out vec4 o;uniform sampler2D uT;uniform vec2 uP;uniform vec2 uS;void main(){vec2 u=gl_FragCoord.xy*uP,d=uS;vec3 c=texture(uT,u).rgb*4.;c+=(texture(uT,u+vec2(d.x,0.)).rgb+texture(uT,u-vec2(d.x,0.)).rgb+texture(uT,u+vec2(0.,d.y)).rgb+texture(uT,u-vec2(0.,d.y)).rgb)*2.;c+=texture(uT,u+d).rgb+texture(uT,u-d).rgb+texture(uT,u+vec2(d.x,-d.y)).rgb+texture(uT,u+vec2(-d.x,d.y)).rgb;o=vec4(c/16.,1.);}`];
S.copy=[FSQ,`out vec4 o;uniform sampler2D uT;uniform vec2 uP;void main(){vec4 c=texture(uT,gl_FragCoord.xy*uP);o=c;}`];
S.post=[FSQ,`precision highp float;out vec4 o;uniform sampler2D uT,uB;uniform vec2 uP;uniform vec2 uR;uniform vec4 uL;uniform mat3 uRot;uniform vec3 uMv;uniform vec4 uFx;uniform vec4 uVid;uniform vec4 uSunS;uniform vec4 uDof;uniform float uTm;
// uL: tan half fov x,y (render), barrel strength, fit. uFx: blur, grain, vignette, sharpen. uVid: mode(0 clean,1 digital,2 analog), quality, seed, jello
float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 lens(vec2 p){float a=uR.x/uR.y;vec2 q=vec2(p.x,p.y/a);float r2=dot(q,q);float k=uL.z;return p*(1.+k*r2+k*k*.6*r2*r2)*uL.w;}
void main(){vec2 fc=gl_FragCoord.xy,uv=fc/uR,p=uv*2.-1.;float seed=uVid.z;
 if(uVid.w>.0001){float y=uv.y*2.2+uTm*9.;p+=vec2(sin(y*21.+uTm*163.),cos(y*17.+uTm*211.))*uVid.w;}
 float an=0.;if(uVid.x>1.5){float q=uVid.y,l=floor(uv.y*288.),bad=1.-q;float j=(hs(vec2(l,seed))-.5)*bad*bad*.22+(hs(vec2(floor(uv.y*9.),floor(seed*.21)))-.5)*step(.86,hs(vec2(floor(uTm*7.),3.)))*bad*.3;p.x+=j;p.y+=step(.985-.3*bad*bad*bad,hs(vec2(floor(uTm*3.),1.)))*bad*.5*fract(uTm*2.3);}
 else if(uVid.x>.5&&uVid.y<.82){ // macroblocks first go coarse, then whole slices slip
  float bad=clamp((.82-uVid.y)/.82,0.,1.);vec2 bl=vec2(40.,18.),c=floor(uv*bl);float h=hs(c+floor(seed*.25));if(h<bad*1.05){vec2 s2=bl*(h<bad*bad?2.:4.);p=(floor(uv*s2)+.5)/s2*2.-1.;}
  float sl=floor(uv.y*18.);if(hs(vec2(sl,floor(seed*.18)))<bad*bad*bad*.9){float x0=hs(vec2(sl,floor(seed*.18)+7.));if(uv.x>x0){vec2 s2=vec2(20.,9.);p=(floor(uv*s2)+.5)/s2*2.-1.;p+=(vec2(hs(vec2(sl,3.)),hs(vec2(sl,5.)))-.5)*.18;}}}
 vec2 q=lens(p);vec2 u=q*.5+.5;
 float dp=texture(uT,u).a;vec3 ray=vec3(q*uL.xy,-1.);vec3 r2=uRot*ray;float inv=dp;float dd=inv>.004?(1./inv-1.)*4.:1e5;r2+=uMv/max(dd,.12)*length(ray);vec2 pv=r2.xy/(-r2.z*uL.xy);vec2 vel=dp>.99?vec2(0.):(q-pv)*.5*uFx.x;float vl=length(vel*uR);vel*=min(1.,uR.y*.075/max(vl,1.));vl=length(vel*uR);
 vec3 c;float ca=dot(p,p)*.0006;vec2 cd=p*ca;
 if(vl>1.2){vec3 s=vec3(0.);float w=0.,jt=hs(fc+seed)-.5;int n=vl>14.?9:5;for(int i=0;i<n;i++){float t=(float(i)+.5+jt*.8)/float(n)-.5;vec2 z=u+vel*t;s+=texture(uT,z).rgb;w+=1.;}c=s/w;c.r=mix(c.r,texture(uT,u+cd).r,.35);}
 else{vec2 px=uP*.9;c=texture(uT,u).rgb;c.r=texture(uT,u+cd).r;c.b=texture(uT,u-cd).b;vec3 bl=(texture(uT,u+vec2(px.x,0.)).rgb+texture(uT,u-vec2(px.x,0.)).rgb+texture(uT,u+vec2(0.,px.y)).rgb+texture(uT,u-vec2(0.,px.y)).rgb)*.25;vec3 dt=clamp(c-bl,-.10,.10);c+=dt*uFx.w;}
 if(uDof.y>0.){float cf=min(abs(1./max(dd,.05)-1./uDof.x)*uDof.y,uDof.z);if(cf>.7){vec3 s=c*c;float w=1.,a0=hs(fc)*6.283;for(int i=0;i<22;i++){float r=sqrt((float(i)+.5)/22.)*cf,an=a0+float(i)*2.39996;vec4 t=texture(uT,u+vec2(cos(an),sin(an))*r/uR);float ds=t.a>.004?(1./t.a-1.)*4.:1e5,cs=min(abs(1./max(ds,.05)-1./uDof.x)*uDof.y,uDof.z),k=clamp(cs-r+1.,0.,1.);vec3 q=t.rgb*t.rgb;k*=1.+4.*smoothstep(.55,1.,max(q.r,max(q.g,q.b)));s+=q*k;w+=k;}c=mix(c,sqrt(s/w),smoothstep(.7,1.6,cf));}}
 vec3 b=texture(uB,u).rgb;c=c*c;c+=b*uSunS.w;
 // sun ghosts from the front glass
 if(uSunS.z>.01){vec2 s=uSunS.xy;for(int i=0;i<4;i++){float k=float(i)*.42-.35;vec2 g=s*(-k)-p;g.x*=uR.x/uR.y;float r=length(g),z=.05+.045*float(i);float m=smoothstep(z,z*.72,r)*(.35+.65*smoothstep(z*.4,z,r));c+=m*uSunS.z*.018*(i==0?vec3(.9,.5,.2):i==1?vec3(.3,.8,.5):i==2?vec3(.35,.5,1.):vec3(.9,.7,.4));}}
 float a=uR.x/uR.y;float vg=dot(vec2(p.x,p.y/a),vec2(p.x,p.y/a));c*=1.-uFx.z*smoothstep(.15,1.5,vg);c=sqrt(max(c,0.));
 float gr=(hs(fc*.83+seed*1.7)+hs(fc*1.31-seed)-1.)*uFx.y;c+=gr*(1.15-.8*dot(c,vec3(.33)));
 if(uVid.x>1.5){float bad=1.-uVid.y;float yy=dot(c,vec3(.299,.587,.114));vec2 of=vec2(2.6/uR.x*uR.y/500.*2.,0.);vec3 cb=texture(uT,u+of*2.).rgb*.5+texture(uT,u-of*2.).rgb*.5;float y2=dot(cb,vec3(.299,.587,.114));c=yy+(cb-y2)*(.92-.75*bad);c+=(yy-y2)*.35;float l=mod(floor(uv.y*576.),2.);c*=.965+.035*l;float n=hs(vec2(floor(fc.x*.5),floor(uv.y*288.))+seed*3.);c=mix(c,vec3(n),bad*bad*.92+.035);c+=step(.9986-.05*bad*bad,hs(vec2(floor(fc.x*.12),floor(uv.y*288.))+seed))*.7*(bad+.1);c=mix(c,vec3(.12,.12,.55)*.0+c,1.);}
 else if(uVid.x>.5&&uVid.y<.6){float bad=(.6-uVid.y)/.6,n=9.+22.*uVid.y;c=mix(c,(floor(c*n)+.5)/n,bad*.7);}
 o=vec4(c,1.);}`];
