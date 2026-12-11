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
| **Tickets and time** | Find an existing ticket or create one, add time, and set its final status. [Read more](docs/USAGE.md#ticket-instructions) |
| **Timesheets and Daily Reports** | Load a day or several days from JSON and copy a formatted report into your email. [Read more](docs/USAGE.md#timesheet-and-report-instructions) |
| **IIQ Rake** | Check Incident IQ statuses and apply reviewed changes to your assigned CW tickets. [Read more](docs/USAGE.md#rake-instructions) |
| **History and Resume** | Continue stopped runs using saved progress, or remove old runs from the list. [Read more](docs/USAGE.md#history-and-resume) |
| **Run controls** | Stop a run, cancel a background action, or enable limited retries and sounds. [Read more](docs/USAGE.md#run-controls) |
| **Contact and Owner recovery** | Recheck a requested Contact, use a configured fallback, or recover a missing Ticket Owner. [Read more](docs/USAGE.md#contact-and-owner-recovery) |
| **Site Acronyms** | Map a short acronym to an exact CW Company and Site. [Read more](docs/USAGE.md#site-acronym-settings) |
| **Conflicting Extensions** | Choose which extensions to pause during a run and restore afterward. [Read more](docs/USAGE.md#conflicting-extensions) |

## Documentation

- [User guide](docs/USAGE.md)
- [Frequently asked questions](docs/FAQ.md)
- [Documentation home and search](docs/README.md)
- [Agent guide for preparing JSON](docs/AGENTS.md)
- [Daily JSON reference](docs/DAILY_JSON.md)
- [Agent protocol and CLI commands](docs/AGENT_PROTOCOL.md)
- [Development notes and version history](CHANGELOG.md)
- [Git commit history](https://github.com/NaturalCarr/connectwise-timesheet-helper/commits/)

## Contributors

- **Natural Carr** — project owner, workflow design, and live testing.
- **OpenAI Codex** — AI assistance with development, debugging, automated tests, and documentation.
