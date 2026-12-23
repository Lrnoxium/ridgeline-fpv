// Quad flight model: blade-element rotors with dynamic inflow, brushless motor + battery circuit with heat, arm flex,
// own-wake propwash, vortex ring, ground effect, wind over terrain, and a Betaflight-style rate controller. SI units.
// Every number that depends on the machine comes from the chosen parts (parts.js).
// Body axes: x right, y up, -z forward. Motors: 1 rear right, 2 front right, 3 rear left, 4 front left.
import {clamp,mix,sstep,rng,qmul,qnorm,qmat,DEG} from './util.js';
import {resolve,DEF} from './parts.js';
// open-circuit volts per cell against remaining charge 0..1 (11 points): LiPo, Li-Ion, LiHV
const OCV=[[3.27,3.60,3.69,3.73,3.76,3.79,3.83,3.90,3.98,4.08,4.20],[2.75,3.19,3.36,3.47,3.56,3.64,3.73,3.84,3.95,4.05,4.18],[3.27,3.60,3.70,3.75,3.79,3.84,3.90,3.99,4.10,4.22,4.35]];
export const CELL=[{full:4.2,lo:3.5,cr:3.3},{full:4.2,lo:3.0,cr:2.8},{full:4.35,lo:3.5,cr:3.3}];
const RHO0=1.225,KX=.20; // KX: extra current drawn at part throttle by switching, from the bench tables
// blade stations (5 Gauss points between 0.16R and R) and azimuths; blade width relative to the radius
const GX=[.0469101,.2307653,.5,.7692347,.9530899],GW=[.1184634,.2393143,.2844444,.2393143,.1184634],NA=6;
export const chordOf=x=>x<.45?mix(.105,.1764,sstep(.05,.45,x)):mix(.1764,.0756,Math.pow((x-.45)/.55,1.7));
const stations=P=>GX.map((g,i)=>{const x=.16+.84*g,r=x*P.R,th=Math.atan(P.pitch/(2*Math.PI*r))+.004;return{x,r,th,c:chordOf(x)*P.R*P.cs,dr:GW[i]*.84*P.R,cm:1/(1.32+.55*(1-x))**2,as:.23+.20*(1-x)}}); // cm, as: soft lift limit and stall angle, both higher inboard where rotation holds the flow
const CA=[],SA=[];for(let i=0;i<NA;i++){CA.push(Math.cos((i+.5)*2*Math.PI/NA));SA.push(Math.sin((i+.5)*2*Math.PI/NA))}
const CLA=4.4,KL=.6,K2=.018; // KL: how much thin-chord (low Reynolds) flow weakens lift, fitted with the rest
export const DEFAULT={build:DEF,cam:28,rate:'actual',rates:{roll:[70,670,.54],pitch:[70,670,.54],yaw:[70,670,.54]},thrMid:.5,thrExpo:0,
  pid:{roll:[45,80,30,120],pitch:[47,84,34,125],yaw:[45,80,0,120]},idle:.055,mode:'acro',tilt:50,damage:true,wind:0,gust:.5,windDir:235,temp:20,pidAuto:true};
export function rateCurve(type,a,x){const s=Math.abs(x),[p,q,e]=a;if(type==='actual'){const ex=s*(Math.pow(s,5)*e+s*(1-e));return Math.sign(x)*(p*s+Math.max(0,q-p)*ex)} // centre, max, expo
  if(e)x=x*(s*s*s*e+1-e);let r=p>2?p+14.54*(p-2):p,v=200*r*x;if(q)v*=1/clamp(1-Math.abs(x)*q,.01,1);return clamp(v,-1998,1998)} // rc rate, super, expo
