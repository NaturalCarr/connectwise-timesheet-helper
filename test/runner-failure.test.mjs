import test from 'node:test';
import assert from 'node:assert/strict';
import {recordRunnerFailure} from '../extension/runner-failure.mjs';
const sample=()=>({state:'running',progress:{action:'setTicketStatus'},evidence:{results:[{ticketId:123,entries:[{status:'saved_verified'}]}]},result:{ok:false,results:[{ticketId:123,status:'working_verified',step:'setTicketStatus',entries:[{status:'existing_verified'}]}]},diagnostics:[]});
test('runner failure includes the current error rather than the last checkpoint alone',async()=>{
 const run=sample(),evidence=JSON.stringify(run.evidence),snapshots=[];
 const result=await recordRunnerFailure(run,Error('Background connection interrupted'),async()=>{},r=>snapshots.push(structuredClone(r)));
 assert.equal(result.error,'Background connection interrupted');assert.equal(result.lastStep,'setTicketStatus');assert.equal(result.results[0].entries[0].status,'existing_verified');assert.equal(JSON.stringify(run.evidence),evidence);assert.equal(snapshots.length,1);assert.equal(run.state,'stopped');assert.equal(result.diagnostics.at(-1).message,result.error);
});
test('storage failure cannot hide the original error or disable the copyable result',async()=>{
 const run=sample(),snapshots=[];
 await recordRunnerFailure(run,Error('Status selection stopped'),async()=>{assert.equal(snapshots.length,1);throw Error('QUOTA_BYTES exceeded');},r=>snapshots.push(structuredClone(r)));
 assert.equal(snapshots.length,2);assert.equal(run.result.error,'Status selection stopped');assert.equal(run.result.checkpointError,'QUOTA_BYTES exceeded');assert.equal(run.result.results[0].ticketId,123);
});
test('new failure remains redacted and survives without any prior result',async()=>{
 const run={state:'running'},snapshots=[];
 const result=await recordRunnerFailure(run,Error('Failed https://example.com/private token=secret'),async()=>{},r=>snapshots.push(r));
 assert.deepEqual(result.results,[]);assert.doesNotMatch(result.error,/example.com|secret/);assert.equal(result.lastStep,'runner');
});
