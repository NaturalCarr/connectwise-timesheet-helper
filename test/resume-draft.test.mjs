import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
const entry={date:'2026-12-01',start:'11:01',end:'11:41',notes:'Actual work'};
function fixture({prompt=1,match=true,dialogs=1,changed=false,otherFrame=false}={}){
 const calls=[];let left=false,discarded=false,checks=0;
 const ctx={chrome:{runtime:{onMessage:{addListener(){}}}},setTimeout:fn=>fn(),clearTimeout,
  script:async({func,args})=>{
   calls.push([func.name,args]);
   if(func.name==='verifyCompleteTimeDraft')return [{frameId:0,result:{verified:match&&!(changed&&checks++>0)}}];
   if(args?.[0]==='leave'){left=true;return [{frameId:0,result:{leaving:true}}];}
   if(args?.[0]==='discard'){discarded=true;return [{frameId:0,result:{discarded:true}}];}
   const result={draft:!discarded,prompt:discarded?0:(left?1:prompt),dialogs:discarded?0:(left?1:dialogs)};
   return [{frameId:0,result},...(otherFrame?[{frameId:2,result:{draft:true}}]:[])];
  }};
 const recover=runInNewContext(source+';connectwiseTab=async()=>{};executeConnectWiseScript=script;recoverResumeDraftInTab',ctx);
 return {calls,run:(ticketId=123)=>recover({tabId:7,ticketId,entries:[entry]})};
}
test('Resume discards only the exact known time draft, never saves',async()=>{
 const f=fixture();assert.equal((await f.run()).recovered,true);
 assert.equal(f.calls.filter(c=>c[1]?.[0]==='discard').length,1);
 assert.equal(f.calls.filter(c=>c[0]==='verifyCompleteTimeDraft').length,2);
});
test('Resume opens the known draft navigation prompt before discarding',async()=>{
 const f=fixture({prompt:0,dialogs:0});await f.run();
 assert.ok(f.calls.some(c=>c[1]?.[0]==='leave'));assert.ok(f.calls.some(c=>c[1]?.[0]==='discard'));
});
for(const [name,options,id] of [['different draft',{match:false},123],['unknown dialog',{prompt:0},123],['changed draft',{changed:true},123],['multiple frames',{otherFrame:true},123],['unknown ticket',{},null]]){
 test(`Resume preserves ${name}`,async()=>{const f=fixture(options);await assert.rejects(f.run(id));assert.equal(f.calls.some(c=>c[1]?.[0]==='discard'),false);});
}
