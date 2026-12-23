// Part catalogue and the maths that turns a chosen set of parts into one machine: mass, balance, inertia, drag, motor and rotor data.
// Lengths in the tables are mm, weights g. `e:1` marks a weight that is an estimate rather than a maker's or reviewer's figure.
import {clamp} from './util.js';
// geometry: front motors at (+-xf,-zh), rear at (+-xr,+zh). t,w: arm section. pm: largest prop radius. L,W,H: body box. cy,cz: camera pivot. ty: top of the top plate
export const FRAMES={
  evoque:{n:'Evoque F5 V3',b:'iFlight',cl:5,geo:'X',wb:225,xf:79.6,xr:79.6,zh:79.6,t:5.6,w:15,pn:5.1,pm:66.8,g:240,e:1,mnt:[30],mm:16,cam:['L','M'],L:172,W:45,H:30,ty:32.7,cy:17,cz:-74.5,oz:0,cda:[.0048,.0117,.0045],msc:36},
  mario5d:{n:'Mario 5 DC',b:'SpeedyBee',cl:5,geo:'DC',wb:227,xf:96,xr:80,zh:71.7,t:6,w:15.5,pn:5.1,pm:66.8,g:170,mnt:[30,20],mm:16,cam:['L','M'],L:176,W:42,H:30,ty:33.5,cy:18,cz:-84,oz:-9,cda:[.0041,.0111,.0042],msc:38},
  mario5x:{n:'Mario 5 XH',b:'SpeedyBee',cl:5,geo:'X',wb:226,xf:84,xr:84,zh:75.6,t:6,w:15.5,pn:5.1,pm:66.8,g:167,mnt:[30,20],mm:16,cam:['L','M'],L:168,W:42,H:30,ty:33.5,cy:18,cz:-74,oz:0,cda:[.0041,.0110,.0042],msc:38},
  source5:{n:'Source One V5',b:'TBS',cl:5,geo:'X',wb:226,xf:80.6,xr:80.6,zh:79.2,t:6,w:15.5,pn:5.2,pm:67.5,g:123.5,mnt:[30,20],mm:16,cam:['L','M'],L:170,W:44,H:30,ty:35,cy:19,cz:-73,oz:0,cda:[.0040,.0108,.0041],msc:44},
  wind5:{n:'Wind5 Lite',b:'HGLRC',cl:5,geo:'X',wb:208,xf:73.5,xr:73.5,zh:73.5,t:5,w:12.5,pn:5.1,pm:66.8,g:80,mnt:[30,20],mm:16,cam:['S','M'],L:122,W:36,H:25,ty:29,cy:14,cz:-52,oz:0,cda:[.0029,.0081,.0027],msc:30},
  vx35:{n:'Volador VX3.5',b:'FlyFishRC',cl:3.5,geo:'X',wb:160,xf:62,xr:62,zh:51.5,t:3.5,w:10.5,pn:3.5,pm:45.6,g:70.5,mnt:[20,25],mm:9,cam:['L','M','S'],L:122,W:36,H:22,ty:25.5,cy:13.5,cz:-51,oz:0,cda:[.0021,.0049,.0021],msc:13},
  aos35:{n:'AOS 3.5 V5',b:'iFlight',cl:3.5,geo:'DC',wb:162,xf:66,xr:58,zh:52,t:4,w:10.5,pn:3.5,pm:45.6,g:68,mnt:[20,25],mm:9,cam:['L','M','S'],L:130,W:35,H:22,ty:25.5,cy:13.5,cz:-58,oz:-6,cda:[.0021,.0050,.0021],msc:14},
  source7:{n:'Source One V5 7"',b:'TBS',cl:7,geo:'DC',wb:320,xf:136,xr:112,zh:101.1,t:6,w:17,pn:7,pm:91,g:143.5,mnt:[30,20],mm:19,cam:['L','M'],L:196,W:46,H:30,ty:35,cy:19,cz:-96,oz:-10,cda:[.0053,.0149,.0052],msc:54},
  chimera7:{n:'Chimera7 Pro V2',b:'iFlight',cl:7,geo:'DC',wb:327,xf:139,xr:114,zh:103.6,t:6,w:18,pn:7.5,pm:96.5,g:355,mnt:[30],mm:19,cam:['L','M'],L:236,W:52,H:34,ty:40,cy:20,cz:-116,oz:-12,cda:[.0065,.0170,.0062],msc:58}
};
// Re: effective resistance at the rated current ip (winding, wiring, ESC, commutation), fitted to the makers' full-throttle rpm, amps and volts; R: winding, i0: idle amps at 10 V
export const MOTORS={
  f1404_3800:{n:'F1404 3800KV',b:'T-Motor',st:'1404',d:14,h:4,kv:3800,g:9.34,R:195,Re:.42,i0:.5,ip:19,mm:9,sh:'T',S:[3,4],v:'m14'},
  f1404_4600:{n:'F1404 4600KV',b:'T-Motor',st:'1404',d:14,h:4,kv:4600,g:9.34,R:138,Re:.46,i0:.6,ip:20,mm:9,sh:'T',S:[3,4],v:'m14'},
  f1404_2900:{n:'F1404 2900KV',b:'T-Motor',st:'1404',d:14,h:4,kv:2900,g:9.34,R:310,Re:1.05,i0:.4,ip:10.45,mm:9,sh:'T',S:[4,6],v:'m14'},
  xing2_1750:{n:'XING2 2207 1750KV',b:'iFlight',st:'2207',d:22,h:7,kv:1750,g:30.5,R:74.2,Re:.200,i0:.95,ip:36.3,mm:16,sh:'M5',S:[5,6],v:'m22'},
  xing2_1855:{n:'XING2 2207 1855KV',b:'iFlight',st:'2207',d:22,h:7,kv:1855,g:31.6,R:50,Re:.200,i0:1.05,ip:38,pk:35.1,mm:16,sh:'M5',S:[5,6],v:'m22'},
  xing2_2755:{n:'XING2 2207 2755KV',b:'iFlight',st:'2207',d:22,h:7,kv:2755,g:31.6,R:41.5,Re:.130,i0:1.7,ip:44,pk:40.4,mm:16,sh:'M5',S:[3,4],v:'m22'},
  f60_1750:{n:'F60 Pro V 1750KV',b:'T-Motor',st:'2207.5',d:22,h:7.5,kv:1750,g:34.3,R:82,Re:.1815,i0:1.0,ip:40.5,mm:16,sh:'M5',S:[5,6],v:'m22',ac:1},
  f60_1950:{n:'F60 Pro V 1950KV',b:'T-Motor',st:'2207.5',d:22,h:7.5,kv:1950,g:33.9,R:66,Re:.1744,i0:1.1,ip:49.3,mm:16,sh:'M5',S:[5,6],v:'m22',ac:1},
  f60_2020:{n:'F60 Pro V 2020KV',b:'T-Motor',st:'2207.5',d:22,h:7.5,kv:2020,g:33.8,R:61.5,Re:.170,i0:1.25,ip:52.7,mm:16,sh:'M5',S:[5,6],v:'m22',ac:1},
  f60_2550:{n:'F60 Pro V 2550KV',b:'T-Motor',st:'2207.5',d:22,h:7.5,kv:2550,g:33.3,R:38.6,Re:.103,i0:1.6,ip:50.7,mm:16,sh:'M5',S:[3,4],v:'m22',ac:1},
  f90_1300:{n:'F90 2806.5 1300KV',b:'T-Motor',st:'2806.5',d:28,h:6.5,kv:1300,g:46.6,R:76,Re:.201,i0:.95,ip:45,mm:19,sh:'M5',S:[5,6],v:'m28',ac:1},
  x28_1300:{n:'XING 2806.5 1300KV',b:'iFlight',st:'2806.5',d:28,h:6.5,kv:1300,g:54.3,R:72.3,Re:.176,i0:1.2,ip:48.3,mm:19,sh:'M5',S:[4,6],v:'m28'},
  f70_1300:{n:'F70 2807 1300KV',b:'T-Hobby',st:'2807',d:28,h:7,kv:1300,g:58,R:58,Re:.190,i0:1.5,ip:53,mm:19,sh:'M5',S:[6,8],v:'m28',ac:1},
  x28_1800:{n:'XING 2806.5 1800KV',b:'iFlight',st:'2806.5',d:28,h:6.5,kv:1800,g:53.3,R:45.5,Re:.125,i0:1.7,ip:72.3,mm:19,sh:'M5',S:[4,5],v:'m28'}
};
// D, p: diameter and pitch in inches. cs, a0, cd0: blade width, zero-lift angle and profile drag fitted to the maker's bench table (bt: 1) or taken from the family
export const PROPS={
  gf3028:{n:'Gemfan 3028 üç kanat',D:3,p:2.916,B:3,cs:1.5628,a0:0.0481,cd0:0.0481,g:1.4,e:1,sh:'T',bt:1,c:[.55,.13,.42]},
  hq3520:{n:'HQ 3,5×2 üç kanat',D:3.5,p:2.124,B:3,cs:1.8507,a0:0.0767,cd0:0.0486,g:1.5,e:1,sh:'T',bt:1,c:[.42,.44,.46]},
  hq3525:{n:'HQ 3,5×2,5 üç kanat',D:3.5,p:2.5,B:3,cs:1.8,a0:0.0767,cd0:0.049,g:1.55,sh:'T',c:[.30,.32,.34]},
  evo51:{n:'5,1×4,35 üç kanat (Evoque)',D:5.102,p:4.35,B:3,cs:1.1,a0:0.07,cd0:0.07,g:4.2,e:1,sh:'M5',c:[.10,.42,.50]},
  gf51466:{n:'Gemfan 51466',D:5.19,p:4.4446,B:3,cs:0.9366,a0:0.0656,cd0:0.0768,g:4.2,sh:'M5',bt:1,c:[.95,.33,.10]},
  t5147:{n:'T-Motor T5147',D:5.118,p:4.804,B:3,cs:1.0869,a0:0.0672,cd0:0.0815,g:4.6,e:1,sh:'M5',bt:1,c:[.42,.09,.09]},
  s5:{n:'HQ Ethix S5 5×4',D:5,p:4,B:3,cs:1,a0:0.067,cd0:0.077,g:3.7,sh:'M5',c:[.62,.64,.66]},
  bi51:{n:'5,1×4 iki kanat (genel)',D:5.1,p:4,B:2,cs:1.1,a0:0.067,cd0:0.077,g:3.1,e:1,sh:'M5',c:[.12,.13,.14]},
  gf7035:{n:'Gemfan 7035',D:7,p:3.492,B:3,cs:1.1667,a0:0.0609,cd0:0.0553,g:7.4,e:1,sh:'M5',bt:1,c:[.10,.11,.12]},
  hq7040:{n:'HQ 7×4 üç kanat',D:7,p:4.0225,B:3,cs:1.2765,a0:0.0719,cd0:0.0701,g:7.9,sh:'M5',bt:1,c:[.55,.57,.60]},
  c75:{n:'T-Hobby C7,5×4,6',D:7.5,p:4.627,B:3,cs:1.3909,a0:0.0454,cd0:0.0571,g:9.4,e:1,sh:'M5',bt:1,c:[.08,.09,.10]}
};
export const STACKS={
  blitz:{n:'BLITZ F7 + E55S',b:'iFlight',mnt:30,S:[2,6],I:55,Ib:65,g:22.5,fc:'F7',gn:.30,gf:270,v:0},
  sbv4:{n:'F405 V4 + BLS 55A',b:'SpeedyBee',mnt:30,S:[3,6],I:55,Ib:70,g:34,fc:'F405',gn:.42,gf:240,v:1,hs:1},
  f55:{n:'F7 + F55A Pro II 8S',b:'T-Hobby',mnt:30,S:[3,8],I:55,Ib:75,g:27,e:1,fc:'F7',gn:.30,gf:270,v:2},
  blitzm:{n:'BLITZ Mini F7 + E55S',b:'iFlight',mnt:20,S:[2,6],I:55,Ib:65,g:16.3,fc:'F7',gn:.34,gf:270,v:0},
  sbmini:{n:'F405 Mini + BLS 35A',b:'SpeedyBee',mnt:20,S:[3,6],I:35,Ib:45,g:23,e:1,fc:'F405',gn:.45,gf:240,v:1},
  aio40:{n:'F405 AIO 40A',b:'genel',mnt:25,S:[2,6],I:40,Ib:45,g:9,e:1,fc:'F405',gn:.55,gf:230,v:3}
};
// ch: 0 LiPo, 1 Li-Ion, 2 LiHV. s: width, height, length. r: pack resistance and slow part in milliohm where the C rating rule does not fit
export const PACKS={
  l4_750:{n:'4S 750 mAh 95C',S:4,cap:.75,C:95,ch:0,g:79.5,s:[29.5,25.5,58]},
  l4_850:{n:'4S 850 mAh 100C',S:4,cap:.852,C:100,ch:0,g:95.4,s:[30.3,29,58]},
  l4_1500:{n:'4S 1500 mAh 100C',S:4,cap:1.5,C:100,ch:0,g:175,e:1,s:[37,34,76]},
  l6_1050:{n:'6S 1050 mAh 120C',S:6,cap:1.078,C:120,ch:0,g:199,s:[36,40,77]},
  l6_1100:{n:'6S 1100 mAh 100C',S:6,cap:1.1,C:100,ch:0,g:192,s:[35,39,77]},
  h6_1300:{n:'6S 1300 mAh LiHV 160C',S:6,cap:1.227,C:160,ch:2,g:198,s:[34,39,82]},
  l6_1300:{n:'6S 1300 mAh 100C',S:6,cap:1.3,C:100,ch:0,g:225,s:[37,39,78]},
  l6_1480:{n:'6S 1480 mAh 150C',S:6,cap:1.48,C:120,ch:0,g:244,s:[39,41,78]},
  l6_1530:{n:'6S 1530 mAh 160C',S:6,cap:1.457,C:140,ch:0,g:251,s:[44,39,82]},
  i6_3000:{n:'6S 3000 mAh Li-Ion (18650)',S:6,cap:3.0,C:7,ch:1,g:300,e:1,s:[56,37,72],r:[98,36],im:25,cl:[3,2,18.5]},
  i6_5000:{n:'6S 5000 mAh Li-Ion (21700)',S:6,cap:4.9,C:9,ch:1,g:445,e:1,s:[65,43,74],r:[72,24],im:45,cl:[3,2,21.5]},
  l6_3300:{n:'6S 3300 mAh 60C',S:6,cap:3.3,C:60,ch:0,g:505,e:1,s:[45,50,134]},
  i6_10000:{n:'6S 10000 mAh Li-Ion 2P',S:6,cap:9.8,C:9,ch:1,g:885,e:1,s:[86,65,74],r:[37,12],im:90,cl:[4,3,21.5]}
};
export const VTX={
  o4pro:{n:'DJI O4 Pro',g:36.2,gc:16.4,sz:'L',lat:15,W:10,vid:'digital',ant:2,dB:3},
  o4:{n:'DJI O4 (küçük)',g:9.2,gc:3.1,sz:'S',lat:20,W:5.5,vid:'digital',ant:1,dB:0},
  o3:{n:'DJI O3',g:39,e:1,gc:19,sz:'L',lat:30,W:9,vid:'digital',ant:2,dB:1},
  wsnail:{n:'Walksnail Avatar HD Pro',g:33,e:1,gc:9.5,sz:'M',lat:22,W:8,vid:'digital',ant:2,dB:-1},
  hdz:{n:'HDZero Freestyle V2',g:35,e:1,gc:9,sz:'M',lat:5,W:11,vid:'digital',ant:1,dB:-3},
  ana:{n:'Analog, 1,6 W',g:20,e:1,gc:6,sz:'M',lat:9,W:8,vid:'analog',ant:1,dB:-2}
};
export const EXTRAS={
  gps:{n:'GPS',g:10,e:1,p:[0,42,74],s:[18,6,18],k:'OSD hızı ve eve dönüş okunu gösterir. Çıkarırsan ikisi de kaybolur.'},
  go3:{n:'Insta360 GO 3S',g:47,e:1,act:1,p:[0,14,-46],s:[26,24,54]},
  action:{n:'DJI Osmo Action 5 Pro',g:160,e:1,act:1,p:[0,26,-44],s:[70,44,33]},
  gopro:{n:'GoPro HERO13',g:172,e:1,act:1,p:[0,26,-44],s:[72,51,34]}
};
export const GROUPS=[['frame','Frame',FRAMES],['motor','Motor',MOTORS],['prop','Pervane',PROPS],['stack','Stack',STACKS],['pack','Pil',PACKS],['vtx','Kamera ve VTX',VTX]];
export const DEF={frame:'evoque',motor:'xing2_1750',prop:'evo51',stack:'blitz',pack:'l6_1480',vtx:'o4pro',ex:['gps']};
export const PRESETS=[
  {id:'evoque',n:'Evoque F5 V3',k:'Fabrika hali: 5 inç, 6S, O4 Pro.',b:DEF},
  {id:'fs',n:'Freestyle + GoPro',k:'Kalın kollu 5 inç X, üstünde aksiyon kamerası.',b:{frame:'source5',motor:'f60_1950',prop:'gf51466',stack:'sbv4',pack:'l6_1300',vtx:'o4pro',ex:['gopro']}},
  {id:'cine',n:'DC sinematik',k:'Pervaneler kadraja girmez, yumuşak uçar.',b:{frame:'mario5d',motor:'xing2_1750',prop:'s5',stack:'sbv4',pack:'l6_1480',vtx:'o4pro',ex:['gps']}},
  {id:'lr5',n:'5 inç uzun menzil',k:'300 g Li-Ion pille uzun süzülüş, zayıf ani gaz.',b:{frame:'mario5d',motor:'xing2_1750',prop:'bi51',stack:'blitz',pack:'i6_3000',vtx:'o4pro',ex:['gps']}},
  {id:'race',n:'Yarış',k:'En hafif 5 inç: 80 g frame, 1950 KV.',b:{frame:'wind5',motor:'f60_1950',prop:'gf51466',stack:'blitzm',pack:'l6_1050',vtx:'ana',ex:[]}},
  {id:'s250',n:'250 g altı 3,5 inç',k:'Küçük ve sessiz, rüzgârdan çok etkilenir.',b:{frame:'vx35',motor:'f1404_3800',prop:'hq3520',stack:'aio40',pack:'l4_750',vtx:'o4',ex:[]}},
  {id:'lr7',n:'7 inç uzun menzil',k:'Büyük pervane, 5000 mAh pil, en uzun süre.',b:{frame:'source7',motor:'f90_1300',prop:'gf7035',stack:'sbv4',pack:'i6_5000',vtx:'o4pro',ex:['gps']}},
  {id:'c7',n:'7,5 inç yük taşıyıcı',k:'Ağır kamera ve 3300 mAh LiPo.',b:{frame:'chimera7',motor:'f70_1300',prop:'c75',stack:'f55',pack:'l6_3300',vtx:'o4pro',ex:['gps','gopro']}}
];
// what a frame gets when the parts on it no longer fit, best choice first
const KIT={3.5:{motor:['f1404_3800'],prop:['hq3520'],stack:['aio40','blitzm'],pack:['l4_850'],vtx:['o4','ana']},5:{motor:['xing2_1750'],prop:['evo51'],stack:['blitz','blitzm'],pack:['l6_1480'],vtx:['o4pro','o4','ana']},7:{motor:['x28_1300'],prop:['hq7040'],stack:['blitz','sbv4'],pack:['i6_5000'],vtx:['o4pro']}};
const T={frame:FRAMES,motor:MOTORS,prop:PROPS,stack:STACKS,pack:PACKS,vtx:VTX};
export const clean=b=>{const o={};for(const k in T)o[k]=b&&T[k][b[k]]?b[k]:DEF[k];o.ex=[...new Set((b&&b.ex||[]).filter(x=>EXTRAS[x]))];if(b&&b.ac)o.ac=b.ac;if(b&&b.pc)o.pc=b.pc;const a=o.ex.filter(x=>EXTRAS[x].act);if(a.length>1)o.ex=o.ex.filter(x=>!EXTRAS[x].act||x===a[a.length-1]);return o};
const HO={30:'30,5',25:'25,5',20:'20'};
// parts that cannot be bolted or wired together: reason, or '' when they go
export function clash(b,k,id){const q={...b,[k]:id},F=FRAMES[q.frame],M=MOTORS[q.motor],P=PROPS[q.prop],S=STACKS[q.stack],B=PACKS[q.pack],V=VTX[q.vtx];
  if((k==='prop'||k==='frame')&&P.D*12.7>F.pm+.01)return`Bu frame en çok ${String(F.pn).replace('.',',')} inç pervane alır.`;
  if((k==='motor'||k==='frame')&&M.mm!==F.mm)return`Motor vida aralığı uymuyor (${M.mm} mm, frame ${F.mm} mm).`;
  if((k==='prop'||k==='motor')&&P.sh!==M.sh)return M.sh==='T'?'Bu motorun mili ince, T montaj pervane ister.':'Bu motorun mili 5 mm, pervanenin göbeği dar.';
  if((k==='stack'||k==='frame')&&!F.mnt.includes(S.mnt))return`Stack delikleri uymuyor (${HO[S.mnt]} mm, frame ${F.mnt.map(m=>HO[m]).join(' ya da ')} mm).`;
  if((k==='vtx'||k==='frame')&&!F.cam.includes(V.sz))return'Kamera bu frame’in ön yuvasına sığmıyor.';
  if((k==='pack'||k==='stack')&&(B.S>S.S[1]||B.S<S.S[0]))return B.S>S.S[1]?`ESC en çok ${S.S[1]}S kaldırır, ${B.S}S yakar.`:`ESC en az ${S.S[0]}S ister.`;
  if((k==='pack'||k==='frame')&&B.g>(F.cl<4?200:F.cl<6?520:1200))return'Bu pil frame için çok ağır ve büyük.';
  return''}
