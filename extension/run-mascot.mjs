export function mascotState(state,lastProgress,now=Date.now(),stallMs=90000){
 if(state==='working' && now-lastProgress>=stallMs)return {state:'stopped',label:'Stopped',stalled:true};
 return {state,label:{working:'Working...',stopped:'Stopped',completed:'Completed',ready:'Ready'}[state]||'Stopped',stalled:false};
}
export function createRunMascot(root,{stallMs=90000}={}){
 let state='ready',lastProgress=Date.now(),frames=[],frame=0,lastFrame=0;
 const label=root.querySelector('[data-mascot-label]'),note=root.querySelector('[data-mascot-note]');
 const paint=()=>{const current=mascotState(state,lastProgress,Date.now(),stallMs);root.dataset.state=current.state;root.dataset.stalled=String(current.stalled);label.textContent=current.label;note.textContent=current.stalled?'No progress update for 90 seconds. The current request may still finish; no automatic retry was sent.':'';};
 const set=next=>{state=next;lastProgress=Date.now();paint();};
 fetch(new URL('./assets/carlton.svg',import.meta.url)).then(response=>{if(!response.ok)throw Error('Asset unavailable');return response.text();}).then(text=>{
   const doc=new DOMParser().parseFromString(text,'image/svg+xml');
   const svg=document.importNode(doc.documentElement,true);root.querySelector('[data-mascot-dancer]').append(svg);frames=[...svg.querySelectorAll('.carlton-frame')];
   // Fill only the transparent mouth slit; the collar is separate below it.
   const mouths=[[220,70],[220,80],[190,70],[150,90],[190,70],[210,60],[200,70],[190,80],[230,90],[270,110],[260,90]];
   for(const [index,group] of frames.entries()){const [x,y]=mouths[index];const mouth=document.createElementNS('http://www.w3.org/2000/svg','rect');mouth.setAttribute('class','carlton-mouth-fill');for(const [key,value] of Object.entries({x,y,width:20,height:10,fill:'#9a4d39'}))mouth.setAttribute(key,String(value));group.append(mouth);}
 }).catch(()=>{note.textContent='Animation unavailable. Run status remains above.';});
 const dance=setInterval(()=>{const current=mascotState(state,lastProgress);const interval=current.state==='ready'?354:118;
  if(current.state!=='stopped' && Date.now()-lastFrame>=interval && frames.length && !matchMedia('(prefers-reduced-motion: reduce)').matches){frames[frame].style.display='none';frame=(frame+1)%frames.length;frames[frame].style.display='';lastFrame=Date.now();}},59);
 const watch=setInterval(paint,1000);
 window.addEventListener('pagehide',()=>{clearInterval(dance);clearInterval(watch);},{once:true});
 paint();
 return {set,heartbeat(){if(state==='working'){lastProgress=Date.now();paint();}}};
}
