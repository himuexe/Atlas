# Changelog

## Unreleased

### Added

- Campaign page for persistent Vision and Anti-Vision, one flexible-horizon Main Quest linked to a Goal, an optional Boss Fight milestone, personal Game Rules, linked Focus/habit Daily Quests, and mixed-format Proof of Execution.
- Private execution XP, levels, and ledger-derived milestones; Focus quests award once and recurring habit quests award once per local scheduled day. XP is never deducted, missed days are not penalized, and visit streaks do not award XP.
- Campaign state, quest links, proof records, and XP source IDs persist in SQLite, migrate additively, and are included in backup export/import and Settings reset.
- Removed the check-in card and weekly recap from the Dashboard; campaign progression stays on its own page with only a restrained level summary on the Dashboard.
- Local visit streak recorded once per local calendar day and shown neutrally on the dashboard; visit data is backed up and cleared on reset.
- Optional weekday rest schedules for habits, with a more readable seven-day status view and streaks calculated over scheduled days. Schedule changes apply to past dates too, so newly designating a weekday as rest can bridge earlier completions across it.
- Goals now support a calm, accessible outcome-and-milestone roadmap (up to five ordered steps), while outcome completion remains manual.
- Health water updated to 750 ml bottles, with a one-time reset of legacy glass counts because their volume was not recorded.
- Notes can be edited inline, and the latest note is shown only once.
- Savings balance and entry display now derive direction from category, including legacy signed entries.
- Dashboard summaries for daily rhythm, weekly activity, and monthly progress.
- Focus, Health, Journal, Streaks, Savings, Goals, Notes, and Settings feature pages.
- Local persistence for Focus, Health, Journal, Streaks, and Savings through SQLite WebAssembly stored in IndexedDB.
- SQLite database backup export and import from Settings.
- Goals, Notes, and startup-page preference moved into the SQLite-backed data store, with migration from their previous browser storage keys.
- Complete backup and reset coverage for every current module and startup preference.
- SQLite WebAssembly bundled with the app rather than loaded from a CDN.
- Persistence tests for backup round-tripping and failed-import data preservation.

### Documentation

- Added ADR-011 for campaign-based execution progression; Daily Check-ins and weekly recap remain deferred.

### Cleanup

- Removed the unused Dexie prototype, its shared types, and the unused `useLocalStorage` hook.

### Deferred

- Daily Check-ins and weekly recap remain deferred and are not on the active roadmap.
