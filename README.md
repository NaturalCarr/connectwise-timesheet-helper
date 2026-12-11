# ConnectWise Timesheet Helper

A browser extension for ConnectWise tickets, timesheets, and Daily Reports. Uses your signed-in browser; no ConnectWise API access is required.

## Features

- **Tickets and time:** find tickets by CW number or title text, create missing tickets, transfer existing tickets to the configured Company/Site, add multiple time entries, and set the final status.
- **Daily and Multi-Day runs:** validate agent-generated JSON, review the tickets, and process any date range.
- **Daily Reports:** preview before the run finishes and copy a bordered table into Outlook. Include inventory, document-camera findings, purchase recommendations with reasons, and arrival/departure times. Lunch and Payroll Wrap stay out of the report.
- **History and Resume:** continue stopped runs without repeating confirmed work.
- **History cleanup:** remove old runs from the list and undo the removal. Saved-work evidence stays available for reports and duplicate checks.
- **Cancel action:** request cancellation from the Background action section. Reads stop at the next checkpoint; a Save already underway finishes verification first.
- **Ticket Owner recovery:** if assignment fails, use the runner’s **Use my Ticket Owner and resume** button to assign your configured owner to that ticket. The helper verifies the saved owner before continuing.
- **IIQ Rake:** read Incident IQ statuses and apply selected changes to your assigned CW tickets. Pending Closure, Completed, and Closed are ignored. Replace browser tabs and continue without a full rescan.
- **Personal settings:** keep your Ticket Owner and ticket defaults locally. Shared examples use fictional settings.
- **Ticket details:** JSON can supply an IIQ requestor email, an applicable due date and the full Board → Type → Subtype → Item path. Contact matches and dependent selections are checked before saving.
- **Site fallback contacts:** optionally configure a Contact email for an exact Company/Site in Settings. A completed search with no requestor match can use that fallback; ambiguous or unavailable searches still stop. Keep the original requestor in the work JSON. You can import a site-contact settings file, review it, then save.
- **Missing directory Contacts:** after a completed search confirms no match, keep the selected/default Contact and use the supplied requestor address in the ticket’s Email field. The helper verifies both after saving; email recipients stay unchecked.

The helper checks for duplicates and verifies saved records. Ambiguous matches or unverified saves stop for review.

## Install

