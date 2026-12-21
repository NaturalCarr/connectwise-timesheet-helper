import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {planWeek} from '../extension/plan.mjs';
import {executePlan} from '../extension/execute-plan.mjs';
import {resumePlan,reviewPlan} from '../extension/workflow.mjs';

const settings={...JSON.parse(readFileSync(new URL('../ticket-settings.json',import.meta.url))),owner:'Test Engineer'};
const item={statusOnly:true,existingTicketId:123,titleContains:'T-456',site:settings.site,finalStatus:'Completed',timeEntries:[]};
const planFor=changes=>planWeek({schemaVersion:'1.1',startDate:'2026-12-15',endDate:'2026-12-18',items:[{...item,...changes}]},settings);
test('status-only records require an existing ticket, explicit reference and site, and no hours',()=>{
  for(const change of [{statusOnly:false},{statusOnly:'true'},{existingTicketId:null},{titleContains:'Other'},{site:''},
    {finalStatus:'Closed'},{timeEntries:[{}]},{requestor:{}}])assert.throws(()=>planFor(change));
  const plan=planFor();
  assert.equal(plan.totalEntries,0);
  assert.equal(plan.tickets[0].ticket.titleContains,undefined);
  assert.equal(reviewPlan(plan).days.length,0);
  assert.match(reviewPlan(plan).tickets[0].action,/Status only/);
});

test('status-only resumes use the same number, never create or add time and never repeat an uncertain save',async()=>{
  const plan=planFor(), calls=[];
  const driver=new Proxy({
    openTicket:async id=>{calls.push(id);return true;},
    completeExisting:async(id,target)=>{
      calls.push(target.verifyOnly);
      if(!target.verifyOnly)throw Error('lost response');
      return {ticketId:id,status:'Completed',verified:true};
    }
  },{get:(obj,key)=>obj[key]||(()=>{throw Error('Unexpected '+key);})});
  const first=await executePlan(plan,driver);
  assert.equal(first.results[0].completionAttempted,true);
  const second=await executePlan(resumePlan(plan,first),driver,{previous:first});
  assert.equal(second.ok,true);
  assert.deepEqual(calls,[123,false,123,true]);
  assert.deepEqual(second.results[0].entries,[]);
  driver.openTicket=async()=>{throw Error('not found by number');};
  assert.match((await executePlan(plan,driver)).results[0].error,/not found by number/);
});

const source=readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
test('status-only checks ticket context and state, clears recipients, and requires persisted completion',async()=>{
  const state={summary:'IIQ T-456',company:'Example',site:'Here',status:'Working Issue Now'};
  const target={company:'Example',site:'Here',reference:'T-456',verifyOnly:false};
  let saves=0, persist=true;
  const run=runInNewContext(source+`
    connectwiseTab=reloadConnectWiseSafely=async()=>{};
    inspectTicketInTab=async()=>state;
    verifyTicketStatusInTab=async()=>({status:state.status,verified:state.status==='Completed'});
    setTicketStatusInTab=save;completeExistingInTab`,{
      chrome:{runtime:{onMessage:{addListener(){}}}},state,
      save:async args=>{assert.equal(args.forceSave,true);saves++;if(persist)state.status='Completed';return {saved:true};}
    });
  const check=changes=>run({tabId:7,ticketId:123,target:{...target,...changes}});
  for(const changes of [{company:'Other'},{site:'Other'},{reference:'T-45'},{verifyOnly:true}])await assert.rejects(check(changes));
  state.status='Closed';await assert.rejects(check(),/Status changed/);
  state.status='Working Issue Now';assert.equal(saves,0);
  assert.equal((await check()).verified,true);
  assert.equal((await check({verifyOnly:true})).verified,true);
  assert.equal(saves,1);
  persist=false;state.status='Working Issue Now';await assert.rejects(check(),/not verified/);
});
