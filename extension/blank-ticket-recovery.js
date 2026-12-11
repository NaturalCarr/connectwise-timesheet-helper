// Only an empty New Ticket with the stopped plan's defaults is recoverable.
function blankTicketSurface(ticket,action=null){
 const visible=el=>el&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0;
 const text=String(document.body?.innerText||'');
 const editors=[...document.querySelectorAll('[contenteditable="true"]')].filter(visible);
 if(document.designMode==='on'||document.body?.isContentEditable)editors.push(document.body);
 const editorText=editors.some(el=>el.innerText.trim());
 const prompts=[...document.querySelectorAll('.cw_CwHTML')].filter(el=>visible(el)&&el.textContent.trim()==='Do you want to save your changes to this Ticket?');
 const dialogs=[...document.querySelectorAll('.cw_PsaMessageDialogContentViewImpl')].filter(visible);
 const summaries=[...document.querySelectorAll('input.cw_PsaSummaryHeader')].filter(visible);
 const draft=summaries.length===1&&/\bNew Ticket\b/.test(text)&&!/\bService Ticket #\d+/.test(text);
 if(!draft){if(action)throw Error('No blank New Ticket is present.');return {draft:false,prompt:prompts.length,dialogs:dialogs.length,editorText};}
 const allowed={cw_company:[ticket.company],cw_companyViewCompanyAddress:[ticket.site,ticket.company],cw_contact:[ticket.contact],cw_serviceBoard:[ticket.classification?.board||ticket.board],cw_status:[ticket.status],cw_type:[ticket.classification?.type||ticket.type],cw_subType:[ticket.classification?.subtype||ticket.subtype],cw_item:[ticket.classification?.item||''],cw_agreement:[ticket.agreement],cw_ticketOwner:[ticket.owner],cw_source:[ticket.source],cw_budgetHours:['0','0.00'],cw_hours:['0','0.00']};
 const derived=['cw_emailAddress','cw_companyViewAddress1','cw_companyViewAddress2','cw_companyViewCity','cw_companyViewState','cw_companyViewZip','cw_companyViewCountry'];
 const controls=[...document.querySelectorAll('input,textarea,select')].filter(visible);
 const companyControl=controls.find(el=>el.classList.contains('cw_company'));
 const siteControl=controls.find(el=>el.classList.contains('cw_companyViewCompanyAddress'));
 let companyPanel=companyControl?.parentElement;
 while(companyPanel?.parentElement&&!companyPanel.contains(siteControl)&&!companyPanel.contains(summaries[0]))companyPanel=companyPanel.parentElement;
 if(companyPanel?.contains(summaries[0])||companyPanel?.querySelector('.cw_serviceBoard'))companyPanel=null;
 const norm=value=>String(value||'').trim().replace(/^\$\s*/,'').replace(/\s+/g,' ').toLowerCase();
 const unchangedDefault=el=>typeof el.defaultValue==='string'&&el.value===el.defaultValue;
 const scheduleClasses=['cw_location','cw_reminderMinutes','cw_status'];
 const inheritedClasses=['cw_team','cw_ticketWhere','cw_billTime','cw_billExpenses','cw_billProducts','cw_billingMethod'];
 const zeroFinanceLabels=['Hourly Rate','Est. Time Rev','Est. Expense Rev','Est. Product Rev','Est. Time Cost','Est. Expense Cost','Est. Product Cost'];
 const isAncillaryDefault=el=>{
  if(!unchangedDefault(el))return false;
  if(el.closest('.cw_ServiceTicketResourceEditorViewImpl')&&scheduleClasses.some(name=>el.classList.contains(name)))return true;
  if(inheritedClasses.some(name=>el.classList.contains(name)))return true;
  const label=[...(el.closest('tr')?.querySelectorAll('.gwt-Label')||[])].map(node=>node.textContent.trim()).find(text=>text&&text!==':'&&text!=='USD');
  return ['0','0.00'].includes(el.value)&&zeroFinanceLabels.includes(label);
 };
 const blockedFields=[];
 let error=editorText?'New Ticket has edited notes.':null;
 for(const el of controls){
  if(['checkbox','radio','button','submit','hidden'].includes(el.type)||!String(el.value||'').trim())continue;
  if(el===summaries[0]){error='New Ticket contains a Summary.';blockedFields.push('Summary');continue;}
  if(isAncillaryDefault(el))continue;
  const key=Object.keys(allowed).find(name=>el.classList.contains(name));
  if(key&&allowed[key].some(value=>value&&norm(value)===norm(el.value)))continue;
  if(derived.some(name=>el.classList.contains(name)))continue;
  // CW splits the Company contact phone into two otherwise unnamed fields.
  if(el.tagName==='INPUT'&&!el.id&&/^[+()\d .-]+$/.test(el.value)&&el.value.replace(/\D/g,'').length>=7&&(companyPanel?.contains(el)||el.closest('.cw_CompanyContactView,.cw_companyView,.cw_CompanyView')))continue;
  blockedFields.push(el.getAttribute('name')||el.className||el.tagName);
 }
 if(!error&&blockedFields.length)error='New Ticket has unrecognized or changed fields ('+blockedFields.join('; ')+').';
 if(/Resources\s*&\s*Meetings\s+[1-9]\d*/i.test(text))error='New Ticket has scheduled resources or meetings.';
 const company=controls.filter(el=>el.classList.contains('cw_company'));
 if(company.length!==1||norm(company[0].value)!==norm(ticket.company))error='New Ticket Company differs from the stopped run.';
 const verified=!error&&dialogs.length<=1&&(!dialogs.length||prompts.length===1);
 if(!action)return {draft:true,prompt:prompts.length,dialogs:dialogs.length,verified,error,editorText,blockedFields};
 if(!verified)throw Error(error||'New Ticket dialog is unknown. No changes were discarded.');
 if(action==='leave'){
  if(dialogs.length)throw Error('New Ticket already has a dialog.');
  const back=[...document.querySelectorAll('.cw_ToolbarButton_Back .mm_button')].filter(visible);
  if(back.length!==1)throw Error('New Ticket Back button is ambiguous.');back[0].click();return {leaving:true};
 }
 if(action!=='discard'||prompts.length!==1||dialogs.length!==1)throw Error('New Ticket confirmation changed.');
 let root=prompts[0];while(root.parentElement&&![...root.querySelectorAll('.mm_button')].some(el=>visible(el)&&el.innerText.trim().toUpperCase()==="DON'T SAVE"))root=root.parentElement;
 const buttons=[...root.querySelectorAll('.mm_button')].filter(el=>visible(el)&&el.innerText.trim().toUpperCase()==="DON'T SAVE");
 if(buttons.length!==1)throw Error('New Ticket Don\'t Save button is ambiguous.');buttons[0].click();return {discarded:true};
}
async function recoverBlankTicketInTab(tabId,ticket){
 const read=()=>executeConnectWiseScript({target:{tabId,allFrames:true},func:blankTicketSurface,args:[ticket]});
 let frames=await read(),drafts=frames.filter(frame=>frame.result?.draft);
 if(!drafts.length)return {ok:true,recovered:false};
 if(drafts.length!==1||frames.some(frame=>frame.result?.editorText||(!frame.result?.draft&&(frame.result?.dialogs||frame.result?.prompt))))throw Error('New Ticket draft is ambiguous or contains notes. No changes were discarded.');
 const draft=drafts[0];if(!draft.result.verified)throw Error((draft.result.error||'New Ticket draft is not blank.')+' No changes were discarded.');
 const target={tabId,frameIds:[draft.frameId]};
 if(!draft.result.prompt){await executeConnectWiseScript({target,func:blankTicketSurface,args:[ticket,'leave']});
  for(let n=0;n<30;n++){frames=await read();if(frames.some(frame=>frame.result?.prompt))break;if(frames.every(frame=>!frame.result?.draft&&!frame.result?.dialogs))return {ok:true,recovered:true};await new Promise(resolve=>setTimeout(resolve,200));}}
 frames=await read();if(frames.some(frame=>frame.result?.editorText||(!frame.result?.draft&&(frame.result?.dialogs||frame.result?.prompt))))throw Error('New Ticket notes or dialogs changed. No changes were discarded.');
 await executeConnectWiseScript({target,func:blankTicketSurface,args:[ticket,'discard']});
 for(let n=0;n<30;n++){frames=await read();if(frames.every(frame=>!frame.result?.draft&&!frame.result?.prompt&&!frame.result?.dialogs))return {ok:true,recovered:true};await new Promise(resolve=>setTimeout(resolve,200));}
 throw Error('New Ticket confirmation did not close. No Save was attempted.');
}
