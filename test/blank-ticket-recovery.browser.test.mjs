import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
const source=readFileSync(new URL('../extension/blank-ticket-recovery.js',import.meta.url),'utf8');
test('blank New Ticket prompt can be discarded, while edited/unknown/saved forms are preserved',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage();
 const setup=async()=>{await page.setContent(`<h1>New Ticket</h1><input class="cw_PsaSummaryHeader"><input class="cw_company" value="Example Company"><input class="cw_companyViewCompanyAddress" value="Example Company"><input class="cw_contact" value="IT Admin"><input class="cw_serviceBoard" value="$Example Board"><input class="cw_status" value="Working Issue Now"><input class="cw_type" value="General Question"><input class="cw_subType"><input class="cw_agreement"><input class="cw_budgetHours" value="0.00"><div class="cw_companyView"><input value="(212) 555-0100"></div><textarea placeholder="Enter Initial Description..."></textarea><div contenteditable="true" id="notes"></div><div id="window"><div class="cw_PsaMessageDialogContentViewImpl"><div class="cw_CwHTML">Do you want to save your changes to this Ticket?</div></div><div><button class="mm_button" onclick="window.saved=true">SAVE</button><button class="mm_button" onclick="window.discarded=true;document.body.innerHTML=''">DON'T SAVE</button><button class="mm_button">CANCEL</button></div></div>`);await page.addScriptTag({content:source});await page.evaluate(()=>{window.saved=false;window.discarded=false;window.ticket={company:'Example Company',site:'School',contact:'IT Admin',board:'Example Board',status:'Working Issue Now',type:'General Question'};});};
 for(const value of ['0','0.00']){
  await setup();await page.evaluate(value=>{const hours=document.createElement('input');hours.className='cw_hours';hours.value=value;document.body.append(hours);},value);
  assert.equal(await page.evaluate(()=>blankTicketSurface(window.ticket).verified),true);await page.evaluate(()=>blankTicketSurface(window.ticket,'discard'));assert.equal(await page.evaluate(()=>window.discarded),true);assert.equal(await page.evaluate(()=>window.saved),false);
 }
 for(const value of ['0.25','1','-1','00','unknown']){
  await setup();await page.evaluate(value=>{const hours=document.createElement('input');hours.className='cw_hours';hours.value=value;document.body.append(hours);},value);
  assert.equal(await page.evaluate(()=>blankTicketSurface(window.ticket).verified),false);
  await assert.rejects(page.evaluate(()=>blankTicketSurface(window.ticket,'discard')));assert.equal(await page.evaluate(()=>window.discarded||window.saved),false);
 }
 for(const change of ['summary','description','notes','company','unknown','dialog','saved']){
  await setup();await page.evaluate(change=>{if(change==='summary')document.querySelector('.cw_PsaSummaryHeader').value='User work';if(change==='description')document.querySelector('textarea').value='Keep my edits';if(change==='notes')document.querySelector('#notes').textContent='Important';if(change==='company')document.querySelector('.cw_company').value='Different';if(change==='unknown'){const field=document.createElement('input');field.value='Unrecognized data';document.body.append(field);}if(change==='dialog')document.querySelector('.cw_CwHTML').textContent='Delete this ticket?';if(change==='saved')document.querySelector('h1').textContent='Service Ticket #123 - Existing';},change);
  assert.notEqual(await page.evaluate(()=>blankTicketSurface(window.ticket).verified),true,change);
  await assert.rejects(page.evaluate(()=>blankTicketSurface(window.ticket,'discard')),undefined,change);assert.equal(await page.evaluate(()=>window.discarded||window.saved),false,change);
 }
 }finally{await browser.close();}
});

test('expanded blank scheduling and finance defaults are recognized together; edits and work stay protected',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{
  const page=await browser.newPage();
  const setup=async()=>{
   await page.setContent(`<h1>New Ticket</h1><p>Resources &amp; Meetings 0</p><input class="cw_PsaSummaryHeader"><input class="cw_company" value="Example"><input class="cw_contact" value="IT"><input class="cw_status" value="Working Issue Now"><textarea></textarea>
   <div class="cw_ServiceTicketResourceEditorViewImpl"><input class="cw_hours" value="0.00"><input class="cw_location" value="Remote"><input class="cw_reminderMinutes" value="15 minutes"><input class="cw_status" value="Firm"><input class="cw_startDate"><input class="cw_startTime"></div>
   <input class="cw_team" value="Example Team"><input class="cw_ticketWhere" value="Remote"><input class="cw_billTime" value="No Default"><input class="cw_billExpenses" value="No Default"><input class="cw_billProducts" value="Billable"><input class="cw_billingMethod" value="Actual Rates">
   <table>${['Hourly Rate','Est. Time Rev','Est. Expense Rev','Est. Product Rev','Est. Time Cost','Est. Expense Cost','Est. Product Cost'].map(label=>`<tr><td class="gwt-Label">${label}</td><td><input class="finance-number" value="0.00"></td><td class="gwt-Label">USD</td></tr>`).join('')}</table>`);
   await page.addScriptTag({content:source});
  };
  const inspect=()=>page.evaluate(()=>blankTicketSurface({company:'Example',contact:'IT',status:'Working Issue Now'}));
  await setup();assert.equal((await inspect()).verified,true);
  for(const selector of ['.cw_location','.cw_reminderMinutes','.cw_team','.cw_ticketWhere','.cw_billTime','.cw_billExpenses','.cw_billProducts','.cw_billingMethod','.cw_startDate','.cw_startTime','.finance-number','.cw_hours']){
   await setup();await page.locator(selector).first().fill('Changed');assert.equal((await inspect()).verified,false,selector);
  }
  await setup();await page.locator('.cw_location').fill('Changed');await page.locator('.cw_team').fill('Changed');const result=await inspect();assert.equal(result.blockedFields.length,2);assert.match(result.error,/cw_location.*cw_team/);
  await setup();await page.locator('textarea').fill('Keep work notes');assert.equal((await inspect()).verified,false);
  await setup();await page.locator('p').evaluate(el=>el.textContent='Resources & Meetings 1');assert.match((await inspect()).error,/scheduled resources/);
  await setup();await page.locator('body').evaluate(el=>el.insertAdjacentHTML('beforeend','<input class="unknown" value="Something">'));assert.equal((await inspect()).verified,false);
 }finally{await browser.close();}
});
