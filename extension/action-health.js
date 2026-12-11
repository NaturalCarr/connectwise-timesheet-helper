// A pending write is never released just because its caller disappeared.
var cwActionRecords = new Map();
var cwLastAction = null;
var cwActionSequence = 0;
var cwActiveAction = null;
async function cwActionCheckpoint(protect=false) {
  const record=cwActiveAction;if(!record)return;
  if(record.cancelRequestedAt&&!record.writeProtected){const error=Error('Action cancelled before Save. Draft changes remain for review.');error.userStopped=true;throw error;}
  if(protect&&!record.writeProtected){record.writeProtected=true;record.lastConfirmedStep='Save boundary reached; cancellation waits for verification';await cwActionJournal(record);}
}
async function cwCancelAction(id) {
  const record=cwActionRecords.get(id);
  if(!record)return {ok:false,error:'Action finished. Refresh action details.'};
  record.cancelRequestedAt=Date.now();await cwActionJournal(record);
  return {ok:true,deferred:!!record.writeProtected};
}
async function cwActionHealth() {
  const now = Date.now();
  const records = await Promise.all([...cwActionRecords.values()].map(async record => {
    let ownerPresent = null;
    if (record.ownerTabId) try { const tab=await chrome.tabs.get(record.ownerTabId); ownerPresent = tab.url?.split(/[?#]/)[0] === record.ownerUrl; } catch {ownerPresent=false;}
    const ageMs = now - record.startedAt;
    return {...record, ageMs, ownerPresent,
      state: record.phase === 'queued' ? 'queued' : ownerPresent===false ? 'caller-closed' : ageMs >= 30000 ? 'possibly-stalled' : 'active'};
  }));
  const persisted = (await chrome.storage.local.get('pendingActionJournal')).pendingActionJournal;
  return {ok:true,pending:connectwisePending,action:connectwiseCurrentAction,actions:records,
    lastAction:cwLastAction || persisted || null,
    interrupted:!records.length && persisted?.phase !== 'finished' && persisted?.phase !== 'failed' ? persisted || null : null};
}
async function cwActionJournal(record) {
  await chrome.storage.local.set({pendingActionJournal:{...record}});
}
