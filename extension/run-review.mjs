import { reviewPlan } from './workflow.mjs';
const element=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
const steps={
 recoverResumeDraft:'Checking draft',findTickets:'Searching for matches',createTicket:'Creating ticket',
 openTicket:'Opening ticket',readTicketSummary:'Reading summary',completeExisting:'Checking completion',
 ensureTicketCompany:'Checking company',ensureTicketSite:'Checking site',ensureTicketQuality:'Checking ticket fields',
 ensureTicketOwner:'Checking owner',setTicketStatus:'Setting ticket status',verifyTicketStatus:'Verifying ticket status',
 findTimeEntries:'Checking saved time',openNewTimeEntry:'Opening time entry',fillTimeEntry:'Filling time entry',
 verifyTimeDraft:'Checking draft',saveTimeEntry:'Saving time',verifyTimeEntry:'Verifying saved time'
};
export function ticketDisplay(run,index,active){
 const row=run.result?.results?.[index] ?? run.evidence?.results?.[index];
 const current=active?.ticketIndex===index && active.action!=='skip-confirmed-ticket';
 const step=current?active.action:row?.step;
 const entry=current?active.entryIndex:row?.entryIndex;
 const count=run.plan.tickets[index].timeEntries.length;
 const detail=[steps[step],Number.isInteger(entry)&&count>1&&step?.includes('Time')?`${entry+1}/${count}`:''].filter(Boolean).join(' · ');
 if(current)return ['working','Working',detail];
 if(['completed_verified','status_changed_verified'].includes(row?.status))
   return ['passed','Passed',[row.ticketId?'CW #'+row.ticketId:'',row.ticketStatus||'Verified'].filter(Boolean).join(' · ')];
 if(row?.status==='deferred')return ['deferred','Deferred','Retry at end'];
 if(run.result?.userStopped && !row?.step)return ['queued','Queued',''];
 if(row?.status==='stopped'||(run.state==='stopped'&&row?.step))
   return ['stopped','Stopped',detail];
 if(run.state==='running'&&row?.step)return ['working','Working',detail];
 return run.state==='ready'?['ready','Ready','']:['queued','Queued',''];
}
export function renderRunReview(container,plan,{live=false}={}){
 container.replaceChildren();container.classList.add('run-review');
 const cards=[];
 const review=reviewPlan(plan);
 const hours=minutes=>(minutes/60).toFixed(2)+' h';
 for(const [index,ticket] of review.tickets.entries()){
  const item=plan.tickets[index],card=element('details',undefined,'review-ticket');
  const header=element('summary',undefined,'review-ticket-heading');
  const info=element('div',undefined,'review-ticket-info');
  const metaText=item.completionRef?'Status only':`${ticket.entries} time ${ticket.entries===1?'entry':'entries'}`;
  info.append(element('span',`Ticket ${index+1} of ${review.tickets.length}`,'review-number'),element('h3',ticket.summary),element('span',`${metaText} · Target: ${ticket.status}`,'review-compact-meta'));
  header.append(info);
  if(live){
    const box=element('div',undefined,'review-live'),label=element('strong'),detail=element('span');
    box.setAttribute('aria-live','polite');
    box.setAttribute('aria-atomic','true');
    box.append(label,detail);header.append(box);
    cards.push({card,label,detail});
  }
  const body=element('div',undefined,'review-ticket-body');card.append(header,body);
  const meta=element('div',undefined,'review-meta');meta.append(element('span',ticket.lookup),element('span',`Final status: ${ticket.status}`,'review-status'));body.append(meta,element('p',ticket.action,'review-action'));
  if(item.ticket.description)body.append(element('p',item.ticket.description,'review-description'));
  body.append(element('h4',`${ticket.entries} time ${ticket.entries===1?'entry':'entries'}`));
  for(const entry of item.timeEntries){
    const row=element('section',undefined,'review-entry');
    const start=entry.start.split(':').map(Number),end=entry.end.split(':').map(Number);
    row.append(element('strong',`${entry.date} · ${entry.start}–${entry.end} · ${hours(end[0]*60+end[1]-start[0]*60-start[1])}`),element('p',entry.notes,'review-notes'),element('small',`${entry.workType} · ${entry.workRole} · ${entry.billable==='AUTO'?'Billing: ConnectWise default (unconfirmed)':entry.billable==='B'?'Billable':entry.billable==='NB'?'Do not bill':'No charge'}`));
    body.append(row);
  }
  container.append(card);
 }
 if(review.days.length){
  const summary=element('section',undefined,'review-totals');summary.append(element('h3','Daily totals'));
  for(const day of review.days){summary.append(element('h4',day.date),element('p',`${hours(day.totalMinutes)} total · ${hours(day.lunchMinutes)} lunch`),element('p',`${hours(day.billableMinutes)} billable · ${hours(day.nonbillableMinutes)} nonbillable · ${hours(day.unknownBillingMinutes)} billing unconfirmed`),element('p',`${day.gaps.length} unassigned gaps · ${day.overlaps.length} overlaps · ${hours(day.shortfallMinutes)} below 8.5 h target`));}
  summary.append(element('small','Gaps apply only within entered times. No time is added automatically.'));container.append(summary);
 }
 // Keep expanded tickets, focus and scroll position intact across checkpoints.
 return (run,active)=>{
  let passed=0;
  cards.forEach(({card,label,detail},index)=>{
    const [state,title,step]=ticketDisplay(run,index,active);
    if(state==='passed')passed++;
    if(card.dataset.state!==state)card.dataset.state=state;
    if(label.textContent!==title)label.textContent=title;
    if(detail.textContent!==step)detail.textContent=step;
  });
  return passed;
 };
}