const biq=(f,dt)=>1-Math.exp(-2*Math.PI*f*dt);
// motor current for a given surplus of voltage over back-EMF; the drop grows a little faster than the current (saturation, commutation)
const amps=(b,dU,k=1)=>{const A=b.Ra*k,B=b.Rb*k;return dU>=0?(Math.sqrt(A*A+4*B*dU)-A)/(2*B):-(Math.sqrt(A*A-4*B*dU)-A)/(2*B)};
const TC=[-1.1,-.36,.36,1.1].map(Math.cos),TS=[-1.1,-.36,.36,1.1].map(Math.sin); // directions around the outward side of a rotor
export class Quad{
  constructor(W,cfg){this.W=W;this.cfg={...DEFAULT,...cfg};this.rot=[0,1,2,3].map(i=>({x:i<2?1:-1,z:i&1?-1:1,s:[1,-1,-1,1][i],X:0,Z:0,w:0,vi:0,T:0,Q:0,I:0,d:0,ok:1,n:0,n2:0,ph:i*1.7,hit:0,tm:20,burn:0,es:0,dead:0,arm:0,F:[0,0,0,0,0]}));this.wake=[];for(let i=0;i<56;i++)this.wake.push({a:9,p:[0,0,0],v:[0,0,0],k:0});this.wi=0;this.R=rng(9);this.gs=0;this.gs2=null;this.setup();this.reset([0,30,0],0)}
  setup(){const s=this.b=resolve(this.cfg.build);this.m=s.m;this.cgy=s.cg[1];this.cgz=s.cg[2];this.py=s.py;this.I=[...s.I];this.pts=s.pts;this.cda=s.cda;this.pv=new Float64Array(s.pts.length*3);this.pvok=false;
    this.P=s.P;this.ST=stations(s.P);this.AR=Math.PI*s.P.R*s.P.R;this.c75=chordOf(.75)*s.P.R*s.P.cs;this.rot.forEach((r,i)=>{r.X=s.mot[i][0];r.Z=s.mot[i][1]});
    this.rad=Math.max(...s.mot.map(q=>Math.hypot(...q)))+.05;this.fm=1-Math.exp(-2*Math.PI*s.fa*.9*.001);const h=this.trim(s.m*9.81/4,1.2);this.hw=h.w;this.hI=h.I;this.vih=h.vi;const T=tune(this);this.auto=T;this.eff=T.eff}
  // rotor speed, torque and motor current for a steady thrust in still air
  trim(T,rho=1.2){const r={w:1200*(.0648/this.P.R),s:1,ok:1,vi:6,T,n:0},b=this.b;const h=.012*this.P.R;for(let i=0;i<160;i++){this.rotor(r,0,0,0,0,0,1,rho,h);r.w=clamp(r.w*Math.pow(T/Math.max(r.T,1e-3),.16),60,7000)}for(let i=0;i<30;i++)this.rotor(r,0,0,0,0,0,1,rho,h);return{w:r.w,Q:r.Q,vi:r.vi,I:r.Q/b.Kt+b.i0*(.51+.49*r.w/b.w10)}}
  reset(p,yaw,keep){this.p=[...p];this.v=[0,0,0];this.q=[0,Math.sin(yaw/2),0,Math.cos(yaw/2)];this.w=[0,0,0];this.pvok=false;this.rest=0;this.rp=[...p];this.rq=[...this.q];this.armed=false;this.turtle=false;this.crash=0;this.hitv=0;this.t=0;this.air=0;for(const r of this.rot){r.w=0;r.vi=0;r.T=0;r.Q=0;r.I=0;r.d=0;r.n=r.n2=0;r.hit=0;r.F.fill(0);if(!keep){r.ok=1;r.tm=(this.cfg.temp??20)+4;r.burn=r.es=r.dead=r.arm=0}}for(const k of this.wake)k.a=9;
    this.f={g:[0,0,0],d:[0,0,0],d2:[0,0,0],pd:[0,0,0],i:[0,0,0],sp:[0,0,0],s:[[0,0,0],[0,0,0],[0,0,0],[0,0,0]],ff:[0,0,0],lp:[0,0,0],ag:0,tl:0,thr:0,vi:0};if(!keep){this.soc=1;this.v1=0;this.mah=0;this.vb=this.ocv()*this.b.S;this.ib=0;this.te=(this.cfg.temp??20)+6;this.tb=Math.max(22,this.cfg.temp??20);this.lee=0;this.can=0;this.tk=0;this.smoke=0}this.out=[0,0,0,0];this.gust=[0,0,0];this.acc=[0,9.81,0];this.imp=0;this.wet=false;this.jit=[0,0,0];this.near=[];this.nt=[];this.sp=0}
  ocv(){const T=OCV[this.b.ch],x=clamp(this.soc,0,1)*10,i=Math.min(9,x|0);return mix(T[i],T[i+1],x-i)-(this.soc<0?1.2:0)}
  // one blade-element rotor. air = air velocity relative to hub in body axes
  rotor(r,ax,ay,az,wx,wz,ge,rho,dt){const P=this.P,ST=this.ST,AR=this.AR,A0=P.a0,o=Math.max(r.w,1),rf=Math.pow(Math.max(o*P.R*.75*this.c75*.6667,.05),-.3),lf=1-KL*(rf-1),lg=CLA*(.5+.5*lf),az0=A0*lf,cd0=P.cd0*rf,Va=-ay,s=r.s,vh=Math.sqrt(Math.max(r.T,.02)/(2*rho*AR)),Vp=Math.hypot(ax,az);let vi=r.vi,T=0,Q=0,Fx=0,Fz=0,Mx=0,Mz=0;
    const chi=Math.atan2(Vp,Math.abs(vi+Va)+.5),kc=1.35*Math.tan(chi*.5),cx=Vp>.1?ax/Vp:0,cz=Vp>.1?az/Vp:0,vv=vi*ge+r.n;
    for(let j=0;j<NA;j++){const dx=CA[j],dz=-SA[j],tx=s*dz*1,tz=-s*dx; // blade direction d, motion t = s*(y x d)
      const at=ax*tx+az*tz,up=wz*dx-wx*dz,ck=kc*(dx*cx+dz*cz);let t=0,m=0,f=0;
      for(let k=0;k<5;k++){const e=ST[k],UT=o*e.r-at;if(UT<2)continue;const UP=Va+vv*(.55+.62*e.x)*(1+clamp(ck*e.x,-.95,1.4))+up*e.r,h=UP/UT,phi=h/(1+.28*h*h),al=e.th-phi,W2=UT*UT+UP*UP,W=Math.sqrt(W2),mach=W*.00291,pg=mach<.72?1/Math.sqrt(1-mach*mach):1.44;
        let cl=lg*(al+az0)*pg;const st=al>e.as?clamp((al-e.as)*5,0,1):al<-.20?clamp((-.20-al)*7,0,1):0;if(cl>0){const c2=cl*cl*e.cm;cl/=Math.sqrt(Math.sqrt(1+c2*c2))}else if(cl<-.9)cl=-.9;let cd=cd0+K2*cl*cl+(mach>.62?(mach-.62)*(mach-.62)*1.9:0);if(st>0){const sa=Math.sin(al);cl=mix(cl,1.15*Math.sin(2*al),st);cd=mix(cd,.05+1.9*sa*sa,st)}
        const F=Math.min(1,1.6*(1.02-e.x)/(.045+Math.abs(h)*.55)),q=.5*rho*W2*e.c*e.dr,L=q*cl*(k===4?Math.min(1,F+.32):1),D=q*cd,cp=UT/W,sp=UP/W,dt_=L*cp-D*sp,df=L*sp+D*cp;t+=dt_;m+=dt_*e.r;f+=df;Q+=df*e.r}
      T+=t;Fx-=f*tx;Fz-=f*tz;Mx+=m*-dz*-1;Mz+=m*-dx*-1} // moment of thrust about hub: r x F
    const g=P.B/NA*r.ok;T*=g;Q*=P.B/NA*(.35+.65*r.ok);Fx*=g;Fz*=g;Mx*=g;Mz*=g;
    // induced flow: momentum theory with the measured vortex-ring curve in descent, first-order lag
    let vs;const Tp=Math.max(T,0),v2=Tp/(2*rho*AR),x=vh>.3?Va/vh:0;if(x<-.05){const y=Math.max(x,-2.2),V=vh*(1-1.125*y-1.372*y*y-1.718*y*y*y-.655*y*y*y*y),wb=x<-2?vh*(-x/2-Math.sqrt(x*x/4-1)):V;const gl=v2/Math.max(Math.hypot(Vp,Va+vi),.6);vs=mix(x<-2?wb:V,gl,sstep(.5,1.7,Vp/(vh+.1)))}else vs=v2/Math.max(Math.hypot(Vp,Va+vi),.6);
    r.vi+=(vs-r.vi)*Math.min(1,dt*(Math.abs(r.vi)+Math.abs(Va)+3)/(P.R*.95));r.vi=clamp(r.vi,0,45);
    const vr=x<-.25&&x>-2?Math.sin((x+.25)/-1.75*Math.PI)*(1-sstep(.4,1.4,Vp/(vh+.1))):0;r.vr=vr*vh;r.T=T;r.Q=Q;ZR[0]=Fx;ZR[1]=T;ZR[2]=Fz;ZR[3]=Mx;ZR[4]=Mz;return ZR}
  air_at(x,y,z,rel){ // own wake velocity at a world point (rel: motion of the point so wake just shed is ignored)
    let ux=0,uy=0,uz=0,tu=0;for(const k of this.wake){if(k.a>1.5)continue;const dx=x-k.p[0],dy=y-k.p[1],dz=z-k.p[2],rr=1.31*this.P.R+.20*k.a,d2=(dx*dx+dy*dy+dz*dz)/(rr*rr);if(d2>7)continue;const e=Math.exp(-d2*.5)*k.k;ux+=k.v[0]*e;uy+=k.v[1]*e;uz+=k.v[2]*e;tu+=e}ZW[0]=ux;ZW[1]=uy;ZW[2]=uz;ZW[3]=tu;return ZW}
  controller(rc,dt){const c=this.cfg,f=this.f,G=f.g;const Z0=this.tmp,rate=Z0.rt,inp=Z0.ip;rate[0]=-this.w[2]/DEG+this.jit[0];rate[1]=this.w[0]/DEG+this.jit[1];rate[2]=-this.w[1]/DEG+this.jit[2];const kg=biq(this.b.K.gf,dt),k1=biq(105,dt),k2=biq(160,dt);
    // stick smoothing (three cascaded low-pass stages)
    const ks=biq(rc.hz||30,dt),S=f.s;inp[0]=rc.roll;inp[1]=rc.pitch;inp[2]=rc.yaw;inp[3]=rc.thr;for(let i=0;i<4;i++){S[0][i]=(S[0][i]||0)+(inp[i]-(S[0][i]||0))*ks;S[1][i]=(S[1][i]||0)+(S[0][i]-(S[1][i]||0))*ks;S[2][i]=(S[2][i]||0)+(S[1][i]-(S[2][i]||0))*ks}
    const r=S[2],sp=Z0.sp;sp[0]=rateCurve(c.rate,c.rates.roll,r[0]);sp[1]=-rateCurve(c.rate,c.rates.pitch,r[1]);sp[2]=rateCurve(c.rate,c.rates.yaw,r[2]);let thr=clamp(r[3],0,1);
    if(c.thrExpo){const m=c.thrMid,y=thr-m,q=y>0?1-m:m;thr=m+y*(1-c.thrExpo+c.thrExpo*(y*y)/(q*q))}
    const M=Z0.M,tilt=M[4]; // body up . world up
    if(c.mode!=='acro'&&!this.turtle){const pit=Math.asin(clamp(-M[7],-1,1))/DEG,rol=Math.atan2(-M[1],M[4])/DEG,ez0=c.mode==='easy',mx=ez0?Math.min(c.tilt,35):c.tilt,sR=clamp(r[0],-1,1),sP=clamp(-r[1],-1,1);let tR=sR*mx,tP=sP*mx;
      if(ez0){ // released sticks brake to a stop and hold against the wind
        const v=this.v,fl=Math.hypot(M[6],M[8])||1,vf=-(v[0]*M[6]+v[2]*M[8])/fl,vr=(v[0]*M[8]-v[2]*M[6])/fl,b=this.fly?1-sstep(.04,.22,Math.hypot(r[0],r[1])):0,ih=f.ih||(f.ih=[0,0]),slow=Math.hypot(vf,vr)<1.4?b:0;ih[0]=clamp((ih[0]+vr*1.6*dt*slow)*(1-dt*(1-b)*2),-14,14);ih[1]=clamp((ih[1]+vf*1.6*dt*slow)*(1-dt*(1-b)*2),-14,14);tR-=b*clamp(vr*7+ih[0],-27,27);tP+=b*clamp(vf*7+ih[1],-27,27)}
      let eR=clamp((tR-rol)*6.2,-620,620),eP=clamp((tP-pit)*6.2,-620,620);
      if(c.mode==='horizon'){const st=Math.max(Math.abs(r[0]),Math.abs(r[1])),k=clamp(1-st/.75,0,1)*(tilt>0?1:.15);sp[0]=mix(sp[0],eR,k);sp[1]=mix(sp[1],eP,k)}else{sp[0]=eR;sp[1]=eP}
      if(c.mode==='easy'){const vz=(Math.abs(r[3]-.5)<.06?0:(r[3]-.5)/.5)*(r[3]>.5?7:4.5),ez=vz-this.v[1];const hv=this.hoverThr(),kv=clamp(hv/.24,.6,2);f.vi=clamp(f.vi+ez*.10*kv*dt,-.18*kv,.22*kv);thr=clamp((hv+f.vi+ez*.075*kv)/clamp(tilt,.45,1),0,.95);if((this.contact&&r[3]<.45)||(!this.fly&&r[3]<.58)){thr=0;f.vi=0}
        }}
    f.thr=thr;f.out=sp;const tp=thr>.35?1-.65*clamp((thr-.35)/.65,0,1):1;f.lp0=(f.lp0||0)+(thr-(f.lp0||0))*biq(6,dt);const ag=1+clamp(Math.abs(thr-f.lp0)*7,0,2.6);const pid=Z0.pd,PG=c.pidAuto?this.auto.pid:c.pid;
    for(let i=0;i<3;i++){const K=PG[AX[i]];G[i]+=(rate[i]-G[i])*kg;const e=sp[i]-G[i],ds=(sp[i]-f.sp[i])/dt;f.sp[i]=sp[i];f.ff[i]+=(ds-f.ff[i])*biq(34,dt);
      let dg=(G[i]-f.pd[i])/dt;f.pd[i]=G[i];f.d[i]+=(dg-f.d[i])*k1;f.d2[i]+=(f.d[i]-f.d2[i])*k2;
      f.lp[i]+=(sp[i]-f.lp[i])*biq(15,dt);const rel=i<2?clamp(1-Math.abs(sp[i]-f.lp[i])/40,0,1):1;
      if(this.fly)f.i[i]=clamp(f.i[i]+K[1]*.244381*e*dt*rel*(i<2?ag:1),-400,400);else f.i[i]*=1-dt*20;
      pid[i]=clamp(K[0]*.032029*e+f.i[i]-K[2]*.000529*f.d2[i]*tp+K[3]*.000137*f.ff[i],i<2?-500:-400,i<2?500:400)/1000}
    // quad X mixer with airmode
    const mix4=Z0.mx;let mn=9,mx=-9;for(let i=0;i<4;i++){const o=this.rot[i];mix4[i]=-o.x*pid[0]-o.z*pid[1]*1+o.s*pid[2]*1;mn=Math.min(mn,mix4[i]);mx=Math.max(mx,mix4[i])}
    const range=mx-mn;let k=1;if(range>1){k=1/range;mn*=k;mx*=k}const air=this.fly?1:clamp(thr*8,0,1);let t=thr;if(range*k>0)t=clamp(thr,-mn*air,1-mx);const id=this.b.idle;for(let i=0;i<4;i++)this.out[i]=clamp(id+(1-id)*(t+mix4[i]*k*air),id,1)}
  hoverThr(){const b=this.b,V=Math.max(this.vb,2.5*b.S);return clamp(((this.hw*b.Kt+this.hI*(b.Ra+b.Rb*this.hI))/V-b.idle)/(1-b.idle),.04,.9)}
  step(dt,rc){const c=this.cfg,W=this.W,p=this.p,v=this.v,w=this.w,Z0=this.tmp||(this.tmp=scratch()),M=mat3(this.q,Z0.M),m=this.m,b=this.b,PR=this.P,amb=c.temp??20;this.t+=dt;
    const gh=Math.max(W.h(p[0],p[2]),W.level?W.level(p[0],p[2]):-99),agl=p[1]-gh,rho=RHO0*Math.exp(-(p[1]+900)/8900)*1.09*293/(273+amb);this.agl=agl;
    // wind: log profile, first-order Dryden-like gusts, speed-up over ridges, shelter and rotor turbulence behind hills, walls and under trees
    const ga=this.gust,wd=c.windDir*DEG,ws=Math.sin(wd),wc=-Math.cos(wd);if(c.wind>0&&(this.tk-=dt)<=0){this.tk=.12;let s=0;for(const d of[22,60,140,280]){const h=W.h(p[0]-ws*d,p[2]-wc*d)-p[1];s=Math.max(s,clamp((h+d*.10)/(d*.32),0,1))}if(W.ray&&agl<45&&W.ray([p[0],p[1]+.1,p[2]],[-ws*26,1.5,-wc*26],1)<1)s=Math.max(s,.8);this.lee=mix(this.lee||0,s,.35);this.can=mix(this.can||0,W.ctl&&agl<13?sstep(.25,.6,W.ctl(p[0],p[2],0))*(1-sstep(8,14,agl)):0,.35)}
    const lee=this.lee||0,can=this.can||0,L=clamp(agl,4,120)*1.6+12,vr=Math.hypot(v[0],v[1],v[2])+4,U0=c.wind*clamp(Math.log((Math.max(agl,.3)+.4)/.1)/Math.log(100),.12,1.45),U=U0*(1-.62*lee)*(1-.72*can),sg=(.20+.55*c.gust)*U0*.42*(1+1.15*lee)*(1-.45*can),kx=Math.sqrt(2*vr*dt/L);for(let i=0;i<3;i++)ga[i]+=-ga[i]*vr*dt/L+(this.R()+this.R()+this.R()-1.5)*2*(i===1?.6:1)*sg*kx;
    const ux=U*ws,uz=U*wc;let uy=0;if(c.wind>0){const n=W.nrm(p[0],p[2],12,Z0.n);uy=-(ux*n[0]+uz*n[2])/Math.max(n[1],.3)*Math.exp(-agl/45)-U0*.16*lee}
    if(c.therm)uy+=c.therm*(Math.sin(p[0]*.011+this.t*.02)*Math.sin(p[2]*.013+1.3)+.35*Math.sin(p[0]*.031-p[2]*.027+this.t*.05))*sstep(3,40,agl);
    const wn=Z0.wn;wn[0]=ux+ga[0];wn[1]=uy+ga[1];wn[2]=uz+ga[2];this.wind=wn;
    if(this.armed&&!this.turtle)this.controller(rc,dt);else if(this.armed&&this.turtle){const a=clamp(Math.hypot(rc.roll,rc.pitch)*1.3-.12,0,1),n=Math.hypot(rc.roll,rc.pitch)||1;for(let i=0;i<4;i++){const o=this.rot[i];const g=clamp((-o.x*rc.roll/n*-1*-1+(-o.z)*rc.pitch/n)*.9,0,1);this.out[i]=a*g*.42}}
    // electrics and heat
    const V=this.vb,Kt=b.Kt,J=b.J;let ib=.12+b.aux/Math.max(V,6),eh=1.5;const lim=c.damage?b.lim:b.Ib;
    const F=Z0.F,Tb=Z0.Tb;F[0]=0;F[1]=-m*9.81;F[2]=0;Tb[0]=Tb[1]=Tb[2]=0;
    const re0=wn[0]-v[0],re1=wn[1]-v[1],re2=wn[2]-v[2],rb=Z0.rb,fb=Z0.fb;rb[0]=M[0]*re0+M[1]*re1+M[2]*re2;rb[1]=M[3]*re0+M[4]*re1+M[5]*re2;rb[2]=M[6]*re0+M[7]*re1+M[8]*re2;fb[0]=fb[1]=fb[2]=0;let hy=0,sum=0,tw=0;const air=Math.hypot(rb[0],rb[1],rb[2]);
    for(let i=0;i<4;i++){const r=this.rot[i],X=r.X,Y=this.py,Z=r.Z,live=this.armed&&!r.dead;const D=live?this.out[i]:0;
      const dU=D*V-r.w*Kt;let I=live?clamp(amps(b,dU,1+.0032*(r.tm-60)),-lim*.4,lim):0;const I0=r.w>5?b.i0*(.51+.49*r.w/b.w10):0,Qe=r.dead===1?-Kt*I0*2.2:Kt*(I-I0),Ib=D*I+(I>0?KX*I*D*Math.max(0,1-D):0);r.I=I;ib+=Ib;
      // what is not turned into shaft power heats the winding and the speed controller; prop wash and airspeed cool them
      const loss=Math.max(0,V*Ib-Qe*r.w);r.tm+=(loss*.78-b.hA*(Math.pow((Math.abs(r.vi)+.35*air)/23,.6)+.06)*(r.tm-amb))*dt/b.Cm;eh+=loss*.16;
      if(c.damage&&live){if(r.tm>150){r.burn+=dt*(r.tm-150)/22;if(r.burn>1){r.dead=1;this.fail='motor'}}if(I>b.Ib){r.es+=dt*((I/b.Ib-1)*7+.12);if(r.es>1){r.dead=2;this.fail='esc'}}else r.es=Math.max(0,r.es-dt*.08)}
      const hwx=p[0]+M[0]*X+M[3]*Y+M[6]*Z,hwy=p[1]+M[1]*X+M[4]*Y+M[7]*Z,hwz=p[2]+M[2]*X+M[5]*Y+M[8]*Z;
      let a0=rb[0]-(w[1]*Z-w[2]*Y),a1=rb[1]-(w[2]*X-w[0]*Z),a2=rb[2]-(w[0]*Y-w[1]*X);const wk=this.air_at(hwx,hwy,hwz);if(wk[3]>.002){a0+=M[0]*wk[0]+M[1]*wk[1]+M[2]*wk[2];a1+=M[3]*wk[0]+M[4]*wk[1]+M[5]*wk[2];a2+=M[6]*wk[0]+M[7]*wk[1]+M[8]*wk[2];tw+=wk[3]}
      // ground (and ceiling) effect
      const rh=Math.max(hwy-gh,.02)*1;let ge=1;if(rh<8.5*PR.R&&M[4]>.3){const q=1.55*PR.R/(4*rh);ge=clamp(1-.85*q*q*M[4],.5,1)}
      // turbulence of vortex ring, own wake and ground wash, as band-limited inflow noise
      const wr=r.w*PR.R/.0648,am=(r.vr||0)*1.0+Math.min(wk[3],1.2)*.98*this.vih*sstep(120,700,wr)+(rh<.4?(.4-rh)*1.2*sstep(200,900,wr):0);r.n+=-r.n*dt*62+(this.R()+this.R()-1)*am*Math.sqrt(dt*62)*2.3;
      let q;const rv=this.turtle?-1:1;if(r.w>12&&!r.arm){q=this.rotor(r,a0,a1*1,a2,w[0],w[2],ge,rho,dt)}else{r.T=0;r.Q=0;r.vi*=1-dt*30;q=ZR;q[0]=q[1]=q[2]=q[3]=q[4]=0}
      if(rv<0){q[1]=-q[1]*.42;q[0]=q[2]=q[3]=q[4]=0}
      // the arm bends a little: its first mode delays what the motor pushes
      for(let k=0;k<5;k++)q[k]=r.F[k]+=(q[k]-r.F[k])*this.fm;
      r.w=Math.max(0,r.w+(Qe-r.Q-(r.w>0&&!live?J*130:0)-r.hit*J*7200)*dt/J);r.hit*=1-dt*40;r.ph=(r.ph+r.w*dt)%6.283185307;
      fb[0]+=q[0];fb[1]+=q[1];fb[2]+=q[2];Tb[0]+=Y*q[2]-Z*q[1]+q[3];Tb[1]+=Z*q[0]-X*q[2]-r.s*(rv)*(Qe);Tb[2]+=X*q[1]-Y*q[0]+q[4];hy+=r.s*J*r.w;sum+=r.w;
      // imbalance shakes the frame hardest where the rotor turns at the arm's own frequency
      const f=r.w/6.2832/b.fa,g1=1/Math.sqrt((1-f*f)*(1-f*f)+.0196*f*f);r.vb=(wr/2600)**2*(.13*Math.min(g1,6)+(1-r.ok)*26*Math.min(g1,1.6))*(r.dead||r.arm?0:1)}
    {let a=0,z=0;for(const r of this.rot){a+=r.vb*Math.sin(r.ph)*r.x;z+=r.vb*Math.cos(r.ph)*r.z}const n=b.K.gn*2.4*(this.armed?1:.2);this.jit[0]=a*1.6+(this.R()+this.R()-1)*n;this.jit[1]=z*1.6+(this.R()+this.R()-1)*n;this.jit[2]=(a-z)*.3+(this.R()+this.R()-1)*n;this.vibe=mix(this.vibe||0,Math.hypot(a,z),.01)}
    this.wash=mix(this.wash||0,tw,.02);
    // speed controller board
    this.te+=(eh-(b.he+.024*air)*(this.te-amb))*dt/b.Ce;if(c.damage&&this.te>145&&this.armed){this.eb=(this.eb||0)+dt*(this.te-145)/20;if(this.eb>1){const r=this.rot[this.R()*4|0];if(!r.dead){r.dead=2;this.fail='esc'}this.eb=0}}
    // battery: ohmic + one RC pair, stiffer when warm; heats itself
    const tr=Math.exp(-.018*(clamp(this.tb,-10,70)-28));this.v1+=(ib*b.r1*tr-this.v1)*dt/b.t1;this.soc-=ib*dt/3600/b.cap;this.mah+=ib*dt/3.6;this.ib+=(ib-this.ib)*Math.min(1,dt*60);this.tb+=(ib*ib*(b.ir+b.r1*.8)*tr-.45*(this.tb-amb))*dt/(b.mb*1000);const cold=1+clamp(.22-this.soc,0,.22)*4;this.vb+=(Math.max(b.S,this.ocv()*b.S-ib*b.ir*tr*cold-this.v1)-this.vb)*Math.min(1,dt*260);
    // airframe drag and its moment
    const sp=Math.hypot(rb[0],rb[1],rb[2]);this.as=sp;const q=.5*rho*sp,D0=q*rb[0]*this.cda[0],D1=q*rb[1]*this.cda[1],D2=q*rb[2]*this.cda[2];fb[0]+=D0;fb[1]+=D1;fb[2]+=D2;Tb[0]+=.008*D2-.004*D1;Tb[1]+=.004*D0;Tb[2]+=-.008*D0;
    for(let i=0;i<3;i++)Tb[i]-=w[i]*(Math.abs(w[i])*3.2e-6+1.6e-5*sp*.12)*(this.AR/.01319);
    // trees: soft drag inside crowns
    if(this.nt.length)this.foliage(dt,F,Tb,fb);
    for(let i=0;i<3;i++)F[i]+=M[i]*fb[0]+M[3+i]*fb[1]+M[6+i]*fb[2];
    // integrate
    const I=this.I,gx=w[1]*I[2]*w[2]-w[2]*(I[1]*w[1]+hy),gy=w[2]*I[0]*w[0]-w[0]*I[2]*w[2],gz=w[0]*(I[1]*w[1]+hy)-w[1]*I[0]*w[0];
    w[0]=clamp(w[0]+(Tb[0]-gx)*dt/I[0],-42,42);w[1]=clamp(w[1]+(Tb[1]-gy)*dt/I[1],-42,42);w[2]=clamp(w[2]+(Tb[2]-gz)*dt/I[2],-42,42);
    for(let i=0;i<3;i++){const a=F[i]/m;this.acc[i]=mix(this.acc[i],a+(i===1?9.81:0),.05);v[i]+=a*dt;p[i]+=v[i]*dt}
    const h=dt*.5,Q=this.q;const q0=Q[0]+h*(Q[3]*w[0]+Q[1]*w[2]-Q[2]*w[1]),q1=Q[1]+h*(Q[3]*w[1]+Q[2]*w[0]-Q[0]*w[2]),q2=Q[2]+h*(Q[3]*w[2]+Q[0]*w[1]-Q[1]*w[0]),q3=Q[3]-h*(Q[0]*w[0]+Q[1]*w[1]+Q[2]*w[2]),ql=Math.hypot(q0,q1,q2,q3)||1;Q[0]=q0/ql;Q[1]=q1/ql;Q[2]=q2/ql;Q[3]=q3/ql;
    this.collide(dt,gh);
    // shed wake every 9 ms
    const d=Math.exp(-dt*1.9);for(const k of this.wake){if(k.a>1.6)continue;k.a+=dt;k.p[0]+=(k.v[0]+wn[0])*dt;k.p[1]+=(k.v[1]+wn[1])*dt;k.p[2]+=(k.v[2]+wn[2])*dt;k.v[0]*=d;k.v[1]*=d;k.v[2]*=d;if(k.p[1]<gh+.05){k.p[1]=gh+.05;k.v[1]*=-.12}}
    this.gs+=dt;if(this.gs>.009){this.gs=0;let Ts=0;for(let i=0;i<4;i++)Ts+=Math.max(0,this.rot[i].T);const T=Ts/4,vi=Math.sqrt(T/(2*rho*this.AR)),vf=vi*1.55;if(vi>1.5){const k=this.wake[this.wi=(this.wi+1)%this.wake.length],dn=1.55*this.P.R;k.a=0;for(let i=0;i<3;i++){k.p[i]=p[i]-M[3+i]*dn;k.v[i]=-M[3+i]*vf}const rv=Math.hypot(k.v[0]-v[0]+wn[0],k.v[1]-v[1]+wn[1],k.v[2]-v[2]+wn[2]);k.k=clamp(rv*.009/(1.85*this.P.R*2.5),.12,1)}}
    // a disarmed quad that has settled stays put
    if(!this.armed&&this.contact&&Math.hypot(v[0],v[1],v[2])<.05&&Math.hypot(w[0],w[1],w[2])<.25)this.rest+=dt;else this.rest=0;if(this.rest>.4){for(let i=0;i<3;i++){this.p[i]=this.rp[i];this.v[i]=0;this.w[i]=0}for(let i=0;i<4;i++)this.q[i]=this.rq[i]}else{const a=this.rp||(this.rp=[0,0,0]),b=this.rq||(this.rq=[0,0,0,1]);for(let i=0;i<3;i++)a[i]=p[i];for(let i=0;i<4;i++)b[i]=this.q[i]}
    const tb=this.contact;this.fly=this.armed&&(this.fly?!(tb&&this.f.thr<.04&&Math.hypot(v[0],v[1],v[2])<.4):this.f.thr>.06||!tb);if(!tb)this.air+=dt;else if(!this.armed){const k=1-dt*2.5;for(let i=0;i<3;i++){this.w[i]*=k;this.v[i]*=k}}if(!this.w0h&&this.t>1e9)this.w0h=sum/4}
  // ---- contacts by impulses
  impulse(r,n,j){const v=this.v,w=this.w,M=qmat(this.q),m=this.m,I=this.I;const jx=n[0]*j,jy=n[1]*j,jz=n[2]*j;v[0]+=jx/m;v[1]+=jy/m;v[2]+=jz/m;const tx=r[1]*jz-r[2]*jy,ty=r[2]*jx-r[0]*jz,tz=r[0]*jy-r[1]*jx;w[0]+=(M[0]*tx+M[1]*ty+M[2]*tz)/I[0];w[1]+=(M[3]*tx+M[4]*ty+M[5]*tz)/I[1];w[2]+=(M[6]*tx+M[7]*ty+M[8]*tz)/I[2]}
  invm(r,n){const M=qmat(this.q),I=this.I,tx=r[1]*n[2]-r[2]*n[1],ty=r[2]*n[0]-r[0]*n[2],tz=r[0]*n[1]-r[1]*n[0],a=(M[0]*tx+M[1]*ty+M[2]*tz),b=(M[3]*tx+M[4]*ty+M[5]*tz),c=(M[6]*tx+M[7]*ty+M[8]*tz);return 1/this.m+a*a/I[0]+b*b/I[1]+c*c/I[2]}
  touch(r,n,pen,mt,mat,sv){const w=this.w,M=qmat(this.q),W=[M[0]*w[0]+M[3]*w[1]+M[6]*w[2],M[1]*w[0]+M[4]*w[1]+M[7]*w[2],M[2]*w[0]+M[5]*w[1]+M[8]*w[2]],v=this.v,sx=sv?sv[0]:0,sy=sv?sv[1]:0,sz=sv?sv[2]:0;
    const vx=v[0]+W[1]*r[2]-W[2]*r[1]-sx,vy=v[1]+W[2]*r[0]-W[0]*r[2]-sy,vz=v[2]+W[0]*r[1]-W[1]*r[0]-sz,vn=vx*n[0]+vy*n[1]+vz*n[2];this.contact=true;
    const bias=clamp((pen-.0015)*22,0,1.6);if(vn<bias){const e=vn<-1?.22:0,j=(-(1+e)*Math.min(vn,0)+(vn<0?bias*.5:bias-vn)*.6)/this.invm(r,n);if(vn<-1.2)this.hit(-vn,mt,mat);this.impulse(r,n,j);let tx=vx-vn*n[0],ty=vy-vn*n[1],tz=vz-vn*n[2];const vt=Math.hypot(tx,ty,tz);if(vt>1e-4){const t=[-tx/vt,-ty/vt,-tz/vt],jt=Math.min(vt/this.invm(r,t),(mat===2?.35:.62)*j);this.impulse(r,t,jt)}}
    if(pen>.004){const k=Math.min(pen-.003,.05)*.5;this.p[0]+=n[0]*k;this.p[1]+=n[1]*k;this.p[2]+=n[2]*k}}
  hit(vn,mt,mat){this.imp=Math.max(this.imp,vn);this.hitv=Math.max(this.hitv,vn);if(!this.cfg.damage)return;const h=(mat===3?1.6:mat===2?1.25:1)*Math.pow(.737/this.m,.35);
    if(mt>=0){const r=this.rot[mt];if(vn>(r.w>200?5.5:8.5)*h&&!r.arm){const x=clamp((vn-5.5*h)/9,0,1);r.ok=Math.min(r.ok,clamp(1-x*(.35+.75*this.R()),0,.94));if(r.ok<.3)r.ok=0}
      // the arm snaps when the blow carries more energy than its section can take
      if(!r.arm&&vn>Math.sqrt(2*this.b.eb/this.m)*(mat===2?1.25:1)*(.92+.2*this.R())){r.arm=1;r.ok=0;this.fail='arm'}}
    if(vn>15*h&&this.armed){this.armed=false;this.crash=1}}
  // blades that reach a wall, a pipe or the ground: every hit pushes the craft away, slows the rotor and can chip or snap the blade
  strikes(M,lo){const R=this.P.R,W=this.W,T=W.B?W.B.tri:null,np=this.near,PL=this.pl,p=this.p;for(let i=0;i<4;i++){const r=this.rot[i],spin=r.w*R;if(r.ok<=0||r.arm||spin<25)continue;const X=r.X,Y=this.py+.002,Z=r.Z,l=Math.hypot(X,Z)||1,ox=X/l,oz=Z/l,o=[M[0]*X+M[3]*Y+M[6]*Z,M[1]*X+M[4]*Y+M[7]*Z,M[2]*X+M[5]*Y+M[8]*Z],H=[p[0]+o[0],p[1]+o[1],p[2]+o[2]];
      const nr=[];if(T)for(let k=0;k<np.length;k++){const e=k*4;if(Math.abs(PL[e]*H[0]+PL[e+1]*H[1]+PL[e+2]*H[2]-PL[e+3])<R)nr.push(k)}if(!nr.length&&!lo)continue;const hg=lo?H[1]-W.h(H[0],H[2]):9;
      for(let k=0;k<4;k++){const c=TC[k],n=TS[k],dx=ox*c-oz*n,dz=ox*n+oz*c,d=[(M[0]*dx+M[6]*dz)*R,(M[1]*dx+M[7]*dz)*R,(M[2]*dx+M[8]*dz)*R];let t=1,N=null,mat=1;
        for(const q of nr){const u=segTri(H,d,T,np[q]);if(u>.05&&u<t){t=u;const e=q*4,g=PL[e]*d[0]+PL[e+1]*d[1]+PL[e+2]*d[2]>0?-1:1;N=[PL[e]*g,PL[e+1]*g,PL[e+2]*g]}}
        if(lo&&hg>0){const y=H[1]+d[1]-W.h(H[0]+d[0],H[2]+d[2]);if(y<0){const u=hg/(hg-y);if(u<t){t=u;N=[0,1,0];mat=2}}}
        if(!N)continue;
        // the kick comes out of the rotor's own spin: what the tip loses, the frame gets
        const dp=1-t,sp2=(spin/170)**2,vn=Math.max(0,-(this.v[0]*N[0]+this.v[1]*N[1]+this.v[2]*N[2])),soft=mat===2?.6:1,jt=this.b.J*r.w*.022*dp*soft/(R*Math.max(t,.3)),q=[o[0]+d[0]*t,o[1]+d[1]*t,o[2]+d[2]*t];r.w*=1-.022*dp*soft;this.impulse(q,N,jt*1.7);
        const tx=r.s*dz,tz=-r.s*dx;this.impulse(q,[-(M[0]*tx+M[6]*tz),-(M[1]*tx+M[7]*tz),-(M[2]*tx+M[8]*tz)],jt);
        this.imp=Math.max(this.imp,1.12+1.5*dp*Math.min(1.3,spin/150));if(this.cfg.damage){r.ok=Math.max(0,r.ok-dp*(.030*sp2+.10*Math.min(vn,20)**2/100)*(mat===2?.22:1)*(.5+this.R()));if(r.ok<.3)r.ok=0}}}}
  gather(dtf){const p=this.p,s=Math.hypot(this.v[0],this.v[1],this.v[2]),R=this.rad+this.P.R+.18+s*dtf*1.6;this.W.near(p[0],p[1],p[2],R,this.near);{const T=this.W.B&&this.W.B.tri,L=this.near,P=this.pl=(this.pl&&this.pl.length>=L.length*4)?this.pl:new Float64Array(L.length*4+400);for(let i=0;i<L.length;i++){const o=L[i],n=triN(T,o);P[i*4]=n[0];P[i*4+1]=n[1];P[i*4+2]=n[2];P[i*4+3]=n[0]*T[o]+n[1]*T[o+1]+n[2]*T[o+2]}}this.nt=this.W.treesNear?this.W.treesNear(p[0],p[1],p[2],R+.3):[];this.ex=this.W.dynNear?this.W.dynNear(p,R):null}
  collide(dt,gh){const p=this.p,M=mat3(this.q,this.tmp.C),W=this.W;this.contact=false;const T=W.B?W.B.tri:null,np=this.near,lo=p[1]-this.rad-.08<gh;
    // fast motion: sweep the centre against the candidate triangles
    if(T&&np.length){const s=Math.hypot(this.v[0],this.v[1],this.v[2])*dt;if(s>.012){const d=[this.v[0]*dt*1.6,this.v[1]*dt*1.6,this.v[2]*dt*1.6],a=[p[0]-d[0],p[1]-d[1],p[2]-d[2]];let bt=1,bo=-1;for(const o of np){const t=segTri(a,d,T,o);if(t<bt&&t>=0){bt=t;bo=o}}if(bo>=0){const o=bo,t=bt;{const n=triN(T,o),vn=d[0]*n[0]+d[1]*n[1]+d[2]*n[2],sg=vn>0?-1:1;p[0]=a[0]+d[0]*t+n[0]*sg*.05;p[1]=a[1]+d[1]*t+n[1]*sg*.05;p[2]=a[2]+d[2]*t+n[2]*sg*.05;this.touch([0,0,0],[n[0]*sg,n[1]*sg,n[2]*sg],0,this.R()*4|0,1)}}}}
    const PV=this.pv,on=T&&np.length>0;if(!on)this.pvok=false;if(lo||np.length||this.nt.length){for(let qi=0;qi<this.pts.length;qi++){const q=this.pts[qi],r=[M[0]*q[0]+M[3]*q[1]+M[6]*q[2],M[1]*q[0]+M[4]*q[1]+M[7]*q[2],M[2]*q[0]+M[5]*q[1]+M[8]*q[2]],R=q[3];let x=p[0]+r[0],y=p[1]+r[1],z=p[2]+r[2];
      if(lo){const h=W.h(x,z);if(y-R<h){const n=W.nrm(x,z,.6);this.touch(r,n,(h-y+R)*n[1],q[4],2)}}
      if(on){const PL=this.pl,b=qi*3;let moved=false;
        // every corner is swept from its last good place, so none can end up on the far side of a wall
        if(this.pvok){const a=[PV[b],PV[b+1],PV[b+2]];for(let it=0;it<3;it++){const d=[x-a[0],y-a[1],z-a[2]];let bt=1.0001,be=-1;for(let ti=0;ti<np.length;ti++){const e=ti*4,h=PL[e]*x+PL[e+1]*y+PL[e+2]*z-PL[e+3],h0=PL[e]*a[0]+PL[e+1]*a[1]+PL[e+2]*a[2]-PL[e+3];if(h*h0>=0)continue;const t=segTri(a,d,T,np[ti]);if(t>=0&&t<bt){bt=t;be=e}}
            if(be<0)break;const h=PL[be]*x+PL[be+1]*y+PL[be+2]*z-PL[be+3],g=h>0?-1:1,n=[PL[be]*g,PL[be+1]*g,PL[be+2]*g],k=Math.abs(h)+.0009;p[0]+=n[0]*k;p[1]+=n[1]*k;p[2]+=n[2]*k;x+=n[0]*k;y+=n[1]*k;z+=n[2]*k;moved=it===2;this.touch(r,n,0,q[4],1)}}
        if(!moved){PV[b]=x;PV[b+1]=y;PV[b+2]=z}
        for(let ti=0;ti<np.length;ti++){const e=ti*4,h=PL[e]*x+PL[e+1]*y+PL[e+2]*z-PL[e+3];if(h>R||h<-R)continue;const o=np[ti],c=closest(T,o,x,y,z),dx=x-c[0],dy=y-c[1],dz=z-c[2],d2=dx*dx+dy*dy+dz*dz;if(d2<R*R*1.0+1e-9){const d=Math.sqrt(d2);if(d>1e-5)this.touch(r,[dx/d,dy/d,dz/d],R-d,q[4],1)}}}
      for(const t of this.nt){if(y>t.y1||y<t.y-1)continue;const dx=x-t.x-t.lx*(y-t.y),dz=z-t.z-t.lz*(y-t.y),rr=t.r*(1-.72*clamp((y-t.y)/t.H,0,1))+R,d=Math.hypot(dx,dz);if(d<rr&&d>1e-5)this.touch(r,[dx/d,0,dz/d],rr-d,q[4],1)}}if(on)this.pvok=true}
    if(this.ex)for(const e of this.ex){const dx=p[0]-e.c[0],dy=p[1]-e.c[1],dz=p[2]-e.c[2],d=Math.hypot(dx,dy,dz),rr=e.r+this.rad*.70;if(d<rr&&d>1e-5){const n=[dx/d,dy/d,dz/d];if(e.wire){const k=this.v[0]*n[0]+this.v[1]*n[1]+this.v[2]*n[2];if(k<0)this.touch([0,0,0],n,rr-d,this.R()*4|0,1)}else this.touch([n[0]*-.06,n[1]*-.06,n[2]*-.06],n,rr-d,this.R()*4|0,1,e.v)}}
    if(this.armed&&!this.turtle&&(this.sk=(this.sk||0)+1)%3===0&&((T&&np.length)||p[1]-this.rad-this.P.R<gh))this.strikes(M,p[1]-this.rad-this.P.R<gh);
    const lv=W.level?W.level(p[0],p[2]):-99;if(p[1]<lv+.03&&lv>-50){this.wet=true;if(this.armed){this.armed=false;this.crash=2}for(let i=0;i<3;i++){this.v[i]*=1-dt*9;this.w[i]*=1-dt*7}this.v[1]+=dt*(9.81*.55+(lv-p[1])*14)}}
  foliage(dt,F,Tb,fb){const p=this.p;let k=0;for(const t of this.nt){const y=p[1]-t.y;if(y<t.c0||y>t.H)continue;const f=(y-t.c0)/(t.H-t.c0),rr=t.cr*(t.con?1.08-f*.95:Math.sqrt(Math.max(.06,1-(2*f-1)**2))),d=Math.hypot(p[0]-t.x,p[2]-t.z);if(d<rr)k=Math.max(k,t.den*(1-.55*d/rr))}this.leaf=mix(this.leaf||0,k,.05);if(k<=0)return;const v=this.v,s=Math.hypot(...v),D=.055*k*(s+1.2);F[0]-=v[0]*D;F[1]-=v[1]*D;F[2]-=v[2]*D;
    if(this.R()<dt*k*(5+s*2.4)){const i=this.R()*4|0,r=this.rot[i];r.hit=1;r.w*=.86;const a=(this.R()-.5)*s*.55*k,b=(this.R()-.5)*s*.55*k;this.w[0]+=a;this.w[2]+=b;this.w[1]+=(this.R()-.5)*s*.2*k;this.imp=Math.max(this.imp,1.3);if(this.cfg.damage&&s>16&&this.R()<.06*k)r.ok=Math.min(r.ok,.55+.4*this.R())}}
}
const AX=['roll','pitch','yaw'],ZR=[0,0,0,0,0],ZW=[0,0,0,0],scratch=()=>({M:new Array(9).fill(0),C:new Array(9).fill(0),n:[0,1,0],wn:[0,0,0],F:[0,0,0],Tb:[0,0,0],rb:[0,0,0],fb:[0,0,0],rt:[0,0,0],ip:[0,0,0,0],sp:[0,0,0],pd:[0,0,0],mx:[0,0,0,0]});
function mat3(q,o){const x=q[0],y=q[1],z=q[2],w=q[3];o[0]=1-2*(y*y+z*z);o[1]=2*(x*y+z*w);o[2]=2*(x*z-y*w);o[3]=2*(x*y-z*w);o[4]=1-2*(x*x+z*z);o[5]=2*(y*z+x*w);o[6]=2*(x*z+y*w);o[7]=2*(y*z-x*w);o[8]=1-2*(x*x+y*y);return o}
function triN(T,o){const ax=T[o+3]-T[o],ay=T[o+4]-T[o+1],az=T[o+5]-T[o+2],bx=T[o+6]-T[o],by=T[o+7]-T[o+1],bz=T[o+8]-T[o+2],x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,l=Math.hypot(x,y,z)||1;return[x/l,y/l,z/l]}
function segTri(a,d,T,q){const e1x=T[q+3]-T[q],e1y=T[q+4]-T[q+1],e1z=T[q+5]-T[q+2],e2x=T[q+6]-T[q],e2y=T[q+7]-T[q+1],e2z=T[q+8]-T[q+2],px=d[1]*e2z-d[2]*e2y,py=d[2]*e2x-d[0]*e2z,pz=d[0]*e2y-d[1]*e2x,det=e1x*px+e1y*py+e1z*pz;if(Math.abs(det)<1e-12)return 9;const f=1/det,sx=a[0]-T[q],sy=a[1]-T[q+1],sz=a[2]-T[q+2],u=(sx*px+sy*py+sz*pz)*f;if(u<0||u>1)return 9;const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=(d[0]*qx+d[1]*qy+d[2]*qz)*f;if(v<0||u+v>1)return 9;return(e2x*qx+e2y*qy+e2z*qz)*f}
const cp=[0,0,0];
function closest(T,o,x,y,z){const ax=T[o],ay=T[o+1],az=T[o+2],bx=T[o+3]-ax,by=T[o+4]-ay,bz=T[o+5]-az,cx=T[o+6]-ax,cy=T[o+7]-ay,cz=T[o+8]-az,px=x-ax,py=y-ay,pz=z-az,d1=bx*px+by*py+bz*pz,d2=cx*px+cy*py+cz*pz;const S=(u,v)=>{cp[0]=ax+bx*u+cx*v;cp[1]=ay+by*u+cy*v;cp[2]=az+bz*u+cz*v;return cp};if(d1<=0&&d2<=0)return S(0,0);const qx=px-bx,qy=py-by,qz=pz-bz,d3=bx*qx+by*qy+bz*qz,d4=cx*qx+cy*qy+cz*qz;if(d3>=0&&d4<=d3)return S(1,0);const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0)return S(d1/(d1-d3),0);const rx=px-cx,ry=py-cy,rz=pz-cz,d5=bx*rx+by*ry+bz*rz,d6=cx*rx+cy*ry+cz*rz;if(d6>=0&&d5<=d6)return S(0,1);const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0)return S(0,d2/(d2-d6));const va=d3*d6-d5*d4;if(va<=0&&d4-d3>=0&&d5-d6>=0){const w=(d4-d3)/((d4-d3)+(d5-d6));return S(1-w,w)}const n=1/(va+vb+vc);return S(vb*n,vc*n)}
// ---- gains: the loop shape a 5 inch quad has with Betaflight's own defaults, carried over to any thrust, inertia and rotor lag
const BPID={roll:[45,80,30,120],pitch:[47,84,34,125],yaw:[45,80,0,120]};let REF=null;
const FLAT={h:()=>0,nrm:()=>[0,1,0],level:()=>-99,near:(a,b,c,d,o)=>{o.length=0;return o},B:null};
function loopOf(q,h){const b=q.b,V=3.85*b.S,Rl=b.Ra+2*b.Rb*h.I,k2=b.Kt*b.Kt/Rl,aq=2*h.Q/h.w,dw=V/b.Kt/(1+aq/k2),dT=2*(q.m*9.81/4)/h.w*dw,mx=q.rot.reduce((a,r)=>a+Math.abs(r.X),0),mz=q.rot.reduce((a,r)=>a+Math.abs(r.Z),0);return{B:[dT*mx/b.I[2],dT*mz/b.I[0],4*b.Kt*V/Rl/b.I[1]],tau:b.J/(k2+aq),dT}}
function tune(q){const h={w:q.hw,I:q.hI,Q:0};{const r={w:q.hw,s:1,ok:1,vi:8,T:q.m*2.45,n:0};for(let i=0;i<60;i++)q.rotor(r,0,0,0,0,0,1,1.2,.012*q.P.R);h.Q=r.Q}const a=loopOf(q,h);if(!REF){REF='x';const d=new Quad(FLAT,{build:DEF});REF=d.eff}if(REF==='x')return{pid:BPID,eff:a};
  const o={},R=Math.round,cl=clamp,kt=a.tau/REF.tau,wr=cl(Math.pow(1/kt,.6),.55,1.4);['roll','pitch','yaw'].forEach((n,i)=>{const[P,I,D,F]=BPID[n],kb=i<2?REF.B[i]/a.B[i]:Math.min(1.45,REF.B[i]/a.B[i]);if(i===2){o[n]=[R(cl(P*kb,10,250)),R(cl(I*kb,10,250)),0,R(cl(F*kb,10,250))];return}
    const kp=wr*wr*kt*kb,kd0=D*.000529/1000*57.2958,kp0=P*.032029/1000*57.2958,z=(1+REF.B[i]*kd0)/(2*Math.sqrt(REF.B[i]*kp0*REF.tau)),kd=(2*z*Math.sqrt(a.B[i]*kp0*kp*a.tau)-1)/a.B[i];o[n]=[R(cl(P*kp,12,250)),R(cl(I*kp*wr,12,250)),R(cl(kd/kd0*D,0,250)),R(cl(F*kb,12,250))]});return{pid:o,eff:a}}
