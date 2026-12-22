# Atlas Architecture

Last verified: 2026-12-21

## Overview

Atlas is a browser-based React application organized around feature modules. React Router owns navigation, feature contexts expose feature state, and persistence is intentionally local-first.

```text
BrowserRouter
  -> App shell and routes
    -> Feature providers and feature components
      -> Feature hooks
        -> Local persistence
           - SQLite WASM database stored in IndexedDB
```

## Implemented modules

- `dashboard`: cross-feature daily, weekly, and monthly summaries, including a neutral local visit-streak indicator and a Campaign entry point
- `focus`, `health`, `journal`, `streaks`, `savings`, `goals`, `notes`: feature state backed by `lib/persistence/sqlite.ts`
- `campaign`: persistent Vision/Anti-Vision, one active campaign linked to a Goal and optional milestone, selected Focus/habit quests, proof records, private execution XP, and ledger-derived execution milestones
- `settings`: startup preference and backup import/export through the SQLite database

Shared layout belongs in `src/components/layout`, generic cards in `src/components/ui`, routes in `src/pages`, and shared browser-persistence code in `src/lib/persistence`.

## Visual interaction layer

`motion` provides short, shared route and list transitions; it does not own application state or change feature behavior. Reduced-motion preferences are handled by both Motion settings and CSS. On narrow viewports, the shell exposes the same route links in a horizontally scrollable navigation row.

The Dashboard's decorative scene is isolated in `components/ui/DashboardAtmosphere.tsx` and `components/ui/DashboardScene.ts`. The scene module is loaded only on the Dashboard and imports only the Three.js primitives it uses. Its canvas is decorative and pointer-transparent; all content remains semantic DOM. Rendering is capped at 30 FPS, pauses when the tab is hidden or scene is offscreen, and stops for reduced motion. A static CSS atmosphere remains when WebGL or the scene chunk is unavailable. Scene resources and observers are disposed on unmount. No feature data, persistence, or business logic is owned by this visual layer.

## Persistence model

`src/lib/persistence/sqlite.ts` initializes `sql.js`, creates the schema, and debounces exports of the in-memory database to IndexedDB using `idb-keyval`. The database currently stores:

- journal entries
- focus items
- health state
- streak habits
- savings entries
- goals
- ordered goal milestones in `goal_milestones`, with cascading parent deletion
- notes
- settings, including the startup preference
- unique local visit dates in `visit_days`
- campaign quests in `campaign_quests`, linked by source ID to Focus items or habits
- proof-of-execution records in `campaign_proofs`, retaining the linked Goal title as historical context
- campaign direction and active campaign configuration in the existing `settings` table
- campaign quest XP events in `xp_events`, with additive source columns and unique indexes preventing repeated awards for one-time Focus completion or repeated same-day habit completion

Habit rest days are stored as a JSON weekday array on each `streak_habits` row. Existing databases and imported backups receive the new column with an empty-array default, preserving the former daily schedule. Visit dates use a primary-key local `YYYY-MM-DD` value, making repeat startup writes for the same date idempotent. Campaign tables and XP source columns are added during normal initialization and backup import. These features are included automatically in full SQLite backups; Settings reset clears campaign direction, campaign, quest selections, proof, and XP.

Goal milestones are stored separately from their parent outcomes. The additive `goal_milestones` migration runs during normal initialization and backup import, preserves existing goal rows, adds a `(goalId, position)` index, and uses `ON DELETE CASCADE` for parent deletion. Settings reset clears milestones by deleting the goals. Completing milestones never changes the parent goal's manually controlled completion state.

Goals, Notes, and the startup preference are migrated automatically from their former `localStorage` keys when no corresponding SQLite data exists. They are then removed from `localStorage`.

Vite bundles the `sql.js` WebAssembly asset with the application, so database initialization does not depend on a CDN.

## Deliberate constraints

- No backend, authentication, cloud sync, analytics, notifications, or AI services.
- Campaign progression is private and execution-based. XP is never deducted; visit streaks are separate and do not award XP.
- Context is used for cross-page feature state; no external global-state library is required today.
- Route pages remain small composition boundaries; feature logic lives in feature folders.

## Follow-up architecture work

1. Add feature-level tests and expand persistence coverage to reset and legacy-storage migration.
2. Verify an offline cold start and the responsive, accessible user flows.
3. Keep the persistence layer focused on the active SQLite-in-IndexedDB implementation unless a future architecture decision justifies a change.
