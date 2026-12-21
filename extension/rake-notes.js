// Serialized into the one verified ticket frame. Do not return unrelated CW text.
function rakeNoteSurface(ticketId,company,reference,mode,options){
 const visible=el=>el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0&&getComputedStyle(el).visibility!=='hidden';
 const all=(root,selector)=>[...root.querySelectorAll(selector)].filter(visible);
 const clean=value=>String(value||'').replace(/\s+/g,' ').trim();
 const label=el=>clean(el.innerText||el.getAttribute('aria-label')||el.title||el.value);
 const exact=(root,re,selector='button,a,[role=button],[role=tab],span,div,label,input[type=button]')=>{
  const found=all(root,selector).filter(el=>re.test(label(el)));
  return found.filter(el=>!found.some(child=>child!==el&&el.contains(child)));
 };
 const oneValue=selector=>{const fields=all(document,selector);return fields.length===1?clean(fields[0].value):'';};
 const status=oneValue('input.cw_status').replace(/~$/,'').trim();
 const refs=oneValue('input.cw_PsaSummaryHeader').match(/\bT\s*-\s*\d+\b/gi)||[];
 if(document.body.innerText.match(/Service Ticket #(\d+)\s*-/)?.[1]!==String(ticketId)||
    !company||oneValue('input.cw_company').toLowerCase()!==clean(company).toLowerCase()||
    refs.length!==1||refs[0].replace(/\s/g,'').toUpperCase()!==reference||!status||
    /^(?:Pending Closure|Completed|Closed)\b/i.test(status)||
    (options.expectedStatus&&status!==clean(options.expectedStatus).replace(/~$/,'').trim()))
  return {error:'Ticket, reference, Company or open status changed. Check the CW tab.'};
 const editors=all(document,'[contenteditable=true],textarea').filter(el=>!el.disabled&&!el.readOnly);
 const value=el=>String(el.value??el.innerText).replace(/\r\n?/g,'\n').trim();
 if(mode==='read'||mode==='open'){
  if(editors.some(el=>value(el)))return {error:'A draft is open. Review the CW ticket before continuing.'};
  const links=exact(document,/^New Note$/i);
  if(links.length!==1)return {wait:'Could not identify a unique New Note control.'};
  let panel=links[0].parentElement;
  while(panel&&panel!==document.body&&!/Discussion\s*\d*\s*Internal\s*\d*\s*Resolution\s*\d*\s*All\b/i.test(clean(panel.innerText)))panel=panel.parentElement;
  if(!panel||panel===document.body)return {wait:'The CW note tabs could not be identified.'};
  if(mode==='open'){
   if(editors.length||all(document,'[role=dialog]').length)return {error:'Another editor or dialog is open. No new draft was opened.'};
   links[0].click();return {opened:true};
  }
  const tabs=exact(panel,/^Internal(?:\s*\d+)?$/i);
  if(tabs.length!==1)return {wait:'The Internal notes tab is ambiguous.'};
  const tab=tabs[0].closest('[role=tab],button,a')||tabs[0];
  const count=clean(panel.innerText).match(/\bInternal\s*(\d*)\s*Resolution\b/i)?.[1];
  const empty=count==='0'||(count===''&&/\b(?:Discussion|All)\s*\d+/i.test(clean(panel.innerText)));
  let content='';
  if(!empty){
   const active=tab.closest('[aria-selected=true],[aria-current=true],.active,.selected,[class*="Selected"]');
   if(!active||!panel.contains(active)){
    if(options.select){tab.click();return {selecting:true};}
    return {wait:'Internal notes tab selection was not verified.'};
   }
   if(all(panel,'[aria-busy=true],[role=progressbar]').length||exact(panel,/^(?:load|show|view|read) more/i,'a,button,[role=button]').length)
    return {wait:'Load the remaining Internal notes before continuing.'};
   const body=clean(panel.innerText).split(/\bResolution\s*\d*\s*All\s*\d*\s*/i).slice(1).join(' ');
   if(!body||/^Customer updated$/i.test(body))return {wait:'Internal notes have not loaded.'};
   content=body;
  }
  const marked=(' '+content+' ').includes(' IIQ Ticket History · '+reference+' ');
  return {present:options.blocks.map(b=>marked&&content.includes(clean(b))),
   confirmed:Boolean(options.pending&&content.includes(clean(options.pending))),count,loaded:content.length};
 }
 if(editors.length!==1)return {wait:'Waiting for one CW New Note editor.'};
 const editor=editors[0];
 let box=editor.parentElement;
 while(box&&box!==document.body&&!all(box,'input.cw_isInternal').length&&!exact(box,/^Internal$/i,'button,label,[role=tab],[role=radio]').length)box=box.parentElement;
 if(!box||box===document.body||/Discussion\s*\d*\s*Internal\s*\d*\s*Resolution\s*\d*\s*All\b/i.test(clean(box.innerText))||
    !(/\b(?:new|add) note\b/i.test(clean(box.innerText))||box.closest('[role=dialog],form,[class*="note" i]')))
  return {wait:'Cannot confirm an Internal destination in the note editor.'};
 const inputs=all(box,'input.cw_isInternal,input[type=checkbox],input[type=radio]').filter(el=>el.matches('.cw_isInternal')||[...el.labels||[]].some(l=>/^Internal$/i.test(label(l))));
 const controls=inputs.length?inputs:exact(box,/^Internal$/i,'button,[role=tab],[role=radio]');
 if(controls.length!==1)return {wait:'The Internal note destination is ambiguous.'};
 const internal=controls[0];
 const selected=el=>el.checked===true||el.matches('[aria-checked=true],[aria-pressed=true],[aria-selected=true],.active,.selected');
 if(mode==='prepare'&&value(editor))return {error:'Existing note text was preserved.'};
 if(!selected(internal)){
  if(mode==='prepare'&&options.select){internal.click();return {selecting:true};}
  return {wait:'Internal was not selected.'};
 }
 const other=all(box,'input.cw_isDiscussion,input.cw_isResolution,button,[role=tab],[role=radio],input[type=checkbox],input[type=radio]').filter(el=>
  el!==internal&&selected(el)&&(el.matches('.cw_isDiscussion,.cw_isResolution,input[type=checkbox]')||/^(?:Discussion|Resolution)$/i.test(label(el))));
 if(other.length)return {error:'Another destination or notification remains selected. No note saved.'};
 if(mode==='prepare'){
  editor.focus();
  return document.activeElement===editor?{ready:true}:{wait:'Could not focus the note editor.'};
 }
 if(value(editor)!==options.note)return {error:'The note editor did not retain the exact reviewed text. No Save sent.'};
 const recipients=all(document,'input[type=checkbox],[role=checkbox]').filter(el=>{
  const name=clean([el.getAttribute('aria-label'),el.title,...[...el.labels||[]].map(label),el.parentElement.innerText].join(' '));
  return selected(el)&&/\b(?:contact|resources|cc|send (?:notes? as )?email|notify)\b/i.test(name);
 });
 if(recipients.length)return {error:'A notification or email recipient is still selected. No note saved.'};
 const buttons=exact(box,/^(?:Save(?: Note)?|Add Note)$/i,'button,[role=button],input[type=button],a').filter(el=>!editor.contains(el));
 if(buttons.length!==1||buttons[0].disabled||buttons[0].getAttribute('aria-disabled')==='true')
  return {error:'Could not verify a single note Save button. Review the open draft.'};
 if(mode==='save'){buttons[0].click();return {clicked:true};}
 return {ready:true};
}

async function rakeNoteCommand(message,mode,options={}){
 const {tabId,ticketId,company,reference,expectedStatus}=message;
 if(!Number.isSafeInteger(ticketId)||ticketId<=0||!/^T-\d+$/.test(reference))throw Error('Invalid CW history target.');
 const {frameId}=await matchingFrame(tabId,ticketId,inspectTicketFrame);
 const target={tabId,frameIds:[frameId]};
 let select=true,stable='',last;
 for(let i=0;i<32;i++){
  const [response]=await executeConnectWiseScript({target,func:rakeNoteSurface,args:[ticketId,company,reference,mode,{...options,select,expectedStatus:expectedStatus||''}]});
  last=response?.result;
  if(!last||last.error)throw Error(last?.error||'The CW note controls are unavailable.');
  if(last.selecting)select=false;
  if(last.ready||last.clicked||last.opened)return last;
  const key=last.present?JSON.stringify(last):'';
  if(key&&key===stable)return last;
  stable=key;
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 throw Error(last?.wait||'CW Internal notes did not settle. Check the open ticket.');
}
function rakeNoteKey({ticketId}){return 'iiqRake:pendingNote:'+ticketId;}
async function readRakeHistoryInTab(message){
 const key=rakeNoteKey(message),guard=(await chrome.storage.local.get(key))[key];
 const state=await rakeNoteCommand(message,'read',{blocks:message.blocks,pending:guard?.note||''});
 if(guard){
  if(!state.confirmed||guard.reference!==message.reference||guard.company!==message.company)
   throw Error('An earlier note Save is unconfirmed. Check Internal notes. No second Save was sent.');
  await chrome.storage.local.remove(key);
 }
 return {ok:true,verified:true,present:state.present};
}
async function saveRakeHistoryInTab(message){
 const {ticketId,reference,tabId,company,note,expectedStatus}=message;
 if(!expectedStatus||!note?.startsWith('Latest update · ')||!note.includes('\n\nIIQ Ticket History · '+reference+'\n\n'))
  throw Error('Missing reviewed IIQ history or CW status.');
 const key=rakeNoteKey(message);
 if((await chrome.storage.local.get(key))[key])throw Error('Check the earlier Internal note Save before continuing.');
 const prior=await rakeNoteCommand(message,'read',{blocks:[note]});
 if(prior.present[0])return {ok:true,ticketId,verified:true,alreadyPresent:true};
 await rakeNoteCommand(message,'open');
 const {frameId}=await matchingFrame(tabId,ticketId,inspectTicketFrame);
 const clear=()=>executeConnectWiseScript({target:{tabId,frameIds:[frameId]},func:clearStatusEmailRecipients});
 await clear();
 await rakeNoteCommand(message,'prepare');
 await chrome.debugger.sendCommand({tabId},'Input.insertText',{text:note});
 await new Promise(resolve=>setTimeout(resolve,250));
 await clear();
 await rakeNoteCommand(message,'verify',{note});
 await cwActionCheckpoint(true);
 await chrome.storage.local.set({[key]:{reference,company,note}});
 await rakeNoteCommand(message,'save',{note});
 // The editor closing alone is not a receipt. Read the saved Internal tab after reload.
 for(let i=0;i<60;i++){
  await new Promise(resolve=>setTimeout(resolve,300));
  const [state]=await executeConnectWiseScript({target:{tabId,frameIds:[frameId]},func:()=>![...document.querySelectorAll('[contenteditable=true],textarea')].some(el=>el.getBoundingClientRect().width&&String(el.value??el.innerText).trim())});
  if(!state?.result)continue;
  await reloadConnectWiseSafely(tabId);
  for(let j=0;j<60;j++){
   try{await matchingFrame(tabId,ticketId,inspectTicketFrame);break;}catch{await new Promise(resolve=>setTimeout(resolve,300));}
  }
  const receipt=await readRakeHistoryInTab({...message,blocks:[note]});
  if(receipt.present[0])return {ok:true,ticketId,verified:true};
  break;
 }
 throw Error('Internal note Save attempted once. No saved note was verified. Review CW before continuing.');
}
