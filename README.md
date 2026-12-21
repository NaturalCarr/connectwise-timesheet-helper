# ConnectWise Timesheet Helper

Create tickets, enter time, and build Daily Reports through your signed-in ConnectWise browser. No ConnectWise API access is required.

## Browser compatibility

| Browser | Status |
| --- | --- |
| [<img src="docs/assets/browsers/chrome.svg" width="20" height="20" alt=""> **Chrome**](https://www.google.com/chrome/) | ✅ Verified |
| [<img src="docs/assets/browsers/brave.svg" width="20" height="20" alt=""> **Brave**](https://brave.com/download/) | ✅ Verified |

## Install

1. Download the ZIP from [Releases](https://github.com/NaturalCarr/connectwise-timesheet-helper/releases/latest) and extract it to a permanent folder.
2. Open `chrome://extensions` (Chrome) or `brave://extensions` (Brave), enable Developer mode, and choose **Load unpacked**. Select the folder containing `manifest.json`.
3. Open the helper's Settings and enter your Ticket Owner and ConnectWise defaults.
4. Sign in to ConnectWise and select its tab in the helper.

## Use it

| Feature | What it does |
| --- | --- |
| **Tickets and time** | Find an existing ticket or create one, add time, and set its final status. [Read more](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/Tickets-and-Time) |
| **Timesheets and Daily Reports** | Load a day or several days from JSON and copy a formatted report into your email. [Read more](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/Timesheets-and-Reports) |
| **IIQ Rake** | Review status changes and copy new Incident IQ replies into one Internal note per CW ticket. [Read more](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/IIQ-Rake) |
| **History and Resume** | Continue stopped runs using saved progress, or remove old runs from the list. [Read more](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/History-and-Resume) |
| **Run controls** | Stop a run, cancel a background action, or enable limited retries and sounds. [Read more](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/Run-Controls) |
| **Contact and Owner recovery** | Recheck a requested Contact, use a configured fallback, or recover a missing Ticket Owner. [Read more](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/Contacts-and-Owners) |
| **Site Acronyms** | Map a short acronym to an exact CW Company and Site. [Read more](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/Site-Acronyms) |
| **Conflicting Extensions** | Choose which extensions to pause during a run and restore afterward. [Read more](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/Conflicting-Extensions) |

## Documentation

- [Wiki user guide](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/User-guide)
- [Wiki FAQ](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki/FAQ)
- [Wiki home and navigation](https://github.com/NaturalCarr/connectwise-timesheet-helper/wiki)
- [Agent guide for preparing JSON](docs/AGENTS.md)
- [Daily JSON reference](docs/DAILY_JSON.md)
- [Agent protocol and CLI commands](docs/AGENT_PROTOCOL.md)
- [Development notes and version history](CHANGELOG.md)
- [Git commit history](https://github.com/NaturalCarr/connectwise-timesheet-helper/commits/)

## Contributors

- **Natural Carr** — project owner, workflow design, and live testing.
- **OpenAI Codex** — AI assistance with development, debugging, automated tests, and documentation.