export const fits=(b,k,id)=>!clash(b,k,id);
// change one part and swap whatever no longer goes with it; returns the new set and the names of the groups that changed
export function fit(b,k,id){const n=clean({...b,[k]:id}),ch=[];const F=FRAMES[n.frame],kit=KIT[F.cl],lock=k;
  // another size of frame needs its own motors, and those need their own propellers
  if(k==='frame'&&MOTORS[n.motor].mm!==F.mm){n.motor=kit.motor[0];n.prop=kit.prop[0];ch.push('motor','prop');const r=MOTORS[n.motor].S,c=PACKS[n.pack].S;if(c<r[0]||c>r[1]){n.pack=kit.pack[0];ch.push('pack')}}
  for(const g of['motor','prop','stack','pack','vtx']){if(g===lock)continue;if(fits(n,g,n[g]))continue;const c=[...(kit[g]||[]),...Object.keys(T[g])].find(x=>fits(n,g,x));if(c&&c!==n[g]){n[g]=c;ch.push(g)}}
  if(!fits(n,'pack',n.pack)){const c=[...kit.pack,...Object.keys(PACKS)].find(x=>fits(n,'pack',x));if(c){n.pack=c;ch.push('pack')}}
  return{b:n,ch}}
export const RHO0=1.225;
// everything the flight model needs, SI units, positions relative to the centre of gravity unless noted
export function resolve(b0){const b=clean(b0),F=FRAMES[b.frame],M=MOTORS[b.motor],P=PROPS[b.prop],K=STACKS[b.stack],B=PACKS[b.pack],V=VTX[b.vtx],X=b.ex.map(x=>EXTRAS[x]);
  const mm=1e-3,g=1e-3,L=[],put=(m,x,y,z,sx=0,sy=0,sz=0)=>L.push([m*g,x*mm,y*mm,z*mm,sx*mm,sy*mm,sz*mm]);
  const mot=[[F.xr,F.zh],[F.xf,-F.zh],[-F.xr,F.zh],[-F.xf,-F.zh]],hm={m14:12.4,m22:19.6,m28:21.8}[M.v],py=F.t/2+hm+({m14:1.6,m22:4.1,m28:4.4}[M.v]);
  const la=[Math.hypot(F.xf,F.zh)-18,Math.hypot(F.xr,F.zh)-18],ma=la.map(l=>1.6e-3*F.w*F.t*l); // arm grams
  for(const[x,z]of mot){const f=z<0,k=f?0:1;put(M.g*.80+1.1,x,F.t/2+hm*.46,z,M.d*1.0,hm*.7,M.d*1.0);put(M.g*.20,x*.5,3.5,z*.5);put(P.g,x,py,z);const c=.55;put(ma[k],x*c,0,z*c,Math.abs(x)*.8,F.t,Math.abs(z)*.8)}
  const rest=Math.max(F.g-2*ma[0]-2*ma[1],F.g*.35);put(rest,0,F.H*.47,F.oz,F.W*.9,F.H,F.L);
  put(K.g+(K.mnt>28?5:3),0,15,F.oz*.4,K.mnt+5,14,K.mnt+5);put(V.gc,0,F.cy,F.cz,20,20,20);put(V.g-V.gc,0,21,F.L*.18+F.oz,30,12,30);
  const rr=F.L/2+F.oz;put(F.msc*.5,0,20,rr*.62,24,14,30);put(F.msc*.5,0,13,0,40,10,60);
  for(const e of X)put(e.g,e.p[0],e.act?F.ty+e.p[1]:F.ty-6,e.act?F.cz+30:rr-8,...e.s);
  let m=0,sy=0,sz=0;for(const q of L){m+=q[0];sy+=q[0]*q[2];sz+=q[0]*q[3]}
  // the battery is slid along the top plate until the craft balances on the motors, as far as the plate allows
  const mb=B.g*g,by=F.ty+1.6+B.s[1]/2,sl=Math.max(8,(F.L-B.s[2])*.5+(F.cl>6?26:14)),act=X.some(e=>e.act&&e.s[1]>40),bz=clamp(-sz/mb/mm,-sl,sl),bzr=act?Math.max(bz,F.cz+30+B.s[2]/2+20):bz;
  L.push([mb,0,by*mm,bzr*mm,B.s[0]*mm,B.s[1]*mm,B.s[2]*mm]);m+=mb;sy+=mb*by*mm;sz+=mb*bzr*mm;const cy=sy/m,cz=sz/m;
  const I=[0,0,0];for(const[q,x,y,z,a,h,l]of L){const Y=y-cy,Z=z-cz;I[0]+=q*(Y*Y+Z*Z+(h*h+l*l)/12);I[1]+=q*(x*x+Z*Z+(a*a+l*l)/12);I[2]+=q*(x*x+Y*Y+(a*a+h*h)/12)}for(let i=0;i<3;i++)I[i]*=1.06;
  // drag areas: side, top, front
  const cda=[...F.cda],bA=[B.s[1]*B.s[2],B.s[0]*B.s[2],B.s[0]*B.s[1]].map(v=>v*1e-6);cda[0]+=bA[0]*.95;cda[1]+=bA[1]*.86;cda[2]+=bA[2]*.82;for(const e of X)if(e.act){cda[0]+=e.s[1]*e.s[2]*1e-6*1.0;cda[1]+=e.s[0]*e.s[2]*1e-6*.5;cda[2]+=e.s[0]*e.s[1]*1e-6*1.1}
  const R=P.D*.0127,Kt=60/(2*Math.PI*M.kv),J=.47*M.g*.80*g*Math.pow((M.d/2+1.6)*mm,2)*1.08+.26*P.g*g*R*R;
  const rc=4.1/B.cap*Math.pow(120/B.C,.6)*B.S,pk=B.r?[B.r[0]*mm,B.r[1]*mm]:[rc*.636*mm,rc*.364*mm];
  // first bending mode of an arm with the motor on its end; quasi-isotropic plate, softer root than a perfect clamp
  const ia=F.w*mm*Math.pow(F.t*mm,3)/12,lf=(la[0]+la[1])/2*mm*.94,fa=Math.sqrt(3*48e9*ia/(lf**3*((M.g*.8+P.g+1.1)*g+.24*(ma[0]+ma[1])/2*g)))/(2*Math.PI);
  const eb=106*(F.t*F.w*(la[0]+la[1])/2)/(5.6*15*94.6); // joules an arm takes before it snaps
  const s={b,F,M,P:{...P,R,pitch:P.p*.0254},K,B,V,X,m,cg:[0,cy,cz],I,mot:mot.map(q=>[q[0]*mm,q[1]*mm-cz]),py:py*mm-cy,pyr:py*mm,cda,Kt,J,Re:M.Re,Ra:.35*M.Re,Rb:.65*M.Re/M.ip,i0:M.i0,w10:M.kv*10*2*Math.PI/60,S:B.S,ch:B.ch,cap:B.cap,mb,ir:pk[0],r1:pk[1],t1:B.ch===1?22:11,by:by*mm,bz:bzr*mm,aux:V.W+2.8+(b.ex.includes('gps')?.4:0),
    Cm:M.g*.8*.42,hA:1.0*Math.pow(M.g/30.5,2/3),Ce:(K.g*.62)*.85+4,he:.22+(K.hs?.14:0)+.0012*K.g,fa,eb,gps:b.ex.includes('gps'),act:X.find(e=>e.act)||null,dry:m-mb,lim:K.Ib*1.6,Ib:K.Ib,Ic:K.I};
  s.idle=clamp(250*(.0648/R)*Kt/(3.9*B.S),.03,.12);
  // hull: the points that touch the ground, walls and branches [x,y,z,radius,motor or -1 body, -2 antenna]
  const a=F.t/2*mm,top=(F.ty+1.6+B.s[1])*mm,pt=s.pts=[],q=(x,y,z,r,k)=>pt.push([x,y-cy,z-cz,r,k]);const so=(M.d/2)*mm;
  mot.forEach(([x,z],i)=>{const X=x*mm,Z=z*mm,l=Math.hypot(X,Z);q(X,-a-.0045,Z,.010*Math.min(1,M.d/22),i);q(X+X/l*so*1.35,0,Z+Z/l*so*1.35,.008*Math.min(1,M.d/22),i);q(X,py*mm+.0035,Z,.006,i)});
  const fz=(F.cz-13)*mm;q(0,F.cy*mm,fz,.012*Math.min(1,F.cl/5+.15),-1);const bw=B.s[0]/2*mm*.9,bl=B.s[2]/2*mm*.94;for(const sx of[-1,1])for(const sz of[-1,1])q(sx*bw,top-.003,bzr*mm+sz*bl,.004,-1);q(0,F.H*.6*mm,rr*mm+.002,.012,-1);q(0,-a-.001,-F.L*.3*mm+F.oz*mm,.004,-1);q(0,-a-.001,F.L*.3*mm+F.oz*mm,.004,-1);
  const an=F.cl<4?.030:.046;for(const sx of V.ant>1?[-1,1]:[0])q(sx*.022,F.ty*mm+an*.65,rr*mm+an*.6,.006,-2);if(s.act)for(const sx of[-1,1])q(sx*s.act.s[0]/2*mm*.9,(F.ty+s.act.p[1]+s.act.s[1]/2)*mm,(F.cz+30)*mm,.004,-1);
  s.bot=a+.0145*Math.min(1,M.d/22);s.cam=[0,(F.cy+4)*mm-cy,(F.cz-19.5)*mm-cz];return s}