1. Download the ZIP from [Releases](https://github.com/NaturalCarr/connectwise-timesheet-helper/releases/latest) and extract it to a permanent folder.
2. Open `brave://extensions`, enable Developer mode, and choose **Load unpacked**. Select the folder containing `manifest.json`.
3. Open the helper's Settings and enter your Ticket Owner and ConnectWise defaults.
4. Sign in to ConnectWise and select the intended tab in the helper.

For updates, replace the files in the same folder, click **Reload** on the Extensions page, and reopen the helper. Keeping the folder preserves its identity and local settings.

## Use it

**One ticket:** enter a CW number, title text, or new issue. Add time entries, choose the status, and select **Find or Create Ticket**.

**A day or several days:** open **Multi-Ticket (Timesheets and Reports)**, load JSON, validate it, and review the preview before running. Download examples inside the helper. You can preview and copy the Daily Report before submitting work.

**IIQ Rake:** select signed-in IIQ and CW tabs. Use a CW Service Board with top filters set to **View All**, enter your Resources pattern (for example, `*your-login*`), and scan. Review before applying. IIQ is read-only; rake doesn't create tickets or time.

The gear at the bottom-right of the Rake card opens its settings. Set the IIQ URL, Resources filter, default scope and newest-ticket count here or in **Settings → IIQ Rake settings**. The toolbar popup shows a covering settings view; full-screen opens a centered dialog. Close with **×** to return. Changing a scan setting requires a new preview; replacing browser tabs keeps the existing preview.

After a stop, use **Resume** or **Continue selected changes to CW**. If a CW tab was closed, choose its replacement in the run page's **ConnectWise tab** picker, then Resume. Don't rerun the original full JSON after a partial save. Clipboard icons copy diagnostics, including the active step.

If a staff Contact can't be matched, the stopped run offers **Keep current Contact and resume**. This is an explicit exception for that ticket only. The helper closes its matching contact lookup, verifies that the current Contact stayed unchanged, and removes that ticket's requestor override before resuming. The original requestor and your choice stay in the run record and copied final result. You can instead correct the CW contact and Resume normally. It never picks a similar name or creates a contact automatically.

Recovery recognizes the **Select a Contact** window even after its search filters have changed. Closing that search doesn't choose a contact. Recovery attempts and failures are included in copied diagnostics, with the specific page-check error.

Contact lookup waits for the visible **Select a Contact** window and its editable search fields. Hidden fields left behind by earlier windows don't count. If the window isn't ready, diagnostics include window and field counts; the helper doesn't treat that as a missing staff contact.

**Background action** shows what's pending, when it started, whether its caller tab is still open, and the last confirmed step. Use **Check pending action / recover** with the intended CW tab selected. Recovery waits for pending work to finish, checks the stopped draft, and looks for an existing ticket. It doesn't create or save anything. Then Resume the same run. A long-running action stays protected; a timeout never clears an uncertain write. Copy diagnostics includes the original failure and recovery checks.

Ticket/time run pages include **Stop run** and optional **Auto-retry** with a limit of 1–5 additional attempts. Stop finishes the current time entry/save and verification before starting anything else. Resume retains saved progress. Ambiguous matches and uncertain saves still stop. Success plays a short synthesized riff inspired by “It's Not Unusual”; failure uses a Destiny-inspired chime. Use the sound checkbox to mute them or the test buttons to preview them. Carlton dances slowly before starting, freezes without his smile when stopped, and dances at normal speed while working or after success.

In **Settings → Conflicting Extensions** (also available as a toolbar popup panel), click **Load installed extensions**, grant access, then select which extensions to pause from the icon grid and enable the pause checkbox. Nothing is selected automatically. The helper restores only extensions it paused when the run ends. A recovery journal handles a closed run tab or browser restart. If the browser requires confirmation to restore an extension, use **Restore paused extensions** (or the browser's Extensions page). These controls apply to ticket/time runs; IIQ Rake keeps its existing review-and-apply workflow.

Resume can leave an unfinished Time Entry and handle its save-changes prompt when the entire draft matches the saved run. It checks saved time again before continuing. Different edits or unknown prompts stop for review.

After failed ticket creation, Resume can also dismiss the Ticket save-changes prompt for a blank New Ticket matching the stopped run's defaults. It chooses **Don't Save**, then searches for duplicates again. A Summary, description, edited notes, changed defaults or an unrelated dialog stops recovery. It never uses that prompt's Save button.

If revised JSON replaces an unused validation, choose **Delete validated run** on its review page or History card. **Undo last deletion** in History restores it, including after a reload. Runs that have started or contain evidence are protected. Deleting a validation doesn't change ConnectWise.

Set `omitFromEod: true` on a Daily or Multi-Day ticket item to keep its time and ticket details while leaving it out of the Daily Report.

New Ticket options can settle after a hover before the helper clicks. Recovery recognizes a zero Hours field in an otherwise blank draft; nonzero hours still stop for review.

Blank-draft recovery also checks the expanded scheduling and finance defaults. Only known fields still matching their page-provided defaults are accepted, and finance estimates must remain zero. Edited fields, scheduled resources and work notes stop recovery. Diagnostics list all blocked fields together.

## School acronyms

In **Settings → School acronyms**, add an acronym, its exact CW Company, and its exact CW Site. Add, edit, or remove rows, then **Save configuration**. No client schools are built in. Mappings stay in your browser profile and are included when you download CLI settings JSON.

Validating ticket, Daily or Multi-Day JSON automatically adds explicit school/site pairs to Settings under your configured Company. Missing Site names are never guessed; conflicting mappings stop for review. Example files do not add schools.

Matching is case-insensitive and scoped by Company. An unknown acronym keeps your configured default Site. Revalidate new work after changing mappings; saved run plans keep their original Sites. ConnectWise fills in the address after Site selection.

## Guides

- [Agent guide for preparing JSON](docs/AGENTS.md)
- [Daily JSON reference](docs/DAILY_JSON.md)
- [Agent protocol and CLI commands](docs/AGENT_PROTOCOL.md)
- [Development notes and version history](CHANGELOG.md)
- [Git commit history](https://github.com/NaturalCarr/connectwise-timesheet-helper/commits/)

JSON is model independent. The CLI plans and validates; run `node src/agent-cli.mjs capabilities` for its current contract. Browser execution happens through the extension. Keep real settings, credentials, browser profiles, and captured pages out of Git.

## Contributors

- **Natural Carr** — project owner, workflow design, and live testing.
- **OpenAI Codex** — AI assistance with development, debugging, automated tests, and documentation.
