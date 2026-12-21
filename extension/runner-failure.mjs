import {diagnostic} from './workflow.mjs';

export async function recordRunnerFailure(run,error,save,publish) {
 const failure=diagnostic('runner',error);
 const checkpoint=run.result || {ok:false,results:[]};
 const last=checkpoint.results?.[checkpoint.activeIndex]??checkpoint.results?.at(-1);
 run.state='stopped';
 if(error.backgroundHealth)run.backgroundHealth=structuredClone(error.backgroundHealth);
 run.diagnostics=(run.diagnostics||[]).concat(failure).slice(-100);
 run.result={...checkpoint,ok:false,error:failure.message,failedAt:failure.time,
  helperVersion:failure.helperVersion,lastStep:run.progress?.action || last?.step || 'runner',
  diagnostics:run.diagnostics,backgroundHealth:run.backgroundHealth,pendingRecoveryLog:run.pendingRecoveryLog};
 // Show the actual failure before trying storage: storage can itself be the failure.
 publish(run.result);
 try {await save(run);} catch(storageError) {
  const storageFailure=diagnostic('save-stopped-run',storageError);
  run.diagnostics=run.diagnostics.concat(storageFailure).slice(-100);
  run.result={...run.result,checkpointError:storageFailure.message,diagnostics:run.diagnostics};
  publish(run.result);
 }
 return run.result;
}
