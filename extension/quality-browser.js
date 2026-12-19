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
    if(ticket.requestor && (norm(state.email)!==norm(ticket.emailOverride?.email||ticket.requestor.email)||!state.contact.trim()
      ||ticket.emailOverride&&state.contact!==ticket.emailOverride.contact))mismatches.push('requestor');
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
 let diagnostics;
 try{
  const visible=el=>el && el.getBoundingClientRect().width>0 && el.getBoundingClientRect().height>0 && getComputedStyle(el).visibility!=='hidden';
  const norm=value=>String(value||'').trim().toLowerCase();
  const one=selector=>{const list=[...document.querySelectorAll(selector)].filter(visible);if(list.length!==1)throw new Error('Expected one '+selector);return list[0];};
  if(document.body.innerText.match(/Service Ticket #(\d+)\s*-/)?.[1]!==String(ticketId)||norm(one('input.cw_company').value)!==norm(company))throw new Error('Contact lookup ticket/Company changed.');
  if([...document.querySelectorAll('.cw_PsaMessageDialogContentViewImpl')].some(visible))throw Error('A confirmation dialog needs review before Contact lookup.');
  const roots=[...document.querySelectorAll('.cw-gxt-wnd')].filter(root=>visible(root)&&[...root.querySelectorAll('.x-window-draggable')].some(header=>visible(header)&&header.textContent.trim()==='Select a Contact'));
  diagnostics={stage:action,contactWindows:roots.length,globalEmailFields:document.querySelectorAll('#Email_Address-input').length,visibleGlobalEmailFields:[...document.querySelectorAll('#Email_Address-input')].filter(visible).length};
  if(roots.length>1)throw Error('Multiple visible Select a Contact windows. No contact was selected.');
  if(action==='open'){
    if(roots.length===1)return {opened:true,alreadyOpen:true,diagnostics};
    const field=one('input.cw_contact');
    const arrow=field.parentElement?.parentElement?.nextElementSibling;
    if(!visible(arrow))throw new Error('Contact selector arrow was not found.');
    arrow.click();return {opened:true};
  }
  if(!roots.length)return {valid:true,ready:false,waiting:true,diagnostics};
  const root=roots[0];
  const selectors=['#Email_Address-input','#Company_Name-input','#First_Name-input','#Last_Name-input','.cw-toolbar-search'];
  const fields=Object.fromEntries(selectors.map(selector=>[selector,[...root.querySelectorAll(selector)].filter(visible)]));
  diagnostics.fields=Object.fromEntries(Object.entries(fields).map(([selector,list])=>[selector,{visible:list.length,enabled:list.filter(el=>!el.disabled&&!el.readOnly).length}]));
  diagnostics.contactLists=[...root.querySelectorAll('.contactpickerlist')].filter(visible).length;
  if(diagnostics.contactLists>1||Object.values(fields).some(list=>list.length>1))throw Error('Contact picker controls are ambiguous. No contact was selected.');
  if(diagnostics.contactLists!==1||Object.values(fields).some(list=>list.length!==1||list[0].disabled||list[0].readOnly))return {valid:true,ready:false,waiting:true,diagnostics};
  const scoped=selector=>fields[selector][0];
  const emailField=scoped('#Email_Address-input'),companyField=scoped('#Company_Name-input');
  if(action==='ready')return {valid:true,ready:true,diagnostics};
  if(action==='search'){
    const set=(field,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));};
    for(const id of ['#First_Name-input','#Last_Name-input'])set(scoped(id),'');
    set(companyField,company);
    set(emailField,email);
    globalThis.__cwContactSearch?.observer?.disconnect();
    const search={company:norm(company),email:norm(email),changed:false};
    const list=root.querySelector('.contactpickerlist');
    search.observer=new MutationObserver(records=>{if(records.some(record=>record.type==='childList'||record.type==='characterData'))search.changed=true;});
    search.observer.observe(list,{subtree:true,childList:true,characterData:true});
    globalThis.__cwContactSearch=search;
    scoped('.cw-toolbar-search').click();return {searched:true,diagnostics};
  }
  if(norm(companyField.value.replace(/^"|"$/g,''))!==norm(company))throw new Error('Contact picker is not scoped to the ticket Company.');
  if(norm(emailField.value)!==norm(email))throw new Error('Contact email search changed.');
  const rows=[...root.querySelectorAll('tr.cw-ml-row')].filter(visible);
  const exact=rows.filter(row=>{
    const cells=[...row.querySelectorAll('td')].map(cell=>norm(cell.innerText));
    return cells.includes(norm(email))&&cells.includes(norm(company))&&cells.includes('active');
  });
  // The list must show exactly one result; a partial or duplicate result never selects.
  const count=root.innerText.match(/\b1\s*-\s*1\s+of\s+1\b/);
  const search=globalThis.__cwContactSearch;
  const fresh=search?.company===norm(company)&&search?.email===norm(email)&&search.changed;
  if(rows.length!==1||exact.length!==1||!count)return {ready:false,count:rows.length,exact:exact.length,empty:rows.length===0&&/No records found|No results found|\b0\s*-\s*0\s+of\s+0\b/i.test(root.innerText),fresh:!!fresh,diagnostics};
  if(action==='select'){(exact[0].querySelector('a')||exact[0]).click();return {selected:true};}
  return {ready:true};
 }catch(error){return {valid:false,error:error.message,diagnostics};}
}

