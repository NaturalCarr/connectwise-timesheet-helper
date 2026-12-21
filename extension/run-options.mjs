export function retryLimit(value){const n=Number(value);if(!Number.isInteger(n)||n<1||n>5)throw new Error('Choose 1 to 5 retries.');return n;}
export function canRetryRun(result){
 if(result?.ok||result?.userStopped)return false;
 const stopped=result?.results?.[result.activeIndex]??result?.results?.at(-1),error=String(result?.error||stopped?.error||'');
 if(!stopped || stopped.entries?.some(e=>e.status==='save_attempted'))return false;
 if(['createTicket','saveTimeEntry','setTicketStatus','ensureTicketCompany','ensureTicketSite','ensureTicketQuality'].includes(stopped.step))return false;
 if(/ambiguous|multiple|review|reconcil|changed|not found|no tab|sign.?in|log.?in|permission|credential|unverified save|may have taken effect|background connection was interrupted/i.test(error))return false;
 return /timeout|timed out|temporar|loading|not ready|frame.*(?:removed|detached)|connection.*(?:lost|reset)/i.test(error);
}
export async function executeWithRetries(attempt,{enabled=false,limit=1,beforeRetry=async()=>{},onRetry=async()=>{},shouldStop=()=>false,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 const maximum=enabled?retryLimit(limit):0;
 for(let retry=0;;retry++){
  const result=await attempt(retry);
  if(shouldStop())return result;
  if(result.ok || retry>=maximum || !canRetryRun(result))return result;
  await beforeRetry();await onRetry(retry+1,maximum);await wait(Math.min(1000*(retry+1),5000));
  if(shouldStop())return {...result,userStopped:true};
 }
}

// Locally synthesized notifications; no downloaded recordings.
export function createRunSounds(Audio=globalThis.AudioContext||globalThis.webkitAudioContext){
 let context;
 return {async arm(){let timer;try{
   if(globalThis.navigator?.userActivation && !globalThis.navigator.userActivation.isActive)return false;
   if(Audio){context ||= new Audio();await Promise.race([context.resume(),new Promise(resolve=>{timer=setTimeout(resolve,250);})]);return context.state==='running';}
  }catch{}finally{clearTimeout(timer);}return false;},
 async play(outcome,enabled=true){if(!enabled||!context||context.state!=='running'||!['completed','failed'].includes(outcome))return false;
  // A short swung brass-style pop riff inspired by It's Not Unusual.
  const notes=outcome==='completed'?[[67,0,.18],[69,.23,.12],[72,.39,.23],[72,.77,.12],[71,.94,.12],[69,1.11,.19],[67,1.40,.35]]:[[57,0,.4],[53,.16,.4],[48,.32,.5]];
  try{notes.forEach(([midi,offset,duration])=>{const oscillator=context.createOscillator(),gain=context.createGain(),start=context.currentTime+offset,frequency=440*2**((midi-69)/12);
   oscillator.type=outcome==='completed'?'triangle':'sine';oscillator.frequency.setValueAtTime(frequency,start);gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(0.12,start+0.025);gain.gain.exponentialRampToValueAtTime(0.001,start+duration);oscillator.connect(gain);gain.connect(context.destination);oscillator.start(start);oscillator.stop(start+duration+.05);});return true;}catch{return false;}
 }};
}

export async function mountRunOptions(anchor,storage){
 const saved=(await storage.get('runOptions')).runOptions||{};
 const box=document.createElement('div');box.className='run-tab-picker';box.id='run-options';
 const label=document.createElement('label'),retry=document.createElement('input');retry.type='checkbox';retry.id='auto-retry';retry.checked=saved.autoRetry===true;label.append(retry,' Auto-retry');
 retry.style.width='auto';retry.style.display='inline-block';
 const select=document.createElement('select');select.id='retry-limit';select.setAttribute('aria-label','Maximum retries');select.style.width='auto';
 for(let i=1;i<=5;i++)select.add(new Option(i+' retr'+(i===1?'y':'ies'),String(i)));
 select.value=String(Number.isInteger(saved.retryLimit)&&saved.retryLimit>=1&&saved.retryLimit<=5?saved.retryLimit:1);select.disabled=!retry.checked;
 label.append(' ',select);box.append(label);
 const soundLabel=document.createElement('label'),sounds=document.createElement('input');sounds.type='checkbox';sounds.id='run-sounds';sounds.checked=saved.sounds!==false;soundLabel.append(sounds,' Completion and failure sounds');box.append(soundLabel);
 sounds.style.width='auto';sounds.style.display='inline-block';
 const preview=createRunSounds();
 for(const outcome of ['completed','failed']){const test=document.createElement('button');test.type='button';test.textContent=outcome==='completed'?'Test completion sound':'Test failure sound';test.onclick=async()=>{await preview.arm();await preview.play(outcome);};box.append(test);}
 const note=document.createElement('p');note.textContent='Auto-retry moves temporary ticket search failures to the end. Ambiguous matches and uncertain saves stop immediately.';box.append(note);
 anchor.insertAdjacentElement('afterend',box);
 const read=()=>({autoRetry:retry.checked,retryLimit:retryLimit(select.value),sounds:sounds.checked});
 const save=async()=>{select.disabled=!retry.checked;await storage.set({runOptions:read()});};retry.onchange=save;select.onchange=save;sounds.onchange=save;
 return {read,setBusy(busy){retry.disabled=busy;select.disabled=busy||!retry.checked;sounds.disabled=busy;}};
}
