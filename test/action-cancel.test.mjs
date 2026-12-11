import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../extension/action-health.js',import.meta.url),'utf8');
function fixture(){const journal=[];const api=runInNewContext(source+';({records:cwActionRecords,cancel:cwCancelAction,checkpoint:cwActionCheckpoint,activate:r=>cwActiveAction=r})',{chrome:{storage:{local:{set:async v=>journal.push(structuredClone(v))}}}});return {api,journal};}
test('cancel interrupts a read checkpoint without clearing the action',async()=>{
 const {api,journal}=fixture(),r={id:1,phase:'running'};api.records.set(1,r);api.activate(r);
 assert.equal((await api.cancel(1)).ok,true);assert.equal(api.records.size,1);assert.equal(journal.length,1);
 await assert.rejects(api.checkpoint(),e=>e.userStopped===true);
 assert.equal((await api.cancel(2)).ok,false);
});
test('save boundary journals protection and defers cancellation through verification',async()=>{
 const {api,journal}=fixture(),r={id:1,phase:'running'};api.records.set(1,r);api.activate(r);
 await api.checkpoint(true);assert.equal(journal[0].pendingActionJournal.writeProtected,true);
 assert.equal((await api.cancel(1)).deferred,true);await api.checkpoint();assert.equal(api.records.size,1);
});
