import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
test('Rake gear overlays toolbar popup, centers in workspace, and saves shared Settings defaults',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage({viewport:{width:760,height:800}});
 await page.route('https://helper.test/**',route=>{const path=new URL(route.request().url()).pathname.slice(1);if(path==='popup.html')return route.fulfill({contentType:'text/html',body:'<link rel="stylesheet" href="page-ui.css"><main><section id="card" class="page-card"><h2>IIQ Rake</h2></section><section id="extensions">Extensions view</section><section id="settings"></section></main><script type="module">import {mountRakeSettingsGear,mountRakeSettings} from "./rake-settings.mjs";mountRakeSettingsGear(document.querySelector("#card"));window.mountSettings=()=>mountRakeSettings(document.querySelector("#settings"));</script>'});return route.fulfill({contentType:path.endsWith('.css')?'text/css':'text/javascript',body:readFileSync(new URL('../extension/'+path,import.meta.url))});});
 await page.addInitScript(()=>{window.values={'iiqRake:settings':{origin:'https://example.incidentiq.com',resourcesFilter:'*agent*',scope:'cw-open',limit:25}};window.chrome={storage:{local:{async get(key){return {[key]:window.values[key]};},async set(values){Object.assign(window.values,values);}}}};});
 await page.goto('https://helper.test/popup.html');await page.getByRole('button',{name:'IIQ Rake settings',exact:true}).click();await page.locator('dialog input[name=origin]').waitFor({state:'visible'});
 const box=await page.locator('dialog').boundingBox();assert.equal(box.x,0);assert.equal(box.y,0);assert.equal(box.width,760);
 await page.locator('dialog input[name=resourcesFilter]').fill('*updated*');await page.locator('dialog select[name=scope]').selectOption('cw-recent');await page.locator('dialog input[name=limit]').fill('10');await page.getByRole('button',{name:'Save Rake settings'}).click();
 await page.waitForFunction(()=>window.values['iiqRake:settings'].resourcesFilter==='*updated*');await page.getByRole('button',{name:'Close Rake settings'}).click();await page.locator('dialog').waitFor({state:'detached'});assert.equal(await page.locator('dialog').count(),0);assert.equal(await page.locator('#extensions').isVisible(),true);
 await page.evaluate(()=>window.mountSettings());assert.equal(await page.locator('#settings input[name=resourcesFilter]').inputValue(),'*updated*');
 await page.goto('https://helper.test/popup.html?workspace=1');await page.getByRole('button',{name:'IIQ Rake settings',exact:true}).click();await page.locator('dialog input[name=origin]').waitFor({state:'visible'});const centered=await page.locator('dialog').boundingBox();assert.ok(centered.x>0);assert.ok(centered.y>0);assert.ok(Math.abs(centered.x*2+centered.width-760)<3);
 await page.screenshot({path:'.local/rake-settings-centered.png'});await page.keyboard.press('Escape');await page.locator('dialog').waitFor({state:'detached'});assert.equal(await page.locator('dialog').count(),0);
 }finally{await browser.close();}
});
