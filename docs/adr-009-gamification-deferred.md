# ADR-009 — Gamification deferred from the active roadmap

Date: 2026-10-14

Status: Superseded in part by [ADR-011 — Campaign-based execution progression](adr-011-campaign-progression.md)

Supersedes: [ADR-008 — Personal gamification for V2](adr-008-personal-gamification.md)

## Decision

Daily Check-ins and weekly recap remain deferred and are not part of the active roadmap. Campaign-based execution XP and levels are active under ADR-011. No separate Progress page will be added.

Existing check-in and XP data remains in the local SQLite database and in backups. Campaign progression adds source-linked XP events without deleting, rewriting, or reinterpreting existing data.

The visit streak is a separate local feature: it records one visit date per local calendar day and does not create a check-in, award XP, or count as a habit completion.

## Rationale

Atlas should prioritize a calm, focused dashboard and avoid motivation mechanics that create pressure or require additional navigation. The requested visit indicator is informational only and must not show alerts or failure messaging.

## Consequences

- The dashboard contains no check-in card or weekly recap; campaign progression is surfaced on the Campaign page and as a restrained dashboard summary.
- Existing check-in and XP tables are retained for data preservation and backup compatibility.
- Campaign XP and levels follow ADR-011 and remain private and non-punitive.
- Reintroducing Daily Check-ins or weekly recap requires a separate product decision.
