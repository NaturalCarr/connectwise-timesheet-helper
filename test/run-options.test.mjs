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
 const sounds=createRunSounds(Audio);await sounds.arm();await sounds.play('completed');const completed=frequencies.splice(0);await sounds.play('failed');assert.notDeepEqual(frequencies,completed);assert.equal(completed.length,7);frequencies.length=0;await sounds.play('completed',false);await sounds.play('stopped');assert.deepEqual(frequencies,[]);
 assert.equal(await createRunSounds(null).play('failed'),false);
});

test('manual stop cancels retry backoff without another attempt',async()=>{
 let stopped=false,calls=0;
 const result=await executeWithRetries(async()=>{calls++;return failure;},{enabled:true,limit:5,shouldStop:()=>stopped,wait:async()=>{stopped=true;}});
 assert.equal(result.userStopped,true);assert.equal(calls,1);assert.equal(canRetryRun(result),false);
});

test('a Stop request never masks a failed save verification',async()=>{
 const uncertain={ok:false,results:[{step:'verifyTimeEntry',error:'Saved row not verified',entries:[{status:'save_attempted'}]}]};
 const result=await executeWithRetries(async()=>uncertain,{enabled:true,limit:5,shouldStop:()=>true});
 assert.equal(result.userStopped,undefined);assert.equal(result.results[0].entries[0].status,'save_attempted');
});
