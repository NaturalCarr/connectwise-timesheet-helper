const EXTENSION_LEASE_KEY='extensionPauseLease';
const EXTENSION_LEASE_ALARM='restore-paused-extensions';
let extensionChanges=Promise.resolve();
function serializeExtensionChange(work){const pending=extensionChanges.then(work);extensionChanges=pending.catch(()=>{});return pending;}
function restorePausedExtensions(force=false){return serializeExtensionChange(()=>restorePausedExtensionsNow(force));}
function pauseRunExtensionsInBackground(message){return serializeExtensionChange(()=>pauseRunExtensionsNow(message));}
function renewRunExtensionsInBackground(message){return serializeExtensionChange(()=>renewRunExtensionsNow(message));}
function releaseRunExtensionsInBackground(message){return serializeExtensionChange(()=>releaseRunExtensionsNow(message));}

async function restorePausedExtensionsNow(force=false){
 const lease=(await chrome.storage.local.get(EXTENSION_LEASE_KEY))[EXTENSION_LEASE_KEY];
 if(!lease){await chrome.alarms.clear(EXTENSION_LEASE_ALARM);return {restored:true};}
 if(!force && lease.expiresAt>Date.now())return {restored:true};
 const remaining=[];
 for(const id of lease.ids){try{const extension=await chrome.management.get(id);if(!extension.enabled)await chrome.management.setEnabled(id,true);}catch(error){if(!/not found|no extension/i.test(error.message))remaining.push(id);}}
 if(remaining.length){await chrome.storage.local.set({[EXTENSION_LEASE_KEY]:{...lease,ids:remaining,expiresAt:0}});await chrome.alarms.create(EXTENSION_LEASE_ALARM,{periodInMinutes:1});return {restored:false,remaining};}
 await chrome.storage.local.remove(EXTENSION_LEASE_KEY);await chrome.alarms.clear(EXTENSION_LEASE_ALARM);return {restored:true};
}

async function pauseRunExtensionsNow({runId,ownerTabId}){
 const settings=(await chrome.storage.local.get('runExtensionPause')).runExtensionPause;
 if(!settings?.enabled || !settings.ids?.length)return {ok:true,paused:false};
 if(!await chrome.permissions.contains({permissions:['management']}))throw new Error('Grant extension-management access in Settings before pausing extensions.');
 const owner=await chrome.tabs.get(ownerTabId);
 if(!owner.url?.startsWith(chrome.runtime.getURL('runner.html')))throw new Error('A live helper run tab is required before pausing extensions.');
 const old=(await chrome.storage.local.get(EXTENSION_LEASE_KEY))[EXTENSION_LEASE_KEY];
 if(old){await restorePausedExtensionsNow(true);if((await chrome.storage.local.get(EXTENSION_LEASE_KEY))[EXTENSION_LEASE_KEY])throw new Error('Earlier extensions still need restoration. Check Settings.');}
 const installed=await chrome.management.getAll();
 const selected=installed.filter(e=>settings.ids.includes(e.id)&&e.id!==chrome.runtime.id&&e.type==='extension'&&e.enabled&&e.mayDisable!==false);
 if(!selected.length)return {ok:true,paused:false};
 const lease={runId,ownerTabId,ids:[],expiresAt:Date.now()+120000};
 await chrome.alarms.create(EXTENSION_LEASE_ALARM,{periodInMinutes:1});
 try{
  for(const extension of selected){
   // Journal intent first so a worker restart cannot strand an extension disabled.
   lease.ids.push(extension.id);await chrome.storage.local.set({[EXTENSION_LEASE_KEY]:lease});
   await chrome.management.setEnabled(extension.id,false);
  }
  return {ok:true,paused:lease.ids.length>0,ids:lease.ids};
 }catch(error){await restorePausedExtensionsNow(true);throw error;}
}

async function renewRunExtensionsNow({runId,ownerTabId}){
 const lease=(await chrome.storage.local.get(EXTENSION_LEASE_KEY))[EXTENSION_LEASE_KEY];
 if(!lease)return {ok:true};
 if(lease.runId!==runId||lease.ownerTabId!==ownerTabId)throw new Error('Extension pause lease belongs to another run.');
 lease.expiresAt=Date.now()+120000;await chrome.storage.local.set({[EXTENSION_LEASE_KEY]:lease});return {ok:true};
}

async function releaseRunExtensionsNow({runId,ownerTabId}){
 const lease=(await chrome.storage.local.get(EXTENSION_LEASE_KEY))[EXTENSION_LEASE_KEY];
 if(lease && (lease.runId!==runId||lease.ownerTabId!==ownerTabId))throw new Error('Extension pause lease belongs to another run.');
 const result=await restorePausedExtensionsNow(true);if(!result.restored)throw new Error('Some extensions could not be restored. Open Conflicting Extensions in Settings.');return {ok:true};
}

if(typeof chrome!=='undefined'){
 chrome.alarms?.onAlarm?.addListener(alarm=>{if(alarm.name===EXTENSION_LEASE_ALARM)restorePausedExtensions().catch(()=>{});});
 chrome.tabs?.onRemoved?.addListener(id=>serializeExtensionChange(async()=>{const lease=(await chrome.storage.local.get(EXTENSION_LEASE_KEY))[EXTENSION_LEASE_KEY];if(lease?.ownerTabId===id)await restorePausedExtensionsNow(true);}).catch(()=>{}));
 chrome.runtime?.onStartup?.addListener(()=>restorePausedExtensions(true).catch(()=>{}));
 chrome.runtime?.onInstalled?.addListener(()=>restorePausedExtensions(true).catch(()=>{}));
 restorePausedExtensions().catch(()=>{});
}