// ---- what a set of parts will do, solved with the same rotor and motor equations the simulation uses
export function estimate(build,temp=20){const q=new Quad(FLAT,{build,temp}),b=q.b,rho=1.2*293/(273+temp),r=q.rot[0],W=q.m*9.81,A=[b.ch],ocv=x=>{q.soc=x;return q.ocv()*b.S},I0=w=>b.i0*(.51+.49*w/b.w10),sd=.012*q.P.R,cool=(vi,air)=>b.hA*(Math.pow((vi+.35*air)/23,.6)+.06);
  const spin=(n,ax,ay,az)=>{for(let i=0;i<n;i++)q.rotor(r,ax,ay,az,0,0,1,rho,sd)};
  const pack=(w,Q,x)=>{const I=Q/b.Kt+I0(w);let V=ocv(x),Ib=0,D=0;for(let i=0;i<12;i++){D=(w*b.Kt+I*(b.Ra+b.Rb*I))/V;Ib=4*(D*I+KX*I*D*Math.max(0,1-D))+.12+b.aux/V;V=mix(V,ocv(x)-Ib*(b.ir+b.r1),.7)}return{I,V,Ib,D}};
  // hover
  const h=q.trim(W/4,rho),p=pack(h.w,h.Q,.55),lossH=p.V*(p.Ib-.12-b.aux/p.V)/4-h.Q*h.w,use=b.ch===1?.96:.95,tH=use*b.cap/p.Ib*60,thr=clamp((p.D-b.idle)/(1-b.idle),0,1.5);
  // full throttle on the bench with a fresh pack
  r.w=h.w*2;r.vi=15;const sw=V=>{I=clamp(amps(b,V-r.w*b.Kt),0,b.lim);const km=b.Kt*b.Kt/(b.Ra+2*b.Rb*I);r.w=Math.max(50,r.w+(b.Kt*(I-I0(r.w))-r.Q)/(km+3*r.Q/r.w)*.25)};let V=ocv(.97),Ib=0,I=0;for(let k=0;k<300;k++){r.n=0;q.rotor(r,0,0,0,0,0,1,rho,sd);sw(V);Ib=4*I+b.aux/V+.12;V=mix(V,ocv(.97)-Ib*(b.ir+b.r1*.35),.08)}
  const T4=4*r.T,Im=I,Imax=Ib,rpm=r.w*9.5493,Vm=V,lossF=Math.max(0,V*I-r.Q*r.w),ha=cool(r.vi,8),ts=temp+lossF*.78/ha,t150=ts>152?-b.Cm/ha*Math.log(1-(150-temp-20)/(ts-temp-20)):Infinity;
  // level flight at speed v: find tilt and rotor speed
  const level=(v,full)=>{let a=.15+v*.012,w=h.w*(1+v*.01),VV=full?Vm:p.V;if(full)w=r.w;r.w=w;r.vi=h.vi;let o;for(let k=0;k<(full?260:110);k++){const s=Math.sin(a),c=Math.cos(a),ay=-v*s,az=v*c;r.n=0;spin(4,0,ay,az);const f=q.rotor(r,0,ay,az,0,0,1,rho,sd),qd=.5*rho*v,Dy=qd*ay*b.cda[1],Dz=qd*az*b.cda[2],up=(4*r.T+Dy)*c+(4*f[2]+Dz)*s-W,fw=(4*r.T+Dy)*s-(4*f[2]+Dz)*c;
      if(full){sw(VV);Ib=4*I+b.aux/VV;VV=mix(VV,ocv(.9)-Ib*(b.ir+b.r1),.1);a=clamp(a+up/W*.06,.05,1.5);v=clamp(v+fw/q.m*.035,3,95);o=v}else{a=clamp(a-fw/W*.35,-.2,1.35);r.w=clamp(r.w*(1-clamp(up/W,-1,1)*.16),60,6500);o=Math.abs(up)+Math.abs(fw)}}return full?{v,a,Ib,V:VV}:{e:o,...pack(r.w,r.Q,.55),a}};
  const top=T4>W*1.15?level(25,true):{v:0,a:0};let rg=0,vc=0,tc=0;for(const v of[8,11,14,17,20,24,28]){const l=level(v);if(l.e>W*.05||l.D>.97)continue;const km=use*b.cap/l.Ib*v*3.6;if(km>rg){rg=km;vc=v*3.6;tc=use*b.cap/l.Ib*60}}
  return{m:q.m*1000,dry:b.dry*1000,tw:T4/W,T1:r.T,T4:T4/9.81*1000,thr:thr*100,hI:p.Ib,tH,rpmH:h.w*9.5493,rpm,vmax:top.v*3.6,tilt:top.a/DEG,Imax,Im,Vm,tmH:temp+Math.max(0,lossH)*.78/cool(h.vi,0),ts,t150,rg,vc,tc,sag:1-Vm/ocv(.97),fa:b.fa,eff:q.eff,pid:q.auto.pid,b}}
