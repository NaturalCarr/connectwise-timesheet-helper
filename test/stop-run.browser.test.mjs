import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
test('both Stop controls request a resumable stop and cannot start another save',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage();
 await page.route('https://helper.test/**',route=>{const path=new URL(route.request().url()).pathname.slice(1);try{return route.fulfill({contentType:path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':path.endsWith('.svg')?'image/svg+xml':'text/javascript',body:readFileSync(new URL('../extension/'+path,import.meta.url))});}catch{return route.fulfill({status:404,body:''});}});
 await page.addInitScript(()=>{const run={id:'stop-test',state:'ready',plan:{mode:'ticket',tickets:[{ticket:{summary:'Test',owner:'Person',status:'Working Issue Now'},completedStatus:'Completed',timeEntries:[]}]}};window.values={'runHistory:stop-test':run};window.actions=[];
 const storage={async get(keys){return keys===null?window.values:Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,window.values[key]]));},async set(values){Object.assign(window.values,values);},async remove(){}};
 window.chrome={storage:{local:storage,session:storage},tabs:{async query(){return [{id:7,title:'ConnectWise',url:'https://na.myconnectwise.net/v2025_1/connectwise.aspx'}];},async get(){return {id:7,url:'https://na.myconnectwise.net/v2025_1/connectwise.aspx'};}},runtime:{getURL:path=>'https://helper.test/'+path,async sendMessage(message){window.actions.push(message.action);switch(message.action){case 'helperHealth':return {ok:true,pending:0};case 'findTickets':return {ok:true,matches:[{ticketId:123}]};case 'inspectTicket':return {ok:true,summary:'Test'};case 'ensureTicketOwner':window.ownerPending=true;await new Promise(resolve=>window.releaseOwner=resolve);return {ok:true,verified:true};default:return {ok:true,verified:true};}}}};
 });
 await page.goto('https://helper.test/runner.html#source=history&runId=stop-test');await page.locator('#start-run-top').waitFor({state:'visible'});
 assert.equal(await page.locator('#stop-run').isEnabled(),false);
 await page.locator('#start-run-top').click();await page.waitForFunction(()=>window.ownerPending);
 assert.equal(await page.locator('#stop-run').isEnabled(),true);await page.locator('#stop-run-top').click();
 assert.equal(await page.locator('#stop-run').isEnabled(),false);await page.evaluate(()=>window.releaseOwner());
 await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Run stopped by you.'));
 assert.equal(await page.evaluate(()=>window.values['runHistory:stop-test'].result.userStopped),true);
 assert.equal(await page.evaluate(()=>window.actions.includes('setTicketStatus')),false);assert.equal(await page.locator('#start-run').isEnabled(),true);
 assert.equal(await page.locator('#run-mascot').getAttribute('data-state'),'stopped');
 }finally{await browser.close();}
});