async function qualitySaveJournal(ticketId, value) {
  if (typeof chrome === 'undefined') return null;
  const key = `uncertainQualitySave:${ticketId}`;
  if (value === undefined) return (await chrome.storage.local.get(key))[key] || null;
  if (value === null) await chrome.storage.local.remove(key);
  else await chrome.storage.local.set({[key]:value});
}

async function recheckQualitySave(tabId, ticketId, pending, signature) {
  if (!pending || pending.signature !== signature || Number(pending.ticketId) !== Number(ticketId) || !pending.ticket) {
    throw Error('Uncertain ticket-quality Save does not match this work record. No reload or repeat Save was sent.');
  }
  // Persist before reload: a failed reload must not erase the no-repeat-write guard.
  await qualitySaveJournal(ticketId, pending);
  if(typeof inspectOwnerRecovery==='function'){
    const current=await matchingFrame(tabId,ticketId,inspectTicketFrame);
    const [validation]=await executeConnectWiseScript({target:{tabId,frameIds:[current.frameId]},func:inspectOwnerRecovery,args:[String(ticketId),pending.ticket.company,true]});
    if(validation?.result?.verified&&validation.result.ownerRequired)throw Error('Ticket Owner is a required field. Ticket quality Save was rejected. Use the runner Ticket Owner recovery; no reload or repeat Save was sent.');
  }
  await reloadConnectWiseSafely(tabId);
  let lastError = 'Saved fields are unavailable.';
  for (let i=0;i<80;i++) {
    try {
      const saved=await matchingFrame(tabId,ticketId,inspectTicketFrame);
      const [check]=await executeConnectWiseScript({target:{tabId,frameIds:[saved.frameId]},func:inspectTicketQuality,args:[String(ticketId),pending.ticket]});
      if(check?.result?.verified){
        await executeConnectWiseScript({target:{tabId,frameIds:[saved.frameId]},func:()=>{delete globalThis.__cwQualitySave;}});
        await qualitySaveJournal(ticketId,null);
        return {ok:true,verified:true,saved:true,recoveredAfterReload:true,...(pending.contactFallback?{contactFallback:{...pending.contactFallback,status:'saved_verified'}}:{})};
      }
      lastError=check?.result?.error || 'Saved fields do not match: '+(check?.result?.mismatches||[]).join(', ');
    } catch(error) { lastError=error.message; }
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  throw Error('Ticket quality Save remains unverified after a read-only reload. '+lastError+' No repeat Save was sent.');
}

async function ensureTicketQualityInTab({tabId,ticketId,ticket,previousFallback,qualitySaveUncertain=false}) {
  let contactFallback;
  const originalRequestor=ticket.requestor?{...ticket.requestor}:null;
  let missingRequestor=false,retainedContact=false;
  await connectwiseTab(tabId);
  let found=await matchingFrame(tabId,ticketId,inspectTicketFrame),target={tabId,frameIds:[found.frameId]};
  const read=async()=>{const [frame]=await executeConnectWiseScript({target,func:inspectTicketQuality,args:[String(ticketId),ticket]});if(!frame.result?.valid)throw new Error(frame.result?.error||'Ticket quality fields unavailable.');return frame.result;};
  let state=await read();
  const signature=JSON.stringify({ticketId,ticket});
  const [guard]=await executeConnectWiseScript({target,func:()=>({pending:globalThis.__cwQualitySave||null})});
  if(!guard.result)throw new Error('Quality save guard could not be checked.');
  let pending=await qualitySaveJournal(ticketId) || guard.result.pending || (qualitySaveUncertain?signature:null);
  if (typeof pending === 'string') {
    // Older builds kept only the original work signature in the page.
    let legacy;try{legacy=JSON.parse(pending);}catch{}
    if(pending!==signature || Number(legacy?.ticketId)!==Number(ticketId))throw Error('Unrecognized earlier ticket-quality Save guard. No repeat Save was sent.');
    let expected=ticket;
    if(previousFallback){
      const contact=previousFallback.retainedContact || (previousFallback.mode==='email_only'?previousFallback.selected?.name:null);
      if(Number(previousFallback.ticketId)!==Number(ticketId)||previousFallback.company!==ticket.company||previousFallback.site!==ticket.site||previousFallback.requested?.email!==ticket.requestor?.email||previousFallback.reason!=='confirmed_empty_email_search'||!contact||previousFallback.ticketEmail!==ticket.requestor.email)throw Error('Earlier Contact fallback evidence does not match this ticket. No repeat Save was sent.');
      expected={...ticket,emailOverride:{contact,email:previousFallback.ticketEmail}};
    }
    pending={signature,ticketId:Number(ticketId),ticket:expected,contactFallback:previousFallback||null};
  }
  if(pending)return recheckQualitySave(tabId,ticketId,pending,signature);
  // Owner assignment may itself Save. Run it only before quality edits and never
  // through an uncertain quality guard, which must remain read-only.
  if(ticket.owner&&typeof ensureTicketOwnerInTab==='function'){
    const owner=await ensureTicketOwnerInTab({tabId,ticketId,owner:ticket.owner});
    if(!owner?.verified)throw Error('Ticket Owner was not verified before quality edits. No quality Save was attempted.');
    found=await matchingFrame(tabId,ticketId,inspectTicketFrame);target={tabId,frameIds:[found.frameId]};state=await read();
  }
  if(state.verified)return {ok:true,verified:true,alreadySet:true};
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
    let lastPicker;
    const pickerError=message=>Error(message+' Picker diagnostics: '+JSON.stringify(lastPicker?.diagnostics||{})+'. No Save was attempted.');
    let lookupEmail=ticket.requestor.email;
    const step=async action=>{const [r]=await executeConnectWiseScript({target,func:contactEmailPickerStep,args:[String(ticketId),ticket.company,lookupEmail,action]});lastPicker=r?.result;if(lastPicker?.valid===false)throw pickerError(lastPicker.error);if(!lastPicker)throw Error('Contact lookup returned no inspection result. No Save was attempted.');return lastPicker;};
    await step('open');
    let opened=false;
    for(let i=0;i<75;i++){
      if((await step('ready')).ready){opened=true;break;}await new Promise(resolve=>setTimeout(resolve,200));
    }
    if(!opened)throw pickerError('Contact picker did not become visible and editable.');
    if(!(await step('search')).searched)throw pickerError('Contact picker changed before email search.');
    const results=async()=>{let last;for(let i=0;i<50;i++){last=await step('read');if(last?.ready||last?.empty&&last.fresh)return last;await new Promise(resolve=>setTimeout(resolve,200));}return last;};
    let lastContactResult=await results(),ready=!!lastContactResult?.ready;
    const alreadyMatched=!(await read()).mismatches.includes('requestor');
    if(alreadyMatched)await keepCurrentTicketContactInTab({tabId,ticketId,company:ticket.company,requestorEmail:ticket.requestor.email});
    missingRequestor=!ready&&!alreadyMatched&&!!lastContactResult?.empty&&!!lastContactResult.fresh;
    if(!ready&&!alreadyMatched&&lastContactResult?.empty&&lastContactResult.fresh&&ticket.fallbackContact){
      const fallback=ticket.fallbackContact;
      if(typeof fallback.email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fallback.email)||fallback.email.toLowerCase()===lookupEmail.toLowerCase())throw pickerError('Configured fallback Contact email is invalid or identical to the missing requestor.');
      contactFallback={ticketId:Number(ticketId),company:ticket.company,site:ticket.site,requested:structuredClone(ticket.requestor),selected:structuredClone(fallback),reason:'confirmed_empty_email_search',status:'selection_planned'};
      // Persist the configured exception before selecting or saving another Contact.
      if(typeof cwActiveAction!=='undefined'&&cwActiveAction){cwActiveAction.contactFallback=contactFallback;await cwActionJournal(cwActiveAction);}
      ticket={...ticket,requestor:structuredClone(fallback)};lookupEmail=fallback.email;
      if(!(await step('search')).searched)throw pickerError('Fallback Contact search could not be started.');
      lastContactResult=await results();ready=!!lastContactResult?.ready;
    }
    if(missingRequestor&&!ready&&lastContactResult?.empty&&lastContactResult.fresh){
      const kept=await keepCurrentTicketContactInTab({tabId,ticketId,company:ticket.company,requestorEmail:lookupEmail});
      retainedContact=true;
      contactFallback={ticketId:Number(ticketId),company:ticket.company,site:ticket.site,requested:originalRequestor,selected:{name:kept.contact,email:kept.email},reason:'confirmed_empty_email_search',mode:'email_only',status:'email_write_planned'};
    }
    if(!ready&&!alreadyMatched&&!retainedContact)throw pickerError(lastContactResult?.waiting?'Contact picker became unavailable while reading search results.':lastContactResult?.empty?'No CW contact was found for the requestor email in this Company. You can keep the current Contact and resume from the run page.':'No unique active CW contact matched the requestor email in this Company. Review the contact picker, or explicitly keep the current Contact from the run page.');
    if(!alreadyMatched&&!retainedContact&&!(await step('select')).selected)throw pickerError('Contact search results changed before selection.');
    let matched=false;
    for(let i=0;i<40;i++){if(retainedContact||!(await read()).mismatches.includes('requestor')){matched=true;break;}await new Promise(resolve=>setTimeout(resolve,200));}
    if(!matched)throw new Error('Selected contact email was not retained. No Save was attempted.');
  }
  if(ticket.dueDate && (await read()).mismatches.includes('dueDate')){
    const [year,month,day]=ticket.dueDate.split('-');
    await trustedTicketText(tabId,found.frameId,'input.cw_dueDate, .cw_dueDate input',`${month}/${day}/${year}`,false);
  }
  // Contact selection may populate that contact's default Site. Keep the work-record Site.
  if(ticket.site && (await read()).mismatches.includes('site'))await selectSchoolSite(tabId,found.frameId,ticket.site);
  if(missingRequestor){
    if(typeof originalRequestor.email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(originalRequestor.email))throw Error('A valid supplied requestor email is required. No Save was attempted.');
    const current=await read(),contact=current.state?.contact;
    if(!contact?.trim())throw Error('A valid current Contact is required before setting the requestor Email. No Save was attempted.');
    ticket={...ticket,emailOverride:{email:originalRequestor.email,contact}};
    contactFallback={...contactFallback,mode:retainedContact?'email_only':'site_contact_with_requestor_email',retainedContact:contact,ticketEmail:originalRequestor.email,status:'email_write_planned'};
    if(typeof cwActiveAction!=='undefined'&&cwActiveAction){cwActiveAction.contactFallback=contactFallback;await cwActionJournal(cwActiveAction);}
    await trustedTicketText(tabId,found.frameId,'input.cw_emailAddress',originalRequestor.email,false);
  }
  await executeConnectWiseScript({target,func:clearStatusEmailRecipients});
  for(let i=0;i<4;i++){state=await read();if(!state.verified)throw new Error('Ticket quality fields did not retain the requested values. No Save was attempted.');await new Promise(resolve=>setTimeout(resolve,250));}
  const saveGuard={signature,ticketId:Number(ticketId),ticket,contactFallback:contactFallback||null};
  await qualitySaveJournal(ticketId,saveGuard);
  await executeConnectWiseScript({target,func:guard=>{globalThis.__cwQualitySave=guard;},args:[saveGuard]});
  await trustedTicketSave(tabId,found.frameId,ticketId);
  let confirmed=false;
  for(let i=0;i<120;i++){
    const [check]=await executeConnectWiseScript({target,func:verifyTicketStatus,args:[String(ticketId),found.state.status]});
    if(check.result?.verified){confirmed=true;break;}await new Promise(resolve=>setTimeout(resolve,250));
  }
  return recheckQualitySave(tabId,ticketId,saveGuard,signature);
}

