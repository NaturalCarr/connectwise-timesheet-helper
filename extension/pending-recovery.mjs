export function describeHealth(health) {
 const action=health.actions?.find(a=>a.phase==='running')||health.actions?.[0]||health.interrupted||health.lastAction;
 if(!action)return health.pending?'Background action details are unavailable.':'No background action is pending.';
 return [action.action,action.ticketId?'CW #'+action.ticketId:action.summary,
  action.startedAt?'Started '+new Date(action.startedAt).toLocaleString():null,
  action.lastConfirmedStep?'Last confirmed: '+action.lastConfirmedStep:null,
  action.state||action.phase].filter(Boolean).join(' · ');
}
export async function reconcilePendingRun(run, tabId, driver, log) {
 const health=await driver.health();await log('health',health);
 if(health.pending)throw Error('The background action is still executing ('+describeHealth(health)+'). No recovery navigation or retry was sent. Check again after it finishes; elapsed time does not cancel a write.');
 const rows=run.evidence?.results||run.result?.results||[];
 const row=rows.findLast(r=>r.step && !['completed_verified','status_changed_verified','deferred'].includes(r.status));
 if(!row)throw Error('No stopped ticket checkpoint is available to reconcile. Saved work was left unchanged.');
 const item=run.plan.tickets.find(i=>i.recordId===row.recordId);
 if(!item)throw Error('The stopped ticket is missing from the saved plan.');
 const ticketId=row.ticketId||item.existingTicketId||null;
 await log('draft-check',{ticketId,recordId:row.recordId});
 await driver.recoverDraft(tabId,{ticketId,entries:item.timeEntries,creationTicket:ticketId?null:item.ticket});
 if(ticketId){
  const verified=await driver.openTicket(tabId,{ticketId,ticket:item.ticket,numberOnly:true});
  if(!verified)throw Error('The stopped ticket identity was not verified.');
  await log('ticket-verified',{ticketId});
  return {verified:true,ticketId,message:'Stopped ticket verified. Resume will recheck saved time and status before any write.'};
 }
 const matches=await driver.findTickets(tabId,item.ticket);
 await log('duplicate-lookup',{matches});
 if(!Array.isArray(matches))throw Error('Duplicate lookup was not verified.');
 if(matches.length>1)throw Error('Multiple matching tickets; choose the intended ticket before continuing. No ticket was created.');
 if(matches.length===1 && (!Number.isSafeInteger(matches[0].ticketId)||matches[0].ticketId<=0))throw Error('The matching ticket ID was not verified.');
 return {verified:true,matches,message:matches.length?'One matching ticket found. Resume will verify and reuse it.':'No matching ticket found. Resume will search again before creating anything.'};
}
