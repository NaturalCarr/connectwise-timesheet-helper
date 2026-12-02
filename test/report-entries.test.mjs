import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeEodExtras,renderEodExtras} from '../extension/eod-extras.mjs';
import {combinedReports} from '../extension/workflow.mjs';
test('report-only rows render without creating another ticket or time entry',()=>{
 const rows=[{title:'Separate cleanup row',status:'Completed',notes:'Actual cleanup.'}];
 const extras=normalizeEodExtras({reportEntries:rows});assert.match(renderEodExtras(extras,true),/Separate cleanup row/);
 const entry={date:'2026-12-02',start:'08:00',end:'08:15',notes:'Actual work'};
 const plan={mode:'daily',date:'2026-12-02',tickets:[{timeEntries:[entry]}],endOfDay:{reportEntries:rows,tickets:[{notes:'Actual work'}]}};
 const reports=combinedReports([{updatedAt:'2026-12-02T20:00:00Z',plan,result:{results:[{ticketId:123,summary:'DITL',status:'completed_verified',ticketStatus:'Completed',entries:[{...entry,status:'saved_verified'}]}]}}]);
 assert.equal(plan.tickets.length,1);assert.equal(plan.tickets[0].timeEntries.length,1);assert.match(reports[0].html,/Separate cleanup row/);
 assert.throws(()=>normalizeEodExtras({reportEntries:[{title:'No notes'}]}));
 assert.match(renderEodExtras(normalizeEodExtras({reportEntries:[{title:'<script>',status:'Done',notes:'Safe'}]}),true),/&lt;script&gt;/);
});
