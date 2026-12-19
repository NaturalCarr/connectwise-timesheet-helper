import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8');
const ticket={company:'Example',site:'Elementary',requestor:{email:'staff@example.org'}};
const signature=JSON.stringify({ticketId:123,ticket});
function fixture({verified=true,reloadError=null,pending=null}={}){
 const calls=[],storage={};if(pending)storage['uncertainQualitySave:123']=pending;
 const page={};
 const ctx={setTimeout:fn=>fn(),connectwiseTab:async()=>{},inspectTicketFrame(){},
  matchingFrame:async()=>{calls.push('identity');return{frameId:0,state:{status:'Working Issue Now'}};},
  reloadConnectWiseSafely:async()=>{calls.push('reload');if(reloadError)throw Error(reloadError);delete page.__cwQualitySave;},
  trustedTicketSave:async()=>{throw Error('Recovery must never Save');},
  chrome:{storage:{local:{get:async key=>({[key]:storage[key]}),set:async values=>Object.assign(storage,values),remove:async key=>{delete storage[key];}}}},
  executeConnectWiseScript:async({func,args=[]})=>{
   if(func.name==='inspectTicketQuality'){calls.push(['read',args[1]]);return[{result:{valid:true,verified,mismatches:verified?[]:['requestor']}}];}
   return [{result:runInNewContext('('+func.toString()+')(...args)',{globalThis:page,args})}];
  }};
 return {calls,storage,page,ctx,run:runInNewContext(source+';ensureTicketQualityInTab',ctx)};
}
test('persisted uncertain quality Save reloads and verifies without another Save',async()=>{
 const expected={...ticket,emailOverride:{contact:'IT Admin',email:ticket.requestor.email}};
 const f=fixture({pending:{signature,ticketId:123,ticket:expected,contactFallback:{selected:{name:'IT Admin'}}}});
 const result=await f.run({tabId:7,ticketId:123,ticket});
 assert.equal(result.recoveredAfterReload,true);assert.equal(result.contactFallback.status,'saved_verified');
 assert.equal(f.calls.filter(x=>x==='reload').length,1);assert.equal(f.storage['uncertainQualitySave:123'],undefined);
 assert.deepEqual(f.calls.filter(Array.isArray).at(-1)[1],expected);
});
test('persisted mismatches retain no-repeat guard even when page guard was lost',async()=>{
 const pending={signature,ticketId:123,ticket};const f=fixture({verified:false,pending});
 await assert.rejects(f.run({tabId:7,ticketId:123,ticket}),/remains unverified.*No repeat Save/);
 assert.equal(f.storage['uncertainQualitySave:123'],pending);
});
test('unsaved changes block reload without discarding or clearing evidence',async()=>{
 const pending={signature,ticketId:123,ticket};const f=fixture({pending,reloadError:'Unsaved changes: reload cancelled'});
 await assert.rejects(f.run({tabId:7,ticketId:123,ticket}),/reload cancelled/);assert.equal(f.storage['uncertainQualitySave:123'],pending);
});
test('changed work signature never reloads or bypasses uncertain write guard',async()=>{
 const f=fixture({pending:{signature:'another plan',ticketId:123,ticket}});
 await assert.rejects(f.run({tabId:7,ticketId:123,ticket}),/does not match/);assert.equal(f.calls.includes('reload'),false);
});
test('legacy page guard retains the journaled fallback Contact and original Email',async()=>{
 const f=fixture();f.page.__cwQualitySave=signature;
 const previousFallback={ticketId:123,company:ticket.company,site:ticket.site,requested:ticket.requestor,selected:{name:'IT Admin'},mode:'email_only',reason:'confirmed_empty_email_search',ticketEmail:ticket.requestor.email};
 const result=await f.run({tabId:7,ticketId:123,ticket,previousFallback});assert.equal(result.verified,true);
 assert.equal(f.calls.filter(Array.isArray).at(-1)[1].emailOverride.contact,'IT Admin');
});
test('legacy fallback with another requestor cannot authorize recovery',async()=>{
 const f=fixture();f.page.__cwQualitySave=signature;
 await assert.rejects(f.run({tabId:7,ticketId:123,ticket,previousFallback:{ticketId:999}}),/does not match/);
 assert.equal(f.calls.includes('reload'),false);
});
test('saved run uncertainty survives losing the legacy page guard',async()=>{
 const f=fixture();
 const result=await f.run({tabId:7,ticketId:123,ticket,qualitySaveUncertain:true});
 assert.equal(result.recoveredAfterReload,true);assert.equal(f.calls.filter(x=>x==='reload').length,1);
});
test('missing Owner rejection is reported before reload and never invokes owner Save automatically',async()=>{
 const pending={signature,ticketId:123,ticket};const f=fixture({pending});
 f.ctx.inspectOwnerRecovery=function inspectOwnerRecovery(){};
 f.ctx.ensureTicketOwnerInTab=async()=>{throw Error('No automatic recovery Save');};
 const execute=f.ctx.executeConnectWiseScript;
 f.ctx.executeConnectWiseScript=async options=>options.func.name==='inspectOwnerRecovery'?[{result:{verified:true,ownerRequired:true}}]:execute(options);
 await assert.rejects(f.run({tabId:7,ticketId:123,ticket}),/Ticket Owner is a required field.*Save was rejected/);
 assert.equal(f.calls.includes('reload'),false);assert.equal(f.storage['uncertainQualitySave:123'],pending);
});
test('fresh quality workflow verifies Owner before any quality edits',async()=>{
 const f=fixture();let ownerVerified=false;
 f.ctx.ensureTicketOwnerInTab=async()=>{ownerVerified=true;return{verified:true};};
 const result=await f.run({tabId:7,ticketId:123,ticket:{...ticket,owner:'Engineer'}});
 assert.equal(ownerVerified,true);assert.equal(result.alreadySet,true);
});
test('unconfirmed initial Save reloads once and verifies without sending Save twice',async()=>{
 let reads=0,saves=0,reloads=0;
 const storage={},page={};
 const ctx={setTimeout:fn=>fn(),connectwiseTab:async()=>{},inspectTicketFrame(){},verifyTicketStatus(){},clearStatusEmailRecipients(){},
 matchingFrame:async()=>({frameId:0,state:{status:'Working Issue Now'}}),
 trustedTicketText:async()=>{},trustedTicketSave:async()=>{saves++;},reloadConnectWiseSafely:async()=>{reloads++;delete page.__cwQualitySave;},
 chrome:{storage:{local:{get:async k=>({[k]:storage[k]}),set:async v=>Object.assign(storage,v),remove:async k=>{delete storage[k];}}}},
 executeConnectWiseScript:async({func,args=[]})=>{
  if(func.name==='inspectTicketQuality')return[{result:{valid:true,verified:++reads>2,mismatches:reads>2?[]:['dueDate']}}];
  if(func.name==='verifyTicketStatus')return[{result:{verified:false}}];
  if(func.name==='clearStatusEmailRecipients')return[{result:true}];
  return[{result:runInNewContext('('+func.toString()+')(...args)',{globalThis:page,args})}];
 }};
 const result=await runInNewContext(source+';ensureTicketQualityInTab',ctx)({tabId:7,ticketId:123,ticket:{company:'Example',dueDate:'2026-12-16'}});
 assert.equal(result.verified,true);assert.equal(saves,1);assert.equal(reloads,1);assert.equal(storage['uncertainQualitySave:123'],undefined);
});
