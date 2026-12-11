# Agent instructions

Read README.md and docs/AGENT_PROTOCOL.md before edits or browser operation. See docs/AGENTS.md for preparing work JSON.

- Auto-retry stays opt-in, capped at five additional attempts and limited to transient reads/loading. Never repeat uncertain writes. Pause only selected enabled extensions; journal before disabling and retain failed restoration for recovery.
- Manual Stop finishes an active time entry/save and verification, retains resumable evidence and cancels retries. Never abort an uncertain write to appear stopped sooner.
- Preserve the user's work facts. Never invent tasks, time, results or school mappings.
- Keep JSON model independent. Check node src/agent-cli.mjs capabilities for the CLI contract; do not confuse CLI capability flags with verified extension behavior.
- Use the visible signed-in browser. No ConnectWise API or Claude integration.
- Find existing tickets before creation. Ambiguous matches stop. Check exact time duplicates before each save. Clear email recipients unless explicitly requested.
- Report saved records only after ID, saved row or status readback verifies them. Keep source tests separate from live saves.
- Resume may discard a Time Entry draft only after its complete contents match exactly one planned entry on the known stopped ticket. Use Don't Save on the specific Time Entry prompt, then recheck saved rows. Never use that prompt's Save button or discard unknown ticket drafts.
- Failed creation may recover only a blank New Ticket with matching stopped-plan defaults and no work text/unknown fields. Use only the exact Ticket prompt's Don't Save, verify closure, then repeat duplicate lookup. Preserve populated or ambiguous drafts.
- Delete only unused ready validations with no execution progress or evidence. Keep an Undo copy and recheck fresh storage under the browser-run lock. Never remove saved or uncertain work to make a rerun appear clean.
- Staff requestor matching uses the supplied IIQ email within the exact ticket Company, never a fuzzy name match. Due dates must be supplied actual deadlines. Classification follows Board -> Type -> Subtype -> Item with parent checks; missing options stop. Verify requested fields after one Save and reload before entering time. Do not add quality-field writes to IIQ Rake.
- A missing-contact recovery may retain the current Contact only after an explicit per-ticket user choice. Verify identity and unchanged Contact, preserve the original requestor/approval in the saved run, then remove only that requestor override. Never bypass uncertain saves or apply an automatic/fuzzy fallback.
- IIQ Rake is one-way (IIQ to CW). Search the current CW backlog by the user-configured Resources pattern. Ignore Pending Closure, Completed and Closed at collection, preview and apply. Preserve the preview and manual choices when replacing valid browser tabs; recheck assignment, identity and statuses before each Save. Keep diagnostics copy buttons usable during active runs. Never create tickets or time in a rake run.
- School acronym mappings are user-managed in Settings and scoped by Company; no school list is built in. Select the configured exact Site and let CW populate its address. Never infer mappings or change notifications.
- Keep real settings, credentials, user directories, captured pages and browser profiles out of Git. Do not delete .local.
- Release ZIPs contain the sanitized extension files with fictional defaults. Update manifest, helper build, install instructions and current docs together. Run relevant tests before committing or publishing.

- Keep README.md focused on features, installation and usage. Put version-by-version implementation notes in CHANGELOG.md or GitHub Releases; Git commits retain source history. Preserve the contributor credits.

- Validated non-example JSON can add explicit school/site pairs under the configured Company. Never infer missing names or overwrite conflicts. Persist mappings only after the whole import validates.

- Ticket/time workflows may transfer a mismatched existing ticket to its configured Company/Contact/Agreement/Site. Preserve the ticket ID and all time records, clear recipients, and verify after a single Save and reload before adding time. Stop on unknown prompts or unverified results. Rake must not transfer Companies.

- Optional site Contact fallback is an explicit user setting keyed by exact Company and Site. Use its configured email only after a fresh completed zero-result requestor search, require one active exact match, and retain the original requestor and fallback evidence. Never use it for ambiguous results, loading failures, uncertain saves or IIQ Rake.

- After a fresh completed zero-result Contact search, the supplied requestor email may be written to the ticket Email field while retaining its valid selected/default Contact. Journal the exception, keep recipients cleared, and verify unchanged Contact plus the supplied Email after one Save and reload. Ambiguous or unavailable searches do not authorize this fallback.

The public repository default branch is main. Publish main-repository changes from the sanitized checkout to origin/main; the Wiki has its own default branch and repository.
