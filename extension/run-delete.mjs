import {RUN_LOCK} from './run-health.mjs';

export function canDeleteValidatedRun(run) {
  return Boolean(run?.id && run.state === 'ready' && !run.result && !run.evidence
    && !run.progress && !run.startedAt && !(run.diagnostics?.length));
}

export async function deleteValidatedRun(id, storage, locks) {
  if(typeof id!=='string'||!id.trim())throw new Error('A saved run ID is required.');
  return locks.request(RUN_LOCK,{ifAvailable:true},async lock=>{
    if(!lock)throw new Error('A run is active. Wait for it to finish before deleting a validated run.');
    const key='runHistory:'+id,trash='deletedRun:'+id;
    const run=(await storage.get(key))[key];
    if(run?.id!==id || !canDeleteValidatedRun(run))throw new Error('Only unstarted validated runs can be deleted. Runs with progress or saved evidence are protected.');
    // Store an undo copy before removing the history entry.
    await storage.set({[trash]:{run,deletedAt:new Date().toISOString()}});
    await storage.remove(key);
    return id;
  });
}

export async function restoreValidatedRun(id, storage, locks) {
  return locks.request(RUN_LOCK,{ifAvailable:true},async lock=>{
    if(!lock)throw new Error('A run is active. Wait before restoring a deleted run.');
    const key='runHistory:'+id,trash='deletedRun:'+id;
    const data=await storage.get([key,trash]);
    if(data[key])throw new Error('This run already exists. Nothing was overwritten.');
    if(data[trash]?.run?.id!==id || !canDeleteValidatedRun(data[trash]?.run))throw new Error('No unused validated run is available to restore.');
    await storage.set({[key]:data[trash].run});
    await storage.remove(trash);
  });
}

export async function assertRunAvailable(id, storage) {
  if((await storage.get('hiddenRun:'+id))['hiddenRun:'+id])throw Error('This run was removed from history. Undo deletion before resuming.');
  const key='runHistory:'+id,trash='deletedRun:'+id;
  const data=await storage.get([key,trash]);
  if(!data[key]||data[trash])throw new Error('This validated run was deleted. Open the replacement run from History.');
}

export async function hideHistoryRun(id,storage,locks,health){return locks.request(RUN_LOCK,{ifAvailable:true},async lock=>{if(!lock)throw Error('A run is active. Stop it before removing history.');const h=await health();if(!h?.ok||h.pending)throw Error('Wait for background actions to finish.');const key='runHistory:'+id;const r=(await storage.get(key))[key];if(!r||r.id!==id||r.state==='running')throw Error('Run is missing or still running.');await storage.set({['hiddenRun:'+id]:{id,deletedAt:new Date().toISOString()}});});}
export async function restoreHistoryRun(id,storage,locks){return locks.request(RUN_LOCK,{ifAvailable:true},async lock=>{if(!lock)throw Error('A run is active.');await storage.remove('hiddenRun:'+id);});}
