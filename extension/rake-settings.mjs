export const rakeSettingsKey='iiqRake:settings';
export function validateRakeSettings(value){
 const resourcesFilter=String(value.resourcesFilter||'').trim();
 if(!resourcesFilter||resourcesFilter.length>100)throw Error('Enter a CW Resources filter (up to 100 characters).');
 const url=new URL(String(value.origin||'').trim());
 if(url.protocol!=='https:'||!/^[a-z0-9-]+\.incidentiq\.com$/i.test(url.hostname)||url.username||url.password||!['','/'].includes(url.pathname)||url.search||url.hash)throw Error('Enter the HTTPS Incident IQ site URL without a page path.');
 const scope=value.scope??'cw-open',limit=Number(value.limit??25);
 if(!['cw-open','cw-recent'].includes(scope)||!Number.isSafeInteger(limit)||limit<1)throw Error('Choose a valid scope and positive newest-ticket count.');
 return {origin:url.origin,resourcesFilter,scope,limit};
}
export async function mountRakeSettings(anchor,{api=chrome,onSave=()=>{}}={}){
 const prior=(await api.storage.local.get(rakeSettingsKey))[rakeSettingsKey]||{};
 const form=document.createElement('form');form.className='rake-settings-form';
 const heading=document.createElement('h2');heading.textContent='IIQ Rake settings';form.append(heading);
 const intro=document.createElement('p');intro.textContent='Defaults for scanning your open CW tickets. IIQ remains the source; updates go to CW only.';form.append(intro);
 const fields={};
 for(const [key,title,type,initial] of [['origin','IIQ site URL','url',prior.origin||''],['resourcesFilter','CW Resources filter','text',prior.resourcesFilter||''],['scope','Default scope','select',prior.scope||'cw-open'],['limit','Newest ticket count','number',prior.limit||25]]){
  const label=document.createElement('label');label.textContent=title;
  const input=document.createElement(type==='select'?'select':'input');input.name=key;
  if(type==='select'){input.add(new Option('All my open CW tickets','cw-open'));input.add(new Option('Newest open CW tickets','cw-recent'));}else input.type=type;
  input.required=true;input.value=initial;if(key==='limit'){input.min='1';input.step='1';}if(key==='resourcesFilter'){input.maxLength=100;input.placeholder='*your-login*';}if(key==='origin')input.placeholder='https://your-client.incidentiq.com';
  fields[key]=input;label.append(input);form.append(label);
 }
 const notice=document.createElement('p');notice.textContent='Pending Closure, Completed and Closed CW tickets are always excluded. Saving defaults never starts a scan or changes either platform.';form.append(notice);
 const save=document.createElement('button');save.type='submit';save.textContent='Save Rake settings';save.className='primary';form.append(save);
 const status=document.createElement('p');status.setAttribute('role','status');form.append(status);
 form.onsubmit=async event=>{event.preventDefault();try{const value=validateRakeSettings(Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value])));const current=(await api.storage.local.get(rakeSettingsKey))[rakeSettingsKey]||{};await api.storage.local.set({[rakeSettingsKey]:{...current,...value,settingsRevision:Date.now()}});status.textContent='Rake settings saved. A changed scan scope needs a new preview.';document.dispatchEvent(new CustomEvent('rake-settings-saved',{detail:value}));await onSave(value);}catch(error){status.textContent=error.message;}};
 anchor.append(form);return form;
}
export function mountRakeSettingsGear(card){
 card.classList.add('rake-settings-card');
 const gear=document.createElement('button');gear.type='button';gear.className='rake-settings-gear';gear.setAttribute('aria-label','IIQ Rake settings');gear.title='IIQ Rake settings';gear.textContent='⚙';card.append(gear);
 gear.onclick=async()=>{
  if(document.querySelector('.rake-settings-dialog'))return;
  const dialog=document.createElement('dialog');dialog.className='rake-settings-dialog';dialog.setAttribute('aria-label','IIQ Rake settings');
  if(location.pathname.endsWith('/popup.html')&&!new URLSearchParams(location.search).has('workspace'))dialog.classList.add('popup-sheet');
  const close=document.createElement('button');close.type='button';close.className='rake-settings-close';close.textContent='×';close.setAttribute('aria-label','Close Rake settings');dialog.append(close);
  close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();gear.focus();});document.body.append(dialog);
  dialog.showModal();
  try{await mountRakeSettings(dialog);}catch(error){const message=document.createElement('p');message.textContent=error.message;dialog.append(message);}
 };
 return gear;
}
