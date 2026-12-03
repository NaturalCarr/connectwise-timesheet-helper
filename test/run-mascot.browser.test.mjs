import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
test('Ready dances slowly, stopped freezes and fills only the mouth, completed dances again',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage();
 await page.route('https://helper.test/**',route=>{const path=new URL(route.request().url()).pathname.slice(1);
 if(path==='fixture.html')return route.fulfill({contentType:'text/html',body:'<link rel="stylesheet" href="run-mascot.css"><section id="mascot" class="run-mascot"><div data-mascot-label></div><div data-mascot-dancer></div><p data-mascot-note></p></section><script type="module">import {createRunMascot} from "./run-mascot.mjs";window.mascot=createRunMascot(document.querySelector("#mascot"));</script>'});
 return route.fulfill({contentType:path.endsWith('.svg')?'image/svg+xml':path.endsWith('.css')?'text/css':'text/javascript',body:readFileSync(new URL('../extension/'+path,import.meta.url))});});
 await page.addInitScript(()=>{window.clock=0;Date.now=()=>window.clock;window.ticks=[];window.setInterval=(fn,ms)=>{window.ticks.push({fn,ms});return window.ticks.length;};window.clearInterval=()=>{};window.tick=ms=>{window.clock+=ms;for(const tick of window.ticks)tick.fn();};window.activeFrame=()=>[...document.querySelectorAll('.carlton-frame')].findIndex(frame=>frame.style.display!=='none');});
 await page.goto('https://helper.test/fixture.html');await page.locator('.carlton-mouth-fill').first().waitFor({state:'attached'});
 assert.equal(await page.evaluate(()=>window.activeFrame()),0);
 await page.evaluate(()=>window.tick(118));assert.equal(await page.evaluate(()=>window.activeFrame()),0);
 await page.evaluate(()=>window.tick(236));assert.equal(await page.evaluate(()=>window.activeFrame()),1);
 await page.evaluate(()=>{window.mascot.set('working');window.tick(118);});assert.equal(await page.evaluate(()=>window.activeFrame()),2);
 await page.evaluate(()=>window.mascot.set('stopped'));const stopped=await page.evaluate(()=>window.activeFrame());
 await page.evaluate(()=>window.tick(10000));assert.equal(await page.evaluate(()=>window.activeFrame()),stopped);
 const mouth=page.locator('.carlton-frame').nth(stopped).locator('.carlton-mouth-fill');
 assert.equal(await mouth.evaluate(el=>getComputedStyle(el).fill),'rgb(154, 77, 57)');assert.equal(await mouth.getAttribute('width'),'20');assert.equal(await mouth.getAttribute('height'),'10');
 const untouched=await page.evaluate(()=>[...document.querySelectorAll('.carlton-frame path')].map(el=>el.outerHTML));
 await page.screenshot({path:'.local/mascot-stopped-0151.png'});
 await page.evaluate(()=>{window.mascot.set('completed');window.tick(118);});assert.notEqual(await page.evaluate(()=>window.activeFrame()),stopped);
 assert.equal(await page.locator('.carlton-mouth-fill').first().evaluate(el=>getComputedStyle(el).display),'none');
 assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.carlton-frame path')].map(el=>el.outerHTML)),untouched);
 }finally{await browser.close();}
});
