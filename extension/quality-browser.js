// Runs inside the visible CW page. No API calls or fuzzy person matching.
function inspectTicketQuality(ticketId, ticket) {
  const visible=el=>el && el.getBoundingClientRect().width>0 && el.getBoundingClientRect().height>0;
  const norm=value=>String(value||'').replace(/^\$\s*/,'').replace(/~$/,'').trim().toLowerCase();
  const one=selector=>{const list=[...document.querySelectorAll(selector)].filter(visible);if(list.length!==1)throw new Error('Expected one '+selector);return list[0];};
  try {
    const id=document.body.innerText.match(/Service Ticket #(\d+)\s*-/)?.[1];
    if(id!==String(ticketId)||norm(one('input.cw_company').value)!==norm(ticket.company))throw new Error('Ticket identity or Company changed.');
    const state={company:one('input.cw_company').value,contact:one('input.cw_contact').value,email:one('input.cw_emailAddress').value};
    const mismatches=[];
    if(ticket.site){state.site=one('input.cw_companyViewCompanyAddress').value;if(norm(state.site)!==norm(ticket.site))mismatches.push('site');}
    if(ticket.requestor && (norm(state.email)!==norm(ticket.requestor.email)||!state.contact.trim()))mismatches.push('requestor');
    if(ticket.classification){
      for(const [key,selector] of Object.entries({board:'input.cw_serviceBoard',type:'input.cw_type',subtype:'input.cw_subType',item:'input.cw_item'})){
        state[key]=one(selector).value;if(norm(state[key])!==norm(ticket.classification[key]))mismatches.push(key);
      }
    }
    if(ticket.dueDate){
      state.dueDate=one('input.cw_dueDate, .cw_dueDate input').value;
      const m=state.dueDate.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
      const iso=m?`${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`:state.dueDate.trim();
      if(iso!==ticket.dueDate)mismatches.push('dueDate');
    }
    return {valid:true,verified:!mismatches.length,mismatches,state};
  }catch(error){return {valid:false,verified:false,error:error.message};}
}

function contactEmailPickerStep(ticketId, company, email, action) {
  const visible=el=>el && el.getBoundingClientRect().width>0 && el.getBoundingClientRect().height>0;
  const norm=value=>String(value||'').trim().toLowerCase();
  const one=selector=>{const list=[...document.querySelectorAll(selector)].filter(visible);if(list.length!==1)throw new Error('Expected one '+selector);return list[0];};
  if(document.body.innerText.match(/Service Ticket #(\d+)\s*-/)?.[1]!==String(ticketId)||norm(one('input.cw_company').value)!==norm(company))throw new Error('Contact lookup ticket/Company changed.');
  if(action==='open'){
    const field=one('input.cw_contact');
    const arrow=field.parentElement?.parentElement?.nextElementSibling;
    if(!visible(arrow))throw new Error('Contact selector arrow was not found.');
    arrow.click();return {opened:true};
  }
  const emailField=one('#Email_Address-input'),companyField=one('#Company_Name-input');
  if(norm(companyField.value.replace(/^"|"$/g,''))!==norm(company))throw new Error('Contact picker is not scoped to the ticket Company.');
  if(action==='search'){
    const set=(field,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));};
    for(const id of ['#First_Name-input','#Last_Name-input'])set(one(id),'');
    set(emailField,email);
    one('.cw-toolbar-search').click();return {searched:true};
  }
  if(norm(emailField.value)!==norm(email))throw new Error('Contact email search changed.');
  const rows=[...document.querySelectorAll('tr.cw-ml-row')].filter(visible);
  const exact=rows.filter(row=>{
    const cells=[...row.querySelectorAll('td')].map(cell=>norm(cell.innerText));
    return cells.includes(norm(email))&&cells.includes(norm(company))&&cells.includes('active');
  });
  // The list must show exactly one result; a partial or duplicate result never selects.
  const count=document.body.innerText.match(/\b1\s*-\s*1\s+of\s+1\b/);
  if(rows.length!==1||exact.length!==1||!count)return {ready:false,count:rows.length,exact:exact.length,empty:rows.length===0&&/No records found|No results found|\b0\s*-\s*0\s+of\s+0\b/i.test(document.body.innerText)};
  if(action==='select'){(exact[0].querySelector('a')||exact[0]).click();return {selected:true};}
  return {ready:true};
}

async function ensureTicketQualityInTab({tabId,ticketId,ticket}) {
  await connectwiseTab(tabId);
  const found=await matchingFrame(tabId,ticketId,inspectTicketFrame),target={tabId,frameIds:[found.frameId]};
  const read=async()=>{const [frame]=await executeConnectWiseScript({target,func:inspectTicketQuality,args:[String(ticketId),ticket]});if(!frame.result?.valid)throw new Error(frame.result?.error||'Ticket quality fields unavailable.');return frame.result;};
  let state=await read();if(state.verified)return {ok:true,verified:true,alreadySet:true};
  const signature=JSON.stringify({ticketId,ticket});
  const [guard]=await executeConnectWiseScript({target,func:(signature)=>{const old=globalThis.__cwQualitySave;if(old)throw new Error('An earlier ticket-quality save is uncertain. Reload and recheck before Resume.');return true;},args:[signature]});
  if(!guard.result)throw new Error('Quality save guard could not be checked.');
  if(ticket.classification){
    const parents={};
    for(const [key,selector] of Object.entries({board:'input.cw_serviceBoard',type:'input.cw_type',subtype:'input.cw_subType',item:'input.cw_item'})){
      await read();
      await chooseTicketOptionInTab(tabId,found.frameId,selector,ticket.classification[key],ticketId);
      parents[key]=ticket.classification[key];
      const [check]=await executeConnectWiseScript({target,func:(parents)=>{
        const selectors={board:'input.cw_serviceBoard',type:'input.cw_type',subtype:'input.cw_subType',item:'input.cw_item'};
        const norm=v=>String(v||'').replace(/^\$\s*/,'').replace(/~$/,'').trim().toLowerCase();
        return Object.entries(parents).every(([k,v])=>{const fields=[...document.querySelectorAll(selectors[k])].filter(e=>e.getBoundingClientRect().width>0);return fields.length===1&&norm(fields[0].value)===norm(v);});
      },args:[parents]});
      if(!check.result)throw new Error('Classification parent changed while choosing '+key+'. Save was not attempted.');
    }
    const current=await matchingFrame(tabId,ticketId,inspectTicketFrame);
    if(current.state.status!==found.state.status)await chooseTicketOptionInTab(tabId,found.frameId,'ticket-status',found.state.status,ticketId);
  }
  if(ticket.requestor && (await read()).mismatches.includes('requestor')){
    const step=async action=>{const [r]=await executeConnectWiseScript({target,func:contactEmailPickerStep,args:[String(ticketId),ticket.company,ticket.requestor.email,action]});return r.result;};
    await step('open');
    let opened=false;
    for(let i=0;i<40;i++){
      const [r]=await executeConnectWiseScript({target,func:()=>Boolean(document.querySelector('#Email_Address-input'))});
      if(r.result){opened=true;break;}await new Promise(resolve=>setTimeout(resolve,200));
    }
    if(!opened)throw new Error('Contact picker did not open. No Save was attempted.');
    await step('search');let ready=false,lastContactResult;
    for(let i=0;i<50;i++){lastContactResult=await step('read');if(lastContactResult?.ready){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,200));}
    if(!ready)throw new Error(lastContactResult?.empty?'No CW contact was found for the requestor email in this Company. You can keep the current Contact and resume from the run page.':'No unique active CW contact matched the requestor email in this Company. Review the contact picker, or explicitly keep the current Contact from the run page.');
    await step('select');
    let matched=false;
    for(let i=0;i<40;i++){if(!(await read()).mismatches.includes('requestor')){matched=true;break;}await new Promise(resolve=>setTimeout(resolve,200));}
    if(!matched)throw new Error('Selected contact email was not retained. No Save was attempted.');
  }
  if(ticket.dueDate && (await read()).mismatches.includes('dueDate')){
    const [year,month,day]=ticket.dueDate.split('-');
    await trustedTicketText(tabId,found.frameId,'input.cw_dueDate, .cw_dueDate input',`${month}/${day}/${year}`,false);
  }
  // Contact selection may populate that contact's default Site. Keep the work-record Site.
  if(ticket.site && (await read()).mismatches.includes('site'))await selectSchoolSite(tabId,found.frameId,ticket.site);
  await executeConnectWiseScript({target,func:clearStatusEmailRecipients});
  for(let i=0;i<4;i++){state=await read();if(!state.verified)throw new Error('Ticket quality fields did not retain the requested values. No Save was attempted.');await new Promise(resolve=>setTimeout(resolve,250));}
  await executeConnectWiseScript({target,func:signature=>{globalThis.__cwQualitySave=signature;},args:[signature]});
  await trustedTicketSave(tabId,found.frameId,ticketId);
  let confirmed=false;
  for(let i=0;i<120;i++){
    const [check]=await executeConnectWiseScript({target,func:verifyTicketStatus,args:[String(ticketId),found.state.status]});
    if(check.result?.verified){confirmed=true;break;}await new Promise(resolve=>setTimeout(resolve,250));
  }
  if(!confirmed)throw new Error('Ticket quality Save was attempted once but not confirmed. No repeat Save was sent.');
  await reloadConnectWiseSafely(tabId);
  for(let i=0;i<80;i++){
    try{const saved=await matchingFrame(tabId,ticketId,inspectTicketFrame);const [check]=await executeConnectWiseScript({target:{tabId,frameIds:[saved.frameId]},func:inspectTicketQuality,args:[String(ticketId),ticket]});if(check.result?.verified)return {ok:true,verified:true,saved:true};}catch{}
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  throw new Error('Ticket quality Save was attempted once but not verified after reload. Stop before time entry.');
}

function contactExceptionSurface(ticketId,company,email){
 const visible=el=>el&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0;
 const norm=value=>String(value||'').trim().toLowerCase();
 const one=selector=>{const fields=[...document.querySelectorAll(selector)].filter(visible);if(fields.length!==1)throw Error('Contact recovery field is ambiguous: '+selector);return fields[0];};
 if(globalThis.__cwQualitySave)throw Error('An earlier quality Save is uncertain. Reload and recheck before a Contact exception.');
 if(document.body.innerText.match(/Service Ticket #(\d+)\s*-/)?.[1]!==String(ticketId)||norm(one('input.cw_company').value)!==norm(company))throw Error('Contact recovery ticket or Company changed.');
 if([...document.querySelectorAll('.cw_PsaMessageDialogContentViewImpl')].some(visible))throw Error('A confirmation dialog needs review. No Contact change was attempted.');
 const contact=one('input.cw_contact').value,currentEmail=one('input.cw_emailAddress').value;
 if(!contact.trim())throw Error('The current Contact is empty. Choose a valid Contact in CW before continuing.');
 const pickers=[...document.querySelectorAll('#Email_Address-input')].filter(visible);
 if(pickers.length>1)throw Error('Multiple contact pickers are open.');
 if([...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')].filter(visible).some(dialog=>!pickers.some(field=>dialog.contains(field))))throw Error('An unrelated dialog needs review before Contact recovery.');
 if(pickers.length&&(norm(pickers[0].value)!==norm(email)||norm(one('#Company_Name-input').value.replace(/^"|"$/g,''))!==norm(company)))throw Error('Contact picker search or Company changed.');
 return {contact,email:currentEmail,picker:pickers.length===1};
}

async function keepCurrentTicketContactInTab({tabId,ticketId,company,requestorEmail}){
 await connectwiseTab(tabId);
 const found=await matchingFrame(tabId,ticketId,inspectTicketFrame),target={tabId,frameIds:[found.frameId]};
 const read=async()=>{const [frame]=await executeConnectWiseScript({target,func:contactExceptionSurface,args:[String(ticketId),company,requestorEmail]});if(!frame.result?.contact)throw Error('Current Contact could not be verified.');return frame.result;};
 const original=await read();
 const unchanged=value=>value.contact===original.contact&&value.email===original.email;
 if(original.picker){
  await chrome.tabs.update(tabId,{active:true});
  const debugTarget={tabId};let attached=false,lease;
  try{
   lease=await attachConnectWiseDebugger(debugTarget);attached=true;
   const before=await read();if(!unchanged(before)||!before.picker)throw Error('Contact picker changed before closing.');
   await chrome.debugger.sendCommand(debugTarget,'Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27,nativeVirtualKeyCode:27});
   await chrome.debugger.sendCommand(debugTarget,'Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27,nativeVirtualKeyCode:27});
  }finally{if(attached)await chrome.debugger.detach(debugTarget).catch(()=>{});if(lease)await restoreForeignExtensionFrames(tabId,lease);}
 }
 for(let n=0;n<30;n++){const after=await read();if(!unchanged(after))throw Error('Current Contact changed. No exception was applied.');if(!after.picker)return {ok:true,verified:true,contact:after.contact,email:after.email};await new Promise(resolve=>setTimeout(resolve,200));}
 throw Error('The contact picker did not close. Close that picker in CW, then choose Keep current Contact again. No Save was attempted.');
}
