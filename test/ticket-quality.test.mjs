import test from 'node:test';
import assert from 'node:assert/strict';
import {ticketQuality} from '../extension/ticket-quality.mjs';
import {planTicket,planDay} from '../extension/plan.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const settings={company:'Example',site:'Example',contact:'IT',board:'Service',status:'Working Issue Now',completedStatus:'Completed',type:'Question',subtype:'Info',owner:'Tech',priority:'Medium',agreement:'Support',source:'Internal'};
const classification={board:'Other Board',type:'Incident',subtype:'Computer Issues',item:'Power Supply'};
test('quality fields survive ticket and daily planning without guessing a deadline',()=>{
 const item={issue:'Actual work',requestor:{name:'Staff Name',email:' Staff@Example.org '},dueDate:'2026-12-08',classification};
 const ticket=planTicket(item,settings).ticket;assert.equal(ticket.requestor.email,'staff@example.org');assert.equal(ticket.board,classification.board);assert.equal(ticket.type,classification.type);assert.deepEqual(ticket.classification,classification);
 const daily=planDay({date:'2026-12-02',items:[{...item,timeEntries:[{date:'2026-12-02',start:'08:00',end:'08:20',notes:'Actual work',workType:'Onsite Support',workRole:'Onsite Engineer',billable:'AUTO'}]}]},settings);
 assert.equal(daily.tickets[0].ticket.dueDate,'2026-12-08');assert.deepEqual(ticketQuality({}),{});
});
test('reject incomplete dependencies, name-only matches and invented/invalid dates',()=>{
 for(const value of [{requestor:{name:'Staff'}},{requestor:{email:'bad'}},{dueDate:'2026-02-30'},{dueDate:'tomorrow'},{classification:{board:'A',type:'B',item:'C'}}])assert.throws(()=>ticketQuality(value));
});
const source=readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8');

test('contact readiness waits before search and saves once only after exact match',async()=>{
 const calls=[];let readyChecks=0,selected=false;
 const context={setTimeout:fn=>fn(),connectwiseTab:async()=>{},inspectTicketFrame(){},verifyTicketStatus(){},clearStatusEmailRecipients(){},
 matchingFrame:async()=>({frameId:0,state:{status:'Working Issue Now'}}),trustedTicketSave:async()=>calls.push('save'),reloadConnectWiseSafely:async()=>calls.push('reload'),
 executeConnectWiseScript:async({func,args})=>{
  if(func.name==='inspectTicketQuality')return [{result:{valid:true,verified:selected,mismatches:selected?[]:['requestor']}}];
  if(func.name==='verifyTicketStatus')return [{result:{verified:true}}];
  if(func.name==='contactEmailPickerStep'){
   const action=args[3];calls.push(action);
   if(action==='ready')return [{result:{ready:++readyChecks>=3,waiting:readyChecks<3}}];
   if(action==='search'){assert.equal(readyChecks,3);return [{result:{searched:true}}];}
   if(action==='select'){selected=true;return [{result:{selected:true}}];}
   return [{result:action==='open'?{opened:true}:{ready:true}}];
  }
  return [{result:true}];
 }};
 const result=await runInNewContext(source+';ensureTicketQualityInTab',context)({tabId:7,ticketId:123,ticket:{company:'Example',requestor:{email:'staff@example.org'}}});
 assert.equal(result.verified,true);assert.deepEqual(calls,['open','ready','ready','ready','search','read','select','save','reload']);
});

test('Contact readiness timeout preserves control counts and never searches or saves',async()=>{
 const calls=[];const context={setTimeout:fn=>fn(),connectwiseTab:async()=>{},inspectTicketFrame(){},matchingFrame:async()=>({frameId:0,state:{status:'Working Issue Now'}}),trustedTicketSave:async()=>calls.push('save'),
 executeConnectWiseScript:async({func,args})=>{
  if(func.name==='inspectTicketQuality')return [{result:{valid:true,verified:false,mismatches:['requestor']}}];
  if(func.name==='contactEmailPickerStep'){calls.push(args[3]);return [{result:{waiting:true,ready:false,diagnostics:{contactWindows:0,globalEmailFields:1,visibleGlobalEmailFields:0}}}];}
  return [{result:true}];
 }};
 await assert.rejects(runInNewContext(source+';ensureTicketQualityInTab',context)({tabId:7,ticketId:123,ticket:{company:'Example',requestor:{email:'staff@example.org'}}}),/did not become visible.*contactWindows.*No Save/);
 assert.equal(calls.filter(a=>a==='open').length,1);assert.equal(calls.includes('search'),false);assert.equal(calls.includes('save'),false);
});
test('dependent dropdown order is Board then Type then Subtype then Item, followed by one save and reload',async()=>{
 const calls=[];let verified=false;
 const context={setTimeout:fn=>fn(),connectwiseTab:async()=>{},inspectTicketFrame(){},verifyTicketStatus(){},clearStatusEmailRecipients(){},
 matchingFrame:async()=>({frameId:0,state:{status:'Working Issue Now'}}),
 chooseTicketOptionInTab:async(_tab,_frame,selector)=>{calls.push(selector);if(selector==='input.cw_item')verified=true;},
 trustedTicketSave:async()=>{calls.push('save');verified=true;},reloadConnectWiseSafely:async()=>calls.push('reload'),
 executeConnectWiseScript:async({func})=>[{result:func.name==='inspectTicketQuality'?{valid:true,verified,mismatches:verified?[]:['board']}:func.name==='verifyTicketStatus'?{verified:true}:true}]};
 const run=runInNewContext(source+';ensureTicketQualityInTab',context);
 await run({tabId:7,ticketId:123,ticket:{company:'Example',classification}});
 assert.deepEqual(calls,['input.cw_serviceBoard','input.cw_type','input.cw_subType','input.cw_item','save','reload']);
});
test('unavailable dependent option stops before save',async()=>{
 const calls=[];const context={setTimeout:fn=>fn(),connectwiseTab:async()=>{},inspectTicketFrame(){},matchingFrame:async()=>({frameId:0,state:{status:'Working Issue Now'}}),
 chooseTicketOptionInTab:async(_tab,_frame,selector)=>{calls.push(selector);if(selector==='input.cw_subType')throw Error('No exact subtype');},
 executeConnectWiseScript:async({func})=>[{result:func.name==='inspectTicketQuality'?{valid:true,verified:false,mismatches:['board']}:true}],trustedTicketSave:async()=>calls.push('save')};
 await assert.rejects(runInNewContext(source+';ensureTicketQualityInTab',context)({tabId:7,ticketId:123,ticket:{company:'Example',classification}}),/No exact subtype/);
 assert.equal(calls.includes('save'),false);assert.equal(calls.includes('input.cw_item'),false);
});
