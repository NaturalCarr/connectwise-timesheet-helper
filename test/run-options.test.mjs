import test from 'node:test';
import assert from 'node:assert/strict';
import {executeWithRetries,canRetryRun,retryLimit,createRunSounds} from '../extension/run-options.mjs';
const failure={ok:false,results:[{step:'findTimeEntries',error:'Timed out waiting for loading',entries:[]}]};
test('five retries means six total attempts, and success stops early',async()=>{
 let calls=0;const retries=[];const result=await executeWithRetries(async()=>{calls++;return failure;},{enabled:true,limit:5,wait:async()=>{},onRetry:async n=>retries.push(n)});
 assert.equal(result.ok,false);assert.equal(calls,6);assert.deepEqual(retries,[1,2,3,4,5]);
 calls=0;await executeWithRetries(async()=>++calls===2?{ok:true}:failure,{enabled:true,limit:5,wait:async()=>{}});assert.equal(calls,2);
 calls=0;await executeWithRetries(async()=>{calls++;return failure;});assert.equal(calls,1);
 for(const value of [0,6,1.5,'bad'])assert.throws(()=>retryLimit(value));
});
test('ambiguous changes and uncertain writes never retry',async()=>{
 for(const stopped of [{step:'createTicket',error:'Timed out'},{step:'setTicketStatus',error:'Timed out'},{step:'verifyTimeEntry',error:'Timed out',entries:[{status:'save_attempted'}]},{step:'findTickets',error:'Multiple matching tickets; review'},{step:'openTicket',error:'No tab with id: 7'}]){
  assert.equal(canRetryRun({ok:false,results:[stopped]}),false);
 }
 let calls=0;await assert.rejects(executeWithRetries(async()=>{calls++;return failure;},{enabled:true,limit:5,beforeRetry:async()=>{throw Error('Background still active');}}),/still active/);assert.equal(calls,1);
});
test('notification chimes differ by outcome, honor mute and tolerate unavailable audio',async()=>{
 const frequencies=[];
 class Audio {state='running';currentTime=0;destination={};async resume(){}createOscillator(){return {frequency:{setValueAtTime:f=>frequencies.push(f)},connect(){},start(){},stop(){}};}createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}}
 const sounds=createRunSounds(Audio);await sounds.arm();await sounds.play('completed');const completed=frequencies.splice(0);await sounds.play('failed');assert.notDeepEqual(frequencies,completed);assert.equal(completed.length,3);frequencies.length=0;await sounds.play('completed',false);assert.deepEqual(frequencies,[]);
 assert.equal(await createRunSounds(null).play('failed'),false);
});
