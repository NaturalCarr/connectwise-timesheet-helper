import { checkBackground, recoverInterruptedRuns } from './run-health.mjs';
import { openPlannedEod } from './planned-eod.mjs';
import { createRunMascot } from './run-mascot.mjs';
import { renderRunReview } from './run-review.mjs';
import { applyTicketOwner } from './owner-settings.mjs';
import { executePlan } from './execute-plan.mjs';
import { chooseConnectWiseTab, mainWorkspaceTab } from './navigation.mjs';
import { allRuns, saveRun, resumePlan, reviewPlan, combinedReports, diagnostic, mergeEvidence, reviewText, correctPendingHuddles } from './workflow.mjs';
import { attachReportEditor } from './report-editor.mjs';
import { recordRunnerFailure } from './runner-failure.mjs';
import {canDeleteValidatedRun,deleteValidatedRun,restoreValidatedRun,assertRunAvailable} from './run-delete.mjs';
import {mountRunOptions,createRunSounds,executeWithRetries} from './run-options.mjs';
import {contactRecoveryCandidate,keepContactInPlan} from './contact-recovery.mjs';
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
$('copy-run-result').onclick=async()=>{try{await navigator.clipboard.writeText(output.textContent);$('copy-run-status').textContent='Results copied.';}catch(e){$('copy-run-status').textContent=e.message;}};
$('copy-diagnostics').innerHTML=copyIcon;
$('copy-diagnostics').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(run?.diagnostics||[],null,2));$('copy-run-status').textContent='Redacted diagnostics copied.';}catch(e){$('copy-run-status').textContent=e.message;}};
async function send(action,tabId,fields={}) {
  mascot.heartbeat();
  let result;
  const waiting=setTimeout(()=>{mascot.set('stopped');status.textContent='Waiting for background action '+action+'. It may still be active. Close runner tabs and reload the extension before resuming; do not start a second run.';},30000);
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
  if(!result?.ok){const error=new Error(result?.error||action+' failed.');if(Number.isSafeInteger(result?.ticketId))error.ticketId=result.ticketId;
    const info=diagnostic(action,error,fields.ticketId||error.ticketId); 
    if(fields.entry)info.entry={date:fields.entry.date,start:fields.entry.start,end:fields.entry.end};
    try{const state=await chrome.runtime.sendMessage({action:'inspectRunDiagnostics',tabId});if(state?.ok)info.controls=state.frames;}catch{}
    run.diagnostics=(run.diagnostics||[]).concat(info).slice(-100);await saveRun(run);throw error;}
  return result;
}
$('preview-json-eod').onclick=async()=>{try{if(run?.plan)await openPlannedEod(run.plan);}catch(error){$('copy-run-status').textContent=error.message;}};
function showReview(plan){$('preview-json-eod').disabled=false;renderRunReview($('review'),plan);}
function renderContactRecovery(){
 $('contact-recovery')?.remove();const candidate=contactRecoveryCandidate(run);
 if(!candidate&&!run?.contactExceptions?.length)return;
 const box=document.createElement('section');box.id='contact-recovery';box.className='notice';box.setAttribute('aria-label','Contact lookup recovery');
 for(const exception of run.contactExceptions||[]){const note=document.createElement('p');note.textContent='Contact exception approved for CW #'+exception.ticketId+': kept '+exception.kept.contact+'. Originally requested: '+(exception.requested.name||exception.requested.email)+'.';box.append(note);}
 if(candidate){
  const note=document.createElement('p');note.textContent='The requested Contact '+(candidate.requestor.name||candidate.requestor.email)+' could not be verified in this Company. You can keep the Contact currently on CW #'+candidate.ticketId+' for this ticket only, or correct the CW contact and Resume normally.';box.append(note);
  const button=document.createElement('button');button.type='button';button.textContent='Keep current Contact and resume';button.disabled=busy;box.append(button);
  button.onclick=async()=>{
   if(busy)return;await runSounds.arm();busy=true;button.disabled=true;primaryRunButton.disabled=true;
   let resume=false;
   try{await navigator.locks.request('connectwise-helper-browser-run',{ifAvailable:true},async lock=>{
    if(!lock)throw Error('Another run is active. Wait for it to finish.');
    await assertRunAvailable(run.id,chrome.storage.local);
    const fresh=(await chrome.storage.local.get('runHistory:'+run.id))['runHistory:'+run.id];
    if(JSON.stringify(contactRecoveryCandidate(fresh))!==JSON.stringify(candidate))throw Error('The stopped contact issue changed. Reopen this saved run.');
    run=fresh;await checkBackground(chrome.runtime);
    const chosen=Number($('connectwise-tab').value);if(!chosen)throw Error('Choose the ConnectWise tab containing this stopped ticket.');
    status.textContent='Verifying the current Contact and closing only its matching contact picker…';
    const kept=await send('keepCurrentTicketContact',chosen,{ticketId:candidate.ticketId,company:candidate.company,requestorEmail:candidate.requestor.email});
    const next=keepContactInPlan(run,candidate,kept);await saveRun(next);run=next;showReview(run.plan);resume=true;
   });}catch(error){status.textContent=error.message;}
   finally{busy=false;primaryRunButton.disabled=false;renderContactRecovery();}
   if(resume)await execute();
  };
 }
 status.insertAdjacentElement('afterend',box);
}
async function showReports(){
 const reports=combinedReports(await allRuns());
 if(!reports.length){$('daily-report').hidden=true;return;}
 for(const report of reports){const key='eodDraft:'+report.date;const saved=(await chrome.storage.local.get(key))[key];
  if(saved)for(const row of report.tickets){const override=saved[row.ticketId];if(override && override.source===JSON.stringify([row.notes,row.nextStep])){row.notes=override.notes;row.nextStep=override.nextStep;}}
 }
 const sources=new Map(combinedReports(await allRuns()).map(r=>[r.date,new Map(r.tickets.map(t=>[t.ticketId,JSON.stringify([t.notes,t.nextStep])]))]));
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
  run.state='running';await saveRun(run);
  const driver = {
    async ensureTicketQuality(ticketId, ticket) {
      return (await send('ensureTicketQuality', tabId, {ticketId,ticket})).verified;
    },
    async recoverResumeDraft(ticketId, entries, creationTicket) {
      return send('recoverResumeDraft', tabId, { ticketId, entries, creationTicket });
    },
    async readTicketSummary(ticketId) {
      return (await send('inspectTicket', tabId, { ticketId })).summary;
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

  const result=await executeWithRetries(()=>executePlan(resumePlan(run.plan,run.evidence||run.result),driver,{shouldStop:()=>stopRequested,previous:run.evidence||run.result,onCheckpoint:async snapshot=>{run.evidence=mergeEvidence(run.evidence||run.result,snapshot);run.result=snapshot;await saveRun(run);},onProgress:async progress=>{
    mascot.heartbeat();run.progress=progress;await saveRun(run);
    const list=$('progress');while(list.children.length<plan.tickets.length)list.append(document.createElement('li'));
    list.children[progress.ticketIndex].textContent=plan.tickets[progress.ticketIndex].ticket.summary+' — '+progress.action+' ('+progress.state+')';
  }}),{shouldStop:()=>stopRequested,enabled:options.autoRetry,limit:options.retryLimit,beforeRetry:async()=>{const health=await checkBackground(chrome.runtime);if(health.pending>0)throw new Error('A background action is still active. Automatic retry stopped.');},onRetry:async(count,maximum)=>{run.retryCount=count;await saveRun(run);status.textContent='Retry '+count+' of '+maximum+' — rechecking saved progress…';}});
  if(run.contactExceptions?.length)result.contactExceptions=structuredClone(run.contactExceptions);
  run.evidence=mergeEvidence(run.evidence,result);run.result=result;if(!result.ok){const stopped=result.results.at(-1);run.diagnostics=(run.diagnostics||[]).concat(diagnostic(stopped.step,stopped.error,stopped.ticketId)).slice(-100);}run.state=result.ok?'completed':'stopped';await saveRun(run);if(!result.ok)mascot.set('stopped');
  output.textContent=JSON.stringify(result,null,2);$('copy-run-result').disabled=false;
  status.textContent=result.ok?'Run saved and verified. Combined Daily Report reports are below.':result.userStopped?'Run stopped by you. Saved progress is retained; Resume rechecks saved records.':'Run stopped. Review results and diagnostics; Resume rechecks saved records.';
  $('start-run').textContent=result.ok?'Recheck saved run':'Resume stopped run';
  if(result.ok)await chrome.storage.local.remove('popupDraft:week');
  await showReports();mascot.set(result.ok?'completed':'stopped');
  outcome=result.ok?'completed':result.userStopped?'stopped':'failed';
  if(reportResult){const reply={...result};if(result.ok){reply.endOfDays=combinedReports([run]);if(plan.mode==='daily')reply.endOfDay=reply.endOfDays[0];}await reportResult(legacyTicket?{...reply.results?.[0],entry:reply.results?.[0]?.entries?.length===1?reply.results[0].entries[0]:undefined,ok:reply.ok}:reply);}
 }catch(error){outcome='failed';mascot.set('stopped');await recordRunnerFailure(run,error,saveRun,result=>{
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
 await showReports();$('start-run').onclick=execute;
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

