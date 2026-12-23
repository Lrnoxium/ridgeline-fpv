// Bridge to the Android app. In a browser there is no VadiNative object and everything here does nothing.
const N=globalThis.VadiNative||null;
export const app=!!N;
export const info=(()=>{try{return N?JSON.parse(N.info()):{}}catch(e){return{}}})();
let last=null,seen=-1e9;
// Every axis and button of an RC radio in channel order. The browser's own gamepad list keeps only four axes of one,
// so yaw or the switches can go missing there. Known game controllers stay with the browser, which knows their layout.
export function radio(){if(!N)return null;const t=performance.now();if(t-seen<(last?3:500))return last;seen=t;let s='';try{s=N.pads()}catch(e){}
  if(!s)return last=null;const[id,known,a,b]=s.split('\n');if(known==='1')return last=null;
  return last={id,index:0,connected:true,mapping:'',axes:a?a.split(',').map(Number):[],buttons:[...(b||'')].map(c=>({pressed:c==='1',value:+c}))}}
export const fast=on=>{try{N&&N.fast(!!on)}catch(e){}};
