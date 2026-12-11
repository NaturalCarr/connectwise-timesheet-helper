import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
const shell='<h2>Service Ticket #123 - Example</h2><input class="cw_company" value="Example"><input class="cw_contact" value="IIQ Tickets"><input class="cw_emailAddress" value="it@example.org">';
const picker='<div class="cw-gxt-wnd"><div class="x-window-draggable">Select a Contact</div><div class="contactpickerlist"><input id="First_Name-input"><input id="Last_Name-input"><input id="Company_Name-input"><input id="Email_Address-input"><button class="cw-toolbar-search" onclick="window.searches=(window.searches||0)+1">Search</button><p>No records found</p></div></div>';

test('Email-only verification requires the supplied email and unchanged Contact',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage();await page.setContent(shell);await page.addScriptTag({content:readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8')});
  const ticket={company:'Example',requestor:{email:'staff@example.org'},emailOverride:{email:'staff@example.org',contact:'IIQ Tickets'}};
  assert.equal((await page.evaluate(t=>inspectTicketQuality(123,t),ticket)).verified,false);
  await page.locator('.cw_emailAddress').fill('staff@example.org');
  assert.equal((await page.evaluate(t=>inspectTicketQuality(123,t),ticket)).verified,true);
  await page.locator('.cw_contact').fill('Other Contact');assert.equal((await page.evaluate(t=>inspectTicketQuality(123,t),ticket)).verified,false);
 }finally{await browser.close();}
});

test('fallback eligibility requires fresh result rendering after its scoped email search',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage();await page.setContent(shell+picker);await page.addScriptTag({content:readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8')});
  await page.evaluate(()=>contactEmailPickerStep(123,'Example','missing@example.org','search'));
  let r=await page.evaluate(()=>contactEmailPickerStep(123,'Example','missing@example.org','read'));assert.equal(r.empty,true);assert.equal(r.fresh,false);
  await page.locator('.contactpickerlist p').evaluate(el=>el.textContent='No records found — 0 - 0 of 0');
  r=await page.evaluate(()=>contactEmailPickerStep(123,'Example','missing@example.org','read'));assert.equal(r.empty,true);assert.equal(r.fresh,true);
  await page.evaluate(()=>contactEmailPickerStep(123,'Example','desk@example.org','search'));
  assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example','desk@example.org','read'))).fresh,false);
  await page.locator('.contactpickerlist').evaluate(el=>el.insertAdjacentHTML('beforeend','<table><tr class="cw-ml-row"><td><a>Different Display Name</a></td><td>desk@example.org</td><td>Example</td><td>Active</td></tr></table><p>1 - 1 of 1</p>'));
  assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example','desk@example.org','read'))).ready,true);
 }finally{await browser.close();}
});

test('hidden stale email fields do not satisfy readiness; delayed visible Contact window is scoped',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{
  const page=await browser.newPage();await page.setContent(shell+'<div hidden><input id="Email_Address-input"></div>');
  await page.addScriptTag({content:readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8')});
  let result=await page.evaluate(()=>contactEmailPickerStep(123,'Example','staff@example.org','ready'));
  assert.equal(result.waiting,true);assert.equal(result.diagnostics.globalEmailFields,1);assert.equal(result.diagnostics.visibleGlobalEmailFields,0);
  await page.evaluate(html=>document.body.insertAdjacentHTML('beforeend',html),picker);
  await page.locator('.cw-gxt-wnd').evaluate(root=>root.style.visibility='hidden');
  assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example','staff@example.org','ready'))).ready,false);
  await page.locator('.cw-gxt-wnd').evaluate(root=>root.style.visibility='visible');
  assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example','staff@example.org','ready'))).ready,true);
  assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example','staff@example.org','search'))).searched,true);
  assert.equal(await page.locator('.cw-gxt-wnd #Email_Address-input').inputValue(),'staff@example.org');
  assert.equal(await page.locator('[hidden] #Email_Address-input').inputValue(),'');
  assert.equal(await page.evaluate(()=>window.searches),1);
  assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example','staff@example.org','open'))).alreadyOpen,true);
 }finally{await browser.close();}
});

test('Contact lookup rejects ambiguous windows and waits for incomplete controls without search or selection',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{
  const page=await browser.newPage();await page.setContent(shell+picker);
  await page.addScriptTag({content:readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8')});
  await page.locator('#Email_Address-input').evaluate(el=>el.disabled=true);
  assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example','staff@example.org','search'))).waiting,true);
  assert.equal(await page.evaluate(()=>window.searches||0),0);
  await page.locator('#Email_Address-input').evaluate(el=>el.disabled=false);
  await page.evaluate(html=>document.body.insertAdjacentHTML('beforeend',html),picker);
  const result=await page.evaluate(()=>contactEmailPickerStep(123,'Example','staff@example.org','select'));
  assert.equal(result.valid,false);assert.match(result.error,/Multiple visible/);assert.equal(result.diagnostics.contactWindows,2);
  assert.equal(await page.locator('.cw_contact').inputValue(),'IIQ Tickets');
 }finally{await browser.close();}
});
test('email lookup scopes a blank Company filter and clears stale names without selecting a contact',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage();await page.setContent('<h2>Service Ticket #123 - Example</h2><input class="cw_company" value="Example"><input class="cw_contact" value="IIQ Tickets"><input class="cw_emailAddress" value="it@example.org"><div class="cw-gxt-wnd"><div class="x-window-draggable">Select a Contact</div><div class="contactpickerlist"><input id="First_Name-input" value="Previous"><input id="Last_Name-input" value="Search"><input id="Company_Name-input" value=""><input id="Email_Address-input" value=""><button class="cw-toolbar-search" onclick="window.searched=true">Search</button><p>No Records Found</p><p>0 - 0 of 0</p></div></div>');await page.addScriptTag({content:readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8')});
 assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example','staff@example.org','search'))).searched,true);
 assert.equal(await page.locator('#Company_Name-input').inputValue(),'Example');assert.equal(await page.locator('#Email_Address-input').inputValue(),'staff@example.org');assert.equal(await page.locator('#First_Name-input').inputValue(),'');assert.equal(await page.locator('#Last_Name-input').inputValue(),'');
 const state=await page.evaluate(()=>contactEmailPickerStep(123,'Example','staff@example.org','read'));assert.equal(state.ready,false);assert.equal(state.empty,true);assert.equal(await page.locator('.cw_contact').inputValue(),'IIQ Tickets');
 }finally{await browser.close();}
});
