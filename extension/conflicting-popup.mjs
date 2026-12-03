import {mountConflictingExtensions} from './conflicting-extensions.mjs';
const panel=document.createElement('details');panel.className='workspace-section';panel.id='conflicting-extensions-panel';
const summary=document.createElement('summary');summary.textContent='Conflicting Extensions';panel.append(summary);
const body=document.createElement('div');body.className='section-body';panel.append(body);
document.querySelector('#inspect')?.closest('details')?.insertAdjacentElement('beforebegin',panel);
if(!panel.isConnected)document.body.append(panel);
let initialized=false;
panel.addEventListener('toggle',async()=>{if(!panel.open||initialized)return;initialized=true;try{await mountConflictingExtensions(body);}catch(error){body.textContent=error.message;initialized=false;}});
