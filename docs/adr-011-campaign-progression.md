# ADR-011 — Campaign-based execution progression

Date: 2026-12-21

Status: Accepted

Supersedes: [ADR-009 — Gamification deferred from the active roadmap](adr-009-gamification-deferred.md) for campaign-based XP and levels. Daily Check-ins and weekly recap remain deferred.

## Decision

Atlas will connect personal direction and private progression through a Campaign experience. Vision and Anti-Vision are persistent. At most one campaign is active, with an optional target date, a Main Quest linked to an existing Goal, and an optional Boss Fight linked to one of that Goal's milestones.

Daily Quests link to existing Focus items or habits rather than duplicating them. A campaign can select up to three quests. Completing a linked Focus item awards 10 XP once for that item; completing a linked habit awards 10 XP once per local scheduled day. Levels continue to derive from the complete XP event ledger, preserving existing XP. Execution milestones at 50, 100, 250, 500, and 1,000 quest XP are derived from daily-quest events only. Proof of Execution accepts a reflection, result, or deliverable and captures the Main Quest title as historical context.

Game Rules are user-authored guardrails, not configurable system mechanics. XP is never deducted, missed days carry no penalty, and local visit tracking remains informational. Daily Check-ins and weekly recap remain deferred.

Campaign state, quest links, proof records, and quest XP are stored in the local SQLite database, included in database backups, and cleared by Settings reset. Ending a campaign clears its active quest selection while retaining personal direction, proof history, and existing goals.

## Context

Atlas previously deferred all gamification to protect a calm and focused experience. The Campaign design reframes progression around the user's chosen direction and evidence of execution, and reuses Goals, milestones, Focus, and habits as the sources of truth.

## Consequences

- Campaign features live in one navigable page; the Dashboard provides only a restrained Campaign summary.
- XP source identifiers and unique SQLite indexes make rewards idempotent without modifying legacy check-in or XP records.
- Execution milestone dates are derived from the auditable quest XP ledger; they do not add another persistence table or mix legacy check-in XP into quest milestones.
- Focus quests are one-time; habit quests recur only on scheduled days. There are no decay, failure, or visit-based rewards.
- The Campaign remains entirely local-first. No backend or synchronization is introduced.
- Reintroducing Daily Check-ins or a weekly recap requires a separate product decision.
