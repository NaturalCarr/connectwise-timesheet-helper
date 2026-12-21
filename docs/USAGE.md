# User guide

[Documentation home](README.md) · [FAQ](FAQ.md) · [Project overview](../README.md)

- [Ticket instructions](#ticket-instructions)
- [Timesheet and report instructions](#timesheet-and-report-instructions)
- [Rake instructions](#rake-instructions)
- [History and Resume](#history-and-resume)
- [Run controls](#run-controls)
- [Contact and Owner recovery](#contact-and-owner-recovery)
- [Site Acronym settings](#site-acronym-settings)
- [Conflicting Extensions](#conflicting-extensions)
- [Updating the helper](#updating-the-helper)
- [CLI and private data](#cli-and-private-data)

## Ticket instructions

Enter a CW ticket number, title text, or a new issue. Add time entries, choose the status, and select **Find or Create Ticket**. A CW number takes priority; title text is the fallback.

The helper searches before creating, verifies Company and Site, enters one time record at a time, and checks saved rows. Ambiguous matches and uncertain saves stop for review. Existing tickets can be transferred to the configured Company/Site while keeping their IDs and time records.

Work JSON can supply a requestor email, an actual due date, and the full Board → Type → Subtype → Item path. Dependent choices and saved values are checked before time entry. See the [Daily JSON reference](DAILY_JSON.md).

## Timesheet and report instructions

For a partially saved week, exclude verified time from the new file. If a ticket still needs completion, use a [status-only Multi-Day item](DAILY_JSON.md#complete-an-existing-ticket-without-entering-time). Review the ticket number and site before starting.

If a stopped draft reports a billing mismatch, check that the open form belongs to that entry. Correct the Billable field to the requested choice and resume without manually saving. The helper leaves changed drafts open for review.

For separate ConnectWise tickets, give each task its own item in the daily JSON. The ticket title also appears in the Daily Report. Use `endOfDayNotes` for report wording such as bracketed equipment moves. Put purchase links and quantities in `endOfDay.purchases` to list them at the bottom of the report.

Open **Multi-Ticket (Timesheets and Reports)**, load JSON, validate it, and review the preview before running. Example files are available inside the helper. JSON works with any agent that can produce it.

Preview and copy the Daily Report before submitting, or build it from verified saved work afterward. Reports can include inventory, document-camera findings, purchases, and arrival/departure times. Lunch and Payroll Wrap stay out of the report. Set `omitFromEod: true` on an item to exclude it while keeping its ticket and time.

The first row centers the report title across all four columns. If the subject omits the date, the helper adds it on the same line. Copy with formatting to keep the merged row in your email.

Report-only rows can show work separately without creating another ticket or time entry. A stopped run can leave the verified report incomplete; review it before sending.

## Rake instructions

Select **Include IIQ replies as an Internal ticket note** before scanning to collect responses from everyone in the displayed IIQ timeline. Open **Preview IIQ ticket history** on each ticket to review the exact text. The latest new reply appears first with its author and timestamp. Earlier new replies follow under **IIQ Ticket History** in reverse chronological order. Status events and attachments are excluded.

Clear **Add Internal note** for a status-only change. Choose the current CW status to add only the note. Apply saves one note per selected ticket, checks it after reload and then applies any status change. This adds no time and selects no email recipients. The local preview contains conversation text. Copied diagnostics omit that text.

If Rake cannot confirm an earlier note Save, inspect the Internal tab before continuing. It will check the saved note again without sending another Save. If the timeline is incomplete or the note controls are unavailable, review the ticket and rescan.

Select signed-in IIQ and CW tabs. Use a CW Service Board with its top filters set to **View All**, enter your Resources pattern, such as `*your-login*`, and scan. Review the proposed changes before applying them.

Rake reads IIQ and updates CW only. It ignores Pending Closure, Completed, and Closed tickets and never creates tickets or time records.

The gear at the bottom-right of the Rake card opens its settings. Set the IIQ URL, Resources filter, scope, and newest-ticket count there or under **Settings → IIQ Rake settings**. Close with **×** to return. Changed scan settings require a new preview; replacing browser tabs preserves the current preview.

After a stop, use **Continue selected changes to CW**. Clipboard buttons remain available for copying diagnostics during a scan or apply.

## History and Resume

After a partial save, Resume the same run instead of importing the full JSON again. If a CW tab was closed, select its replacement in the runner's **ConnectWise tab** picker, then Resume. Confirmed work stays in the saved run.

**Background action** shows the action, start time, caller status, and last confirmed step. **Check pending action / recover** waits for active work to finish, checks the stopped draft, and searches for an existing ticket without creating or saving anything. Copied diagnostics retain the original failure and recovery checks.

Resume can leave an unfinished Time Entry only when its complete contents match one planned entry on the known ticket. It chooses **Don't Save**, then checks saved rows again. Different edits and unknown prompts stop for review.

A blank New Ticket can be dismissed only when its defaults match the stopped plan and it has no work text, changed fields, scheduled resources, or nonzero finance estimates. Recovery uses the exact Ticket prompt's **Don't Save**, then repeats the duplicate search. It never uses that prompt's Save button.

Use **Delete validated run** for an unused validation. Use **Delete from history** for an older stopped or completed run; its evidence stays available to reports and duplicate checks. **Undo last deletion** restores it. Neither action deletes CW tickets or time records.

## Run controls

The pre-run review becomes the live ticket list when you start. The target under each title is the requested ConnectWise status. The right side shows the current step or the verified ticket number and status. You can keep a ticket expanded while the run advances.

| Card | Meaning |
| --- | --- |
| White · Ready | Review the plan before starting. |
| Gray · Queued | Waiting for its turn. |
| Yellow · Working | The helper is processing this ticket. |
| Green · Passed | The helper verified the ticket and its planned time entries. |
| Orange · Deferred | Auto-retry will revisit a temporary initial search failure after the other tickets. |
| Red · Stopped | The run halted on this ticket. Check the step and logs before resuming. |

**Stop run** finishes the current time entry/save and verification before stopping. **Cancel action** stops at the next safe checkpoint; a Save already underway finishes verification first. Neither control clears an uncertain write.

**Auto-retry** is optional, with 1–5 additional attempts for transient reads/loading. Ambiguous matches and uncertain writes still stop. Resume retains saved progress.

Mute completion/failure sounds with the checkbox or preview them with the test buttons. Completion uses a synthesized riff inspired by “It's Not Unusual”; failure uses a Destiny-inspired chime. Carlton dances slowly before starting, freezes without his smile when stopped, and dances while working or after success.

## Contact and Owner recovery

Staff lookup uses the supplied requestor email within the exact ticket Company. Display names may differ; the helper doesn't choose a similar name or create a Contact automatically. It waits for a visible **Select a Contact** window with editable fields; hidden stale controls don't count.

If the ticket now shows the expected email, use **Recheck requested Contact and resume**. **Keep current Contact and resume** is a separate exception for that ticket. The helper closes only its identified Contact search, verifies the retained Contact, and records the original requestor and your choice.

Under **Settings → Site fallback contacts**, configure an optional exact Company/Site/Contact email. Imported settings can be reviewed before saving. Only a fresh completed zero-result requestor search can use the fallback; duplicate and unavailable results still stop.

When the requestor isn't in the directory, retain the selected/default Contact while setting the ticket Email to the supplied requestor address. A site fallback Contact also keeps the original requestor's ticket Email. Both fields must retain their expected values after one Save and reload. Notification recipients stay unchecked.

For a missing Ticket Owner, **Use my Ticket Owner and resume** uses the owner saved in Settings for that ticket. The helper verifies the saved owner before continuing. Recovery choices and failures stay in diagnostics.

## Site Acronym settings

In **Settings → Site Acronyms**, add an acronym, its exact CW Company, and its exact CW Site. Edit or remove rows, then **Save configuration**. No client sites are built in. Mappings stay in your browser profile and are included in exported CLI settings.

Validating work JSON can add explicit acronym/Site pairs under the configured Company. Missing names aren't guessed, conflicts stop for review, and examples don't add mappings. Matching is case-insensitive and scoped by Company; unknown acronyms use the default Site. CW populates the address after selection.

Revalidate new work after changing mappings. Saved plans keep their original Sites. JSON retains the `school` key and settings retain `schoolMappings`, so existing files and mappings keep working.

## Conflicting Extensions

In **Settings → Conflicting Extensions**, or the matching toolbar popup panel, select **Load installed extensions**, grant access, and choose extensions from the icon grid. Enable the pause checkbox; nothing is selected automatically.

The helper restores only extensions it paused. A recovery journal handles closed run tabs and browser restarts. If the browser requires confirmation, use **Restore paused extensions** or the browser's Extensions page. This feature applies to ticket/time runs.

## Updating the helper

Replace files in the same extension folder, click **Reload** on the Extensions page, and reopen the helper. Keeping the folder preserves its identity and local settings. Let active saves finish verification before updating.

## CLI and private data

The CLI plans and validates JSON; browser execution happens through the extension. Run `node src/agent-cli.mjs capabilities` for its current contract. Keep real settings, credentials, browser profiles, and captured pages out of Git.