function contactExceptionSurface(ticketId,company,email,options=null){
 try{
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
 const picker=pickers[0]?.closest('.cw-gxt-wnd');
 if(pickers.length&&(!picker||[...picker.querySelectorAll('.x-window-draggable')].filter(el=>visible(el)&&el.textContent.trim()==='Select a Contact').length!==1||picker.querySelectorAll('.contactpickerlist').length!==1))throw Error('The Select a Contact window could not be identified.');
 if([...document.querySelectorAll('.cw-gxt-wnd,dialog[open],[role="dialog"],[aria-modal="true"]')].filter(visible).some(dialog=>dialog!==picker&&!dialog.contains(picker)))throw Error('An unrelated dialog needs review before Contact recovery.');
 if(options?.action==='close'){
  if(!picker||contact!==options.expected?.contact||currentEmail!==options.expected?.email)throw Error('Current Contact changed before closing its picker.');
  const close=[...picker.querySelectorAll('[name="closePicker"].cw-gxt-wnd-cls')].filter(visible);
  if(close.length!==1)throw Error('The Contact picker close button is ambiguous.');
  close[0].click();
 }
 return {valid:true,contact,email:currentEmail,picker:pickers.length===1};
 }catch(error){return {valid:false,error:error.message};}
}

async function keepCurrentTicketContactInTab({tabId,ticketId,company,requestorEmail}){
 await connectwiseTab(tabId);
 const found=await matchingFrame(tabId,ticketId,inspectTicketFrame),target={tabId,frameIds:[found.frameId]};
 const read=async(options=null)=>{const [frame]=await executeConnectWiseScript({target,func:contactExceptionSurface,args:[String(ticketId),company,requestorEmail,options]});if(frame?.result?.valid===false)throw Error(frame.result.error);if(!frame?.result?.contact)throw Error('Contact inspection returned no field values. No exception was applied.');return frame.result;};
 const original=await read();
 const unchanged=value=>value.contact===original.contact&&value.email===original.email;
 if(original.picker){
  // Input stays scoped to this tab; never activate the user's window or tab.
  await read({action:'close',expected:original});
 }
 for(let n=0;n<30;n++){const after=await read();if(!unchanged(after))throw Error('Current Contact changed. No exception was applied.');if(!after.picker)return {ok:true,verified:true,contact:after.contact,email:after.email};await new Promise(resolve=>setTimeout(resolve,200));}
 throw Error('The contact picker did not close. Close that picker in CW, then choose Keep current Contact again. No Save was attempted.');
}
