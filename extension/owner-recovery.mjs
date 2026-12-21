export function ownerRecoveryCandidate(run){
 if(run?.state!=='stopped'||run.result?.ok)return null;
 const index=run.result?.activeIndex??((run.result?.results?.length||0)-1),result=run.result?.results?.[index],item=run.plan?.tickets?.[index];
 if(!Number.isSafeInteger(result?.ticketId)||result.ticketId<=0||!item?.ticket?.company||result.entries?.some(e=>e.status==='save_attempted'))return null;
 if(run.ownerExceptions?.some(e=>e.ticketId===result.ticketId))return null;
 const error=result.error||run.result.error||'';
 const ownerLookup=result.step==='ensureTicketOwner'&&/choice was not located|No ticket Save or time entry was attempted|Ticket owner is required/i.test(error);
 const ownerValidation=['ensureTicketSite','ensureTicketCompany','ensureTicketOwner','ensureTicketQuality'].includes(result.step)&&/Ticket Owner is a required field|Site Save was attempted once but not confirmed/i.test(error);
 if(!ownerLookup&&!ownerValidation)return null;
 return {index,ticketId:result.ticketId,company:item.ticket.company,requestedOwner:item.ticket.owner||'',requiresValidation:!ownerLookup};
}
export function approveOwnerRecovery(run,candidate,owner){
 if(JSON.stringify(ownerRecoveryCandidate(run))!==JSON.stringify(candidate)||!owner?.trim())throw Error('Stopped owner issue changed. Reopen this run.');
 const next=structuredClone(run);
 next.ownerExceptions=(next.ownerExceptions||[]).concat({...candidate,replacementOwner:owner.trim(),approvedAt:new Date().toISOString(),status:'approved'});
 next.plan.tickets[candidate.index].ticket.owner=owner.trim();
 return next;
}
