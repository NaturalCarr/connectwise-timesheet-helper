import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../extension/extension-pause.js',import.meta.url),'utf8');
function fixture(){
 const data={runExtensionPause:{enabled:true,ids:['self','selected','disabled','managed','unselected']}},extensions=new Map([
  ['self',{id:'self',type:'extension',enabled:true}],['selected',{id:'selected',type:'extension',enabled:true}],['disabled',{id:'disabled',type:'extension',enabled:false}],['managed',{id:'managed',type:'extension',enabled:true,mayDisable:false}],['unselected',{id:'unselected',type:'theme',enabled:true}]
 ]);const calls=[],events={};let now=1000,failDisable=false,failRestore=false;
 const chrome={runtime:{id:'self',getURL:path=>'chrome-extension://self/'+path,onStartup:{addListener:fn=>events.startup=fn},onInstalled:{addListener:fn=>events.installed=fn}},tabs:{async get(){return {url:'chrome-extension://self/runner.html'};},onRemoved:{addListener:fn=>events.removed=fn}},permissions:{async contains(){return true;}},storage:{local:{async get(key){return {[key]:structuredClone(data[key])};},async set(values){Object.assign(data,structuredClone(values));},async remove(key){delete data[key];}}},alarms:{async create(){},async clear(){},onAlarm:{addListener:fn=>events.alarm=fn}},management:{async getAll(){return [...extensions.values()];},async get(id){if(!extensions.has(id))throw Error('Extension not found');return extensions.get(id);},async setEnabled(id,value){calls.push([id,value]);if(!value&&failDisable)throw Error('Disable failed');if(value&&failRestore)throw Error('Restore failed');extensions.get(id).enabled=value;}}};
 const api=runInNewContext(source+';({pause:pauseRunExtensionsInBackground,renew:renewRunExtensionsInBackground,release:releaseRunExtensionsInBackground,restore:restorePausedExtensions})',{chrome,Date:{now:()=>now}});
 return {api,data,calls,extensions,events,chrome,advance(){now+=130000;},failDisable(){failDisable=true;},failRestore(value){failRestore=value;}};
}
test('only selected enabled ordinary extensions pause; original disabled and helper stay unchanged',async()=>{
 const f=fixture();await f.api.pause({runId:'r',ownerTabId:7});assert.deepEqual(f.calls,[['selected',false]]);await f.api.release({runId:'r',ownerTabId:7});assert.deepEqual(f.calls,[['selected',false],['selected',true]]);assert.equal(f.extensions.get('disabled').enabled,false);assert.equal(f.data.extensionPauseLease,undefined);
});
test('expired leases restore after a crash and heartbeat keeps a live lease valid',async()=>{
 const f=fixture();await f.api.pause({runId:'r',ownerTabId:7});await f.api.restore();assert.equal(f.extensions.get('selected').enabled,false);f.advance();await f.api.renew({runId:'r',ownerTabId:7});await f.api.restore();assert.equal(f.extensions.get('selected').enabled,false);f.advance();await f.api.restore();assert.equal(f.extensions.get('selected').enabled,true);
});
test('run tab closure restores extensions and another run cannot release its lease',async()=>{
 const f=fixture();await f.api.pause({runId:'r',ownerTabId:7});await assert.rejects(f.api.release({runId:'other',ownerTabId:8}),/another run/);await f.events.removed(7);assert.equal(f.extensions.get('selected').enabled,true);
});
test('failed disable rolls back and failed restoration retains recovery journal',async()=>{
 const f=fixture();f.failDisable();await assert.rejects(f.api.pause({runId:'r',ownerTabId:7}),/Disable failed/);assert.equal(f.data.extensionPauseLease,undefined);
 const g=fixture();await g.api.pause({runId:'r',ownerTabId:7});g.failRestore(true);await assert.rejects(g.api.release({runId:'r',ownerTabId:7}),/could not be restored/);assert.ok(g.data.extensionPauseLease);g.failRestore(false);await g.api.restore();assert.equal(g.extensions.get('selected').enabled,true);
});
test('without management permission, nothing is disabled',async()=>{
 const f=fixture();f.chrome.permissions.contains=async()=>false;await assert.rejects(f.api.pause({runId:'r',ownerTabId:7}),/Grant/);assert.deepEqual(f.calls,[]);
});

test('recovery cannot race a pause and leave a late disable behind',async()=>{
 const f=fixture();await Promise.all([f.api.pause({runId:'r',ownerTabId:7}),f.api.restore(true)]);
 assert.deepEqual(f.calls,[['selected',false],['selected',true]]);assert.equal(f.data.extensionPauseLease,undefined);
});

test('lease heartbeat is delivered while the ConnectWise queue is occupied',async()=>{
 let listener,renewed=false;
 const background=readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
 runInNewContext(background+';connectwiseActionQueue=new Promise(()=>{});connectwisePending=1;',{
  chrome:{runtime:{onMessage:{addListener:fn=>listener=fn}}},
  renewRunExtensionsInBackground:async()=>{renewed=true;return {ok:true};}
 });
 const reply=await new Promise(resolve=>listener({action:'renewRunExtensions',runId:'r',ownerTabId:7},{},resolve));
 assert.equal(renewed,true);assert.equal(reply.ok,true);
});
