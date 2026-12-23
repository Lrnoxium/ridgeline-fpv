#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
#include <omp.h>
static inline float clampf(float x,float a,float b){return x<a?a:x>b?b:x;}
static inline float ss(float a,float b,float x){x=clampf((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static inline float mix(float a,float b,float t){return a+(b-a)*t;}
static inline uint32_t h2(int x,int y,uint32_t s){uint32_t h=(uint32_t)x*374761393u+(uint32_t)y*668265263u+s*2246822519u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static inline float grad(int ix,int iy,float fx,float fy,uint32_t s){float a=h2(ix,iy,s)*(6.2831853f/4294967296.f);return cosf(a)*fx+sinf(a)*fy;}
static float noise(float x,float y,uint32_t s){int ix=(int)floorf(x),iy=(int)floorf(y);float fx=x-ix,fy=y-iy;float u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
  float a=grad(ix,iy,fx,fy,s),b=grad(ix+1,iy,fx-1,fy,s),c=grad(ix,iy+1,fx,fy-1,s),d=grad(ix+1,iy+1,fx-1,fy-1,s);return 1.5f*mix(mix(a,b,u),mix(c,d,u),v);}
static float fbm(float x,float y,int o,uint32_t s){float a=.5f,r=0;for(int i=0;i<o;i++){r+=a*noise(x,y,s+i);float t=x*1.6f+y*1.2f;y=-x*1.2f+y*1.6f;x=t;a*=.5f;}return r;}
static float ridged(float x,float y,int o,uint32_t s){float a=.5f,r=0,w=1;for(int i=0;i<o;i++){float n=1-fabsf(noise(x,y,s+i));n*=n;n*=w;w=clampf(n*1.8f,0,1);r+=a*n;float t=x*1.6f+y*1.2f;y=-x*1.2f+y*1.6f;x=t;a*=.5f;}return r;}
// distance to polyline, returns distance and param
static float polyd(const float*p,int n,float x,float z,float*tt){float bd=1e9f,bt=0;for(int i=0;i<n-1;i++){float ax=p[2*i],az=p[2*i+1],bx=p[2*i+2]-ax,bz=p[2*i+3]-az;float t=clampf(((x-ax)*bx+(z-az)*bz)/(bx*bx+bz*bz),0,1);float dx=x-ax-bx*t,dz=z-az-bz*t;float d=sqrtf(dx*dx+dz*dz);if(d<bd){bd=d;bt=i+t;}}*tt=bt;return bd;}
static const float CAN[]={-300,600,-470,560,-575,400,-640,200,-760,10,-860,-190,-960,-420,-1010,-640}; // canyon arm of the lake
static float lakemask(float x,float z){ // >0 inside lake, value ~ normalized depth
  float wx=x+38*fbm(x*.004f,z*.004f,4,71)*2,wz=z+38*fbm(x*.004f,z*.004f,4,97)*2;
  float ex=(wx-90)/640,ez=(wz-655)/270; float d1=1-sqrtf(ex*ex+ez*ez); float t;float cd=polyd(CAN,8,wx,wz,&t);float w=mix(62,24,ss(.3f,1.6f,t))*mix(1,.62f,ss(4.5f,7,t)); float d2=(w-cd)/140; if(t>6.95f&&cd>w)d2=-1; return fmaxf(d1,d2);}
static float base(float x,float z,int hi){ // large scale design height
  float r=sqrtf(x*x+z*z);
  float wx=x+420*fbm(x*.00042f+3,z*.00042f,4,11),wz=z+420*fbm(x*.00042f,z*.00042f+9,4,23);
  float vx=wx-260*sinf((wz+300)/1500.f); // valley axis bends
  float side=fabsf(vx); float up=ss(270,2150,side); // sides
  float north=ss(-700,-3300,wz)*.78f, south=ss(960,3000,wz)*.80f; float m=fmaxf(up,fmaxf(north*.9f,south));
  float rd=ridged(wx*.00052f,wz*.00052f,hi?9:7,5); float rd2=ridged(wx*.00135f+7,wz*.00135f,hi?7:5,37);
  float mt=pow(m,1.25f)*(260+ 1750*rd*rd*1.25f + 230*rd2) ;
  mt+=ss(3500,7600,r)*(420*rd);
  float hills=(46*fbm(x*.0029f,z*.0029f,5,51)+20)*ss(170,560,side+.45f*fmaxf(0,-wz-60));
  float floor_=3+.019f*clampf(395-z,0,1500)+ .016f*fmaxf(0,z-900) + 2.1f*fbm(x*.011f,z*.011f,4,63);
  float h=floor_+mt+fmaxf(hills,-1);
  // west plateau that the canyon cuts through
  float pl=ss(-330,-620,x+60*fbm(x*.003f,z*.003f,3,81))*ss(1150,700,z)*ss(-1500,-900,z); h=mix(h,fmaxf(h,46+13*fbm(x*.004f,z*.004f,4,83)*2+.02f*fmaxf(0,-x-600)),pl);
  // rocky peak
  {float dx=x-840,dz=z+800;float d=sqrtf(dx*dx+dz*dz);float a=atan2f(dz,dx);float rr=d*(1+.16f*sinf(a*3+1)+.09f*sinf(a*5));float k=expf(-rr*rr/(2*255*255));float sp=ridged(x*.0046f,z*.0046f,6,91);h+=k*(330+190*(sp-.35f));}
  // turbine ridge
  {float dx=x-1090,dz=z-430;float u=(dx*.36f+dz*.93f),v=(dx*.93f-dz*.36f);h+=170*expf(-(v*v)/(2*190*190))*ss(760,300,fabsf(u));}
  return h;}
static void erode(float*H,float*F,int N,long drops,float cellm,uint32_t seed,float er,float cap,int life,const float*lock,float floorh){
  int R=2; int bi[64];float bw[64];int bn=0;float bs=0;for(int y=-R;y<=R;y++)for(int x=-R;x<=R;x++){float d=sqrtf(x*x+y*y);if(d<=R+.01f){bi[bn]=y*N+x;bw[bn]=1-d/(R+.7f);bs+=bw[bn];bn++;}}for(int i=0;i<bn;i++)bw[i]/=bs;
  #pragma omp parallel
  {uint32_t rs=seed*7919u+omp_get_thread_num()*104729u+1;
  #pragma omp for schedule(dynamic,2048)
  for(long d=0;d<drops;d++){
    #define RN ((rs^=rs<<13,rs^=rs>>17,rs^=rs<<5,rs)*(1.f/4294967296.f))
    float px=RN*(N-10)+4,py=RN*(N-10)+4,dx=0,dy=0,sp=1,wa=1,sed=0;
    for(int l=0;l<life;l++){int ix=(int)px,iy=(int)py;float fx=px-ix,fy=py-iy;float*h=H+iy*N+ix;float a=h[0],b=h[1],c=h[N],e=h[N+1];
      float gx=((b-a)*(1-fy)+(e-c)*fy)/cellm,gy=((c-a)*(1-fx)+(e-b)*fx)/cellm;float ho=a*(1-fx)*(1-fy)+b*fx*(1-fy)+c*(1-fx)*fy+e*fx*fy;
      if(ho<floorh)break;
      dx=dx*.08f-gx*.92f;dy=dy*.08f-gy*.92f;float L=sqrtf(dx*dx+dy*dy);if(L<1e-6f)break;dx/=L;dy/=L;px+=dx;py+=dy;if(px<4||py<4||px>=N-5||py>=N-5)break;
      int jx=(int)px,jy=(int)py;float gx2=px-jx,gy2=py-jy;float*q=H+jy*N+jx;float hn=q[0]*(1-gx2)*(1-gy2)+q[1]*gx2*(1-gy2)+q[N]*(1-gx2)*gy2+q[N+1]*gx2*gy2;float dh=(hn-ho)/cellm;
      float cp=fmaxf(-dh,.01f)*sp*wa*cap; if(F)F[iy*N+ix]+=wa;
      float lk=lock?1-lock[iy*N+ix]:1;
      if(sed>cp||dh>0){float dp=dh>0?fminf(dh,sed):(sed-cp)*.3f;sed-=dp;dp*=cellm*lk;h[0]+=dp*(1-fx)*(1-fy);h[1]+=dp*fx*(1-fy);h[N]+=dp*(1-fx)*fy;h[N+1]+=dp*fx*fy;}
      else{float ee=fminf((cp-sed)*er,-dh);ee*=lk;for(int i=0;i<bn;i++)H[iy*N+ix+bi[i]]-=ee*bw[i]*cellm;sed+=ee;}
      sp=sqrtf(fmaxf(0,sp*sp-dh*6));wa*=.985f;}
  }}
}
static float samp(const float*H,int N,float x,float y){x=clampf(x,0,N-1.001f);y=clampf(y,0,N-1.001f);int ix=(int)x,iy=(int)y;float fx=x-ix,fy=y-iy;const float*h=H+iy*N+ix;return mix(mix(h[0],h[1],fx),mix(h[N],h[N+1],fx),fy);}
static float cub(float a,float b,float c,float d,float t){return b+.5f*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));}
static float sampc(const float*H,int N,float x,float y){x=clampf(x,1,N-3.001f);y=clampf(y,1,N-3.001f);int ix=(int)x,iy=(int)y;float fx=x-ix,fy=y-iy;float r[4];for(int j=0;j<4;j++){const float*h=H+(iy+j-1)*N+ix;r[j]=cub(h[-1],h[0],h[1],h[2],fx);}return cub(r[0],r[1],r[2],r[3],fy);}
static void save(const char*n,const float*d,long c){FILE*f=fopen(n,"wb");fwrite(d,4,c,f);fclose(f);}
typedef struct{float x,z,r0,r1,h;}Site;
int main(){
  int NF=1024;float cf=16;float*HF=malloc(4L*NF*NF),*FF=calloc(NF*NF,4);
  #pragma omp parallel for schedule(dynamic,8)
  for(int j=0;j<NF;j++)for(int i=0;i<NF;i++){float x=(i-NF/2)*cf,z=(j-NF/2)*cf;HF[j*NF+i]=base(x,z,1);}
  erode(HF,FF,NF,420000,cf,3,.22f,3.2f,80,NULL,-1e9f);
  {float*T=malloc(4L*NF*NF),*B=malloc(4L*NF*NF);memcpy(B,HF,4L*NF*NF);for(int it=0;it<14;it++){memcpy(T,B,4L*NF*NF);
    #pragma omp parallel for
    for(int j=1;j<NF-1;j++)for(int i=1;i<NF-1;i++){float*h=T+j*NF+i;B[j*NF+i]=(h[0]*2+h[-1]+h[1]+h[-NF]+h[NF])/6;}}
   for(int it=0;it<6;it++){memcpy(T,HF,4L*NF*NF);
    #pragma omp parallel for
    for(int j=1;j<NF-1;j++)for(int i=1;i<NF-1;i++){float*h=T+j*NF+i,*b=B+j*NF+i;float gx=(b[1]-b[-1])/(2*cf),gz=(b[NF]-b[-NF])/(2*cf);float sl=sqrtf(gx*gx+gz*gz);float k=mix(.8f,.05f,ss(.16f,.62f,sl));HF[j*NF+i]=mix(h[0],(h[-1]+h[1]+h[-NF]+h[NF])*.25f,k);}}
   for(long i=0;i<(long)NF*NF;i++)if(HF[i]<4)HF[i]=4+.1f*(HF[i]-4)*0;}
  int N=2048;float c=2;long NN=(long)N*N;float*H=malloc(4*NN),*F=calloc(NN,4),*L=calloc(NN,4),*W=malloc(4*NN);
  #pragma omp parallel for schedule(dynamic,8)
  for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=(i-N/2)*c,z=(j-N/2)*c;float fxx=x/cf+NF/2,fz=z/cf+NF/2;float h=sampc(HF,NF,fxx,fz);
    float gx=(sampc(HF,NF,fxx+.6f,fz)-sampc(HF,NF,fxx-.6f,fz))/(1.2f*cf),gz=(sampc(HF,NF,fxx,fz+.6f)-sampc(HF,NF,fxx,fz-.6f))/(1.2f*cf);float sl=sqrtf(gx*gx+gz*gz);
    float rk=ss(.42f,1.0f,sl); h+=rk*(26*(ridged(x*.011f,z*.011f,6,131)-.42f)); h+=ss(.08f,.4f,sl)*5.5f*fbm(x*.021f,z*.021f,5,141); h+=.42f*fbm(x*.06f,z*.06f,4,151);
    // stratified cliff bands on steep rock
    if(rk>0){float w=h+7*fbm(x*.008f,z*.008f,3,161);float st=17;float q=w/st;float fl=floorf(q),fr=q-fl;float s2=ss(.30f,.62f,fr);h=mix(h,h+(fl+s2-q)*st,rk*.62f);}
    H[j*N+i]=h;}
  // lake + canyon carve
  Site S[]={{0,0,30,190,0},{-235,30,86,210,0},{250,-95,46,150,0}};
  for(int s=0;s<3;s++){double a=0;long n=0;for(int j=0;j<N;j+=2)for(int i=0;i<N;i+=2){float x=(i-N/2)*c-S[s].x,z=(j-N/2)*c-S[s].z;if(x*x+z*z<S[s].r1*S[s].r1*.36f){a+=H[j*N+i];n++;}}S[s].h=a/n;printf("site %d h %.2f\n",s,S[s].h);}
  #pragma omp parallel for schedule(dynamic,8)
  for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=(i-N/2)*c,z=(j-N/2)*c;float h=H[j*N+i];float m=lakemask(x,z);
    float depth=m>0?-15*powf(clampf(m*2.3f,0,1),.75f)-.35f:0; float t;float cd=polyd(CAN,8,x,z,&t);
    if(m>0)h=fminf(depth,-.35f); else {float b=-m; // bank profile
      float shore=ss(0,.26f,b); float bank=.25f+shore*shore*60; float cw=ss(200,90,cd)*ss(1.2f,2.2f,t); float rough=8*fbm(x*.02f,z*.02f,4,171);
      float bankc=(b*140+ -1.f)*(1.55f+.5f*fbm(x*.012f,z*.012f,3,173))+rough*ss(2,18,b*140); if(bankc<.3f)bankc=.3f; float lim=mix(bank,bankc,cw); h=fminf(h,mix(h,lim,ss(.55f,.05f,b*mix(1.f,.8f,cw)))); if(h<.22f)h=.22f+.1f*b;}
    float lk=0;for(int s=0;s<3;s++){float dx=x-S[s].x,dz=z-S[s].z;float d=sqrtf(dx*dx+dz*dz);float k=ss(S[s].r1,S[s].r0,d);h=mix(h,S[s].h+.0f+(s==1?.0f:.35f*fbm(x*.03f,z*.03f,3,181)),k);lk=fmaxf(lk,k);}
    L[j*N+i]=fmaxf(lk,m>0?1:0);H[j*N+i]=h;W[j*N+i]=m;}
  erode(H,F,N,2600000,c,17,.24f,3.4f,64,L,.6f);
  #pragma omp parallel for
  for(long i=0;i<NN;i++)if(W[i]<=0&&H[i]<.25f)H[i]=.25f;
  // light smoothing of spikes in gentle areas
  float*T=malloc(4*NN);for(int it=0;it<2;it++){memcpy(T,H,4*NN);
  #pragma omp parallel for
  for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){float*h=T+j*N+i;float a=(h[-1]+h[1]+h[-N]+h[N])*.25f;float gx=(h[1]-h[-1])*.25f,gz=(h[N]-h[-N])*.25f;float sl=sqrtf(gx*gx+gz*gz);H[j*N+i]=mix(h[0],a,mix(.62f,.12f,ss(.25f,.9f,sl)));}}
  #pragma omp parallel for
  for(int j=0;j<N;j++)for(int i=0;i<N;i++){ // blend border into far map
    float x=(i-N/2)*c,z=(j-N/2)*c;float e=fmaxf(fabsf(x),fabsf(z));float k=ss(1880,2040,e);if(k>0)H[j*N+i]=mix(H[j*N+i],sampc(HF,NF,x/cf+NF/2,z/cf+NF/2),k);}
  // write near map back into far map so both agree
  for(int j=0;j<NF;j++)for(int i=0;i<NF;i++){float x=(i-NF/2)*cf,z=(j-NF/2)*cf;float e=fmaxf(fabsf(x),fabsf(z));if(e<2040){float s=0;for(int a=-2;a<=2;a++)for(int b=-2;b<=2;b++)s+=samp(H,N,x/c+N/2+a*1.5f,z/c+N/2+b*1.5f);HF[j*NF+i]=s/25;}}
  save("out/near.f32",H,NN);save("out/flow.f32",F,NN);save("out/lake.f32",W,NN);save("out/far.f32",HF,NF*NF);
  float mn=1e9,mx=-1e9;for(long i=0;i<NN;i++){if(H[i]<mn)mn=H[i];if(H[i]>mx)mx=H[i];}printf("near %.1f..%.1f\n",mn,mx);mn=1e9;mx=-1e9;for(long i=0;i<NF*NF;i++){if(HF[i]<mn)mn=HF[i];if(HF[i]>mx)mx=HF[i];}printf("far %.1f..%.1f\n",mn,mx);return 0;}
