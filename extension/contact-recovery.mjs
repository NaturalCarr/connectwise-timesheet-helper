export function contactRecoveryCandidate(run){
 if(run?.state!=='stopped'||run.result?.ok)return null;
 const contactFailure=/No (?:unique active CW contact matched|CW contact was found)|Contact picker did not open|Contact picker did not become visible and editable|Contact picker became unavailable while reading search results|Selected contact email was not retained/i;
 if(run.result?.error&&!contactFailure.test(run.result.error))return null;
 if(run.result?.lastStep&&run.result.lastStep!=='ensureTicketQuality')return null;
 const index=run.result?.activeIndex??((run.result?.results?.length||0)-1),result=run.result?.results?.[index],item=run.plan?.tickets?.[index];
 if(result?.step!=='ensureTicketQuality'||!Number.isSafeInteger(result.ticketId)||result.ticketId<=0||!item?.ticket?.requestor?.email)return null;
 if(result.entries?.some(entry=>entry.status==='save_attempted')||!contactFailure.test(result.error||''))return null;
 return {index,ticketId:result.ticketId,company:item.ticket.company,requestor:structuredClone(item.ticket.requestor)};
}
export function keepContactInPlan(run,candidate,kept){
 const current=contactRecoveryCandidate(run);
 if(!current||JSON.stringify(current)!==JSON.stringify(candidate)||!kept?.verified||!kept.contact?.trim())throw Error('Stopped contact issue changed. Reopen this saved run before continuing.');
 const next=structuredClone(run);
 next.contactExceptions=(next.contactExceptions||[]).concat({ticketId:current.ticketId,recordId:next.plan.tickets[current.index].recordId||null,requested:current.requestor,kept:{contact:kept.contact,email:kept.email||''},approvedAt:new Date().toISOString()});
 next.result.contactExceptions=structuredClone(next.contactExceptions);
 delete next.plan.tickets[current.index].ticket.requestor;
 return next;
}
