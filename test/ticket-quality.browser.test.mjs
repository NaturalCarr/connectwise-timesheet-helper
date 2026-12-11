import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
const source=readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8');
test('contact picker matches email despite a different display name and rejects duplicates',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{
  const page=await browser.newPage();
  await page.setContent(`<h2>Service Ticket #123 - Example</h2><input class="cw_company" value="Example Co"><input class="cw_contact" value="IIQ Tickets"><input class="cw_emailAddress" value="generic@example.org"><div class="cw-gxt-wnd"><div class="x-window-draggable">Select a Contact</div><div class="contactpickerlist"><input id="First_Name-input"><input id="Last_Name-input"><button class="cw-toolbar-search">Search</button><input id="Email_Address-input" value="staff@example.org"><input id="Company_Name-input" value='"Example Co"'><div>1 - 1 of 1</div><table><tr class="cw-ml-row"><td><a href="#">Different Display Name</a></td><td>Active</td><td>Example Co</td><td>staff@example.org</td></tr></table></div></div>`);
  await page.addScriptTag({content:source});
  assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example Co','staff@example.org','read'))).ready,true);
  await page.locator('.cw-ml-row a').evaluate(e=>e.addEventListener('click',()=>{document.querySelector('.cw_contact').value='Different Display Name';document.querySelector('.cw_emailAddress').value='staff@example.org';}));
  await page.evaluate(()=>contactEmailPickerStep(123,'Example Co','staff@example.org','select'));
  const check=await page.evaluate(()=>inspectTicketQuality('123',{company:'Example Co',requestor:{name:'IIQ Name',email:'staff@example.org'}}));
  assert.equal(check.verified,true);
  await page.locator('body').evaluate(e=>{const site=document.createElement('input');site.className='cw_companyViewCompanyAddress';site.value='Other School';e.append(site);});
  const siteCheck=await page.evaluate(()=>inspectTicketQuality('123',{company:'Example Co',site:'Requested School',requestor:{email:'staff@example.org'}}));
  assert.deepEqual(siteCheck.mismatches,['site']);
  await page.locator('table').evaluate(e=>e.append(e.firstElementChild.cloneNode(true)));
  assert.equal((await page.evaluate(()=>contactEmailPickerStep(123,'Example Co','staff@example.org','read'))).ready,false);
  assert.match((await page.evaluate(()=>contactEmailPickerStep(123,'Wrong Co','staff@example.org','select'))).error,/Company changed/);
 }finally{await browser.close();}
});
test('due-date and classification inspection rejects stale parent fields',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage();await page.setContent(`<h2>Service Ticket #123 - Example</h2><input class="cw_company" value="Example"><input class="cw_contact" value="Staff"><input class="cw_emailAddress" value="staff@example.org"><input class="cw_serviceBoard" value="Board"><input class="cw_type" value="Incident"><input class="cw_subType" value="Hardware"><input class="cw_item" value="Power"><div class="cw_dueDate"><input value="Tue 12/08/2026"></div>`);await page.addScriptTag({content:source});
 const ticket={company:'Example',dueDate:'2026-12-08',classification:{board:'Board',type:'Incident',subtype:'Hardware',item:'Power'}};
 assert.equal((await page.evaluate(ticket=>inspectTicketQuality('123',ticket),ticket)).verified,true);
 await page.locator('.cw_subType').fill('Other');
 assert.deepEqual((await page.evaluate(ticket=>inspectTicketQuality('123',ticket),ticket)).mismatches,['subtype']);
 }finally{await browser.close();}
});
