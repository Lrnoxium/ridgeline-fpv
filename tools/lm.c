// tiny BVH path tracer: lightmap texels and vertex ambient occlusion
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
#include <omp.h>
typedef struct{float x,y,z;}V;typedef struct{V a,e1,e2,n;float al;}Tri;typedef struct{V lo,hi;int l,n;}Nd;
static Tri*T;static int*Ix;static Nd*B;static int nb,nt;static float gy=-1e9f,gal=.12f;
static inline V sub(V a,V b){return(V){a.x-b.x,a.y-b.y,a.z-b.z};}static inline V add(V a,V b){return(V){a.x+b.x,a.y+b.y,a.z+b.z};}static inline V mul(V a,float s){return(V){a.x*s,a.y*s,a.z*s};}static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}static inline V crs(V a,V b){return(V){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}static inline V nrm(V a){float l=1.f/sqrtf(dot(a,a)+1e-20f);return mul(a,l);}
static float cen(int i,int ax){Tri*t=T+i;const float*a=&t->a.x,*b=&t->e1.x,*c=&t->e2.x;return a[ax]+(b[ax]+c[ax])/3;}
static void bnd(int i,V*lo,V*hi){Tri*t=T+i;V p[3]={t->a,add(t->a,t->e1),add(t->a,t->e2)};for(int k=0;k<3;k++){lo->x=fminf(lo->x,p[k].x);lo->y=fminf(lo->y,p[k].y);lo->z=fminf(lo->z,p[k].z);hi->x=fmaxf(hi->x,p[k].x);hi->y=fmaxf(hi->y,p[k].y);hi->z=fmaxf(hi->z,p[k].z);}}
static float area(V lo,V hi){V d=sub(hi,lo);return d.x*d.y+d.y*d.z+d.z*d.x;}
static int build(int s,int e){int id=nb++;V lo={1e9,1e9,1e9},hi={-1e9,-1e9,-1e9};for(int i=s;i<e;i++)bnd(Ix[i],&lo,&hi);B[id].lo=lo;B[id].hi=hi;int n=e-s;if(n<=4){B[id].l=s;B[id].n=n;return id;}
  int ba=-1,bs=0;float bc=1e30f;for(int ax=0;ax<3;ax++){float l=(&lo.x)[ax],h=(&hi.x)[ax];if(h-l<1e-5f)continue;enum{K=16};V bl[K],bh[K];int c[K];for(int k=0;k<K;k++){bl[k]=(V){1e9,1e9,1e9};bh[k]=(V){-1e9,-1e9,-1e9};c[k]=0;}for(int i=s;i<e;i++){int k=(int)((cen(Ix[i],ax)-l)/(h-l)*K);if(k<0)k=0;if(k>=K)k=K-1;c[k]++;bnd(Ix[i],&bl[k],&bh[k]);}
    float la[K];int lc[K];V a={1e9,1e9,1e9},b={-1e9,-1e9,-1e9};int m=0;for(int k=0;k<K-1;k++){m+=c[k];a.x=fminf(a.x,bl[k].x);a.y=fminf(a.y,bl[k].y);a.z=fminf(a.z,bl[k].z);b.x=fmaxf(b.x,bh[k].x);b.y=fmaxf(b.y,bh[k].y);b.z=fmaxf(b.z,bh[k].z);la[k]=m?area(a,b):0;lc[k]=m;}
    a=(V){1e9,1e9,1e9};b=(V){-1e9,-1e9,-1e9};m=0;for(int k=K-1;k>0;k--){m+=c[k];a.x=fminf(a.x,bl[k].x);a.y=fminf(a.y,bl[k].y);a.z=fminf(a.z,bl[k].z);b.x=fmaxf(b.x,bh[k].x);b.y=fmaxf(b.y,bh[k].y);b.z=fmaxf(b.z,bh[k].z);if(!m||!lc[k-1])continue;float cc=la[k-1]*lc[k-1]+area(a,b)*m;if(cc<bc){bc=cc;ba=ax;bs=k;}}}
  int mid;if(ba<0)mid=(s+e)/2;else{float l=(&lo.x)[ba],h=(&hi.x)[ba];mid=s;for(int i=s;i<e;i++){int k=(int)((cen(Ix[i],ba)-l)/(h-l)*16);if(k<0)k=0;if(k>=16)k=15;if(k<bs){int t=Ix[i];Ix[i]=Ix[mid];Ix[mid]=t;mid++;}}if(mid==s||mid==e)mid=(s+e)/2;}
  B[id].n=0;build(s,mid);B[id].l=build(mid,e);return id;}
void scene(int n,const float*P,const float*alb,float groundy,float groundal){free(T);free(Ix);free(B);nt=n;T=malloc(sizeof(Tri)*n);Ix=malloc(4*n);B=malloc(sizeof(Nd)*(2*n+2));for(int i=0;i<n;i++){const float*p=P+9*i;T[i].a=(V){p[0],p[1],p[2]};T[i].e1=sub((V){p[3],p[4],p[5]},T[i].a);T[i].e2=sub((V){p[6],p[7],p[8]},T[i].a);T[i].n=nrm(crs(T[i].e1,T[i].e2));T[i].al=alb[i];Ix[i]=i;}nb=0;build(0,n);gy=groundy;gal=groundal;}
static int hit(V o,V d,float tm,float*to,int any){V id={1/(fabsf(d.x)<1e-9f?1e-9f:d.x),1/(fabsf(d.y)<1e-9f?1e-9f:d.y),1/(fabsf(d.z)<1e-9f?1e-9f:d.z)};int st[64],sp=0,r=-1;st[sp++]=0;while(sp){int k=st[--sp];Nd*b=B+k;float t1=(b->lo.x-o.x)*id.x,t2=(b->hi.x-o.x)*id.x,a=fminf(t1,t2),c=fmaxf(t1,t2);t1=(b->lo.y-o.y)*id.y;t2=(b->hi.y-o.y)*id.y;a=fmaxf(a,fminf(t1,t2));c=fminf(c,fmaxf(t1,t2));t1=(b->lo.z-o.z)*id.z;t2=(b->hi.z-o.z)*id.z;a=fmaxf(a,fminf(t1,t2));c=fminf(c,fmaxf(t1,t2));if(c<fmaxf(a,0)||a>tm)continue;
    if(b->n){for(int i=0;i<b->n;i++){Tri*t=T+Ix[b->l+i];V p=crs(d,t->e2);float det=dot(t->e1,p);if(fabsf(det)<1e-12f)continue;det=1/det;V s=sub(o,t->a);float u=dot(s,p)*det;if(u<0||u>1)continue;V q=crs(s,t->e1);float v=dot(d,q)*det;if(v<0||u+v>1)continue;float h=dot(t->e2,q)*det;if(h>1e-4f&&h<tm){tm=h;r=Ix[b->l+i];if(any)return r;}}}else{st[sp++]=b->l;st[sp++]=k+1;}}*to=tm;return r;}
#define R ((rs^=rs<<13,rs^=rs>>17,rs^=rs<<5,rs)*(1.f/4294967296.f))
static inline float skyr(V d){return d.y<=0?0:(d.y<.17f?.25f+.75f*d.y/.17f:1.f);} // tree line dims the low sky
// out: n*3 : sky irradiance/pi (1 = open sky), sun0 bounce, sun1 bounce (relative to Esun/pi)
void bake(int n,const float*P,const float*N,int spp,const float*sun,int depth,float*O){
  V S[2]={{sun[0],sun[1],sun[2]},{sun[3],sun[4],sun[5]}};
  #pragma omp parallel for schedule(dynamic,256)
  for(int i=0;i<n;i++){ if(N[3*i]==0&&N[3*i+1]==0&&N[3*i+2]==0){O[3*i]=-1;continue;}
    uint32_t rs=(uint32_t)i*2654435761u+12345u;for(int k=0;k<3;k++)(void)R; V n0={N[3*i],N[3*i+1],N[3*i+2]},p0=add((V){P[3*i],P[3*i+1],P[3*i+2]},mul(n0,.012f));float a=0,b=0,c=0;int inside=0;
    int m=(int)sqrtf(spp);for(int q=0;q<m*m;q++){V p=p0,nn=n0;float w=1;for(int dp=0;dp<depth;dp++){float u1=dp?R:((q%m)+R)/m,u2=dp?R:((q/m)+R)/m;float r=sqrtf(u1),ph=6.2831853f*u2;V t=fabsf(nn.x)>.7f?(V){0,1,0}:(V){1,0,0};V bx=nrm(crs(t,nn)),by=crs(nn,bx);V d=add(add(mul(bx,r*cosf(ph)),mul(by,r*sinf(ph))),mul(nn,sqrtf(1-u1)));float h;int k=hit(p,d,1e9f,&h,0);float tg=d.y<-1e-5f&&p.y>gy?(gy-p.y)/d.y:1e9f;V hn;float al;if(k<0&&tg>1e8f){a+=w*skyr(d);break;}if(tg<h||k<0){h=tg;hn=(V){0,1,0};al=gal;}else{hn=T[k].n;al=T[k].al;if(dot(hn,d)>0){if(dp==0&&h<.03f){inside++;}hn=mul(hn,-1);}}
        p=add(add(p,mul(d,h)),mul(hn,.012f));nn=hn;w*=al;for(int s=0;s<2;s++){float c0=dot(hn,S[s]);if(c0>0){float hh;if(hit(p,S[s],1e9f,&hh,1)<0){if(s)c+=w*c0;else b+=w*c0;}}}
        }}
    float iv=1.f/(m*m);O[3*i]=inside>m*m/4?-1:a*iv;O[3*i+1]=b*iv;O[3*i+2]=c*iv;}
}
