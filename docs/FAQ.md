# Frequently asked questions

[Documentation home](README.md) · [User guide](USAGE.md) · [Project overview](../README.md)

## Which browsers work with the helper?

Chrome and Brave are both verified. In Chrome, use `chrome://extensions`; in Brave, use `brave://extensions`. Enable Developer mode and load the extracted folder.

Firefox isn't supported by the current build because the helper uses Chromium's debugger API. See [Mozilla's compatibility notes](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Chrome_incompatibilities).

## Do I need ConnectWise API access?

No. The extension uses the visible ConnectWise page in your signed-in browser. The CLI prepares and validates JSON; it doesn't submit records.

## Can ConnectWise run on another Windows desktop?

Version 0.15.14 targets the selected work tab without activating it or bringing its window forward. Keep ConnectWise in a separate browser window on your other desktop, signed in and loaded; page-scoped focus emulation supports menus and typing while you browse elsewhere. The helper releases emulated focus and its debugger session after each action, including failures and Stop.

Background hover, click and typing are covered by an isolated Chromium test. A full ConnectWise run across Windows virtual desktops still needs live confirmation; suspended/discarded tabs, browser shutdown, locked sessions and OS dialogs are not covered by that test. Resume the saved run after updating rather than importing the full JSON again.

## Can I use another AI agent to prepare my timesheet?

Yes. The JSON contract is model independent. Give the agent the [work JSON guide](AGENTS.md) and your actual work facts.

## Should I import the full JSON again after a run stops?

Resume the saved run instead. It retains confirmed work and checks saved records before continuing. Importing the full JSON again loses that run's checkpoints.

## What happens when a ticket-quality Save is uncertain?

Version 0.15.15 reloads and checks the saved ticket fields without repeating Save. If Contact, Email or another requested field does not match, the run stops and keeps the uncertainty evidence. An unsaved-changes warning cancels the reload to preserve the form. Resume the saved run after updating; do not reimport the full JSON.

Version 0.15.16 checks Ticket Owner before fresh quality edits. If ConnectWise explicitly rejected an earlier Save because Owner is required, the runner offers **Use my Ticket Owner and resume** for that ticket. It rechecks the rejection, saves the approved Owner correction once and verifies it; Resume then checks the quality fields. A timeout or an unsaved-changes warning alone does not authorize another Save.

## What if I closed the ConnectWise tab?

Open a replacement, select it in the runner's **ConnectWise tab** picker, and Resume the same run. See [History and Resume](USAGE.md#history-and-resume).

## Why doesn't Stop or Cancel halt a Save immediately?

A Save may already have reached ConnectWise. The helper finishes verification and retains the evidence before stopping, so an uncertain write isn't repeated.

## What if a background action appears stuck?

Use **Check action details** and **Check pending action / recover**. The action's age alone doesn't prove it stopped. Copy diagnostics if it can't reconcile the result; don't start another write to replace an uncertain one.

## The ticket shows the requested Contact. Why does the runner still show a failure?

The warning describes the last failed attempt. **Recheck requested Contact and resume** reads the current fields again without approving a Contact exception.

## What if the requestor isn't in the Contact directory?

After a fresh completed zero-result search, the helper can retain a valid selected/default Contact and set the ticket Email to the supplied requestor address. An optional site fallback Contact can also be selected. The original requestor stays in the work JSON, and notification recipients stay unchecked.

## Does selecting a Contact or setting Email send a notification?

No. Contact, Resources, and Cc recipients remain unchecked unless you explicitly request an email.

## Can I remove old runs without deleting their tickets?

Yes. **Delete from history** hides the run while retaining saved-work evidence; **Undo last deletion** restores it. **Delete validated run** removes an unused validation with an Undo copy. Neither action deletes CW tickets or time.

## Why are lunch and Payroll Wrap missing from the Daily Report?

They stay on the timesheet but are excluded from the report. Use `omitFromEod: true` to exclude another item without removing its ticket or time.

## Can Site Acronyms be used for clients other than schools?

Yes. Each acronym maps to an exact CW Company and Site. The legacy JSON key is still `school` and the settings key is `schoolMappings`, preserving existing files and saved mappings.

## Does IIQ Rake change Incident IQ or create tickets?

No. Rake reads IIQ and applies reviewed status changes and optional Internal notes to eligible CW tickets. It doesn't create tickets or time records, and it ignores Pending Closure, Completed, and Closed tickets.

## Will updating the extension erase my settings?

Keep the same extension folder, replace its files, and reload it. Settings stay in that browser profile. Let active saves finish verification before updating.

## How do I copy IIQ replies to ConnectWise?

Enable **Include IIQ replies as an Internal ticket note** before scanning. Review the latest reply and earlier messages under **Preview IIQ ticket history**. The helper checks for replies already imported and verifies the saved note before applying a status change. Select the current CW status to save only the note.
