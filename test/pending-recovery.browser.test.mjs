import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
test('pending recovery UI preserves failure, blocks pending writes, then reconciles on a replacement tab',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{
  const page=await browser.newPage();
  await page.route('https://helper.test/**',route=>{const path=new URL(route.request().url()).pathname.slice(1);try{return route.fulfill({contentType:path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'text/javascript',body:readFileSync(new URL('../extension/'+path,import.meta.url))});}catch{return route.fulfill({status:404,body:''});}});
  await page.addInitScript(()=>{
   window.values={'runHistory:pending-test':{id:'pending-test',state:'stopped',browserTabId:3,plan:{mode:'ticket',tickets:[{recordId:'one',ticket:{company:'Example',summary:'Example - DITL',owner:'Person',status:'Working Issue Now'},completedStatus:'Completed',timeEntries:[]}]},result:{ok:false,error:'Original create connection interrupted',results:[{recordId:'one',step:'createTicket',status:'pending',ticketId:null,entries:[]}]}}};
   window.actions=[];window.pending=true;
   const storage={async get(keys){return keys===null?structuredClone(window.values):Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,structuredClone(window.values[key])]));},async set(values){Object.assign(window.values,structuredClone(values));},async remove(){}};
   window.chrome={storage:{local:storage,session:storage},tabs:{async query(){return [{id:7,title:'Replacement CW',url:'https://na.myconnectwise.net/v2025_1/connectwise.aspx'}];},async get(id){if(id!==7)throw Error('No tab');return {id:7,url:'https://na.myconnectwise.net/v2025_1/connectwise.aspx'};}},runtime:{getURL:path=>'https://helper.test/'+path,async sendMessage(message){window.actions.push(message);if(message.action==='helperHealth')return {ok:true,pending:window.pending?1:0,actions:window.pending?[{action:'createTicket',phase:'running',state:'caller-closed',startedAt:Date.now()-60000,lastConfirmedStep:'Started; result unknown'}]:[]};if(message.action==='recoverResumeDraft')return {ok:true};if(message.action==='findTickets')return {ok:true,matches:[{ticketId:123}]};throw Error('Unexpected action '+message.action);}}};
  });
  await page.goto('https://helper.test/runner.html#source=history&runId=pending-test');
  await page.locator('#recover-pending').click();
  await page.waitForFunction(()=>document.getElementById('status').textContent.includes('still executing'));
  assert.equal(await page.evaluate(()=>window.actions.some(m=>m.action==='recoverResumeDraft')),false);
  assert.match(await page.locator('#action-health').textContent(),/caller-closed/);
  await page.evaluate(()=>window.pending=false);
  await page.locator('#recover-pending').click();
  await page.waitForFunction(()=>document.getElementById('status').textContent.includes('One matching ticket found'));
  const result=JSON.parse(await page.locator('#result').textContent());
  assert.equal(result.originalFailure.error,'Original create connection interrupted');
  assert.ok(result.pendingRecoveryLog.some(e=>e.action==='pendingRecovery:failed'));
  assert.ok(result.pendingRecoveryLog.some(e=>e.action==='pendingRecovery:reconciled'));
  const calls=await page.evaluate(()=>window.actions.filter(m=>m.action!=='helperHealth'));
  assert.deepEqual(calls.map(m=>m.action),['recoverResumeDraft','findTickets']);assert.ok(calls.every(m=>m.tabId===7));
  assert.equal(await page.evaluate(()=>window.values['runHistory:pending-test'].result.error),'Original create connection interrupted');
 }finally{await browser.close();}
});
