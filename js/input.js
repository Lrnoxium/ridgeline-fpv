// Touch sticks, USB/Bluetooth radio or gamepad, keyboard -> roll, pitch, yaw, throttle
import {clamp,mix} from './util.js';
import {radio} from './native.js';
const KEY='vadi.pad.';
export class Input{
  constructor(stage,L,R,cfg){this.cfg=cfg;this.stage=stage;this.el=[L,R];this.s=[{x:0,y:0,id:null},{x:0,y:0,id:null}];this.thr=0;this.keys={};this.pads={};this.src='touch';this.active=false;this.btn={};this.prev=[];this.k={r:0,p:0,y:0,t:0};this.rot=false;
    const dn=e=>{if(!this.active||e.target.closest('button,.sheet'))return;const p=this.pt(e),i=p[0]<this.w/2?0:1,s=this.s[i];if(p[1]<this.h*.16)return;if(s.id!==null)return;s.id=e.pointerId;this.src='touch';const R=this.rad(),th=this.isThr(i);s.ox=p[0];s.oy=p[1]+(th?this.pos(this.thr)*R:0);if(!this.cfg.float){const c=this.home(i);s.ox=c[0];s.oy=c[1]}else{s.ox=clamp(s.ox,R*.75,this.w-R*.75)}this.move(s,p,i,R);e.preventDefault();try{stage.setPointerCapture(e.pointerId)}catch(_){}};
    const mv=e=>{for(let i=0;i<2;i++){const s=this.s[i];if(s.id===e.pointerId){this.move(s,this.pt(e),i,this.rad());e.preventDefault()}}};const up=e=>{for(let i=0;i<2;i++){const s=this.s[i];if(s.id===e.pointerId){s.id=null;s.x=0;if(!this.isThr(i))s.y=0;else if(this.cfg.mode==='easy'){s.y=0;this.thr=.5}this.draw()}}};
    stage.addEventListener('pointerdown',dn);stage.addEventListener('pointermove',mv);stage.addEventListener('pointerup',up);stage.addEventListener('pointercancel',up);stage.addEventListener('touchstart',e=>{if(this.active&&!e.target.closest('button,.sheet'))e.preventDefault()},{passive:false});
    addEventListener('keydown',e=>{if(e.target.matches&&e.target.matches('input,select,textarea'))return;this.keys[e.code]=1;if(this.active&&/Arrow|Space|Key[WASD]/.test(e.code)){this.src='keys';e.preventDefault()}});addEventListener('keyup',e=>{this.keys[e.code]=0});addEventListener('blur',()=>{this.keys={}});addEventListener('gamepadconnected',e=>{this.on&&this.on('pad',e.gamepad.id)});addEventListener('gamepaddisconnected',()=>{this.on&&this.on('padoff')})}
  resize(w,h,rot){this.w=w;this.h=h;this.rot=rot;this.draw()}
  pt(e){return this.rot?[e.clientY,this.h-e.clientX]:[e.clientX,e.clientY]}
  rad(){return clamp(this.cfg.stick*(Math.min(this.w,900)/900*.35+.65),40,130)}
  home(i){const R=this.rad(),m=Math.max(R+26,this.w*.135);return[i?this.w-m:m,this.h-R-Math.max(22,this.h*.09)]}
  isThr(i){const m=this.cfg.sticks;return m===2||m===4?i===0:i===1}
  pos(t){return this.cfg.mode==='easy'?t*2-1:t*2-1}
  move(s,p,i,R){let x=(p[0]-s.ox)/R,y=(s.oy-p[1])/R;const th=this.isThr(i);if(this.cfg.float){if(Math.abs(x)>1){s.ox=p[0]-Math.sign(x)*R;x=Math.sign(x)}if(Math.abs(y)>1){s.oy=p[1]+Math.sign(y)*R;y=Math.sign(y)}}s.x=clamp(x,-1,1);s.y=clamp(y,-1,1);if(th)this.thr=(s.y+1)/2;this.draw()}
  draw(){const R=this.rad();this.el.forEach((e,i)=>{const s=this.s[i],c=s.id!==null?[s.ox,s.oy]:this.home(i),y=this.isThr(i)?this.pos(this.thr):s.y;e.style.width=e.style.height=R*2+'px';e.style.transform=`translate(${c[0]-R}px,${c[1]-R}px)`;e.classList.toggle('on',s.id!==null);e.firstElementChild.style.transform=`translate(${R+s.x*R}px,${R-y*R}px)`})}
  reset(){this.thr=this.cfg.mode==='easy'?.5:0;for(const s of this.s){s.x=0;s.y=0;s.id=null}this.k={r:0,p:0,y:0,t:0};this.draw()}
  // the app reports radios itself, so plugging one in is noticed here instead of through a browser event
  watch(){const n=radio(),on=!!n;if(on!==!!this.had){this.had=on;this.on&&this.on(on?'pad':'padoff',on?n.id:'')}}
  pad(){const n=radio();if(n)return n;let g=null;try{const L=navigator.getGamepads?navigator.getGamepads():[];for(const p of L)if(p&&p.connected!==false&&p.axes.length>=2){g=p;if(!/standard/.test(p.mapping))break}}catch(e){this.noPad=true}return g}
  map(g){if(this.pads[g.id])return this.pads[g.id];let m=null;try{m=JSON.parse(localStorage.getItem(KEY+g.id))}catch(e){}if(!m)m=g.mapping==='standard'?{std:1,t:[1,-1],y:[0,1],p:[3,-1],r:[2,1]}:{t:[2,1],y:[3,1],p:[1,1],r:[0,1]};this.pads[g.id]=m;return m}
  saveMap(g,m){this.pads[g.id]=m;try{localStorage.setItem(KEY+g.id,JSON.stringify(m))}catch(e){}}
  axis(g,a){if(!a)return 0;let v=g.axes[a[0]]||0;const lo=a[2]===undefined?-1:a[2],hi=a[3]===undefined?1:a[3],c=a[4]===undefined?(lo+hi)/2:a[4];v=v>=c?(v-c)/Math.max(hi-c,.05):(v-c)/Math.max(c-lo,.05);return clamp(v*a[1],-1,1)}
  read(dt){const c=this.cfg,o={roll:0,pitch:0,yaw:0,thr:0,hz:26};const g=this.pad();if(g){const m=this.map(g);const t=this.axis(g,m.t),y=this.axis(g,m.y),p=this.axis(g,m.p),r=this.axis(g,m.r);if(Math.abs(y)>.15||Math.abs(p)>.15||Math.abs(r)>.15||Math.abs(t-(this.pt0||t))>.2)this.src='pad';this.pt0=t;if(this.src==='pad'){const dz=v=>m.std?(Math.abs(v)<.06?0:(v-Math.sign(v)*.06)/.94):Math.abs(v)<.008?0:v;o.roll=dz(r);o.pitch=dz(p);o.yaw=dz(y);if(m.std){o.thr=c.mode==='easy'?(dz(t)+1)/2:Math.pow(Math.max(0,dz(t)),1.35)}else o.thr=(t+1)/2;o.hz=m.std?42:68;if(m.std&&c.sticks===1)[o.pitch,o.thr]=[dz(t),c.mode==='easy'?(dz(p)+1)/2:Math.pow(Math.max(0,dz(p)),1.35)]}
      g.buttons.forEach((b,i)=>{const v=b.pressed||b.value>.5;if(v&&!this.prev[i]&&this.on)this.on('btn',i,m.std);this.prev[i]=v});if(m.arm!==undefined){const v=m.arm[0]==='b'?(g.buttons[m.arm[1]]||{}).pressed?1:-1:(g.axes[m.arm[1]]||0)*m.arm[2];const s=v>.3;if(s!==this.sw){if(this.sw!==undefined&&this.on)this.on('arm',s);this.sw=s}}}
    else if(this.src==='pad')this.src='touch';
    if(this.src==='keys'){const K=this.keys,k=this.k,ap=(v,t,s)=>v+clamp(t-v,-s*dt,s*dt);k.r=ap(k.r,(K.ArrowRight?1:0)-(K.ArrowLeft?1:0),K.ArrowRight||K.ArrowLeft?3.2:6);k.p=ap(k.p,(K.ArrowUp?1:0)-(K.ArrowDown?1:0),K.ArrowUp||K.ArrowDown?3.2:6);k.y=ap(k.y,(K.KeyD?1:0)-(K.KeyA?1:0),K.KeyD||K.KeyA?3.2:6);if(c.mode==='easy')this.thr=ap(this.thr,.5+(K.KeyW?.5:0)-(K.KeyS?.5:0),2.4);else this.thr=clamp(this.thr+((K.KeyW?1:0)-(K.KeyS?1.5:0))*dt*.75,0,1);o.roll=k.r*.8;o.pitch=k.p*.8;o.yaw=k.y*.75;o.thr=c.mode==='easy'?this.thr:Math.pow(this.thr,1.5);o.hz=20;this.draw()}
    if(this.src==='touch'){const L=this.s[0],R=this.s[1],m=c.sticks,e=v=>Math.sign(v)*mix(Math.abs(v),v*v,.25);if(m===2){o.yaw=L.x;o.pitch=R.y;o.roll=R.x}else if(m===1){o.pitch=L.y;o.yaw=L.x;o.roll=R.x}else if(m===3){o.pitch=L.y;o.roll=L.x;o.yaw=R.x}else{o.roll=L.x;o.pitch=R.y;o.yaw=R.x}o.roll=e(o.roll);o.pitch=e(o.pitch);o.yaw=e(o.yaw)*(c.mode==='easy'?.55:c.mode==='angle'?.65:1);o.thr=c.mode==='easy'?this.thr:Math.pow(this.thr,1.85)}
    return o}
}
