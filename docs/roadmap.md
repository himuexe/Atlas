# Roadmap

Last verified: 2026-12-21

Atlas's local-first V1 core and data-management foundation are complete. The Campaign experience is now active development, using existing Goals, Focus, and Streaks as the source of truth rather than duplicating them.

## Completed

| Area | Delivered functionality |
| --- | --- |
| Application shell | Routed React application, sidebar navigation, responsive dashboard layout |
| Dashboard | Daily focus view and core signals across Focus, Health, Journal, and Streaks; neutral local visit streak; secondary modules remain available through navigation |
| Focus | Add, complete, remove, and persist focus items |
| Health | Edit and persist weight, water, sleep, and workout metrics |
| Journal | Create, search, delete, and persist entries with mood and energy fields |
| Streaks | Create and remove habits; record daily completion; configure weekday rest days; show a labeled seven-day status and calculate current/best streaks over scheduled days. Schedule edits apply to recorded history, so adding a rest weekday can bridge prior completions across that weekday. |
| Savings | Record and remove income, expense, and savings entries; calculate a running balance |
| Goals | Add, manually complete, and remove outcomes; optionally add and reorder up to five milestones on a calm, accessible roadmap |
| Notes | Add and remove personal notes; surface the latest note |
| Settings | Select a startup page, export/import the SQLite data store, and reset all local data |
| Local persistence | SQLite compiled to WebAssembly, saved in IndexedDB for Focus, Health, Journal, Streaks, and Savings |
| Unified data management | Goals, Notes, and the startup preference now use the same SQLite-backed data store, with automatic migration from their previous `localStorage` keys |
| Backup and reset coverage | SQLite backup includes every module and the startup preference; reset clears every module and restores the default startup page |
| Offline initialization | The SQLite WebAssembly asset is bundled with the application rather than fetched from a CDN |
| Persistence verification | Automated tests cover database export/import and failed-import data preservation |

## V1 release readiness

| Area | Remaining work |
| --- | --- |
| Quality verification | Add feature-level tests and run accessibility and responsive UI checks. |

## Active: Campaign and execution progression

| Area | Delivered functionality |
| --- | --- |
| Direction | Persist personal Vision and Anti-Vision independently of a campaign |
| Campaign | Keep one active campaign with a flexible optional target date, linked Main Quest, optional Boss Fight milestone, and personal Game Rules |
| Daily Quests | Select up to three existing Focus items or habits; completing a selected Focus item awards XP once, while a selected habit can earn XP once on each scheduled completion day |
| Proof of Execution | Record dated reflections, results, or deliverables linked to the active Main Quest; preserve records when a campaign ends |
| Progression | Private levels derived from the complete XP ledger and execution milestones derived from daily-quest XP; XP is never removed and missed days carry no penalty |
| Data ownership | Campaign state, quests, proof, and XP are included in SQLite backups and cleared by Settings reset; existing check-in records remain preserved |

Daily Check-ins and weekly recap remain deferred. The Campaign interface is the active home for quest-based progression; no separate Progress page is planned.

## Deferred — Daily check-ins and weekly recap

Daily Check-ins and weekly recap remain deferred. Campaign execution XP and levels are active under [ADR-011](adr-011-campaign-progression.md), which supersedes the broad gamification deferral in [ADR-009](adr-009-gamification-deferred.md). Existing check-in and XP records remain in the local database and in backups.

The separately approved visit streak records one local visit per calendar day. It is informational only: it does not create a check-in, award XP, or count as a habit completion.

## Later, not committed

- Optional native desktop persistence adapter
- Optional integrations or cloud sync

Authentication, cloud sync, notifications, analytics, and AI features remain outside the current plan unless the product direction changes.
