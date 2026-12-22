# Architecture Decision Records (ADR)

This document records significant architectural decisions made during the development of Atlas.

The purpose of these records is to document **why** a decision was made—not just **what** was implemented.

Future contributors (human or AI) should consult this document before making significant architectural changes.

---

# Decision Template

```markdown
## ADR-XXX

Date:

Status:
(Proposed | Accepted | Deprecated | Superseded)

Decision

Context

Alternatives Considered

Consequences

Notes
```

---

# ADR-001

## Project Philosophy

**Status:** Accepted

### Decision

Atlas will be developed as a **Personal Operating System**, not as a productivity application or habit tracker.

### Context

Most existing productivity tools encourage users to add more information, more metrics, and more complexity.

Atlas aims to reduce cognitive load instead.

### Consequences

Every future feature must support the philosophy of reducing mental friction.

Features that increase complexity without meaningful benefit should not be added.

---

# ADR-002

## Local First

**Status:** Accepted

### Decision

Atlas will prioritize local storage.

Cloud synchronization will always remain optional.

### Context

Users should own their data.

The application should continue working without internet access.

### Consequences

Persistence architecture should assume offline availability.

---

# ADR-003

## Technology Stack

**Status:** Accepted

### Decision

Atlas uses:

- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- shadcn/ui

### Context

These technologies provide an excellent balance between performance, maintainability, and ecosystem maturity.

### Alternatives

Next.js

Remix

Svelte

Vue

### Consequences

The application remains lightweight while supporting future growth.

---

# ADR-004

## State Management

**Status:** Accepted

### Decision

State management should evolve gradually.

Progression:

Local State

↓

React Context

↓

Zustand (only if necessary)

### Context

Introducing global state too early creates unnecessary complexity.

### Consequences

Keep state as close as possible to where it is used.

---

# ADR-005

## Feature Organization

**Status:** Accepted

### Decision

Business logic belongs inside feature folders.

Shared UI belongs inside shared component folders.

### Context

Organizing by feature scales better than organizing by file type.

### Consequences

Future code should follow feature-first organization.

---

# ADR-006

## AI Collaboration

**Status:** Accepted

### Decision

AI assistants are collaborators—not autonomous developers.

### Context

The project exists partly as a learning journey.

AI should explain architectural decisions instead of simply generating code.

### Consequences

Future AI interactions should prioritize teaching, discussion, and reasoning.

---

# ADR-007

## Browser persistence implementation

**Status:** Accepted

### Decision

Atlas persists feature data and the startup preference with `sql.js` and IndexedDB (`idb-keyval`).

### Context

The implementation moved beyond the earlier Dexie proposal and now ships an SQLite WebAssembly database for Journal, Focus, Health, Streaks, Savings, Goals, Notes, and settings.

### Consequences

- Backups and reset cover the SQLite-backed data set, including settings.
- The earlier Dexie prototype was removed during the V1 cleanup; any future persistence change requires a new architecture decision.
- Vite bundles the `sql.js` WebAssembly asset, removing the CDN dependency during initialization.

---

# ADR-008 (superseded by ADR-009)

## Personal gamification for V2

**Status:** Superseded

### Decision

Atlas V2 will add Daily Check-ins, private XP, one overall level, personal milestones, and a weekly recap. The system is designed for the owner of this personal workspace, not a broader guided-reset audience.

### Context

The existing product already records the actions that matter: focus completion, health logging, habits, journal entries, goals, and reflections. A small motivation layer can make those actions more rewarding without introducing unrelated features or cloud services.

### Consequences

- XP is awarded for intentional participation and is never deducted.
- Levels and milestones are private; Atlas will not add leaderboards, public profiles, or social comparison.
- Daily Check-ins must be brief and optional, with no pressure-heavy failure state.
- Reset journeys are explicitly out of scope for this personal V2.
- The data model should use an auditable event ledger so XP totals and milestones can be recalculated reliably.

---

# ADR-009

## Gamification deferred from the active roadmap

**Status:** Superseded in part by [ADR-011](adr-011-campaign-progression.md)

### Decision

Daily Check-ins and weekly recap remain deferred. Campaign-based XP and levels are active on the Campaign page under ADR-011. No separate Progress page is planned.

Existing check-in and XP data remains in the local SQLite database and backups. The visit streak is separate and informational; it does not create check-ins, award XP, or count as habit completion.

See [the full ADR](adr-009-gamification-deferred.md).

---

# ADR-010

## Decorative motion and Dashboard scene

**Status:** Accepted

### Decision

Use the existing React and CSS architecture with `motion` for brief, reduced-motion-aware navigation and list transitions. Use Three.js only for an isolated, lazy-loaded, decorative Dashboard atmosphere. Keep the Goals path in SVG/CSS and all data, controls, and writing surfaces in semantic DOM.

### Context

The visual refresh benefits from subtle motion and genuine spatial depth, but Atlas remains a calm, local-first personal system. A full-screen renderer, a new state-management layer, or effects on every page would add cost without serving the page's purpose.

### Consequences

- Motion and Three.js add runtime bundle weight, so the Three.js scene is a dynamic, feature-local import and uses only the renderer primitives required by the scene.
- The Savings category uses a small listbox-backed custom select because the native popup rendered with browser-default white/blue styling; its selection state remains the existing feature-local React state.
- The ambient scene targets a maximum of 30 FPS, pauses when hidden/offscreen, observes reduced-motion preferences, disposes resources on unmount, and has a CSS fallback.
- Motion changes presentation only; it does not alter routes, data flow, persistence, feature logic, or product scope.
- Text-heavy pages remain still, and no Daily Check-ins or weekly recap are introduced.

---

# ADR-011

## Campaign-based execution progression

**Status:** Accepted

### Decision

Persistent Vision and Anti-Vision guide one active campaign. Its Main Quest and optional Boss Fight reuse existing Goals and milestones; Daily Quests reuse Focus items and habits. Completing linked actions earns private, idempotent XP. Proof of Execution records reflections, results, or deliverables.

XP is never removed, missed days are not penalized, and visit streaks do not earn XP. Daily Check-ins and weekly recap remain deferred. See [the full ADR](adr-011-campaign-progression.md).

---

# Future Decisions

Every significant architectural change should receive a new ADR.

Examples:

- Database selection
- State management changes
- Routing changes
- Authentication
- AI integration
- Plugin architecture
- Mobile support

Document decisions before implementation whenever practical.
