import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
test('popup accordion shows a grid with icons and shares saved selections',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage({viewport:{width:700,height:650}});
 await page.route('https://helper.test/**',route=>{const path=new URL(route.request().url()).pathname.slice(1);if(path==='fixture.html')return route.fulfill({contentType:'text/html',body:'<main><details id="inspection"><summary>Inspect form controls</summary><button id="inspect">Inspect</button></details></main><script type="module" src="conflicting-popup.mjs"></script>'});return route.fulfill({contentType:'text/javascript',body:readFileSync(new URL('../extension/'+path,import.meta.url))});});
 await page.addInitScript(()=>{window.values={runExtensionPause:{enabled:true,ids:['other']}};window.chrome={runtime:{id:'self'},storage:{local:{async get(key){return {[key]:window.values[key]};},async set(values){Object.assign(window.values,values);}}},permissions:{async request(){return true;}},management:{async getAll(){return [{id:'other',name:'Example overlay',type:'extension',enabled:true,icons:[{size:32,url:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="32" height="32"%3E%3Crect width="32" height="32" fill="blue"/%3E%3C/svg%3E'}]},{id:'self',name:'Helper',type:'extension',enabled:true}];}}};});
 await page.goto('https://helper.test/fixture.html');await page.locator('#conflicting-extensions-panel summary').click();
 await page.getByRole('button',{name:'Load installed extensions',exact:true}).click();await page.locator('.extension-grid label').first().waitFor({state:'visible'});
 assert.equal(await page.locator('.extension-grid').evaluate(el=>getComputedStyle(el).display),'grid');assert.equal(await page.locator('.extension-grid img').count(),1);
 assert.equal(await page.locator('input[value="other"]').isChecked(),true);assert.equal(await page.locator('input[value="self"]').isEnabled(),false);
 assert.equal(await page.locator('#inspection').evaluate(el=>el.previousElementSibling.id),'conflicting-extensions-panel');
 await page.locator('input[value="other"]').uncheck();assert.deepEqual(await page.evaluate(()=>window.values.runExtensionPause.ids),[]);
 await page.screenshot({path:'.local/conflicting-grid-0151.png'});
 }finally{await browser.close();}
});
