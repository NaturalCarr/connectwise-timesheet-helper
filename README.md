# ConnectWise Timesheet Helper

Create tickets, enter time, and build Daily Reports through your signed-in ConnectWise browser. No ConnectWise API access is required.

## Install

1. Download the ZIP from [Releases](https://github.com/NaturalCarr/connectwise-timesheet-helper/releases/latest) and extract it to a permanent folder.
2. Open `brave://extensions`, enable Developer mode, and choose **Load unpacked**. Select the folder containing `manifest.json`.
3. Open the helper's Settings and enter your Ticket Owner and ConnectWise defaults.
4. Sign in to ConnectWise and select its tab in the helper.

## Use it

| Feature | What it does |
| --- | --- |
| **Tickets and time** | Find an existing ticket or create one, add time, and set its final status. [Read more](#ticket-instructions) |
| **Timesheets and Daily Reports** | Load a day or several days from JSON and copy a formatted report into your email. [Read more](#timesheet-and-report-instructions) |
| **IIQ Rake** | Check Incident IQ statuses and apply reviewed changes to your assigned CW tickets. [Read more](#rake-instructions) |
| **History and Resume** | Continue stopped runs using saved progress, or remove old runs from the list. [Read more](#history-and-resume) |
| **Run controls** | Stop a run, cancel a background action, or enable limited retries and sounds. [Read more](#run-controls) |
| **Contact and Owner recovery** | Recheck a requested Contact, use a configured fallback, or recover a missing Ticket Owner. [Read more](#contact-and-owner-recovery) |
| **Site Acronyms** | Map a short acronym to an exact CW Company and Site. [Read more](#site-acronym-settings) |
| **Conflicting Extensions** | Choose which extensions to pause during a run and restore afterward. [Read more](#conflicting-extensions) |

## Instructions and FAQ

### Ticket instructions

Enter a CW ticket number, title text, or a new issue. Add time entries, choose the status, and select **Find or Create Ticket**. A CW number takes priority; title text is the fallback.

The helper searches before creating, verifies Company and Site, enters one time record at a time, and checks saved rows. Ambiguous matches and uncertain saves stop for review. Existing tickets can be transferred to the configured Company/Site while keeping their IDs and time records.

Work JSON can supply a requestor email, an actual due date, and the full Board → Type → Subtype → Item path. Dependent choices and saved values are checked before time entry. See the [Daily JSON reference](docs/DAILY_JSON.md).

### Timesheet and report instructions

Open **Multi-Ticket (Timesheets and Reports)**, load JSON, validate it, and review the preview before running. Example files are available inside the helper. JSON works with any agent that can produce it.

Preview and copy the Daily Report before submitting, or build it from verified saved work afterward. Reports can include inventory, document-camera findings, purchases, and arrival/departure times. Lunch and Payroll Wrap stay out of the report. Set `omitFromEod: true` on an item to exclude it while keeping its ticket and time.

Report-only rows can show work separately without creating another ticket or time entry. A stopped run can leave the verified report incomplete; review it before sending.

### Rake instructions

Select signed-in IIQ and CW tabs. Use a CW Service Board with its top filters set to **View All**, enter your Resources pattern, such as `*your-login*`, and scan. Review the proposed changes before applying them.

Rake reads IIQ and updates CW only. It ignores Pending Closure, Completed, and Closed tickets and never creates tickets or time records.

The gear at the bottom-right of the Rake card opens its settings. Set the IIQ URL, Resources filter, scope, and newest-ticket count there or under **Settings → IIQ Rake settings**. Close with **×** to return. Changed scan settings require a new preview; replacing browser tabs preserves the current preview.

After a stop, use **Continue selected changes to CW**. Clipboard buttons remain available for copying diagnostics during a scan or apply.

### History and Resume

After a partial save, Resume the same run instead of importing the full JSON again. If a CW tab was closed, select its replacement in the runner's **ConnectWise tab** picker, then Resume. Confirmed work stays in the saved run.

**Background action** shows the action, start time, caller status, and last confirmed step. **Check pending action / recover** waits for active work to finish, checks the stopped draft, and searches for an existing ticket without creating or saving anything. Copied diagnostics retain the original failure and recovery checks.

Resume can leave an unfinished Time Entry only when its complete contents match one planned entry on the known ticket. It chooses **Don't Save**, then checks saved rows again. Different edits and unknown prompts stop for review.

A blank New Ticket can be dismissed only when its defaults match the stopped plan and it has no work text, changed fields, scheduled resources, or nonzero finance estimates. Recovery uses the exact Ticket prompt's **Don't Save**, then repeats the duplicate search. It never uses that prompt's Save button.

Use **Delete validated run** for an unused validation. Use **Delete from history** for an older stopped or completed run; its evidence stays available to reports and duplicate checks. **Undo last deletion** restores it. Neither action deletes CW tickets or time records.

### Run controls

**Stop run** finishes the current time entry/save and verification before stopping. **Cancel action** stops at the next safe checkpoint; a Save already underway finishes verification first. Neither control clears an uncertain write.

**Auto-retry** is optional, with 1–5 additional attempts for transient reads/loading. Ambiguous matches and uncertain writes still stop. Resume retains saved progress.

Mute completion/failure sounds with the checkbox or preview them with the test buttons. Completion uses a synthesized riff inspired by “It's Not Unusual”; failure uses a Destiny-inspired chime. Carlton dances slowly before starting, freezes without his smile when stopped, and dances while working or after success.

### Contact and Owner recovery

Staff lookup uses the supplied requestor email within the exact ticket Company. Display names may differ; the helper doesn't choose a similar name or create a Contact automatically. It waits for a visible **Select a Contact** window with editable fields; hidden stale controls don't count.

If the ticket now shows the expected email, use **Recheck requested Contact and resume**. **Keep current Contact and resume** is a separate exception for that ticket. The helper closes only its identified Contact search, verifies the retained Contact, and records the original requestor and your choice.

Under **Settings → Site fallback contacts**, configure an optional exact Company/Site/Contact email. Imported settings can be reviewed before saving. Only a fresh completed zero-result requestor search can use the fallback; duplicate and unavailable results still stop.

When the requestor isn't in the directory, retain the selected/default Contact while setting the ticket Email to the supplied requestor address. A site fallback Contact also keeps the original requestor's ticket Email. Both fields must retain their expected values after one Save and reload. Notification recipients stay unchecked.

For a missing Ticket Owner, **Use my Ticket Owner and resume** uses the owner saved in Settings for that ticket. The helper verifies the saved owner before continuing. Recovery choices and failures stay in diagnostics.

### Site Acronym settings

In **Settings → Site Acronyms**, add an acronym, its exact CW Company, and its exact CW Site. Edit or remove rows, then **Save configuration**. No client sites are built in. Mappings stay in your browser profile and are included in exported CLI settings.

Validating work JSON can add explicit acronym/Site pairs under the configured Company. Missing names aren't guessed, conflicts stop for review, and examples don't add mappings. Matching is case-insensitive and scoped by Company; unknown acronyms use the default Site. CW populates the address after selection.

Revalidate new work after changing mappings. Saved plans keep their original Sites. JSON retains the `school` key and settings retain `schoolMappings`, so existing files and mappings keep working.

### Conflicting Extensions

In **Settings → Conflicting Extensions**, or the matching toolbar popup panel, select **Load installed extensions**, grant access, and choose extensions from the icon grid. Enable the pause checkbox; nothing is selected automatically.

The helper restores only extensions it paused. A recovery journal handles closed run tabs and browser restarts. If the browser requires confirmation, use **Restore paused extensions** or the browser's Extensions page. This feature applies to ticket/time runs.

### Updating the helper

Replace files in the same extension folder, click **Reload** on the Extensions page, and reopen the helper. Keeping the folder preserves its identity and local settings. Let active saves finish verification before updating.

### CLI and private data

The CLI plans and validates JSON; browser execution happens through the extension. Run `node src/agent-cli.mjs capabilities` for its current contract. Keep real settings, credentials, browser profiles, and captured pages out of Git.

## Guides

- [Agent guide for preparing JSON](docs/AGENTS.md)
- [Daily JSON reference](docs/DAILY_JSON.md)
- [Agent protocol and CLI commands](docs/AGENT_PROTOCOL.md)
- [Development notes and version history](CHANGELOG.md)
- [Git commit history](https://github.com/NaturalCarr/connectwise-timesheet-helper/commits/)

## Contributors

- **Natural Carr** — project owner, workflow design, and live testing.
- **OpenAI Codex** — AI assistance with development, debugging, automated tests, and documentation.
