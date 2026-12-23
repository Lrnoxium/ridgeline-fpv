// Garage: pick parts, see at once what the drone weighs, lifts, draws and how long it flies
import {FRAMES,MOTORS,PROPS,STACKS,PACKS,VTX,EXTRAS,GROUPS,PRESETS,DEF,clash,fit,clean} from './parts.js';
import {estimate} from './physics.js';
import {COLORS,FCOL} from './craft.js';
import {clamp,mix,DEG} from './util.js';
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export const num=(v,d=0)=>Number(v).toFixed(d).replace('.',',');
const TB={frame:FRAMES,motor:MOTORS,prop:PROPS,stack:STACKS,pack:PACKS,vtx:VTX};
const NAME={motor:'motor',prop:'pervane',stack:'stack',pack:'pil',vtx:'kamera'};
export const same=(a,b)=>['frame','motor','prop','stack','pack','vtx'].every(k=>a[k]===b[k])&&[...a.ex].sort().join()===[...b.ex].sort().join();
export const title=b=>{const p=PRESETS.find(p=>same(p.b,b));return p?p.n:`${FRAMES[b.frame].n}, ${MOTORS[b.motor].kv}KV`};
const w=(p)=>(p.e?'≈':'')+num(p.g,p.g<20&&p.g%1?1:0)+' g';
const chem=['LiPo','Li-Ion','LiHV'],volt=[3.7,3.6,3.8];
const LINE={
  frame:p=>`${p.wb} mm, ${p.geo==='DC'?'deadcat':'X'}, ${num(p.t,1).replace(',0','')} mm kol, ${num(p.pn,p.pn%1?1:0)} inçe kadar`,
  motor:p=>`${p.st.replace('.',',')} stator, ${num(p.R)} mΩ, en çok ${num(p.pk||p.ip)} A, ${p.S[0]}-${p.S[1]}S`,
  prop:p=>`${p.B} kanat, ${num(p.D,1)} inç${p.sh==='T'?', T montaj':''}, ${p.bt?'üreticinin itki tablosuna oturtuldu':'benzer pervanelerden hesaplandı'}`,
  stack:p=>`${p.I} A sürekli, ${p.Ib} A anlık, ${p.S[0]}-${p.S[1]}S, ${p.mnt===30?'30,5':p.mnt===25?'25,5':p.mnt}×${p.mnt===30?'30,5':p.mnt===25?'25,5':p.mnt}`,
  pack:p=>`${chem[p.ch]}, ${num(p.S*volt[p.ch],1)} V, ${num(p.S*volt[p.ch]*p.cap,1)} Wh`,
  vtx:p=>`${p.vid==='analog'?'Analog görüntü':'Dijital görüntü'}, ${p.lat} ms gecikme, ${num(p.W,p.W%1?1:0)} W`};
// plain-language problems and side effects of a build
export function advice(b,e,tab){const o=[],F=FRAMES[b.frame],M=MOTORS[b.motor],K=STACKS[b.stack],B=PACKS[b.pack],V=VTX[b.vtx],add=(l,t)=>o.push([l,t]);
  if(e.tw<1.25)add(2,'İtki bu ağırlığı kaldırmaya yetmiyor, bu haliyle uçmaz.');else if(e.tw<2.6)add(1,'İtki/ağırlık düşük: yavaş tırmanır, dalıştan geç çıkar.');
  if(e.Im>K.Ib)add(2,`Tam gazda motor başına ${num(e.Im)} A çekiyor, ESC anlık ${K.Ib} A kaldırır. Birkaç saniye tam gaz ESC’yi yakar.`);else if(e.Im>K.I)add(1,`Tam gazda motor başına ${num(e.Im)} A: ESC’nin sürekli sınırı ${K.I} A. Uzun tam gaz ısıtır.`);
  if(B.S>M.S[1])add(2,`${M.kv}KV, ${B.S}S için yüksek. Tam gazda motorlar ${num(Math.min(e.t150,99))} saniyede 150 °C olur.`);else if(e.t150<5)add(1,`Tam gazda motorlar ${num(e.t150,1)} saniyede 150 °C’ye çıkar, uzun tutma.`);
  if(B.S<M.S[0])add(1,`${M.kv}KV, ${B.S}S için düşük: tepki yumuşak, hız az.`);
  if(B.im&&e.Imax>B.im*1.8)add(1,`Li-Ion pil sürekli ${B.im} A verir. Tam gazda voltaj %${num(e.sag*100)} düşer.`);else if(e.sag>.2)add(1,`Pil bu akıma küçük: tam gazda voltaj %${num(e.sag*100)} düşer.`);
  if(e.thr>42)add(1,'Hover gazı yüksek, manevra payı az kalıyor.');
  if(F.cl>6)add(0,`Uzun kollar ${num(e.fa)} Hz’de titrer. PID buna göre yumuşatıldı, tepki 5 inçten ağırdır.`);
  if(F.geo==='X'&&F.cl===5&&(tab==='frame'||tab==='vtx'))add(0,'X geometri: ön pervaneler kadrajın köşesinde görünür.');
  if(e.m<250)add(0,'250 gramın altında.');
  return o.sort((a,b)=>b[0]-a[0]).slice(0,3)}
