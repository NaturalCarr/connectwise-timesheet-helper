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
 await setup();assert.equal(await page.evaluate(()=>blankTicketSurface(window.ticket).verified),true);await page.evaluate(()=>blankTicketSurface(window.ticket,'discard'));assert.equal(await page.evaluate(()=>window.discarded),true);assert.equal(await page.evaluate(()=>window.saved),false);
 for(const change of ['summary','description','notes','company','unknown','dialog','saved']){
  await setup();await page.evaluate(change=>{if(change==='summary')document.querySelector('.cw_PsaSummaryHeader').value='User work';if(change==='description')document.querySelector('textarea').value='Keep my edits';if(change==='notes')document.querySelector('#notes').textContent='Important';if(change==='company')document.querySelector('.cw_company').value='Different';if(change==='unknown'){const field=document.createElement('input');field.value='Unrecognized data';document.body.append(field);}if(change==='dialog')document.querySelector('.cw_CwHTML').textContent='Delete this ticket?';if(change==='saved')document.querySelector('h1').textContent='Service Ticket #123 - Existing';},change);
  assert.notEqual(await page.evaluate(()=>blankTicketSurface(window.ticket).verified),true,change);
  await assert.rejects(page.evaluate(()=>blankTicketSurface(window.ticket,'discard')),undefined,change);assert.equal(await page.evaluate(()=>window.discarded||window.saved),false,change);
 }
 }finally{await browser.close();}
});
