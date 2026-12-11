import { configKey, configFields, validateDefaults, configuredDefaults } from './config-settings.mjs';
import { ownerKey } from './owner-settings.mjs';
import {mountConflictingExtensions} from './conflicting-extensions.mjs';
import {mountRakeSettings} from './rake-settings.mjs';
import {validateSiteContacts} from './site-contacts.mjs';
function addSchool(row={}) {
 const box=document.createElement('div');box.className='school-row';
 for(const key of ['acronym','company','site']){const label=document.createElement('label');label.textContent=key==='site'?'Exact CW Site':key==='company'?'Exact CW Company':'Acronym';const input=document.createElement('input');input.dataset.key=key;input.value=row[key] || (key==='company'?form.elements.company?.value||'':'');input.required=true;label.append(input);box.append(label);}
 const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.onclick=()=>box.remove();box.append(remove);document.getElementById('school-rows').append(box);
}
const form = document.getElementById('settings'), status = document.getElementById('status');
// Optional local policy. No client or fallback is built into the shared extension.
const siteContacts=document.createElement('section');siteContacts.className='page-card';
siteContacts.innerHTML='<h2>Site fallback contacts</h2><p>Optional. When an exact requestor email search confirms no results, use this Contact email within the same Company and Site. Duplicate matches and unavailable searches still stop.</p><div id="site-contact-rows"></div><button type="button" id="add-site-contact">Add site fallback</button>';
const importLabel=document.createElement('label');importLabel.textContent='Import site fallback contacts JSON';
const importFile=document.createElement('input');importFile.type='file';importFile.accept='.json,application/json';importLabel.append(importFile);siteContacts.append(importLabel);
importFile.onchange=async()=>{try{
 const file=importFile.files?.[0];if(!file)return;if(file.size>1048576)throw Error('Contact settings file is too large.');
 const parsed=JSON.parse(await file.text());const values=Array.isArray(parsed)?parsed:parsed?.siteFallbackContacts;
 if(!Array.isArray(values))throw Error('Expected a site fallback contacts list.');
 const rows=validateSiteContacts(values);
 document.getElementById('site-contact-rows').replaceChildren();for(const row of rows)addSiteContact(row);
 status.textContent='Fallback contacts loaded for review. Save configuration to use them. Other settings are unchanged.';
}catch(error){status.textContent=error.message;}finally{importFile.value='';}};
form.lastElementChild.before(siteContacts);
function addSiteContact(row={}){
 const box=document.createElement('div');box.className='site-contact-row school-row';
 for(const [key,title] of Object.entries({company:'Exact CW Company',site:'Exact CW Site',contact:'Contact name (optional)',email:'Exact Contact email'})){
  const label=document.createElement('label');label.textContent=title;const input=document.createElement('input');input.dataset.key=key;input.required=key!=='contact';if(key==='email')input.type='email';input.value=row[key]||(key==='company'?form.elements.company?.value||'':'');label.append(input);box.append(label);
 }
 const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.onclick=()=>box.remove();box.append(remove);document.getElementById('site-contact-rows').append(box);
}
document.getElementById('add-site-contact').onclick=()=>addSiteContact();
mountConflictingExtensions(form.parentElement).catch(error=>{status.textContent=error.message;});
const rakeSettingsSection=document.createElement('section');rakeSettingsSection.className='page-card';form.parentElement.append(rakeSettingsSection);
mountRakeSettings(rakeSettingsSection).catch(error=>{status.textContent=error.message;});
try {
 const response = await fetch(chrome.runtime.getURL('ticket-settings.json'));
 if (!response.ok) throw new Error('Could not load defaults.');
 const settings = await configuredDefaults(await response.json());
 for(const row of settings.siteFallbackContacts||[])addSiteContact(row);
 for (const row of settings.schoolMappings || [])addSchool(row);
 for (const key of configFields) {
  const label = document.createElement('label'); label.textContent = key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
  const input = document.createElement('input'); input.name = key; input.required = true; input.value = settings[key] || ''; label.append(input); document.getElementById('fields').append(label);
 }
} catch(error) { status.textContent = error.message; }
document.getElementById('add-school').onclick=()=>addSchool();
const rows=selector=>[...document.querySelectorAll(selector)].map(box=>Object.fromEntries([...box.querySelectorAll('input')].filter(input=>input.value.trim()).map(input=>[input.dataset.key,input.value])));
const read = () => validateDefaults({...Object.fromEntries(new FormData(form)),schoolMappings:rows('#school-rows .school-row'),siteFallbackContacts:rows('.site-contact-row')});
form.addEventListener('submit', async event => {
 event.preventDefault();
 try { await chrome.storage.local.set({ [configKey]: read() }); status.textContent = 'Configuration saved. Reopen the popup and validate your JSON again. Existing run plans keep their original settings.'; }
 catch(error) { status.textContent = error.message; }
});
document.getElementById('export').addEventListener('click', async () => {
 try {
 const owner = (await chrome.storage.local.get(ownerKey))[ownerKey] || '';
 const url = URL.createObjectURL(new Blob([JSON.stringify({...read(), owner}, null, 2) + '\n'], {type:'application/json'}));
 const a = document.createElement('a'); a.href = url; a.download = 'ticket-settings.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
 } catch(error) { status.textContent = error.message; }
});
