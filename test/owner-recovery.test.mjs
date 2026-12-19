import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerRecoveryCandidate,approveOwnerRecovery} from '../extension/owner-recovery.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const sample=()=>({state:'stopped',plan:{tickets:[{ticket:{company:'Example',owner:'Other'},timeEntries:[]}]},result:{ok:false,results:[{ticketId:123,step:'ensureTicketSite',error:'Site Save was attempted once but not confirmed.',entries:[]}]}});
test('owner recovery requires a known stopped ticket and retains original work and failure',()=>{
 const run=sample(),before=structuredClone(run),candidate=ownerRecoveryCandidate(run);
 assert.equal(candidate.requiresValidation,true);
 const next=approveOwnerRecovery(run,candidate,'Example Engineer');
 assert.deepEqual(run,before);assert.deepEqual(next.result,before.result);
 assert.equal(next.plan.tickets[0].ticket.owner,'Example Engineer');assert.equal(next.ownerExceptions[0].requestedOwner,'Other');
});
test('uncertain time saves, unknown identity and unrelated failures cannot use owner recovery',()=>{
 for(const mutate of [r=>r.result.results[0].entries.push({status:'save_attempted'}),r=>r.result.results[0].ticketId=null,r=>r.result.results[0].error='Uncertain save',r=>r.state='running']){const r=sample();mutate(r);assert.equal(ownerRecoveryCandidate(r),null);}
});
test('owner lookup failure offers explicit replacement but never an automatic fallback',()=>{
 const r=sample();Object.assign(r.result.results[0],{step:'ensureTicketOwner',error:'input.cw_ticketOwner: Other choice was not located'});
 const c=ownerRecoveryCandidate(r);assert.equal(c.requiresValidation,false);
 r.result.results[0].ticketId=456;assert.throws(()=>approveOwnerRecovery(r,c,'Example Engineer'),/changed/);
});
test('an attempted owner exception cannot offer another recovery save',()=>{
 const r=sample(),next=approveOwnerRecovery(r,ownerRecoveryCandidate(r),'Example Engineer');
 assert.equal(ownerRecoveryCandidate(next),null);
});
test('explicit quality Owner rejection offers per-ticket recovery; uncertainty alone does not',()=>{
 const r=sample();Object.assign(r.result.results[0],{step:'ensureTicketQuality',error:'Ticket Owner is a required field. Ticket quality Save was rejected.'});
 assert.equal(ownerRecoveryCandidate(r).requiresValidation,true);
 r.result.results[0].error='ConnectWise warned of unsaved changes';assert.equal(ownerRecoveryCandidate(r),null);
});
test('background recovery rechecks configured owner and browser identity before assignment',async()=>{
 const source=readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
 for(const [configured,verified,expected] of [['Changed',true,false],['Example Engineer',false,false],['Example Engineer',true,true]]){
  const calls=[];
  const context={chrome:{runtime:{onMessage:{addListener(){}}},storage:{local:{get:async()=>({'helperSettings:ticketOwner':configured})}}},calls,check:{verified,previousOwner:'(Unassigned)'}};
  const api=runInNewContext(source+`;matchingFrame=async()=>({frameId:0});executeConnectWiseScript=async()=>[{result:check}];ensureTicketOwnerInTab=async message=>{calls.push(message);return {ok:true,verified:true,saved:true};};recoverTicketOwnerInTab;`,context);
  const request={tabId:7,ticketId:123,company:'Example',owner:'Example Engineer',requiresValidation:true};
  if(expected){const result=await api(request);assert.equal(result.verified,true);assert.equal(calls.length,1);}
  else{await assert.rejects(api(request));assert.equal(calls.length,0);}
 }
});
