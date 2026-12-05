import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {contactRecoveryCandidate,keepContactInPlan} from '../extension/contact-recovery.mjs';
const sample=()=>({state:'stopped',plan:{tickets:[{recordId:'one',ticket:{company:'Example',requestor:{name:'Staff',email:'staff@example.org'},dueDate:'2026-12-16'},timeEntries:[{notes:'Actual work'}]},{ticket:{requestor:{email:'other@example.org'}}}]},result:{ok:false,results:[{ticketId:123,step:'ensureTicketQuality',error:'No unique active CW contact matched the requestor email in this Company.',entries:[]}]},evidence:{results:[{ticketId:123,entries:[]}]}});
test('explicit contact exception changes only the failed ticket requestor and preserves work/evidence',()=>{
 const run=sample(),before=structuredClone(run),candidate=contactRecoveryCandidate(run),next=keepContactInPlan(run,candidate,{verified:true,contact:'IT Admin',email:'it@example.org'});
 assert.deepEqual(run,before);assert.equal(next.plan.tickets[0].ticket.requestor,undefined);assert.equal(next.plan.tickets[0].ticket.dueDate,'2026-12-16');assert.deepEqual(next.plan.tickets[0].timeEntries,run.plan.tickets[0].timeEntries);assert.deepEqual(next.evidence,run.evidence);assert.deepEqual(next.plan.tickets[1],run.plan.tickets[1]);assert.equal(next.contactExceptions[0].requested.email,'staff@example.org');assert.equal(contactRecoveryCandidate(next),null);
});
test('contact exception is unavailable for uncertain saves, changed issues or unrelated failures',()=>{
 for(const change of [r=>r.state='running',r=>r.result.ok=true,r=>r.result.error='An earlier Save is uncertain',r=>r.result.lastStep='saveTimeEntry',r=>r.result.results[0].step='saveTimeEntry',r=>r.result.results[0].error='Ticket quality Save was attempted once but not verified',r=>r.result.results[0].entries.push({status:'save_attempted'})]){const run=sample();change(run);assert.equal(contactRecoveryCandidate(run),null);}
 const run=sample(),candidate=contactRecoveryCandidate(run);run.plan.tickets[0].ticket.requestor.email='changed@example.org';assert.throws(()=>keepContactInPlan(run,candidate,{verified:true,contact:'IT Admin'}),/changed/);
});
const source=readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8');
test('keeping current contact closes only its picker with Escape and never saves',async()=>{
 let picker=true;const keys=[];
 const context={setTimeout:fn=>fn(),connectwiseTab:async()=>{},inspectTicketFrame(){},matchingFrame:async()=>({frameId:0}),attachConnectWiseDebugger:async()=>null,chrome:{tabs:{async update(){}},debugger:{async sendCommand(_target,_command,args){keys.push(args.key);picker=false;},async detach(){}}},executeConnectWiseScript:async()=>[{result:{contact:'IT Admin',email:'it@example.org',picker}}]};
 const run=runInNewContext(source+';keepCurrentTicketContactInTab',context);const result=await run({tabId:7,ticketId:123,company:'Example',requestorEmail:'staff@example.org'});assert.equal(result.verified,true);assert.deepEqual(keys,['Escape','Escape']);
});
test('a changed contact after closing is not certified',async()=>{
 let count=0;const context={setTimeout:fn=>fn(),connectwiseTab:async()=>{},inspectTicketFrame(){},matchingFrame:async()=>({frameId:0}),executeConnectWiseScript:async()=>[{result:{contact:++count===1?'IT Admin':'Changed Contact',email:'it@example.org',picker:false}}]};
 await assert.rejects(runInNewContext(source+';keepCurrentTicketContactInTab',context)({tabId:7,ticketId:123,company:'Example'}),/changed/);
});