const FOCUS={sets:{y:.62,p:.30,d:1},frame:{y:.55,p:.62,d:1.02},motor:{y:.95,p:.24,d:.62,t:1},prop:{y:.62,p:.80,d:.98},stack:{y:1.38,p:.16,d:.72,lift:1},pack:{y:2.3,p:.36,d:.78,h:.022},vtx:{y:.38,p:.10,d:.60,t:2},ex:{y:.75,p:.42,d:.80,h:.02},color:{y:.70,p:.40,d:1},calc:{y:.62,p:.30,d:1.05}};
export class Garage{
  constructor(o){this.o=o;this.tab='sets';this.open=false;this.yaw=.62;this.pit=.30;this.dist=1;this.usr=0;this.dy=0;this.dp=0;this.zoom=1;this.lift=0;this.pop={};this.tx=[0,0,0];this.prev=null;this.bind()}
  get b(){return this.o.get()}
  show(on){this.open=on;$('garage').hidden=!on;if(on){this.usr=0;this.dy=this.dp=0;this.zoom=1;this.est=null;this.draw()}}
  calc(){const b=this.b,k=JSON.stringify(b)+this.o.temp();if(this.ek!==k){this.ek=k;this.est=estimate(b,this.o.temp())}return this.est}
  set(k,id){const old=this.b,e0=this.calc(),r=fit(old,k,id);this.apply(r.b,[k,...r.ch],e0);if(r.ch.length)this.o.say(`Uyum için değişti: ${r.ch.map(c=>NAME[c]).join(', ').replace(/, ([^,]*)$/,' ve $1')}.`)}
  apply(b,ch,e0){this.prev=e0||this.calc();this.o.put(b);const t=performance.now();for(const c of ch)this.pop[c]=t;this.draw(true)}
  bind(){const g=$('garage'),v=$('gview');g.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;const d=t.dataset;
      if(d.gt){this.tab=d.gt;this.usr=0;this.draw();$('glist').scrollTop=0}
      else if(d.id){this.set(d.k,d.id)}
      else if(d.ps){const p=PRESETS.find(p=>p.id===d.ps);this.apply({...clean(p.b),ac:undefined,pc:undefined},['frame','motor','prop','stack','pack','vtx'])}
      else if(d.sv!==undefined){const s=this.o.saved()[+d.sv];if(s)this.apply({...clean(s.b),ac:s.b.ac,pc:s.b.pc},['frame','motor','prop','stack','pack','vtx'])}
      else if(d.rm!==undefined){const L=[...this.o.saved()];L.splice(+d.rm,1);this.o.save(L);this.draw(true)}
      else if(d.ex){const b=this.b,on=b.ex.includes(d.ex),e0=this.calc();let ex=on?b.ex.filter(x=>x!==d.ex):[...b.ex.filter(x=>!(EXTRAS[d.ex].act&&EXTRAS[x].act)),d.ex];this.apply({...b,ex},['ex'],e0)}
      else if(d.col){const[k,c]=d.col.split(':');this.apply({...this.b,[k]:c||undefined},[])}
      else if(t.id==='gsave')this.keep();else if(t.id==='gback')this.o.back();else if(t.id==='gfly')this.o.fly()});
    // drag to turn, two fingers or the wheel to zoom
    const P=new Map();let pd=0;v.addEventListener('pointerdown',e=>{P.set(e.pointerId,[e.clientX,e.clientY]);try{v.setPointerCapture(e.pointerId)}catch(x){}});v.addEventListener('pointermove',e=>{const a=P.get(e.pointerId);if(!a)return;const dx=e.clientX-a[0],dy=e.clientY-a[1];a[0]=e.clientX;a[1]=e.clientY;this.usr=performance.now()+6000;if(P.size===1){this.dy-=dx*.0085;this.dp=clamp(this.dp+dy*.006,-1.1,1.2)}else{const[p,q]=[...P.values()],d=Math.hypot(p[0]-q[0],p[1]-q[1]);if(pd)this.zoom=clamp(this.zoom*pd/d,.5,1.7);pd=d}});const up=e=>{P.delete(e.pointerId);if(P.size<2)pd=0};v.addEventListener('pointerup',up);v.addEventListener('pointercancel',up);v.addEventListener('wheel',e=>{this.zoom=clamp(this.zoom*(1+Math.sign(e.deltaY)*.08),.5,1.7);this.usr=performance.now()+6000;e.preventDefault()},{passive:false})}
  keep(){const i=$('gname'),n=(i.value||'').trim().slice(0,28)||title(this.b),L=[{n,b:this.b},...this.o.saved().filter(s=>s.n!==n)].slice(0,14);this.o.save(L);this.o.say('Kaydedildi: '+n);i.blur();this.draw(true)}
  // where the camera should look from: [yaw, pitch, distance factor, target in frame coordinates, battery lift]
  view(dt,calm,q){const f=FOCUS[this.tab]||FOCUS.sets,k=1-Math.exp(-dt*4.5),live=performance.now()>this.usr;if(live&&!calm)this.sp=(this.sp||0)+dt*.16;const sw=Math.sin((this.sp||0)*1.1)*.34;this.yaw=mix(this.yaw,f.y+sw,k);this.pit=mix(this.pit,f.p,k);this.dist=mix(this.dist,f.d,k);this.lift=mix(this.lift,f.lift?1:0,k);if(live){this.dy*=1-Math.min(1,dt*.25);this.dp*=1-Math.min(1,dt*.25)}
    const s=q.b,t=f.t===1?[s.mot[1][0]*.80,s.pyr*.5,(s.mot[1][1]+s.cg[2])*.80]:f.t===2?[0,s.F.cy*.001,s.F.cz*.0007]:[0,(f.h||.006)+s.F.ty*.0003,0];for(let i=0;i<3;i++)this.tx[i]=mix(this.tx[i],t[i],k);return{yaw:this.yaw+this.dy,pit:clamp(this.pit+this.dp,.02,1.45),d:this.dist*this.zoom,t:this.tx,lift:this.lift}}
  // parts that were just changed drop into place
  drop(k){const t=this.pop[k];if(!t)return 0;const x=(performance.now()-t)/420;if(x>=1){delete this.pop[k];return 0}const e=1-x;return .045*e*e*e}
  draw(keep){const b=this.b,e=this.calc(),top=$('glist').scrollTop;$('gtitle').textContent=title(b);
    const T=[['sets','Setler'],...GROUPS.map(g=>[g[0],g[0]==='vtx'?'Kamera':g[1]]),['ex','Ekstra'],['color','Renk'],['calc','Hesap']];$('gtabs').innerHTML=T.map(([k,n])=>`<button type="button" role="tab" aria-selected="${k===this.tab}" data-gt="${k}">${n}</button>`).join('');const a=$('gtabs').querySelector('[aria-selected=true]'),tb=$('gtabs');if(a)tb.scrollLeft=a.offsetLeft-(tb.clientWidth-a.offsetWidth)/2;
    this.stats(e);const A=advice(b,e,this.tab);$('gwarn').innerHTML=A.map(([l,t])=>`<p class="l${l}">${esc(t)}</p>`).join('');$('gwarn').hidden=!A.length;
    const row=(at,on,n,s,r,off)=>`<button type="button" class="gr" ${at} aria-pressed="${on}" ${off?'disabled':''}><span><b>${esc(n)}</b><small>${esc(off||s)}</small></span><em>${r||''}</em></button>`;let h='';
    if(this.tab==='sets'){const L=this.o.saved();h=PRESETS.map(p=>row(`data-ps="${p.id}"`,same(p.b,b),p.n,p.k)).join('');
      h+=`<h3>Kaydettiklerin</h3>`+(L.length?L.map((s,i)=>`<div class="gs">${row(`data-sv="${i}"`,same(clean(s.b),b),s.n,`${FRAMES[clean(s.b).frame].n}, ${MOTORS[clean(s.b).motor].n}`)}<button type="button" class="gx" data-rm="${i}" aria-label="${esc(s.n)} kaydını sil"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7"/></svg></button></div>`).join(''):'<p class="n">Parçaları seç, dronuna bir ad ver ve kaydet.</p>')+`<div class="gk"><input id="gname" type="text" maxlength="28" placeholder="${esc(title(b))}" aria-label="Dronun adı" autocomplete="off"><button type="button" class="b2" id="gsave">Kaydet</button></div>`}
    else if(TB[this.tab]){const k=this.tab,t=TB[k],L=Object.entries(t).map(([id,p])=>[id,p,id===b[k]?'':k==='frame'?'':clash(b,k,id)]);L.sort((x,y)=>(x[2]?1:0)-(y[2]?1:0));let cl=null;for(const[id,p,no]of L){if(k==='frame'&&p.cl!==cl){cl=p.cl;h+=`<h3>${num(cl,cl%1?1:0)} inç</h3>`}h+=row(`data-k="${k}" data-id="${id}"`,id===b[k],p.n+(k!=='prop'&&p.b&&p.b!=='genel'?` · ${p.b}`:''),LINE[k](p),w(p),no)}}
    else if(this.tab==='ex'){h=Object.entries(EXTRAS).map(([id,p])=>row(`data-ex="${id}"`,b.ex.includes(id),p.n,p.k||'Öne takılır, ağırlık merkezi öne kayar.',w(p))).join('')}
    else if(this.tab==='color'){const S=(k,cur,t)=>`<h3>${t}</h3><div class="sw">${COLORS.map(([id,n,c])=>`<button type="button" data-col="${k}:${id}" aria-pressed="${cur===id}" aria-label="${n}" style="--c:rgb(${c.map(v=>Math.round(255*Math.pow(Math.min(1,v*1.15),.4545))).join()})"></button>`).join('')}</div>`;h=S('ac',b.ac||FCOL[b.frame],'Frame ve parçalar')+S('pc',b.pc,'Pervaneler')+`<button type="button" class="b2" data-col="pc:">Pervanenin kendi rengi</button>`}
    else h=this.table(e,b);
    $('glist').innerHTML=h;if(keep)$('glist').scrollTop=top}
  stats(e){const p=this.prev,S=[['Kalkış',num(e.m),'g',e.m,p&&p.m,0,-1],['İtki/ağırlık',num(e.tw,1),'',e.tw,p&&p.tw,1,1],['Hover gazı','%'+num(e.thr),'',e.thr,p&&p.thr,0,-1],['Hover süresi',num(e.tH,e.tH<10?1:0),'dk',e.tH,p&&p.tH,1,1],['En hızlı',num(e.vmax),'km/h',e.vmax,p&&p.vmax,0,1],['Tam gaz',num(e.Imax),'A',e.Imax,p&&p.Imax,0,0]];
    $('gstat').innerHTML=S.map(([n,v,u,x,y,d,g])=>{const D=y===undefined||y===null?0:x-y,sh=Math.abs(D)>=(d?.05:.5);return`<div><small>${n}</small><b>${v}<i>${u}</i></b><u class="${!sh||!g?'':D*g>0?'up':'dn'}">${sh?(D>0?'+':'−')+num(Math.abs(D),d):''}</u></div>`}).join('')}
  table(e,b){const R=[['Boş ağırlık',num(e.dry)+' g'],['Tam gaz itki',num(e.T4)+' g'],['Motor başına tam gaz',`${num(e.T4/4)} g, ${num(e.Im)} A, ${num(e.rpm/1000,1)} bin devir`],['Hover',`${num(e.hI,1)} A, ${num(e.rpmH/1000,1)} bin devir`],['Hover’da motor sıcaklığı',num(e.tmH)+' °C'],['Tam gazda 150 °C’ye',e.t150<90?num(e.t150)+' sn':'ulaşmıyor'],['Tam gazda voltaj düşüşü','%'+num(e.sag*100)],['En uzak menzil',e.rg?`${num(e.rg,1)} km, ${num(e.vc)} km/h ile`:'yok'],['Kol titreşimi',num(e.fa)+' Hz'],['Roll PID',e.pid.roll.join(' / ')],['Pitch PID',e.pid.pitch.join(' / ')],['Yaw PID',e.pid.yaw.join(' / ')]];
    return`<table class="gt">${R.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table><p class="n">Uçuştaki aynı rotor, motor ve pil denklemleriyle, durgun havada ve dolu pille hesaplanır. ≈ işaretli ağırlıklar tahmindir. Modeller temsilidir.</p>`}
}
