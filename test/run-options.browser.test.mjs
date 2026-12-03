import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
test('retry controls persist and installed-extension selection does not disable anything',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage();
 await page.route('https://helper.test/**',route=>{const path=new URL(route.request().url()).pathname.slice(1);if(path==='fixture.html')return route.fulfill({contentType:'text/html',body:'<main><div id="anchor"></div></main><script type="module">import {mountRunOptions} from "./run-options.mjs";import {mountConflictingExtensions} from "./conflicting-extensions.mjs";window.controls=await mountRunOptions(document.querySelector("#anchor"),chrome.storage.local);await mountConflictingExtensions(document.querySelector("main"));</script>'});try{return route.fulfill({contentType:'text/javascript',body:readFileSync(new URL('../extension/'+path,import.meta.url))});}catch{return route.fulfill({status:404,body:''});}});
 await page.addInitScript(()=>{window.values={};window.chrome={runtime:{id:'self'},storage:{local:{async get(key){return {[key]:window.values[key]};},async set(v){Object.assign(window.values,v);}}},permissions:{async request(){return true;}},management:{async getAll(){return [{id:'self',name:'Helper',type:'extension',enabled:true},{id:'selected',name:'Example overlay',type:'extension',enabled:true},{id:'off',name:'Disabled extension',type:'extension',enabled:false},{id:'managed',name:'Managed extension',type:'extension',enabled:true,mayDisable:false}];},async setEnabled(){throw Error('No extension may change while selecting preferences');}}};});
 await page.goto('https://helper.test/fixture.html');await page.locator('#auto-retry').waitFor({state:'visible'});
 assert.equal(await page.locator('#retry-limit option').count(),5);assert.equal(await page.locator('#retry-limit').isEnabled(),false);
 await page.locator('#auto-retry').check();await page.locator('#retry-limit').selectOption('5');
 assert.equal((await page.evaluate(()=>window.values.runOptions)).retryLimit,5);
 await page.getByRole('button',{name:'Load installed extensions',exact:true}).click();await page.locator('#conflicting-extensions input[value="selected"]').waitFor({state:'visible'});
 assert.equal(await page.locator('#conflicting-extensions input[value="self"]').isEnabled(),false);assert.equal(await page.locator('#conflicting-extensions input[value="off"]').isEnabled(),false);assert.equal(await page.locator('#conflicting-extensions input[value="managed"]').isEnabled(),false);
 await page.locator('#conflicting-extensions input[value="selected"]').check();
 assert.deepEqual((await page.evaluate(()=>window.values.runExtensionPause)).ids,['selected']);
 assert.equal((await page.evaluate(()=>window.values.runExtensionPause)).enabled,false);
 }finally{await browser.close();}
});
