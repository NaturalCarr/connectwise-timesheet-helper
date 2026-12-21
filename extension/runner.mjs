import { checkBackground, inspectBackground, recoverInterruptedRuns } from './run-health.mjs';
import { openPlannedEod } from './planned-eod.mjs';
import { createRunMascot } from './run-mascot.mjs';
import { renderRunReview } from './run-review.mjs';
import { applyTicketOwner,requireTicketOwner } from './owner-settings.mjs';
import {ownerRecoveryCandidate,approveOwnerRecovery} from './owner-recovery.mjs';
import { executePlan } from './execute-plan.mjs';
import { chooseConnectWiseTab, mainWorkspaceTab } from './navigation.mjs';
import { allRuns, saveRun, resumePlan, reviewPlan, combinedReports, diagnostic, mergeEvidence, reviewText, correctPendingHuddles } from './workflow.mjs';
import { attachReportEditor } from './report-editor.mjs';
import { recordRunnerFailure } from './runner-failure.mjs';
import {canDeleteValidatedRun,deleteValidatedRun,restoreValidatedRun,assertRunAvailable} from './run-delete.mjs';
import {mountRunOptions,createRunSounds,executeWithRetries,canRetryRun} from './run-options.mjs';
import {contactRecoveryCandidate,keepContactInPlan} from './contact-recovery.mjs';
import {describeHealth,reconcilePendingRun} from './pending-recovery.mjs';
import {configuredDefaults} from './config-settings.mjs';
import {siteFallbackContact} from './site-contacts.mjs';
const $=id=>document.getElementById(id),status=$('status'),output=$('result');
const mascot=createRunMascot($('run-mascot'));
const primaryRunButton=$('start-run'),topRunButton=$('start-run-top');
const syncRunButtons=()=>{topRunButton.hidden=primaryRunButton.hidden;topRunButton.disabled=primaryRunButton.disabled;topRunButton.textContent=primaryRunButton.textContent;};
new MutationObserver(syncRunButtons).observe(primaryRunButton,{attributes:true,childList:true,subtree:true,characterData:true});
topRunButton.onclick=()=>primaryRunButton.click();
syncRunButtons();
$('toggle-logs').onclick=()=>{const expanded=output.classList.toggle('logs-expanded');const button=$('toggle-logs');button.textContent=expanded?'−':'+';button.setAttribute('aria-expanded',String(expanded));button.setAttribute('aria-label',expanded?'Collapse logs':'Expand logs');button.title=expanded?'Collapse logs':'Expand logs';};
const params=new URLSearchParams(location.hash.slice(1));
let run,reportResult,tabId,busy=false,legacyTicket=false;
let runOptions,stopRequested=false;const runSounds=createRunSounds();
const stopButtons=[$('stop-run'),$('stop-run-top')];
for(const button of stopButtons)button.onclick=()=>{if(!busy)return;stopRequested=true;for(const stop of stopButtons){stop.disabled=true;stop.textContent='Stopping…';}status.textContent='Stop requested. Any active save and its verification will finish before the run stops.';};
async function refreshTabs(preferred=Number($('connectwise-tab').value)||run?.browserTabId||Number(params.get('tabId'))) {
 const tabs=await chrome.tabs.query({url:'https://na.myconnectwise.net/*'});
 const saved=(await chrome.storage.local.get('connectwiseTabId')).connectwiseTabId;
 const selected=tabs.some(t=>t.id===preferred)?preferred:tabs.some(t=>t.id===saved)?saved:tabs.length===1?tabs[0].id:null;
 const picker=$('connectwise-tab');picker.replaceChildren(new Option('Choose a ConnectWise tab…',''));
 for(const tab of tabs)picker.add(new Option((tab.title||'ConnectWise')+' — tab '+tab.id,String(tab.id)));
 picker.value=selected?String(selected):'';
 $('tab-picker-status').textContent=selected?'Selected tab will be used when you resume. Confirmed work is retained.':tabs.length?'Choose the tab to continue this saved run.':'Open a signed-in ConnectWise tab, then refresh this list.';
}
$('refresh-tabs').onclick=()=>refreshTabs().catch(error=>{$('tab-picker-status').textContent=error.message;});
$('connectwise-tab').onchange=async()=>{
 try {
  const id=Number($('connectwise-tab').value);if(!id){$('tab-picker-status').textContent='Choose a ConnectWise tab before resuming.';return;}
  await chooseConnectWiseTab(new URLSearchParams({tabId:String(id)}));
  if(run){run.browserTabId=id;await saveRun(run);}
  $('tab-picker-status').textContent='Tab selected. Resume continues this run using the existing saved evidence.';
 }catch(error){$('tab-picker-status').textContent=error.message;}
};
const copyIcon=$('copy-run-result').innerHTML;
async function pendingLog(action,detail){
 const event={time:new Date().toISOString(),action:'pendingRecovery:'+action,detail};
 run.pendingRecoveryLog=(run.pendingRecoveryLog||[]).concat(event).slice(-100);
 await saveRun(run);renderPendingLog();
}
function renderPendingLog(){
 output.textContent=JSON.stringify({...run.result,originalFailure:run.pendingOriginalFailure,backgroundHealth:run.backgroundHealth,pendingRecoveryLog:run.pendingRecoveryLog},null,2);
 $('copy-run-result').disabled=false;
}
async function inspectPending(){
 const health=await inspectBackground(chrome.runtime);
 $('action-health').textContent=describeHealth(health);
 return health;
}
$('cancel-action').onclick=async()=>{try{const h=await inspectPending();const a=h.actions?.find(a=>a.phase==='running')||h.actions?.[0];if(!a)throw Error('No active action.');const r=await chrome.runtime.sendMessage({action:'cancelBackgroundAction',actionId:a.id});if(!r?.ok)throw Error(r?.error||'Cancellation failed.');if(busy)stopRequested=true;$('action-health').textContent=r.deferred?'Cancel requested. Save verification will finish first.':'Cancel requested. Waiting for a safe checkpoint. Draft changes are retained.';}catch(e){$('action-health').textContent=e.message;}};
$('inspect-pending').onclick=async()=>{try{
 const health=await inspectPending();
 if(!busy&&run)await navigator.locks.request('connectwise-helper-browser-run',{ifAvailable:true},async lock=>{
  if(!lock)return;await assertRunAvailable(run.id,chrome.storage.local);
  const fresh=(await chrome.storage.local.get('runHistory:'+run.id))['runHistory:'+run.id];
  if(!fresh)return;run=fresh;run.backgroundHealth=health;await pendingLog('inspection',health);
 });
}catch(error){$('action-health').textContent=error.message;}};
$('recover-pending').onclick=async()=>{
 if(busy){await inspectPending().catch(error=>{$('action-health').textContent=error.message;});return;}
 try{await navigator.locks.request('connectwise-helper-browser-run',{ifAvailable:true},async lock=>{
  if(!lock)throw Error('Another runner is active. Wait for it to finish before recovery.');
  await assertRunAvailable(run.id,chrome.storage.local);
  const fresh=(await chrome.storage.local.get('runHistory:'+run.id))['runHistory:'+run.id];
  if(!fresh)throw Error('Saved run was not found.');run=fresh;
  if(!run.pendingOriginalFailure)run.pendingOriginalFailure=structuredClone(run.result);
  busy=true;$('recover-pending').disabled=true;$('connectwise-tab').disabled=true;$('refresh-tabs').disabled=true;
  try{
   const chosen=Number($('connectwise-tab').value);
   if(!chosen)throw Error('Choose a valid ConnectWise tab above, then recover.');
   const actual=await chooseConnectWiseTab(new URLSearchParams({tabId:String(chosen)}));
   if(actual!==chosen)throw Error('The selected tab was closed. Refresh tabs and choose its replacement.');
   const result=await reconcilePendingRun(run,chosen,{
    health:async()=>{const health=await inspectPending();run.backgroundHealth=health;return health;},
    recoverDraft:(id,fields)=>send('recoverResumeDraft',id,fields),
    openTicket:async(id,fields)=>(await send('openTicket',id,fields)).verified,
    findTickets:async(id,ticket)=>(await send('findTickets',id,{ticket})).matches
   },pendingLog);
   run.browserTabId=chosen;await pendingLog('reconciled',result);status.textContent=result.message;
  }catch(error){await pendingLog('failed',{error:error.message});throw error;}
  finally{busy=false;$('recover-pending').disabled=false;$('connectwise-tab').disabled=false;$('refresh-tabs').disabled=false;}
 });}catch(error){status.textContent=error.message;}
};
$('copy-run-result').onclick=async()=>{try{await navigator.clipboard.writeText(output.textContent);$('copy-run-status').textContent='Results copied.';}catch(e){$('copy-run-status').textContent=e.message;}};
$('copy-diagnostics').innerHTML=copyIcon;
$('copy-diagnostics').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify({diagnostics:run?.diagnostics||[],originalFailure:run?.pendingOriginalFailure||run?.result,backgroundHealth:run?.backgroundHealth,pendingRecoveryLog:run?.pendingRecoveryLog||[]},null,2));$('copy-run-status').textContent='Diagnostics and recovery details copied.';}catch(e){$('copy-run-status').textContent=e.message;}};
async function send(action,tabId,fields={}) {
  mascot.heartbeat();
  let result;
  const waiting=setTimeout(()=>{mascot.set('stopped');status.textContent='Waiting for background action '+action+'. It may still be active. Use Check action details to inspect it; no second write will be sent.';inspectPending().catch(()=>{});},30000);
  try{result=await chrome.runtime.sendMessage({action,tabId,...fields});}
  catch(error){
    clearTimeout(waiting);
    if(/message channel closed|Extension context invalidated|Receiving end does not exist/i.test(error.message)){
      const stopped=new Error('The helper background connection was interrupted during '+action+'. The action may have taken effect. Reopen this saved run after reloading the extension; Resume must recheck the ticket before any further save.');
      run.diagnostics=(run.diagnostics||[]).concat(diagnostic(action,stopped,fields.ticketId));await saveRun(run);throw stopped;
    }
    throw error;
  }
  clearTimeout(waiting);
  if(result?.contactFallback){run.contactFallbacks=(run.contactFallbacks||[]).concat(result.contactFallback);await saveRun(run);}
  if(result?.cancelRequested)stopRequested=true;
  if(!result?.ok){const error=new Error(result?.error||action+' failed.');error.userStopped=!!result?.userStopped;if(Number.isSafeInteger(result?.ticketId))error.ticketId=result.ticketId;
    const info=diagnostic(action,error,fields.ticketId||error.ticketId);
    if(result?.contactFallback)info.contactFallback=result.contactFallback;
    if(fields.entry)info.entry={date:fields.entry.date,start:fields.entry.start,end:fields.entry.end};
    try{const state=await chrome.runtime.sendMessage({action:'inspectRunDiagnostics',tabId});if(state?.ok)info.controls=state.frames;}catch{}
    run.diagnostics=(run.diagnostics||[]).concat(info).slice(-100);await saveRun(run);throw error;}
  return result;
}
$('preview-json-eod').onclick=async()=>{try{if(run?.plan)await openPlannedEod(run.plan);}catch(error){$('copy-run-status').textContent=error.message;}};
let paintCards;
function updateReview(active){
 const passed=paintCards(run,active);
 const ready=run.state==='ready';
 $('review-title').textContent=ready?'Pre-run review':'Tickets';
 const count=ready?'':passed+' of '+run.plan.tickets.length+' passed';
 if($('review-count').textContent!==count)$('review-count').textContent=count;
}
function showReview(plan){
 $('preview-json-eod').disabled=false;
 paintCards=renderRunReview($('review'),plan,{live:true});
 updateReview();
}
function renderContactRecovery(){
 renderOwnerRecovery();
 $('contact-recovery')?.remove();const candidate=contactRecoveryCandidate(run);
 if(!candidate&&!run?.contactExceptions?.length&&!run?.contactFallbacks?.length)return;
 const box=document.createElement('section');box.id='contact-recovery';box.className='notice';box.setAttribute('aria-label','Contact lookup recovery');
 for(const exception of run.contactExceptions||[]){const note=document.createElement('p');note.textContent='Contact exception approved for CW #'+exception.ticketId+': kept '+exception.kept.contact+'. Originally requested: '+(exception.requested.name||exception.requested.email)+'.';box.append(note);}
 for(const fallback of run.contactFallbacks||[]){const note=document.createElement('p');note.textContent='Contact fallback on CW #'+fallback.ticketId+': '+(fallback.selected.name||fallback.selected.email)+' ('+fallback.status+'). Requestor: '+fallback.requested.email+(fallback.ticketEmail?'. Ticket Email: '+fallback.ticketEmail:'')+'.';box.append(note);}
 if(candidate){
  const note=document.createElement('p');note.textContent='The last attempt could not verify '+(candidate.requestor.name||'the requested Contact')+' ('+candidate.requestor.email+') on CW #'+candidate.ticketId+'. Recheck if the ticket now shows that email, or keep the current Contact for this ticket only.';box.append(note);
  const recheck=document.createElement('button');recheck.type='button';recheck.textContent='Recheck requested Contact and resume';recheck.disabled=busy;recheck.onclick=()=>execute();box.append(recheck);
  const button=document.createElement('button');button.type='button';button.textContent='Keep current Contact and resume';button.disabled=busy;box.append(button);
  button.onclick=async()=>{
   if(busy)return;await runSounds.arm();busy=true;button.disabled=true;primaryRunButton.disabled=true;
   let resume=false;
   try{await navigator.locks.request('connectwise-helper-browser-run',{ifAvailable:true},async lock=>{
    if(!lock)throw Error('Another run is active. Wait for it to finish.');
    await assertRunAvailable(run.id,chrome.storage.local);
    const fresh=(await chrome.storage.local.get('runHistory:'+run.id))['runHistory:'+run.id];
    if(JSON.stringify(contactRecoveryCandidate(fresh))!==JSON.stringify(candidate))throw Error('The stopped contact issue changed. Reopen this saved run.');
    run=fresh;try{run.diagnostics=(run.diagnostics||[]).concat(diagnostic('contactRecovery','User requested keeping the current Contact for this ticket.',candidate.ticketId)).slice(-100);await saveRun(run);await checkBackground(chrome.runtime);
    const chosen=Number($('connectwise-tab').value);if(!chosen)throw Error('Choose the ConnectWise tab containing this stopped ticket.');
    status.textContent='Verifying the current Contact and closing only its matching contact picker…';
    const kept=await send('keepCurrentTicketContact',chosen,{ticketId:candidate.ticketId,company:candidate.company,requestorEmail:candidate.requestor.email});
    const next=keepContactInPlan(run,candidate,kept);next.diagnostics=(next.diagnostics||[]).concat(diagnostic('contactRecovery','Current Contact verified unchanged; exception approved.',candidate.ticketId)).slice(-100);await saveRun(next);run=next;showReview(run.plan);resume=true;
    }catch(error){const failure=diagnostic('contactRecovery',error,candidate.ticketId);run.diagnostics=(run.diagnostics||[]).concat(failure).slice(-100);run.result={...run.result,contactRecoveryError:failure};output.textContent=JSON.stringify(run.result,null,2);try{await saveRun(run);}catch(storageError){error.message+=' Local recovery details could not be saved: '+storageError.message;}throw error;}
   });}catch(error){status.textContent=error.message;}
   finally{busy=false;primaryRunButton.disabled=false;renderContactRecovery();}
   if(resume)await execute();
  };
 }
 status.insertAdjacentElement('afterend',box);
}
function renderOwnerRecovery(){
 $('owner-recovery')?.remove();const candidate=ownerRecoveryCandidate(run);
 if(!candidate&&!run?.ownerExceptions?.length)return;
 const box=document.createElement('section');box.id='owner-recovery';box.className='notice';box.setAttribute('aria-label','Ticket Owner recovery');
 for(const exception of run.ownerExceptions||[]){const note=document.createElement('p');note.textContent='Ticket Owner recovery for CW #'+exception.ticketId+': '+exception.replacementOwner+' ('+exception.status+').';box.append(note);}
 if(candidate){
  const note=document.createElement('p');note.textContent='Ticket Owner could not be assigned on CW #'+candidate.ticketId+'. Use your Ticket Owner saved in Settings for this ticket, then recheck the stopped work.';box.append(note);
  const button=document.createElement('button');button.type='button';button.textContent='Use my Ticket Owner and resume';button.disabled=busy;box.append(button);
  button.onclick=async()=>{
   if(busy)return;busy=true;button.disabled=true;primaryRunButton.disabled=true;let resume=false;
   try{await navigator.locks.request('connectwise-helper-browser-run',{ifAvailable:true},async lock=>{
    if(!lock)throw Error('Another run is active. Wait before owner recovery.');
    await assertRunAvailable(run.id,chrome.storage.local);await checkBackground(chrome.runtime);
    const fresh=(await chrome.storage.local.get('runHistory:'+run.id))['runHistory:'+run.id];
    const owner=await requireTicketOwner();const next=approveOwnerRecovery(fresh,candidate,owner);
    const chosen=Number($('connectwise-tab').value);if(!chosen)throw Error('Choose the ConnectWise tab containing this ticket.');
    next.pendingOriginalFailure=next.pendingOriginalFailure||structuredClone(next.result);
    await saveRun(next);run=next;
    const recovery=await send('recoverTicketOwner',chosen,{...candidate,owner});
    if(!recovery.verified)throw Error('Ticket Owner was not verified after recovery.');
    run.ownerExceptions.at(-1).status='saved_verified';run.ownerExceptions.at(-1).previousOwner=recovery.previousOwner;
    await saveRun(run);showReview(run.plan);resume=true;
   });}catch(error){status.textContent=error.message;}
   finally{busy=false;primaryRunButton.disabled=false;renderOwnerRecovery();}
   if(resume)await execute();
  };
 }
 status.insertAdjacentElement('afterend',box);
}
async function showReports(){
 const reports=combinedReports(await allRuns({includeHidden:true}));
 if(!reports.length){$('daily-report').hidden=true;return;}
 for(const report of reports){const key='eodDraft:'+report.date;const saved=(await chrome.storage.local.get(key))[key];
  if(saved)for(const row of report.tickets){const override=saved[row.ticketId];if(override && override.source===JSON.stringify([row.notes,row.nextStep])){row.notes=override.notes;row.nextStep=override.nextStep;}}
 }
 const sources=new Map(combinedReports(await allRuns({includeHidden:true})).map(r=>[r.date,new Map(r.tickets.map(t=>[t.ticketId,JSON.stringify([t.notes,t.nextStep])]))]));
 $('daily-report').hidden=false;
 attachReportEditor(reports,{select:$('email-date'),preview:$('email-preview'),editor:$('email-editor'),copy:$('copy-daily-email'),status:$('email-status'),onSave:async(report)=>{
  const value=Object.fromEntries(report.tickets.map(row=>[row.ticketId,{notes:row.notes,nextStep:row.nextStep,source:sources.get(report.date).get(row.ticketId)}]));
  await chrome.storage.local.set({['eodDraft:'+report.date]:value});
 }});
 $('email-status').textContent='Combined verified work from saved runs. A stopped run can leave this report incomplete. Edits affect email only.';
}
async function execute(){
 if(busy)return;
 await runSounds.arm();
 await navigator.locks.request('connectwise-helper-browser-run',{ifAvailable:true},async lock=>{
 if(!lock){mascot.set('stopped');status.textContent='Another helper run is active. Finish or stop it before starting this run.';return;}
 busy=true;mascot.set('working');$('start-run').disabled=true;$('connectwise-tab').disabled=true;$('refresh-tabs').disabled=true;
 stopRequested=false;for(const button of stopButtons){button.disabled=false;button.textContent='Stop run';}
 const options=runOptions?.read()||{autoRetry:false,retryLimit:1,sounds:true};runOptions?.setBusy(true);
 let extensionOwner=null,extensionHeartbeat,outcome='failed';
 try{
  await assertRunAvailable(run.id,chrome.storage.local);
  run.state='running';updateReview();
  $('delete-validated-run')?.remove();
  status.textContent='Checking helper background connection…';
  await checkBackground(chrome.runtime);
  const extensionSettings=(await chrome.storage.local.get('runExtensionPause')).runExtensionPause;
  if(extensionSettings?.enabled && extensionSettings.ids?.length){
   const own=await chrome.tabs.getCurrent();extensionOwner={runId:run.id,ownerTabId:own.id};
   const pause=await chrome.runtime.sendMessage({action:'pauseRunExtensions',...extensionOwner});
   if(!pause?.ok)throw new Error(pause?.error||'Selected extensions could not be paused.');
   if(pause.paused)extensionHeartbeat=setInterval(()=>chrome.runtime.sendMessage({action:'renewRunExtensions',...extensionOwner}).catch(()=>{}),20000);
  }
  const plan=resumePlan(run.plan,run.evidence||run.result);
  const chosen=Number($('connectwise-tab').value);
  if(!Number.isSafeInteger(chosen)||chosen<=0)throw new Error('Choose a ConnectWise tab above, then Resume. Your saved progress is retained.');
  // Validate the current selection; never switch targets during a running action.
  const current=await chrome.tabs.get(chosen).catch(()=>{throw new Error('The selected ConnectWise tab was closed. Refresh tabs, choose its replacement, then Resume.');});
  if(!current.url?.startsWith('https://na.myconnectwise.net/'))throw new Error('The selected tab is no longer ConnectWise. Choose a valid tab above.');
  tabId=await mainWorkspaceTab(chosen,message=>status.textContent=message);
  run.browserTabId=tabId;params.set('tabId',String(tabId));await refreshTabs(tabId);
  await saveRun(run);
  const qualityRecoveryHistory=structuredClone([run.result,run.evidence,run.pendingOriginalFailure].filter(Boolean));
  const driver = {
    async ensureTicketQuality(ticketId, ticket) {
      const settings=await configuredDefaults({});
      const fallback=Object.hasOwn(settings,'siteFallbackContacts')?siteFallbackContact(settings,ticket.company,ticket.site):ticket.fallbackContact;
      const effective={...ticket};delete effective.fallbackContact;
      if(fallback)effective.fallbackContact=fallback;
      const previousFallback=(run.contactFallbacks||[]).filter(f=>Number(f.ticketId)===Number(ticketId)).at(-1);
      let qualitySaveUncertain=false;
      for(const root of qualityRecoveryHistory){let prior=root;
        for(let depth=0;prior&&depth<6;depth++,prior=prior.originalFailure){
          if((prior.results||[]).some(r=>Number(r.ticketId)===Number(ticketId)&&r.step==='ensureTicketQuality'&&/Save was attempted once|Save remains unverified|Quality save guard could not|earlier.*quality.*uncertain/i.test(r.error||'')))qualitySaveUncertain=true;
        }
      }
      return (await send('ensureTicketQuality', tabId, {ticketId,ticket:effective,previousFallback,qualitySaveUncertain})).verified;
    },
    async recoverResumeDraft(ticketId, entries, creationTicket) {
      return send('recoverResumeDraft', tabId, { ticketId, entries, creationTicket });
    },
    async readTicketSummary(ticketId) {
      return (await send('inspectTicket', tabId, { ticketId })).summary;
    },
    async completeExisting(ticketId, target) {
      status.textContent = 'Checking status-only completion on #' + ticketId + '…';
      return send('completeExisting', tabId, {ticketId, target});
    },
    async findTickets(ticket) {
      status.textContent = `Searching for ${ticket.summary}…`;
      return (await send('findTickets', tabId, { ticket })).matches;
    },
    async createTicket(ticket) {
      status.textContent = `Creating ${ticket.summary}…`;
      return (await send('createTicket', tabId, { ticket })).ticketId;
    },
    async openTicket(ticketId, ticket, lookup = {}) {
      return (await send('openTicket', tabId, { ticketId, ticket, numberOnly: lookup.numberOnly === true })).verified;
    },
    async ensureTicketCompany(ticketId,ticket){
      status.textContent='Verifying Company and Site on #'+ticketId+'…';
      return (await send('ensureTicketCompany',tabId,{ticketId,ticket})).verified;
    },
    async ensureTicketSite(ticketId, site, company) {
      status.textContent = 'Verifying school Site on #' + ticketId + '…';
      return (await send('ensureTicketSite', tabId, {ticketId,site,company})).verified;
    },
    async ensureTicketOwner(ticketId, owner) {
      status.textContent = `Verifying Ticket Owner on #${ticketId}…`;
      return (await send('ensureTicketOwner', tabId, { ticketId, owner })).verified;
    },
    async setTicketStatus(ticketId, ticketStatus) {
      status.textContent = `Setting ticket #${ticketId} to ${ticketStatus}…`;
      await send('setTicketStatus', tabId, { ticketId, status: ticketStatus });
    },
    async verifyTicketStatus(ticketId, ticketStatus) {
      const result=await send('verifyTicketStatus',tabId,{ticketId,status:ticketStatus});
      if(!result.verified)throw new Error('Status recheck expected '+ticketStatus+' but read '+JSON.stringify(result.status)+'. No status change was sent by this check.');
      return true;
    },
    async findTimeEntries(ticketId, entry) {
      const result = await send('findTimeEntries', tabId, { ticketId, entry });
      this.baselineTimeCount = result.total;
      return result.matches;
    },
    async openNewTimeEntry(ticketId) {
      return (await send('openNewTimeEntry', tabId, { ticketId })).ok;
    },
    async fillTimeEntry(ticketId, entry) {
      status.textContent = `Preparing ${entry.date} ${entry.start}–${entry.end} on ticket #${ticketId}…`;
      this.prepared = await send('prepareTimeDraft', tabId, { ticketId, entry });
    },
    async verifyTimeDraft(ticketId, entry) {
      return (await send('verifyPreparedTime', tabId,
        { ticketId, frameId: this.prepared?.frameId, entry })).verified;
    },
    async saveTimeEntry(ticketId, entry) {
      status.textContent = `Saving ${entry.date} ${entry.start}–${entry.end} on ticket #${ticketId}…`;
      await send('savePreparedTime', tabId,
        { ticketId, frameId: this.prepared?.frameId, entry,
          baselineTimeCount: this.baselineTimeCount });
    },
    async verifyTimeEntry(ticketId, entry) {
      const result = await send('verifySavedTime', tabId,
        { ticketId, entry, baselineTimeCount: this.baselineTimeCount });
      return { verified: result.verified, timeId: result.row?.timeId || null, billable: result.row?.billable || null };
    }
  };

  const result=await executeWithRetries(retry=>executePlan(resumePlan(run.plan,run.evidence||run.result),driver,{
    shouldStop:()=>stopRequested,previous:run.evidence||run.result,
    deferLookup:async row=>{
      if(!options.autoRetry||retry>=options.retryLimit||!canRetryRun({results:[row]}))return false;
      try{await checkBackground(chrome.runtime);return true;}catch{return false;}
    },
    onCheckpoint:async snapshot=>{
      run.evidence=mergeEvidence(run.evidence||run.result,snapshot);
      run.result=snapshot;await saveRun(run);updateReview();
    },
    onProgress:async progress=>{
      mascot.heartbeat();run.progress=progress;updateReview(progress);await saveRun(run);
    }
  }),{
    shouldStop:()=>stopRequested,enabled:options.autoRetry,limit:options.retryLimit,
    beforeRetry:()=>checkBackground(chrome.runtime),
    onRetry:async(count,maximum)=>{
      run.retryCount=count;await saveRun(run);
      status.textContent='Retry '+count+' of '+maximum+' — rechecking saved progress…';
    }
  });
  if(run.contactExceptions?.length)result.contactExceptions=structuredClone(run.contactExceptions);
  if(run.pendingRecoveryLog?.length){result.pendingRecoveryLog=structuredClone(run.pendingRecoveryLog);result.originalFailure=run.pendingOriginalFailure;result.backgroundHealth=run.backgroundHealth;}
  run.evidence=mergeEvidence(run.evidence,result);run.result=result;
  if(!result.ok){
    const stopped=result.results[result.activeIndex]??result.results.at(-1);
    run.diagnostics=(run.diagnostics||[]).concat(diagnostic(stopped.step,stopped.error,stopped.ticketId)).slice(-100);
  }
  run.state=result.ok?'completed':'stopped';await saveRun(run);updateReview();if(!result.ok)mascot.set('stopped');
  output.textContent=JSON.stringify(result,null,2);$('copy-run-result').disabled=false;
  status.textContent=result.ok?'Run saved and verified. Daily Reports are below.':result.userStopped?'Run stopped by you. Saved progress is retained. Resume rechecks saved records.':'Run stopped. Review the stopped ticket and diagnostics before resuming.';
  $('start-run').textContent=result.ok?'Recheck saved run':'Resume stopped run';
  if(result.ok)await chrome.storage.local.remove('popupDraft:week');
  await showReports();mascot.set(result.ok?'completed':'stopped');
  outcome=result.ok?'completed':result.userStopped?'stopped':'failed';
  if(reportResult){const reply={...result};if(result.ok){reply.endOfDays=combinedReports([run]);if(plan.mode==='daily')reply.endOfDay=reply.endOfDays[0];}await reportResult(legacyTicket?{...reply.results?.[0],entry:reply.results?.[0]?.entries?.length===1?reply.results[0].entries[0]:undefined,ok:reply.ok}:reply);}
 }catch(error){outcome='failed';mascot.set('stopped');await recordRunnerFailure(run,error,saveRun,result=>{
   updateReview();
   status.textContent=result.error+(result.checkpointError?' Local progress could not be saved: '+result.checkpointError:'');
   output.textContent=JSON.stringify(result,null,2);$('copy-run-result').disabled=false;
 });}
 finally{
  clearInterval(extensionHeartbeat);
  if(extensionOwner)try{const restored=await chrome.runtime.sendMessage({action:'releaseRunExtensions',...extensionOwner});if(!restored?.ok)throw Error(restored?.error||'Extension restoration failed.');}catch(error){status.textContent+=' '+error.message;outcome='failed';}
  await runSounds.play(outcome,options.sounds);runOptions?.setBusy(false);
  for(const button of stopButtons){button.disabled=true;button.textContent='Stop run';}
  busy=false;$('start-run').disabled=false;$('connectwise-tab').disabled=false;$('refresh-tabs').disabled=false;
  renderContactRecovery();
 }
 });
}
async function main(){
 await recoverInterruptedRuns(navigator.locks,chrome.storage.local);
 let plan;
 if(params.get('source')==='history'){
   const id=params.get('runId');run=(await chrome.storage.local.get('runHistory:'+id))['runHistory:'+id];
   if(!run)throw new Error('Saved run was not found.');plan=run.plan;
 }else if(params.get('source')==='upload'){
   const id=params.get('jobId');if(!/^[0-9a-f-]{36}$/i.test(id||''))throw new Error('Invalid job ID.');
   const key=(params.get('kind')==='ticket'?'ticketJob:':'weeklyJob:')+id;plan=(await chrome.storage.local.get(key))[key]||(await chrome.storage.session.get(key))[key];
 }else{
   const port=Number(params.get('port')),token=params.get('token');
   if(!Number.isSafeInteger(port)||port<1||port>65535||!/^[a-f0-9]{64}$/.test(token||''))throw new Error('The local job address is invalid.');
   const base='http://127.0.0.1:'+port;const response=await fetch(base+'/job?token='+token);if(!response.ok)throw new Error('Local job server returned '+response.status);({plan}=await response.json());
   reportResult=result=>fetch(base+'/result?token='+token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(result)});
 }
 if(plan?.ticket && !plan.tickets){legacyTicket=true;const single=plan;const entries=single.timeEntries||(single.timeEntry?[single.timeEntry]:[]);plan={mode:'ticket',exampleOnly:single.exampleOnly,tickets:[{...single,timeEntries:entries,completedStatus:entries.length&&single.completeAfterTime?single.completedStatus:single.ticket.status}],totalEntries:entries.length};}
 if(!plan||plan.exampleOnly||!Array.isArray(plan.tickets))throw new Error('A validated non-example plan is required.');
 if(!run){await applyTicketOwner(plan);run={id:crypto.randomUUID(),createdAt:new Date().toISOString(),plan,state:'ready',diagnostics:[]};await saveRun(run);if(params.get('source')==='upload'){const stagedKey=(params.get('kind')==='ticket'?'ticketJob:':'weeklyJob:')+params.get('jobId');await chrome.storage.local.remove(stagedKey);await chrome.storage.session.remove(stagedKey);}}
 history.replaceState(null,'',location.pathname+'#source=history&runId='+run.id);
 runOptions=await mountRunOptions(document.querySelector('.run-tab-picker'),chrome.storage.local);
 if(correctPendingHuddles(run.plan,run.evidence||run.result))await saveRun(run);
 mascot.set(run.state==='completed'?'completed':run.state==='ready'?'ready':'stopped');
 showReview(plan);$('start-run').hidden=false;$('start-run').textContent=run.result?'Resume / recheck saved run':'Start reviewed run';
 await refreshTabs();
 status.textContent='Review planned lookups, statuses, time totals, gaps and billing below. AUTO billing remains unknown until read from ConnectWise.';
 if(run.result){output.textContent=JSON.stringify(run.result,null,2);$('copy-run-result').disabled=false;}
 if(run.pendingRecoveryLog?.length)renderPendingLog();
 await showReports();$('start-run').onclick=execute;
 inspectPending().catch(error=>{$('action-health').textContent=error.message;});
 renderContactRecovery();
 if(canDeleteValidatedRun(run)){
  const remove=document.createElement('button');remove.type='button';remove.id='delete-validated-run';remove.textContent='Delete validated run';
  primaryRunButton.insertAdjacentElement('afterend',remove);
  remove.onclick=async()=>{try{
   await deleteValidatedRun(run.id,chrome.storage.local,navigator.locks);
   primaryRunButton.disabled=true;remove.remove();$('connectwise-tab').disabled=true;$('refresh-tabs').disabled=true;
   status.textContent='Validated run deleted. Open the revised JSON or use Undo.';
   const undo=document.createElement('button');undo.type='button';undo.textContent='Undo deletion';
   undo.onclick=async()=>{try{await restoreValidatedRun(run.id,chrome.storage.local,navigator.locks);location.reload();}catch(error){status.textContent=error.message;}};
   primaryRunButton.insertAdjacentElement('afterend',undo);
  }catch(error){status.textContent=error.message;}};
 }
 if(reportResult)await execute();
}
main().catch(async error=>{mascot.set('stopped');status.textContent='Run stopped: '+error.message;output.textContent=JSON.stringify({ok:false,error:error.message},null,2);$('copy-run-result').disabled=false;});

