// Flight-controller style overlay, drawn on its own small canvas about 15 times a second
import {clamp,DEG} from './util.js';
import {CELL} from './physics.js';
export class OSD{
  constructor(cv){this.cv=cv;this.x=cv.getContext('2d');this.t=0}
  size(w,h,d){this.w=w;this.h=h;this.d=Math.min(d,2);this.cv.width=Math.round(w*this.d);this.cv.height=Math.round(h*this.d);this.cv.style.width=w+'px';this.cv.style.height=h+'px'}
  tx(s,x,y,a='left',sz=1,c='#fff'){const g=this.x;g.font=`600 ${Math.round(this.f*sz)}px "Saira Semi Condensed","Barlow Condensed","Roboto Condensed",Arial,sans-serif`;g.textAlign=a;g.textBaseline='middle';g.lineJoin='round';g.lineWidth=this.f*sz*.22;g.strokeStyle='rgba(0,0,0,.82)';g.strokeText(s,x,y);g.fillStyle=c;g.fillText(s,x,y)}
  ln(P,w=2){const g=this.x;for(const[c,k]of[['rgba(0,0,0,.75)',w+2.4],['#fff',w]]){g.strokeStyle=c;g.lineWidth=k;g.lineCap='round';g.beginPath();for(const s of P){g.moveTo(s[0],s[1]);for(let i=2;i<s.length;i+=2)g.lineTo(s[i],s[i+1])}g.stroke()}}
  clear(){this.x.setTransform(1,0,0,1,0,0);this.x.clearRect(0,0,this.cv.width,this.cv.height)}
  draw(q,s){const g=this.x,W=this.w,H=this.h;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,this.cv.width,this.cv.height);if(!s.show)return;g.setTransform(this.d,0,0,this.d,0,0);const f=this.f=clamp(H*.050,13,26),cx=W/2,cy=H/2,mx=Math.max(W*.045,14)+s.safe,top=f*1.05+8,bl=(s.time%1)<.62;
    const C=CELL[q.b.ch],cell=q.vb/q.b.S,lo=C.lo,cr=C.cr,L=x=>x.toFixed(1);
    // top row
    let x=mx+s.padL;{const w=f*1.55,h=f*.74,l=clamp((cell-cr)/(C.full-cr),0,1);g.fillStyle='rgba(0,0,0,.6)';g.fillRect(x-1.5,top-h/2-1.5,w+3,h+3);g.strokeStyle='#fff';g.lineWidth=1.6;g.strokeRect(x,top-h/2,w,h);g.fillStyle='#fff';g.fillRect(x+w+1.5,top-h*.2,2.4,h*.4);g.fillStyle=cell<cr?'#ff3b26':cell<lo?'#ffc21a':'#fff';g.fillRect(x+2.4,top-h/2+2.4,(w-4.8)*l,h-4.8);if(cell>=lo||bl)this.tx(cell.toFixed(2)+'V',x+w+f*.45,top,'left',1);this.tx(L(q.vb)+'V',x,top+f*1.12,'left',.82)}
    const m=Math.floor(s.fly/60),z=Math.floor(s.fly%60);this.tx((m<10?'0':'')+m+':'+(z<10?'0':'')+z,cx,top,'center',1.05);this.tx(s.mode,cx,top+f*1.12,'center',.78);
    x=W-mx-s.padR;this.tx('LQ '+Math.round(s.lq*100),x,top,'right',1,s.lq<.5&&bl?'#ff3b26':'#fff');this.tx(s.link,x,top+f*1.12,'right',.82);
    // middle: speed, altitude, crosshair
    const sx=W*.5-Math.min(W*.24,H*.62),ex=W-sx;if(s.gps){this.tx(Math.round(s.speed)+'',sx,cy,'right',1.3);this.tx('km/h',sx+f*.25,cy+f*.08,'left',.68)}this.tx((Math.abs(s.alt)<.05?'0.0':s.alt.toFixed(s.alt<100?1:0))+' m',ex+f*.4,cy,'left',1.15);const vs=s.vs;if(Math.abs(vs)>.4){const k=vs>0?1:-1,X=ex+f*.02;this.ln([[X-f*.2,cy+k*f*.12,X,cy-k*f*.12,X+f*.2,cy+k*f*.12]],1.7)}
    if(s.cross)this.ln([[cx-f*.62,cy,cx-f*.2,cy],[cx+f*.2,cy,cx+f*.62,cy],[cx,cy-f*.34,cx,cy-f*.12]],1.8);
    if(s.horizon){const r=s.roll,p=s.pitch;const a=-r,px=Math.tan(clamp(p,-80,80)*DEG)/(s.ty||.77)*H/2,c=Math.cos(a),n=Math.sin(a),u=Math.min(W*.13,H*.34);if(Math.abs(p)<62){const X=cx+n*px*-1,Y=cy+c*px;const seg=[];for(let i=-4;i<4;i++){if(i===-1||i===0)continue;const t0=i/4*u,t1=(i+.62)/4*u;seg.push([X+c*t0,Y+n*t0,X+c*t1,Y+n*t1])}this.ln(seg,1.7)}}
    // home arrow
    if(s.gps&&s.home>12){const a=s.homeA,R=f*.52,X=cx,Y=top+f*2.55;const pt=(d,b)=>[X+Math.sin(a+b)*d,Y-Math.cos(a+b)*d];const A=pt(R,0),B=pt(R*.95,2.5),C=pt(R*.45,Math.PI),D=pt(R*.95,-2.5);g.beginPath();g.moveTo(...A);g.lineTo(...B);g.lineTo(...C);g.lineTo(...D);g.closePath();g.lineWidth=3.4;g.strokeStyle='rgba(0,0,0,.8)';g.stroke();g.fillStyle='#fff';g.fill();this.tx(s.home<1000?Math.round(s.home)+' m':(s.home/1000).toFixed(2)+' km',X+f*.8,Y,'left',.82)}
    // bottom centre: amps, used capacity, throttle
    const by=H-f*.95-6-s.padB;this.tx(q.ib<100?L(Math.max(0,q.ib))+'A':Math.round(q.ib)+'A',cx-f*3.5,by,'center',.95);this.tx(Math.round(q.mah)+' mAh',cx,by,'center',.95);this.tx(Math.round(s.thr*100)+'%',cx+f*3.5,by,'center',.95);
    // temperatures appear once something is getting warm
    if(s.tm>70||s.te>75){const X=mx+s.padL,Y=top+f*2.5;this.tx('MOT '+Math.round(s.tm)+'°',X,Y,'left',.82,s.tm>130?'#ff3b26':s.tm>105?'#ffc21a':'#fff');this.tx('ESC '+Math.round(s.te)+'°',X,Y+f*1.0,'left',.82,s.te>120?'#ff3b26':s.te>95?'#ffc21a':'#fff')}
    if(s.race){this.tx(s.race[0],cx,H*.27,'center',1.15);if(s.race[1])this.tx(s.race[1],cx,H*.27+f*1.1,'center',.8)}
    let w=null;if(s.warn)w=s.warn;else if(!q.armed)w=null;else if(s.tm>138||s.te>132)w='TOO HOT';else if(cell<cr)w='LAND NOW';else if(cell<lo)w='LOW BATTERY';else if(s.lq<.35)w='LINK LOW';if(w&&(bl||s.warnSolid))this.tx(w,cx,H*.685,'center',1.2);if(!q.armed&&!s.warn)this.tx('DISARMED',cx,H*.685,'center',1.05)}
}
