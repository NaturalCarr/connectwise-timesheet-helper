import test from 'node:test';
import assert from 'node:assert/strict';
import {executePlan} from '../extension/execute-plan.mjs';
import {executeWithRetries,canRetryRun} from '../extension/run-options.mjs';
import {ticketDisplay} from '../extension/run-review.mjs';
import {resumePlan,mergeEvidence} from '../extension/workflow.mjs';
import {ownerRecoveryCandidate} from '../extension/owner-recovery.mjs';

function fixture(){
 const tickets=['First','Second','Third'].map((summary,i)=>({
  recordId:summary,ticket:{summary,company:'Test',owner:'Owner',status:'Working Issue Now'},
  timeEntries:[{date:'2026-10-05',start:'0'+(6+i)+':00',end:'0'+(7+i)+':00'}],completedStatus:'Completed'
 }));
 const plan={tickets},searches=[],saves=[];
 const pass=async()=>true,unexpected=async()=>{throw Error('Unexpected creation');};
 const api={
  findTickets:async({summary})=>{
   searches.push(summary);
   if(summary==='First')throw Error('Search timed out');
   return [{ticketId:summary==='Second'?2:3}];
  },
  createTicket:unexpected,openTicket:pass,ensureTicketOwner:pass,setTicketStatus:pass,verifyTicketStatus:pass,
  findTimeEntries:async()=>[],openNewTimeEntry:pass,fillTimeEntry:pass,verifyTimeDraft:pass,
  saveTimeEntry:async id=>saves.push(id),verifyTimeEntry:async()=>({verified:true})
 };
 const run={plan,state:'ready'};
 const states=()=>tickets.map((_,i)=>ticketDisplay(run,i)[0]);
 async function start(limit){
  run.state='running';
  run.result=await executeWithRetries(retry=>executePlan(resumePlan(plan,run.evidence),api,{
   previous:run.evidence, deferLookup:row=>retry<limit&&canRetryRun({results:[row]}),
   onCheckpoint:snapshot=>{run.result=snapshot;run.evidence=mergeEvidence(run.evidence,snapshot);}
  }),{enabled:!!limit,limit,wait:async()=>{}});
  run.state=run.result.ok?'completed':'stopped';
 }
 return {api,run,states,start,saves,searches};
}

test('exhausted lookup retries stop on the original card and retain later verified tickets',async()=>{
 const {run,states,start,searches,saves}=fixture();
 assert.deepEqual(states(),['ready','ready','ready']);
 await start(2);
 assert.deepEqual(searches,['First','Second','Third','First','First']);
 assert.deepEqual(saves,[2,3]);
 assert.equal(run.result.activeIndex,0);
 assert.deepEqual(states(),['stopped','passed','passed']);
});

test('no deferral without opt-in or on ambiguous search or uncertain creation',async()=>{
 for(const mode of ['off','ambiguous','create']){
  const {api,states,start,searches}=fixture();
  if(mode!=='off')api.findTickets=async({summary})=>{searches.push(summary);return mode==='create'?[]:[{ticketId:1},{ticketId:4}];};
  api.createTicket=async()=>{throw Error('Timed out');};
  await start(mode==='off'?0:2);
  assert.deepEqual(states(),['stopped','queued','queued']);
  assert.deepEqual(searches,['First']);
 }
});

test('resumed work handles a later stop before revisiting an earlier deferred lookup',async()=>{
 const {api,states,start,searches,saves,run}=fixture();
 api.ensureTicketOwner=async id=>{if(id===2)throw Error('Ticket Owner is required');return true;};
 await start(1);
 assert.deepEqual(states(),['deferred','stopped','queued']);
 assert.equal(ownerRecoveryCandidate(run).index,1);
 api.findTickets=async({summary})=>{searches.push(summary);return [{ticketId:summary==='First'?1:3}];};
 api.ensureTicketOwner=async id=>{if(id===1)throw Error('Ticket Owner is required');return true;};
 await start(0);
 assert.equal(ownerRecoveryCandidate(run).index,0);
 assert.deepEqual(states(),['stopped','passed','passed']);
 assert.deepEqual(searches,['First','Second','Third','First']);
 assert.deepEqual(saves,[2,3]);
});
