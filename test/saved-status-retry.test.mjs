import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
async function run({persistent=false,changed=false,count=1}={}){
 let activations=0,contexts=0;const calls=[];
 const chrome={runtime:{onMessage:{addListener(){}}},tabs:{async update(){}},scripting:{async executeScript({func,args}){
  calls.push(func.name);
  if(func.name==='locateTicketOption')return [{result:{found:true}}];
  if(func.name==='activateExactTicketStatus'){activations++;return [{result:{activated:true}}];}
  if(func.name==='inspectSelectedTicketOption')return [{result:{count,pickerOpen:false,displayed:activations>1&&!persistent?'Completed~':'Working Issue Now',verified:activations>1&&!persistent&&count===1}}];
  if(func.name==='verifyTicketStatusRetryContext'){contexts++;assert.equal(args[0],'1776698');if(changed)throw Error('Ticket changed before Status retry. Save was not attempted.');return [{result:{verified:true}}];}
  throw Error('Unexpected action '+func.name);
 }}};
 try{const result=await runInNewContext(source+"\nchooseTicketOptionInTab(7,0,'ticket-status','Completed',1776698)",{chrome,setTimeout:fn=>fn()});return {result,activations,contexts,calls};}
 catch(error){return {error,activations,contexts,calls};}
}
test('saved Status reset retries only the unsaved field and never saves or adds time',async()=>{
 const r=await run();assert.equal(r.result.selected,'Completed~');assert.equal(r.activations,2);assert.equal(r.contexts,1);assert.ok(r.calls.every(name=>!/Save|Time/.test(name)));
});
test('persistent saved Status failure stops after one retry',async()=>{
 const r=await run({persistent:true});assert.match(r.error.message,/did not retain Completed/);assert.equal(r.activations,2);assert.equal(r.contexts,1);
});
test('saved Status recovery stops when ticket identity changed',async()=>{
 const r=await run({changed:true});assert.match(r.error.message,/Ticket changed/);assert.equal(r.activations,1);
});
test('ambiguous Status fields do not trigger recovery',async()=>{
 const r=await run({count:2});assert.match(r.error.message,/visible controls 2/);assert.equal(r.activations,1);assert.equal(r.contexts,0);
});
