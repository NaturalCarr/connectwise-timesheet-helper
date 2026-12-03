export async function mountConflictingExtensions(anchor,api=chrome){
 const section=document.createElement('section');section.id='conflicting-extensions';
 const heading=document.createElement('h2');heading.textContent='Conflicting Extensions';section.append(heading);
 const intro=document.createElement('p');intro.textContent='Choose which extensions to pause during ticket/time runs. Pausing an extension also pauses its features and protections. Only extensions enabled before the run will be restored.';section.append(intro);
 const enabledLabel=document.createElement('label'),enabled=document.createElement('input');enabled.type='checkbox';enabledLabel.append(enabled,' Pause selected extensions during runs');section.append(enabledLabel);
 enabled.style.width='auto';enabled.style.display='inline-block';
 const load=document.createElement('button');load.type='button';load.textContent='Load installed extensions';section.append(load);
 const restore=document.createElement('button');restore.type='button';restore.textContent='Restore paused extensions';section.append(restore);
 const status=document.createElement('p');status.setAttribute('role','status');section.append(status);
 const list=document.createElement('div');list.className='extension-grid';list.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-top:16px';section.append(list);anchor.append(section);
 const settings=(await api.storage.local.get('runExtensionPause')).runExtensionPause||{enabled:false,ids:[]};enabled.checked=settings.enabled===true;
 const save=()=>api.storage.local.set({runExtensionPause:{enabled:enabled.checked,ids:[...new Set(settings.ids)]}});
 enabled.onchange=async()=>{await save();status.textContent='Run extension preferences saved.';};
 load.onclick=async()=>{try{
  const granted=await api.permissions.request({permissions:['management']});if(!granted){status.textContent='Permission was not granted. No extensions were changed.';return;}
  const extensions=await api.management.getAll();list.replaceChildren();
  for(const extension of extensions.sort((a,b)=>a.name.localeCompare(b.name))){
   const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:10px;border:1px solid #dbe3ef;border-radius:10px;padding:12px;margin:0;min-width:0;background:white';const check=document.createElement('input');check.type='checkbox';check.value=extension.id;check.checked=settings.ids.includes(extension.id);
   check.style.width='auto';check.style.display='inline-block';
   check.disabled=extension.id===api.runtime.id||extension.type!=='extension'||extension.mayDisable===false||!extension.enabled;
   const icon=document.createElement('img');icon.alt='';icon.width=32;icon.height=32;icon.style.flexShrink='0';
   const icons=[...(extension.icons||[])].sort((a,b)=>Math.abs(a.size-32)-Math.abs(b.size-32));
   const fallback=document.createElement('span');fallback.textContent=extension.name.slice(0,1).toUpperCase();fallback.style.cssText='display:grid;place-items:center;width:32px;height:32px;flex-shrink:0;border-radius:6px;background:#e8eef8;color:#2457ac';
   if(icons[0]?.url){icon.src=icons[0].url;icon.onerror=()=>icon.replaceWith(fallback);}else icon.replaceWith(fallback);
   const name=document.createElement('span');name.style.overflowWrap='anywhere';name.textContent=extension.name+' — '+(extension.enabled?'Enabled':'Disabled')+(extension.id===api.runtime.id?' (this helper)':'')+(extension.mayDisable===false?' (browser-managed)':'');
   label.append(check,icons[0]?.url?icon:fallback,name);list.append(label);
   check.onchange=async()=>{settings.ids=settings.ids.filter(id=>id!==extension.id);if(check.checked)settings.ids.push(extension.id);await save();status.textContent='Selection saved. No extension is paused until a run starts.';};
  }
  status.textContent=extensions.length+' installed items. Select extensions to pause; none are selected automatically.';
 }catch(error){status.textContent=error.message;}};
 restore.onclick=async()=>{try{const result=await api.runtime.sendMessage({action:'restorePausedExtensions'});if(!result?.ok)throw Error(result?.error||'Restoration failed.');status.textContent='Paused extensions restored.';}catch(error){status.textContent=error.message;}};
 return section;
}
