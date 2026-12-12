import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{}
test('focus emulation delivers hover, click and text to a background page',{skip:process.env.CW_BROWSER_TEST!=='1'||!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{
  const context=await browser.newContext();const work=await context.newPage();
  await work.setContent('<style>#menu{display:none}#desk:hover #menu{display:block}</style><div id="desk" style="width:200px;height:100px">Service Desk<button id="menu">Service Board</button></div><input id="notes">');
  await work.evaluate(()=>{window.clicks=0;document.querySelector('#menu').onclick=()=>window.clicks++;});
  const browsing=await context.newPage();await browsing.setContent('<input id="personal" value="untouched">');await browsing.bringToFront();
  const cdp=await context.newCDPSession(work);
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true});
  assert.equal(await work.evaluate(()=>document.hasFocus()),true);
  await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:20,y:15});
  await work.waitForFunction(()=>getComputedStyle(document.querySelector('#menu')).display!=='none');
  const point=await work.locator('#menu').evaluate(e=>{const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};});
  for(const type of ['mousePressed','mouseReleased'])await cdp.send('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
  await work.locator('#notes').evaluate(e=>e.focus());await cdp.send('Input.insertText',{text:'Work notes'});
  assert.equal(await work.evaluate(()=>window.clicks),1);
  assert.equal(await work.locator('#notes').inputValue(),'Work notes');
  assert.equal(await browsing.locator('#personal').inputValue(),'untouched');
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});await cdp.detach();
 }finally{await browser.close();}
});
