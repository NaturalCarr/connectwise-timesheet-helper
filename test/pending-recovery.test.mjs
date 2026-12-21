import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {reconcilePendingRun,describeHealth} from '../extension/pending-recovery.mjs';
const sample=()=>({plan:{tickets:[{recordId:'one',ticket:{summary:'Example - DITL'},timeEntries:[]}]},result:{results:[{recordId:'one',step:'createTicket',entries:[]}]}});
test('pending recovery never navigates or repeats a write while any action is pending',async()=>{
 const calls=[];const run=sample(),before=structuredClone(run);
 await assert.rejects(reconcilePendingRun(run,7,{health:async()=>({pending:1,actions:[{action:'createTicket',phase:'running',state:'caller-closed'}]}),recoverDraft:()=>calls.push('draft')},async()=>{}),/still executing/);
 assert.deepEqual(calls,[]);assert.deepEqual(run,before);
});
test('creation recovery checks draft before duplicate lookup and never creates',async()=>{
 for(const matches of [[],[{ticketId:123}]]){
  const calls=[],run=sample(),before=structuredClone(run);
  const result=await reconcilePendingRun(run,7,{health:async()=>({pending:0}),recoverDraft:async(id,fields)=>{calls.push('draft');assert.equal(fields.creationTicket.summary,'Example - DITL');},findTickets:async()=>{calls.push('lookup');return matches;}},async()=>{});
  assert.equal(result.verified,true);assert.deepEqual(calls,['draft','lookup']);assert.deepEqual(run,before);
 }
});
test('ambiguous duplicates and unknown drafts block recovery',async()=>{
 const base={health:async()=>({pending:0}),recoverDraft:async()=>{},findTickets:async()=>[{ticketId:1},{ticketId:2}]};
 await assert.rejects(reconcilePendingRun(sample(),7,base,async()=>{}),/Multiple matching/);
 let searched=false;await assert.rejects(reconcilePendingRun(sample(),7,{...base,recoverDraft:async()=>{throw Error('Unknown draft');},findTickets:async()=>{searched=true;}},async()=>{}),/Unknown draft/);assert.equal(searched,false);
});
test('known stopped tickets verify identity without title lookup and retain evidence',async()=>{
 const run=sample();run.result.results[0].ticketId=123;run.result.results[0].step='saveTimeEntry';
 const before=structuredClone(run);let opened=false;
 const result=await reconcilePendingRun(run,8,{health:async()=>({pending:0}),recoverDraft:async(id,f)=>assert.equal(f.creationTicket,null),openTicket:async(id,f)=>{opened=true;assert.equal(f.ticketId,123);return true;}},async()=>{});
 assert.equal(opened,true);assert.equal(result.ticketId,123);assert.deepEqual(run,before);
});
test('health distinguishes stalled, closed caller and restarted background without dropping work',async()=>{
 const source=readFileSync(new URL('../extension/action-health.js',import.meta.url),'utf8');
 const context={Date,Promise,connectwisePending:1,connectwiseCurrentAction:'createTicket',chrome:{tabs:{get:async()=>({url:'runner'})},storage:{local:{get:async()=>({pendingActionJournal:{action:'createTicket',phase:'running'}})}}}};
 const api=runInNewContext(source+';({health:cwActionHealth,records:cwActionRecords})',context);
 api.records.set(1,{id:1,action:'createTicket',ownerTabId:7,ownerUrl:'runner',phase:'running',startedAt:Date.now()-60000});
 assert.equal((await api.health()).actions[0].state,'possibly-stalled');
 context.chrome.tabs.get=async()=>{throw Error('No tab');};assert.equal((await api.health()).actions[0].state,'caller-closed');assert.equal(api.records.size,1);
 api.records.clear();context.connectwisePending=0;assert.equal((await api.health()).interrupted.action,'createTicket');
 assert.match(describeHealth({actions:[{action:'createTicket',ticketId:123,lastConfirmedStep:'started',state:'possibly-stalled'}]}),/CW #123.*started.*possibly-stalled/);
});
test('background journals before dispatch and health stays available while a write is pending',async()=>{
 let listener,release,started=false;const journal=[];
 const source=readFileSync(new URL('../extension/action-health.js',import.meta.url),'utf8')+'\n'+readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
 const context={chrome:{runtime:{onMessage:{addListener:fn=>listener=fn}},tabs:{get:async()=>({url:'chrome-extension://example/runner.html#secret'})},storage:{local:{set:async value=>journal.push(structuredClone(value.pendingActionJournal)),get:async()=>({pendingActionJournal:journal.at(-1)})}}},write:async()=>{assert.equal(journal[0].phase,'running');started=true;return new Promise(resolve=>release=()=>resolve({ok:true,ticketId:123}));}};
 runInNewContext(source+';beginBackgroundInput=async()=>{};createTicketInTab=write;',context);
 const reply=new Promise(resolve=>listener({action:'createTicket',tabId:7,ticket:{summary:'Example - DITL'}},{tab:{id:9,url:'chrome-extension://example/runner.html#secret'}},resolve));
 for(let i=0;!started && i<100;i++)await new Promise(resolve=>setImmediate(resolve));
 assert.ok(started,'Mocked action failed to start');
 const health=await new Promise(resolve=>listener({action:'helperHealth'},{},resolve));
 assert.equal(health.pending,1);assert.equal(health.actions[0].action,'createTicket');assert.equal(health.actions[0].ownerPresent,true);assert.doesNotMatch(JSON.stringify(health),/secret/);
 release();assert.equal((await reply).ticketId,123);
 const idle=await new Promise(resolve=>listener({action:'helperHealth'},{},resolve));assert.equal(idle.pending,0);assert.equal(journal.at(-1).phase,'finished');
});
test('a failed pre-dispatch journal blocks the browser action',async()=>{
 let listener,writes=0;const source=readFileSync(new URL('../extension/action-health.js',import.meta.url),'utf8')+'\n'+readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
 runInNewContext(source+';createTicketInTab=write;',{chrome:{runtime:{onMessage:{addListener:fn=>listener=fn}},storage:{local:{set:async()=>{throw Error('Storage unavailable');}}}},write:async()=>{writes++;}});
 const result=await new Promise(resolve=>listener({action:'createTicket',tabId:7},{},resolve));assert.equal(result.ok,false);assert.match(result.error,/Storage unavailable/);assert.equal(writes,0);
});
