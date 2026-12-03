export async function mountConflictingExtensions(anchor,api=chrome){
 const section=document.createElement('section');section.id='conflicting-extensions';
 const heading=document.createElement('h2');heading.textContent='Conflicting Extensions';section.append(heading);
 const intro=document.createElement('p');intro.textContent='Choose which extensions to pause during ticket/time runs. Pausing an extension also pauses its features and protections. Only extensions enabled before the run will be restored.';section.append(intro);
 const enabledLabel=document.createElement('label'),enabled=document.createElement('input');enabled.type='checkbox';enabledLabel.append(enabled,' Pause selected extensions during runs');section.append(enabledLabel);
 enabled.style.width='auto';enabled.style.display='inline-block';
 const load=document.createElement('button');load.type='button';load.textContent='Load installed extensions';section.append(load);
 const restore=document.createElement('button');restore.type='button';restore.textContent='Restore paused extensions';section.append(restore);
 const status=document.createElement('p');status.setAttribute('role','status');section.append(status);
 const list=document.createElement('div');section.append(list);anchor.append(section);
 const settings=(await api.storage.local.get('runExtensionPause')).runExtensionPause||{enabled:false,ids:[]};enabled.checked=settings.enabled===true;
 const save=()=>api.storage.local.set({runExtensionPause:{enabled:enabled.checked,ids:[...new Set(settings.ids)]}});
 enabled.onchange=async()=>{await save();status.textContent='Run extension preferences saved.';};
 load.onclick=async()=>{try{
  const granted=await api.permissions.request({permissions:['management']});if(!granted){status.textContent='Permission was not granted. No extensions were changed.';return;}
  const extensions=await api.management.getAll();list.replaceChildren();
  for(const extension of extensions.sort((a,b)=>a.name.localeCompare(b.name))){
   const label=document.createElement('label');label.style.display='block';const check=document.createElement('input');check.type='checkbox';check.value=extension.id;check.checked=settings.ids.includes(extension.id);
   check.style.width='auto';check.style.display='inline-block';
   check.disabled=extension.id===api.runtime.id||extension.type!=='extension'||extension.mayDisable===false||!extension.enabled;
   label.append(check,' '+extension.name+' — '+(extension.enabled?'Enabled':'Disabled')+(extension.id===api.runtime.id?' (this helper)':'')+(extension.mayDisable===false?' (browser-managed)':''));list.append(label);
   check.onchange=async()=>{settings.ids=settings.ids.filter(id=>id!==extension.id);if(check.checked)settings.ids.push(extension.id);await save();status.textContent='Selection saved. No extension is paused until a run starts.';};
  }
  status.textContent=extensions.length+' installed items. Select extensions to pause; none are selected automatically.';
 }catch(error){status.textContent=error.message;}};
 restore.onclick=async()=>{try{const result=await api.runtime.sendMessage({action:'restorePausedExtensions'});if(!result?.ok)throw Error(result?.error||'Restoration failed.');status.textContent='Paused extensions restored.';}catch(error){status.textContent=error.message;}};
 return section;
}
