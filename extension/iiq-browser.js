// IIQ is read-only. Only use rendered content from the verified ticket.
function inspectIiqTicket(reference, includeHistory=false) {
 const visible = el => el && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
 const headings = [...document.querySelectorAll('h1,h2,h3,[role="heading"]')].filter(visible);
 const refs = headings.map(el => {
  const label = el.getAttribute('aria-label') || '';
  const full = label.match(/Ticket\s*#?\s*T\s*-\s*(\d+)/i) || el.innerText.match(/Ticket\s*#?\s*T\s*-\s*(\d+)/i);
  const badge = el.querySelector('[data-testid="ticket-number"]')?.textContent.trim().match(/^T\s*-\s*(\d+)$/i);
  return full?.[1] || badge?.[1];
 }).filter(Boolean);
 const statuses = [...document.querySelectorAll('a[ng-bind="$ctrl.GetTicketStatusText()"]')].filter(visible);
 if (refs.length !== 1 || `T-${refs[0]}` !== reference || statuses.length !== 1 || !statuses[0].innerText.trim()) return { verified: false };
 const ticket={verified:true,reference,status:statuses[0].innerText.trim(),url:location.href,observedAt:new Date().toISOString()};
 if(!includeHistory)return ticket;
 const text=el=>(el?.innerText||'').trim().replace(/\u00a0/g,' ');
 const nodes=(root,selector)=>[...root.querySelectorAll(selector)].filter(visible);
 const roots=nodes(document,'[data-testid*="timeline" i],ticket-timeline,iiq-ticket-timeline,[class*="timeline" i],[aria-label="Timeline"]');
 const timeline=roots.find(el=>/submitted the ticket|added (?:a )?comment/i.test(text(el)) && !roots.some(parent=>parent!==el&&parent.contains(el)));
 const labels=nodes(document,'a,button,[role="tab"],span,div').filter(el=>/^Timeline$/i.test(text(el)));
 let section=timeline||labels[0];
 while(section && section!==document.body && !/submitted the ticket/i.test(text(section)))section=section.parentElement;
 const problem=reason=>({...ticket,historyError:reason});
 if(!section||section===document.body||!visible(section))return problem('The full IIQ timeline could not be identified. Open the Timeline tab and load earlier messages.');
 if(nodes(section,'[aria-busy="true"],[role="progressbar"]').length||
    nodes(section,'button,a,[role="button"]').some(el=>/^(?:load|show|view|read) (?:more|older|earlier)|^expand all/i.test(text(el))))
   return problem('Expand all IIQ messages and load the complete timeline before scanning.');
 const action=/\b(?:added (?:a )?comment|added (?:a )?reply|replied(?: to (?:the )?ticket)?)\s*:?$/i;
 const bodySelector='[data-testid="comment-body"],[data-testid="ticket-comment-body"],.comment-body,.comment-text,[ng-bind-html]';
 const candidates=nodes(section,'div,span,strong,b,p,h3,h4,h5,li,article,header,[data-testid]').filter(el=>!el.closest(bodySelector)&&action.test(text(el)));
 const events=candidates.filter(el=>!candidates.some(child=>child!==el&&el.contains(child)));
 const messages=[];
 for(const event of events){
  // Ascend only as far as the single dated event, never into another response.
  let row=event;
  const stamp=/\b(\d{1,2}\/\d{1,2}\/\d{2,4})\s+(\d{1,2}:\d{2}\s*[AP]M)\b/i;
  let parsed;
  while(row && row!==section){
   const full=text(row),match=full.match(stamp);
   if(events.filter(el=>row.contains(el)).length>1||/submitted the ticket|status changed from/i.test(full))break;
   if(match){
    const rest=full.slice(match.index+match[0].length).trim();
    const parts=rest.match(/^([^\n]{1,120}?)\s+(?:added (?:a )?(?:comment|reply)|replied(?: to (?:the )?ticket)?)\s*:?\s+([\s\S]+)$/i);
    if(parts){
     const body=nodes(row,bodySelector).filter(el=>text(el)&&!el.parentElement.closest(bodySelector));
     if(body.length>1)return problem('An IIQ comment has ambiguous message text.');
     parsed={author:parts[1].replace(/\s+/g,' ').trim(),timestamp:match[1]+' '+match[2].replace(/\s+/g,' ').toUpperCase(),body:body.length?text(body[0]):parts[2].trim()};
     break;
    }
   }
   row=row.parentElement;
  }
  if(!parsed)return problem('An IIQ comment could not be matched to its author, time and message.');
  messages.push(parsed);
 }
 const expected=text(section).match(/\b(?:added (?:a )?(?:comment|reply)|replied(?: to (?:the )?ticket)?)\s*:?\s*$/gim)?.length||0;
 if(expected!==messages.length)return problem('Some IIQ messages could not be read. Review the timeline before continuing.');
 return {...ticket,messages};
}
function prepareIiqSearch() {
 const visible = el => el && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
 const input = document.getElementById('global-search-input');
 if (visible(input)) { input.focus(); input.select(); return { ready: true }; }
 const buttons = [...document.querySelectorAll('[data-testid="btn-global-search"]')].filter(visible);
 if (buttons.length !== 1) return { ready: false };
 buttons[0].click(); return { ready: false };
}
function inspectIiqSearch(reference) {
 const input = document.getElementById('global-search-input');
 if (!input || input.value !== reference) return { verified: false };
 const visible = el => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
 const links = [...document.querySelectorAll('a')].filter(visible).filter(link => {
  const kind = link.querySelector('[data-testid="label-entity-type"]');
  const label = link.querySelector('[data-testid="label-primary"]');
  if (kind?.textContent.trim() !== 'Ticket' || !label) return false;
  const match = label.textContent.match(/#?\s*T\s*-\s*(\d+)\b/i);
  return match && `T-${match[1]}` === reference;
 });
 const urls = [...new Set(links.map(link => link.href))];
 if (urls.length > 1) throw new Error('IIQ search returned multiple exact ticket links.');
 if (!urls.length) return { verified: false };
 const url = new URL(urls[0]);
 if (url.origin !== location.origin || !/^\/agent\/tickets\/[0-9a-f-]{36}$/i.test(url.pathname)) throw new Error('IIQ ticket link was not a same-site ticket detail link.');
 return { verified: true, url: url.href };
}
async function readIiqStatusInTab({ tabId, reference, includeHistory=false }) {
 if (!/^T-\d+$/.test(reference || '')) throw new Error('An exact IIQ reference is required.');
 const tab = await chrome.tabs.get(tabId);
 const origin = new URL(tab.url || '').origin;
 if (!/^https:\/\/[a-z0-9-]+\.incidentiq\.com$/i.test(origin)) throw new Error('Choose a signed-in IIQ tab.');
 const target = { tabId };
 const run = async (func, args = []) => {
  const current = await chrome.tabs.get(tabId);
  if (new URL(current.url || '').origin !== origin) throw new Error('IIQ tab navigated away or needs sign-in.');
  const [result] = await chrome.scripting.executeScript({ target, func, args });
  return result?.result;
 };
 // Always use a fresh search, including when this ticket was read during preview.
 // Input stays scoped to this tab; never activate the user's window or tab.
 let ready = false;
 for (let attempt = 0; attempt < 40; attempt++) {
  if ((await run(prepareIiqSearch))?.ready) { ready = true; break; }
  await new Promise(resolve => setTimeout(resolve, 250));
 }
 if (!ready) throw new Error('IIQ global search was not available. Open a signed-in ticketing page.');
 let attached = false;
 try {
  await attachConnectWiseDebugger(target); attached = true;
  if (!(await run(prepareIiqSearch))?.ready) throw new Error('IIQ search focus was lost.');
  await chrome.debugger.sendCommand(target, 'Input.insertText', { text: reference });
  await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
 } finally { if (attached) await detachConnectWiseDebugger(target).catch(() => {}); }
 let match;
 for (let attempt = 0; attempt < 120; attempt++) {
  match = await run(inspectIiqSearch, [reference]);
  if (match?.verified) break;
  await new Promise(resolve => setTimeout(resolve, 250));
 }
 if (!match?.verified) throw new Error('An exact IIQ search result was not verified. No CW update was attempted.');
 await chrome.tabs.update(tabId, { url: match.url });
 let stable = 0, signature = '', state;
 for (let attempt = 0; attempt < 120; attempt++) {
  try { state = await run(inspectIiqTicket, [reference,includeHistory]); } catch (error) {
   if (/navigated away|sign-in/.test(error.message)) throw error;
   state = null;
  }
  const next=state?.verified&&(!includeHistory||new URL(state.url).pathname===new URL(match.url).pathname)?JSON.stringify([state.status,state.messages,state.historyError]):'';
  stable = next && next === signature ? stable + 1 : 0;
  signature=next;
  if (stable >= 3 && (!state.historyError||attempt>=14)) return { ok: true, ...state };
  await new Promise(resolve => setTimeout(resolve, 500));
 }
 throw new Error('IIQ ticket identity and current status were not verified. No CW update was attempted.');
}
