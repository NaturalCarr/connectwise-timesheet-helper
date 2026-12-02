// One daily ticket may include one time entry; every save is checked before continuing.
export async function executeTicket(plan, driver, checkpoint = null) {
  if (plan?.timeEntries) {
    const { timeEntries, ...base } = plan;
    let ticketId = checkpoint?.ticketId || plan.existingTicketId;
    const entries = [];
    let last;
    for (let index = 0; index < timeEntries.length; index++) {
      last = await executeTicket({ ...base, existingTicketId: ticketId,
        timeEntry: timeEntries[index], completeAfterTime: index === timeEntries.length - 1 && plan.completeAfterTime }, driver);
      if (last.ticketId) ticketId = last.ticketId;
      if (last.entry) entries.push(last.entry);
      if (!last.ok) return { ...last, entries, entryIndex: index };
    }
    return { ...last, entries };
  }
  if (!plan?.ticket || plan.exampleOnly) throw new Error('A validated, non-example ticket plan is required.');
  if (plan.completeAfterTime && (!plan.timeEntry || !plan.completedStatus)) {
    throw new Error('Completion requires a time entry and completed ticket status.');
  }
  const required = ['findTickets', 'createTicket', 'openTicket', 'ensureTicketOwner',
    'setTicketStatus', 'verifyTicketStatus'];
  if (plan.timeEntry) required.push('findTimeEntries', 'openNewTimeEntry', 'fillTimeEntry',
    'verifyTimeDraft', 'saveTimeEntry', 'verifyTimeEntry');
  for (const method of required) {
    if (typeof driver?.[method] !== 'function') throw new Error(`Browser driver lacks ${method}.`);
  }
  const result = { ok: false, recordId: plan.recordId || null, summary: plan.ticket.summary,
    ticketId: null, status: 'pending' };
  try {
    let ticketId = checkpoint?.ticketId || plan.existingTicketId;
    let created = false;
    let openedByNumber = false;
    if (ticketId && !checkpoint) {
      try {
        openedByNumber = await driver.openTicket(ticketId, plan.ticket, { numberOnly: true }) === true;
        if (!openedByNumber) throw new Error(`Ticket #${ticketId} was not found by number.`);
      } catch (error) {
        if (!plan.ticket.titleContains || !/not found by number/i.test(error.message)) throw error;
        const matches = await driver.findTickets(plan.ticket);
        if (!Array.isArray(matches) || matches.length > 1) throw new Error('Ticket number was not found, and title lookup was ambiguous or unverified.');
        created = matches.length === 0;
        ticketId = created ? await driver.createTicket(plan.ticket) : matches[0].ticketId;
      }
    }
    if (!ticketId) {
      const matches = await driver.findTickets(plan.ticket);
      if (!Array.isArray(matches)) throw new Error('Ticket search was not verified.');
      if (matches.length > 1) throw new Error('Multiple matching tickets; choose one before continuing.');
      created = matches.length === 0;
      ticketId = created ? await driver.createTicket(plan.ticket) : matches[0].ticketId;
    }
    if (!Number.isSafeInteger(ticketId) || ticketId <= 0) throw new Error('A saved ticket ID was not verified.');
    result.ticketId = ticketId;
    if (!openedByNumber && await driver.openTicket(ticketId, plan.ticket, { numberOnly: Boolean(checkpoint?.ticketId || plan.existingTicketId || plan.ticket.titleContains) }) !== true) {
      throw new Error(`Ticket #${ticketId} identity was not verified.`);
    }
    if(driver.ensureTicketCompany && await driver.ensureTicketCompany(ticketId,plan.ticket)!==true)throw new Error('Ticket Company was not verified.');
    if (plan.ticket.schoolSite && await driver.ensureTicketSite(ticketId, plan.ticket.site, plan.ticket.company) !== true) throw new Error('School Site was not verified.');
    if (plan.ticket.requestor || plan.ticket.dueDate || plan.ticket.classification) {
      if (!driver.ensureTicketQuality || await driver.ensureTicketQuality(ticketId, plan.ticket) !== true) throw new Error('Ticket requestor, due date or classification was not verified.');
    }
    // Re-read saved time before resuming final status; a checkpoint is not proof.
    if (checkpoint?.entry && ['saved_verified', 'existing_verified'].includes(checkpoint.entry.status) && plan.timeEntry) {
      const matches = await driver.findTimeEntries(ticketId, plan.timeEntry);
      if (!Array.isArray(matches) || matches.length !== 1) throw new Error('Resume could not verify exactly one saved time entry. Stop for reconciliation.');
      const saved = await driver.verifyTimeEntry(ticketId, plan.timeEntry);
      if (!saved?.verified) throw new Error('Resume saved time entry was not verified.');
      result.entry = { ...checkpoint.entry, status: 'existing_verified', timeId: saved.timeId || null };
      if (plan.completeAfterTime) {
        await driver.setTicketStatus(ticketId, plan.completedStatus);
        if (await driver.verifyTicketStatus(ticketId, plan.completedStatus) !== true) throw new Error('Resumed final status was not verified.');
      }
      return { ...result, ok: true, status: plan.completeAfterTime
        ? (plan.completedStatus === 'Completed' ? 'completed_verified' : 'status_changed_verified') : 'working_with_time_verified',
        ticketStatus: plan.completeAfterTime ? plan.completedStatus : plan.ticket.status };
    }
    if (await driver.ensureTicketOwner(ticketId, plan.ticket.owner) !== true) {
      throw new Error(`Ticket #${ticketId} Owner ${plan.ticket.owner} was not verified.`);
    }
    await driver.setTicketStatus(ticketId, plan.ticket.status);
    if (await driver.verifyTicketStatus(ticketId, plan.ticket.status) !== true) {
      throw new Error(`Ticket #${ticketId} was not verified as ${plan.ticket.status}.`);
    }
    let finalStatus = plan.ticket.status;
    if (plan.timeEntry) {
      const entry = plan.timeEntry;
      result.entry = { recordId: entry.recordId || null, date: entry.date,
        start: entry.start, end: entry.end, status: 'pending' };
      const existing = await driver.findTimeEntries(ticketId, entry);
      if (!Array.isArray(existing)) throw new Error('Existing time entries were not verified.');
      if (existing.length > 1) throw new Error('Multiple matching time entries; stop for reconciliation.');
      if (existing.length === 1) {
        result.entry.status = 'existing_verified';
        result.entry.timeId = existing[0].timeId || null;
      } else {
        if (await driver.openNewTimeEntry(ticketId) !== true) throw new Error('A blank time form was not verified.');
        await driver.fillTimeEntry(ticketId, entry);
        if (await driver.verifyTimeDraft(ticketId, entry) !== true) {
          throw new Error(`Time draft ${entry.recordId || `${entry.date} ${entry.start}`} did not match the work record.`);
        }
        await driver.saveTimeEntry(ticketId, entry);
        const saved = await driver.verifyTimeEntry(ticketId, entry);
        if (!saved || saved.verified !== true) {
          throw new Error(`Saved time entry ${entry.recordId || `${entry.date} ${entry.start}`} was not verified.`);
        }
        result.entry.status = 'saved_verified';
        result.entry.timeId = saved.timeId || null;
      }
      if (plan.completeAfterTime) {
        await driver.setTicketStatus(ticketId, plan.completedStatus);
        if (await driver.verifyTicketStatus(ticketId, plan.completedStatus) !== true) {
          throw new Error(`Ticket #${ticketId} was not verified as ${plan.completedStatus}.`);
        }
        finalStatus = plan.completedStatus;
      }
    }
    return { ...result, ok: true,
      status: plan.completeAfterTime ? (plan.completedStatus === 'Completed' ? 'completed_verified' : 'status_changed_verified')
        : plan.timeEntry ? 'working_with_time_verified'
          : created ? 'created_verified' : 'existing_verified',
      owner: plan.ticket.owner, ticketStatus: finalStatus };
  } catch (error) {
    if (!result.ticketId && Number.isSafeInteger(error.ticketId)) result.ticketId = error.ticketId;
    return { ...result, status: 'stopped', error: error.message };
  }
}


