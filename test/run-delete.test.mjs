import test from 'node:test';
import assert from 'node:assert/strict';
import {canDeleteValidatedRun,deleteValidatedRun,restoreValidatedRun,assertRunAvailable} from '../extension/run-delete.mjs';
import {saveRun} from '../extension/workflow.mjs';
import {hideHistoryRun,restoreHistoryRun} from '../extension/run-delete.mjs';
test('history removal retains stopped and uncertain evidence and supports undo',async()=>{
 const run={...ready,state:'stopped',result:{results:[{ticketId:123,status:'save_attempted'}]}};
 const f=fixture(run);await hideHistoryRun('unused',f.storage,f.locks,async()=>({ok:true,pending:0}));
 assert.deepEqual(f.data['runHistory:unused'],run);
 await assert.rejects(assertRunAvailable('unused',f.storage),/removed/);
 const old=globalThis.chrome;globalThis.chrome={storage:{local:f.storage}};
 try{await assert.rejects(saveRun(run),/removed/);}finally{globalThis.chrome=old;}
 await restoreHistoryRun('unused',f.storage,f.locks);await assertRunAvailable('unused',f.storage);
});
test('history removal rejects active actions and stale running records',async()=>{
 const f=fixture({...ready,state:'stopped'});
 await assert.rejects(hideHistoryRun('unused',f.storage,f.locks,async()=>({ok:true,pending:1})),/background/);
 f.data['runHistory:unused'].state='running';
 await assert.rejects(hideHistoryRun('unused',f.storage,f.locks,async()=>({ok:true,pending:0})),/running/);
 assert.equal(f.data['hiddenRun:unused'],undefined);
});
const ready={id:'unused',state:'ready',plan:{tickets:[]},diagnostics:[]};
function fixture(run=ready,busy=false){const data={'runHistory:unused':structuredClone(run)};return {data,storage:{async get(keys){return Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,data[k]]));},async set(values){Object.assign(data,structuredClone(values));},async remove(key){delete data[key];}},locks:{async request(_name,_options,fn){return fn(busy?null:{});}}};}
test('delete unused validation and restore the exact plan without browser writes',async()=>{
 const f=fixture();await deleteValidatedRun('unused',f.storage,f.locks);assert.equal(f.data['runHistory:unused'],undefined);assert.deepEqual(f.data['deletedRun:unused'].run,ready);
 await assert.rejects(assertRunAvailable('unused',f.storage),/deleted/);
 await restoreValidatedRun('unused',f.storage,f.locks);assert.deepEqual(f.data['runHistory:unused'],ready);await assertRunAvailable('unused',f.storage);
});
test('running, stopped, completed, saved and uncertain runs cannot be deleted',async()=>{
 for(const changes of [{state:'running'},{state:'stopped'},{state:'completed'},{result:{results:[]}},{evidence:{results:[]}},{progress:{action:'createTicket'}},{diagnostics:[{message:'Unknown save'}]}]){
  const run={...ready,...changes};assert.equal(canDeleteValidatedRun(run),false);const f=fixture(run);await assert.rejects(deleteValidatedRun('unused',f.storage,f.locks));assert.deepEqual(f.data['runHistory:unused'],run);
 }
});
test('fresh storage and run lock defeat stale ready cards',async()=>{
 const f=fixture();f.data['runHistory:unused'].state='running';await assert.rejects(deleteValidatedRun('unused',f.storage,f.locks));
 const busy=fixture(ready,true);await assert.rejects(deleteValidatedRun('unused',busy.storage,busy.locks),/active/);assert.ok(busy.data['runHistory:unused']);
});
test('a cached runner cannot save itself back into history after deletion',async()=>{
 const f=fixture();await deleteValidatedRun('unused',f.storage,f.locks);
 const old=globalThis.chrome;globalThis.chrome={storage:{local:f.storage}};
 try{await assert.rejects(saveRun(ready),/deleted/);assert.equal(f.data['runHistory:unused'],undefined);}finally{globalThis.chrome=old;}
});
test('failed undo-copy write never removes history and restore never overwrites a run',async()=>{
 const f=fixture();const original=f.storage.set;f.storage.set=async()=>{throw Error('Storage full');};await assert.rejects(deleteValidatedRun('unused',f.storage,f.locks),/Storage full/);assert.ok(f.data['runHistory:unused']);
 f.storage.set=original;await deleteValidatedRun('unused',f.storage,f.locks);f.data['runHistory:unused']={id:'other'};await assert.rejects(restoreValidatedRun('unused',f.storage,f.locks),/already exists/);assert.equal(f.data['runHistory:unused'].id,'other');
});
