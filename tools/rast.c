// orthographic visibility-buffer rasteriser + voxel sky-visibility for vegetation baking
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
#include <omp.h>
#define MIN(a,b) ((a)<(b)?(a):(b))
#define MAX(a,b) ((a)>(b)?(a):(b))
// P: V*3 already transformed: x,y in pixels, z = depth (smaller is nearer). ids: per-tri id offset
void rast(int W,int H,const float*P,const int64_t*I,int64_t T,int idbase,float*Z,int*ID,float*B,const float*U,const uint8_t*mask,int tw,int th){
  for(int64_t t=0;t<T;t++){
    const float*a=P+3*I[3*t],*b=P+3*I[3*t+1],*c=P+3*I[3*t+2];
    float x0=MIN(a[0],MIN(b[0],c[0])),x1=MAX(a[0],MAX(b[0],c[0])),y0=MIN(a[1],MIN(b[1],c[1])),y1=MAX(a[1],MAX(b[1],c[1]));
    int ix0=(int)ceilf(x0-.5f),ix1=(int)floorf(x1-.5f),iy0=(int)ceilf(y0-.5f),iy1=(int)floorf(y1-.5f);
    if(ix0<0)ix0=0; if(iy0<0)iy0=0; if(ix1>=W)ix1=W-1; if(iy1>=H)iy1=H-1;
    if(ix0>ix1||iy0>iy1)continue;
    float d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]); if(fabsf(d)<1e-12f)continue; d=1.f/d;
    float w0dx=(b[1]-c[1])*d,w0dy=(c[0]-b[0])*d,w1dx=(c[1]-a[1])*d,w1dy=(a[0]-c[0])*d;
    for(int y=iy0;y<=iy1;y++){ float py=y+.5f-c[1];
      for(int x=ix0;x<=ix1;x++){ float px=x+.5f-c[0]; float w0=w0dx*px+w0dy*py,w1=w1dx*px+w1dy*py,w2=1.f-w0-w1;
        if(w0<0||w1<0||w2<0)continue; float z=w0*a[2]+w1*b[2]+w2*c[2]; int k=y*W+x;
        if(z<Z[k]){ if(mask){float u=w0*U[2*I[3*t]]+w1*U[2*I[3*t+1]]+w2*U[2*I[3*t+2]],v=w0*U[2*I[3*t]+1]+w1*U[2*I[3*t+1]+1]+w2*U[2*I[3*t+2]+1];u-=floorf(u);v-=floorf(v);if(!mask[((int)(v*th)%th)*tw+(int)(u*tw)%tw])continue;}
          Z[k]=z;ID[k]=idbase+(int)t;B[2*k]=w0;B[2*k+1]=w1;} } }
  }
}
// shade visibility buffer. outputs per pixel: C rgb linear, N normal (world, facing viewer), POS world
void shade(int n,const int*ID,const float*B,int idbase,int64_t T,const int64_t*I,const float*P,const float*N,const float*U,const uint8_t*tex,int tw,int th,const float*vd,float*C,float*Nn,float*Pw){
  #pragma omp parallel for schedule(static,4096)
  for(int k=0;k<n;k++){ int id=ID[k]-idbase; if(ID[k]<0||id<0||id>=T)continue;
    float w0=B[2*k],w1=B[2*k+1],w2=1-w0-w1; const int64_t*t=I+3*(int64_t)id; float u=0,v=0,nx=0,ny=0,nz=0; float w[3]={w0,w1,w2};
    float px=0,py=0,pz=0;
    for(int j=0;j<3;j++){int64_t q=t[j];u+=w[j]*U[2*q];v+=w[j]*U[2*q+1];nx+=w[j]*N[3*q];ny+=w[j]*N[3*q+1];nz+=w[j]*N[3*q+2];px+=w[j]*P[3*q];py+=w[j]*P[3*q+1];pz+=w[j]*P[3*q+2];}
    float l=1.f/sqrtf(nx*nx+ny*ny+nz*nz+1e-12f);nx*=l;ny*=l;nz*=l; if(nx*vd[0]+ny*vd[1]+nz*vd[2]>0){nx=-nx;ny=-ny;nz=-nz;}
    u-=floorf(u);v-=floorf(v);int x=(int)(u*tw)%tw,y=(int)(v*th)%th;const uint8_t*c=tex+3*(y*tw+x);
    for(int j=0;j<3;j++){float s=c[j]/255.f;C[3*k+j]=s<=.04045f?s/12.92f:powf((s+.055f)/1.055f,2.4f);}
    Nn[3*k]=nx;Nn[3*k+1]=ny;Nn[3*k+2]=nz;Pw[3*k]=px;Pw[3*k+1]=py;Pw[3*k+2]=pz;}
}
// area density voxel grid
void voxarea(int64_t T,const int64_t*I,const float*P,const float*o,float vs,int nx,int ny,int nz,float*G){
  for(int64_t t=0;t<T;t++){const float*a=P+3*I[3*t],*b=P+3*I[3*t+1],*c=P+3*I[3*t+2];
    float e1[3],e2[3];for(int j=0;j<3;j++){e1[j]=b[j]-a[j];e2[j]=c[j]-a[j];}
    float cx=e1[1]*e2[2]-e1[2]*e2[1],cy=e1[2]*e2[0]-e1[0]*e2[2],cz=e1[0]*e2[1]-e1[1]*e2[0];
    float A=.5f*sqrtf(cx*cx+cy*cy+cz*cz);
    int x=(int)(((a[0]+b[0]+c[0])/3-o[0])/vs),y=(int)(((a[1]+b[1]+c[1])/3-o[1])/vs),z=(int)(((a[2]+b[2]+c[2])/3-o[2])/vs);
    if(x<0||y<0||z<0||x>=nx||y>=ny||z>=nz)continue;G[(z*ny+y)*nx+x]+=A;}
  float inv=1.f/(vs*vs*vs);for(int i=0;i<nx*ny*nz;i++)G[i]*=inv;
}
void voxvis(int nx,int ny,int nz,const float*G,float vs,float k,int nd,const float*D,const float*W,float*O){
  #pragma omp parallel for schedule(dynamic,1)
  for(int z=0;z<nz;z++)for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){ float s=0;
    for(int d=0;d<nd;d++){float px=x+.5f,py=y+.5f,pz=z+.5f,t=0;const float*q=D+3*d;px+=q[0]*.5f;py+=q[1]*.5f;pz+=q[2]*.5f;
      for(;;){px+=q[0];py+=q[1];pz+=q[2];if(px<0||py<0||pz<0||px>=nx||py>=ny||pz>=nz)break;t+=G[((int)pz*ny+(int)py)*nx+(int)px];if(t*k*vs>6)break;}
      s+=W[d]*expf(-t*k*vs);} O[(z*ny+y)*nx+x]=s;}
}
void sample3(int n,const float*Pw,const int*ID,const float*o,float vs,int nx,int ny,int nz,const float*O,float*R){
  #pragma omp parallel for schedule(static,4096)
  for(int k=0;k<n;k++){ if(ID&&ID[k]<0)continue; float f[3];int i[3];int N[3]={nx,ny,nz};
    for(int j=0;j<3;j++){float v=(Pw[3*k+j]-o[j])/vs-.5f;v=MAX(0.f,MIN(v,N[j]-1.001f));i[j]=(int)v;f[j]=v-i[j];}
    float r=0;for(int c=0;c<8;c++){int a=c&1,b=(c>>1)&1,d=c>>2;float w=(a?f[0]:1-f[0])*(b?f[1]:1-f[1])*(d?f[2]:1-f[2]);
      int xx=MIN(i[0]+a,nx-1),yy=MIN(i[1]+b,ny-1),zz=MIN(i[2]+d,nz-1);r+=w*O[(zz*ny+yy)*nx+xx];}R[k]=r;}
}
