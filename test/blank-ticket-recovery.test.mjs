import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../extension/blank-ticket-recovery.js',import.meta.url),'utf8');
function fixture({verified=true,editor=false,otherDialog=false}={}){
 const actions=[];let discarded=false;
 const ctx={setTimeout:fn=>fn(),executeConnectWiseScript:async({args})=>{if(args[1]){actions.push(args[1]);discarded=true;return [{result:{discarded:true}}];}return [{frameId:0,result:discarded?{draft:false}:{draft:true,verified,prompt:1,dialogs:1}},...(editor||otherDialog?[{frameId:2,result:{editorText:editor,dialogs:otherDialog?1:0}}]:[])];}};
 const recover=runInNewContext(source+';recoverBlankTicketInTab',ctx);return {actions,run:()=>recover(7,{company:'Example'})};
}
test('blank creation recovery uses only discard and rechecks the closed surface',async()=>{const f=fixture();assert.equal((await f.run()).recovered,true);assert.deepEqual(f.actions,['discard']);});
for(const [name,options] of [['changed defaults',{verified:false}],['rich notes in another frame',{editor:true}],['another dialog',{otherDialog:true}]])test('blank creation recovery preserves '+name,async()=>{const f=fixture(options);await assert.rejects(f.run());assert.deepEqual(f.actions,[]);});
