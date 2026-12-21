import test from 'node:test';
import assert from 'node:assert/strict';
import {previewRake,applyRake,historyBlocks,historyNote} from '../extension/rake-model.mjs';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const plan={schemaVersion:'1.0',direction:'IIQ_TO_CW',resourcesFilter:'*tech*',tickets:[{reference:'T-123',cwTicketIds:[456]}]};
function fixture(){
 const source={reference:'T-123',status:'Resolved',url:'https://school.incidentiq.com/agent/tickets/test',messages:[
  {author:'Casey',timestamp:'12/15/26 10:02 AM',body:'Please check the cable.'},
  {author:'Lee',timestamp:'12/15/26 1:15 PM',body:'Replaced the cable.\nTested successfully.'},
  {author:'Sam',timestamp:'12/15/26 12:50 PM',body:'On site.'}
 ]};
 const writes=[],saved=[];
 const driver={
  checkEligible:async()=>({eligible:true}),
  readIiq:async()=>source,
  readCw:async()=>({ticketId:456,summary:'Projector T-123',status:'Working Issue Now'}),
  readHistory:async(id,ref,blocks)=>({verified:true,present:blocks.map(b=>saved.some(n=>n.includes(b)))}),
  addInternalNote:async(ticketId,ref,status,note)=>{writes.push('note');saved.push(note);return {verified:true,ticketId};},
  setCwStatus:async(id,status)=>{writes.push(status);return {saved:true,status};}
 };
 return {source,writes,driver,saved,scan:()=>previewRake(plan,driver,undefined,undefined,{includeHistory:true})};
}
test('preview shows each reply once with the latest first, saves one Internal note before completion',async()=>{
 const {scan,writes,driver}=fixture();
 const preview=await scan();
 assert.equal(preview.rows[0].note,'Latest update · Lee · 12/15/26 1:15 PM\nReplaced the cable.\nTested successfully.\n\nIIQ Ticket History · T-123\n\nSam · 12/15/26 12:50 PM\nOn site.\n\nCasey · 12/15/26 10:02 AM\nPlease check the cable.');
 assert.deepEqual(writes,[]);
 assert.equal((await applyRake(preview,driver)).ok,true);
 assert.deepEqual(writes,['note','Completed']);
});
test('same status allows a note, rescan includes only later replies',async()=>{
 const {source,scan,driver,writes}=fixture();source.status='In Progress';
 const preview=await scan();assert.equal(preview.rows[0].selected,true);
 await applyRake(preview,driver);await applyRake(preview,driver);
 assert.deepEqual(writes,['note']);
 assert.equal((await scan()).rows[0].state,'unchanged');
 source.messages.push({author:'Lee',timestamp:'12/15/26 3:00 PM',body:'Confirmed.'});
 const next=(await scan()).rows[0];assert.equal(next.messageCount,1);assert.doesNotMatch(next.note,/Replaced/);
});
test('no status write after changed history, missing evidence or unverified note',async()=>{
 for(const mode of ['changed','stale','missing','uncertain']){
  const {scan,driver,writes,source,saved}=fixture();const preview=await scan();
  if(mode==='changed')source.messages[0].body='Edited';
  if(mode==='stale')saved.push(historyBlocks(source)[0]);
  if(mode==='missing')driver.readHistory=async()=>({});
  if(mode==='uncertain')driver.addInternalNote=async()=>({verified:false});
  assert.equal((await applyRake(preview,driver)).ok,false);assert.deepEqual(writes,[]);
 }
});
test('history can be deselected and partial IIQ scans block history import',async()=>{
 const {scan,driver,writes,source}=fixture();
 const preview=await scan();preview.rows[0].includeNote=false;
 await applyRake(preview,driver);assert.deepEqual(writes,['Completed']);
 source.historyError='Timeline incomplete';
 assert.equal((await scan()).rows[0].state,'blocked');
});
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
const script=name=>readFileSync(new URL('../extension/'+name+'.js',import.meta.url),'utf8');
test('rendered timeline and Internal note round trip, exact draft, no duplicate or uncertain replay',{skip:process.env.CW_BROWSER_TEST!=='1'||!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{
  const page=await browser.newPage();
  const {source}=fixture();
  await page.setContent('<h2>Ticket #T-123</h2><a ng-bind="$ctrl.GetTicketStatusText()">Resolved</a><section class="timeline">'+
   source.messages.map(m=>'<article><div>'+m.timestamp+'</div><h4><b>'+m.author+'</b> Added Comment</h4><div class="comment-body">'+m.body.replace('\n','<br>')+'</div></article>').join('')+
   '<article>Lee Status changed from Submitted to In Progress</article><article>Casey Submitted the Ticket</article></section>');
  const read=()=>page.evaluate(code=>(0,eval)('('+code+')')('T-123',true),runInNewContext(script('iiq-browser')+';inspectIiqTicket').toString());
  assert.deepEqual((await read()).messages,source.messages);
  await page.locator('.timeline').evaluate(node=>node.insertAdjacentHTML('afterbegin','<button>Show more</button>'));
  assert.match((await read()).historyError,/Expand all/);
  const cdp=await page.context().newCDPSession(page);
  const values={},notes=[];let clicks=0;
  await page.exposeFunction('recordNote',text=>{clicks++;notes.push(text);});
  const render=()=>page.setContent(`<h2>Service Ticket #456 - Projector</h2><input class="cw_company" value="Example"><input class="cw_PsaSummaryHeader" value="Projector T-123"><input class="cw_status" value="Working Issue Now">
  <section><button id="new">New Note</button><div>Discussion 1 <button aria-selected="true">Internal ${notes.length}</button> Resolution 0 All 1</div><div style="white-space:pre-wrap">${notes.join('\n')}</div></section>
  <form hidden><h3>New Note</h3><label><input type="radio" class="cw_isInternal">Internal</label><textarea></textarea><button type="button" id="save">Save Note</button></form>
  <script>
   document.getElementById('new').onclick=()=>document.querySelector('form').hidden=false;
   document.getElementById('save').onclick=async()=>{await window.recordNote(document.querySelector('textarea').value);document.querySelector('form').hidden=true;};
  </script>`);
  await render();
  const context={setTimeout,chrome:{debugger:{sendCommand:(_,cmd,args)=>cdp.send(cmd,args)},storage:{local:{get:async()=>values,set:async obj=>Object.assign(values,obj),remove:async key=>delete values[key]}}},
   cwActionCheckpoint:async()=>{},matchingFrame:async()=>({frameId:0}),inspectTicketFrame(){},
   clearStatusEmailRecipients:runInNewContext(script('background').match(/function clearStatusEmailRecipients\(\) \{[\s\S]*?\n\}/)[0]+';clearStatusEmailRecipients'),
   reloadConnectWiseSafely:render,executeConnectWiseScript:async({func,args=[]})=>[{result:await page.evaluate(({code,args})=>(0,eval)('('+code+')')(...args),{code:func.toString(),args})}]};
  const api=runInNewContext(script('rake-notes')+';({save:saveRakeHistoryInTab,read:readRakeHistoryInTab})',context);
  const blocks=historyBlocks(source),note=historyNote('T-123',blocks);
  const request={company:'Example',reference:'T-123',ticketId:456,expectedStatus:'Working Issue Now',blocks,note,tabId:1};
  assert.equal((await api.save(request)).verified,true);
  assert.deepEqual(notes,[note]);assert.ok((await api.read(request)).present.every(Boolean));
  assert.equal((await api.save(request)).alreadyPresent,true);
  values['iiqRake:pendingNote:456']={note:'not yet confirmed',company:'Example',reference:'T-123'};
  await assert.rejects(api.read(request),/unconfirmed/);
  await assert.rejects(api.save(request),/earlier/);assert.equal(clicks,1);
  await assert.rejects(api.read({...request,reference:'T-12'}),/changed/);
 }finally{await browser.close();}
});
