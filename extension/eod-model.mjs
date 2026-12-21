import { cleanEodNotes } from './payroll-report.mjs';
import { normalizeEodExtras, renderEodExtras, renderVisitTimes } from './eod-extras.mjs';
export const isDitlTitle = (title) => /(^|\s)ditl(?=\s|$)/i.test(String(title || ''));
export const eodStatuses = ['Scheduled Remote', 'Scheduled Onsite', 'Working Issue Now',
  'Scheduling Required', 'Escalate / Awaiting lead', 'Waiting Parts/Repair', 'Waiting Client Response', 'Waiting on 3rd Party',
  'Waiting for next onsite visit', 'Pending Closure', 'Completed', 'Closed', 'Closed/Client Unresponsive'];

const escape = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export function validateEod(record) {
  if (!record || !/^\d{4}-\d{2}-\d{2}$/.test(record.date || '') || !record.subject?.trim()
    || !Array.isArray(record.tickets)) throw new Error('Date, subject, and at least one ticket are required.');
  const seen = new Set();
  const tickets = record.tickets.map((ticket) => {
    const ticketId = ticket.ticketId ? Number(ticket.ticketId) : null;
    const titleContains = String(ticket.titleContains || '').trim();
    if (ticketId !== null && (!Number.isSafeInteger(ticketId) || ticketId < 1)) throw new Error('Ticket number must be a positive integer.');
    if (Boolean(ticketId) === Boolean(titleContains)) throw new Error('Each ticket needs either its ConnectWise number or title text, not both.');
    if (/[*?]/.test(titleContains)) throw new Error('Title text must be literal, without search wildcards.');
    if (!eodStatuses.includes(ticket.status)) throw new Error('Choose a supported status for each ticket.');
    if (!String(ticket.notes || '').trim() && !ticket.omitFromEod) throw new Error('Actual work notes are required for each ticket.');
    const key = ticketId ? `id:${ticketId}` : `title:${titleContains.toLowerCase()}`;
    if (seen.has(key)) throw new Error('A ticket reference appears more than once.');
    seen.add(key);
    if(ticket.reportStatus!==undefined && (typeof ticket.reportStatus!=='string' || ticket.reportStatus.trim().length>80))throw new Error('Report status must be text up to 80 characters.');
    return { ticketId, titleContains, reportStatus:ticket.reportStatus?.trim(), omitFromEod:ticket.omitFromEod===true || !cleanEodNotes(ticket.notes), status: ticket.status, notes: cleanEodNotes(ticket.notes),
      nextStep: cleanEodNotes(ticket.nextStep) };
  });
  return { date: record.date, subject: record.subject.trim(), ...normalizeEodExtras(record), tickets };
}

export function renderEod(record, verified) {
  const plan = validateEod(record);
  if (verified.length !== plan.tickets.length || verified.some((item, index) =>
    !item.verified || !Number.isSafeInteger(item.ticketId) || item.status !== plan.tickets[index].status)) {
    throw new Error('Every ticket status must be saved and verified before generating the email.');
  }
  return renderEodTable(plan, verified);
}

export function renderPlannedEod(record) {
  const plan=validateEod(record);
  return renderEodTable(plan,record.tickets.map(row=>({summary:row.summary || row.titleContains})));
}

function reportTitle({ subject, date }) {
  const title = subject.replace(/\s+/g, ' ');
  const [year, month, day] = date.split('-');
  const monthName = new Date(date + 'T00:00:00Z').toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  // Keep the date for undated subjects without repeating the usual ISO, US or written dates.
  const numeric = new RegExp(`\\b0?${Number(month)}[./-]0?${Number(day)}[./-]${year}\\b`);
  const written = new RegExp(`\\b(?:${monthName}|${monthName.slice(0, 3)}\\.?) 0?${Number(day)},? ${year}\\b`, 'i');
  return title.includes(date) || numeric.test(title) || written.test(title) ? title : `${title} - ${date}`;
}

function renderEodTable(plan, verified) {
  const lines = (text) => text.split(/\r?\n/).filter(Boolean).map((line) => `<li>${escape(line)}</li>`).join('');
  const title = `<tr><th colspan="4" align="center" style="border:1px solid #444;padding:12px 8px;text-align:center;white-space:nowrap;font-size:18px;font-weight:bold;background-color:#fff">${escape(reportTitle(plan))}</th></tr>`;
  const headings = ['Ticket', 'Status', 'Notes', 'Next Step'].map(label =>
    `<th style="border:1px solid #444;padding:8px;text-align:left;background-color:#eee">${label}</th>`).join('');
  return `<table style="border-collapse:collapse;border:1px solid #444;color:#111;background-color:#fff" border="1" cellspacing="0" cellpadding="8"><thead>${title}<tr>${headings}</tr></thead><tbody>${renderVisitTimes(plan)}${plan.tickets.map((ticket, index) => (ticket.omitFromEod || /payroll\s+wrap/i.test(verified[index].summary || ticket.titleContains)) ? '' :
    `<tr><td style="border:1px solid #444;padding:8px;vertical-align:top">${escape(verified[index].summary || ticket.titleContains || 'Ticket')}</td><td style="border:1px solid #444;padding:8px;vertical-align:top">${escape(ticket.reportStatus || ticket.status)}</td><td style="border:1px solid #444;padding:8px;vertical-align:top"><ul>${lines(ticket.notes)}</ul></td><td style="border:1px solid #444;padding:8px;vertical-align:top">${ticket.nextStep ? `<ul>${lines(ticket.nextStep)}</ul>` : 'N/A'}</td></tr>`).join('')}${renderEodExtras(plan, true)}</tbody></table>`;
}


