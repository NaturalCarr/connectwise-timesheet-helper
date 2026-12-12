import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
test('background input retains focus through hover waits without activating any tab or window',async()=>{
 const calls=[];
 const chrome={runtime:{onMessage:{addListener(){}}},tabs:{update(){throw Error('Must not activate tabs');}},windows:{update(){throw Error('Must not activate windows');}},debugger:{
  async attach(){calls.push('attach');},async detach(){calls.push('detach');},
  async sendCommand(target,method,params){calls.push([target.tabId,method,params]);}
 }};
 await runInNewContext(source+`\n(async()=>{await beginBackgroundInput(7);await browserMouse(7,{x:10,y:20},true);await browserMouse(7,{x:10,y:20},false);await endBackgroundInput();})()`,{chrome});
 assert.equal(calls.filter(x=>x==='attach').length,1);
 assert.equal(calls.filter(x=>x==='detach').length,1);
 assert.deepEqual(JSON.parse(JSON.stringify(calls[1])),[7,'Emulation.setFocusEmulationEnabled',{enabled:true}]);
 assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-2))),[7,'Emulation.setFocusEmulationEnabled',{enabled:false}]);
 assert.equal(calls.filter(x=>Array.isArray(x)&&x[2].type==='mousePressed').length,1);
});
test('unsupported background focus detaches and sends no input',async()=>{
 const calls=[];const chrome={runtime:{onMessage:{addListener(){}}},debugger:{async attach(){},async detach(){calls.push('detach');},async sendCommand(){throw Error('Unsupported');}}};
 await assert.rejects(runInNewContext(source+'\nbeginBackgroundInput(7)',{chrome}),/No input was sent/);
 assert.deepEqual(calls,['detach']);
});
test('background workflow sources never activate work tabs',()=>{
 for(const file of ['background.js','quality-browser.js','rake-backlog.js','iiq-browser.js']){
  const text=readFileSync(new URL('../extension/'+file,import.meta.url),'utf8');
  assert.doesNotMatch(text,/chrome\.tabs\.update\([^;]*active\s*:\s*true/);
  assert.doesNotMatch(text,/chrome\.windows\.update/);
 }
});
